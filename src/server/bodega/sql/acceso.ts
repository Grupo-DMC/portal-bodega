import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PrefAvisos } from "@/lib/bodega/tipos";
import type { Permiso, Usuario } from "@/lib/rbac";
import { conFilas, consulta, getPool, type Fila } from "@/server/db/mssql";
import { calza, cifra } from "../personas";
import { ahoraSql } from "./unidad";

/** De las sesiones y de las direcciones se guarda solo el SHA-256. */
const sha = (t: string): string => createHash("sha256").update(t).digest("hex");
const PERSONA = `u.id, u.usuario, u.nombre, u.correo, u.clave_temporal, r.nombre AS rol, (SELECT STRING_AGG(p.permiso, ',') FROM bodega.rol_permiso AS p WHERE p.rol_id = r.id AND p.activo = 1) AS permisos
  FROM bodega.usuario AS u JOIN bodega.rol AS r ON r.id = u.rol_id`;
const usuario = (f: Fila, sesion: string): Usuario => ({ username: f.usuario, nombre: f.nombre, email: f.correo, rol: f.rol, permisos: (f.permisos?.split(",") ?? []) as Permiso[], antes: [], tmp: f.clave_temporal, sesion });

export async function usuarioPor(x: string): Promise<string> {
  if (!x.includes("@")) return x;
  return (await consulta(await getPool(), "SELECT usuario FROM bodega.usuario WHERE correo = @x;", { x }))[0]?.usuario ?? x;
}
const falsa = cifra(randomBytes(12).toString("hex"));
/** Tarda lo mismo aunque el usuario no exista o esté inactivo. */
export async function verificar(u: string, clave: string): Promise<Usuario | null> {
  const [f] = await consulta(await getPool(), `SELECT u.clave_hash, u.activo, ${PERSONA} WHERE u.usuario = @u;`, { u });
  const [, sal, hash] = f?.clave_hash.split("$") ?? [];
  const bien = calza(clave, f ? { salt: Buffer.from(sal, "base64url"), hash: Buffer.from(hash, "base64url") } : falsa);
  return f && bien && f.activo ? usuario(f, "") : null;
}
export async function abrir(u: string, navegador: string, dura: number): Promise<string> {
  const id = randomBytes(18).toString("base64url");
  await consulta(await getPool(), `
    SET XACT_ABORT ON; BEGIN TRAN;
    INSERT INTO bodega.sesion (token_hash, usuario_id, navegador, ingreso_anterior_en, creado_en, usada_en, vence_en) SELECT @t, id, @n, ISNULL(ultimo_ingreso_en, @ahora), @ahora, @ahora, DATEADD(second, @dura, SYSDATETIME()) FROM bodega.usuario WHERE usuario = @u;
    UPDATE bodega.usuario SET ultimo_ingreso_en = @ahora WHERE usuario = @u;
    COMMIT;`, { t: sha(id), u, n: navegador.slice(0, 300), dura, ahora: ahoraSql() });
  return id;
}
export async function cerrar(id: string): Promise<void> {
  await consulta(await getPool(), "UPDATE bodega.sesion SET cerrada_en = @ahora WHERE token_hash = @t AND cerrada_en IS NULL;", { t: sha(id), ahora: ahoraSql() });
}
/** La persona de una sesión abierta. El uso se anota como mucho una vez por minuto. */
export async function deSesion(id: string, u: string): Promise<Usuario | null> {
  const [f] = await consulta(await getPool(), `
    SELECT s.id AS sesion, ${PERSONA} JOIN bodega.sesion AS s ON s.usuario_id = u.id WHERE s.token_hash = @t AND s.cerrada_en IS NULL AND s.vence_en > SYSDATETIME() AND u.usuario = @u AND u.activo = 1;
    UPDATE bodega.sesion SET usada_en = @ahora WHERE token_hash = @t AND cerrada_en IS NULL AND usada_en < DATEADD(minute, -1, CAST(@ahora AS datetime2(0)));`, { t: sha(id), u, ahora: ahoraSql() });
  return f ? usuario(f, String(f.sesion)) : null;
}
/** Avisa a quienes pueden dar una clave nueva. No se repite antes de 15 minutos. */
export async function pedirClave(u: string): Promise<void> {
  await consulta(await getPool(), `
    SET XACT_ABORT ON; BEGIN TRAN;
    UPDATE bodega.usuario SET clave_pedida_en = @ahora WHERE usuario = @u AND activo = 1 AND (clave_pedida_en IS NULL OR clave_pedida_en < DATEADD(minute, -15, CAST(@ahora AS datetime2(0))));
    IF @@ROWCOUNT = 1 INSERT INTO bodega.notificacion (tipo, usuario_id, verbo, referencia, texto, enlace, permiso, creado_en) SELECT 'conf', id, N'pidió', N'una clave nueva', N'Dásela en Configuración, Personas y roles', '/configuracion/personas', 'config', @ahora FROM bodega.usuario WHERE usuario = @u;
    COMMIT;`, { u, ahora: ahoraSql() });
}

// ───────────── Límite de intentos ─────────────
type Llave = { key: string; max: number };
const MINUTOS = 15;
export async function bloqueado(K: Llave[]): Promise<boolean> {
  return (await conFilas(await getPool(), "SELECT 1 AS si FROM bodega.intento_acceso AS i JOIN OPENJSON(@filas) WITH (k char(64), m int) AS f ON f.k = i.clave WHERE i.fallos >= f.m AND i.desde_en > DATEADD(minute, -@min, CAST(@ahora AS datetime2(0)));", K.map((x) => ({ k: sha(x.key), m: x.max })), { min: MINUTOS, ahora: ahoraSql() })).length > 0;
}
export async function fallo(K: Llave[]): Promise<void> {
  for (const x of K) await consulta(await getPool(), `
    SET XACT_ABORT ON; BEGIN TRAN;
    UPDATE bodega.intento_acceso WITH (UPDLOCK, HOLDLOCK) SET fallos = CASE WHEN desde_en > DATEADD(minute, -@min, CAST(@ahora AS datetime2(0))) THEN fallos + 1 ELSE 1 END, desde_en = CASE WHEN desde_en > DATEADD(minute, -@min, CAST(@ahora AS datetime2(0))) THEN desde_en ELSE @ahora END WHERE clave = @k;
    IF @@ROWCOUNT = 0 INSERT INTO bodega.intento_acceso (clave, fallos, desde_en) VALUES (@k, 1, @ahora);
    COMMIT;`, { k: sha(x.key), min: MINUTOS, ahora: ahoraSql() });
}
export async function limpia(key: string): Promise<void> {
  await consulta(await getPool(), "UPDATE bodega.intento_acceso SET fallos = 0 WHERE clave = @k;", { k: sha(key) });
}

// ───────────── Campana ─────────────
export async function leidos(u: string, ids: number[] | null): Promise<void> {
  await consulta(await getPool(), `
    INSERT INTO bodega.notificacion_lectura (usuario_id, notificacion_id, leida_en)
    SELECT u.id, n.id, @ahora FROM bodega.usuario AS u CROSS JOIN bodega.notificacion AS n
     WHERE u.usuario = @u AND n.creado_en >= u.creado_en AND (@ids IS NULL OR n.id IN (SELECT CAST(value AS bigint) FROM OPENJSON(@ids)))
       AND NOT EXISTS (SELECT 1 FROM bodega.notificacion_lectura AS l WITH (UPDLOCK, HOLDLOCK) WHERE l.usuario_id = u.id AND l.notificacion_id = n.id);`, { u, ids: ids && JSON.stringify(ids), ahora: ahoraSql() });
}
export async function preferencias(u: string, p: PrefAvisos): Promise<void> {
  await consulta(await getPool(), `
    SET XACT_ABORT ON; BEGIN TRAN;
    DECLARE @id bigint = (SELECT id FROM bodega.usuario WITH (UPDLOCK) WHERE usuario = @u);
    UPDATE bodega.usuario SET ver_mis_cambios = @mine, aviso_escritorio = @desk, aviso_sonido = @sound WHERE id = @id;
    UPDATE t SET t.nivel = f.value FROM bodega.notificacion_preferencia AS t JOIN OPENJSON(@lv) AS f ON f.[key] COLLATE DATABASE_DEFAULT = t.tipo WHERE t.usuario_id = @id;
    INSERT INTO bodega.notificacion_preferencia (usuario_id, tipo, nivel) SELECT @id, f.[key], f.value FROM OPENJSON(@lv) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.notificacion_preferencia AS t WHERE t.usuario_id = @id AND t.tipo = f.[key] COLLATE DATABASE_DEFAULT);
    COMMIT;`, { u, mine: p.mine, desk: p.desk, sound: p.sound, lv: JSON.stringify(p.lv) });
}

/** Para el título de la página, que se arma fuera de la lectura de la pantalla. */
export async function nombreBodega(codigo: string): Promise<string | undefined> {
  return (await consulta(await getPool(), "SELECT nombre FROM bodega.bodega WHERE codigo = @codigo AND eliminado = 0;", { codigo }))[0]?.nombre;
}
export async function foto(id: string): Promise<{ tipo: string; datos: Uint8Array } | undefined> {
  if (!/^\d{1,15}$/.test(id)) return undefined;
  const [f] = await consulta(await getPool(), "SELECT mime, contenido FROM bodega.archivo WHERE id = @id;", { id: +id });
  return f && { tipo: f.mime, datos: f.contenido };
}
