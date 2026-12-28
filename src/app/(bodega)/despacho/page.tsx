import type { Metadata } from "next";
import { Despacho } from "@/components/bodega/Despacho";

export const metadata: Metadata = { title: "Despacho" };
export default function Page() {
  return <div className="page" data-r="/despacho"><Despacho /></div>;
}
