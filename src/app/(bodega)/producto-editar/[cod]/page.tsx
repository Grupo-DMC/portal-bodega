import type { Metadata } from "next";
import { FormProducto } from "@/components/bodega/FormProducto";
import { requirePermission } from "@/server/auth";

type P = { params: Promise<{ cod: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).cod).slice(0, 40);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return { title: `Editar ${await leer(params)}` };
}
export default async function Page({ params }: P) {
  await requirePermission("maestros");
  const c = await leer(params);
  return <div className="page" data-r="/producto-nuevo"><FormProducto key={c} modo="e" c={c} /></div>;
}
