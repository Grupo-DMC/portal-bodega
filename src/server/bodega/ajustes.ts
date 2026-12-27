import "server-only";
import { asunto, cambiosAjustes, dice, errorAjustes, LISTAS, malas, TEMAS, textoCorreo } from "@/lib/bodega/ajustes";
import { listado } from "@/lib/bodega/productos";
import type { Ajustes } from "@/lib/bodega/tipos";
import { norm, pl } from "@/lib/bodega/util";
import type { Usuario } from "@/lib/rbac";
import { correo } from "@/server/correo";
import { ahora, avisar, calcular, db, no } from "./almacen";
import { hora, hoy } from "./hoy";

const repetidos = (L: string[]): boolean => new Set(L.map(norm)).size < L.length;
/** Llega solo lo que cambió: así dos personas en temas distintos no se pisan. Todo el sistema usa estos valores al instante. */
export function guardarAjustes(x: Partial<Ajustes>, quien: string): void {
  const d = db(), O = d.cfg, D: Ajustes = { ...O, ...x }, e = errorAjustes(D), C = cambiosAjustes(O, D);
  if (e) no(e[1]);
  if (repetidos(D.ml.map((m) => m.m))) no("Hay un correo repetido.");
  for (const [k] of LISTAS) {
    if (!D[k].length) no("Tiene que quedar al menos un motivo");
    if (repetidos(D[k])) no("Hay un motivo repetido.");
  }
  if (!D.ms.includes("Otro")) no("El motivo Otro siempre está.");
  if (!C.length) no("Todavía no cambias nada");
  d.cambiosCfg.unshift({ a: quien, w: ahora(), antes: Object.fromEntries(Object.keys(x).map((k) => [k, structuredClone(O[k as keyof Ajustes])])), ahora: structuredClone(x) });
  d.cfg = D;
  // Al cambiar la hora, el correo diario sale la próxima vez que el reloj pase por ella.
  if (!process.env.DEMO_HOY && (D.h !== O.h || D.fr !== O.fr)) d.diario = D.h > hora() ? "" : hoy();
  avisar({ t: "conf", a: quien, v: "cambió la configuración:", r: listado([...new Set(C.map((c) => TEMAS.find((t) => t[0] === c[0])![2].toLowerCase()))]), l: C.map(dice).join(". "), u: `/configuracion/${C[0][0]}` });
}
/** Envía el aviso ahora con los productos elegidos y el texto que se está viendo, esté o no guardado. */
export function enviarAviso(x: { as: string; cu: string; cs: string[]; para: string[]; prueba: boolean }, quien: string, yo: Usuario): void {
  const D = calcular(), L = [...new Set(x.cs)], para = x.prueba ? [yo.email] : [...new Set(x.para)], m = malas(x.as + x.cu), w = ahora(), d = db();
  for (const c of L) if (!D.V[c]) no(`${c} no lleva stock.`);
  if (m.length) no(`No existe el dato ${m[0]}`);
  if (!para.length) no("Nadie recibe los avisos. Activa un correo en Avisos por correo");
  correo.enviar({ para, asunto: asunto(x.as, L, D), cuerpo: textoCorreo(x.cu, L, D), w });
  if (x.prueba) return;
  for (const c of L) (d.critico.log[c] ??= []).push({ a: quien, w, k: "mail", t: "volvió a avisar por correo", d: `A ${para.join(", ")}` });
  avisar({ t: "conf", a: quien, v: "envió el aviso de stock:", r: listado(L.slice(0, 3)) + (L.length > 3 ? ` y ${L.length - 3} más` : ""), l: `A ${pl(para.length, "persona", "personas")}`, u: "/stock-critico" });
}
