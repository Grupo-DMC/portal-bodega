import type { Metadata } from "next";
import { Entradas } from "@/components/bodega/Entradas";

export const metadata: Metadata = { title: "Entradas" };
export default function Page() {
  return <div className="page" data-r="/entradas"><Entradas /></div>;
}
