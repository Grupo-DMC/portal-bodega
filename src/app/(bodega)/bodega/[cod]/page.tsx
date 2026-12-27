import type { Metadata } from "next";
import { FichaBodega } from "@/components/bodega/Bodegas";
import { nombreBodega } from "@/server/bodega/datos";
import { requirePermission } from "@/server/auth";

type P = { params: Promise<{ cod: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).cod).slice(0, 10).toUpperCase();
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await leer(params), n = await nombreBodega(c);
  return { title: n ? `${n}` : "Bodega no encontrada" };
}
export default async function Page({ params }: P) {
  await requirePermission("maestros");
  const c = await leer(params);
  return <div className="page" data-r="/bodega"><FichaBodega key={c} c={c} /></div>;
}
