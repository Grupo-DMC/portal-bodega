import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { Figtree, Outfit } from "next/font/google";
import { connection } from "next/server";
import { Marco } from "@/components/bodega/Marco";
import { requireSession } from "@/server/auth";
import { leerFoto } from "@/server/bodega/datos";
import "@/styles/bodega.css";
import "@/styles/angosto.css";

// Sin fuente de reemplazo ajustada: la demo cae en Segoe UI y aquí tiene que pasar lo mismo.
const outfit = Outfit({ subsets: ["latin"], weight: ["300", "400", "500", "600"], display: "swap", adjustFontFallback: false });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: "Bodega DMC", template: "%s — Bodega DMC" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

/** Layout raíz de las pantallas nuevas: solo carga el CSS de la demo (ni Tailwind ni reset). */
export default async function LayoutBodega({ children }: { children: React.ReactNode }) {
  await connection(); // el CSP con nonce exige generar el HTML en cada petición
  const foto = await leerFoto(await requireSession());
  const letras = { "--font-display": `${outfit.style.fontFamily},'Segoe UI',system-ui,sans-serif`, "--font-body": `${figtree.style.fontFamily},'Segoe UI',system-ui,sans-serif` } as CSSProperties;
  return (
    <html lang="es" style={letras}>
      <body suppressHydrationWarning><Marco foto={foto}>{children}</Marco></body>
    </html>
  );
}
