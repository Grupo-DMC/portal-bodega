import type { Metadata } from "next";
import { Inventario } from "@/components/bodega/Inventario";

export const metadata: Metadata = { title: "Inventario" };
export default function Page() {
  return <div className="page" data-r="/inventario"><Inventario /></div>;
}
