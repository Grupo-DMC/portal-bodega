"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { descartarReservaAction, volverAReservarAction } from "@/actions/bodega";
import { deFamilias, iguales } from "@/lib/bodega/opciones";
import type { Cot } from "@/lib/bodega/stock";
import { clave, dmy, fm, norm, vence } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Dialogo } from "./Dialogo";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Camion, Ft, Uso } from "./piezas";

/** Reserva: cotización, producto, apartado `q` de `n` (ya salieron `d`), días y para cuánto alcanza `a`. */
type R = { k: string; c: string; q: number; n: number; d: number; di: number; a: number };
const alcanza = (r: R) => r.a >= r.q;
const Vence = ({ d }: { d: number }) => <span className={d <= 8 ? "hot" : ""}>{vence(d)}</span>;
const unos = <T,>(L: T[]) => [...new Set(L)];

export function Reservas() {
  const D = useDatos(), { toast } = useUi(), [v, set] = useRecordado("reservas", SIN_FILTRO), [w, setW] = useRecordado<"p" | "c">("reservas.vista", "p"), s = norm(v.s.trim()), f = v.f, V = D.V;
  const caja = useRef<HTMLDivElement>(null), lista = useRef<HTMLDivElement>(null), desc = useRef<HTMLUListElement>(null), [ocupado, empezar] = useTransition();
  const [est, setEst] = useState({ k: "", on: false }), [no, setNo] = useState({ k: "", on: false, n: 0 }), [cs, setCs] = useState<string[]>([]), [b, setB] = useState(""), [mo, setMo] = useState(""), [err, setErr] = useState("");

  // El stock se reparte primero a la que vence antes.
  const queda: Record<string, number> = {};
  const L = D.KS.flatMap((c) => V[c].rc.map(([k, , q, di]): R => { const i = D.C[k].it.find((x) => x[0] === c)!; return { k, c, q, n: i[1], d: i[2], di, a: 0 }; }))
    .sort((a, b) => a.di - b.di || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
    .map((r) => { const h = queda[r.c] ?? V[r.c].di, a = Math.max(0, Math.min(r.q, h)); queda[r.c] = h - a; return { ...r, a }; });
  const F = L.filter((r) => {
    const c = D.C[r.k], x = V[r.c];
    return (!s || norm([r.c, x.d, r.k, c.cl, c.ej, c.ob].join(" ")).includes(s)) && (!f.cl || c.cl === f.cl) && (!f.ej || c.ej === f.ej) && (!f.fa || x.f === f.fa) &&
      (!f.es || (f.es === "pa" ? r.d > 0 : alcanza(r) === (f.es === "ok"))) && (!f.ve || r.di <= +f.ve);
  });
  const cs0 = unos(F.map((r) => r.c)), grupos: [string, string[]][] = [["No alcanza el stock", cs0.filter((c) => V[c].re > V[c].di)], ["Alcanza el stock", cs0.filter((c) => V[c].re <= V[c].di)]];
  const orden = w === "p" ? grupos.flatMap((g) => g[1]) : unos(F.map((r) => r.k)), pg = usePaginas(orden.length, w + JSON.stringify(v));
  const X = D.descartes.filter((x) => D.C[x.k]?.di != null), px = usePaginas(X.length);
  const mias = (k: string) => L.filter((r) => r.k === k), cols = (c: Cot) => D.itemsStock(c).map((i) => ({ c: i[0], a: i[2] / i[1], b: 0 }));
  const sinReserva = (c: Cot) => D.itemsStock(c).some((i) => i[1] > i[2] && !L.some((r) => r.k === c.id && r.c === i[0]));
  const csv = (Y: R[]) => Y.map((r) => { const c = D.C[r.k], x = V[r.c]; return [r.c, x.d, r.k, c.cl, c.ej, r.q, r.d, r.n, r.a, x.di, x.tr, dmy(c.ve)]; });

  const estado = (r: R) => {
    const t = V[r.c].tr, falta = r.q - r.a;
    return alcanza(r) ? <span className="rs ok">{DZ.ck}<span>Alcanza</span></span>
      : <span className={`rs ${r.a ? "me" : "no"}`}>{DZ.duda}<span>{r.a ? `Alcanza para ${fm(r.a)} de ${fm(r.q)}` : "Sin stock para esta"}<small>{t ? `Vienen ${fm(t)}${t >= falta ? ", con eso alcanza" : ""}` : "No viene reposición"}</small></span></span>;
  };
  const cierraEst = () => setEst((x) => ({ ...x, on: false })), cierraNo = () => setNo((x) => ({ ...x, on: false }));
  const descarta = (k: string, c?: string) => {
    const m = mias(k);
    cierraEst(); setCs(m.length === 1 || !c ? m.map((r) => r.c) : [c]); setB(""); setMo(""); setErr(""); setNo((x) => ({ k, on: true, n: x.n + 1 }));
  };
  const botones = (k: string, c?: string) => (
    <div className="rv-b">
      <button type="button" className="rv-i" data-st={k} onClick={() => setEst({ k, on: true })}>{DZ.ojo}Estado</button>
      <button type="button" className="rv-i" data-no={k} data-c={c} onClick={() => descarta(k, c)}>{DZ.cerrar}Descartar</button>
      <Link className="cq-b" href={`/despachar/${k}`} prefetch={false} aria-label={`Despachar ${k}`}>{DZ.camion}Despachar</Link>
    </div>
  );
  const producto = (c: string): ReactNode => {
    const x = V[c], o = x.re - x.di, T = x.rc.length, i = o === 1 ? "Falta 1" : `Faltan ${fm(o)}`;
    return (
      <li key={c} className={pg.cl(orden.indexOf(c), `rv-p ${o > 0 ? "lo" : "ok"}`)}>
        <div className="iv-r">
          <div className={`iv-b ${x.e}`}><Ft c={c} /></div>
          <div className="iv-n"><Link href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><b>{c}</b><span>{x.d}</span></Link></div>
          <div className="iv-q"><b className="num">{fm(x.re)}</b><span className="es">{x.re === 1 ? "reservado" : "reservados"} de {fm(x.di)} que hay</span></div>
          <Uso c={c} />
          <p className="rv-t">{o > 0 ? (x.tr >= o ? <>{DZ.camion}<span>{i}. Vienen {fm(x.tr)} y con eso alcanza</span></> : <>{DZ.duda}<span>{i}</span></>) : <>{DZ.ck}<span>Alcanza para {T === 1 ? "la que lo reservó" : `las ${T}`}</span></>}</p>
        </div>
        <ul>{F.filter((r) => r.c === c).map((r) => (
          <li key={r.k} className="rv-l">
            <div className="nm"><b className="num">{r.k}</b><span>{D.C[r.k].cl}</span></div>
            <div className="rv-n num"><b>{fm(r.q)}</b><small>{r.d ? `Ya salieron ${fm(r.d)} de ${fm(r.n)}` : "Sin despachar"}</small></div>
            {estado(r)}<div className="rv-v"><Vence d={r.di} /></div>{botones(r.k, c)}
          </li>
        ))}</ul>
      </li>
    );
  };
  const cotizacion = (k: string): ReactNode => {
    const c = D.C[k], m = mias(k), n = m.filter((r) => !alcanza(r)).length, sr = sinReserva(c);
    return (
      <li key={k} className={pg.cl(orden.indexOf(k), "pa-r")} data-k={k}>
        <div className="road"><Camion cols={cols(c)} hot={c.di! <= 8} /></div>
        <div className="pa-h">
          <div><h2>{c.cl}</h2><p><b className="num">{k}</b><span>{c.ej}</span></p></div>
          <p className={`rv-t ${n || sr ? "lo" : "ok"}`}>{sr ? <>{DZ.duda}<span>Tiene productos sin reserva</span></> : n ? <>{DZ.duda}<span>{n === 1 ? "1 producto no alcanza" : `${n} productos no alcanzan`}</span></> : <>{DZ.ck}<span>Se puede despachar completa</span></>}</p>
        </div>
        <ul className="rv-f">{m.map((r) => <li key={r.c}><Ft c={r.c} /><div><b>{r.c}</b> <span className="num">{fm(r.q)}</span>{estado(r)}</div></li>)}</ul>
        <div className="pa-b"><p>{DZ.cal}<Vence d={c.di!} /></p><p className="num">{c.pc}% despachado</p>{botones(k)}</div>
      </li>
    );
  };

  const c = D.C[est.k];
  const panel = () => {
    const m = mias(est.k), n = m.filter((r) => !alcanza(r)).length, sr = sinReserva(c), H = D.EV.filter((e) => e.t === "DESPACHO COT" && e.k === est.k).reverse();
    return <>
      <div className="nd-head"><div className="gr"><h2 id="rvt" tabIndex={-1}>{est.k}</h2><div className="nd-sub">{c.cl}</div></div><button type="button" className="nd-ib" data-x="" aria-label="Cerrar" title="Cerrar" onClick={cierraEst}>{DZ.x}</button></div>
      <div className="nd-scroll dp">
        <div className="road"><Camion lab cols={cols(c)} hot={(c.di ?? 0) <= 8} /></div>
        <div className="rv-e"><h3 className={n || sr ? "me" : "ok"}>{!m.length ? "Sin stock reservado" : sr ? "Tiene productos sin reserva" : n ? "Falta stock para despachar todo" : "Lista para despachar"}</h3><p>{`${c.pc}% despachado. ${vence(c.di ?? 0)}, el ${dmy(c.ve)}.`}</p></div>
        <div className="rv-e"><h3>Productos</h3><ul className="rv-f">{D.itemsStock(c).map((i) => {
          const r = m.find((x) => x.c === i[0]);
          return <li key={i[0]}><Ft c={i[0]} /><div><b>{i[0]}</b> <span className="num">{i[2] ? `Salieron ${fm(i[2])} de ${fm(i[1])}` : `${fm(i[1])} por despachar`}</span>{r ? estado(r) : i[1] > i[2] ? <span className="rs no">{DZ.cerrar}<span>Reserva descartada</span></span> : <span className="rs ok">{DZ.ck}<span>Completo</span></span>}</div></li>;
        })}</ul></div>
        <div className="rv-e"><h3>Qué ha pasado</h3><ol className="ra-h">
          <li><b>{c.ej}</b> aprobó la cotización<time className="num">{dmy(c.ap)}</time><p>El stock quedó reservado hasta el {dmy(c.ve)}</p></li>
          {H.map((h) => <li key={h.id}><b>{h.u}</b> despachó una parte<time className="num">{dmy(h.f)} {h.h}</time><p>{`${h.L.map((l) => `${fm(-l.q)} de ${l.c}`).join(", ")}. ${h.doc}`}</p></li>)}
          {X.filter((x) => x.k === est.k).map((x) => <li key={`x${x.id}`}><b>{x.a}</b> descartó la reserva<time className="num">{x.w} {x.h}</time><p>{`${x.r.map((r) => `${fm(r.q)} de ${r.c}`).join(", ")}. ${x.m}`}</p></li>)}
        </ol></div>
      </div>
      <div className="nd-foot">{m.length > 0 && <button type="button" className="btn sec" data-no={est.k} onClick={() => descarta(est.k)}>{DZ.cerrar}Descartar</button>}<Link className="btn pri" href={`/despachar/${est.k}`} prefetch={false}>{DZ.camion}Despachar</Link></div>
    </>;
  };

  const m = mias(no.k), n = m.length, cn = D.C[no.k], q = norm(b.trim()), kq = clave(b), ve = m.filter((r) => !q || norm(`${V[r.c].d} ${V[r.c].f}`).includes(q) || (!!kq && clave(r.c).includes(kq))), sel = cs.filter((x) => m.some((r) => r.c === x));
  const marca = (x: string[]) => { setCs(x); setErr(""); };
  const alterna = (x: string) => marca(sel.includes(x) ? sel.filter((k) => k !== x) : [...sel, x]);
  const envia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sel.length) { setErr("Elige al menos un producto."); return; }
    if (!mo.trim()) { setErr("Escribe el motivo para poder descartarla."); document.getElementById("rvm")?.focus(); return; }
    if (ocupado) return;
    empezar(async () => {
      const r = await descartarReservaAction({ k: no.k, cs: m.map((x) => x.c).filter((x) => sel.includes(x)), m: mo.trim() });
      if (r.ok) { cierraNo(); toast("Reserva descartada. Quedó abajo, en Descartadas"); } else setErr(r.error);
    });
  };
  const vuelve = (id: number, k: string) => empezar(async () => {
    const r = await volverAReservarAction({ id });
    toast(r.ok ? `${k} volvió a quedar reservada` : r.error);
    if (r.ok) enfoca(() => caja.current?.querySelector<HTMLElement>("#vq input"), { preventScroll: true });
  });
  return (
    <div className="dp cq iv rv" id="rv" ref={caja}>
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Reservas</p><h1>Reservas</h1><p className="sub">Stock apartado para cotizaciones. Se cuenta primero para la que vence antes.</p></div>
        <div className="actions"><Csv id="reservas" nombre="reservas" unidad="reservas" titulos={["Producto", "Descripción", "Cotización", "Cliente", "Ejecutivo", "Reservado", "Ya despachado", "Cotizado", "Alcanza el stock para", "Disponible total", "En tránsito", "Vence reserva"]} todo={() => csv(L)} filtrado={() => csv(F)} /></div>
      </div>
      <Filtros id="vq" ph="Busca por producto, cotización o cliente" valor={v} cambia={set} campos={[
        { k: "cl", t: "Cliente", o: iguales("Todos", L.map((r) => D.C[r.k].cl)) },
        { k: "ej", t: "Ejecutivo", o: iguales("Todos", L.map((r) => D.C[r.k].ej)) },
        { k: "fa", t: "Familia", o: deFamilias(D) },
        { k: "es", t: "Estado", o: [["", "Todos"], ["ok", "Alcanza el stock"], ["no", "No alcanza el stock"], ["pa", "Ya salió una parte"]] },
        { k: "ve", t: "Vence", o: [["", "Todas"], ["8", "En 8 días o menos"], ["15", "En 15 días o menos"]] },
      ]} />
      <div className="seg rv-s" role="group" aria-label="Cómo ver las reservas">
        <button type="button" data-w="p" aria-pressed={w === "p"} onClick={() => setW("p")}>Por producto</button><button type="button" data-w="c" aria-pressed={w === "c"} onClick={() => setW("c")}>Por cotización</button>
      </div>
      <div id="rvl" ref={lista}>
        {w === "p" ? grupos.map(([t, G]) => G.length > 0 && <section key={t} className={G.every((x) => pg.oculto(orden.indexOf(x))) ? "pgx" : undefined}><h2>{t} <span className="num">{G.length}</span></h2><ul className="rv-g">{G.map(producto)}</ul></section>) : <ul className="pa-l">{orden.map(cotizacion)}</ul>}
      </div>
      <Paginas pg={pg} lista={lista} />
      <p className="d-none" id="rvn" role="status" hidden={F.length > 0}>{L.length ? "Ninguna reserva calza con lo que buscas." : "No hay stock reservado."}</p>
      <section id="rvd" hidden={!X.length}>
        <div className="b-h"><h2>Descartadas</h2><span className="muted">Si fue un error, vuelve a reservar</span></div>
        <ul className="rv-x" ref={desc}>{X.map((x, i) => (
          <li key={x.id} className={px.cl(i) || undefined}>
            {x.r.length === 1 ? <Ft c={x.r[0].c} /> : <span className="ico">{DZ.cerrar}</span>}
            <div className="nm"><b className="num">{x.k}</b><span>{D.C[x.k].cl}</span></div>
            <p>{x.r.map((r) => `${fm(r.q)} de ${r.c}`).join(", ")}<small>{`${x.m}. ${x.a}, ${x.w === dmy(D.hoy) ? "hoy" : x.w} ${x.h}`}</small></p>
            <button type="button" className="rv-i" data-re={i} onClick={() => vuelve(x.id, x.k)}>{DZ.volver}Volver a reservar</button>
          </li>
        ))}</ul>
        <Paginas pg={px} lista={desc} />
      </section>
      <Dialogo fuera className="nd mvd" id="rvp" aria-labelledby="rvt" abierto={est.on && !!c} cerrar={cierraEst} foco="#rvt">{c && panel()}</Dialogo>
      <Dialogo fuera className="pa-d" id="rvq" aria-labelledby="rvqt" abierto={no.on && n > 0} cerrar={cierraNo} foco={n > 1 ? "#rds" : "#rvm"}>
        {cn && <form key={no.n} method="dialog" noValidate onSubmit={envia}>
          <h2 id="rvqt">Descartar reserva</h2><p>{`${no.k} de ${cn.cl.replace(/\.$/, "")}. Lo que elijas queda libre para otras. La cotización sigue abierta.`}</p>
          {n > 1 && <>
            <div className="search d-q rd-q">{DZ.lupa}<input className="input" id="rds" type="search" placeholder="Busca un producto" aria-label="Busca un producto reservado" autoComplete="off" value={b} onChange={(e) => setB(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (ve.length === 1) alterna(ve[0].c); } }} /></div>
            <label className="rd-t"><input type="checkbox" id="rda" checked={sel.length === n} ref={(x) => { if (x) x.indeterminate = sel.length > 0 && sel.length < n; }} onChange={(e) => marca(e.target.checked ? m.map((r) => r.c) : [])} /><span>Todo lo reservado, {n} productos</span></label>
          </>}
          <ul className="rd-l">
            {m.map((r) => <li key={r.c} hidden={!ve.includes(r)}><label><input type="checkbox" data-rd={r.c} checked={sel.includes(r.c)} onChange={() => alterna(r.c)} /><Ft c={r.c} /><span><b>{r.c}</b><small>{V[r.c].d}</small></span><span className="num">{fm(r.q)}</span></label></li>)}
            <li className="rd-z" hidden={ve.length > 0}>Ningún producto reservado calza.</li>
          </ul>
          <label className="field"><span>Motivo</span><input className="input" id="rvm" maxLength={200} placeholder="Ej: el cliente postergó la compra" autoComplete="off" aria-describedby="rve" value={mo} onChange={(e) => setMo(e.target.value)} /></label>
          <p className="pa-e" id="rve" role="alert">{err}</p>
          <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierraNo}>Volver</button><button type="submit" className="btn pri">{DZ.cerrar}<span>{!sel.length ? "Descartar" : sel.length === n && n > 1 ? "Descartar todo" : sel.length === 1 ? "Descartar 1 producto" : `Descartar ${sel.length} productos`}</span></button></div>
        </form>}
      </Dialogo>
    </div>
  );
}
