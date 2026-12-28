import type { Metadata } from "next";
import { SalidaManual } from "@/components/bodega/SalidaManual";

export const metadata: Metadata = { title: "Salida manual" };
export default function Page() {
  return <div className="page" data-r="/salida-manual"><SalidaManual /></div>;
}
