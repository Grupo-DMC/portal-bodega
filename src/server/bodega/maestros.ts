import "server-only";
import { errorFamilia } from "@/lib/bodega/familias";
import { cambiosFicha, erroresFicha, formDe, listado, lugares, medidasDe, type FormProducto } from "@/lib/bodega/productos";
import type { Familia, Producto, Subfamilia } from "@/lib/bodega/tipos";
import { ahora, avisar, bodega, calcular, db, mover, no, producto } from "./almacen";
import { fotoProducto } from "./fotos";

export const existe = (c: string): void => { producto(c); };
const anota = (p: Producto, a: string, t: string, d = "") => { (p.lg ??= []).unshift({ a, w: ahora(), t, d }); };

// ───────────── Productos ─────────────

/** Inactivo no se puede usar en operaciones nuevas; conserva su stock y su historial. */
export function activarProducto(c: string, on: boolean, quien: string): void {
  const p = producto(c);
  if (p.ac === on) return;
  p.ac = on;
  if (on && p.inv) p.b ??= db().bodegas.map(() => 0);
  anota(p, quien, on ? "activó el producto" : "desactivó el producto");
  avisar({ t: "prod", a: quien, v: on ? "activó el producto" : "desactivó el producto", r: c, l: p.d, u: `/ficha/${encodeURIComponent(c)}` });
}

/** `ph`: undefined = no se toca, null = se quita, bytes = foto nueva. */
export function guardarProducto(x: { nuevo: boolean; F: FormProducto; ph: Uint8Array | null | undefined }, quien: string): { c: string } {
  const d = db(), F = { ...x.F, d: x.F.d.trim(), fo: x.F.fo.trim() }, p = x.nuevo ? undefined : producto(F.c), O = formDe(p, x.nuevo, p ? (d.fotos[p.c] ?? null) : null, lugares(d.bodegas));
  F.ph = x.ph === undefined ? O.ph : x.ph && "nueva";
  const e = Object.values(erroresFicha(F, x.nuevo, d.prods))[0];
  if (e) no(e);
  const f = d.fams.find((k) => k.n === F.f) ?? no("Esa familia ya no existe."), s = d.subs.find((k) => k.f === f.c && k.n === F.s);
  if (!f.a && F.f !== O.f) no(`La familia ${f.n} está inactiva.`);
  if (F.s && !s) no("Esa subfamilia ya no existe.");
  if (s && !s.a && (F.s !== O.s || F.f !== O.f)) no(`La subfamilia ${s.n} está inactiva.`);
  const m = medidasDe(F), v = p && calcular().V[p.c];
  if (v && !F.inv && (v.di || v.tr || v.re || v.rv)) no("No se puede mientras tenga stock");
  const L = cambiosFicha(O, F, d.bodegas), t = L.map(([a, b, c]) => `${a}: ${b ? `${b} a ` : ""}${c}`).join(". ");
  if (p && !L.length) no("Todavía no cambias nada");
  const q: Producto = p ?? { c: F.c, o: Math.max(0, ...d.prods.map((k) => k.o)) + 1, d: "", f: "", s: "", fo: "", inv: F.inv, ac: true, ul: "", um: "UN", md: null };
  if (x.ph !== undefined) fotoProducto(q.c, x.ph);
  Object.assign(q, { d: F.d, f: F.f, s: F.s || "—", um: F.um, fo: F.fo, inv: F.inv, md: m });
  if (F.inv) { q.b ??= d.bodegas.map(() => 0); if (p && (p.mi ?? 0) !== +F.mi) q.mi0 ??= p.mi; q.mi = +F.mi || 0; }
  if (!p) {
    d.prods.push(q);
    const I = F.inv ? d.bodegas.filter((b) => +F.b[b.x]).map((b) => ({ c: q.c, x: b.x, q: +F.b[b.x] })) : [];
    for (const l of I) bodega(l.x);
    if (I.length) mover(I, { t: "ENTRADA PACKING", doc: "Stock inicial", m: "Alta de producto", u: quien });
  }
  anota(q, quien, p ? "editó la ficha" : "creó el producto", p ? t : "");
  avisar({ t: "prod", a: quien, v: p ? "editó el producto" : "agregó el producto", r: q.c, l: p ? t : q.d, u: `/ficha/${encodeURIComponent(q.c)}` });
  return { c: q.c };
}

// ───────────── Familias ─────────────
const familia = (c: string): Familia => db().fams.find((f) => f.c === c) ?? no("Esa familia ya no existe.");
const subfamilia = (c: string): Subfamilia => db().subs.find((s) => s.c === c) ?? no("Esa subfamilia ya no existe.");
const deFamilia = (f: Familia) => db().prods.filter((p) => p.f === f.n);
const deSub = (s: Subfamilia) => deFamilia(familia(s.f)).filter((p) => p.s === s.n);
const avisaFam = (quien: string, v: string, r: string, l = "") => avisar({ t: "fam", a: quien, v, r, l, u: "/maestros/familias" });

export function guardarFamilia(x: { ed: boolean; c: string; n: string; d: string; i: string }, quien: string): void {
  const d = db(), f = x.ed ? familia(x.c) : undefined, e = errorFamilia({ ...x, f: null }, f, d);
  if (e.n || e.c) no((e.n ?? e.c)!);
  if (f) {
    for (const p of deFamilia(f)) p.f = x.n;
    Object.assign(f, { n: x.n, d: x.d, i: x.i });
  } else d.fams.push({ c: x.c, n: x.n, d: x.d, i: x.i, a: true });
  avisaFam(quien, f ? "editó la familia" : "agregó la familia", x.n);
}
/** Al cambiar de familia, sus productos se van con ella. */
export function guardarSubfamilia(x: { ed: boolean; c: string; n: string; f: string }, quien: string): void {
  const d = db(), s = x.ed ? subfamilia(x.c) : undefined, f = familia(x.f), e = errorFamilia(x, s, d);
  if (e.f || e.n || e.c) no((e.f ?? e.n ?? e.c)!);
  if (!f.a && s?.f !== f.c) no(`La familia ${f.n} está inactiva.`);
  if (s) {
    const P = deSub(s);
    s.n = x.n; s.f = x.f;
    for (const p of P) { p.f = f.n; p.s = s.n; }
  } else d.subs.push({ c: x.c, n: x.n, f: x.f, a: true });
  avisaFam(quien, s ? "editó la subfamilia" : "agregó la subfamilia", x.n, `En ${f.n}`);
}
export function moverProductos(x: { P: string[]; s: string }, quien: string): void {
  const s = subfamilia(x.s), f = familia(s.f), P = x.P.map(producto);
  if (!s.a || !f.a) no(`${s.n} está inactiva.`);
  for (const p of P) { p.f = f.n; p.s = s.n; }
  avisaFam(quien, "movió", listado(x.P.slice(0, 3)) + (x.P.length > 3 ? ` y ${x.P.length - 3} más` : ""), `Ahora en ${f.n}, ${s.n}`);
}
export function activarFamilia(x: { t: "f" | "s"; c: string; on: boolean }, quien: string): void {
  const o = x.t === "f" ? familia(x.c) : subfamilia(x.c);
  if (x.on && "f" in o && !familia(o.f).a) no(`Primero activa la familia ${familia(o.f).n}`);
  if (o.a === x.on) return;
  o.a = x.on;
  avisaFam(quien, `${x.on ? "activó" : "desactivó"} la ${x.t === "f" ? "familia" : "subfamilia"}`, o.n);
}
/** Solo lo que está vacío. */
export function eliminarFamilia(x: { t: "f" | "s"; c: string }, quien: string): void {
  const d = db();
  if (x.t === "f") {
    const f = familia(x.c);
    if (deFamilia(f).length || d.subs.some((s) => s.f === f.c)) no(`${f.n} ya no está vacía.`);
    d.fams.splice(d.fams.indexOf(f), 1);
    avisaFam(quien, "eliminó la familia", f.n);
  } else {
    const s = subfamilia(x.c);
    if (deSub(s).length) no(`${s.n} ya no está vacía.`);
    d.subs.splice(d.subs.indexOf(s), 1);
    avisaFam(quien, "eliminó la subfamilia", s.n);
  }
}
