import type { Metadata } from "next";
import { Despachar } from "@/components/bodega/Despachar";

type P = { params: Promise<{ cot: string }> };
const leer = async (p: P["params"]) => decodeURIComponent((await p).cot).slice(0, 40).toUpperCase();
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return { title: await leer(params) };
}
export default async function Page({ params }: P) {
  const id = await leer(params);
  return <div className="page" data-r="/despachar"><Despachar key={id} id={id} /></div>;
}
