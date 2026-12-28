import "server-only";
import { paraAvisar } from "@/lib/bodega/ajustes";
import { enSql, paraLog } from "@/server/db/mssql";
import { calcular, db } from "./almacen";
import { mandarStock } from "./correoStock";
import { hora, hoy } from "./hoy";

const g = globalThis as unknown as { __reloj?: ReturnType<typeof setInterval> };
/** Envía el correo diario a su hora, una vez al día. */
export function revisarHora(): void {
  const d = db(), f = hoy();
  if (d.cfg.fr !== "diaria" || d.diario === f || hora() < d.cfg.h) return;
  d.diario = f;
  const D = calcular();
  mandarStock(d, D, paraAvisar(D, d.cfg));
}
/** Con la fecha congelada (`DEMO_HOY`) no corre: ese día nunca termina. Con la base, en Vercel lo hace la tarea programada; en un servidor propio, este reloj. */
export function arrancarReloj(): void {
  if (g.__reloj || process.env.DEMO_HOY) return;
  if (enSql()) {
    if (process.env.VERCEL || process.env.NODE_ENV !== "production") return; // en desarrollo no se mandan correos solos
    g.__reloj = setInterval(() => { void import("./tarea").then((t) => t.correrTarea()).catch((e) => console.error("[tarea]", paraLog(e))); }, 300_000);
    g.__reloj.unref();
    return;
  }
  g.__reloj = setInterval(() => { try { revisarHora(); } catch (e) { console.error("[correo diario]", e); } }, 30_000);
  g.__reloj.unref();
}
