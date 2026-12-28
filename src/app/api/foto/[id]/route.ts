import { authorize } from "@/server/auth";
import { leerFotoGuardada } from "@/server/bodega/fotos";
import { foto } from "@/server/bodega/sql/acceso";
import { enSql } from "@/server/db/mssql";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await authorize(undefined);
  if ("error" in a) return Response.json({ error: a.error }, { status: 401 });
  const { id } = await params, f = enSql() ? await foto(id) : leerFotoGuardada(id);
  if (!f) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(f.datos), { headers: { "Content-Type": f.tipo, "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline", ...(enSql() ? { "Cache-Control": "private, max-age=31536000, immutable" } : {}) } });
}
