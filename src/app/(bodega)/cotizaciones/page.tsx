import type { Metadata } from "next";
import { Cotizaciones } from "@/components/bodega/Cotizaciones";

export const metadata: Metadata = { title: "Cotizaciones aprobadas" };
export default function Page() {
  return <div className="page" data-r="/cotizaciones"><Cotizaciones /></div>;
}
