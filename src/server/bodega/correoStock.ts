import "server-only";
import { activosDe, asunto, textoCorreo } from "@/lib/bodega/ajustes";
import type { Datos } from "@/lib/bodega/stock";
import type { Ajustes, Critico } from "@/lib/bodega/tipos";
import { dmy } from "@/lib/bodega/util";
import { correo } from "@/server/correo";
import { hora, hoy } from "./hoy";

/** Un solo correo con todos los productos, con el texto de Configuración. Deja anotado cuándo se avisó cada uno. */
export function mandarStock(d: { cfg: Ajustes; critico: Critico }, D: Datos, L: string[]): boolean {
  const para = activosDe(d.cfg), w = `${dmy(hoy())} ${hora()}`;
  if (!para.length || !L.length) return false;
  correo.enviar({ para, asunto: asunto(d.cfg.as, L, D), cuerpo: textoCorreo(d.cfg.cu, L, D), w });
  for (const c of L) d.critico.mail[c] = w;
  return true;
}
