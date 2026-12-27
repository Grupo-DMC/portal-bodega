import type { Metadata } from "next";
import { Toma } from "@/components/bodega/Toma";

export const metadata: Metadata = { title: "Toma de inventario" };
export default function Page() {
  return <div className="page" data-r="/toma-inventario"><Toma /></div>;
}
