import { consulta, enSql, getPool } from "@/server/db/mssql";

/** Para el monitoreo: dice si la app llega a la base, sin detalles. */
export async function GET() {
  try {
    if (enSql()) await consulta(await getPool(), "SELECT 1 AS ok;");
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[salud]", (e as { code?: string }).code ?? "sin código");
    return Response.json({ ok: false }, { status: 503 });
  }
}
