import type { Metadata } from "next";
import { Ficha } from "@/components/bodega/Ficha";

type P = { params: Promise<{ cod: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).cod).slice(0, 40);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return { title: await leer(params) };
}
export default async function Page({ params }: P) {
  const id = await leer(params);
  return <div className="page" data-r="/ficha"><Ficha key={id} c={id} /></div>;
}
