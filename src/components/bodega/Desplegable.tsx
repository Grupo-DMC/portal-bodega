"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { clave, norm } from "@/lib/bodega/util";
import { DZ } from "./iconos";

type Opcion = { t: string; g: string; i: number };
type Abierto = { s: HTMLSelectElement; q: string; estilo: CSSProperties; arriba: boolean; alto: number; nombre: string; dentro: Element };

const opciones = (s: HTMLSelectElement): Opcion[] =>
  [...s.options].map((x) => ({ t: x.textContent ?? "", g: x.parentElement instanceof HTMLOptGroupElement ? x.parentElement.label : "", i: x.index }));

function medir(s: HTMLSelectElement, q: string): Abierto {
  const r = s.getBoundingClientRect(), dl = s.closest("dialog"), w = Math.max(r.width, Math.min(250, innerWidth - 24)), x = Math.min(r.left, innerWidth - w - 10);
  const arriba = innerHeight - r.bottom < 240 && r.top > 300;
  const estilo: CSSProperties = { position: dl ? "fixed" : "absolute", left: x + (dl ? 0 : scrollX), width: w };
  if (arriba) estilo.bottom = dl ? innerHeight - r.bottom : document.documentElement.clientHeight - r.bottom - scrollY;
  else estilo.top = r.top + (dl ? 0 : scrollY);
  return { s, q, estilo, arriba, alto: r.height, nombre: s.getAttribute("aria-label") || s.closest("label")?.querySelector("span")?.textContent || "Elegir", dentro: dl ?? document.body };
}

/** En todos los `select` del sistema se escribe para filtrar. Va una sola vez en el marco. */
export function Desplegable() {
  const [ab, setAb] = useState<Abierto | null>(null), actual = useRef<Abierto | null>(null), ruta = usePathname();
  const pon = (a: Abierto | null) => {
    actual.current?.s.removeAttribute("data-ab");
    a?.s.setAttribute("data-ab", "");
    actual.current = a;
    setAb(a);
  };
  useEffect(() => {
    // El select no abre su lista nativa: el toque cae en su contenedor y abre la nuestra.
    const toque = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest || t.closest(".cbx")) return;
      const c = t instanceof HTMLSelectElement ? [t] : [...t.querySelectorAll<HTMLSelectElement>("select.select")].slice(0, 30);
      const s = c.find((x) => { const r = x.getBoundingClientRect(); return r.width && !x.disabled && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      if (s) { e.preventDefault(); if (actual.current?.s === s) { pon(null); s.focus({ preventScroll: true }); } else pon(medir(s, "")); }
      else if (actual.current) pon(null);
    };
    const tecla = (e: KeyboardEvent) => {
      const s = e.target;
      if (!(s instanceof HTMLSelectElement) || !s.matches("select.select") || e.ctrlKey || e.metaKey || e.altKey) return;
      const abre = ["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key);
      if (!abre && e.key.length !== 1) return;
      e.preventDefault(); e.stopPropagation(); pon(medir(s, abre ? "" : e.key));
    };
    const cambio = () => { if (actual.current && document.activeElement?.getAttribute("role") !== "combobox") pon(null); };
    document.addEventListener("click", toque, true); document.addEventListener("keydown", tecla, true); window.addEventListener("resize", cambio);
    return () => { document.removeEventListener("click", toque, true); document.removeEventListener("keydown", tecla, true); window.removeEventListener("resize", cambio); };
  }, []);
  useEffect(() => () => pon(null), [ruta]);
  if (!ab) return null;
  return createPortal(<Lista key={ab.nombre + ab.estilo.left + ab.estilo.top} ab={ab} cerrar={(foco) => { pon(null); if (foco) ab.s.focus({ preventScroll: true }); }} vigente={() => actual.current === ab} />, ab.dentro);
}

function Lista({ ab, cerrar, vigente }: { ab: Abierto; cerrar: (foco?: boolean) => void; vigente: () => boolean }) {
  const { s } = ab, [q, setQ] = useState(ab.q), caja = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null);
  const filtra = (x: string) => { const a = norm(x.trim()), b = clave(x); return opciones(s).filter((o) => !a || norm(o.t).includes(a) || (b && clave(o.t).includes(b)) || (o.g && norm(o.g).includes(a))); };
  const O = filtra(q);
  const [at, setAt] = useState(() => (norm(ab.q.trim()) ? 0 : O.findIndex((o) => o.i === s.selectedIndex)));
  useEffect(() => { inp.current?.focus({ preventScroll: true }); }, []);
  useLayoutEffect(() => { caja.current?.querySelector(".at")?.scrollIntoView({ block: "nearest" }); }, [at, q]);
  const elige = (i: number) => {
    const o = O[i];
    if (!o) return;
    const otra = s.selectedIndex !== o.i;
    s.selectedIndex = o.i;
    cerrar(true);
    if (otra) s.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <div className={"cbx" + (ab.arriba ? " up" : "")} style={ab.estilo} ref={caja}
      onMouseDown={(e) => { e.stopPropagation(); if (e.target !== inp.current) e.preventDefault(); }}
      onClick={(e) => { e.stopPropagation(); const n = (e.target as Element).closest("[data-n]"); if (n) elige(Number(n.getAttribute("data-n"))); }}>
      <div className="cbi">
        {DZ.lupa}
        <input ref={inp} type="text" role="combobox" aria-expanded="true" aria-controls="cbl" aria-autocomplete="list" autoComplete="off" aria-label={`${ab.nombre}, escribe para filtrar`} placeholder="Escribe para filtrar"
          aria-activedescendant={at > -1 && O.length ? `cbo${at}` : undefined} style={{ height: ab.alto }} value={q}
          onChange={(e) => { e.stopPropagation(); const x = e.target.value; setQ(x); setAt(norm(x.trim()) ? 0 : filtra(x).findIndex((o) => o.i === s.selectedIndex)); }}
          onBlur={() => setTimeout(() => { if (vigente() && !caja.current?.contains(document.activeElement)) cerrar(); }, 0)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (O.length) setAt((at + (e.key === "ArrowDown" ? 1 : -1) + O.length) % O.length); }
            else if (e.key === "Enter") { e.preventDefault(); elige(at); }
            else if (e.key === "Escape") { e.preventDefault(); cerrar(true); }
            else if (e.key === "Tab") cerrar(true);
          }} />
      </div>
      <ul id="cbl" role="listbox">
        {O.length ? O.map((o, i) => [
          o.g && o.g !== O[i - 1]?.g ? <li key={`g${o.i}`} className="g" role="presentation">{o.g}</li> : null,
          <li key={o.i} role="option" id={`cbo${i}`} data-n={i} aria-selected={o.i === s.selectedIndex} className={i === at ? "at" : undefined}>{o.t}</li>,
        ]) : <li className="z" role="presentation">Nada calza con “{q.trim()}”</li>}
      </ul>
    </div>
  );
}
