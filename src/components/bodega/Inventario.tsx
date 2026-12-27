"use client";

import { useRef } from "react";
import Link from "next/link";
import { deFamilias, iguales } from "@/lib/bodega/opciones";
import { corta } from "@/lib/bodega/stock";
import { clave, dmy, fm, norm } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { cuantoFalta, Ft, IcoFam, Uso } from "./piezas";

export function Inventario() {
  const D = useDatos(), { movs } = useUi(), [v, set] = useRecordado("inventario", SIN_FILTRO), s = norm(v.s.trim()), k = clave(v.s), f = v.f, V = D.V, caja = useRef<HTMLDivElement>(null);
  const tran = D.bodegas.filter((b) => b.t === "tran").map((b) => b.x), guarda = D.bodegas.filter((b) => b.t !== "tran");
  const L = D.KS.filter((c) => {
    const x = V[c];
    return (!s || norm([c, x.d, x.f, x.s].join(" ")).includes(s) || (!!k && clave(c).includes(k))) && (!f.fa || x.f === f.fa) && (!f.su || x.s === f.su) && (!f.es || x.e === f.es) &&
      (!f.bo || (x.b[+f.bo] ?? 0) > 0) && (!f.re || (f.re === "si" ? x.re > 0 : x.re > x.di));
  });
  if (f.or) L.sort((a, b) => (f.or === "co" ? (a < b ? -1 : 1) : f.or === "st" ? V[b].di - V[a].di : V[a].di / V[a].mi - V[b].di / V[b].mi));
  const fams = [...new Set([...D.familias, ...D.KS.map((c) => V[c].f)])], G = f.or ? [] : fams.map((g) => ({ g, L: L.filter((c) => V[c].f === g) })).filter((x) => x.L.length);
  const LV = f.or ? L : G.flatMap((x) => x.L), pg = usePaginas(LV.length, JSON.stringify(v));
  const csv = (X: string[]) => X.map((c) => {
    const x = V[c];
    return [c, x.d, x.f, x.s === "—" ? "" : x.s, x.di, ...guarda.map((b) => x.b[b.x] ?? 0), x.re, x.di - x.re, x.rv, x.tr, x.mi, { lo: "Bajo el mínimo", ne: "Justo", ok: "Bien" }[x.e], x.ul && dmy(x.ul)];
  });
  const fila = (c: string) => {
    const x = V[c];
    return (
      <li key={c} className={pg.cl(LV.indexOf(c), `iv-r ${x.e}`)}>
        <div className="iv-b"><Ft c={c} /></div>
        <div className="iv-n"><Link href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><b>{c}</b><span>{x.d}</span></Link><small>{x.f + (x.s !== "—" ? `, ${x.s}` : "")}</small></div>
        <div className="iv-q"><b className="num">{fm(x.di)}</b><span className="es">{cuantoFalta(x)}</span></div>
        <Uso c={c} />
        <ul className="iv-w num">
          {guarda.filter((b) => !b.nueva || x.b[b.x]).map((b) => <li key={b.x}>{corta(b)} <b>{fm(x.b[b.x] ?? 0)}</b></li>)}
          {x.tr > 0 && <li className="in">{DZ.camion}Vienen {fm(x.tr)}</li>}{x.rv > 0 && <li className="rv">{DZ.vuelve}{fm(x.rv)} en revisión</li>}
        </ul>
        <button type="button" className="iv-m" data-mv={c} aria-label={`Ver movimientos de ${c}`} onClick={() => movs(c)}>{DZ.movs}<span>Movimientos</span></button>
      </li>
    );
  };
  return (
    <div className="dp cq iv" id="iv">
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Inventario</p><h1>Inventario</h1></div>
        <div className="actions"><Csv id="inventario" nombre="inventario" unidad="productos" titulos={["Código", "Descripción", "Familia", "Subfamilia", "Disponible", ...guarda.map((b) => b.n), "Reservado", "Libre", "En revisión", "En tránsito", "Mínimo", "Estado", "Último ingreso"]} todo={() => csv(D.KS)} filtrado={() => csv(LV)} /></div>
      </div>
      <Filtros id="iq" ph="Busca por código, descripción o familia" valor={v} cambia={set} campos={[
        { k: "fa", t: "Familia", o: deFamilias(D) },
        { k: "su", t: "Subfamilia", o: iguales("Todas", D.KS.map((c) => V[c].s).filter((x) => x !== "—")) },
        { k: "es", t: "Estado", o: [["", "Todos"], ["lo", "Bajo el mínimo"], ["ne", "Justo"], ["ok", "Bien"]] },
        { k: "bo", t: "Bodega", o: [["", "Todas"], ...guarda.map((b): [string, string] => [String(b.x), `Con stock en ${corta(b)}`]), ...tran.map((x): [string, string] => [String(x), "Vienen en camino"])] },
        { k: "re", t: "Reservas", o: [["", "Todos"], ["si", "Con stock reservado"], ["ov", "Reservado más de lo que hay"]] },
        { k: "or", t: "Ordenar", o: [["", "Por familia"], ["ur", "Más urgente primero"], ["st", "Más stock primero"], ["co", "Por código"]] },
      ]} />
      <div id="ivl" ref={caja}>
        {f.or ? <ul className="iv-l">{L.map(fila)}</ul> : G.map((x) => <section key={x.g} className={x.L.every((c) => pg.oculto(LV.indexOf(c))) ? "pgx" : undefined}><h2><IcoFam f={x.g} />{x.g}</h2><ul className="iv-l">{x.L.map(fila)}</ul></section>)}
      </div>
      <Paginas pg={pg} lista={caja} />
      <p className="d-none" id="ivn" role="status" hidden={L.length > 0}>Ningún producto calza con lo que buscas.</p>
    </div>
  );
}
