"use client";

import { useRef } from "react";

const nueva = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
};
/** Identifica un envío. Reintentar lo mismo lleva la misma llave y el servidor no lo repite; al terminar bien, o si algo cambia, se usa otra. */
export function useLlave(): { de: (x: object) => string; lista: () => void } {
  const u = useRef({ x: "", k: "" });
  return {
    de: (x) => { const t = JSON.stringify(x); if (u.current.x !== t) u.current = { x: t, k: nueva() }; return u.current.k; },
    lista: () => { u.current = { x: "", k: "" }; },
  };
}
