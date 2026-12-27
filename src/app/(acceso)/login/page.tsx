import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Ingreso } from "@/components/acceso/Ingreso";
import { getSession } from "@/server/auth";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  // Al ingresar, Next vuelve a generar esta página con la sesión ya abierta: ahí redirige la pantalla «Acceso correcto».
  if (!(await headers()).has("next-action") && (await getSession())) redirect("/");
  const demo = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_SHOW_DEMO_USERS === "1";
  return <Ingreso demo={demo} />;
}
