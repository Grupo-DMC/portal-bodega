import type { Metadata } from "next";
import { Parciales } from "@/components/bodega/Parciales";

export const metadata: Metadata = { title: "Despachos parciales" };
export default function Page() {
  return <div className="page" data-r="/parciales"><Parciales /></div>;
}
