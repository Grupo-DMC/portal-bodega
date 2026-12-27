import type { Metadata } from "next";
import { Conteo } from "@/components/bodega/Conteo";

type P = { params: Promise<{ id: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).id).slice(0, 40).toUpperCase();
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return { title: `Conteo ${await leer(params)}` };
}
export default async function Page({ params }: P) {
  const id = await leer(params);
  return <div className="page" data-r="/conteo"><Conteo key={id} id={id} /></div>;
}
