import type { Metadata } from "next";
import { Productos } from "@/components/bodega/Productos";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Productos" };
export default async function Page() {
  await requirePermission("maestros");
  return <div className="page" data-r="/productos"><Productos /></div>;
}
