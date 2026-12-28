import type { Metadata } from "next";
import { Auditar } from "@/components/bodega/Auditar";
import { nombreBodega } from "@/server/bodega/datos";
import { requirePermission } from "@/server/auth";

type P = { params: Promise<{ cod: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).cod).slice(0, 10).toUpperCase();
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await leer(params), n = await nombreBodega(c);
  return { title: n ? `Auditar ${n}` : "Bodega no encontrada" };
}
export default async function Page({ params }: P) {
  await requirePermission("maestros");
  const c = await leer(params);
  return <div className="page" data-r="/auditoria"><Auditar key={c} c={c} /></div>;
}
