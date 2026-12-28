import "server-only";
import type { Ajustes, Bodega, Conteo, Cotizacion, Critico, Devolucion, EstadoCot, Medidas, Movimiento, Producto, Registro, RegistroCritico, Revision, Rol, TipoMov } from "@/lib/bodega/tipos";
import { dmy, pl } from "@/lib/bodega/util";
import { PM } from "@/lib/bodega/personas";
import { lotes, type Fila, type Origen } from "@/server/db/mssql";
import type { Almacen, Contexto } from "../almacen";

/** Cuánto historial se carga: movimientos, documentos cerrados y registros. Lo abierto se carga siempre. */
const DIAS = 365;
export const TIPO_MOV: Record<string, TipoMov> = { entrada: "ENTRADA PACKING", devolucion: "DEVOLUCIÓN", despacho: "DESPACHO COT", salida: "SALIDA MANUAL", ajuste: "AJUSTE CONTEO", estado: "CAMBIO DE ESTADO" };
export const PASOS: Record<string, Conteo["es"]> = { programado: "b", contando: "c", por_aprobar: "r", ajustado: "a" };
export const numero4 = (p: string, id: number): string => `${p}-${String(id).padStart(4, "0")}`;
export const urlFoto = (id: number | null): string | undefined => (id ? `/api/foto/${id}` : undefined);

/** Todas las fechas salen como texto de Santiago: "2026-12-25 23:01". */
const f = (c: string, n = c.split(".").pop()!) => `CONVERT(varchar(16), ${c}, 120) AS ${n}`;
const DESDE = "@desde";

const COMUN = `
SELECT p.id, p.codigo, p.nombre, f.nombre AS familia, s.nombre AS subfamilia, p.unidad, p.formato, p.lleva_stock, p.activo, p.minimo, p.minimo_original,
       p.medida_de, p.largo, p.ancho, p.alto, p.medida_unidad, p.peso, p.peso_unidad, p.foto_id, CONVERT(char(10), u.fecha, 120) AS ultimo
  FROM bodega.producto AS p JOIN bodega.familia AS f ON f.id = p.familia_id LEFT JOIN bodega.subfamilia AS s ON s.id = p.subfamilia_id
  LEFT JOIN (SELECT m.producto_id, MAX(o.fecha) AS fecha FROM bodega.movimiento AS m JOIN bodega.operacion AS o ON o.id = m.operacion_id WHERE o.tipo = 'entrada' AND m.interno = 0 GROUP BY m.producto_id) AS u ON u.producto_id = p.id
 ORDER BY p.id;
SELECT s.producto_id, b.orden, s.cantidad FROM bodega.stock AS s JOIN bodega.bodega AS b ON b.id = s.bodega_id WHERE s.condicion = 'disponible';
SELECT b.id, b.codigo, b.nombre, b.direccion, b.tipo, b.orden, u.nombre AS responsable, b.foto_id, b.activo, b.creado_por_id FROM bodega.bodega AS b LEFT JOIN bodega.usuario AS u ON u.id = b.responsable_id WHERE b.eliminado = 0 ORDER BY b.orden;
SELECT id, codigo, nombre, descripcion, icono, activo FROM bodega.familia WHERE eliminado = 0 ORDER BY id;
SELECT s.id, s.codigo, s.nombre, f.codigo AS familia, s.activo FROM bodega.subfamilia AS s JOIN bodega.familia AS f ON f.id = s.familia_id WHERE s.eliminado = 0 ORDER BY s.id;
SELECT id, nombre, es_admin FROM bodega.rol WHERE activo = 1 ORDER BY id;
SELECT rol_id, permiso FROM bodega.rol_permiso WHERE activo = 1;
SELECT u.id, u.usuario, u.nombre, u.correo, u.telefono, u.cargo, r.nombre AS rol, u.foto_id, u.clave_temporal, u.activo FROM bodega.usuario AS u JOIN bodega.rol AS r ON r.id = u.rol_id ORDER BY u.id;
SELECT margen_tipo, margen_unidades, margen_porcentaje, correo_frecuencia, CONVERT(char(5), correo_hora, 108) AS hora, incluye_amarillos, correo_asunto, correo_mensaje, reserva_dias FROM bodega.configuracion WHERE id = 1;
SELECT id, correo, activo FROM bodega.correo_destinatario WHERE eliminado = 0 ORDER BY id;
SELECT id, tipo, nombre FROM bodega.motivo WHERE activo = 1 ORDER BY tipo, orden, id;
SELECT v.id, v.numero, v.cliente, v.rut, TRIM(CONCAT(e.nombre, ' ', e.ap_paterno)) AS ejecutivo, CONVERT(char(10), v.aprobado_el, 120) AS aprobado_el, CONVERT(char(10), v.vence_el, 120) AS vence_el, v.estado, v.observaciones, v.cierre_motivo
  FROM bodega.v_pedido AS v LEFT JOIN cotizaciones.usuario AS e ON e.id = v.ejecutivo_id WHERE v.vence_el >= ${DESDE} ORDER BY v.id;
SELECT l.pedido_id, p.codigo, l.pedido, l.entregado FROM bodega.v_pedido_linea AS l JOIN bodega.pedido AS pe ON pe.id = l.pedido_id JOIN bodega.producto AS p ON p.id = l.producto_id WHERE pe.vence_el >= ${DESDE} ORDER BY l.pedido_id, l.producto_id;
SELECT r.id, v.numero, r.motivo, u.nombre AS quien, ${f("r.creado_en")} FROM bodega.reserva_descarte AS r JOIN bodega.v_pedido AS v ON v.id = r.pedido_id JOIN bodega.usuario AS u ON u.id = r.creado_por_id WHERE r.repuesta_en IS NULL AND v.vence_el >= ${DESDE} ORDER BY r.id DESC;
SELECT l.reserva_descarte_id, p.codigo, l.cantidad FROM bodega.reserva_descarte_linea AS l JOIN bodega.reserva_descarte AS r ON r.id = l.reserva_descarte_id AND r.repuesta_en IS NULL JOIN bodega.producto AS p ON p.id = l.producto_id;
SELECT d.id, p.codigo, d.cantidad, o.cliente, d.guia, CONVERT(char(10), d.creado_en, 120) AS creado, d.motivo, v.numero, d.fuera_de_cotizacion, d.revisada_en, d.corregida_en, b.nombre AS bodega, d.observacion
  FROM bodega.devolucion AS d JOIN bodega.producto AS p ON p.id = d.producto_id JOIN bodega.v_pedido AS o ON o.id = d.pedido_origen_id LEFT JOIN bodega.v_pedido AS v ON v.id = d.pedido_id LEFT JOIN bodega.bodega AS b ON b.id = d.bodega_id
 WHERE d.revisada_en IS NULL OR d.creado_en >= ${DESDE} ORDER BY d.id;
SELECT devolucion_id, resultado, cantidad FROM bodega.devolucion_resultado WHERE cantidad > 0;
SELECT k.id, b.orden, k.alcance, k.productos_elegidos, CONVERT(char(10), k.fecha, 120) AS fecha, k.estado, u.nombre AS quien FROM bodega.conteo AS k JOIN bodega.bodega AS b ON b.id = k.bodega_id JOIN bodega.usuario AS u ON u.id = k.creado_por_id WHERE k.estado <> 'ajustado' OR k.fecha >= ${DESDE} ORDER BY k.id DESC;
SELECT c.conteo_id, p.codigo, c.contado, c.sistema, m.nombre AS motivo FROM bodega.conteo_producto AS c JOIN bodega.conteo AS k ON k.id = c.conteo_id JOIN bodega.producto AS p ON p.id = c.producto_id LEFT JOIN bodega.motivo AS m ON m.id = c.motivo_id WHERE k.estado <> 'ajustado' OR k.fecha >= ${DESDE} ORDER BY c.conteo_id, c.producto_id;
SELECT m.id, m.operacion_id, ${f("o.fecha")}, o.tipo, p.codigo, m.cantidad, b.nombre AS bodega, m.saldo, COALESCE(m.motivo, NULLIF(o.detalle, N''), o.proveedor, N'') AS motivo, u.nombre AS quien, v.numero, COALESCE(o.destinatario, v.cliente, dv.cliente, N'') AS cliente, o.devolucion_id, o.conteo_id
  FROM bodega.movimiento AS m JOIN bodega.operacion AS o ON o.id = m.operacion_id JOIN bodega.producto AS p ON p.id = m.producto_id JOIN bodega.bodega AS b ON b.id = m.bodega_id JOIN bodega.usuario AS u ON u.id = o.usuario_id
  LEFT JOIN bodega.v_pedido AS v ON v.id = o.pedido_id LEFT JOIN bodega.devolucion AS d ON d.id = o.devolucion_id LEFT JOIN bodega.v_pedido AS dv ON dv.id = d.pedido_origen_id
 WHERE m.interno = 0 AND o.fecha >= ${DESDE} ORDER BY m.id DESC;
SELECT x.operacion_id, x.tipo, x.numero FROM bodega.operacion_documento AS x JOIN bodega.operacion AS o ON o.id = x.operacion_id WHERE o.fecha >= ${DESDE};
SELECT n.operacion_id, n.tipo, n.texto, u.nombre AS quien, ${f("n.creado_en")} FROM bodega.operacion_nota AS n JOIN bodega.usuario AS u ON u.id = n.creado_por_id JOIN bodega.operacion AS o ON o.id = n.operacion_id WHERE o.fecha >= ${DESDE} ORDER BY n.id;
SELECT r.entidad, r.entidad_id, r.titulo, r.detalle, r.por_correo, u.nombre AS quien, ${f("r.creado_en")} FROM bodega.registro_cambio AS r LEFT JOIN bodega.usuario AS u ON u.id = r.usuario_id WHERE r.entidad IN ('producto', 'bodega', 'devolucion', 'critico') AND r.creado_en >= ${DESDE} ORDER BY r.id;
SELECT p.codigo, c.estado, c.nota, ${f("c.anotado_en")}, u.nombre AS quien, ${f("c.avisado_en")} FROM bodega.critico_seguimiento AS c JOIN bodega.producto AS p ON p.id = c.producto_id LEFT JOIN bodega.usuario AS u ON u.id = c.anotado_por_id;
SELECT b.codigo, a.id, u.nombre AS quien, ${f("a.cerrada_en")} FROM bodega.auditoria AS a JOIN bodega.bodega AS b ON b.id = a.bodega_id AND b.eliminado = 0 JOIN bodega.usuario AS u ON u.id = a.cerrada_por_id ORDER BY a.id DESC;
SELECT auditoria_id, texto, nota FROM bodega.auditoria_punto ORDER BY auditoria_id, orden;
SELECT b.codigo, m.punto, m.revisado, m.nota FROM bodega.auditoria_marca AS m JOIN bodega.bodega AS b ON b.id = m.bodega_id AND b.eliminado = 0;
SELECT c.codigo, p.codigo AS producto FROM bodega.codigo_proveedor AS c JOIN bodega.producto AS p ON p.id = c.producto_id;
SELECT TOP (1) CONVERT(char(10), fecha, 120) AS fecha FROM bodega.tarea_ejecucion WHERE tarea = 'correo_diario' AND terminada_en IS NOT NULL ORDER BY fecha DESC;
SELECT s.id, u.usuario, s.navegador, ${f("s.usada_en")}, ${f("s.ingreso_anterior_en")}, DATEDIFF(second, SYSDATETIME(), s.vence_en) AS queda FROM bodega.sesion AS s JOIN bodega.usuario AS u ON u.id = s.usuario_id WHERE s.cerrada_en IS NULL AND s.vence_en > SYSDATETIME() AND (@yo IS NULL OR s.usuario_id = @yo);`;

/** Solo para las pantallas. */
/** Espera el turno: `Shared` para mirar, `Exclusive` para escribir. Se suelta al terminar la transacción. */
export const OCUPADO = 51999;
export const turno = (modo: "Exclusive" | "Shared"): string => `DECLARE @turno int; EXEC @turno = sys.sp_getapplock @Resource = N'bodega', @LockMode = '${modo}', @LockOwner = 'Transaction', @LockTimeout = 15000; IF @turno < 0 THROW ${OCUPADO}, 'Sin turno', 1;`;
const PANTALLA = `
SELECT TOP (300) n.id, n.tipo, u.nombre AS quien, n.verbo, n.referencia, n.detalle, n.texto, n.enlace, n.permiso, ${f("n.creado_en")}, DATEDIFF(second, n.creado_en, SYSDATETIME()) AS hace,
       CASE WHEN n.creado_en < yo.creado_en OR EXISTS (SELECT 1 FROM bodega.notificacion_lectura AS l WHERE l.usuario_id = yo.id AND l.notificacion_id = n.id) THEN 1 ELSE 0 END AS leida
  FROM bodega.notificacion AS n CROSS JOIN (SELECT id, creado_en FROM bodega.usuario WHERE id = @yo) AS yo LEFT JOIN bodega.usuario AS u ON u.id = n.usuario_id ORDER BY n.id DESC;
SELECT p.codigo, COUNT(*) AS veces FROM bodega.movimiento AS m JOIN bodega.operacion AS o ON o.id = m.operacion_id JOIN bodega.producto AS p ON p.id = m.producto_id WHERE o.tipo = 'despacho' AND m.interno = 0 AND o.fecha >= DATEADD(day, -30, SYSDATETIME()) GROUP BY p.codigo;
SELECT ver_mis_cambios, aviso_escritorio, aviso_sonido FROM bodega.usuario WHERE id = @yo;
SELECT tipo, nivel FROM bodega.notificacion_preferencia WHERE usuario_id = @yo;`;
/** Solo para guardar: claves cifradas (nunca salen del servidor) y los próximos números. */
const GUARDAR = `
SELECT usuario, clave_hash, clave_temporal FROM bodega.usuario;
SELECT OBJECT_NAME(object_id) AS tabla, CAST(last_value AS bigint) AS ultimo FROM sys.identity_columns WHERE object_id IN (OBJECT_ID(N'bodega.conteo'), OBJECT_ID(N'bodega.devolucion'), OBJECT_ID(N'bodega.reserva_descarte'));
SELECT MAX(orden) AS orden FROM bodega.bodega;`;

const coma = (n: number | null): string => (n === null ? "" : String(n).replace(".", ","));
const w = (x: string): string => `${dmy(x.slice(0, 10))} ${x.slice(11)}`;
const grupos = (L: Fila[], k: string): Map<number, Fila[]> => { const M = new Map<number, Fila[]>(); for (const x of L) { const a = M.get(x[k]); if (a) a.push(x); else M.set(x[k], [x]); } return M; };
const ORDEN_DOC = ["packing", "factura", "guia", "oc", "hep", "cotizacion"], ANTES_DOC: Record<string, string> = { guia: "Guía ", oc: "OC ", hep: "HEP-", packing: "", factura: "", cotizacion: "" };

/** Arma lo guardado con la misma forma que usan las pantallas y las operaciones. */
export async function leerAlmacen(o: Origen, x: { desde: string; /** El usuario que mira; vacío al guardar. */ yo: string; guardar: boolean }): Promise<Almacen & { x: Contexto }> {
  // Para mirar, turno y lectura van en un solo viaje: el servidor puede estar lejos.
  const R = await lotes(o, x.guardar ? `DECLARE @yo bigint;${COMUN}${GUARDAR}` : `SET XACT_ABORT ON; BEGIN TRAN; ${turno("Shared")} DECLARE @yo bigint = (SELECT id FROM bodega.usuario WHERE usuario = @quien);${COMUN}${PANTALLA} COMMIT;`, { desde: x.desde, quien: x.yo });
  let n = 0;
  const sig = () => R[n++];
  const ids = new Map<object, number>(), antes = new Map<object, string>(), vistos = new WeakSet<object>();
  const nota = <T extends object>(y: T, id: number): T => { ids.set(y, id); return y; };

  const P = sig(), S = sig(), porId = new Map<number, Producto>(), fotos: Record<string, string> = {};
  const filasStock = new Set<string>();
  const prods = P.map((p): Producto => {
    const md: Medidas | null = p.medida_de ? { t: p.medida_de === "producto" ? "Producto" : "Embalaje", l: coma(p.largo), a: coma(p.ancho), h: coma(p.alto), u: p.medida_unidad ?? "cm", p: coma(p.peso), pu: p.peso_unidad ?? "kg" } : null;
    const q: Producto = { c: p.codigo, o: p.id, d: p.nombre, f: p.familia, s: p.subfamilia ?? "—", fo: p.formato, inv: p.lleva_stock, ac: p.activo, ul: p.ultimo ?? "", um: p.unidad, md, mi: p.minimo, ...(p.minimo_original === null ? {} : { mi0: p.minimo_original }) };
    if (p.foto_id) fotos[q.c] = urlFoto(p.foto_id)!;
    porId.set(p.id, q);
    return nota(q, p.id);
  });
  for (const s of S) { const p = porId.get(s.producto_id)!; (p.b ??= [])[s.orden] = s.cantidad; filasStock.add(`${p.c}|${s.orden}`); }
  for (const p of prods) if (p.b) for (let i = 0; i < p.b.length; i++) p.b[i] ??= 0;

  const bodegas = sig().map((b) => nota<Bodega>({ c: b.codigo, n: b.nombre, d: b.direccion, r: b.responsable ?? "", a: b.activo, x: b.orden, t: b.tipo, ...(b.foto_id ? { ph: urlFoto(b.foto_id) } : {}), ...(b.creado_por_id ? { nueva: true } : {}) }, b.id));
  const fams = sig().map((k) => nota({ c: k.codigo as string, n: k.nombre as string, d: k.descripcion as string, i: k.icono as string, a: k.activo as boolean }, k.id));
  const subs = sig().map((k) => nota({ c: k.codigo as string, n: k.nombre as string, f: k.familia as string, a: k.activo as boolean }, k.id));
  const RO = sig(), RP = grupos(sig(), "rol_id");
  const roles = RO.map((r) => nota<Rol>({ n: r.nombre, p: PM.map((q) => !!RP.get(r.id)?.some((y) => y.permiso === q[3])), ...(r.es_admin ? { fx: true } : {}) }, r.id));
  const temporales = new Map<string, boolean>();
  const personas = sig().map((p) => { temporales.set(p.usuario, p.clave_temporal); return nota({ u: p.usuario as string, n: p.nombre as string, m: p.correo as string, r: p.rol as string, t: p.telefono as string, c: p.cargo as string, a: p.activo as boolean, ...(p.foto_id ? { f: urlFoto(p.foto_id) } : {}) }, p.id); });
  const k = sig()[0], ML = sig(), MO = sig();
  if (!k) throw new Error("Falta la configuración: ejecute la migración 007.");
  const de = (t: string) => MO.filter((m) => m.tipo === t).map((m) => m.nombre as string);
  const cfg: Ajustes = { mt: k.margen_tipo, m: k.margen_unidades, pc: k.margen_porcentaje, fr: k.correo_frecuencia, h: k.hora, am: k.incluye_amarillos, ml: ML.map((m) => ({ m: m.correo, on: m.activo })), as: k.correo_asunto, cu: k.correo_mensaje, di: k.reserva_dias, ms: de("salida"), ma: de("ajuste") };

  const CO = sig(), CL = grupos(sig(), "pedido_id");
  const cots = CO.map((c) => nota<Cotizacion>({ id: c.numero, cl: c.cliente, rut: c.rut, ej: c.ejecutivo, ap: c.aprobado_el, ve: c.vence_el, es: c.estado as EstadoCot, ob: [c.observaciones, c.cierre_motivo].filter(Boolean).join(". "), it: (CL.get(c.id) ?? []).map((l) => [l.codigo, l.pedido, l.entregado]) }, c.id));
  const DE = sig(), DL = grupos(sig(), "reserva_descarte_id");
  const descartes = DE.map((d) => nota({ id: d.id as number, k: d.numero as string, r: (DL.get(d.id) ?? []).map((l) => ({ c: l.codigo as string, q: l.cantidad as number })), m: d.motivo as string, a: d.quien as string, w: dmy(d.creado_en.slice(0, 10)), h: d.creado_en.slice(11) as string }, d.id));
  const DV = sig(), DR = grupos(sig(), "devolucion_id"), devPor = new Map<number, Devolucion>();
  const devs = DV.map((d) => {
    const e = Object.fromEntries((DR.get(d.id) ?? []).map((r) => [r.resultado, r.cantidad]));
    const r: Devolucion = { id: numero4("DEV", d.id), c: d.codigo, q: d.cantidad, cl: d.cliente, g: d.guia, f: d.creado, m: d.motivo, cot: d.numero ?? "", ...(d.fuera_de_cotizacion ? { x: true } : {}), ...(d.revisada_en ? { done: 1, e, bod: d.bodega, ob: d.observacion } : {}), ...(d.corregida_en ? { cor: true } : {}), log: [] };
    devPor.set(d.id, r);
    return nota(r, d.id);
  });
  const KO = sig(), KP = grupos(sig(), "conteo_id");
  const conteos = KO.map((c): Conteo => {
    const L = KP.get(c.id) ?? [], y = L.filter((l) => l.contado !== null), es = PASOS[c.estado], K: Conteo = {
      id: numero4("CNT", c.id), b: c.orden, f: c.alcance, p: c.productos_elegidos, cs: L.map((l) => l.codigo), fe: c.fecha, u: c.quien, es,
      q: Object.fromEntries(y.map((l) => [l.codigo, l.contado])), s: Object.fromEntries(y.map((l) => [l.codigo, l.sistema])), mo: Object.fromEntries(L.filter((l) => l.motivo).map((l) => [l.codigo, l.motivo])), nv: true,
    };
    if (es === "a") { const D = y.filter((l) => l.contado !== l.sistema); K.d = D.map((l) => [l.codigo, l.sistema, l.contado]); K.ok = y.filter((l) => l.contado === l.sistema).map((l) => l.codigo); K.n = D.reduce((s, l) => s + l.contado - l.sistema, 0); }
    return nota(K, c.id);
  });

  const MV = sig(), MD = grupos(sig(), "operacion_id"), evento = new Map<number, number>(), ops = new Map<number, number>();
  const movs = MV.map((m): Movimiento => {
    const D = (MD.get(m.operacion_id) ?? []).sort((a, b) => ORDEN_DOC.indexOf(a.tipo) - ORDEN_DOC.indexOf(b.tipo)).map((d) => ANTES_DOC[d.tipo] + d.numero).join(" · ");
    const doc = D || (m.conteo_id ? `Conteo ${numero4("CNT", m.conteo_id)}` : m.tipo === "estado" ? `Revisión ${numero4("DEV", m.devolucion_id)}` : m.numero ?? "Stock inicial");
    evento.set(m.operacion_id, m.id); // van del último al primero: queda el menor
    const v: Movimiento = { id: m.id, g: m.operacion_id, f: m.fecha.slice(0, 10), h: m.fecha.slice(11), t: TIPO_MOV[m.tipo], c: m.codigo, q: m.cantidad, b: m.bodega, doc, k: m.tipo === "salida" ? "" : m.numero ?? "", cl: m.tipo === "ajuste" ? "" : m.cliente, m: m.motivo, u: m.quien, s: m.saldo };
    vistos.add(v);
    return v;
  });
  for (const [op, ev] of evento) ops.set(ev, op);
  const revisiones: Record<string, Revision> = {};
  for (const y of sig()) {
    const ev = evento.get(y.operacion_id);
    if (!ev) continue;
    const r = (revisiones[ev] ??= { n: [], m: false }), z = { a: y.quien, w: w(y.creado_en), ...(y.tipo === "nota" ? { t: y.texto } : { k: y.tipo === "marca" ? "lo marcó para revisar" : "quitó la marca" }) };
    if (y.tipo !== "nota") r.m = y.tipo === "marca";
    vistos.add(z); r.n.push(z);
  }

  const critico: Critico = { mail: {}, log: {}, sg: {} }, bodPor = new Map(bodegas.map((b) => [ids.get(b)!, b]));
  for (const r of sig()) {
    const z: Registro = { a: r.quien ?? "", w: w(r.creado_en), t: r.titulo, d: r.detalle };
    vistos.add(z);
    if (r.entidad === "producto") (porId.get(r.entidad_id)!.lg ??= []).unshift(z);
    else if (r.entidad === "bodega") { const b = bodPor.get(r.entidad_id); if (b) (b.lg ??= []).unshift(z); }
    else if (r.entidad === "devolucion") devPor.get(r.entidad_id)?.log.push(z);
    else (critico.log[porId.get(r.entidad_id)!.c] ??= []).push(r.por_correo ? Object.assign(z, { k: "mail" }) as RegistroCritico : z);
  }
  for (const c of sig()) {
    if (c.avisado_en) critico.mail[c.codigo] = w(c.avisado_en);
    if (c.estado) critico.sg[c.codigo] = { e: c.estado, n: c.nota, w: w(c.anotado_en), a: c.quien ?? "" };
  }
  const AU = sig(), AP = grupos(sig(), "auditoria_id");
  const auditorias = AU.map((a) => { const L = AP.get(a.id) ?? [], y = { b: a.codigo as string, a: a.quien as string, w: w(a.cerrada_en), t: L.length ? pl(L.length, "punto revisado", "puntos revisados") : "Todo en orden", L: L.map((q): [string, string] => [q.texto, q.nota]) }; vistos.add(y); return y; });
  const marcas: Almacen["marcas"] = {};
  for (const m of sig()) (marcas[m.codigo] ??= {})[m.punto] = { ok: m.revisado, n: m.nota };
  const codigos: Record<string, string> = Object.fromEntries(sig().map((c) => [c.codigo, c.producto]));
  const diario = (sig()[0]?.fecha as string | undefined) ?? "", ahora = Date.now();
  const sesiones: Contexto["sesiones"] = new Map(sig().map((s) => [String(s.id), { u: s.usuario, ua: s.navegador, f: s.usada_en.slice(0, 10), h: s.usada_en.slice(11), ing: s.ingreso_anterior_en ?? "", exp: ahora + s.queda * 1000 }]));

  const X: Contexto = { ids, antes, vistos, ops, filasStock, stock: new Map(prods.flatMap((p) => (p.b ?? []).map((q, i): [string, number] => [`${p.c}|${i}`, q]))), claves: new Map(), temporales, sesiones, fotosNuevas: new Map(), correos: [], deMas: {}, prox: { conteo: 1, devolucion: 1, reserva_descarte: 1, orden: 0 }, serie: [], top: {}, pref: null };
  const A: Almacen & { x: Contexto } = {
    cots, prods, movs, devs, conteos, bodegas, avisos: [], revisiones, cfg, fotos, codigos, fams, subs, auditorias, marcas, responsables: personas.filter((p) => p.a).map((p) => p.n), personas, roles,
    cambiosCfg: [], diario, descartes, critico, leidos: new Map(), viejos: new Set(), x: X,
  };
  if (x.guardar) {
    for (const c of sig()) { const [, sal, hash] = c.clave_hash.split("$"); X.claves.set(c.usuario, { salt: Buffer.from(sal, "base64url"), hash: Buffer.from(hash, "base64url"), tmp: c.clave_temporal }); }
    for (const c of X.claves.values()) vistos.add(c);
    for (const t of sig()) X.prox[t.tabla as "conteo"] = (t.ultimo ?? 0) + 1;
    X.prox.orden = (sig()[0].orden ?? -1) + 1;
    // Cómo estaba cada cosa: al guardar se escribe solo lo que cambió.
    for (const y of ids.keys()) antes.set(y, JSON.stringify(y));
    X.partes = JSON.stringify({ cfg, codigos, marcas, fotos, critico: { mail: critico.mail, sg: critico.sg }, diario });
  } else {
    A.avisos = sig().map((a) => { if (a.leida) A.viejos.add(a.id); return { i: a.id, t: a.tipo, a: a.quien ?? "", v: a.verbo, r: a.referencia, d: a.detalle, l: a.texto, u: a.enlace, f: a.creado_en.slice(0, 10), h: a.creado_en.slice(11), en: ahora - a.hace * 1000, ...(a.permiso ? { solo: a.permiso } : {}) }; });
    X.top = Object.fromEntries(sig().map((t) => [t.codigo, t.veces]));
    const p = sig()[0], L = sig();
    X.pref = { mine: !!p?.ver_mis_cambios, desk: !!p?.aviso_escritorio, sound: !!p?.aviso_sonido, lv: Object.fromEntries(L.map((y) => [y.tipo, y.nivel])) };
  }
  return A;
}
export const desdeCuando = (hoy: string): string => new Date(Date.parse(`${hoy}T00:00:00Z`) - DIAS * 864e5).toISOString().slice(0, 10);
