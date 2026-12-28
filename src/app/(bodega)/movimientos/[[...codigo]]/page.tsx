import type { Metadata } from "next";
import { Movimientos } from "@/components/bodega/Movimientos";

export const metadata: Metadata = { title: "Movimientos" };
export default async function Page({ params }: { params: Promise<{ codigo?: string[] }> }) {
  const { codigo } = await params;
  const c = codigo?.map(decodeURIComponent).join("/").slice(0, 80);
  return <Movimientos key={c ?? ""} codigo={c} />;
}
