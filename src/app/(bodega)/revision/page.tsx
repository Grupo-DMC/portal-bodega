import type { Metadata } from "next";
import { Revision } from "@/components/bodega/Revision";

export const metadata: Metadata = { title: "Revisión de devoluciones" };
export default function Page() {
  return <div className="page" data-r="/revision"><Revision /></div>;
}
