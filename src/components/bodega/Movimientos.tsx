"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { docs, eventos, filaCsv, iconoDoc, noCalza, nombreDia, pasa, sinCola, tipoDe, titulo, type Evento, type Fila, type FiltroMov } from "@/lib/bodega/movimientos";
import type { TipoMov } from "@/lib/bodega/tipos";
import { clave, dmy, fm, isoDe, MESES, sg, utc } from "@/lib/bodega/util";
import { DZ } from "./iconos";
import { useDatos, useMemoria, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, type CampoFiltro } from "./Filtros";
import { lunes } from "./Inicio";
import { Paginas, usePaginas, type Paginador } from "./Paginas";
import { Curva, FILTRO_MOV } from "./Paneles";

const SEM = 6048e5, DIA = 864e5, DN = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const TIPOS: [TipoMov, string][] = [["ENTRADA PACKING", "Entrada"], ["DEVOLUCIÓN", "Devolución"], ["DESPACHO COT", "Despacho"], ["SALIDA MANUAL", "Salida manual"], ["AJUSTE CONTEO", "Ajuste de conteo"], ["CAMBIO DE ESTADO", "Cambio de estado"]];
const TIT = ["Fecha", "Hora", "Tipo", "Producto", "Descripción", "Antes", "Movimiento", "Después", "Bodega", "Documento", "N° COT", "Cliente", "Motivo", "Persona", "¿Calza el saldo?", "Notas"];
const ficha = (c: string) => `/ficha/${encodeURIComponent(c)}`;
const unicos = (L: string[]): [string, string][] => [...new Set(L.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")).map((x) => [x, x]);

/** Semana: cada caja es un movimiento, amarilla si entró y morada si salió. */
function Semana({ B, wk, dia, irA, elige }: { B: Fila[]; wk: number; dia: string; irA: (n: number) => void; elige: (f: string) => void }) {
  const D = useDatos(), nav = useRef<HTMLDivElement>(null), HOY = utc(D.hoy), L0 = utc(lunes(D.hoy)), a = L0 + wk * SEM, A = new Date(a), Z = new Date(a + 6 * DIA);
  const min = Math.floor((Math.min(...D.R.map((r) => utc(r.f)), L0) - L0) / SEM);
  const mes = (x: Date) => MESES[x.getUTCMonth()];
  const cajas = (n: number, k: string) => n > 0 && <span className={k}>{Array.from({ length: Math.min(n, 8) }, (_, i) => <i key={i} />)}</span>;
  const S = DN.map((n, i) => {
    const x = a + i * DIA, f = isoDe(x), l = B.filter((r) => r.f === f), e = l.filter((r) => r.q > 0).length;
    return { n, x, f, d: new Date(x).getUTCDate(), t: l.length, e, s: l.length - e };
  });
  const te = S.reduce((s, x) => s + x.e, 0), ts = S.reduce((s, x) => s + x.s, 0);
  const va = (n: number, atras: boolean) => () => {
    irA(n);
    requestAnimationFrame(() => {
      const b = [...(nav.current?.querySelectorAll<HTMLButtonElement>("[data-wk]:not(.hy)") ?? [])], q = b[atras ? 0 : 1];
      (q?.disabled ? nav.current?.querySelector<HTMLButtonElement>("[data-wk]:not(:disabled)") : q)?.focus({ preventScroll: true });
    });
  };
  return (
    <section className="mo-w7">
      <header>
        <div>
          <h2>{wk === 0 ? "Esta semana" : wk === -1 ? "La semana pasada" : `Hace ${-wk} semanas`}</h2>
          <p className="num">{`${A.getUTCDate()}${mes(A) === mes(Z) ? "" : ` de ${mes(A)}`} al ${Z.getUTCDate()} de ${mes(Z)}. ${te + ts ? `${te ? te + (te === 1 ? " producto entró" : " productos entraron") : ""}${te && ts ? " y " : ""}${ts ? ts + (ts === 1 ? " salió" : " salieron") : ""}` : "Sin movimientos"}`}</p>
        </div>
        <div className="mo-nv" ref={nav}>
          {wk < 0 && <button type="button" className="hy" data-wk="0" onClick={va(0, false)}>{DZ.calen}Hoy</button>}
          <button type="button" data-wk={wk - 1} disabled={wk <= min} aria-label="Semana anterior" title="Semana anterior" onClick={va(wk - 1, true)}>{DZ.izq}</button>
          <button type="button" data-wk={wk + 1} disabled={wk >= 0} aria-label="Semana siguiente" title="Semana siguiente" onClick={va(wk + 1, false)}>{DZ.der}</button>
        </div>
      </header>
      <div className="mo-7" role="group" aria-label="Días de la semana, toca uno para ver solo ese">
        {S.map((x) => (
          <button key={x.f} type="button" data-dy={dmy(x.f)} className={x.x === HOY ? "hoy" : ""} aria-pressed={dia === x.f} disabled={!x.t} aria-label={`${x.n} ${x.d}: ${x.e} de entrada, ${x.s} de salida`} onClick={() => elige(x.f)}>
            <span className="dn">{x.n} <b className="num">{x.d}</b></span>
            <span className="cj">{cajas(x.e, "e")}{cajas(x.s, "s")}</span>
            <span className="tx num">{x.t
              ? <>{x.e > 0 && <span><i className="e" />{x.e + (x.e === 1 ? " entró" : " entraron")}</span>}{x.s > 0 && <span><i className="s" />{x.s + (x.s === 1 ? " salió" : " salieron")}</span>}</>
              : x.x > HOY ? "" : "Nada"}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Doc({ e, L, cl }: { e: Evento; L: Set<Fila>; cl: string }) {
  const D = useDatos(), { doc } = useUi(), x = D.revisiones[e.id], P = e.L.filter((r) => L.has(r)), rs = e.L.length - P.length, m = sinCola(e.m), ver = () => doc(e.id);
  return (
    <li className={cl}>
      <time className="num">{e.h}</time><span className="ico">{DZ[tipoDe(e).i]}</span>
      <div className="mo-n"><button type="button" data-ev={e.id} onClick={ver}>{titulo(e)}</button><span>{e.u + (m ? `. ${m}` : "")}</span></div>
      <ul className="mo-p num">
        {P.map((r) => <li key={r.id}><b className={r.q < 0 ? "neg" : "pos"}>{sg(r.q)}</b> <Link href={ficha(r.c)} prefetch={false}>{r.c}</Link><small>{r.t === "DEVOLUCIÓN" ? "En revisión" : `Quedaron ${fm(r.s)} en ${r.b.replace("Bodega ", "")}`}</small></li>)}
        {rs > 0 && <li><small>y {rs} más en el documento</small></li>}
      </ul>
      <div className="mo-d">{docs(e).map((t) => <button key={t} type="button" data-ev={e.id} onClick={ver}>{DZ[iconoDoc(t)]}{t}</button>)}</div>
      <div className="mo-f">
        {noCalza(e) && <span className="no" title="El saldo no calza">{DZ.alerta}<span>No calza</span></span>}
        {x?.m && <span className="ma" title="Marcado para revisar">{DZ.bandera}<span>Revisar</span></span>}
        {!!x?.n.length && <span title="Con notas">{DZ.nota}<span>{x.n.length}</span></span>}
      </div>
    </li>
  );
}

function PorDia({ L, E, pg }: { L: Fila[]; E: Evento[]; pg: Paginador }) {
  const D = useDatos(), set = new Set(L);
  const pos = new Map<Evento, number>(), dias = [...new Set(L.map((r) => r.f))].map((f) => [f, E.filter((e) => e.f === f)] as const);
  for (const [, x] of dias) for (const e of x) pos.set(e, pos.size);
  return dias.map(([f, x]) => (
    <section key={f} className={x.every((e) => pg.oculto(pos.get(e)!)) ? "pgx" : undefined}>
      <h2>{nombreDia(f, D.hoy)}</h2>
      <ul className="mo-l">{x.map((e) => <Doc key={e.id} e={e} L={set} cl={pg.cl(pos.get(e)!, `mo-e ${tipoDe(e).k}`)} />)}</ul>
    </section>
  ));
}

function Tabla({ L, pg }: { L: Fila[]; pg: Paginador }) {
  const { doc } = useUi();
  if (!L.length) return null;
  return (
    <div className="table-wrap mo-t"><table>
      <thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th className="r">Antes</th><th className="r">Movimiento</th><th className="r">Después</th><th>Bodega</th><th>Documento</th><th>Cliente</th><th>Persona</th></tr></thead>
      <tbody>{L.map((r, i) => (
        <tr key={r.id} className={pg.cl(i, r.ok === false ? "nc" : "")}>
          <td className="num">{`${dmy(r.f)} ${r.h}`}</td><td><span className="mo-ty">{DZ[tipoDe(r).i]}{tipoDe(r).n}</span></td><td><Link className="cl" href={ficha(r.c)} prefetch={false}>{r.c}</Link></td>
          <td className="r num">{fm(r.an)}</td><td className={"r num " + (r.q < 0 ? "neg" : "pos")}><b>{sg(r.q)}</b></td><td className="r num"><b>{fm(r.s)}</b></td><td>{r.b.replace("Bodega ", "")}</td>
          <td><button type="button" className="lk" data-ev={r.e.id} onClick={() => doc(r.e.id)}>{r.e.D[0]}</button>{r.k && <>, <Link className="cl" href={`/despachar/${r.k}`} prefetch={false}>{r.k}</Link></>}</td>
          <td>{r.cl || "—"}</td><td>{r.u}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

/** Kardex. Con `codigo` llega filtrado por ese producto (o buscando ese texto). */
export function Movimientos({ codigo }: { codigo?: string }) {
  const D = useDatos(), mem = useMemoria(), caja = useRef<HTMLDivElement>(null), semana = useRef<HTMLDivElement>(null), seg = useRef<HTMLDivElement>(null);
  const semanaDe = (v: FiltroMov) => { const r = D.R.find((x) => pasa(x, v, D, D.revisiones)); return r ? Math.floor((utc(r.f) - utc(lunes(D.hoy))) / SEM) : null; };
  // Al entrar por un producto se filtra; al volver a la lista general se limpia lo que puso el enlace.
  useState(() => {
    const m = mem.current;
    if (codigo !== undefined) { const v: FiltroMov = D.V[codigo] ? { s: "", f: { pr: codigo }, dia: "" } : { s: codigo, f: {}, dia: "" }; m.set("mov", v); m.set("mov.semana", semanaDe(v) ?? 0); m.set("mov.enlace", true); }
    else if (m.get("mov.enlace")) { m.delete("mov"); m.delete("mov.semana"); m.delete("mov.enlace"); }
  });
  const [v, setV] = useRecordado<FiltroMov>("mov", FILTRO_MOV), [wk, setWk] = useRecordado<number>("mov.semana", semanaDe(v) ?? 0), [modo, setModo] = useRecordado<"d" | "t">("mov.modo", "d");
  const cambia = (x: { s: string; f: Record<string, string> }) => { const n: FiltroMov = { ...x, dia: "" }; setV(n); const w = semanaDe(n); if (w !== null) setWk(w); };

  const campos = useMemo((): CampoFiltro[] => [
    { k: "ti", t: "Tipo", o: [["", "Todos"], ...TIPOS] },
    { k: "pr", t: "Producto", o: [["", "Todos"], ...D.KS.map((c) => D.V[c]).sort((a, b) => a.o - b.o).map((p): [string, string] => [p.c, `${p.c}, ${p.d}`])] },
    { k: "us", t: "Persona", o: [["", "Todas"], ...unicos(D.R.map((r) => r.u))] },
    { k: "cl", t: "Cliente", o: [["", "Todos"], ...unicos(D.R.map((r) => r.cl))] },
    { k: "bo", t: "Bodega", o: [["", "Todas"], ...unicos(D.R.map((r) => r.b))] },
    { k: "fe", t: "Fecha", o: [["", "Cualquier fecha"], ["0", "Hoy"], ["7", "Últimos 7 días"], ["30", "Últimos 30 días"]] },
    { k: "re", t: "Revisión", o: [["", "Todos"], ["no", "El saldo no calza"], ["nt", "Con notas"], ["ma", "Marcados para revisar"]] },
  ], [D]);

  const B = D.R.filter((r) => pasa(r, v, D, D.revisiones)), L = v.dia ? B.filter((r) => r.f === v.dia) : B, E = eventos(L);
  const k = clave(v.s), uno = v.f.pr || (k && D.KS.find((c) => clave(c) === k)) || "";
  const pg = usePaginas(modo === "d" ? E.length : L.length, JSON.stringify([v.s, v.f]));
  const entran = L.filter((r) => r.q > 0).length, nc = E.filter(noCalza).length;
  const elige = (f: string) => {
    const quita = !f || v.dia === f;
    setV({ ...v, dia: quita ? "" : f });
    requestAnimationFrame(() => (quita ? seg.current?.querySelector<HTMLElement>("[aria-pressed=true]") : semana.current?.querySelector<HTMLElement>(`[data-dy="${dmy(f)}"]`))?.focus());
  };
  const boton = (m: "d" | "t", t: string) => <button type="button" data-mw={m} aria-pressed={modo === m} onClick={() => setModo(m)}>{t}</button>;
  return (
    <div className="page" data-r="/movimientos"><div className="dp cq iv" id="mo">
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Movimientos</p><h1>Movimientos</h1><p className="sub">Todo lo que entró y salió. Toca un documento para analizarlo.</p></div>
        <div className="actions"><Csv id="movimientos" nombre="movimientos" unidad="movimientos" titulos={TIT} todo={() => D.R.map((r) => filaCsv(r, D))} filtrado={() => L.map((r) => filaCsv(r, D))} /></div>
      </div>
      <Filtros id="mq" ph="Busca por producto, guía, factura, cotización o cliente" campos={campos} valor={v} cambia={cambia} />
      <div id="mop" ref={semana}>{uno && D.V[uno] && <Curva c={uno} />}<Semana B={B} wk={wk} dia={v.dia} irA={(n) => { setWk(n); setV({ ...v, dia: "" }); }} elige={elige} /></div>
      <div className="mo-h">
        <div className="seg" role="group" aria-label="Cómo ver los movimientos" ref={seg}>{boton("d", "Por día")}{boton("t", "Tabla")}</div>
        <p id="mot" role="status">{L.length > 0 && <>
          <b>{E.length}</b>{` ${E.length === 1 ? "documento" : "documentos"}, ${entran} de entrada y ${L.length - entran} de salida`}
          {nc > 0 && <>. <button type="button" data-nc="" onClick={() => cambia({ s: "", f: { re: "no" } })}>{DZ.alerta}{nc === 1 ? "1 no calza" : `${nc} no calzan`}</button></>}
          {v.dia && <> <button type="button" className="qd" data-dy="" onClick={() => elige("")}>{dmy(v.dia)}{DZ.x}</button></>}
        </>}</p>
      </div>
      <div id="mol" ref={caja}>{modo === "d" ? <PorDia L={L} E={E} pg={pg} /> : <Tabla L={L} pg={pg} />}</div>
      <Paginas pg={pg} lista={caja} />
      <p className="d-none" id="mon" role="status" hidden={L.length > 0}>Ningún movimiento calza con lo que buscas.</p>
    </div></div>
  );
}
