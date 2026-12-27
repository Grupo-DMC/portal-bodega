import type { Metadata } from "next";
import { Familias } from "@/components/bodega/Familias";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Familias y subfamilias" };
export default async function Page() {
  await requirePermission("maestros");
  return <div className="page" data-r="/maestros/familias"><Familias /></div>;
}
