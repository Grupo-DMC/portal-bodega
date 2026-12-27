import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { Figtree, Outfit } from "next/font/google";
import { connection } from "next/server";
import "@/styles/acceso.css";

const outfit = Outfit({ subsets: ["latin"], weight: ["300", "400", "500"], display: "swap" });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });

export const metadata: Metadata = { title: { default: "Bodega DMC", template: "%s — Bodega DMC" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "only light" };

/** Layout raíz del ingreso: solo carga sus propios estilos. */
export default async function LayoutAcceso({ children }: { children: React.ReactNode }) {
  await connection(); // el CSP con nonce exige generar el HTML en cada petición
  const letras = { "--font-display": `${outfit.style.fontFamily},'Segoe UI',system-ui,sans-serif`, "--font-body": `${figtree.style.fontFamily},'Segoe UI',system-ui,sans-serif` } as CSSProperties;
  return (
    <html lang="es" style={letras}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
