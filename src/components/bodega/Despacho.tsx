"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deProductos, iguales } from "@/lib/bodega/opciones";
import { norm, vence } from "@/lib/bodega/util";
import { useDatos, useRecordado } from "./contexto";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Camion } from "./piezas";

/** Elegir la cotización que se va a cargar. */
export function Despacho() {
  const D = useDatos(), router = useRouter(), [v, set] = useRecordado("despacho", SIN_FILTRO), q = norm(v.s.trim()), f = v.f;
  const L = D.abiertas.filter((c) =>
    (!q || norm(`${c.id} ${c.cl} ${c.ob}`).includes(q)) && (!f.mo || (f.mo === "soon" ? c.di <= 8 : f.mo === "mid" ? c.es === "Parcial" : c.es === "Pendiente")) &&
    (!f.cl || c.cl === f.cl) && (!f.pr || D.itemsStock(c).some((i) => i[0] === f.pr && i[1] > i[2])));
  const x = !L.length && q ? Object.values(D.C).find((c) => c.di == null && norm(`${c.id} ${c.cl}`).includes(q)) : undefined;
  const pg = usePaginas(L.length, JSON.stringify(v)), caja = useRef<HTMLDivElement>(null);
  return (
    <div className="dp cq">
      <div className="page-head"><div><p className="eyebrow">Operación<i>/</i>Despacho</p><h1>Despacho</h1><p className="sub">Elige la cotización que vas a cargar.</p></div></div>
      <Filtros id="dq" ph="N° de cotización o cliente" valor={v} cambia={set} enter={() => { if (q && L.length === 1) router.push(`/despachar/${L[0].id}`); }} campos={[
        { k: "mo", t: "Mostrar", o: [["", "Todas"], ["soon", "Vencen pronto"], ["mid", "A medio despachar"], ["new", "Sin despachar"]] },
        { k: "cl", t: "Cliente", o: iguales("Todos", D.abiertas.map((c) => c.cl)) },
        { k: "pr", t: "Producto", o: deProductos(D.prods, (p) => !!D.V[p.c]) },
      ]} />
      <div className="d-grid" id="dgrid" ref={caja}>
        {L.map((c, k) => {
          const I = D.itemsStock(c), n = I.filter((i) => i[1] > i[2]).length, ya = c.es === "Parcial";
          return (
            <Link key={c.id} className={pg.cl(k, "d-tile")} href={`/despachar/${c.id}`} prefetch={false} data-id={c.id}>
              <span className="road"><Camion hot={c.di <= 8} cols={I.map((i) => ({ c: i[0], a: i[2] / i[1], b: 0 }))} /></span>
              <span className="d-t"><b className="num">{c.id}</b><span className="d-cl">{c.cl}</span></span>
              <span className="d-m"><span className={c.di <= 8 ? "hot" : ""}>{vence(c.di)}</span><span>{ya ? `${c.pc}% despachado` : "Sin despachar"}</span></span>
              <span className="d-go">{ya ? "Continuar" : "Despachar"}<small>{n}{n === 1 ? " producto" : " productos"}</small></span>
            </Link>
          );
        })}
        <Link className="d-man" href="/salida-manual" prefetch={false}>{DZ.vacia}<b>Salida sin cotización</b><span>Préstamo a técnico, garantía, reposición o uso interno</span></Link>
      </div>
      <Paginas pg={pg} lista={caja} />
      <p className="d-none" id="dnone" role="status" hidden={L.length > 0}>
        {L.length ? "" : x ? `${x.id} de ${x.cl} está ${x.es.toLowerCase()}, no se puede despachar.` : "No hay cotizaciones abiertas que calcen. Revisa el número, el cliente o los filtros."}
      </p>
      <p className="d-foot"><Link href="/cotizaciones" prefetch={false}>Ver todas las cotizaciones</Link></p>
    </div>
  );
}
