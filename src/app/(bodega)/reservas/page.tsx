import type { Metadata } from "next";
import { Reservas } from "@/components/bodega/Reservas";

export const metadata: Metadata = { title: "Reservas" };
export default function Page() {
  return <div className="page" data-r="/reservas"><Reservas /></div>;
}
