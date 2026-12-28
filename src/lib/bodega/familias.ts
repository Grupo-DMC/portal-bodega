import type { Familia, Producto, Subfamilia } from "./tipos";
import { norm } from "./util";

type D = { fams: Familia[]; subs: Subfamilia[] };
export const subsDe = (D: D, f: Familia): Subfamilia[] => D.subs.filter((s) => s.f === f.c);
export const prodsDe = (D: { prods: Producto[] }, f: Familia): Producto[] => D.prods.filter((p) => p.f === f.n);
/** Productos de una subfamilia; `null` = los que no tienen. */
export const enCaja = (D: { prods: Producto[] }, f: Familia, s: Subfamilia | null): Producto[] => prodsDe(D, f).filter((p) => p.s === (s ? s.n : "—"));
/** Se puede elegir en un producto: la familia y, si se pregunta por ella, la subfamilia. */
export function elegible(D: D, n: string, s?: string): boolean {
  const f = D.fams.find((x) => x.n === n);
  return !!f?.a && (s === undefined || D.subs.some((x) => x.f === f.c && x.n === s && x.a));
}
/** Código sugerido a partir del nombre. */
export function codigoAuto(n: string, p: string): string {
  const w = norm(n).toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(" ").filter((x) => x.length > 1);
  return w.length ? ((p ? `${p}-` : "") + w[p ? w.length - 1 : 0].slice(0, 3)).slice(0, 10) : "";
}
/** `f` null = es una familia; en una subfamilia, el código de su familia. */
export function errorFamilia(x: { n: string; c: string; f: string | null }, o: Familia | Subfamilia | undefined, D: D): { f?: string; n?: string; c?: string } {
  const e: { f?: string; n?: string; c?: string } = {}, sub = x.f !== null, L: (Familia | Subfamilia)[] = sub ? D.subs : D.fams;
  if (sub && !x.f) e.f = "Elige la familia.";
  if (!x.n) e.n = "Escribe el nombre.";
  else if ((sub ? D.subs.filter((y) => y.f === x.f) : D.fams).some((y) => y.c !== o?.c && norm(y.n) === norm(x.n))) e.n = sub ? "Esa familia ya tiene una con ese nombre." : "Ya existe una familia con ese nombre.";
  if (!x.c) e.c = "Escribe el código.";
  else if (!/^[A-Z0-9][A-Z0-9._-]{0,9}$/.test(x.c)) e.c = "Usa solo letras, números, punto o guion.";
  else if (L.some((y) => y.c !== o?.c && y.c === x.c)) e.c = "Ese código ya existe.";
  return e;
}
export const ICONOS: [string, string][] = [["Antenas", "Antenas"], ["Etiquetas", "Etiqueta"], ["Desactivadores", "Desactivador"], ["Contadores", "Contador"], ["Materiales", "Caja de herramientas"], ["Servicio", "Llave"], ["sirena", "Alarma"], ["amarre", "Amarre"], ["candado", "Candado"], ["acrilico", "Acrílico"], ["gancho", "Gancho"], ["pantalla", "Pantalla"], ["caja", "Caja"], ["regla", "Regla"]];
