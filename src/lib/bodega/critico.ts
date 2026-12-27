import type { Datos } from "./stock";
import type { Ajustes, Critico, Movimiento, RegistroCritico, TipoMov } from "./tipos";
import { dias, dmy, fm, sg } from "./util";

export const destinatarios = (k: Ajustes): string[] => k.ml.filter((m) => m.on).map((m) => m.m);
/** "18/12/2026 09:30" → "hoy", "ayer" o "hace 3 días". */
export function hace(w: string, hoy: string): string {
  const n = dias(w.slice(0, 10).split("/").reverse().join("-"), hoy);
  return n === 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
}
type D = Datos & { critico: Critico; movs: Movimiento[] };
/** Cuánto falta pedir para cumplir lo reservado y quedar en el mínimo. */
export const pedir = (v: Datos["V"][string]): number => Math.max(0, v.mi + v.re - v.di - v.tr);
export const queHacer = (v: Datos["V"][string]): "pe" | "es" | "vi" => (pedir(v) ? "pe" : v.e === "lo" ? "es" : "vi");

const VERBO: Record<TipoMov, string> = { "ENTRADA PACKING": "ingresó mercadería", "DEVOLUCIÓN": "registró una devolución", "DESPACHO COT": "despachó", "SALIDA MANUAL": "registró una salida manual", "AJUSTE CONTEO": "ajustó por un conteo", "CAMBIO DE ESTADO": "dejó como dañado" };
/** `q` cantidad con signo, `c` = aquí bajó del mínimo, `s` = lo hizo el sistema. */
export type Hecho = { w: string; a: string; t: string; d: string; q?: string; c?: boolean; s?: boolean };
/** Movimientos, avisos y lo anotado. El cruce del mínimo se calcula hacia atrás desde el stock de hoy. */
export function historial(c: string, d: D): Hecho[] {
  const v = d.V[c], mi = v.mi0 ?? v.mi, H: (Hecho & { i: number })[] = [], x = d.critico;
  let t = v.di, ya = false;
  for (const m of d.movs) {
    if (m.c !== c) continue;
    const dv = m.t === "DEVOLUCIÓN", b: number = dv ? t : t - m.q, cr: boolean = !ya && t < mi && b >= mi;
    ya ||= cr;
    H.push({ w: `${dmy(m.f)} ${m.h}`, a: m.u, t: m.t === "CAMBIO DE ESTADO" && m.q > 0 ? "devolvió al stock" : VERBO[m.t], q: sg(m.q), d: [m.k, m.cl.replace(/\.$/, ""), m.doc].filter(Boolean).join(". ") + (dv ? ". En revisión, no suma todavía" : `. Quedaron ${fm(t)} en total`), c: cr, i: 0 });
    t = b;
  }
  if (v.ul && !H.some((h) => h.t === VERBO["ENTRADA PACKING"] && h.w.startsWith(dmy(v.ul)))) H.push({ w: dmy(v.ul), a: "", t: "Último ingreso de mercadería", d: "Anterior a los movimientos que hay cargados", i: 0 });
  if (x.mail[c]) H.push({ w: x.mail[c], a: "", t: "El sistema avisó por correo", d: `A los correos de Configuración: ${destinatarios(d.cfg).join(", ")}`, s: true, i: 0 });
  const k = (w: string) => w.replace(/^(\d+)\/(\d+)\/(\d+) ?(\d*):?(\d*)$/, (_, a, b, y, h, n) => y + b + a + (h || "00") + (n || "00"));
  return [...H, ...(x.log[c] ?? []).map((l, i) => ({ ...l, i: i + 1 }))].sort((a, b) => (k(a.w) < k(b.w) ? 1 : k(a.w) > k(b.w) ? -1 : b.i - a.i));
}
export const ultimoCorreo = (c: string, x: Critico): string => [...(x.log[c] ?? [])].reverse().find((l: RegistroCritico) => l.k === "mail")?.w ?? x.mail[c] ?? "";
