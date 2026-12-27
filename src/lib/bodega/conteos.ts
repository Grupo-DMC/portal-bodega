import type { Icono } from "@/components/bodega/iconos";
import type { Fila } from "./movimientos";
import { listado } from "./productos";
import type { Datos } from "./stock";
import type { Bodega, Conteo } from "./tipos";
import { dias, dmy, fm } from "./util";

/** Programado, contando, por aprobar y ajustado. */
export const PASO: Record<Conteo["es"], [Icono, string]> = { b: ["calen", "Programado"], c: ["contar", "Contando"], r: ["lupa", "Por aprobar"], a: ["ck", "Ajustado"] };
/** Lo que el sistema tenía cuando se contó; si todavía no se cuenta, lo que tiene ahora. */
export const enSistema = (k: Conteo, c: string, V: Datos["V"]): number => k.s?.[c] ?? V[c]?.b[k.b] ?? 0;
export const contados = (k: Conteo): string[] => k.cs.filter((c) => k.q[c] != null);
/** [producto, sistema, contado] de lo que no calza. */
export const diferencias = (k: Conteo, V: Datos["V"]): [string, number, number][] =>
  k.es === "a" ? (k.d ?? []) : contados(k).map((c): [string, number, number] => [c, enSistema(k, c, V), k.q[c]]).filter((x) => x[1] !== x[2]);
export const neta = (k: Conteo, V: Datos["V"]): number => (k.es === "a" ? (k.n ?? 0) : diferencias(k, V).reduce((s, x) => s + x[2] - x[1], 0));
export const queSeCuenta = (k: Conteo): string => k.f || (k.p ? (k.cs.length > 3 ? `${k.cs.slice(0, 3).join(", ")} y ${k.cs.length - 3} más` : listado(k.cs)) : "Toda la bodega");
export const diferencia = (n: number): string => (n < 0 ? (n === -1 ? "Falta 1" : `Faltan ${fm(-n)}`) : n === 1 ? "Sobra 1" : `Sobran ${fm(n)}`);
export const signo = (n: number): string => (n ? (n < 0 ? "−" : "+") + fm(Math.abs(n)) : "0");
export function dia(f: string, hoy: string): string {
  const n = dias(hoy, f);
  return n === 0 ? "hoy" : n === 1 ? "mañana" : n === -1 ? "ayer" : dmy(f);
}
export const nombreBodega = (D: { bodegas: Bodega[] }, x: number): string => D.bodegas.find((b) => b.x === x)?.n ?? "";
/** Productos en el orden de las familias. */
export const enOrden = (D: Pick<Datos, "KS" | "V"> & { familias: string[] }): string[] => [...new Set([...D.familias, ...D.KS.map((c) => D.V[c].f)])].flatMap((f) => D.KS.filter((c) => D.V[c].f === f));
/** Por qué conviene contar un producto: su saldo no calza o está bajo el mínimo. */
export function conProblemas(D: Datos & { R: Fila[]; familias: string[] }, b: Bodega): Record<string, string[]> {
  const o: Record<string, string[]> = {};
  if (b.t === "tran") return o;
  for (const r of D.R) if (r.ok === false && r.b === b.n && D.V[r.c]) o[r.c] = ["Su saldo no calza en Movimientos"];
  for (const c of enOrden(D)) if (D.V[c].b[b.x] > 0 && D.V[c].e === "lo") (o[c] ??= []).push("Está bajo el mínimo");
  return o;
}
