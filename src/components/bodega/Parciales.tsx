"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { cerrarConSaldoAction } from "@/actions/bodega";
import { deProductos, iguales } from "@/lib/bodega/opciones";
import type { ItemCot, Movimiento } from "@/lib/bodega/tipos";
import { dias, dmy, fm, norm, vence } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Dialogo } from "./Dialogo";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Camion, Ft } from "./piezas";

const Falta = ({ i: [c, q, d] }: { i: ItemCot }) => <li><Ft c={c} /><span><b>{c}</b><span className="num">{`${q - d === 1 ? "Falta" : "Faltan"} ${fm(q - d)}`}</span></span></li>;
const ultimo = (M: Movimiento[], id: string) => M.filter((k) => k.k === id && k.t === "DESPACHO COT").reduce<Movimiento | null>((a, b) => (!a || b.f + b.h > a.f + a.h ? b : a), null);

export function Parciales() {
  const D = useDatos(), { toast } = useUi(), [v, set] = useRecordado("parciales", SIN_FILTRO), s = norm(v.s.trim()), f = v.f;
  const [sel, setSel] = useState({ id: "", on: false }), [mo, setMo] = useState(""), [err, setErr] = useState(""), campo = useRef<HTMLInputElement>(null), [ocupado, empezar] = useTransition();
  const A = D.abiertas.filter((c) => c.es === "Parcial").map((c) => {
    const m = ultimo(D.movs, c.id), I = D.itemsStock(c);
    return { c, I, fal: I.filter((i) => i[1] > i[2]), f: m?.f ?? c.ap, g: m?.doc.split(" · ")[0] ?? "", n: dias(m?.f ?? c.ap, D.hoy) };
  });
  const L = A.filter(({ c, fal, g, n }) => {
    const m = fal.map((i) => i[0]);
    return (!s || norm([c.id, c.cl, c.ej, c.ob, g, ...m, ...m.map((k) => D.P[k].d)].join(" ")).includes(s)) && (!f.cl || c.cl === f.cl) && (!f.ej || c.ej === f.ej) &&
      (!f.pr || m.includes(f.pr)) && (!f.mv || (f.mv === "4" ? n >= 4 : n <= +f.mv)) && (!f.ve || c.di <= +f.ve);
  });
  const pg = usePaginas(L.length, JSON.stringify(v)), lista = useRef<HTMLUListElement>(null);
  const csv = (X: typeof A) => X.flatMap(({ c, fal, f: d, g }) => fal.map((i) => [c.id, c.cl, c.ej, dmy(c.ve), c.pc, i[0], i[1] - i[2], dmy(d), g]));
  const x = A.find((k) => k.c.id === sel.id), cierra = () => setSel((k) => ({ ...k, on: false }));
  const envia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mo.trim()) { setErr("Escribe el motivo para poder cerrarla."); campo.current?.focus(); return; }
    if (ocupado) return;
    empezar(async () => {
      const r = await cerrarConSaldoAction({ id: sel.id, motivo: mo.trim() });
      if (r.ok) { cierra(); toast(`${sel.id} quedó cerrada con saldo`); } else setErr(r.error);
    });
  };
  return (
    <div className="dp cq">
      <div className="page-head">
        <div><p className="eyebrow">Operación<i>/</i>Despachos parciales</p><h1>Despachos parciales</h1><p className="sub">Ya salió una parte. Aquí ves lo que falta de cada una.</p></div>
        <div className="actions"><Csv id="parciales" nombre="despachos-parciales" unidad="cotizaciones" titulos={["N° COT", "Cliente", "Ejecutivo", "Vence reserva", "% despachado", "Producto que falta", "Cantidad que falta", "Último despacho", "Guía"]} todo={() => csv(A)} filtrado={() => csv(L)} cuenta={(r) => new Set(r.map((k) => k[0])).size} /></div>
      </div>
      <Filtros id="pq" ph="Busca por N°, cliente, producto o guía" valor={v} cambia={set} campos={[
        { k: "cl", t: "Cliente", o: iguales("Todos", A.map((k) => k.c.cl)) },
        { k: "ej", t: "Ejecutivo", o: iguales("Todos", A.map((k) => k.c.ej)) },
        { k: "pr", t: "Producto que falta", o: deProductos(D.prods, (p) => A.some((k) => k.fal.some((i) => i[0] === p.c))) },
        { k: "mv", t: "Último despacho", o: [["", "Cualquier fecha"], ["0", "Hoy"], ["3", "Hace 3 días o menos"], ["4", "Hace 4 días o más"]] },
        { k: "ve", t: "Reserva", o: [["", "Todas"], ["7", "Vence en 7 días o menos"], ["15", "Vence en 15 días o menos"]] },
      ]} />
      <ul className="pa-l" id="pal" ref={lista}>
        {L.map(({ c, I, fal, g, n }, k) => (
          <li key={c.id} className={pg.cl(k, "pa-r")} data-id={c.id}>
            <div className="road"><Camion hot={c.di <= 8} cols={I.map((i) => ({ c: i[0], a: i[2] / i[1], b: 0 }))} /></div>
            <div className="pa-h"><div><h2>{c.cl}</h2><p><b className="num">{c.id}</b><span>{c.ej}</span></p></div><p className="pa-p num"><b>{c.pc}%</b> despachado</p></div>
            <ul className="pa-f" aria-label="Lo que falta">{fal.map((i) => <Falta key={i[0]} i={i} />)}</ul>
            <div className="pa-b">
              <p>{DZ.cal}<span className={c.di <= 8 ? "hot" : ""}>{vence(c.di)}</span></p>
              <p>{DZ.camino}<span className={n >= 4 ? "pa-w" : undefined}>{n === 0 ? "Último despacho hoy" : n === 1 ? "Último despacho ayer" : `Sin movimiento hace ${n} días`}</span><span className="muted num">{g}</span></p>
              <div className="pa-a">
                <button type="button" className="pa-c" data-close={c.id} onClick={() => { setMo(""); setErr(""); setSel({ id: c.id, on: true }); }}>{DZ.cerrar}Cerrar con saldo</button>
                <Link className="cq-b" href={`/despachar/${c.id}`} prefetch={false} aria-label={`Continuar despacho de ${c.id}`}>{DZ.camion}Continuar</Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Paginas pg={pg} lista={lista} />
      <p className="d-none" id="pan" role="status" hidden={L.length > 0}>Ningún despacho parcial calza con lo que buscas.</p>
      <Dialogo className="pa-d" id="pad" aria-labelledby="padt" abierto={sel.on && !!x} cerrar={cierra} foco="#padm">
        {x && <form method="dialog" noValidate onSubmit={envia}>
          <h2 id="padt">Cerrar {x.c.id} con saldo</h2><p>Lo que falta ya no se podrá despachar y su reserva queda libre:</p>
          <ul className="pa-f">{x.fal.map((i) => <Falta key={i[0]} i={i} />)}</ul>
          <label className="field"><span>Motivo del cierre</span><input className="input" id="padm" ref={campo} maxLength={200} placeholder="Ej: el cliente redujo el pedido" autoComplete="off" aria-describedby="pade" value={mo} onChange={(e) => setMo(e.target.value)} /></label>
          <p className="pa-e" id="pade" role="alert">{err}</p>
          <div className="pa-a"><button type="button" className="btn sec" data-no="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{DZ.cerrar}Cerrar con saldo</button></div>
        </form>}
      </Dialogo>
    </div>
  );
}
