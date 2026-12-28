"use client";

import { useEffect } from "react";

/** Cuando no se puede ni armar la pantalla, casi siempre porque la base no responde. Vuelve a probar sola. */
export default function SinServicio() {
  useEffect(() => { const t = setTimeout(() => location.reload(), 15_000); return () => clearTimeout(t); }, []);
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f6f7f9", color: "#1d2733", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
        <title>Bodega DMC</title>
        <main style={{ maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 24, fontWeight: 500, margin: "0 0 8px" }}>Bodega no está disponible</h1>
          <p style={{ margin: "0 0 20px", lineHeight: 1.5 }}>No pudimos conectarnos. Lo que ya estaba guardado sigue ahí. Volvemos a intentar solos en unos segundos.</p>
          <button type="button" onClick={() => location.reload()} style={{ font: "inherit", padding: "10px 18px", border: 0, borderRadius: 8, background: "#1d2733", color: "#fff", cursor: "pointer" }}>Reintentar</button>
        </main>
      </body>
    </html>
  );
}
