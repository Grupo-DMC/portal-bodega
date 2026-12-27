import type { Icono } from "@/components/bodega/iconos";
import type { Cotizacion, Devolucion, Movimiento, Producto } from "./tipos";
import { fm } from "./util";

/** Cómo llegó: clave, nombre, qué pasa y si vuelve al stock. */
export const ESTADOS = [
  { k: "nuevo", n: "Como nuevo", x: "Vuelve al stock", si: true },
  { k: "usado", n: "Usado, funciona", x: "Vuelve al stock", si: true },
  { k: "falta", n: "Incompleto", x: "No suma al stock", si: false },
  { k: "malo", n: "Dañado", x: "No suma al stock", si: false },
] as const;
export const icoEstado = (k: string) => `e_${k}` as Icono;
export type Clasif = Record<string, number>;
/** Unidades clasificadas; con `si`, solo las que vuelven (o no) al stock. */
export const suma = (e: Clasif | undefined, si?: boolean): number => ESTADOS.reduce((a, x) => a + (si === undefined || x.si === si ? (e?.[x.k] ?? 0) : 0), 0);
export const resultado = (e: Clasif | undefined): string => ESTADOS.filter((x) => e?.[x.k]).map((x) => `${fm(e![x.k])} ${x.n}`).join(", ");
export const resultadoEn = (r: { e?: Clasif; bod?: string; ob?: string }): string => `${resultado(r.e)}. Queda en ${r.bod}${r.ob ? `. ${r.ob}` : ""}`;
export const unidades = (n: number): string => fm(n) + (n === 1 ? " unidad" : " unidades");
export const estadoDev = (r: Devolucion): [string, string, string] => (!r.done ? ["Por revisar", "medio", "pen"] : r.cor ? ["Corregida", "out", "cor"] : ["Revisada", "alto", "rev"]);

export type Despachado = { c: string; n: number; g: string; mx: number };
const guiaDe = (m?: Movimiento) => m?.doc.split(" · ").find((x) => /^Guía /.test(x))?.replace("Guía ", "") ?? "";
/** Lo despachado de una cotización con la guía de cada producto y cuánto queda por devolver (`mx`). */
export function despachado(c: Cotizacion, movs: Movimiento[], devs: Devolucion[], P: Record<string, Producto>): Despachado[] {
  const M = movs.filter((m) => m.k === c.id && m.t === "DESPACHO COT");
  if (!M.length) return [];
  return c.it.filter((i) => i[2] > 0 && P[i[0]]?.inv).map((i) => ({
    c: i[0], n: i[2], g: guiaDe(M.find((m) => m.c === i[0]) ?? M[0]),
    mx: Math.max(0, i[2] - devs.filter((r) => r.cot === c.id && r.c === i[0] && !r.x).reduce((s, r) => s + r.q, 0)),
  }));
}
