"use client";

import { useRef } from "react";
import Link from "next/link";
import type { Cot } from "@/lib/bodega/stock";
import { iguales } from "@/lib/bodega/opciones";
import { dias, dmy, norm, vence } from "@/lib/bodega/util";
import { useDatos, useRecordado } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Camion } from "./piezas";

const PILL: Record<string, string> = { Pendiente: "medio", Parcial: "out", Completa: "alto", Vencida: "bajo", Cerrada: "ok" };
const FILA = (c: Cot) => [c.id, c.cl, c.rut, c.ej, dmy(c.ap), dmy(c.ve), c.pc, c.es];

export function Cotizaciones() {
  const D = useDatos(), [v, set] = useRecordado("cotizaciones", SIN_FILTRO), s = norm(v.s.trim()), f = v.f, hace = (c: Cot) => dias(c.ap, D.hoy);
  const cerradas = Object.values(D.C).filter((c) => c.di == null).sort((a, b) => hace(a) - hace(b)), A: Cot[] = [...D.abiertas, ...cerradas];
  const pasa = (c: Cot) =>
    (!s || norm([c.id, c.cl, c.rut, c.rut.replace(/\./g, ""), c.ej, c.ob].join(" ")).includes(s)) && (!f.es || c.es === f.es) && (!f.cl || c.cl === f.cl) && (!f.ej || c.ej === f.ej) &&
    (!f.ap || hace(c) <= (f.ap.includes("30") ? 30 : 7)) && (!f.ve || (f.ve === "Vencida" ? c.es === "Vencida" : c.di != null && c.di <= 7));
  const G = [{ t: "Por despachar", x: "", L: A.filter((c) => c.di != null && pasa(c)) }, { t: "Ya no se despachan", x: "Vencieron, salieron completas o se cerraron. Quedan aquí solo para consultarlas.", L: cerradas.filter(pasa) }];
  const n1 = G[0].L.length, pg = usePaginas(n1 + G[1].L.length, JSON.stringify(v)), lista = useRef<HTMLDivElement>(null);
  return (
    <div className="dp cq">
      <div className="page-head">
        <div><p className="eyebrow">Operación<i>/</i>Cotizaciones aprobadas</p><h1>Cotizaciones aprobadas</h1><p className="sub">Llegan desde DMC Sistema y reservan stock hasta que vencen.</p></div>
        <div className="actions"><Csv id="cotizaciones" nombre="cotizaciones-aprobadas" unidad="cotizaciones" titulos={["N° COT", "Cliente", "RUT", "Ejecutivo", "Aprobada", "Vence reserva", "% despachado", "Estado"]} todo={() => A.map(FILA)} filtrado={() => A.filter(pasa).map(FILA)} /></div>
      </div>
      <Filtros id="cq" ids={["cqs", "cqq", "cqf", "cqp", "cqc"]} ph="Busca por N°, cliente o RUT" lab="Buscar cotizaciones" valor={v} cambia={set} campos={[
        { k: "es", t: "Estado", o: [["", "Todos"], ...Object.keys(PILL).map((x): [string, string] => [x, x])] },
        { k: "cl", t: "Cliente", o: iguales("Todos", A.map((c) => c.cl)) },
        { k: "ej", t: "Ejecutivo", o: iguales("Todos", A.map((c) => c.ej)) },
        { k: "ap", t: "Aprobación", o: [["", "Cualquier fecha"], ["Últimos 7 días", "Últimos 7 días"], ["Últimos 30 días", "Últimos 30 días"]] },
        { k: "ve", t: "Reserva", o: [["", "Todas"], ["Vence en 7 días o menos", "Vence en 7 días o menos"], ["Vencida", "Vencida"]], chip: { Vencida: "Reserva vencida" } },
      ]} />
      <div id="cql" className="cq-l" ref={lista}>
        {G.map((g, j) => g.L.length > 0 && (
          <section className={"cq-g" + (g.L.every((_, i) => pg.oculto(i + j * n1)) ? " pgx" : "")} key={g.t}>
            <h2>{g.t} <span className="num">{g.L.length}</span></h2>
            {g.x && <p className="cq-x">{g.x}</p>}
            <ul>{g.L.map((c, i) => <Fila key={c.id} c={c} cl={pg.cl(i + j * n1, "cq-r")} />)}</ul>
          </section>
        ))}
      </div>
      <Paginas pg={pg} lista={lista} />
      <p className="d-none" id="cqn" role="status" hidden={G.some((g) => g.L.length)}>Ninguna cotización calza con lo que buscas.</p>
    </div>
  );
}
function Fila({ c, cl }: { c: Cot; cl: string }) {
  const D = useDatos(), o = c.di != null, h = o && c.di! <= 8;
  return (
    <li className={cl} data-id={c.id}>
      <div className="q1"><b className="num">{c.id}</b><span className={`pill ${PILL[c.es]}`}>{c.es}</span></div>
      <div className="q2"><b>{c.cl}</b><span className="num">RUT {c.rut}</span></div>
      <div className="q3"><b>{c.ej}</b><span className="num">Aprobada {dmy(c.ap)}</span></div>
      <div className="q4"><b className={h ? "hot" : ""}>{o ? vence(c.di!) : c.es === "Vencida" ? "Reserva vencida" : c.es === "Completa" ? "Salió todo" : "Se cerró con saldo"}</b><span className="num">{o || c.es === "Vencida" ? dmy(c.ve) : ""}</span></div>
      <div className="q5"><Camion hot={h} cols={D.itemsStock(c).map((i) => ({ c: i[0], a: i[2] / i[1], b: 0 }))} /><span className="num"><b>{c.pc}%</b> despachado</span></div>
      <Link className={"cq-b" + (o ? "" : " v")} href={`/despachar/${c.id}`} prefetch={false} aria-label={(o ? "Despachar " : "Ver ") + c.id}>{o ? DZ.camion : DZ.ojo}{o ? "Despachar" : "Ver"}</Link>
    </li>
  );
}
