import type { Metadata } from "next";
import { MiCuenta } from "@/components/bodega/MiCuenta";

export const metadata: Metadata = { title: "Mi cuenta" };
export default function Page() {
  return <div className="page" data-r="/mi-cuenta"><MiCuenta /></div>;
}
