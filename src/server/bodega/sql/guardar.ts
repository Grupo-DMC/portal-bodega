import "server-only";
import { randomUUID } from "node:crypto";
import { numero } from "@/lib/bodega/productos";
import { PM } from "@/lib/bodega/personas";
import type { Bodega, Conteo, Cotizacion, Devolucion, Movimiento, Persona, Producto, Registro } from "@/lib/bodega/tipos";
import { agrega, cambia, conFilas, consulta, type sql, type Valor } from "@/server/db/mssql";
import type { Almacen, Contexto } from "../almacen";
import { PASOS, TIPO_MOV } from "./leer";

type Tx = sql.Transaction;
type Campos = Record<string, Valor>;
const corta = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const inverso = (o: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a]));
const TIPO = inverso(TIPO_MOV), PASO = inverso(PASOS);
/** "25/12/2026 23:01" → "2026-12-25 23:01" */
const fecha = (w: string): string => `${w.slice(0, 10).split("/").reverse().join("-")} ${w.slice(11) || "00:00"}`;

/** "Guía 45931 · OC 4500 · HEP-12 · COT123" → un documento por tipo. */
function documentos(doc: string): { tipo: string; numero: string }[] {
  const L: { tipo: string; numero: string }[] = [];
  for (const x of doc.split(" · ")) {
    const t = /^Guía /.test(x) ? "guia" : /^OC /.test(x) ? "oc" : /^HEP-/.test(x) ? "hep" : /^PL-/.test(x) ? "packing" : /^(Fact\. |DI )/.test(x) ? "factura" : /^COT\d/.test(x) ? "cotizacion" : "";
    if (!t || L.some((d) => d.tipo === t)) { if (L.length) L[L.length - 1].numero = corta(`${L[L.length - 1].numero} · ${x}`, 80); continue; }
    L.push({ tipo: t, numero: corta(x.replace(t === "guia" ? /^Guía / : t === "oc" ? /^OC / : t === "hep" ? /^HEP-/ : /^/, ""), 80) });
  }
  return L;
}

/**
 * Escribe lo que cambió desde que se leyó, dentro de la misma transacción. `yo` es quien lo hizo; `clave`, la del formulario.
 * Las operaciones de bodega siguen trabajando sobre el almacén: este archivo es el único que lo lleva a las tablas.
 */
export async function guardarCambios(o: Tx, A: Almacen, x: Contexto, p: { yo: number | null; clave: string | null; ahora: string }): Promise<void> {
  const { yo, ahora } = p, id = (y: object): number => { const n = x.ids.get(y); if (!n) throw new Error("Falta el id de algo que se iba a guardar"); return n; };
  const autor = { creado_en: ahora, creado_por_id: yo }, editor = { modificado_en: ahora, modificado_por_id: yo };
  const previo = <T extends object>(y: T): T | undefined => { const j = x.antes.get(y); return j === undefined ? undefined : (JSON.parse(j) as T); };
  const partes = JSON.parse(x.partes!) as Pick<Almacen, "cfg" | "codigos" | "marcas" | "fotos" | "diario"> & { critico: Pick<Almacen["critico"], "mail" | "sg"> };
  /** Los que estaban y ya no están. */
  const quitados = (antes: (y: object) => boolean, L: object[]): number[] => { const S = new Set(L); return [...x.antes.keys()].filter((y) => antes(y) && !S.has(y)).map(id); };
  /** Agrega lo nuevo y actualiza solo lo distinto. */
  async function sincroniza<T extends object>(tabla: string, L: T[], campos: (y: T) => Campos, auditoria = true): Promise<void> {
    for (const y of L) {
      const a = previo(y), C = campos(y);
      if (!a) { x.ids.set(y, await agrega(o, tabla, { ...C, ...(auditoria ? autor : {}) })); continue; }
      const B = campos(a), D = Object.fromEntries(Object.entries(C).filter(([k, v]) => v !== B[k]));
      if (Object.keys(D).length) await cambia(o, tabla, id(y), { ...D, ...(auditoria ? editor : {}) });
    }
  }

  // ───────────── Fotos ─────────────
  const foto = new Map<string, number>();
  for (const [u, f] of x.fotosNuevas) foto.set(u, await agrega(o, "archivo", { mime: f.tipo, contenido: Buffer.from(f.datos) }));
  const idFoto = (u?: string | null): number | null => (u ? (foto.get(u) ?? (Number(/^\/api\/foto\/(\d+)$/.exec(u)?.[1]) || null)) : null);

  // ───────────── Roles y personas ─────────────
  const rolesAntes = new Set([...x.antes.keys()].filter((y) => "p" in y && "n" in y && Array.isArray((y as { p: unknown }).p)));
  for (const r of quitados((y) => rolesAntes.has(y), A.roles)) await cambia(o, "rol", r, { activo: false, ...editor });
  await sincroniza("rol", A.roles, (r) => ({ nombre: r.n }));
  for (const r of A.roles) {
    if (JSON.stringify(previo(r)?.p) === JSON.stringify(r.p)) continue;
    await conFilas(o, `
      UPDATE t SET t.activo = f.activo FROM bodega.rol_permiso AS t JOIN OPENJSON(@filas) WITH (permiso varchar(10), activo bit) AS f ON f.permiso = t.permiso WHERE t.rol_id = @rol;
      INSERT INTO bodega.rol_permiso (rol_id, permiso, activo) SELECT @rol, f.permiso, 1 FROM OPENJSON(@filas) WITH (permiso varchar(10), activo bit) AS f WHERE f.activo = 1 AND NOT EXISTS (SELECT 1 FROM bodega.rol_permiso AS t WHERE t.rol_id = @rol AND t.permiso = f.permiso);`,
      PM.map((q, i) => ({ permiso: q[3], activo: r.p[i] })), { rol: id(r) });
  }
  const rol = new Map(A.roles.map((r) => [r.n, id(r)]));
  const cifrada = (u: string): Campos => { const c = x.claves.get(u); if (!c) throw new Error("Persona sin clave"); return { clave_hash: `scrypt$${c.salt.toString("base64url")}$${c.hash.toString("base64url")}`, clave_temporal: !!c.tmp }; };
  const rolDe = new Map<Persona, number>(A.personas.map((q) => [q, rol.get(q.r)!]));
  for (const q of A.personas) {
    const a = previo(q), C: Campos = { nombre: q.n, correo: q.m, telefono: q.t, cargo: q.c, foto_id: idFoto(q.f), activo: q.a }, nueva = x.claves.get(q.u);
    if (!a) { x.ids.set(q, await agrega(o, "usuario", { usuario: q.u, ...C, rol_id: rolDe.get(q)!, ...cifrada(q.u), ...autor })); continue; }
    const B: Campos = { nombre: a.n, correo: a.m, telefono: a.t, cargo: a.c, foto_id: idFoto(a.f), activo: a.a }, D: Campos = Object.fromEntries(Object.entries(C).filter(([k, v]) => v !== B[k]));
    if (a.r !== q.r) D.rol_id = rolDe.get(q)!;
    if (nueva && !x.vistos.has(nueva)) Object.assign(D, cifrada(q.u));
    if (Object.keys(D).length) await cambia(o, "usuario", id(q), { ...D, ...editor });
  }
  const quien = new Map(A.personas.map((q) => [q.n, id(q)]));
  for (const q of A.personas) for (const n of q.h ?? []) if (!quien.has(n)) quien.set(n, id(q));
  const de = (n: string): number | null => (n ? (quien.get(n) ?? yo) : null);
  if (x.cerradas?.size) await conFilas(o, "UPDATE s SET s.cerrada_en = @ahora FROM bodega.sesion AS s JOIN OPENJSON(@filas) WITH (id bigint) AS f ON f.id = s.id WHERE s.cerrada_en IS NULL;", [...x.cerradas].map((k) => ({ id: +k })), { ahora });

  // ───────────── Configuración ─────────────
  const k = A.cfg, k0 = partes.cfg, motivo = new Map<string, number>();
  const cfg = (c: typeof k): Campos => ({ margen_tipo: c.mt, margen_unidades: c.m, margen_porcentaje: c.pc, correo_frecuencia: c.fr, correo_hora: c.h, incluye_amarillos: c.am, correo_asunto: c.as, correo_mensaje: c.cu, reserva_dias: c.di });
  const K0 = cfg(k0), DK = Object.fromEntries(Object.entries(cfg(k)).filter(([c, v]) => v !== K0[c]));
  if (Object.keys(DK).length) await cambia(o, "configuracion", 1, { ...DK, ...editor });
  if (JSON.stringify(k.ml) !== JSON.stringify(k0.ml)) {
    await conFilas(o, `
      UPDATE t SET t.eliminado = 1, t.activo = 0 FROM bodega.correo_destinatario AS t WHERE t.eliminado = 0 AND NOT EXISTS (SELECT 1 FROM OPENJSON(@filas) WITH (m nvarchar(120)) AS f WHERE f.m = t.correo);
      UPDATE t SET t.eliminado = 0, t.activo = f.[on] FROM bodega.correo_destinatario AS t JOIN OPENJSON(@filas) WITH (m nvarchar(120), [on] bit) AS f ON f.m = t.correo;
      INSERT INTO bodega.correo_destinatario (correo, activo) SELECT f.m, f.[on] FROM OPENJSON(@filas) WITH (m nvarchar(120), [on] bit) AS f WHERE f.m IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bodega.correo_destinatario AS t WHERE t.correo = f.m);`,
      k.ml.length ? k.ml : [{ m: null }]);
  }
  if (JSON.stringify([k.ms, k.ma]) !== JSON.stringify([k0.ms, k0.ma])) {
    await conFilas(o, `
      UPDATE t SET t.activo = 0 FROM bodega.motivo AS t WHERE t.activo = 1 AND NOT EXISTS (SELECT 1 FROM OPENJSON(@filas) WITH (tipo varchar(6), nombre nvarchar(60)) AS f WHERE f.tipo = t.tipo AND f.nombre = t.nombre);
      UPDATE t SET t.activo = 1, t.nombre = f.nombre, t.orden = f.orden FROM bodega.motivo AS t JOIN OPENJSON(@filas) WITH (tipo varchar(6), nombre nvarchar(60), orden smallint) AS f ON f.tipo = t.tipo AND f.nombre = t.nombre;
      INSERT INTO bodega.motivo (tipo, nombre, orden) SELECT f.tipo, f.nombre, f.orden FROM OPENJSON(@filas) WITH (tipo varchar(6), nombre nvarchar(60), orden smallint) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.motivo AS t WHERE t.tipo = f.tipo AND t.nombre = f.nombre);`,
      [...k.ms.map((nombre, orden) => ({ tipo: "salida", nombre, orden })), ...k.ma.map((nombre, orden) => ({ tipo: "ajuste", nombre, orden }))]);
  }
  if (A.conteos.length || A.movs.some((m) => !x.vistos.has(m))) for (const m of await consulta(o, "SELECT id, tipo, nombre FROM bodega.motivo;")) motivo.set(`${m.tipo}|${m.nombre}`, m.id);
  for (const c of [...A.cambiosCfg].reverse()) await agrega(o, "registro_cambio", { entidad: "configuracion", entidad_id: 1, titulo: "cambió la configuración", antes: JSON.stringify(c.antes), ahora: JSON.stringify(c.ahora), creado_en: ahora, usuario_id: yo });

  // ───────────── Familias, productos y bodegas ─────────────
  const esSub = (y: object) => "f" in y && "n" in y && "a" in y && !("o" in y) && !("u" in y), esFam = (y: object) => "i" in y && "d" in y && "a" in y && !("x" in y);
  for (const f of quitados(esSub, A.subs)) await cambia(o, "subfamilia", f, { eliminado: true, activo: false, ...editor });
  for (const f of quitados(esFam, A.fams)) await cambia(o, "familia", f, { eliminado: true, activo: false, ...editor });
  await sincroniza("familia", A.fams, (f) => ({ codigo: f.c, nombre: f.n, descripcion: f.d, icono: f.i, activo: f.a }));
  const fam = new Map(A.fams.map((f) => [f.c, f]));
  await sincroniza("subfamilia", A.subs, (s) => ({ codigo: s.c, nombre: s.n, activo: s.a, familia_id: id(fam.get(s.f)!) }));

  // La familia y la subfamilia se comparan por nombre: si solo cambió el nombre, los productos no se tocan.
  const famPor = new Map(A.fams.map((f) => [f.n, id(f)])), subPor = new Map(A.subs.map((s) => [`${fam.get(s.f)!.n}|${s.n}`, id(s)]));
  const med = (t?: string | null): number | null => (t ? Math.round(numero(t) * 1000) / 1000 : null);
  const ficha = (q: Producto): Campos => ({
    nombre: q.d, unidad: q.um, formato: q.fo, lleva_stock: q.inv, minimo: q.mi ?? 0, minimo_original: q.mi0 ?? null, activo: q.ac,
    medida_de: q.md ? (q.md.t === "Producto" ? "producto" : "embalaje") : null, largo: med(q.md?.l), ancho: med(q.md?.a), alto: med(q.md?.h), medida_unidad: q.md?.u ?? null, peso: med(q.md?.p), peso_unidad: q.md?.pu ?? null,
  });
  const mudados: { id: number; f: number; s: number | null }[] = [];
  for (const q of A.prods) {
    const a = previo(q), lugar = { familia_id: famPor.get(q.f)!, subfamilia_id: subPor.get(`${q.f}|${q.s}`) ?? null }, C: Campos = { ...ficha(q), foto_id: idFoto(A.fotos[q.c]) };
    if (!a) { x.ids.set(q, await agrega(o, "producto", { codigo: q.c, ...C, ...lugar, ...autor })); continue; }
    const B: Campos = { ...ficha(a), foto_id: idFoto(partes.fotos[q.c]) }, D = Object.fromEntries(Object.entries(C).filter(([c, v]) => v !== B[c]));
    if (Object.keys(D).length) await cambia(o, "producto", id(q), { ...D, ...editor });
    if (a.f !== q.f || a.s !== q.s) mudados.push({ id: id(q), f: lugar.familia_id, s: lugar.subfamilia_id });
  }
  await conFilas(o, "UPDATE t SET t.familia_id = f.f, t.subfamilia_id = f.s, t.modificado_en = @ahora, t.modificado_por_id = @yo FROM bodega.producto AS t JOIN OPENJSON(@filas) WITH (id bigint, f bigint, s bigint) AS f ON f.id = t.id WHERE t.familia_id <> f.f OR ISNULL(t.subfamilia_id, 0) <> ISNULL(f.s, 0);", mudados, { ahora, yo });
  const prod = new Map(A.prods.map((q) => [q.c, id(q)]));

  const esBod = (y: object) => "x" in y && "t" in y && "r" in y && !("q" in y);
  for (const b of quitados(esBod, A.bodegas)) await cambia(o, "bodega", b, { eliminado: true, activo: false, ...editor });
  await sincroniza<Bodega>("bodega", A.bodegas, (b) => ({ codigo: b.c, nombre: b.n, direccion: b.d, tipo: b.t, orden: b.x, responsable_id: b.r ? (quien.get(b.r) ?? null) : null, foto_id: idFoto(b.ph), activo: b.a }));
  const bod = new Map(A.bodegas.map((b) => [b.n, b])), bodX = new Map(A.bodegas.map((b) => [b.x, id(b)]));

  // Cada producto con stock tiene una fila por bodega, aunque esté en 0.
  const faltan = A.prods.filter((q) => q.inv).flatMap((q) => A.bodegas.filter((b) => !x.filasStock.has(`${q.c}|${b.x}`)).map((b) => ({ p: id(q), b: id(b) })));
  await conFilas(o, "INSERT INTO bodega.stock (producto_id, bodega_id, condicion, cantidad, modificado_en) SELECT f.p, f.b, 'disponible', 0, @ahora FROM OPENJSON(@filas) WITH (p bigint, b bigint) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.stock AS t WHERE t.producto_id = f.p AND t.bodega_id = f.b AND t.condicion = 'disponible');", faltan, { ahora });

  // ───────────── Reservas, conteos y devoluciones ─────────────
  const cot = new Map(A.cots.map((c) => [c.id, id(c)]));
  const esDescarte = (y: object) => "r" in y && "k" in y && "w" in y;
  for (const d of quitados(esDescarte, A.descartes)) await cambia(o, "reserva_descarte", d, { repuesta_en: ahora, repuesta_por_id: yo });
  for (const d of A.descartes) if (!x.antes.has(d)) {
    const n = await agrega(o, "reserva_descarte", { pedido_id: cot.get(d.k)!, motivo: d.m, ...autor });
    await conFilas(o, "INSERT INTO bodega.reserva_descarte_linea (reserva_descarte_id, producto_id, cantidad) SELECT @id, f.p, f.q FROM OPENJSON(@filas) WITH (p bigint, q int) AS f;", d.r.map((r) => ({ p: prod.get(r.c)!, q: r.q })), { id: n });
  }
  const debe = (n: number, id_: string) => { if (n !== +id_.slice(4)) throw new Error(`El número ${id_} ya estaba tomado`); };
  for (const c of [...A.conteos].reverse()) {
    const a = previo<Conteo>(c), es = PASO[c.es];
    if (!a) { const n = await agrega(o, "conteo", { bodega_id: bodX.get(c.b)!, alcance: c.f, productos_elegidos: !!c.p, fecha: c.fe, estado: es, ...autor }); debe(n, c.id); x.ids.set(c, n); }
    else if (a.es !== c.es || a.fe !== c.fe) await cambia(o, "conteo", id(c), { estado: es, fecha: c.fe, ...(c.es === "r" ? { enviado_en: ahora } : c.es === "a" ? { aprobado_en: ahora, aprobado_por_id: yo } : {}) });
    const L = c.cs.map((q) => ({ p: prod.get(q)!, c: c.q[q] ?? null, s: c.q[q] == null ? null : (c.s?.[q] ?? 0), m: c.mo?.[q] ? (motivo.get(`ajuste|${c.mo[q]}`) ?? null) : null }));
    if (a && JSON.stringify([a.cs, a.q, a.s, a.mo]) === JSON.stringify([c.cs, c.q, c.s, c.mo])) continue;
    await conFilas(o, `
      UPDATE t SET t.contado = f.c, t.sistema = f.s, t.motivo_id = f.m FROM bodega.conteo_producto AS t JOIN OPENJSON(@filas) WITH (p bigint, c int, s int, m bigint) AS f ON f.p = t.producto_id WHERE t.conteo_id = @id;
      INSERT INTO bodega.conteo_producto (conteo_id, producto_id, contado, sistema, motivo_id) SELECT @id, f.p, f.c, f.s, f.m FROM OPENJSON(@filas) WITH (p bigint, c int, s int, m bigint) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.conteo_producto AS t WHERE t.conteo_id = @id AND t.producto_id = f.p);`, L, { id: id(c) });
  }
  /** Lo incompleto y lo dañado queda guardado aparte del stock que se ve. */
  const aparte: { d: Devolucion; b: number; cond: string; q: number }[] = [];
  for (const d of A.devs) {
    const a = previo<Devolucion>(d);
    if (!a) { const n = await agrega(o, "devolucion", { pedido_origen_id: cot.get(d.cot)!, pedido_id: cot.get(d.cot)!, producto_id: prod.get(d.c)!, cantidad: d.q, guia: corta(d.g, 40), motivo: corta(d.m, 300), fuera_de_cotizacion: !!d.x, ...autor }); debe(n, d.id); x.ids.set(d, n); continue; }
    const C: Campos = {};
    if (a.cot !== d.cot) C.pedido_id = d.cot ? cot.get(d.cot)! : null;
    if (!!a.x !== !!d.x) C.fuera_de_cotizacion = !!d.x;
    const cambio = JSON.stringify([a.e, a.bod, a.ob, a.done]) !== JSON.stringify([d.e, d.bod, d.ob, d.done]);
    if (cambio) Object.assign(C, { bodega_id: id(bod.get(d.bod!)!), observacion: d.ob ?? "", ...(a.done ? { corregida_en: ahora, corregida_por_id: yo } : { revisada_en: ahora, revisada_por_id: yo }) });
    if (Object.keys(C).length) await cambia(o, "devolucion", id(d), C);
    if (!cambio) continue;
    await conFilas(o, `
      UPDATE t SET t.cantidad = f.q FROM bodega.devolucion_resultado AS t JOIN OPENJSON(@filas) WITH (r varchar(5), q int) AS f ON f.r = t.resultado WHERE t.devolucion_id = @id;
      INSERT INTO bodega.devolucion_resultado (devolucion_id, resultado, cantidad) SELECT @id, f.r, f.q FROM OPENJSON(@filas) WITH (r varchar(5), q int) AS f WHERE f.q > 0 AND NOT EXISTS (SELECT 1 FROM bodega.devolucion_resultado AS t WHERE t.devolucion_id = @id AND t.resultado = f.r);`,
      ["nuevo", "usado", "falta", "malo"].map((r) => ({ r, q: d.e?.[r] ?? 0 })), { id: id(d) });
    for (const [r, cond] of [["falta", "incompleto"], ["malo", "danado"]] as const) {
      const S = new Map<number, number>(), B = a.done ? bod.get(a.bod!) : undefined, N = id(bod.get(d.bod!)!);
      if (B) S.set(id(B), -(a.e?.[r] ?? 0));
      S.set(N, (S.get(N) ?? 0) + (d.e?.[r] ?? 0));
      for (const [b, q] of S) if (q) aparte.push({ d, b, cond, q });
    }
  }

  // ───────────── Operaciones, movimientos y stock ─────────────
  const G = new Map<number, Movimiento[]>();
  for (const m of [...A.movs].reverse()) if (!x.vistos.has(m)) { const L = G.get(m.g!); if (L) L.push(m); else G.set(m.g!, [m]); }
  let primera = 0, libre = p.clave;
  const abre = async (tipo: string, y: Campos): Promise<number> => { const n = await agrega(o, "operacion", { clave: libre ?? randomUUID(), tipo, fecha: ahora, usuario_id: yo, ...y }); libre = null; primera ||= n; return n; };
  const mueve = (op: number, L: { p: number; b: number; d: string; q: number; s: number; e: boolean; i: boolean; m: string | null }[]) => conFilas(o, `
    INSERT INTO bodega.movimiento (operacion_id, producto_id, bodega_id, condicion, cantidad, saldo, mueve_stock, interno, motivo)
    SELECT @op, f.p, f.b, f.d, f.q, f.s, f.e, f.i, f.m FROM OPENJSON(@filas) WITH (n int, p bigint, b bigint, d varchar(10), q int, s int, e bit, i bit, m nvarchar(300)) AS f ORDER BY f.n;`, L.map((y, n) => ({ n, ...y })), { op });
  const suma = new Map<string, number>(), opDev = new Map<number, number>();
  for (const L of G.values()) {
    const m = L[0], tipo = TIPO[m.t], docs = tipo === "ajuste" || tipo === "estado" ? [] : documentos(m.doc), igual = L.every((y) => y.m === m.m), dev = tipo === "estado" ? +/(\d+)$/.exec(m.doc)![1] : null;
    const nom = tipo === "salida" ? [...k.ms].sort((a, b) => b.length - a.length).find((y) => m.m === y || m.m.startsWith(`${y}: `)) : undefined;
    const op = await abre(tipo, {
      pedido_id: m.k ? (cot.get(m.k) ?? null) : null, devolucion_id: dev, conteo_id: tipo === "ajuste" ? +/(\d+)$/.exec(m.doc)![1] : null, motivo_id: nom ? motivo.get(`salida|${nom}`)! : null,
      proveedor: docs.some((d) => d.tipo === "packing") ? corta(m.m, 80) : null, destinatario: tipo === "salida" && m.cl ? corta(m.cl, 200) : null, detalle: igual ? corta(m.m, 500) : "",
    });
    if (dev) opDev.set(dev, op);
    const D = docs.filter((d) => !(d.tipo === "cotizacion" && d.numero === m.k));
    await conFilas(o, "INSERT INTO bodega.operacion_documento (operacion_id, tipo, numero) SELECT @op, f.tipo, f.numero FROM OPENJSON(@filas) WITH (tipo varchar(10), numero nvarchar(80)) AS f;", D, { op });
    await mueve(op, L.map((y) => {
      const e = tipo !== "devolucion", b = bod.get(y.b)!, c = `${y.c}|${b.x}`;
      if (e) suma.set(c, (suma.get(c) ?? 0) + y.q);
      return { p: prod.get(y.c)!, b: id(b), d: "disponible", q: y.q, s: y.s, e, i: false, m: igual ? null : corta(y.m, 300) };
    }));
  }
  // Todo cambio de stock tiene su movimiento. Lo que la pantalla no muestra (lo que deja de venir en camino) queda como interno.
  const S: { p: number; b: number; a: number; n: number }[] = [], internos: Parameters<typeof mueve>[1] = [];
  for (const q of A.prods) (q.b ?? []).forEach((n, i) => {
    const c = `${q.c}|${i}`, a = x.stock.get(c) ?? 0, r = n - a - (suma.get(c) ?? 0);
    if (!bodX.has(i)) return;
    if (r) internos.push({ p: id(q), b: bodX.get(i)!, d: "disponible", q: r, s: n, e: true, i: true, m: "Dejó de venir en camino" });
    if (n !== a) S.push({ p: id(q), b: bodX.get(i)!, a, n });
  });
  if (internos.length) { if (!primera) throw new Error("Cambio de stock sin operación"); await mueve(primera, internos); }
  if (S.length) {
    const r = await conFilas(o, "UPDATE t SET t.cantidad = f.n, t.modificado_en = @ahora OUTPUT INSERTED.producto_id FROM bodega.stock AS t JOIN OPENJSON(@filas) WITH (p bigint, b bigint, a int, n int) AS f ON f.p = t.producto_id AND f.b = t.bodega_id WHERE t.condicion = 'disponible' AND t.cantidad = f.a;", S, { ahora });
    if (r.length !== S.length) throw new Error("El stock cambió mientras se guardaba");
  }
  for (const y of aparte) {
    const n = id(y.d), P = { p: prod.get(y.d.c)!, b: y.b, cond: y.cond, q: y.q, ahora };
    let op = opDev.get(n);
    if (!op) { op = await abre("estado", { devolucion_id: n, pedido_id: y.d.cot ? cot.get(y.d.cot)! : null, detalle: "" }); opDev.set(n, op); }
    const [f] = await consulta(o, `
      IF NOT EXISTS (SELECT 1 FROM bodega.stock WHERE producto_id = @p AND bodega_id = @b AND condicion = @cond) INSERT INTO bodega.stock (producto_id, bodega_id, condicion, cantidad) VALUES (@p, @b, @cond, 0);
      UPDATE bodega.stock SET cantidad = cantidad + @q, modificado_en = @ahora OUTPUT INSERTED.cantidad WHERE producto_id = @p AND bodega_id = @b AND condicion = @cond;`, P);
    await mueve(op, [{ p: P.p, b: y.b, d: y.cond, q: y.q, s: f.cantidad, e: true, i: true, m: null }]);
  }

  // ───────────── Cotizaciones ─────────────
  for (const c of A.cots) {
    const a = previo<Cotizacion>(c)!, L = c.it.map((i, n) => ({ c: i[0], q: i[2] - a.it[n][2], mas: Math.max(0, i[2] - Math.max(i[1], a.it[n][2])) })).filter((l) => l.q > 0);
    if (L.length) await conFilas(o, "INSERT INTO bodega.despacho_linea (operacion_id, producto_id, cantidad, de_mas, de_mas_motivo) SELECT @op, f.p, f.q, f.mas, f.w FROM OPENJSON(@filas) WITH (p bigint, q int, mas int, w nvarchar(200)) AS f;",
      L.map((l) => ({ p: prod.get(l.c)!, q: l.q, mas: l.mas, w: l.mas ? (x.deMas[l.c] ?? "Sin detalle") : null })), { op: primera });
    if (c.es === "Cerrada" && a.es !== "Cerrada") await cambia(o, "pedido", id(c), { cerrado_en: ahora, cerrado_por_id: yo, cierre_motivo: corta(c.ob.slice(a.ob ? a.ob.length + 2 : 0) || "Cerrada", 200) });
  }

  // ───────────── Notas, códigos, auditorías y stock bajo ─────────────
  for (const [ev, r] of Object.entries(A.revisiones)) for (const n of r.n) if (!x.vistos.has(n)) {
    const op = x.ops.get(+ev);
    if (!op) throw new Error("Nota sobre un documento que no existe");
    await agrega(o, "operacion_nota", { operacion_id: op, tipo: n.t ? "nota" : n.k!.startsWith("lo marcó") ? "marca" : "desmarca", texto: n.t ?? "", ...autor });
  }
  const cod = Object.entries(A.codigos).filter(([a, b]) => partes.codigos[a] !== b).map(([a, b]) => ({ c: a, p: prod.get(b)! }));
  await conFilas(o, `
    UPDATE t SET t.producto_id = f.p, t.modificado_en = @ahora, t.modificado_por_id = @yo FROM bodega.codigo_proveedor AS t JOIN OPENJSON(@filas) WITH (c nvarchar(80), p bigint) AS f ON f.c = t.codigo;
    INSERT INTO bodega.codigo_proveedor (codigo, producto_id, creado_en, creado_por_id) SELECT f.c, f.p, @ahora, @yo FROM OPENJSON(@filas) WITH (c nvarchar(80), p bigint) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.codigo_proveedor AS t WHERE t.codigo = f.c);`, cod, { ahora, yo });
  const bodC = new Map(A.bodegas.map((b) => [b.c, id(b)]));
  const mar = Object.entries(A.marcas).flatMap(([b, M]) => Object.entries(M).filter(([q, v]) => JSON.stringify(partes.marcas[b]?.[q]) !== JSON.stringify(v)).map(([q, v]) => ({ b: bodC.get(b), q, ok: v.ok, n: v.n })));
  await conFilas(o, `
    UPDATE t SET t.revisado = f.ok, t.nota = f.n, t.modificado_en = @ahora, t.modificado_por_id = @yo FROM bodega.auditoria_marca AS t JOIN OPENJSON(@filas) WITH (b bigint, q nvarchar(120), ok bit, n nvarchar(300)) AS f ON f.b = t.bodega_id AND f.q = t.punto;
    INSERT INTO bodega.auditoria_marca (bodega_id, punto, revisado, nota, modificado_en, modificado_por_id) SELECT f.b, f.q, f.ok, f.n, @ahora, @yo FROM OPENJSON(@filas) WITH (b bigint, q nvarchar(120), ok bit, n nvarchar(300)) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.auditoria_marca AS t WHERE t.bodega_id = f.b AND t.punto = f.q);`, mar, { ahora, yo });
  for (const a of A.auditorias) if (!x.vistos.has(a)) {
    const n = await agrega(o, "auditoria", { bodega_id: bodC.get(a.b)!, cerrada_en: ahora, cerrada_por_id: yo });
    await conFilas(o, "INSERT INTO bodega.auditoria_punto (auditoria_id, orden, texto, nota) SELECT @id, f.i, f.t, f.n FROM OPENJSON(@filas) WITH (i smallint, t nvarchar(400), n nvarchar(300)) AS f;", a.L.map(([t, m], i) => ({ i, t: corta(t, 400), n: m })), { id: n });
  }
  const cri = Object.keys({ ...A.critico.mail, ...A.critico.sg }).filter((c) => A.critico.mail[c] !== partes.critico.mail[c] || JSON.stringify(A.critico.sg[c]) !== JSON.stringify(partes.critico.sg[c]))
    .map((c) => { const s = A.critico.sg[c], m = A.critico.mail[c]; return { p: prod.get(c)!, e: s?.e ?? null, n: s?.n ?? "", w: s ? fecha(s.w) : null, a: s ? de(s.a) : null, m: m ? fecha(m) : null }; });
  await conFilas(o, `
    UPDATE t SET t.estado = f.e, t.nota = f.n, t.anotado_en = f.w, t.anotado_por_id = f.a, t.avisado_en = f.m FROM bodega.critico_seguimiento AS t JOIN OPENJSON(@filas) WITH (p bigint, e nvarchar(200), n nvarchar(200), w datetime2(0), a bigint, m datetime2(0)) AS f ON f.p = t.producto_id;
    INSERT INTO bodega.critico_seguimiento (producto_id, estado, nota, anotado_en, anotado_por_id, avisado_en) SELECT f.p, f.e, f.n, f.w, f.a, f.m FROM OPENJSON(@filas) WITH (p bigint, e nvarchar(200), n nvarchar(200), w datetime2(0), a bigint, m datetime2(0)) AS f WHERE NOT EXISTS (SELECT 1 FROM bodega.critico_seguimiento AS t WHERE t.producto_id = f.p);`, cri);

  // ───────────── Historial, avisos y correos ─────────────
  const R: { e: string; i: number; t: string; d: string; c: boolean; u: number | null }[] = [];
  const anota = (e: string, i: number, L: (Registro & { k?: string })[]) => { for (const l of L) if (!x.vistos.has(l)) R.push({ e, i, t: corta(l.t, 200), d: corta(l.d, 4000), c: l.k === "mail", u: de(l.a) }); };
  for (const q of A.prods) anota("producto", id(q), [...(q.lg ?? [])].reverse());
  for (const b of A.bodegas) anota("bodega", id(b), [...(b.lg ?? [])].reverse());
  for (const d of A.devs) anota("devolucion", id(d), d.log);
  for (const [c, L] of Object.entries(A.critico.log)) anota("critico", prod.get(c)!, L);
  await conFilas(o, "INSERT INTO bodega.registro_cambio (entidad, entidad_id, titulo, detalle, por_correo, creado_en, usuario_id) SELECT f.e, f.i, f.t, f.d, f.c, @ahora, f.u FROM OPENJSON(@filas) WITH (n int, e varchar(13), i bigint, t nvarchar(200), d nvarchar(4000), c bit, u bigint) AS f ORDER BY f.n;", R.map((r, n) => ({ n, ...r })), { ahora });
  await conFilas(o, "INSERT INTO bodega.notificacion (tipo, usuario_id, verbo, referencia, detalle, texto, enlace, permiso, creado_en) SELECT f.t, f.a, f.v, f.r, f.d, f.l, f.u, f.s, @ahora FROM OPENJSON(@filas) WITH (n int, t varchar(10), a bigint, v nvarchar(100), r nvarchar(300), d nvarchar(400), l nvarchar(4000), u nvarchar(300), s varchar(10)) AS f ORDER BY f.n;",
    [...A.avisos].reverse().map((a, n) => ({ n, t: a.t, a: de(a.a), v: corta(a.v, 100), r: corta(a.r, 300), d: corta(a.d, 400), l: corta(a.l, 4000), u: a.u, s: a.solo ?? null })), { ahora });
  for (const m of x.correos) {
    const n = await agrega(o, "correo_cola", { asunto: corta(m.asunto, 500), cuerpo: m.cuerpo, creado_en: ahora, proximo_intento_en: ahora });
    await conFilas(o, "INSERT INTO bodega.correo_cola_destinatario (correo_id, correo) SELECT DISTINCT @id, f.c FROM OPENJSON(@filas) WITH (c nvarchar(120)) AS f;", m.para.map((c) => ({ c })), { id: n });
  }
  if (A.diario !== partes.diario) {
    const dia = A.diario || ahora.slice(0, 10);
    await consulta(o, `
      UPDATE bodega.tarea_ejecucion SET terminada_en = @fin WHERE tarea = 'correo_diario' AND fecha = @dia;
      IF @@ROWCOUNT = 0 AND @fin IS NOT NULL INSERT INTO bodega.tarea_ejecucion (tarea, fecha, iniciada_en, terminada_en) VALUES ('correo_diario', @dia, @fin, @fin);`, { dia, fin: A.diario ? ahora : null });
  }
}
