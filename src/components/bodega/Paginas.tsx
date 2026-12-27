"use client";

import { useRef, useState, type RefObject } from "react";
import { fm } from "@/lib/bodega/util";
import { DZ } from "./iconos";

const N = 15;
export type Paginador = { p: number; T: number; n: number; ir: (p: number) => void; /** Lleva a la página donde está el elemento `i`, aunque recién se agregue. */ ver: (i: number) => void; oculto: (i: number) => boolean; cl: (i: number, base?: string) => string };

/** Nunca más de 15 a la vista. Vuelve a la primera página si cambia la cantidad o `clave` (búsqueda y filtros). */
export function usePaginas(n: number, clave = ""): Paginador {
  const [p, setP] = useState(0), [pide, setPide] = useState(-1), [antes, setAntes] = useState({ n, clave });
  if (antes.n !== n || antes.clave !== clave) { setAntes({ n, clave }); setP(pide < 0 ? 0 : Math.floor(pide / N)); setPide(-1); }
  const T = Math.ceil(n / N), q = Math.max(0, Math.min(p, T - 1));
  const ir = (x: number) => { setP(x); setPide(-1); }, ver = (i: number) => { setP(Math.floor(i / N)); setPide(i); };
  const oculto = (i: number) => Math.floor(i / N) !== q;
  return { p: q, T, n, ir, ver, oculto, cl: (i, base = "") => [base, oculto(i) ? "pgx" : ""].filter(Boolean).join(" ") };
}

export function Paginas({ pg: { p, T, n, ir }, lista }: { pg: Paginador; lista: RefObject<HTMLElement | null> }) {
  const nav = useRef<HTMLElement>(null);
  if (T < 2) return null;
  const va = (x: number) => () => {
    ir(x);
    requestAnimationFrame(() => {
      nav.current?.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true });
      const w = lista.current;
      if (!w) return;
      if (w.closest("dialog")) { (w.closest(".nd-scroll") ?? w).scrollTop = 0; return; }
      const y = w.getBoundingClientRect().top;
      if (y < 76) window.scrollBy(0, y - 90);
    });
  };
  return (
    <nav className="pgr" aria-label="Páginas" ref={nav}>
      <p className="num">{`${p * N + 1} a ${Math.min(n, p * N + N)} de ${fm(n)}`}</p>
      <div>
        <button type="button" data-pg={p - 1} disabled={!p} aria-label="Página anterior" onClick={va(p - 1)}>{DZ.izq}</button>
        {Array.from({ length: T }, (_, i) =>
          T > 7 && i && i < T - 1 && Math.abs(i - p) > 1
            ? Math.abs(i - p) === 2 ? <span key={i}>…</span> : null
            : <button key={i} type="button" className="num" data-pg={i} aria-current={i === p ? "page" : undefined} aria-label={`Página ${i + 1}`} onClick={va(i)}>{i + 1}</button>)}
        <button type="button" data-pg={p + 1} disabled={p >= T - 1} aria-label="Página siguiente" onClick={va(p + 1)}>{DZ.der}</button>
      </div>
    </nav>
  );
}
