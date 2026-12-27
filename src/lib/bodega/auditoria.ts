import type { Icono } from "@/components/bodega/iconos";
import { contados, diferencias, queSeCuenta } from "./conteos";
import type { Evento, Fila } from "./movimientos";
import { listado } from "./productos";
import type { Datos } from "./stock";
import type { Bodega, Conteo, Movimiento, TipoBodega } from "./tipos";
import { clave, dias, dmy, fm, norm, pl } from "./util";

export const USO: Record<TipoBodega, [Icono, string, string]> = { stock: ["lugar", "Guarda stock", "Lo que se vende y se despacha"], tec: ["m_tec", "De técnicos", "Lo que usan en terreno"], tran: ["camion", "En camino", "Lo que todavía no llega"] };
type D = Datos & { R: Fila[]; EV: Evento[]; movs: Movimiento[]; conteos: Conteo[] };
/** Un punto por mirar: `ev` documento, `ct` productos por contar, `ir` dónde se resuelve. */
export type Punto = { id: string; t: string; s: string; c?: string; cs?: string[]; ic?: Icono; ev?: number; ct?: string[]; ir?: [string, string, Icono] };
export type Revisado = { k: string; i: Icono; t: string; ok: string; L: Punto[] };

export const loQueHay = (d: Pick<Datos, "KS" | "V">, b: Bodega): string[] => d.KS.filter((c) => d.V[c].b[b.x] > 0);
export const conteosDe = (d: { conteos: Conteo[] }, b: Bodega): Conteo[] => d.conteos.filter((k) => k.b === b.x);
export const movsDe = (d: { movs: Movimiento[] }, b: Bodega): Movimiento[] => d.movs.filter((m) => m.b === b.n);
/** Recién creada: nunca ha tenido stock, movimientos ni conteos. Se puede eliminar. */
export const sinUso = (d: Pick<Datos, "KS" | "V"> & { movs: Movimiento[]; conteos: Conteo[] }, b: Bodega): boolean => !!b.nueva && !loQueHay(d, b).length && !movsDe(d, b).length && !conteosDe(d, b).length;
/** "2026-12-18" → "hoy", "ayer" o la fecha. */
export const cuando = (f: string, hoy: string): string => { const n = dias(f, hoy); return n === 0 ? "hoy" : n === 1 ? "ayer" : dmy(f); };
export const iso = (w: string): string => w.slice(0, 10).split("/").reverse().join("-");

/** Revisión automática: todo sale de los datos guardados. */
export function revisa(d: D, b: Bodega): Revisado[] {
  if (sinUso(d, b)) return [];
  const N: Revisado[] = [], M = movsDe(d, b), P = loQueHay(d, b), K = conteosDe(d, b), V = d.V, fis = b.t !== "tran", mov = (c: string): Punto["ir"] => [`/movimientos/${encodeURIComponent(c)}`, "Movimientos", "movs"];
  const g = (k: string, i: Icono, t: string, ok: string, L: Punto[]) => N.push({ k, i, t, ok, L });
  if (fis) {
    g("saldo", "movs", "Saldos de los movimientos", "Cada saldo calza con el movimiento anterior.", d.R.filter((r) => r.ok === false && r.b === b.n).map((r) => ({ id: `s${r.id}`, c: r.c, t: `${r.c} quedó en ${fm(r.s)} y debía quedar en ${fm(r.es!)}`, s: `${r.e.D[0]}, ${dmy(r.f)} ${r.h}, ${r.u}`, ev: r.e.id })));
    const vis = new Set<string>(), dif: Punto[] = [];
    for (const m of M) {
      if (vis.has(m.c)) continue;
      vis.add(m.c);
      const h = V[m.c]?.b[b.x];
      if (h !== undefined && h !== m.s) dif.push({ id: `k${m.c}`, c: m.c, t: `${m.c} tiene ${fm(h)} y su último movimiento dice ${fm(m.s)}`, s: `${m.doc}, ${dmy(m.f)}`, ir: mov(m.c) });
    }
    g("stock", "lugar", "Stock contra el último movimiento", "El stock de hoy coincide con el último movimiento de cada producto.", dif);
  }
  g("conteo", "contar", "Conteos", "No hay conteos abiertos ni con diferencias.", K.flatMap((k): Punto[] => {
    const X = diferencias(k, V), ver: Punto["ir"] = [`/conteo/${k.id}`, "Ver conteo", "contar"];
    if (k.es === "r") return [{ id: `c${k.id}`, t: `${k.id} espera aprobación`, s: `${queSeCuenta(k)}. ${X.length ? `${pl(X.length, "diferencia", "diferencias")} por aprobar` : "Todo calza"}. Contó ${k.u}`, ic: "lupa", ir: [ver[0], "Revisar", "lupa"] }];
    if (k.es === "c") return [{ id: `c${k.id}`, t: `${k.id} está a medias`, s: `${queSeCuenta(k)}. Lleva ${contados(k).length} de ${k.cs.length}. Cuenta ${k.u}`, ic: "contar", ir: ver }];
    if (k.es === "a" && k.d) return X.map((x) => { const n = x[2] - x[1]; return { id: `d${k.id}${x[0]}`, c: x[0], t: `${n < 0 ? (n === -1 ? "Faltó 1" : `Faltaron ${fm(-n)}`) : n === 1 ? "Sobró 1" : `Sobraron ${fm(n)}`} de ${x[0]} al contar`, s: `${k.id}, ${cuando(k.fe, d.hoy)}. Ajustó ${k.u}`, ir: ver }; });
    if (k.es === "a" && k.n) return [{ id: `d${k.id}`, t: `${k.n < 0 ? "Faltaron " : "Sobraron "}${fm(Math.abs(k.n))} al contar toda la bodega`, s: `${k.id}, ${dmy(k.fe)}. Ajustó ${k.u}`, ic: "contar", ir: ver }];
    return [];
  }));
  if (fis) {
    const mes = K.filter((k) => dias(k.fe, d.hoy) <= 31), ya = new Set(mes.flatMap((k) => (k.es === "b" ? [] : k.es === "a" ? [...(k.ok ?? []), ...(k.d ?? []).map((x) => x[0]), ...(k.d === null ? k.cs : [])] : k.cs))), no = P.filter((c) => !ya.has(c));
    g("sin", "caja", "Productos sin contar", "Todos se contaron en el último mes.", no.length ? [{ id: "n", cs: no, t: `${pl(no.length, "producto no se ha contado", "productos no se han contado")} en el último mes`, s: no.length > 5 ? `${listado(no.slice(0, 5))} y ${no.length - 5} más` : listado(no), ct: no }] : []);
    g("dev", "vuelve", "Devoluciones", "No hay devoluciones esperando revisión.", d.devs.filter((r) => !r.done && M.some((m) => m.t === "DEVOLUCIÓN" && m.c === r.c && m.doc.split(" · ").includes(`Guía ${r.g}`))).map((r) => ({ id: r.id, c: r.c, t: `${r.id} sigue sin revisar`, s: `${fm(r.q)} de ${r.c}, ${r.cl}, ${dmy(r.f)}`, ir: ["/revision", "Revisar", "vuelve"] })));
    const E = new Map<string, Movimiento>(), doc = (m: Movimiento) => d.R.find((r) => r.id === m.id)?.e.id;
    for (const m of M) if (m.t === "SALIDA MANUAL" || (m.t === "CAMBIO DE ESTADO" && m.q < 0)) E.set(m.f + m.h + m.c, m);
    g("sal", "saca", "Salidas sin cotización", "Todo lo que salió tiene su cotización.", [...E].map(([k, m]) => ({ id: `m${k}`, c: m.c, t: `${m.t === "SALIDA MANUAL" ? m.m : "Dañado"}: ${fm(Math.abs(m.q))} de ${m.c}${m.cl && m.t === "SALIDA MANUAL" ? ` para ${m.cl}` : ""}`, s: `${m.doc}, ${dmy(m.f)} ${m.h}, ${m.u}`, ev: doc(m) })));
  } else g("via", "camion", "En camino", "No viene nada en camino.", P.length ? [{ id: "v", cs: P, t: `${pl(P.length, "producto viene", "productos vienen")} en camino`, s: "Confirma la fecha con el proveedor", ir: ["/entradas", "Entradas", "llega"] }] : []);
  return N;
}

export type FormBodega = { c: string; n: string; d: string; r: string; t: TipoBodega; ph: string | null };
export const formBodega = (b?: Bodega): FormBodega => ({ c: b?.c ?? "", n: b?.n ?? "", d: b?.d ?? "", r: b?.r ?? "", t: b?.t ?? "stock", ph: b?.ph ?? null });
const CAMPO: [keyof FormBodega, string][] = [["c", "Código"], ["n", "Nombre"], ["t", "Para qué se usa"], ["d", "Dirección"], ["r", "Responsable"], ["ph", "Foto"]];
const dice = (k: keyof FormBodega, x: FormBodega) => (k === "ph" ? (x.ph ? "Con foto" : "Sin foto") : k === "t" ? USO[x.t][1] : x[k] || "Nada");
export const cambiosBodega = (O: FormBodega, F: FormBodega): [string, string, string][] => CAMPO.filter(([k]) => O[k] !== F[k]).map(([k, t]) => [t, dice(k, O), dice(k, F)]);
export function erroresBodega(F: FormBodega, ed: Bodega | undefined, B: Bodega[]): { n?: string; c?: string; r?: string } {
  const e: { n?: string; c?: string; r?: string } = {}, n = F.n.trim(), x = ed ? undefined : B.find((b) => b.c === F.c);
  if (!n) e.n = "Escribe el nombre.";
  else if (B.some((b) => b !== ed && b.c !== ed?.c && norm(b.n) === norm(n))) e.n = "Ya existe una bodega con ese nombre.";
  if (!F.c) e.c = "Escribe el código.";
  else if (!/^[A-Z0-9][A-Z0-9._-]{0,9}$/.test(F.c)) e.c = "Usa solo letras, números, punto o guion.";
  else if (x) e.c = `Ese código ya lo usa ${x.n}.`;
  if (!F.r) e.r = "Elige quién responde por ella.";
  return e;
}
/** Productos de una bodega que calzan con lo escrito. */
export const busca = (d: Pick<Datos, "V">, P: string[], q: string): string[] => { const s = norm(q.trim()), k = clave(q); return P.filter((c) => !s || norm(`${c} ${d.V[c].d} ${d.V[c].f}`).includes(s) || (!!k && clave(c).includes(k))); };
