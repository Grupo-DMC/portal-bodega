import type { Metadata } from "next";
import { FormProducto } from "@/components/bodega/FormProducto";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Agregar producto" };
export default async function Page({ params }: { params: Promise<{ cod?: string[] }> }) {
  await requirePermission("maestros");
  const c = decodeURIComponent((await params).cod?.[0] ?? "").slice(0, 40);
  return <div className="page" data-r="/producto-nuevo"><FormProducto key={c} modo="n" c={c} /></div>;
}
