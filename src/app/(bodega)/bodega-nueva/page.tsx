import type { Metadata } from "next";
import { FormBodega } from "@/components/bodega/FormBodega";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Agregar bodega" };
export default async function Page() {
  await requirePermission("maestros");
  return <div className="page" data-r="/bodega-form"><FormBodega /></div>;
}
