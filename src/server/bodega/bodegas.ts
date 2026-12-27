import "server-only";
import { cambiosBodega, conteosDe, erroresBodega, formBodega, loQueHay, revisa, sinUso, type FormBodega } from "@/lib/bodega/auditoria";
import { kardex } from "@/lib/bodega/movimientos";
import type { Bodega } from "@/lib/bodega/tipos";
import { pl } from "@/lib/bodega/util";
import { ahora, avisar, calcular, db, no, proximo } from "./almacen";
import { guardarFoto, quitarFoto } from "./fotos";

const buscar = (c: string): Bodega => db().bodegas.find((b) => b.c === c) ?? no("Esa bodega ya no existe.");
const todo = () => { const d = db(); return { ...calcular(), ...kardex(d.movs), movs: d.movs, conteos: d.conteos }; };
const anota = (b: Bodega, a: string, t: string, d = "") => { (b.lg ??= []).unshift({ a, w: ahora(), t, d }); };
const avisa = (quien: string, v: string, b: Bodega, l = "", u = `/bodega/${encodeURIComponent(b.c)}`) => avisar({ t: "bod", a: quien, v, r: b.n, l, u });

/** `ph`: undefined = no se toca, null = se quita, bytes = foto nueva. Una bodega nueva aparece de inmediato en todo el sistema. */
export function guardarBodega(x: { ed: boolean; F: FormBodega; ph: Uint8Array | null | undefined }, quien: string): { c: string } {
  const d = db(), b = x.ed ? buscar(x.F.c) : undefined, O = formBodega(b), F: FormBodega = { ...x.F, n: x.F.n.trim(), d: x.F.d.trim(), ph: x.ph === undefined ? O.ph : x.ph && "nueva" };
  const e = Object.values(erroresBodega(F, b, d.bodegas))[0];
  if (e) no(e);
  if (F.r !== O.r && !d.responsables.includes(F.r)) no("Elige quién responde por ella.");
  if (b && F.t !== b.t && !sinUso(todo(), b)) no("Ya tiene movimientos: no se puede cambiar para qué se usa.");
  const L = cambiosBodega(O, F), t = L.map(([a, y, z]) => `${a}: ${y} a ${z}`).join(". ");
  if (b && !L.length) no("Todavía no cambias nada");
  const ph = x.ph === undefined ? b?.ph : x.ph ? guardarFoto(`bodega-${F.c}`, x.ph) : (quitarFoto(`bodega-${F.c}`), undefined);
  const k: Bodega = b ?? { c: F.c, n: F.n, d: "", r: "", a: true, x: proximo("orden", () => Math.max(-1, ...d.bodegas.map((y) => y.x)) + 1), t: F.t, nueva: true };
  if (b && b.n !== F.n) { for (const m of d.movs) if (m.b === b.n) m.b = F.n; for (const r of d.devs) if (r.bod === b.n) r.bod = F.n; }
  Object.assign(k, { n: F.n, d: F.d, r: F.r, t: F.t, ph });
  if (!b) { d.bodegas.push(k); for (const p of d.prods) if (p.b) p.b[k.x] = 0; }
  anota(k, quien, b ? "editó la bodega" : "creó la bodega", b ? t : "");
  avisa(quien, b ? "editó la bodega" : "agregó la bodega", k, b ? t : k.d);
  return { c: k.c };
}
/** Con stock o conteos abiertos no se puede: eso quedaría fuera de vista. */
export function activarBodega(x: { c: string; on: boolean }, quien: string): void {
  const d = db(), b = buscar(x.c);
  if (b.a === x.on) return;
  if (!x.on) {
    const D = todo(), n = loQueHay(D, b).length, k = conteosDe(D, b).filter((y) => y.es === "c" || y.es === "r").length;
    if (n || k) no(`${b.n} tiene ${[n && pl(n, "producto", "productos"), k && pl(k, "conteo abierto", "conteos abiertos")].filter(Boolean).join(" y ")}.`);
    if (!d.bodegas.some((y) => y !== b && y.a && y.t !== "tran")) no("Tiene que quedar al menos una bodega activa.");
  }
  b.a = x.on;
  anota(b, quien, x.on ? "activó la bodega" : "desactivó la bodega");
  avisa(quien, x.on ? "activó la bodega" : "desactivó la bodega", b);
}
export function eliminarBodega(c: string, quien: string): void {
  const d = db(), b = buscar(c);
  if (!sinUso(todo(), b)) no(`${b.n} ya se usó: puedes desactivarla.`);
  d.bodegas.splice(d.bodegas.indexOf(b), 1);
  delete d.marcas[c]; quitarFoto(`bodega-${c}`);
  avisa(quien, "eliminó la bodega", b, "", "/maestros/bodegas");
}

// ───────────── Auditoría ─────────────
export function marcarPunto(x: { c: string; id: string; ok: boolean; n: string }): void {
  const b = buscar(x.c), M = (db().marcas[b.c] ??= {});
  if (!revisa(todo(), b).some((g) => g.L.some((p) => p.id === x.id))) no("Ese punto ya no está por revisar.");
  M[x.id] = { ok: x.ok, n: x.n };
}
export function cerrarAuditoria(x: { c: string; n: Record<string, string> }, quien: string): void {
  const d = db(), b = buscar(x.c), M = d.marcas[b.c] ?? {}, L = revisa(todo(), b).flatMap((g) => g.L), f = L.filter((p) => !M[p.id]?.ok).length;
  if (f) no(f === 1 ? "Falta 1 punto por revisar" : `Faltan ${f} puntos por revisar`);
  for (const p of L) if (x.n[p.id] !== undefined) M[p.id].n = x.n[p.id];
  const t = L.length ? pl(L.length, "punto revisado", "puntos revisados") : "Todo en orden";
  d.auditorias.unshift({ b: b.c, a: quien, w: ahora(), t, L: L.map((p) => [p.t, M[p.id].n]) });
  avisar({ t: "audi", a: quien, v: "cerró la auditoría de", r: b.n, l: t, u: `/bodega/${encodeURIComponent(b.c)}` });
}
