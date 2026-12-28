import "server-only";
import { contados, diferencias, nombreBodega, queSeCuenta } from "@/lib/bodega/conteos";
import { listado } from "@/lib/bodega/productos";
import type { Conteo } from "@/lib/bodega/tipos";

import { avisar, avisarStock, bodega, calcular, cuanto, db, mover, no, proximo } from "./almacen";
import { hoy } from "./hoy";

const conteo = (id: string): Conteo => db().conteos.find((k) => k.id === id) ?? no("Ese conteo ya no existe.");
const debe = (k: Conteo, ...es: Conteo["es"][]): void => { if (!es.includes(k.es)) no(`${k.id} cambió de estado. Revisa cómo quedó.`); };

export function crearConteo(x: { b: number; f: string; p: boolean; cs: string[]; fe: string }, quien: string): { id: string } {
  const d = db(), V = calcular().V, cs = [...new Set(x.cs)];
  bodega(x.b);
  for (const c of cs) if (!V[c]) no(`${c} no lleva stock.`);
  if (x.fe && x.fe <= hoy()) no("Elige un día desde mañana");
  const id = `CNT-${String(proximo("conteo", () => Math.max(0, ...d.conteos.map((k) => +k.id.slice(4))) + 1)).padStart(4, "0")}`;
  d.conteos.unshift({ id, b: x.b, f: x.f, p: x.p, cs, fe: x.fe || hoy(), u: quien, es: x.fe ? "b" : "c", q: {}, s: {}, mo: {}, nv: true });
  return { id };
}
export function empezarConteo(id: string): void {
  const k = conteo(id);
  if (k.es === "c") return;
  debe(k, "b");
  k.es = "c"; k.fe = hoy();
}
/** Junto con lo contado queda lo que decía el sistema en ese momento: lo que se mueva después no ensucia la diferencia. */
export function guardarConteo(x: { id: string; q: Record<string, number | null> }): void {
  const k = conteo(x.id), V = calcular().V;
  debe(k, "c");
  for (const c of Object.keys(x.q)) if (!V[c]) no(`${c} no lleva stock.`);
  for (const [c, n] of Object.entries(x.q)) {
    if (!k.cs.includes(c)) k.cs.push(c);
    k.s ??= {};
    if (n === null) { delete k.q[c]; delete k.s[c]; } else { k.q[c] = n; k.s[c] = cuanto(c, k.b); }
  }
}
export function enviarConteo(id: string, quien: string): void {
  const k = conteo(id);
  debe(k, "c");
  if (!contados(k).length) no("Cuenta al menos un producto");
  k.es = "r";
  avisar({ t: "conteo", a: quien, v: "envió a aprobación el conteo", r: id, l: `${queSeCuenta(k)}. ${nombreBodega(db(), k.b)}`, u: `/conteo/${id}` });
}
/** Vuelve a contar; con `c`, además borra lo contado de ese producto. */
export function seguirContando(id: string, c: string): void {
  const k = conteo(id);
  debe(k, "r");
  k.es = "c";
  if (c) { delete k.q[c]; delete k.s?.[c]; }
}
export function aprobarConteo(x: { id: string; mo: Record<string, string> }, quien: string): void {
  const k = conteo(x.id), d = db(), V = calcular().V, M = d.cfg.ma, b = bodega(k.b, false).n;
  debe(k, "r");
  const D = diferencias(k, V), mo = (c: string) => (M.includes(x.mo[c]) ? x.mo[c] : M[0]);
  // Se ajusta la diferencia sobre lo que hay AHORA: lo que se movió después de contar se respeta.
  const L = D.map(([c, s, q]) => ({ c, x: k.b, q: q - s, m: mo(c) }));
  for (const l of L) if (cuanto(l.c, l.x) + l.q < 0) no(`Desde que se contó salieron más de ${l.c}. Cuéntalo de nuevo.`);
  k.ok = contados(k).filter((c) => !D.some((y) => y[0] === c));
  k.n = L.reduce((s, l) => s + l.q, 0);
  k.mo = Object.fromEntries(L.map((l) => [l.c, l.m]));
  k.d = D; k.es = "a";
  if (!L.length) return;
  mover(L, { t: "AJUSTE CONTEO", doc: `Conteo ${k.id}`, u: quien });
  avisar({ t: "ajuste", a: quien, v: "ajustó", r: listado(D.map((y) => y[0])), d: `en ${b}`, l: `Conteo ${k.id}`, u: `/conteo/${k.id}` });
  avisarStock(L.filter((l) => l.q < 0).map((l) => ({ ...l, q: -l.q })));
}
