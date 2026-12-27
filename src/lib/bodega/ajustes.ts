import type { Icono } from "@/components/bodega/iconos";
import { sema, type Datos } from "./stock";
import type { Ajustes } from "./tipos";
import { dmy, fm, norm, pl } from "./util";

export type Tema = "semaforo" | "avisos" | "correo" | "reservas" | "motivos" | "personas";
export const TEMAS: [Tema, Icono, string][] = [["semaforo", "semaforo", "Colores del stock"], ["avisos", "correo", "Avisos por correo"], ["correo", "enviar", "Texto del correo"], ["reservas", "reloj", "Reservas"], ["motivos", "lista", "Motivos"], ["personas", "persona", "Personas y roles"]];
/** Lo que se está escribiendo: un número puede quedar vacío mientras se cambia. */
export type Borrador = Omit<Ajustes, "m" | "pc" | "di"> & { m: number | ""; pc: number | ""; di: number | "" };
export const ORIGINAL = { as: "Alerta de stock: {producto_codigo} {producto_descripcion}", cu: "Estimado equipo:\n\nEsto es lo que hay que reponer:\n\n{tabla_productos}\n\nFecha del aviso: {fecha}.\n\nDMC Bodega" };

export const activosDe = (k: Pick<Ajustes, "ml">): string[] => k.ml.filter((m) => m.on).map((m) => m.m);
export const margen = (k: Borrador): string => (k.mt === "p" ? `${+k.pc || 0}% sobre el mínimo` : k.mt === "a" ? `${pl(+k.m, "unidad", "unidades")} o ${+k.pc || 0}%, lo mayor` : `${pl(+k.m, "unidad", "unidades")} sobre el mínimo`);
export const frecuencia = (k: Pick<Ajustes, "fr" | "h">): string => (k.fr === "diaria" ? `Una vez al día, ${k.h}` : "Apenas pase");
export const LISTAS: ["ms" | "ma", string][] = [["ms", "Motivos de salida manual"], ["ma", "Motivos de ajuste"]];

/** [tema, qué, antes, ahora]; sin "antes" la frase va completa en "ahora". */
export type Cambio = [Tema, string, string, string];
export const dice = (c: Cambio): string => (c[2] ? `${c[1]}: ${c[2]} a ${c[3]}` : c[3]);
export function cambiosAjustes(O: Ajustes, D: Borrador): Cambio[] {
  const o: Cambio[] = [], p = (s: Tema, t: string, a: string, b: string) => { if (a !== b) o.push([s, t, a, b]); }, am = (x: boolean) => (x ? "Se incluyen" : "No se incluyen");
  p("semaforo", "Amarillo", margen(O), margen(D));
  for (const m of D.ml) if (!O.ml.some((x) => x.m === m.m)) o.push(["avisos", "Correo", "", `Se agrega ${m.m}`]);
  for (const m of O.ml) {
    const x = D.ml.find((y) => y.m === m.m);
    if (!x) o.push(["avisos", "Correo", "", `Se quita ${m.m}`]);
    else if (x.on !== m.on) o.push(["avisos", "Correo", "", (x.on ? "Vuelve a recibir " : "Deja de recibir ") + m.m]);
  }
  p("avisos", "Cuándo se envía", frecuencia(O), frecuencia(D)); p("avisos", "Productos en amarillo", am(O.am), am(D.am));
  if (O.as !== D.as) o.push(["correo", "Asunto", "", "Cambió el asunto"]);
  if (O.cu !== D.cu) o.push(["correo", "Mensaje", "", "Cambió el mensaje"]);
  p("reservas", "Una reserva dura", pl(+O.di, "día", "días"), pl(+D.di, "día", "días"));
  for (const [k, t] of LISTAS) {
    for (const m of D[k]) if (!O[k].includes(m)) o.push(["motivos", t, "", `Se agrega ${m}`]);
    for (const m of O[k]) if (!D[k].includes(m)) o.push(["motivos", t, "", `Se quita ${m}`]);
  }
  return o;
}
/** Lo que impide guardar: [tema, mensaje, dónde poner el foco]. */
export function errorAjustes(D: Borrador): [Tema, string, string] | null {
  if (D.mt !== "p" && (D.m === "" || D.m > 1000)) return ["semaforo", "Las unidades van de 0 a 1.000", "#cfm"];
  if (D.mt !== "u" && (D.pc === "" || D.pc > 200)) return ["semaforo", "El porcentaje va de 0 a 200", "#cfpc"];
  if (D.fr === "diaria" && !D.h) return ["avisos", "Elige la hora del correo", "#cfh"];
  if (!D.as.trim()) return ["correo", "Escribe el asunto", "#cfas"];
  if (!D.cu.trim()) return ["correo", "Escribe el mensaje", "#cfcu"];
  const m = malas(D.as + D.cu);
  if (m.length) return ["correo", `No existe el dato ${m[0]}`, "#cfcu"];
  return +D.di >= 1 && +D.di <= 365 ? null : ["reservas", "La reserva dura entre 1 y 365 días", "#cfd"];
}
export const errorMotivo = (v: string, L: string[]): string => (!v ? "Escribe el motivo." : L.some((y) => norm(y) === norm(v)) ? "Ese motivo ya existe." : L.length >= 30 ? "Llegaste al máximo de 30 motivos." : "");

// ───────────── Texto del correo ─────────────
export const DATOS: [string, string][] = [["producto_codigo", "Código"], ["producto_descripcion", "Nombre"], ["saldo_actual", "Cuánto hay"], ["stock_critico", "Mínimo"], ["bodega", "Bodega"], ["fecha", "Fecha"], ["tabla_productos", "Tabla de productos"]];
const DE_PRODUCTO = "\\{(?:producto_codigo|producto_descripcion|saldo_actual|stock_critico|bodega)\\}";
/** Datos entre llaves que no existen. */
export const malas = (t: string): string[] => (t.match(/\{[^{}\s]*\}/g) ?? []).filter((x) => !DATOS.some((v) => `{${v[0]}}` === x));
type D = Pick<Datos, "V" | "hoy" | "bodegas">;
/** Texto corrido, dato reemplazado (o que no existe) y tabla. */
export type Trozo = { t: string } | { v: string; mal: boolean } | { tabla: true };
function llena(t: string, c: string | undefined, d: D): Trozo[] {
  const v = c === undefined ? undefined : d.V[c], T: Record<string, string> = { fecha: dmy(d.hoy) };
  if (v) {
    const b = d.bodegas.filter((k) => k.t !== "tran").reduce((a, k) => ((v.b[k.x] ?? 0) > (v.b[a.x] ?? 0) ? k : a));
    Object.assign(T, { producto_codigo: v.c, producto_descripcion: v.d, saldo_actual: fm(v.di), stock_critico: fm(v.mi), bodega: b.n });
  }
  return t.split(/(\{[^{}\s]*\})/).filter(Boolean).map((x): Trozo => {
    const k = /^\{([^{}\s]*)\}$/.exec(x)?.[1];
    if (k === undefined) return { t: x };
    if (Object.hasOwn(T, k)) return { v: T[k], mal: false };
    return k === "tabla_productos" ? { tabla: true } : DATOS.some((y) => y[0] === k) ? { t: x } : { v: x, mal: true };
  });
}
/** Con varios productos el asunto nombra al primero "y N más". */
export function asunto(as: string, L: string[], d: D): string {
  let t = as, u = -1;
  for (const m of t.matchAll(new RegExp(DE_PRODUCTO, "g"))) u = m.index + m[0].length;
  if (L.length > 1 && u > -1) t = `${t.slice(0, u)} y ${L.length - 1} más${t.slice(u)}`;
  return llena(t, L[0], d).map((x) => ("t" in x ? x.t : "v" in x ? x.v : "{tabla_productos}")).join("");
}
export const TOPE_CORREO = 15;
/** Párrafos del mensaje; el que habla de un producto se repite por cada uno. */
export const mensaje = (cu: string, L: string[], d: D): Trozo[][] => cu.split(/\n{2,}/).flatMap((x) => (new RegExp(DE_PRODUCTO).test(x) ? L.slice(0, TOPE_CORREO) : [L[0]]).map((c) => llena(x, c, d)));
/** El mismo mensaje en texto simple. */
export function textoCorreo(cu: string, L: string[], d: D): string {
  const tabla = [...L.slice(0, TOPE_CORREO).map((c) => `${c} ${d.V[c].d}: hay ${fm(d.V[c].di)}, mínimo ${fm(d.V[c].mi)}`), ...(L.length > TOPE_CORREO ? [`Y ${L.length - TOPE_CORREO} más en Stock crítico.`] : [])].join("\n");
  return mensaje(cu, L, d).map((p) => p.map((x) => ("t" in x ? x.t : "v" in x ? x.v : tabla)).join("")).join("\n\n");
}
/** Los productos que hoy irían en el aviso. */
export const paraAvisar = (d: Pick<Datos, "KS" | "V">, k: Ajustes): string[] => { const z = (e: string) => d.KS.filter((c) => sema(d.V[c], k) === e); return [...z("lo"), ...(k.am ? z("ne") : [])]; };
