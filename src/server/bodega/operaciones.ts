import "server-only";
import { despachado, resultadoEn, suma, type Clasif } from "@/lib/bodega/devoluciones";
import type { Devolucion } from "@/lib/bodega/tipos";
import { clave, fm } from "@/lib/bodega/util";
import { ahora, alcanza, avisar, avisarStock, bodega, calcular, db, contexto, mover, no, producto, proximo, type Linea } from "./almacen";
import { hoy } from "./hoy";

export type Docs = { guia: string; oc: string; hep: string; cot: string };
/** Los documentos como se guardan en el movimiento: "Guía 45931 · OC 4500123877". */
function documentos({ guia, oc, hep, cot }: Docs): string {
  return [
    guia && `Guía ${guia.replace(/^gu[ií]a\s*(de despacho)?\s*/i, "")}`, oc && `OC ${oc.replace(/^oc\s*/i, "")}`,
    hep && `HEP-${hep.replace(/^hep[\s-]*/i, "")}`, cot,
  ].filter(Boolean).join(" · ");
}
const lista = (L: { c: string; q: number }[]) => L.map((l) => `${fm(l.q)} de ${l.c}`).join(", ");
const cotizacion = (id: string) => calcular().C[id] ?? no(`No existe la cotización ${id}.`);

/** "cot 20874" → "COT20874". Un folio repetido lleva "-2". */
const numCot = (t: string) => { const n = t.replace(/[^\d-]/g, "").replace(/^-+|-+$/g, ""); return n && `COT${n}`; };

// ───────────── Despacho ─────────────

export function despachar(x: { cot: string; L: { c: string; de: [number, number][]; w: string }[]; docs: Docs; ob: string }, quien: string): void {
  const c = cotizacion(x.cot), d = db();
  if (c.di == null) no(`${c.id} está ${c.es.toLowerCase()}, no se puede despachar.`);
  const L: Linea[] = [], extra: string[] = [], ya = new Set<string>();
  for (const l of x.L) {
    const i = c.it.find((k) => k[0] === l.c) ?? no(`${l.c} no está en ${c.id}.`), q = l.de.reduce((s, k) => s + k[1], 0), mas = q - Math.max(0, i[1] - i[2]);
    if (ya.has(l.c)) no(`${l.c} viene repetido.`);
    ya.add(l.c);
    if (mas > 0) { if (!l.w) no(`Explica por qué va de más ${l.c}`); extra.push(`${fm(mas)} de ${l.c}, ${l.w}`); const y = contexto(); if (y) y.deMas[l.c] = l.w; }
    for (const [b, n] of l.de) if (n) { if (bodega(b).t === "tran") no("Lo que viene en camino no se puede despachar."); L.push({ c: l.c, x: b, q: n }); }
  }
  if (!L.length) no("Indica cuánto sale de al menos un producto");
  alcanza(L);
  const doc = documentos({ ...x.docs, cot: "" }) || c.id, de = extra.length ? `De más: ${extra.join(". ")}` : "";
  mover(L.map((l) => ({ ...l, q: -l.q })), { t: "DESPACHO COT", doc, k: c.id, cl: c.cl, m: [x.ob, de].filter(Boolean).join(". "), u: quien });
  const g = d.cots.find((k) => k.id === c.id)!, lleva = (cod: string) => producto(cod).inv;
  // Los servicios se dan por entregados con el despacho.
  for (const i of g.it) i[2] = lleva(i[0]) ? i[2] + L.filter((l) => l.c === i[0]).reduce((s, l) => s + l.q, 0) : Math.max(i[1], i[2]);
  g.es = g.it.every((i) => i[2] >= i[1]) ? "Completa" : "Parcial";
  avisar({
    t: "desp", a: quien, v: "despachó", r: c.id, d: `para ${c.cl}${extra.length ? ", con más de lo cotizado" : ""}`,
    l: `${lista(juntar(L))}. ${nombres({ ...x.docs, cot: c.id })}${de ? `. ${de}` : ""}`, u: `/despachar/${c.id}`,
  });
  avisarStock(L);
}
const juntar = (L: Linea[]) => [...L.reduce((m, l) => m.set(l.c, (m.get(l.c) ?? 0) + l.q), new Map<string, number>())].map(([c, q]) => ({ c, q }));
/** "Cotización COT20874, Guía de despacho 45932" */
const nombres = (x: Docs) => ([["Cotización", x.cot], ["Guía de despacho", x.guia], ["Orden de compra", x.oc], ["HEP", x.hep]] as const).filter((k) => k[1]).map((k) => k.join(" ")).join(", ");

export function cerrarConSaldo(id: string, motivo: string, quien: string): void {
  const c = cotizacion(id);
  if (c.di == null || !c.pc) no(`${id} ya no es un despacho parcial.`);
  const g = db().cots.find((k) => k.id === id)!;
  g.es = "Cerrada";
  g.ob = [g.ob, motivo].filter(Boolean).join(". ");
  avisar({ t: "cierre", a: quien, v: "cerró con saldo", r: id, d: `de ${c.cl}`, l: motivo, u: "/parciales" });
}

// ───────────── Entradas ─────────────

/** El código del proveedor queda asociado: la próxima planilla lo reconoce sola. */
export function recordarCodigo(fc: string, c: string): void {
  if (!producto(c).ac) no(`${c} está inactivo.`);
  const k = clave(fc);
  if (k) db().codigos[k] = c;
}

export function ingresar(x: { L: { c: string; q: number }[]; bod: number; prov: string; pl: string; fac: string; cot: string }, quien: string): void {
  const b = bodega(x.bod), d = db(), T = juntar(x.L.map((l) => ({ ...l, x: x.bod })));
  for (const l of T) { const p = producto(l.c); if (!p.inv || !p.ac || !p.b) no(`${l.c} no lleva stock.`); }
  const cot = numCot(x.cot);
  if (cot && !d.cots.some((c) => c.id === cot)) no("No existe esa cotización");
  // Lo que llega a una bodega deja de venir en camino.
  if (b.t !== "tran") for (const l of T) {
    let q = l.q;
    for (const k of d.bodegas) if (k.t === "tran") { const p = producto(l.c), n = Math.min(p.b![k.x] ?? 0, q); p.b![k.x] = (p.b![k.x] ?? 0) - n; q -= n; }
  }
  const fac = /^(di|fact)/i.test(x.fac) ? x.fac.replace(/^di\s*/i, "DI ").replace(/^fact(ura|\.)?\s*/i, "Fact. ") : `Fact. ${x.fac}`;
  mover(T.map((l) => ({ ...l, x: x.bod })), { t: "ENTRADA PACKING", doc: `${/^pl-/i.test(x.pl) ? x.pl.toUpperCase() : `PL-${x.pl}`} · ${fac}`, k: cot, m: x.prov, u: quien });
  avisar({ t: "ent", a: quien, v: "ingresó", r: lista(x.L.slice(0, 3)) + (x.L.length > 3 ? ` y ${x.L.length - 3} más` : ""), l: `Packing list ${x.pl}${x.cot ? `. Para ${cot}` : ""}. ${b.n}`, u: "/movimientos" });
}

// ───────────── Devoluciones ─────────────

const anota = (r: Devolucion, a: string, t: string, d = "") => { r.log.push({ a, w: ahora(), t, d }); };
const devolucion = (id: string) => db().devs.find((r) => r.id === id) ?? no("Esa devolución ya no existe.");

export function registrarDevolucion(x: { cot: string; L: { c: string; q: number; x: boolean }[]; motivo: string; det: string }, quien: string): void {
  const c = cotizacion(x.cot), d = db(), D = calcular(), S = despachado(c, d.movs, d.devs, D.P);
  if (!S.length) no(`${c.id} no tiene guías de despacho registradas.`);
  if (new Set(x.L.map((l) => l.c)).size !== x.L.length) no("Hay un producto repetido.");
  const m = x.motivo === "Otro" ? x.det : x.motivo + (x.det ? `, ${x.det}` : "");
  for (const l of x.L) {
    if (!D.V[l.c]) no(`${l.c} no lleva stock.`);
    if (l.x) continue;
    const s = S.find((k) => k.c === l.c) ?? no(`${l.c} no salió en ${c.id}.`);
    if (l.q > s.mx) no(s.mx === s.n ? `Solo se despacharon ${fm(s.n)} de ${l.c}` : `De ${l.c} quedan ${fm(s.mx)} por devolver`);
  }
  const central = D.guardan[0].x, porGuia = new Map<string, Linea[]>();
  for (const l of x.L) {
    const g = (S.find((k) => k.c === l.c) ?? S[0]).g;
    const r: Devolucion = { id: `DEV-${String(proximo("devolucion", () => Math.max(0, ...d.devs.map((y) => +y.id.slice(4))) + 1)).padStart(4, "0")}`, c: l.c, q: l.q, cl: c.cl, g, f: hoy(), m, cot: c.id, log: [], ...(l.x ? { x: true } : {}) };
    anota(r, quien, "Registró la devolución", m + (l.x ? `. No estaba en ${c.id}` : ""));
    d.devs.push(r);
    porGuia.set(g, [...(porGuia.get(g) ?? []), { c: l.c, x: central, q: l.q }]);
  }
  for (const [g, L] of porGuia) mover(L, { t: "DEVOLUCIÓN", doc: g ? `Guía ${g}` : c.id, k: c.id, cl: c.cl, m: `${m} · queda en revisión`, u: quien }, false);
  avisar({ t: "dev", a: quien, v: "registró una devolución de", r: lista(x.L), l: `${c.cl}. ${x.motivo}. ${c.id}`, u: "/revision" });
}

export function asociar(id: string, cot: string, quien: string): void {
  const r = devolucion(id);
  if (cot) { cotizacion(cot); r.cot = cot; anota(r, quien, "Asoció la cotización", cot); }
  else if (r.cot) { anota(r, quien, "Quitó la cotización", r.cot); r.cot = ""; delete r.x; }
}

type Rev = { id: string; e: Clasif; bod: string; ob: string };
const lugar = (n: string) => bodega((db().bodegas.find((b) => b.n === n) ?? no("Esa bodega ya no existe.")).x);
export function revisar(x: Rev, quien: string): void {
  const r = devolucion(x.id), b = lugar(x.bod), si = suma(x.e, true);
  if (r.done) no(`${r.id} ya fue revisada.`);
  if (suma(x.e) !== r.q) no("Las cantidades no suman lo que volvió.");
  Object.assign(r, { e: x.e, bod: b.n, ob: x.ob, done: 1 });
  if (si) mover([{ c: r.c, x: b.x, q: si }], { t: "CAMBIO DE ESTADO", doc: `Revisión ${r.id}`, k: r.cot, cl: r.cl, m: "En revisión → Disponible", u: quien });
  anota(r, quien, "Revisó la devolución", resultadoEn(r));
  avisar({ t: "rev", a: quien, v: "revisó", r: `${fm(r.q)} de ${r.c}`, l: `${resultadoEn(r)}. ${r.cl}`, u: "/devoluciones" });
}

export function corregir(x: Rev & { pq: string }, quien: string): void {
  const r = devolucion(x.id), b = lugar(x.bod);
  if (!r.done) no(`${r.id} todavía no se revisa.`);
  if (suma(x.e) !== r.q) no("Las cantidades no suman lo que volvió.");
  const antes = resultadoEn(r), a = db().bodegas.find((k) => k.n === r.bod), S = new Map<number, number>();
  // El stock cambia solo en la diferencia entre lo que se dijo antes y lo que se dice ahora.
  if (a) S.set(a.x, -suma(r.e, true));
  S.set(b.x, (S.get(b.x) ?? 0) + suma(x.e, true));
  const L = [...S].filter(([, q]) => q).map(([k, q]) => ({ c: r.c, x: k, q }));
  alcanza(L.filter((l) => l.q < 0).map((l) => ({ ...l, q: -l.q })));
  Object.assign(r, { e: x.e, bod: b.n, ob: x.ob, cor: true });
  for (const l of L) mover([l], { t: "CAMBIO DE ESTADO", doc: `Revisión ${r.id}`, k: r.cot, cl: r.cl, m: l.q > 0 ? "Corrección → Disponible" : suma(x.e, true) ? "Corrección, cambió de bodega" : "Disponible → Dañado", u: quien });
  anota(r, quien, "Corrigió la revisión", `${x.pq}. Antes: ${antes}. Ahora: ${resultadoEn(r)}`);
  avisar({ t: "rev", a: quien, v: "corrigió la revisión de", r: `${fm(r.q)} de ${r.c}`, l: `${r.cl}. ${x.pq}`, u: "/devoluciones" });
  avisarStock(L.filter((l) => l.q < 0).map((l) => ({ ...l, q: -l.q })));
}

// ───────────── Salida manual ─────────────

const PARA_CLIENTE = ["Garantía", "Reposición"];
export function sacar(x: { mo: string; det: string; docs: Docs; L: Linea[] }, quien: string): void {
  const cot = numCot(x.docs.cot), docs = { ...x.docs, cot }, doc = documentos(docs);
  if (!doc) no("Falta un documento: guía, orden de compra, HEP o cotización");
  if (!db().cfg.ms.includes(x.mo)) no("Ese motivo ya no existe. Elige otro.");
  if (x.mo === "Otro" && !x.det) no("Cuéntanos el motivo");
  for (const l of x.L) if (bodega(l.x).t === "tran") no("Lo que viene en camino no se puede sacar.");
  alcanza(x.L);
  const cl = PARA_CLIENTE.includes(x.mo) ? x.det : "";
  mover(x.L.map((l) => ({ ...l, q: -l.q })), { t: "SALIDA MANUAL", doc, cl, m: x.det && !cl ? `${x.mo}: ${x.det}` : x.mo, u: quien });
  avisar({ t: "sal", a: quien, v: "sacó", r: lista(x.L), d: "sin cotización", l: `${x.mo}. ${nombres(docs)}`, u: "/movimientos" });
  avisarStock(x.L);
}
