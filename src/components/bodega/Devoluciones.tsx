"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { estadoDev, resultadoEn, suma } from "@/lib/bodega/devoluciones";
import { deProductos, iguales } from "@/lib/bodega/opciones";
import type { Devolucion } from "@/lib/bodega/tipos";
import { fm, norm } from "@/lib/bodega/util";
import { useDatos, useMemoria, useRecordado } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft } from "./piezas";

const TITULOS = ["Devolución", "Producto", "Descripción", "Cantidad", "Cliente", "Guía", "Cotización", "Estado", "Al stock", "Fuera del stock", "Bodega", "Fecha", "Persona", "Qué pasó", "Detalle"];

/** Historial y auditoría de devoluciones. */
export function Devoluciones() {
  const D = useDatos(), mem = useMemoria(), router = useRouter(), [v, set] = useRecordado("devoluciones", SIN_FILTRO), [ab, setAb] = useState(""), s = norm(v.s.trim()), f = v.f;
  const A = [...D.devs].sort((a, b) => (a.id < b.id ? 1 : -1));
  const L = A.filter((r) => {
    const k = !r.done ? "" : suma(r.e, true) && suma(r.e, false) ? "mix" : suma(r.e, true) ? "ok" : "no";
    return (!s || norm([r.id, r.c, D.P[r.c].d, r.cl, `guia ${r.g}`, r.cot, r.m].join(" ")).includes(s)) && (!f.es || (f.es === "rev" ? !!r.done : estadoDev(r)[2] === f.es)) && (!f.re || k === f.re) &&
      (!f.cl || r.cl === f.cl) && (!f.pr || r.c === f.pr) && (!f.pe || r.log.some((l) => l.a === f.pe));
  });
  const p = L.filter((r) => !r.done).length, pg = usePaginas(L.length, JSON.stringify(v)), ul = useRef<HTMLUListElement>(null);
  const csv = (X: Devolucion[]) => X.flatMap((r) => r.log.map((l) => [r.id, r.c, D.P[r.c].d, r.q, r.cl, r.g, r.cot, estadoDev(r)[0], r.done ? suma(r.e, true) : "", r.done ? suma(r.e, false) : "", r.done ? r.bod : "", l.w, l.a, l.t, l.d]));
  const ir = (r: Devolucion) => { mem.current.set("revision.ir", r.id); mem.current.set("revision", SIN_FILTRO); router.push("/revision"); };
  return (
    <div className="dp cq rx" id="ra">
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Devoluciones</p><h1>Devoluciones</h1><p className="sub">Todo lo que ha vuelto de los clientes, con quién lo registró, lo revisó y lo corrigió.</p></div>
        <div className="actions"><Csv id="devoluciones" nombre="devoluciones" unidad="devoluciones" titulos={TITULOS} todo={() => csv(D.devs)} filtrado={() => csv(L)} cuenta={(r) => new Set(r.map((k) => k[0])).size} /></div>
      </div>
      <Filtros id="aq" ph="Busca por N° de devolución, producto, cliente, guía o cotización" valor={v} cambia={set} campos={[
        { k: "es", t: "Estado", o: [["", "Todos"], ["pen", "Por revisar"], ["rev", "Revisada"], ["cor", "Corregida"]] },
        { k: "re", t: "Resultado", o: [["", "Todos"], ["ok", "Volvió al stock"], ["no", "Fuera del stock"], ["mix", "Una parte y una parte"]] },
        { k: "cl", t: "Cliente", o: iguales("Todos", [...Object.values(D.C), ...D.devs].map((c) => c.cl)) },
        { k: "pr", t: "Producto", o: deProductos(D.prods, (x) => !!D.V[x.c]) },
        { k: "pe", t: "Persona", o: iguales("Todas", D.devs.flatMap((r) => r.log.map((l) => l.a))) },
      ]} />
      <ul className="ra-l" id="ral" ref={ul}>
        {L.map((r, i) => {
          const o = ab === r.id, [t, cl] = estadoDev(r), l = r.log[r.log.length - 1];
          return (
            <li key={r.id} className={pg.cl(i, "ra-r" + (o ? " op" : ""))} data-id={r.id}>
              <button type="button" className="ra-b" aria-expanded={o} onClick={() => setAb(o ? "" : r.id)}>
                <Ft c={r.c} /><span className="nm"><b className="num">{r.id}</b><span className="num">{fm(r.q)} de {r.c}</span></span>
                <span className="nm a3"><b className="w5">{r.cl}</b><span className="num">{(r.g ? `Guía ${r.g}` : "Sin guía registrada") + (r.cot ? `, ${r.cot}` : "")}</span></span>
                <span className="a4"><span className={`pill ${cl}`}>{t}</span></span><span className="nm a5"><b className="w5">{l.a}</b><span className="num">{l.w}</span></span>{DZ.abajo}
              </button>
              {o && <div className="ra-d">
                <div><h3>Qué pasó</h3><ol className="ra-h">{r.log.map((x, k) => <li key={k}><b>{x.a}</b> {x.t.charAt(0).toLowerCase() + x.t.slice(1)}<time className="num">{x.w}</time>{x.d && <p>{x.d}</p>}</li>)}</ol></div>
                <div className="ra-f">
                  <dl><div><dt>Producto</dt><dd>{r.c}, {D.P[r.c].d}</dd></div>{r.m && <div><dt>Motivo del cliente</dt><dd>{r.m}</dd></div>}<div><dt>Cotización</dt><dd>{(r.cot || "Sin asociar") + (r.x ? ", el producto no estaba en ella" : "")}</dd></div><div><dt>Resultado</dt><dd>{r.done ? resultadoEn(r) : "Todavía no se revisa"}</dd></div></dl>
                  <button type="button" className={`btn ${r.done ? "sec" : "pri"}`} data-ir={r.id} onClick={() => ir(r)}>{r.done ? DZ.corregir : DZ.ck}{r.done ? "Corregir" : "Revisar ahora"}</button>
                </div>
              </div>}
            </li>
          );
        })}
      </ul>
      <Paginas pg={pg} lista={ul} />
      <p className="d-none" id="ran" role="status" hidden={L.length > 0}>Ninguna devolución calza con lo que buscas.</p>
      <p className="ra-t" id="rat">{L.length ? (L.length === 1 ? "1 devolución" : `${L.length} devoluciones`) + (p ? `, ${p} por revisar` : "") : ""}</p>
    </div>
  );
}
