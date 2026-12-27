import type { Metadata } from "next";
import { Configuracion } from "@/components/bodega/Configuracion";
import { TEMAS } from "@/lib/bodega/ajustes";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Configuración" };
export default async function Page({ params }: { params: Promise<{ tema?: string[] }> }) {
  await requirePermission("config");
  const t = (await params).tema?.[0];
  return <div className="page" data-r="/configuracion"><Configuracion tema={TEMAS.find((x) => x[0] === t)?.[0] ?? ""} /></div>;
}
