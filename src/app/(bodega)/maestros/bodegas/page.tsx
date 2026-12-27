import type { Metadata } from "next";
import { Bodegas } from "@/components/bodega/Bodegas";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Bodegas" };
export default async function Page() {
  await requirePermission("maestros");
  return <div className="page" data-r="/maestros/bodegas"><Bodegas /></div>;
}
