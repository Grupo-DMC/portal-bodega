import type { Metadata } from "next";
import { Devoluciones } from "@/components/bodega/Devoluciones";

export const metadata: Metadata = { title: "Devoluciones" };
export default function Page() {
  return <div className="page" data-r="/devoluciones"><Devoluciones /></div>;
}
