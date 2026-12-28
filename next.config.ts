import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: "3mb" } }, // fotos de hasta 2 MB
  devIndicators: false, // el botón flotante de desarrollo tapa la pantalla al comparar con la demo
  // mssql / pdf-lib se ejecutan solo en Node; evita empaquetarlos.
  serverExternalPackages: ["mssql"],
  // Direcciones de antes del rediseño: siguen sirviendo.
  async redirects() {
    return [
      { source: "/productos/nuevo", destination: "/producto-nuevo", permanent: false },
      { source: "/productos/:cod/editar", destination: "/producto-editar/:cod", permanent: false },
      { source: "/productos/:cod", destination: "/ficha/:cod", permanent: false },
      { source: "/maestros/subfamilias", destination: "/maestros/familias", permanent: false },
      { source: "/toma-inventario/:id", destination: "/conteo/:id", permanent: false },
    ];
  },
  async headers() {
    // El CSP con nonce se aplica en src/proxy.ts. Aquí van las cabeceras estáticas.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default config;
