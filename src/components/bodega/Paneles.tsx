"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { anotarDocumentoAction, marcarDocumentoAction } from "@/actions/bodega";
import { curva, docs, eventos, iconoDoc, nombreDoc, paraQuien, pasa, sinCola, tipoDe, titulo, type Evento, type FiltroMov } from "@/lib/bodega/movimientos";
import type { Movimiento } from "@/lib/bodega/tipos";
import { dm, dmy, fm, masDias, sg } from "@/lib/bodega/util";
import { DZ } from "./iconos";
import { useDatos, useMemoria, useUi } from "./contexto";
import { Dialogo } from "./Dialogo";
import { Paginas, usePaginas } from "./Paginas";
import { Camion, Ft, Pallet } from "./piezas";

const TI: Partial<Record<Movimiento["t"], string>> = { "ENTRADA PACKING": "Entrada", "CAMBIO DE ESTADO": "Cambio de estado" };
export const FILTRO_MOV: FiltroMov = { s: "", f: {}, dia: "" };
const ficha = (c: string) => `/ficha/${encodeURIComponent(c)}`;

/** Un movimiento en la lista de un producto. */
export function MovProducto({ m, cl, cod }: { m: Movimiento; cl?: string; /** Dice también de qué producto es. */ cod?: boolean }) {
  const n = m.q < 0;
  return (
    <li className={cl || undefined}>
      <span className="ico">{DZ[tipoDe(m).i]}</span>
      <div>
        <b>{cod && `${m.c}. `}{(m.q > 0 && m.t === "CAMBIO DE ESTADO" ? undefined : TI[m.t]) ?? tipoDe(m).n}{m.cl && <> <span>{(n ? "para " : "de ") + m.cl}</span></>}</b>
        <small>{[m.k, m.m, m.doc].filter(Boolean).join(". ")}</small>
        <small>{`${dmy(m.f)} ${m.h}, ${m.u}`}</small>
      </div>
      <div className="mq num"><b className={n ? "neg" : "pos"}>{sg(m.q)}</b><small>{`${m.b.replace("Bodega ", "")}: ${fm(m.s)}`}</small></div>
    </li>
  );
}

function ListaMovs({ L }: { L: Movimiento[] }) {
  const ul = useRef<HTMLUListElement>(null), pg = usePaginas(L.length);
  return <><ul className="mvl" ref={ul}>{L.map((m, i) => <MovProducto key={m.id} m={m} cl={pg.cl(i)} />)}</ul><Paginas pg={pg} lista={ul} /></>;
}

/** Panel: movimientos de un producto. */
export function PanelMovs({ c, abierto, cerrar }: { c: string; abierto: boolean; cerrar: () => void }) {
  const D = useDatos(), v = D.P[c], L = D.movs.filter((m) => m.c === c);
  return (
    <Dialogo abierto={abierto} cerrar={cerrar} foco="#mvt" className="nd mvd" id="mvd" aria-labelledby="mvt">
      {v && <>
        <div className="nd-head">
          <div className="gr"><h2 id="mvt" tabIndex={-1}>Movimientos de {c}</h2><div className="nd-sub">{v.d}</div></div>
          <button type="button" className="nd-ib" data-mx="" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>{DZ.x}</button>
        </div>
        <div className="nd-scroll">{L.length ? <ListaMovs key={c} L={L} /> : <div className="nd-empty"><b>Sin movimientos</b>{c} no se ha movido en el último mes.</div>}</div>
        <div className="nd-foot">
          <Link className="btn sec" href={ficha(c)} prefetch={false}>{DZ.cot}Ver ficha</Link>
          <Link className="btn pri" href={`/movimientos/${encodeURIComponent(c)}`} prefetch={false}>{DZ.movs}Ver en Movimientos</Link>
        </div>
      </>}
    </Dialogo>
  );
}

/** Cómo fue cambiando el stock total de un producto. */
export function Curva({ c, solo }: { c: string; solo?: boolean }) {
  const D = useDatos(), v = D.V[c], k = curva(c, D, D.R);
  if (!k) return null;
  return (
    <section className="mo-c">
      {!solo && <div className="mo-ci"><Ft c={c} /><div><b>{c}</b><span>{v.d}</span></div><p className="num"><b>{fm(v.di)}</b> hoy</p><Link className="btn sec sm" href={ficha(c)} prefetch={false}>{DZ.cot}Ver ficha</Link></div>}
      <div className="mo-cg">
        <svg viewBox="0 0 1000 122" preserveAspectRatio="none" role="img" aria-label={`Stock de ${c} en los últimos 30 días: de ${fm(k.antes)} a ${fm(v.di)}`}><path className="ar" d={`${k.s}V122H0Z`} /><path className="li" d={k.s} /><path className="mi" d={`M0 ${k.min}H1000`} /></svg>
        <span className="ml num" style={{ top: `${(+k.min / 122) * 100}%` }}>Mínimo {fm(v.mi)}</span>
      </div>
      <p className="mo-ax num"><span>{`${dm(masDias(D.hoy, -30))}, había ${fm(k.antes)}`}</span><span>{`${dm(D.hoy)}, hay ${fm(v.di)}`}</span></p>
    </section>
  );
}

function Dibujo({ e }: { e: Evento }) {
  const D = useDatos();
  if (e.t === "DESPACHO COT") {
    const c = D.C[e.k];
    if (!c) return null;
    const cols = D.itemsStock(c).map((i) => {
      const r = e.L.find((x) => x.c === i[0]), b = r ? Math.min(-r.q, i[2]) / i[1] : 0;
      return { c: i[0], a: Math.max(0, i[2] / i[1] - b), b };
    });
    return <><div className="road"><Camion lab cols={cols} /></div><p className="mo-k"><span className="b" />Salió en esta guía<span className="a" />Salió en otras</p></>;
  }
  if (e.t === "DEVOLUCIÓN") return <div className="road rev"><Camion cols={e.L.map((r) => ({ c: r.c, a: 0, b: 1 }))} /></div>;
  if (e.t === "ENTRADA PACKING" || e.t === "SALIDA MANUAL") return <div className="road"><Pallet cajas={e.L.map(() => "r")} /></div>;
  return null;
}

/** Panel: análisis de un documento. */
export function PanelDoc({ id, abierto, cerrar, ir }: { id: number; abierto: boolean; cerrar: () => void; ir: (id: number) => void }) {
  const D = useDatos(), mem = useMemoria(), { toast } = useUi(), caja = useRef<HTMLDialogElement>(null);
  const [nota, setNota] = useState(""), [ocupado, empezar] = useTransition(), [ultimo, setUltimo] = useState(id);
  if (ultimo !== id) { setUltimo(id); setNota(""); }
  const e = D.EV.find((x) => x.id === id);
  const foco = (s: string) => requestAnimationFrame(() => caja.current?.querySelector<HTMLElement>(s)?.focus());
  const va = (x: Evento | undefined) => { if (!x) return; ir(x.id); foco("#mdt"); };
  const x = D.revisiones[id] ?? { n: [], m: false };
  let p = -1, E: Evento[] = [];
  if (e && abierto) {
    const f = (mem.current.get("mov") as FiltroMov | undefined) ?? FILTRO_MOV;
    E = eventos(D.R.filter((r) => pasa(r, f, D, D.revisiones) && (!f.dia || r.f === f.dia)));
    p = E.indexOf(e);
  }
  const rel = e ? D.EV.filter((o) => o !== e && (o.D.some((t) => e.D.includes(t)) || (!!e.k && o.k === e.k))) : [];
  const dev = e ? D.devs.filter((r) => (e.t === "DEVOLUCIÓN" && e.L.some((l) => l.c === r.c) && `Guía ${r.g}` === e.D[0]) || (e.t === "CAMBIO DE ESTADO" && e.doc.includes(r.id)) || (e.t === "DESPACHO COT" && `Guía ${r.g}` === e.D[0])) : [];
  const cot = e?.k ? D.C[e.k] : undefined;

  const anota = (ev: React.FormEvent) => {
    ev.preventDefault();
    const t = nota.trim();
    if (!t || ocupado) { foco("#mdn"); return; }
    empezar(async () => {
      const r = await anotarDocumentoAction({ id, t });
      if (r.ok) setNota("");
      toast(r.ok ? "Nota guardada en el documento" : r.error);
      foco("#mdn");
    });
  };
  const marca = () => empezar(async () => {
    const r = await marcarDocumentoAction({ id, m: !x.m });
    toast(r.ok ? (x.m ? "Marca quitada" : "Marcado para revisar") : r.error);
    foco("[data-ma]");
  });

  return (
    <Dialogo abierto={abierto} cerrar={cerrar} foco="#mdt" caja={caja} className="nd mvd mdd" id="mdd" aria-labelledby="mdt"
      onKeyDown={(k) => {
        if ((k.target as Element).matches("input")) return;
        if (k.key === "ArrowLeft" && p > 0) va(E[p - 1]);
        if (k.key === "ArrowRight" && p > -1) va(E[p + 1]);
      }}>
      {e && <>
        <div className="nd-head">
          <div className="gr"><h2 id="mdt" tabIndex={-1}>{nombreDoc(e.D[0])}</h2><div className="nd-sub">{`${tipoDe(e).n}, ${dmy(e.f)} ${e.h}`}</div></div>
          {p > -1 && E.length > 1 && <>
            <button type="button" className="nd-ib" data-go={E[p - 1]?.id ?? ""} disabled={!p} aria-label="Documento anterior de la lista" title="Anterior" onClick={() => va(E[p - 1])}>{DZ.izq}</button>
            <button type="button" className="nd-ib" data-go={E[p + 1]?.id ?? ""} disabled={p >= E.length - 1} aria-label="Documento siguiente de la lista" title="Siguiente" onClick={() => va(E[p + 1])}>{DZ.der}</button>
          </>}
          <button type="button" className="nd-ib" data-x="" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>{DZ.x}</button>
        </div>
        <div className="nd-scroll dp">
          <Dibujo e={e} />
          <div className="rv-e">
            <p className="mo-q">
              <b>{e.u}</b> {tipoDe(e).v} {e.L.map((r, i) => <Fragment key={r.id}>{i > 0 && ", "}<b>{`${fm(Math.abs(r.q))} de ${r.c}`}</b></Fragment>)}
              {`${paraQuien(e)}.${e.m ? ` ${sinCola(e.m).replace(/^Disponible → Dañado$/, "Pasó de disponible a dañado")}.` : ""}`}
            </p>
            <ul className="mo-ds">{docs(e).map((t) => <li key={t}>{DZ[iconoDoc(t)]}{nombreDoc(t)}</li>)}</ul>
          </div>
          <div className="rv-e">
            <h3>Qué cambió en el stock</h3>
            <ul className="mo-x">{e.L.map((r) => {
              const dv = r.t === "DEVOLUCIÓN";
              return (
                <li key={r.id}>
                  <Ft c={r.c} /><div><Link href={ficha(r.c)} prefetch={false}><b>{r.c}</b></Link><small>{r.b}</small></div>
                  <p className="num">{dv ? <b>{fm(r.q)} en revisión</b> : <><span>{fm(r.an)}</span><i className={r.q < 0 ? "neg" : "pos"}>{sg(r.q)}</i><b>{fm(r.s)}</b></>}</p>
                  {r.ok === false
                    ? <div className="mo-w">{DZ.alerta}<span><b>El saldo no calza.</b>{` El movimiento anterior dejó ${fm(r.pv ?? 0)}${dv ? ", y una devolución en revisión no cambia el stock" : `, así que debía quedar en ${fm(r.es ?? 0)}`}. Quedó en ${fm(r.s)}.`}</span></div>
                    : <div className={"mo-w " + (r.ok ? "ok" : "nd0")}>{r.ok && DZ.ck}<span>{r.ok ? "Calza con el movimiento anterior" : "Es el primer movimiento cargado, no hay con qué compararlo"}</span></div>}
                </li>
              );
            })}</ul>
          </div>
          {cot && <div className="rv-e"><h3>Cotización</h3><Link className="mo-g" href={`/despachar/${cot.id}`} prefetch={false}>{DZ.cot}<span><b className="num">{cot.id}</b><small>{`${cot.cl}, ${cot.es.toLowerCase()}, ${cot.pc}% despachado`}</small></span>{DZ.flecha}</Link></div>}
          {dev.length > 0 && <div className="rv-e"><h3>Devoluciones de esta guía</h3>{dev.map((r) => <Link key={r.id} className="mo-g" href="/devoluciones" prefetch={false}>{DZ.vuelve}<span><b className="num">{r.id}</b><small>{`${fm(r.q)} de ${r.c}, ${r.done ? "revisada" : "por revisar"}`}</small></span>{DZ.flecha}</Link>)}</div>}
          {e.t === "AJUSTE CONTEO" && <div className="rv-e"><h3>Conteo</h3><Link className="mo-g" href={`/conteo/${e.doc.replace("Conteo ", "")}`} prefetch={false}>{DZ.ajuste}<span><b>{e.doc.replace("Conteo ", "")}</b><small>Ver el conteo</small></span>{DZ.flecha}</Link></div>}
          {rel.length > 0 && <div className="rv-e"><h3>{e.k ? `Otros despachos de ${e.k}` : "Con el mismo documento"}</h3><ul className="mo-r">{rel.map((o) => (
            <li key={o.id}><button type="button" data-ev={o.id} onClick={() => va(o)}>
              <span className="ico">{DZ[tipoDe(o).i]}</span><span><b>{titulo(o)}</b><small>{`${dmy(o.f)} ${o.h}, ${o.D[0]}`}</small></span>
              <span className="num">{o.L.map((r, i) => <Fragment key={r.id}>{i > 0 && <br />}{`${sg(r.q)} ${r.c}`}</Fragment>)}</span>
            </button></li>
          ))}</ul></div>}
          <div className="rv-e mo-nt">
            <h3>Notas</h3>
            {x.n.length > 0 && <ol className="ra-h">{x.n.map((n, i) => <li key={i}><b>{n.a}</b> {n.k ?? "anotó"}<time className="num">{n.w}</time>{n.t && <p>{n.t}</p>}</li>)}</ol>}
            <form onSubmit={anota}>
              <label className="field"><span>Escribe lo que encontraste</span><input className="input" id="mdn" placeholder="Ej: la guía física dice 3, no 2" autoComplete="off" maxLength={400} value={nota} onChange={(ev) => setNota(ev.target.value)} /></label>
              <button type="submit" className="btn sec">{DZ.nota}Anotar</button>
            </form>
          </div>
        </div>
        <div className="nd-foot">
          <button type="button" className="btn sec" data-pr="" onClick={() => window.print()}>{DZ.imprimir}Imprimir</button>
          <button type="button" className={"btn " + (x.m ? "sec" : "pri")} data-ma="" aria-pressed={x.m} onClick={marca}>{DZ.bandera}{x.m ? "Quitar marca" : "Marcar para revisar"}</button>
        </div>
      </>}
    </Dialogo>
  );
}
