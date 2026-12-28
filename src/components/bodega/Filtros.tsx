"use client";

import { useEffect, useRef, useState } from "react";
import { DZ } from "./iconos";
import { IC } from "./piezas";

export type Filtro = { s: string; f: Record<string, string> };
export const SIN_FILTRO: Filtro = { s: "", f: {} };
export type CampoFiltro = { k: string; t: string; o: [string, string][]; /** Texto del filtro puesto cuando no es el de la opción. */ chip?: Record<string, string> };

/** Buscador con los filtros guardados detrás de un botón. */
export function Filtros({ id, ids = [id, undefined, undefined, `${id}-p`, `${id}-c`], ph, lab = ph, campos, valor, cambia, enter }: { id: string; /** Caja, buscador, botón, panel y filtros puestos. */ ids?: (string | undefined)[]; ph: string; lab?: string; campos: CampoFiltro[]; valor: Filtro; cambia: (v: Filtro) => void; /** Enter en el buscador. */ enter?: () => void }) {
  const [ab, setAb] = useState(false), box = useRef<HTMLDivElement>(null), bt = useRef<HTMLButtonElement>(null);
  const puestos = campos.filter((c) => valor.f[c.k]).map((c) => [c.k, c.chip?.[valor.f[c.k]] ?? c.o.find((o) => o[0] === valor.f[c.k])?.[1] ?? valor.f[c.k]]);
  useEffect(() => {
    if (!ab) return;
    const f = (e: MouseEvent) => { if (box.current && !e.composedPath().includes(box.current)) setAb(false); };
    document.addEventListener("click", f);
    return () => document.removeEventListener("click", f);
  }, [ab]);
  const quita = (k: string) => {
    const { [k]: _, ...f } = valor.f;
    cambia({ ...valor, f: k === "*" ? {} : f });
    bt.current?.focus();
  };
  return (
    <>
      <div className="cq-s" id={ids[0]} ref={box} onKeyDown={(e) => { if (e.key === "Escape" && ab) { setAb(false); bt.current?.focus(); } }}>
        <div className="search d-q">
          {IC.lupa}
          <input className="input" type="search" id={ids[1]} placeholder={ph} aria-label={lab} autoComplete="off" value={valor.s} onKeyDown={(e) => { if (enter && e.key === "Enter") { e.preventDefault(); enter(); } }} onChange={(e) => cambia({ ...valor, s: e.target.value })} />
          <button ref={bt} type="button" id={ids[2]} className={"cq-f" + (puestos.length ? " on" : "")} aria-expanded={ab} aria-controls={ids[3]} aria-label={puestos.length ? `Filtros, ${puestos.length} activos` : "Filtros"} onClick={() => setAb(!ab)}>
            <svg className="dz" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 9h24M9 16h14M13 23h6" /></svg><span>Filtros</span><b className="num" hidden={!puestos.length}>{puestos.length}</b>
          </button>
        </div>
        <div className="cq-p" id={ids[3]} role="group" aria-label="Filtros" hidden={!ab}>
          {campos.map((c) => (
            <label className="field" key={c.k}>
              <span>{c.t}</span>
              <select className="select" data-k={c.k} value={valor.f[c.k] ?? ""} onChange={(e) => cambia({ ...valor, f: { ...valor.f, [c.k]: e.target.value } })}>
                {c.o.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>
      <div className="cq-c" id={ids[4]} hidden={!puestos.length}>
        {puestos.map(([k, t]) => <button key={k} type="button" data-x={k} aria-label={`Quitar filtro ${t}`} onClick={() => quita(k)}>{t}{DZ.x}</button>)}
        {puestos.length > 1 && <button type="button" className="cl" data-x="*" onClick={() => quita("*")}>Limpiar todo</button>}
      </div>
    </>
  );
}
