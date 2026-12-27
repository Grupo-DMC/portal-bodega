import type { Icono } from "@/components/bodega/iconos";
import type { Movimiento, Revision, TipoMov } from "./tipos";
import type { Datos as Base } from "./stock";
import { dias, dmy, MESES, norm, SEMANA, utc } from "./util";

type Datos = Base & { revisiones: Record<string, Revision> };

/** ícono, nombre, verbo y color de cada tipo. */
export const TIPO: Record<TipoMov, { i: Icono; n: string; v: string; k: string }> = {
  "ENTRADA PACKING": { i: "llega", n: "Entrada de mercadería", v: "ingresó", k: "en" },
  "DEVOLUCIÓN": { i: "vuelve", n: "Devolución", v: "registró la devolución de", k: "de" },
  "DESPACHO COT": { i: "camion", n: "Despacho", v: "despachó", k: "sa" },
  "SALIDA MANUAL": { i: "saca", n: "Salida manual", v: "sacó", k: "sa" },
  "AJUSTE CONTEO": { i: "ajuste", n: "Ajuste de conteo", v: "ajustó", k: "aj" },
  "CAMBIO DE ESTADO": { i: "e_malo", n: "Producto dañado", v: "dejó como dañado", k: "ma" },
};

/** Movimiento con su control: `an` antes, `pv` lo que dejó el anterior, `es` lo esperado, `ok` si calza. */
export type Fila = Movimiento & { an: number; pv?: number; es?: number; ok?: boolean; e: Evento };
/** Un documento en un momento, con uno o más productos. */
export type Evento = { id: number; f: string; h: string; t: TipoMov; doc: string; k: string; cl: string; m: string; u: string; D: string[]; L: Fila[] };
export type FiltroMov = { s: string; f: Record<string, string>; dia: string };

export function kardex(movs: Movimiento[]): { R: Fila[]; EV: Evento[] } {
  const by = new Map<string, Evento>(), EV: Evento[] = [];
  const R = movs.map((m): Fila => {
    const k = m.g ? `g${m.g}` : m.f + m.h + m.t + m.doc;
    let e = by.get(k);
    if (!e) { e = { id: m.id, f: m.f, h: m.h, t: m.t, doc: m.doc, k: m.k, cl: m.cl, m: m.m, u: m.u, D: m.doc.split(" · "), L: [] }; by.set(k, e); EV.push(e); }
    e.id = Math.min(e.id, m.id);
    const r = { ...m, an: 0, e };
    e.L.push(r);
    return r;
  });
  // El saldo anterior más el movimiento tiene que dar el saldo; una devolución no suma hasta revisarla.
  const u = new Map<string, number>();
  for (let i = R.length - 1; i >= 0; i--) {
    const r = R[i], k = r.c + r.b, x = r.t === "DEVOLUCIÓN" ? 0 : r.q, pv = u.get(k);
    r.an = r.s - x;
    if (pv !== undefined) { r.pv = pv; r.es = pv + x; r.ok = r.es === r.s; }
    u.set(k, r.s);
  }
  return { R, EV };
}

export const docs = (e: Evento): string[] => (e.k && !e.D.includes(e.k) ? [...e.D, e.k] : e.D);
/** Lo que una revisión devuelve al stock también es un cambio de estado, pero hacia arriba. */
export const tipoDe = (m: { t: TipoMov; q?: number; L?: { q: number }[] }) =>
  m.t === "CAMBIO DE ESTADO" && (m.q ?? m.L?.[0]?.q ?? 0) > 0 ? VUELVE : TIPO[m.t];
const VUELVE = { i: "vuelve" as Icono, n: "Vuelve al stock", v: "devolvió al stock", k: "de" };
export const nombreDoc = (t: string): string =>
  t.replace(/^COT/, "Cotización COT").replace(/^PL-/, "Packing list PL-").replace(/^OC /, "Orden de compra ").replace(/^Fact\. /, "Factura ").replace(/^HEP-/, "HEP ");
export const iconoDoc = (t: string): Icono =>
  /^Guía/.test(t) ? "guia" : /^OC/.test(t) ? "oc" : /^HEP/.test(t) ? "hep" : /^(Fact|DI)/.test(t) ? "fac" : /^PL/.test(t) ? "excel" : /^Conteo/.test(t) ? "ajuste" : "cot";
export const noCalza = (e: Evento): boolean => e.L.some((r) => r.ok === false);
const hacia = (e: Evento) => (e.t === "DESPACHO COT" || e.t === "SALIDA MANUAL" ? " para " : " de ");
export const titulo = (e: Evento): string => tipoDe(e).n + (e.cl ? hacia(e) + e.cl : "");
export const paraQuien = (e: Evento): string => (e.cl ? hacia(e) + e.cl.replace(/\.$/, "") : "");
export const sinCola = (m: string): string => m.replace(/ · queda en revisión/, "");
export function nombreDia(f: string, hoy: string): string {
  const x = new Date(utc(f)), n = dias(f, hoy), w = SEMANA[x.getUTCDay()];
  return `${n === 0 ? "Hoy, " : n === 1 ? "Ayer, " : ""}${n === 0 || n === 1 ? w.toLowerCase() : w} ${x.getUTCDate()} de ${MESES[x.getUTCMonth()]}`;
}

export function pasa(r: Fila, { s, f }: FiltroMov, d: Pick<Datos, "P" | "hoy">, rev: Record<string, Revision>): boolean {
  const e = r.e, x = rev[e.id], q = norm(s.trim());
  return (!q || norm([r.c, d.P[r.c]?.d ?? "", r.doc, nombreDoc(e.D[0]), r.k, r.cl, r.m, r.u, tipoDe(r).n].join(" ")).includes(q))
    && (!f.ti || r.t === f.ti) && (!f.pr || r.c === f.pr) && (!f.us || r.u === f.us) && (!f.cl || r.cl === f.cl) && (!f.bo || r.b === f.bo)
    && (!f.fe || dias(r.f, d.hoy) <= +f.fe)
    && (!f.re || (f.re === "no" ? r.ok === false : f.re === "nt" ? !!x?.n.length : !!x?.m));
}
export const eventos = (L: Fila[]): Evento[] => [...new Set(L.map((r) => r.e))];

/** Curva del stock total de un producto en los últimos 30 días. */
export function curva(c: string, d: Datos, R: Fila[]) {
  const v = d.V[c], HOY = utc(d.hoy), P: [number, number][] = [];
  let t = v.di;
  for (const r of R) if (r.c === c) { P.push([utc(r.f) + +r.h.slice(0, 2) * 36e5, t]); if (r.t !== "DEVOLUCIÓN") t -= r.q; }
  if (!P.length) return null;
  P.reverse();
  const x0 = HOY - 30 * 864e5, x1 = HOY + 864e5, mx = Math.max(...P.map((p) => p[1]), t, v.mi) * 1.12;
  const X = (a: number) => (((Math.max(a, x0) - x0) / (x1 - x0)) * 1000).toFixed(1), Y = (n: number) => (120 - (n / mx) * 116).toFixed(1);
  return { s: `M0 ${Y(t)}${P.map((p) => `H${X(p[0])}V${Y(p[1])}`).join("")}H1000`, min: Y(v.mi), antes: t };
}

export function filaCsv(r: Fila, d: Datos): (string | number)[] {
  const x = d.revisiones[r.e.id];
  return [dmy(r.f), r.h, tipoDe(r).n, r.c, d.P[r.c]?.d ?? "", r.an, r.q, r.s, r.b, r.doc, r.k, r.cl, r.m, r.u,
    r.ok == null ? "Sin movimiento anterior" : r.ok ? "Sí" : `No, esperaba ${r.es}`,
    x ? (x.m ? "[Revisar] " : "") + x.n.map((n) => n.t).filter(Boolean).join(" / ") : ""];
}
