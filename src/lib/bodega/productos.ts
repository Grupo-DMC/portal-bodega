import type { Bodega, Medidas, Producto } from "./tipos";
import { clave, fm } from "./util";

export const UNIDAD: Record<string, string> = { UN: "Unidad", MT: "Metro", KG: "Kilo", LT: "Litro", CJ: "Caja" };
/** "1.250,5" → 1250.5 */
export const numero = (s: string | number): number => parseFloat(String(s).replace(/\./g, "").replace(",", ".")) || 0;
const dec = (n: string) => n.replace(".", ",");
export function volumen(m: Medidas): string {
  const k = { mm: 0.001, cm: 0.01, m: 1 }[m.u] ?? 0, x = numero(m.l) * numero(m.a) * numero(m.h) * k ** 3;
  return x ? (x < 0.01 ? `${dec((x * 1000).toFixed(1))} litros` : `${dec(x.toFixed(x < 0.1 ? 3 : 2))} m³`) : "";
}
/** Lo que le falta a la ficha de un producto. */
export const faltaEnFicha = (p: Producto, foto: boolean): string[] => [!foto && "foto propia", p.inv && !p.md && "medidas", p.s === "—" && "subfamilia"].filter((x): x is string => !!x);
/** "a, b y c" */
export const listado = (L: string[]): string => (L.length < 2 ? L.join("") : `${L.slice(0, -1).join(", ")} y ${L[L.length - 1]}`);
/** Caja o rollo en que se guarda: "Caja x 1000" → 1.000, "caja de 1.000", ["Cajas", "Sueltas"]. */
export function empaque(fo: string): { n: number; t: string; de: [string, string] } | null {
  const m = /^(\S+) x ([\d.]+)( m)?$/.exec(fo.trim());
  if (!m) return null;
  const n = +m[2].replace(/\./g, "");
  return n > 1 ? { n, t: `${m[1].toLowerCase()} de ${fm(n)}${m[3] ?? ""}`, de: [`${m[1]}s`, m[3] ? "Metros" : "Sueltas"] } : null;
}

/** Lo que se escribe en la ficha. `ph` = foto que se ve, `b` = stock inicial por bodega. */
export type FormProducto = { c: string; d: string; f: string; s: string; um: string; fo: string; inv: boolean; mi: string; mt: string; l: string; a: string; h: string; u: string; p: string; pu: string; b: string[]; ph: string | null };
/** Cuántos lugares tiene el stock de un producto. */
export const lugares = (B: Bodega[]): number => Math.max(-1, ...B.map((b) => b.x)) + 1;
export function formDe(p: Producto | undefined, nuevo: boolean, foto: string | null, bodegas: number): FormProducto {
  const m = p?.md;
  return {
    c: nuevo ? "" : (p?.c ?? ""), d: p?.d ?? "", f: p?.f ?? "", s: p && p.s !== "—" ? p.s : "", um: p?.um ?? "UN", fo: p?.fo ?? "", inv: p ? p.inv : true, mi: p?.mi ? String(p.mi) : "",
    mt: m?.t ?? "Producto", l: m?.l ?? "", a: m?.a ?? "", h: m?.h ?? "", u: m?.u ?? "cm", p: m?.p ?? "", pu: m?.pu ?? "kg", b: Array<string>(bodegas).fill(""), ph: nuevo ? null : foto,
  };
}
export const medidasDe = (F: FormProducto): Medidas | null => (F.l || F.a || F.h || F.p ? { t: F.mt, l: F.l, a: F.a, h: F.h, u: F.u, p: F.p, pu: F.pu } : null);
const mide = (x: FormProducto): string => (x.l || x.a || x.h ? `${[x.l || "?", x.a || "?", x.h || "?"].join(" × ")} ${x.u}${x.p ? `, ${x.p} ${x.pu}` : ""}` : x.p ? `${x.p} ${x.pu}` : "Sin medidas");
/** [qué, antes, ahora] de cada cambio de la ficha. */
export function cambiosFicha(O: FormProducto, F: FormProducto, bodegas: Bodega[]): [string, string, string][] {
  const o: [string, string, string][] = [], v = (k: "c" | "d" | "f" | "s" | "fo", t: string) => { if (O[k] !== F[k]) o.push([t, O[k] || "Nada", F[k] || "Nada"]); };
  v("c", "Código"); v("d", "Nombre"); v("f", "Familia"); v("s", "Subfamilia");
  if (O.um !== F.um) o.push(["Unidad", UNIDAD[O.um], UNIDAD[F.um]]);
  v("fo", "Se vende por");
  if (O.inv !== F.inv) o.push(["Lleva stock", O.inv ? "Sí" : "No", F.inv ? "Sí" : "No"]);
  if (O.mi !== F.mi) o.push(["Mínimo", O.mi ? fm(O.mi) : "Sin mínimo", F.mi ? fm(F.mi) : "Sin mínimo"]);
  if (O.ph !== F.ph) o.push(["Foto", O.ph ? "Con foto" : "Sin foto", F.ph ? "Con foto" : "Sin foto"]);
  if (mide(O) !== mide(F) || (O.mt !== F.mt && medidasDe(F))) o.push(["Medidas", mide(O), mide(F) + (O.mt !== F.mt ? (F.mt === "Producto" ? ", del producto" : ", con embalaje") : "")]);
  if (F.b.some((x) => +x)) o.push(["Stock inicial", "", bodegas.filter((b) => +F.b[b.x]).map((b) => `${fm(+F.b[b.x])} en ${b.n.replace("Bodega ", "")}`).join(", ")]);
  return o;
}
export type ErrorFicha = Partial<Record<"c" | "d" | "f" | "m", string>>;
/** El código que ya existe aunque se escriba con otros guiones o espacios. */
export const repetido = (c: string, prods: Producto[]): Producto | undefined => { const k = clave(c); return k ? prods.find((p) => clave(p.c) === k) : undefined; };
export function erroresFicha(F: FormProducto, nuevo: boolean, prods: Producto[]): ErrorFicha {
  const e: ErrorFicha = {}, x = nuevo ? repetido(F.c, prods) : undefined, n = [F.l, F.a, F.h].filter(Boolean).length;
  if (!F.c.trim()) e.c = "Escribe el código.";
  else if (nuevo && !/^[A-Z0-9][A-Z0-9._-]{0,29}$/.test(F.c)) e.c = "Usa solo letras, números, punto o guion.";
  else if (x) e.c = `Ese código ya lo usa ${x.c}, ${x.d}.`;
  if (!F.d.trim()) e.d = "Escribe el nombre.";
  if (!F.f) e.f = "Elige la familia.";
  if (n && n < 3) e.m = "Completa largo, ancho y alto, o déjalos vacíos.";
  return e;
}
