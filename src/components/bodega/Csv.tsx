"use client";

import { useEffect, useRef, useState } from "react";
import { DZ } from "./iconos";
import { useUi } from "./contexto";

type Celda = string | number | null | undefined;
const q = (x: Celda) => {
  let v = String(x ?? "").trim();
  // Una planilla ejecutaría lo que parece fórmula.
  if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+$/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
};
function baja(nombre: string, filas: Celda[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + filas.map((r) => r.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = `${nombre}-dmc.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Descargar CSV: pregunta si va lo filtrado o todo. `cuenta` sirve cuando un elemento ocupa varias filas. */
export function Csv({ id, nombre, unidad, titulos, todo, filtrado, cuenta = (r) => r.length }: { id: string; nombre: string; unidad: string; titulos: string[]; todo: () => Celda[][]; filtrado: () => Celda[][]; cuenta?: (r: Celda[][]) => number }) {
  const { toast } = useUi(), [ab, setAb] = useState(false), box = useRef<HTMLDivElement>(null), bt = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ab) return;
    box.current?.querySelector<HTMLElement>(".cv-m button:not(:disabled)")?.focus();
    const c = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setAb(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setAb(false); bt.current?.focus(); } };
    document.addEventListener("click", c); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("click", c); document.removeEventListener("keydown", k); };
  }, [ab]);
  const a = ab ? cuenta(todo()) : 0, f = ab ? cuenta(filtrado()) : 0;
  const va = (solo: boolean) => () => {
    baja(nombre + (solo ? "-filtrado" : ""), [titulos, ...(solo ? filtrado() : todo())]);
    setAb(false); bt.current?.focus(); toast("CSV descargado");
  };
  return (
    <div className="cv" data-csv={id} ref={box}>
      <button type="button" className="btn sec" aria-expanded={ab} ref={bt} onClick={() => setAb(!ab)}>
        <svg className="dz" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4v16M9 14l7 7 7-7M5 27h22" /></svg>Descargar CSV
      </button>
      <div className="cv-m" hidden={!ab}>
        <button type="button" data-cv="f" disabled={f === a || !f} onClick={va(true)}><b>Lo filtrado</b><span>{ab && (f === a ? "No hay filtros puestos" : `${f} de ${a} ${unidad}`)}</span></button>
        <button type="button" data-cv="t" onClick={va(false)}><b>Todo</b><span>{ab && `${a} ${unidad}`}</span></button>
      </div>
    </div>
  );
}
