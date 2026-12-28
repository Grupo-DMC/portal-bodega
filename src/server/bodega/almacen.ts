import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Ajustes, Auditoria, Aviso, Bodega, Conteo, Cotizacion, Critico, Descarte, Devolucion, Familia, Marcas, Medidas, Movimiento, Persona, PrefAvisos, Producto, Revision, Rol, Subfamilia } from "@/lib/bodega/tipos";
import { dmy, fm } from "@/lib/bodega/util";
import { ORIGINAL } from "@/lib/bodega/ajustes";
import { derivar, sema, type Datos } from "@/lib/bodega/stock";
import type { Mensaje } from "@/server/correo";
import { enSql } from "@/server/db/mssql";
import { mandarStock } from "./correoStock";
import { hora, hoy } from "./hoy";
import avisos from "./semilla/avisos.json";
import conteos from "./semilla/conteos.json";
import cotizaciones from "./semilla/cotizaciones.json";
import devoluciones from "./semilla/devoluciones.json";
import movimientos from "./semilla/movimientos.json";
import productos from "./semilla/productos.json";

/**
 * Lo que se guarda. Con `DATA_SOURCE=mock` vive en memoria con los datos de la demo. Con `mssql`, `sql/unidad.ts` lo lee de la
 * base al empezar cada operación y al terminar escribe lo que cambió, todo en una transacción y de a una operación a la vez.
 * Las operaciones son síncronas y no saben cuál de los dos es.
 */
export type AvisoGuardado = Omit<Aviso, "s" | "rec"> & { en?: number };
export type Almacen = {
  cots: Cotizacion[]; prods: Producto[]; movs: Movimiento[]; devs: Devolucion[]; conteos: Conteo[]; bodegas: Bodega[];
  avisos: AvisoGuardado[]; revisiones: Record<string, Revision>; cfg: Ajustes; fotos: Record<string, string>;
  /** Código del proveedor (sin guiones ni mayúsculas) → código nuestro. */
  codigos: Record<string, string>;
  fams: Familia[]; subs: Subfamilia[]; auditorias: Auditoria[]; marcas: Marcas; responsables: string[];
  personas: Persona[]; roles: Rol[];
  /** Quién cambió la configuración, cuándo, y los valores de antes y de ahora. */
  cambiosCfg: { a: string; w: string; antes: Partial<Ajustes>; ahora: Partial<Ajustes> }[];
  /** Último día en que salió el correo diario. */
  diario: string;
  descartes: Descarte[]; critico: Critico;
  /** Avisos que cada usuario ya leyó. Los antiguos nacen leídos para todos. */
  leidos: Map<string, Set<number>>; viejos: Set<number>;
};
/** Lo que hace falta para llevar los cambios a la base. */
export type Contexto = {
  ids: Map<object, number>; /** Cada cosa como se leyó. */ antes: Map<object, string>; partes?: string;
  /** Registros que ya estaban guardados. */ vistos: WeakSet<object>;
  /** Documento (menor movimiento) → operación. */ ops: Map<number, number>;
  filasStock: Set<string>; stock: Map<string, number>;
  claves: Map<string, Clave>; temporales: Map<string, boolean>; sesiones: Map<string, Sesion>; cerradas?: Set<string>;
  fotosNuevas: Map<string, { tipo: string; datos: Uint8Array }>; correos: Mensaje[]; /** Por qué salió de más cada producto. */ deMas: Record<string, string>;
  prox: { conteo: number; devolucion: number; reserva_descarte: number; orden: number };
  serie: [string, number, number][]; top: Record<string, number>; pref: PrefAvisos | null;
};
export type Clave = { salt: Buffer; hash: Buffer; /** La generó otra persona: hay que cambiarla al entrar. */ tmp?: boolean };
/** `f` y `h`: última vez que se usó. `ing`: el ingreso anterior a este. */
export type Sesion = { u: string; ua: string; f: string; h: string; ing: string; exp: number };
const copia = <T,>(x: unknown): T => structuredClone(x) as T;

/** "175 × 32 × 12 cm", "9,4 kg" → largo, ancho, alto y peso por separado. */
function medidas(me?: string[] | null): Medidas | null {
  const m = me?.[1].match(/^(.+) × (.+) × (.+) (\w+)$/), p = me?.[2].match(/^(.+) (\w+)$/);
  return me && m && p ? { t: me[0] === "El producto" ? "Producto" : "Embalaje", l: m[1], a: m[2], h: m[3], u: m[4], p: p[1], pu: p[2] } : null;
}
function construir(): Almacen {
  const A = copia<(AvisoGuardado & { s?: number })[]>(avisos);
  return {
    cots: copia(cotizaciones), movs: copia(movimientos), devs: copia(devoluciones), conteos: copia<Conteo[]>(conteos).map((k) => (k.id === "CNT-0034" ? { ...k, s: Object.fromEntries(k.cs.map((c) => [c, 0])) } : k)),
    // El stock va por bodega, en el orden de `bodegas`; lo que viene en camino es el stock de Tránsito.
    prods: copia<(Producto & { me?: string[] | null })[]>(productos).map(({ tr, me, ...p }) => ({ ...p, um: p.c === "CAB-UTP" ? "MT" : "UN", md: medidas(me), ...(p.b ? { b: [...p.b, tr ?? 0] } : {}) })),
    bodegas: [
      { c: "BC", n: "Bodega Central", d: "Madrid 1269, Santiago", r: "Luis Pérez", a: true, x: 0, t: "stock" },
      { c: "BT", n: "Bodega Técnicos", d: "Madrid 1269, piso 2, Santiago", r: "Marcelo Rojas", a: true, x: 1, t: "tec" },
      { c: "BTR", n: "Bodega Tránsito", d: "Av. Ramón Barros Luco 1613, San Antonio", r: "Luis Pérez", a: true, x: 2, t: "tran" },
    ],
    avisos: A.map(({ s: _s, ...a }) => a), viejos: new Set(A.filter((a) => a.s).map((a) => a.i)), leidos: new Map(),
    revisiones: {}, fotos: {}, codigos: {}, descartes: [],
    critico: { mail: { "FUE-24": "25/09/2026 08:00", "CP-01": "15/12/2026 08:00", SD52: "17/12/2026 16:21", "ETQ-RF82": "29/11/2026 08:00" }, log: {}, sg: {} },
    cfg: {
      mt: "u", m: 5, pc: 20, fr: "diaria", h: "08:00", am: true, ...ORIGINAL, di: 15,
      ml: [{ m: "bodega@dmc.cl", on: true }, { m: "lperez@dmc.cl", on: true }, { m: "avidal@dmc.cl", on: true }, { m: "compras@dmc.cl", on: false }],
      ms: ["Préstamo a técnico", "Garantía", "Reposición", "Uso interno", "Otro"], ma: ["Conteo físico", "Merma", "Error de digitación", "Otro"],
    },
    auditorias: [], marcas: {}, responsables: ["Luis Pérez", "Marcelo Rojas", "Andrea Vidal", "Gustavo Coloma"], cambiosCfg: [], diario: process.env.DEMO_HOY || hora() >= "08:00" ? hoy() : "",
    personas: [
      { u: "avidal", n: "Andrea Vidal", m: "avidal@dmc.cl", r: "Administrador", t: "912345678", c: "Encargada de bodega", a: true },
      { u: "lperez", n: "Luis Pérez", m: "lperez@dmc.cl", r: "Bodeguero", t: "", c: "", a: true },
      { u: "gcoloma", n: "Gustavo Coloma", m: "gcoloma@dmc.cl", r: "Ventas", t: "", c: "", a: true },
    ],
    roles: [{ n: "Administrador", p: [true, true, true, true], fx: true }, { n: "Bodeguero", p: [true, false, false, false] }, { n: "Ventas", p: [false, false, false, false] }],
    fams: ([
      ["ANT", "Antenas", "Antenas antihurto EAS para accesos de tienda", "Antenas"], ["ETQ", "Etiquetas", "Etiquetas adhesivas y rígidos EAS", "Etiquetas"], ["DES", "Desactivadores", "Desactivadores y removedores de etiquetas", "Desactivadores"],
      ["CNT", "Contadores", "Contadores de personas para retail", "Contadores"], ["MAT", "Materiales", "Materiales e insumos de instalación", "Materiales"], ["SRV", "Servicios", "Servicios y cargos no inventariables", "Servicio"], ["ACC", "Accesorios", "Repuestos y accesorios discontinuados", "gancho"],
    ]).map(([c, n, d, i]) => ({ c, n, d, i, a: c !== "ACC" })),
    subs: ([
      ["ANT-RF", "RF"], ["ANT-AM", "AM"], ["ETQ-AM", "Etiquetas AM"], ["ETQ-RF", "Etiquetas RF"], ["ETQ-RIG", "Rígidos"], ["DES-AM", "Desactivadores AM"], ["DES-REM", "Removedores"], ["CNT-IR", "Infrarrojo"], ["CNT-3D", "Visión 3D"],
      ["MAT-CAB", "Cableado"], ["MAT-KIT", "Kits de instalación"], ["SRV-INS", "Instalación"], ["SRV-VIA", "Viáticos"], ["ACC-REP", "Repuestos"],
    ]).map(([c, n]) => ({ c, n, f: c.slice(0, 3), a: c !== "ACC-REP" })),
  };
}
const g = globalThis as unknown as { __bodega?: Almacen; __unidad?: AsyncLocalStorage<Almacen & { x: Contexto }> };
/** El almacén leído de la base que está usando esta operación. */
export const unidad = (g.__unidad ??= new AsyncLocalStorage());
export const contexto = (): Contexto | undefined => unidad.getStore()?.x;
export function db(): Almacen {
  const u = unidad.getStore();
  if (u) return u;
  if (enSql()) throw new Error("Operación fuera de una transacción de la base");
  return (g.__bodega ??= construir());
}
/** El próximo número de un documento o lugar: con la base lo dice ella, para no repetir uno ya usado. */
export const proximo = (k: keyof Contexto["prox"], enMemoria: () => number): number => { const x = contexto(); return x ? x.prox[k]++ : enMemoria(); };

/** Lo que devuelve cada acción. */
export type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
export const ahora = () => `${dmy(hoy())} ${hora()}`;
/** Error con texto para la persona: la acción lo devuelve tal cual y no cambia nada. */
export class Aviso_ extends Error {}
export const no = (t: string): never => { throw new Aviso_(t); };

/** Los mismos cálculos que ven las pantallas, sobre lo guardado ahora. */
export const calcular = (): Datos => {
  const d = db();
  return derivar({ ...d, hoy: hoy() });
};
export const producto = (c: string): Producto => db().prods.find((p) => p.c === c) ?? no(`No existe el producto ${c}.`);
export function bodega(x: number, operar = true): Bodega {
  const b = db().bodegas.find((k) => k.x === x) ?? no("Esa bodega ya no existe.");
  if (operar && !b.a) no(`${b.n} está inactiva.`);
  return b;
}
export const cuanto = (c: string, x: number): number => producto(c).b?.[x] ?? 0;

export type Linea = { c: string; x: number; q: number };
/** Revisa que alcance ANTES de tocar nada, sumando las líneas repetidas. */
export function alcanza(L: Linea[]): void {
  const T = new Map<string, Linea>();
  for (const l of L) { const k = `${l.c}|${l.x}`, t = T.get(k); if (t) t.q += l.q; else T.set(k, { ...l }); }
  for (const l of T.values()) {
    const p = producto(l.c), h = cuanto(l.c, l.x);
    if (!p.ac) no(`${l.c} está inactivo.`);
    if (!p.inv || !p.b) no(`${l.c} no lleva stock.`);
    if (h < l.q) no(`${bodega(l.x).n} tiene ${fm(h)} de ${l.c}. Alguien más pudo haberlo sacado.`);
  }
}
type DatosMov = Pick<Movimiento, "t" | "doc" | "u"> & Partial<Pick<Movimiento, "k" | "cl" | "m">>;
/** Suma o resta stock y deja el movimiento con su saldo. `efecto: false` = queda anotado sin mover stock. */
export function mover(L: (Linea & { m?: string })[], x: DatosMov, efecto = true): void {
  const d = db(), f = hoy(), h = hora(), g = Math.max(0, ...d.movs.map((m) => m.id)) + 1;
  L.forEach((l, i) => {
    const p = producto(l.c);
    p.b ??= [];
    while (p.b.length <= l.x) p.b.push(0);
    if (efecto) p.b[l.x] += l.q;
    if (p.b[l.x] < 0) throw new Error("Stock negativo");
    if (x.t === "ENTRADA PACKING") p.ul = f;
    d.movs.unshift({ id: g + i, g, f, h, k: "", cl: "", m: "", ...x, ...(l.m ? { m: l.m } : {}), c: l.c, q: l.q, b: bodega(l.x, false).n, s: p.b[l.x] });
  });
}

/** Aviso para todos. `v` en tercera persona; sin `a` es del sistema. */
export function avisar(n: Pick<Aviso, "t" | "v" | "r" | "u"> & Partial<Pick<Aviso, "a" | "d" | "l" | "solo">>): void {
  const d = db();
  d.avisos.unshift({ a: "", d: "", ...n, l: (n.l ?? "").replace(/\.\./g, "."), i: Math.max(0, ...d.avisos.map((a) => a.i)) + 1, f: hoy(), h: hora(), en: Date.now() });
}
/** Avisa si una salida deja un producto sin stock o lo hace cruzar el mínimo. Se llama DESPUÉS de mover. */
export function avisarStock(L: Linea[]): void {
  const T = new Map<string, number>(), D = calcular(), V = D.V, baja: string[] = [];
  for (const l of L) T.set(l.c, (T.get(l.c) ?? 0) + l.q);
  for (const [c, q] of T) {
    const v = V[c];
    if (!v) continue;
    const b = v.di, a = b + q, z = sema({ di: a, mi: v.mi }, D.cfg);
    if (z !== v.e && (v.e === "lo" || (v.e === "ne" && D.cfg.am))) baja.push(c);
    if (b <= 0 && a > 0) avisar({ t: "cero", v: "Sin stock:", r: c, d: "se terminó", l: v.d, u: "/stock-critico" });
    else if (a >= v.mi && b < v.mi) avisar({ t: "bajo", v: "Bajo el mínimo:", r: c, d: `queda en ${fm(b)} y el mínimo es ${fm(v.mi)}`, l: v.d, u: "/stock-critico" });
  }
  // "Apenas pase": un correo con lo que bajó en este momento.
  if (D.cfg.fr !== "diaria" && baja.length) mandarStock(db(), D, baja);
}
