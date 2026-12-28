import type { Familia, Producto } from "./tipos";

/** Opciones de los filtros. */
export type Opcion = [string, string];
export const iguales = (primera: string, L: Iterable<string>): Opcion[] => [["", primera], ...[...new Set(L)].filter(Boolean).sort((a, b) => a.localeCompare(b, "es")).map((x): Opcion => [x, x])];
/** Productos en el orden del catálogo: "SD51, SD-51 Master". */
export const deProductos = (prods: Producto[], incluye: (p: Producto) => boolean): Opcion[] => [["", "Todos"], ...prods.filter(incluye).map((p): Opcion => [p.c, `${p.c}, ${p.d}`])];
/** Las activas y las que todavía tienen productos. */
export const deFamilias = (D: { fams: Familia[]; prods: Producto[] }): Opcion[] => [["", "Todas"], ...D.fams.filter((f) => f.a || D.prods.some((p) => p.f === f.n)).map((f): Opcion => [f.n, f.n])];
