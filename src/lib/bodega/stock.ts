import type { Ajustes, Bodega, Cotizacion, Foto, Producto, Semaforo } from "./tipos";
import { dias } from "./util";

/** Hasta dónde llega el amarillo de un mínimo. */
export function tope(mi: number, k: Ajustes): number {
  const u = +k.m || 0, q = Math.round((mi * (+k.pc || 0)) / 100);
  return mi + (k.mt === "p" ? q : k.mt === "a" ? Math.max(u, q) : u);
}
/** Rojo bajo el mínimo, amarillo cerca, verde sobre eso. */
export function sema(v: { di: number; mi: number }, k: Ajustes): Semaforo {
  return v.di < v.mi ? "lo" : v.mi && v.di <= tope(v.mi, k) ? "ne" : "ok";
}

/** Cotización con días para vencer (null = ya no está abierta) y % despachado. */
export type Cot = Cotizacion & { di: number | null; pc: number };
/** Cotización que reserva un producto: [id, cliente, pendiente, días]. */
export type Reserva = [string, string, number, number];
export type Stock = Producto & { b: number[]; tr: number; mi: number; di: number; re: number; rv: number; rc: Reserva[]; e: Semaforo };

export const conStock = (p: Producto): p is Producto & { b: number[] } => p.inv && !!p.b;

export function cotizacion(c: Cotizacion, hoy: string, lleva: (cod: string) => boolean): Cot {
  const L = c.it.filter((i) => lleva(i[0]));
  const T = L.reduce((s, i) => s + i[1], 0), D = L.reduce((s, i) => s + Math.min(i[1], i[2]), 0);
  const abierta = c.es === "Pendiente" || c.es === "Parcial", d = dias(hoy, c.ve);
  const vencida = abierta && d < 0;
  return { ...c, es: vencida ? "Vencida" : c.es, di: abierta && !vencida ? d : null, pc: T ? Math.round((D / T) * 100) : 0 };
}

export type Datos = ReturnType<typeof derivar<Base>>;
/** "Bodega Central" → "Central". */
export const corta = (b: Bodega | string): string => (typeof b === "string" ? b : b.n).replace(/^Bodega /, "");

type Base = Pick<Foto, "hoy" | "cots" | "prods" | "devs" | "cfg" | "bodegas" | "descartes">;
/** Todo lo que se calcula a partir de los datos guardados: reservas, libre, semáforo y vencimientos. */
export function derivar<T extends Base>(x: T) {
  const P: Record<string, Producto> = Object.fromEntries(x.prods.map((p) => [p.c, p]));
  const lleva = (c: string) => !!P[c]?.inv;
  const C: Record<string, Cot> = Object.fromEntries(x.cots.map((c) => [c.id, cotizacion(c, x.hoy, lleva)]));
  const cots = Object.values(C);
  const V: Record<string, Stock> = {}, fuera = new Set(x.descartes.flatMap((d) => d.r.map((r) => `${d.k}|${r.c}`)));
  for (const p of x.prods) {
    if (!conStock(p)) continue;
    const rc: Reserva[] = [];
    for (const c of cots) if (c.di != null) for (const i of c.it) if (i[0] === p.c && i[1] > i[2] && !fuera.has(`${c.id}|${p.c}`)) rc.push([c.id, c.cl, i[1] - i[2], c.di]);
    const b = x.bodegas.reduce<number[]>((a, k) => { a[k.x] = p.b[k.x] ?? 0; return a; }, []);
    const suma = (tran: boolean) => x.bodegas.reduce((s, k) => s + ((k.t === "tran") === tran ? b[k.x] : 0), 0);
    const di = suma(false), mi = p.mi ?? 0;
    V[p.c] = {
      ...p, b, di, mi, tr: suma(true), rc, re: rc.reduce((s, r) => s + r[2], 0),
      rv: x.devs.filter((r) => r.c === p.c && !r.done).reduce((s, r) => s + r.q, 0), e: sema({ di, mi }, x.cfg),
    };
  }
  // Un producto inactivo se sigue viendo mientras le quede stock.
  const KS = Object.keys(V).filter((c) => V[c].ac || V[c].di || V[c].tr);
  const zona = (z: Semaforo) => KS.filter((c) => V[c].e === z);
  const abiertas = cots.filter((c): c is Cot & { di: number } => c.di != null).sort((a, b) => a.di - b.di);
  const pendientes = x.devs.filter((r) => !r.done);
  return {
    ...x, P, C, V, KS, zona, abiertas, pendientes,
    /** Con stock y activos: lo que se puede elegir en una operación nueva. */
    activos: KS.filter((c) => V[c].ac),
    /** Bodegas que guardan stock y se pueden usar. */
    guardan: x.bodegas.filter((k) => k.a && k.t !== "tran"),
    enUso: x.bodegas.filter((k) => k.a),
    /** Productos que llevan stock de una cotización. */
    itemsStock: (c: Cot) => c.it.filter((i) => lleva(i[0])),
    numeros: {
      cotizaciones: abiertas.filter((c) => c.es === "Pendiente").length,
      parciales: abiertas.filter((c) => c.es === "Parcial").length,
      revision: pendientes.length,
      critico: zona("lo").length + zona("ne").length,
    },
  };
}
