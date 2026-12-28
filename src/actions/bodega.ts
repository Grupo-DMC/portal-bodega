"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ICONOS } from "@/lib/bodega/familias";
import { MAIL } from "@/lib/bodega/personas";
import { authorize, clearFails, isLocked, limiterKeys, registerFail } from "@/server/auth";
import * as aju from "@/server/bodega/ajustes";
import type { Usuario } from "@/lib/rbac";
import { firstError } from "@/lib/schemas";
import { no, type Res } from "@/server/bodega/almacen";
import * as base from "@/server/bodega/sql/acceso";
import { enSql, paraLog } from "@/server/db/mssql";
import * as datos from "@/server/bodega/datos";
import * as bod from "@/server/bodega/bodegas";
import * as cnt from "@/server/bodega/conteos";
import * as ctl from "@/server/bodega/control";
import { fotoProducto, MAX_FOTO } from "@/server/bodega/fotos";
import * as mae from "@/server/bodega/maestros";
import * as per from "@/server/bodega/personas";
import * as op from "@/server/bodega/operaciones";
import { hacer, run } from "./run";

const id = z.number().int().positive();
const txt = (n: number) => z.string().trim().max(n, `Máximo ${n} caracteres.`);
const cod = z.string().trim().min(1).max(40);
const cot = z.string().regex(/^COT\d{1,10}(-\d{1,2})?$/, "Revisa el número de la cotización.");
const cant = z.number().int("Las cantidades son números enteros.").min(1, "Falta una cantidad").max(99_999_999);
const docs = z.object({ guia: txt(40), oc: txt(40), hep: txt(40), cot: txt(20) });

export async function leerAvisosAction(input: unknown) {
  const e = z.object({ ids: z.array(id).max(500).nullable() });
  if (!enSql()) return run(undefined, e, input, (d, u) => datos.leerAvisos(u.username, d.ids));
  return directo(e, input, (d, u) => base.leidos(u.username, d.ids));
}
/** Lo propio de cada uno en la campana: no toca nada de bodega, así que no espera turno. */
async function directo<S extends z.ZodType>(e: S, input: unknown, fn: (d: z.output<S>, u: Usuario) => Promise<void>): Promise<Res> {
  const a = await authorize();
  if ("error" in a) return { ok: false, error: a.error };
  const d = e.safeParse(input);
  if (!d.success) return { ok: false, error: firstError(d.error) };
  try { await fn(d.data, a.user); } catch (x) { console.error("[campana]", paraLog(x)); return { ok: false, error: "No se pudo guardar. Inténtalo otra vez." }; }
  revalidatePath("/", "layout");
  return { ok: true };
}
export async function guardarPreferenciasAction(input: unknown) {
  return directo(z.object({ mine: z.boolean(), desk: z.boolean(), sound: z.boolean(), lv: z.record(z.string().regex(/^[a-z]{2,10}$/), z.enum(["avisar", "mostrar", "ocultar"])) }), input, async (d, u) => { if (enSql()) await base.preferencias(u.username, d); });
}
export async function anotarDocumentoAction(input: unknown) {
  return run("operar", z.object({ id, t: z.string().trim().min(1, "Escribe la nota.").max(400, "Máximo 400 caracteres.") }), input, (d, u) => datos.anotarDocumento(d.id, d.t, u.nombre));
}
export async function marcarDocumentoAction(input: unknown) {
  return run("operar", z.object({ id, m: z.boolean() }), input, (d, u) => datos.marcarDocumento(d.id, d.m, u.nombre));
}

export async function despacharAction(input: unknown) {
  const linea = z.object({ c: cod, de: z.array(z.tuple([z.number().int().min(0).max(99), z.number().int().min(0).max(99_999_999)])).max(20), w: txt(200) });
  return hacer("operar", z.object({ cot, L: z.array(linea).min(1).max(200), docs, ob: txt(300) }), input, op.despachar);
}
export async function cerrarConSaldoAction(input: unknown) {
  return hacer("aprobar", z.object({ id: cot, motivo: z.string().trim().min(1, "Escribe el motivo para poder cerrarla.").max(200) }), input, (d, u) => op.cerrarConSaldo(d.id, d.motivo, u));
}
export async function recordarCodigoAction(input: unknown) {
  return hacer("operar", z.object({ fc: z.string().trim().min(1).max(80), c: cod }), input, (d) => op.recordarCodigo(d.fc, d.c));
}
export async function ingresarAction(input: unknown) {
  const pide = (t: string) => z.string().trim().min(1, `Falta ${t}`).max(80);
  return hacer("operar", z.object({
    L: z.array(z.object({ c: cod, q: cant })).min(1, "Agrega al menos un producto").max(2000),
    bod: z.number().int().min(0).max(99), prov: pide("proveedor"), pl: pide("packing list"), fac: pide("factura o DI"), cot: txt(20),
  }), input, op.ingresar);
}
export async function registrarDevolucionAction(input: unknown) {
  return hacer("operar", z.object({
    cot, L: z.array(z.object({ c: cod, q: cant, x: z.boolean() })).min(1).max(200),
    motivo: z.enum(["Falla técnica", "Golpeado en traslado", "Error de pedido", "Producto sin uso", "Otro"], "Elige el motivo"), det: txt(200),
  }).refine((d) => d.motivo !== "Otro" || d.det, "Cuéntanos el detalle"), input, op.registrarDevolucion);
}
const dev = z.string().regex(/^DEV-\d{1,8}$/);
export async function asociarCotizacionAction(input: unknown) {
  return hacer("operar", z.object({ id: dev, cot: z.union([cot, z.literal("")]) }), input, (d, u) => op.asociar(d.id, d.cot, u));
}
const n0 = z.number().int().min(0).max(99_999_999).optional();
const clasif = z.strictObject({ nuevo: n0, usado: n0, falta: n0, malo: n0 }).transform((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, number>);
export async function revisarAction(input: unknown) {
  return hacer("operar", z.object({ id: dev, e: clasif, bod: txt(80), ob: txt(300) }), input, op.revisar);
}
export async function corregirAction(input: unknown) {
  return hacer("operar", z.object({ id: dev, e: clasif, bod: txt(80), ob: txt(300), pq: z.string().trim().min(1, "Cuenta qué se corrige").max(300) }), input, op.corregir);
}
export async function sacarAction(input: unknown) {
  return hacer("operar", z.object({
    mo: z.string().trim().min(1, "Elige por qué sale").max(60), det: txt(200), docs,
    L: z.array(z.object({ c: cod, x: z.number().int().min(0).max(99), q: cant })).min(1, "Elige al menos un producto").max(200),
  }), input, op.sacar);
}

// ───────────── Reservas y stock crítico ─────────────
export async function descartarReservaAction(input: unknown) {
  return hacer("aprobar", z.object({ k: cot, cs: z.array(cod).min(1, "Elige al menos un producto.").max(200), m: z.string().trim().min(1, "Escribe el motivo para poder descartarla.").max(200) }), input, ctl.descartarReserva);
}
export async function volverAReservarAction(input: unknown) {
  return hacer("aprobar", z.object({ id }), input, (d, u) => ctl.volverAReservar(d.id, u));
}
export async function anotarSeguimientoAction(input: unknown) {
  return hacer("operar", z.object({ c: cod, e: z.enum(["Ya se pidió al proveedor", "Se está cotizando", "No se va a reponer", "Otro"]), n: txt(200) }), input, ctl.anotarSeguimiento);
}
export async function cambiarMinimoAction(input: unknown) {
  return hacer("maestros", z.object({ c: cod, n: z.number().int().min(1, "Escribe un número mayor que cero.").max(99_999_999), m: z.string().trim().min(1, "Escribe el motivo del cambio.").max(200) }), input, ctl.cambiarMinimo);
}
export async function avisarPorCorreoAction(input: unknown) {
  return hacer("operar", z.object({ c: cod }), input, (d, u) => ctl.avisarPorCorreo(d.c, u));
}

// ───────────── Toma de inventario ─────────────
const conteo = z.string().regex(/^CNT-\d{1,8}$/);
export async function crearConteoAction(input: unknown) {
  return hacer("operar", z.object({ b: z.number().int().min(0).max(99), f: txt(80), p: z.boolean(), cs: z.array(cod).min(1, "Elige al menos un producto").max(2000), fe: z.union([z.literal(""), z.iso.date("Elige un día desde mañana")]) }), input, cnt.crearConteo);
}
export async function empezarConteoAction(input: unknown) {
  return hacer("operar", z.object({ id: conteo }), input, (d) => cnt.empezarConteo(d.id));
}
export async function guardarConteoAction(input: unknown) {
  return hacer("operar", z.object({ id: conteo, q: z.record(cod, z.number().int().min(0).max(99_999_999).nullable()) }), input, cnt.guardarConteo);
}
export async function enviarConteoAction(input: unknown) {
  return hacer("operar", z.object({ id: conteo }), input, (d, u) => cnt.enviarConteo(d.id, u));
}
export async function seguirContandoAction(input: unknown) {
  return hacer("operar", z.object({ id: conteo, c: z.string().max(40) }), input, (d) => cnt.seguirContando(d.id, d.c));
}
export async function aprobarConteoAction(input: unknown) {
  return hacer("aprobar", z.object({ id: conteo, mo: z.record(cod, txt(60)) }), input, cnt.aprobarConteo);
}

// ───────────── Productos ─────────────
const foto = z.instanceof(File, { message: "Ese archivo no es una imagen" }).refine((f) => f.size <= MAX_FOTO, "La foto pesa más de 2 MB");
/** Los bytes solo se leen si el tamaño está permitido. */
const bytes = async (f: unknown) => (f instanceof File && f.size <= MAX_FOTO ? new Uint8Array(await f.arrayBuffer()) : null);
export async function fotoProductoAction(input: unknown) {
  const b = await bytes((input as { f?: unknown } | null)?.f);
  return hacer("maestros", z.object({ c: cod, f: foto }), input, (d) => { mae.existe(d.c); fotoProducto(d.c, b); });
}
export async function activarProductoAction(input: unknown) {
  return hacer("maestros", z.object({ c: cod, on: z.boolean() }), input, (d, u) => mae.activarProducto(d.c, d.on, u));
}
const digitos = z.string().regex(/^\d{0,9}$/, "Escribe solo números."), decimal = z.string().regex(/^[\d.,]{0,12}$/, "Escribe solo números.");
const ficha = z.object({
  c: z.string().max(40), d: z.string().max(200), f: z.string().max(80), s: z.string().max(80), um: z.enum(["UN", "MT", "KG", "LT", "CJ"]), fo: z.string().max(60), inv: z.boolean(), mi: digitos,
  mt: z.enum(["Producto", "Embalaje"]), l: decimal, a: decimal, h: decimal, u: z.enum(["cm", "mm", "m"]), p: decimal, pu: z.enum(["kg", "g"]), b: z.array(digitos).max(100),
});
/** `ph`: sin enviar = la foto queda igual, null = se quita. */
export async function guardarProductoAction(input: unknown) {
  const f = (input as { ph?: unknown } | null)?.ph, b = await bytes(f);
  return hacer("maestros", z.object({ nuevo: z.boolean(), F: ficha, ph: foto.nullish() }), input, (d, u) => mae.guardarProducto({ nuevo: d.nuevo, F: { ...d.F, ph: null }, ph: d.ph ? b : (d.ph as null | undefined) }, u));
}

// ───────────── Familias ─────────────
const nom = z.string().trim().max(80), codF = z.string().trim().max(10), tipoF = z.enum(["f", "s"]);
export async function guardarFamiliaAction(input: unknown) {
  return hacer("maestros", z.object({ ed: z.boolean(), c: codF, n: nom, d: txt(200), i: z.enum(ICONOS.map((x) => x[0]) as [string, ...string[]]) }), input, mae.guardarFamilia);
}
export async function guardarSubfamiliaAction(input: unknown) {
  return hacer("maestros", z.object({ ed: z.boolean(), c: codF, n: nom, f: codF.min(1, "Elige la familia.") }), input, mae.guardarSubfamilia);
}
export async function moverProductosAction(input: unknown) {
  return hacer("maestros", z.object({ P: z.array(cod).min(1, "Elige al menos un producto").max(2000), s: codF.min(1, "Elige a dónde moverlos") }), input, mae.moverProductos);
}
export async function activarFamiliaAction(input: unknown) {
  return hacer("maestros", z.object({ t: tipoF, c: codF, on: z.boolean() }), input, mae.activarFamilia);
}
export async function eliminarFamiliaAction(input: unknown) {
  return hacer("maestros", z.object({ t: tipoF, c: codF }), input, mae.eliminarFamilia);
}

// ───────────── Bodegas ─────────────
export async function guardarBodegaAction(input: unknown) {
  const b = await bytes((input as { ph?: unknown } | null)?.ph), F = z.object({ c: codF, n: nom, d: txt(200), r: z.string().max(80), t: z.enum(["stock", "tec", "tran"]) });
  return hacer("maestros", z.object({ ed: z.boolean(), F, ph: foto.nullish() }), input, (d, u) => bod.guardarBodega({ ed: d.ed, F: { ...d.F, ph: null }, ph: d.ph ? b : (d.ph as null | undefined) }, u));
}
export async function activarBodegaAction(input: unknown) {
  return hacer("maestros", z.object({ c: codF, on: z.boolean() }), input, bod.activarBodega);
}
export async function eliminarBodegaAction(input: unknown) {
  return hacer("maestros", z.object({ c: codF }), input, (d, u) => bod.eliminarBodega(d.c, u));
}
const punto = z.string().min(1).max(120);
export async function marcarPuntoAction(input: unknown) {
  return hacer("maestros", z.object({ c: codF, id: punto, ok: z.boolean(), n: txt(300) }), input, bod.marcarPunto);
}
export async function cerrarAuditoriaAction(input: unknown) {
  return hacer("maestros", z.object({ c: codF, n: z.record(punto, txt(300)) }), input, bod.cerrarAuditoria);
}

// ───────────── Configuración ─────────────
const mail = z.string().trim().toLowerCase().max(120).regex(MAIL, "Ese correo no está completo.");
const motivos = z.array(z.string().trim().min(1, "Escribe el motivo.").max(60)).max(30, "Llegaste al máximo de 30 motivos.");
const ajustes = z.strictObject({
  mt: z.enum(["u", "p", "a"]), m: z.number().int().min(0).max(1000), pc: z.number().int().min(0).max(200), fr: z.enum(["diaria", "inmediata"]), h: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige la hora del correo"),
  am: z.boolean(), ml: z.array(z.strictObject({ m: mail, on: z.boolean() })).max(100, "Son demasiados correos."), as: z.string().max(200), cu: z.string().max(5000), di: z.number().int().min(1).max(365), ms: motivos, ma: motivos,
}).partial();
export async function guardarAjustesAction(input: unknown) {
  return hacer("config", ajustes, input, aju.guardarAjustes);
}
export async function enviarAvisoAction(input: unknown) {
  return hacer("config", z.object({ as: z.string().trim().min(1, "Escribe el asunto").max(200), cu: z.string().trim().min(1, "Escribe el mensaje").max(5000), cs: z.array(cod).min(1, "Elige al menos un producto").max(2000), para: z.array(mail).max(100), prueba: z.boolean() }), input, aju.enviarAviso);
}
const usu = z.string().max(32).regex(/^[a-z0-9._-]+$/, "Usa solo letras sin tilde, números, punto o guion.");
export async function guardarPersonaAction(input: unknown) {
  return hacer("config", z.object({ nuevo: z.boolean(), F: z.object({ n: txt(80), m: mail, u: usu, r: z.string().min(1, "Elige el rol.").max(40) }) }), input, per.guardarPersona);
}
export async function claveNuevaAction(input: unknown) {
  return hacer("config", z.object({ u: usu }), input, (d, q, u) => per.claveNueva(d.u, q, u));
}
export async function activarPersonaAction(input: unknown) {
  return hacer("config", z.object({ u: usu, on: z.boolean() }), input, per.activarPersona);
}
export async function guardarRolAction(input: unknown) {
  return hacer("config", z.object({ antes: z.string().max(40), n: txt(40), p: z.array(z.boolean()).length(4) }), input, per.guardarRol);
}
export async function eliminarRolAction(input: unknown) {
  return hacer("config", z.object({ n: z.string().max(40) }), input, (d, q, u) => per.eliminarRol(d.n, q, u));
}

// ───────────── Mi cuenta ─────────────
export async function guardarMisDatosAction(input: unknown) {
  return hacer(undefined, z.object({ n: txt(80), m: txt(120), t: txt(20), c: txt(60) }), input, (d, _, u) => per.guardarMisDatos(d, u));
}
export async function guardarMiFotoAction(input: unknown) {
  const b = await bytes((input as { ph?: unknown } | null)?.ph);
  return hacer(undefined, z.object({ ph: foto.nullable() }), input, (d, _, u) => per.guardarMiFoto(d.ph ? b! : null, u));
}
export async function misAvisosAction(input: unknown) {
  return hacer(undefined, z.object({ on: z.boolean() }), input, (d, _, u) => per.misAvisos(d.on, u));
}
export async function cerrarSesionesAction(input: unknown) {
  return hacer(undefined, z.object({ id: z.string().max(60).nullable() }), input, (d, _, u) => per.cerrarMias(d.id, u));
}
/** Con el mismo límite de intentos que el ingreso. */
export async function cambiarClaveAction(input: unknown) {
  const a = await authorize("clave");
  if ("error" in a) return { ok: false as const, error: a.error };
  const k = await limiterKeys(`clave.${a.user.username}`);
  if (await isLocked(k)) return { ok: false as const, error: "Demasiados intentos. Espera unos minutos y vuelve a probar." };
  let mala = false;
  const r = await hacer("clave", z.object({ a: z.string().min(1, "Escribe tu contraseña actual.").max(128), n: z.string().max(128) }), input, (d, _, u) => per.cambiarClave(d, u) ?? ((mala = true), no("Tu contraseña actual no es esa.")));
  if (mala) await registerFail(k); else if (r.ok) await clearFails(k);
  return r;
}
