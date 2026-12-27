import { createHash, timingSafeEqual } from "node:crypto";
import { correrTarea } from "@/server/bodega/tarea";
import { enSql, paraLog } from "@/server/db/mssql";

export const maxDuration = 120;
const sha = (t: string) => createHash("sha256").update(t).digest();

/** La llama Vercel cada 15 minutos (ver vercel.json) con `Authorization: Bearer CRON_SECRET`. */
export async function GET(req: Request) {
  const s = process.env.CRON_SECRET;
  if (!s || !timingSafeEqual(sha(req.headers.get("authorization") ?? ""), sha(`Bearer ${s}`))) return Response.json({ ok: false }, { status: 401 });
  if (!enSql()) return Response.json({ ok: false }, { status: 404 });
  try { return Response.json({ ok: true, ...(await correrTarea()) }); } catch (e) {
    console.error("[tarea]", paraLog(e));
    return Response.json({ ok: false }, { status: 500 });
  }
}
