"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { asociarCotizacionAction, corregirAction, revisarAction } from "@/actions/bodega";
import { ESTADOS, icoEstado, resultado, resultadoEn, suma, unidades, type Clasif } from "@/lib/bodega/devoluciones";
import { deProductos, iguales } from "@/lib/bodega/opciones";
import type { Devolucion } from "@/lib/bodega/tipos";
import { dias, fm, norm } from "@/lib/bodega/util";
import { useDatos, useMemoria, useRecordado, useUi } from "./contexto";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft } from "./piezas";

type Borrador = { e: Clasif; sp: boolean; bod: string; ob: string; pq: string };
type Otra = { id: string; v: string; go: string; m: string };
const SIN_OTRA: Otra = { id: "", v: "", go: "", m: "" };
const espera = (n: number) => (n === 0 ? "Llegó hoy" : n === 1 ? "Llegó ayer" : `Hace ${n} días`);
/** Cuándo se revisó, para poner primero lo último: "dd/mm/aaaa hh:mm" → "aaaammddhhmm". */
const revisada = (r: Devolucion) => (r.log.find((l) => l.t === "Revisó la devolución")?.w ?? "").replace(/^(\d+)\/(\d+)\/(\d+) (\d+):(\d+)$/, "$3$2$1$4$5");

/** Contenedor del rack: lo que hay y, encima, lo que vuelve. */
function Bin({ di, mi, add }: { di: number; mi: number; add: number }) {
  const k = 0.4 / (mi || di || 1), b = add ? Math.min(40, Math.max(8, add * k * 58)) : 0, a = Math.min(Math.min(1, di * k) * 58, 58 - b), y = 72 - a, z = y - b;
  const capa = (y: number, h: number, cl: string) => <><path className={`${cl} sd`} d={`M83 ${y} 95 ${y - 10}V${y - 10 + h}L83 ${y + h}Z`} /><path className={`${cl} fr`} d={`M0 ${y}H83V${y + h}H0Z`} /></>;
  return (
    <svg className="bin" viewBox="-1 2 98 72" aria-hidden="true">
      <path className="bk" d="M0 14 12 4H95V62L83 72H0Z" />{capa(y, a, "b0")}{b > 0 && capa(z, b, "b1")}
      <path className={`${b ? "b1" : "b0"} tp`} d={`M0 ${z} 12 ${z - 10}H95L83 ${z}Z`} /><path className="ed" d="M0 14 12 4H95V62L83 72H0ZM0 14H83V72M83 14 95 4" /><path className="mn" d="M-1 48.8H83L96 38" />
    </svg>
  );
}

export function Revision() {
  const D = useDatos(), { toast } = useUi(), mem = useMemoria(), [ocupado, empezar] = useTransition(), W = useRef<HTMLDivElement>(null);
  const espera0 = (r: Devolucion) => (r.f ? dias(r.f, D.hoy) : 0);
  const R = [...D.pendientes].sort((a, b) => espera0(b) - espera0(a)), HE = D.devs.filter((r) => r.done).sort((a, b) => (revisada(a) < revisada(b) ? 1 : revisada(a) > revisada(b) ? -1 : a.id < b.id ? 1 : -1));
  const [ir] = useState(() => mem.current.get("revision.ir") as string | undefined), irA = ir ? D.devs.find((r) => r.id === ir) : undefined;
  const [op, setOp] = useState(irA?.id ?? R[0]?.id ?? ""), [ed, setEd] = useState(irA?.done ? irA.id : ""), [ot, setOt] = useState(SIN_OTRA);
  const nuevo = (r: Devolucion): Borrador => ({ e: { ...r.e }, sp: Object.keys(r.e ?? {}).length > 1, bod: r.bod ?? D.enUso[0].n, ob: r.ob ?? "", pq: "" });
  const [B, setB] = useState<Record<string, Borrador>>(() => (irA?.done ? { [irA.id]: nuevo(irA) } : {}));
  const [v, setV] = useRecordado("revision", SIN_FILTRO), s = norm(v.s.trim()), f = v.f;
  const L = R.filter((r) => {
    const n = espera0(r);
    return (!s || norm([r.id, r.c, D.P[r.c].d, r.cl, `guia ${r.g}`, r.cot, r.m].join(" ")).includes(s)) && (!f.cl || r.cl === f.cl) && (!f.pr || r.c === f.pr) &&
      (!f.dd || (f.dd === "a" ? n < 2 : f.dd === "b" ? n > 1 && n < 7 : n >= 7)) && (!f.ct || (f.ct === "si") === !!r.cot);
  });
  const u1 = useRef<HTMLUListElement>(null), u2 = useRef<HTMLUListElement>(null), p1 = usePaginas(L.length, JSON.stringify(v)), p2 = usePaginas(HE.length);
  const q = (x: string) => W.current?.querySelector<HTMLElement>(x), tras = (g: () => void) => requestAnimationFrame(() => requestAnimationFrame(g));
  const foco = (x: string) => enfoca(() => q(x));
  const sube = (id: string) => { const h = q(`[data-id="${id}"]`); if (h) window.scrollBy(0, h.getBoundingClientRect().top - 84); };
  const enEstado = (id: string) => q(`[data-id="${id}"] .rx-e input, [data-id="${id}"] button.rx-e`)?.focus({ preventScroll: true });

  useEffect(() => {
    if (!ir) return;
    mem.current.delete("revision.ir");
    const t = setTimeout(() => {
      const h = W.current?.querySelector<HTMLElement>(`[data-id="${ir}"]`);
      if (!h) return;
      window.scrollBy(0, h.getBoundingClientRect().top - 84);
      h.querySelector<HTMLElement>(".rx-e input, button.rx-e")?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [ir, mem]);

  const bor = (r: Devolucion): Borrador => B[r.id] ?? { ...nuevo(r), sp: false };
  const pon = (r: Devolucion, x: Partial<Borrador>) => setB((A) => ({ ...A, [r.id]: { ...bor(r), ...x } }));
  const edita = (r: Devolucion) => { setB((A) => ({ ...A, [r.id]: nuevo(r) })); setEd(r.id); setOp(r.id); tras(() => { sube(r.id); enEstado(r.id); }); };
  const suelta = (id: string) => { setEd(""); setOp(""); setB(({ [id]: _, ...A }) => A); };

  const asocia = (r: Devolucion, k: string) => empezar(async () => {
    const x = await asociarCotizacionAction({ id: r.id, cot: k });
    if (!x.ok) { toast(x.error); return; }
    setOt(SIN_OTRA);
    if (k) toast(`${r.id} quedó asociada a ${k}`);
    foco(k ? `[data-id="${r.id}"] [data-a=unc]` : `[data-id="${r.id}"] [data-a=cot], [data-id="${r.id}"] [data-a=otra]`);
  });
  const otra = (r: Devolucion) => {
    const n = ot.v.replace(/\D/g, ""), k = `COT${n}`, c = D.C[k];
    if (c && (c.cl === r.cl || ot.go === k)) { asocia(r, k); return; }
    if (!n || !c) { setOt({ ...ot, v: n, go: "", m: !n ? "Escribe el N° de la cotización." : `No existe ${k}. Revisa el número.` }); foco("[data-oi]"); return; }
    setOt({ id: r.id, v: n, go: k, m: `${k} es de ${c.cl}, no de ${r.cl.replace(/\.$/, "")}.` });
    foco("[data-a=oto]");
  };
  const aplica = (r: Devolucion) => {
    const b = bor(r), falta = r.q - suma(b.e), corrige = ed === r.id;
    if (falta) { toast(suma(b.e) ? `Falta clasificar ${unidades(falta)}` : "Elige cómo llegó el producto"); enEstado(r.id); return; }
    if (corrige && resultadoEn(r) === resultadoEn(b)) { toast("Todavía no cambias nada"); return; }
    if (corrige && !b.pq.trim()) { toast("Cuenta qué se corrige"); q(".rx-c.op [data-pq]")?.focus(); return; }
    if (ocupado) return;
    empezar(async () => {
      const x = { id: r.id, e: b.e, bod: b.bod, ob: b.ob.trim() }, z = corrige ? await corregirAction({ ...x, pq: b.pq.trim() }) : await revisarAction(x);
      if (!z.ok) { toast(z.error); return; }
      suelta(r.id);
      if (corrige) { toast(`${r.id} corregida. Quedó en el historial`); foco(`[data-id="${r.id}"] [data-a=ed]`); return; }
      const ok = suma(b.e, true), sig = L.find((k) => k.id !== r.id);
      toast(`${r.id} revisada. ${ok ? `${unidades(ok)} de vuelta en el stock` : "El stock no cambia"}`);
      if (sig) { setOp(sig.id); foco(".rx-c.op .rx-tb"); }
    });
  };

  const cotiz = (r: Devolucion) => {
    if (r.cot) return <><span className="rx-k">{DZ.cot}{D.C[r.cot] ? <Link href={`/despachar/${r.cot}`} prefetch={false} className="num">{r.cot}</Link> : <b className="num">{r.cot}</b>}<button type="button" data-a="unc" aria-label={`Quitar ${r.cot}`} title="Quitar" onClick={() => asocia(r, "")}>{DZ.x}</button></span>{r.x && <span className="rx-k out">No estaba en esa cotización</span>}</>;
    const cancela = () => { setOt(SIN_OTRA); foco(`[data-id="${r.id}"] [data-a=otra]`); };
    if (ot.id === r.id) return (
      <span className="rx-ot">{DZ.cot}
        <input className="input num" data-oi="" inputMode="numeric" value={ot.v} placeholder="N° de cotización" aria-label="N° de cotización" aria-describedby={`oe-${r.id}`} onChange={(e) => setOt({ ...ot, v: e.target.value, go: "", m: "" })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); otra(r); } if (e.key === "Escape") cancela(); }} />
        <button type="button" className="btn pri sm" data-a="oto" onClick={() => otra(r)}>{ot.go ? "Asociar igual" : "Asociar"}</button><button type="button" className="btn sec sm" data-a="otx" onClick={cancela}>Cancelar</button>
        <span className="oe" id={`oe-${r.id}`} role="alert">{ot.m}</span>
      </span>
    );
    const s = Object.values(D.C).find((c) => c.cl === r.cl && c.it.some((i) => i[0] === r.c))?.id;
    return <>
      {s ? <button type="button" className="rx-k as" data-a="cot" onClick={() => asocia(r, s)}>{DZ.cot}<span>¿Es de <b className="num">{s}</b>? Asociar</span></button> : <span className="rx-k">{DZ.cot}Sin cotización</span>}
      <button type="button" className="rx-k ot" data-a="otra" onClick={() => { setOt({ ...SIN_OTRA, id: r.id }); foco("[data-oi]"); }}>{s ? "Es de otra" : "Asociar una"}</button>
    </>;
  };
  const lado = (r: Devolucion, b: Borrador) => {
    const left = r.q - suma(b.e), ok = suma(b.e, true), no = suma(b.e, false), vv = D.V[r.c], di = vv?.di ?? 0, corrige = ed === r.id, dif = ok - suma(r.e, true);
    const caja = <div className="rx-v"><Bin di={di} mi={vv?.mi ?? 0} add={corrige ? 0 : ok} />{no > 0 && <span className="rx-d">{DZ.e_malo}<b className="num">{fm(no)}</b></span>}</div>;
    if (corrige) return <>
      {caja}<h3>{left ? `Faltan ${fm(left)} por clasificar` : "Corregir revisión"}</h3>
      <dl><div><dt>Antes</dt><dd className="ch">{resultadoEn(r)}</dd></div><div><dt>Ahora</dt><dd className="ch">{resultado(b.e) ? resultadoEn(b) : "Elige el estado"}</dd></div><div><dt>Stock de {r.c}</dt><dd className="num">{left ? "—" : dif > 0 ? <b>Sube {fm(dif)}</b> : dif < 0 ? <i className="hot">Baja {fm(-dif)}</i> : "No cambia"}</dd></div></dl>
      <button type="button" className="btn pri" data-a="ok" aria-disabled={!(!left && b.pq.trim() && resultadoEn(r) !== resultadoEn(b))} onClick={() => aplica(r)}>{DZ.ck}Guardar corrección</button>
    </>;
    return <>
      {caja}<h3>{left ? (left === r.q ? "Falta elegir el estado" : `Faltan ${fm(left)} por clasificar`) : ok && no ? "Una parte vuelve al stock" : ok ? "Vuelve al stock" : "No vuelve al stock"}</h3>
      <dl><div><dt>Stock de {r.c}</dt><dd className="num">{fm(di)}{ok > 0 && <> <span>pasa a</span> <b>{fm(di + ok)}</b></>}</dd></div>{no > 0 && <div><dt>Fuera del stock</dt><dd className="num hot">{unidades(no)}</dd></div>}</dl>
      <button type="button" className="btn pri" data-a="ok" aria-disabled={!!left} onClick={() => aplica(r)}>{DZ.ck}Aplicar revisión</button>
    </>;
  };
  const cuerpo = (r: Devolucion) => {
    const b = bor(r), una = r.q === 1, left = r.q - suma(b.e);
    return (
      <div className="rx-b">
        <div className="rx-i">
          {r.m && <div className="rx-q">{DZ.nota}<p><span>Motivo del cliente</span>{r.m}</p></div>}
          <div className="b-h"><h3>{una ? "¿Cómo llegó?" : `¿Cómo llegaron las ${fm(r.q)}?`}</h3>{!una && <button type="button" className="en-ch" data-a="sp" onClick={() => { pon(r, { sp: !b.sp, e: {} }); tras(() => enEstado(r.id)); }}>{DZ.repartir}<b>{b.sp ? "Todas llegaron igual" : "No todas llegaron igual"}</b></button>}</div>
          <div className="rx-es">
            {ESTADOS.map((x) => {
              const n = b.e[x.k] ?? 0, cl = "rx-e" + (n > 0 ? " on" : "") + (x.si ? "" : " no");
              return b.sp ? (
                <div key={x.k} className={cl}>{DZ[icoEstado(x.k)]}<b>{x.n}</b><small>{x.x}</small>
                  <input className="input num" inputMode="numeric" data-e={x.k} value={fm(n)} aria-label={`Cantidad: ${x.n}`} onFocus={(e) => e.target.select()}
                    onChange={(e) => { const mx = r.q - (suma(b.e) - n); let k = +e.target.value.replace(/\D/g, "").slice(0, 8); if (k > mx) { k = mx; toast(`Son ${fm(r.q)} en total`); } pon(r, { e: { ...b.e, [x.k]: k } }); }} />
                </div>
              ) : <button key={x.k} type="button" className={cl} data-a="e" data-e={x.k} aria-pressed={n > 0} onClick={() => pon(r, { e: { [x.k]: r.q } })}>{DZ[icoEstado(x.k)]}<b>{x.n}</b><small>{x.x}</small></button>;
            })}
          </div>
          {b.sp && <p className={"rx-f" + (left ? "" : " y")} data-left="">{left ? (left === 1 ? "Falta 1 por clasificar" : `Faltan ${fm(left)} por clasificar`) : "Todas clasificadas"}</p>}
          <div className="rx-o">
            <label><span className="dc">Bodega donde queda</span><select className="select" data-bod="" value={b.bod} onChange={(e) => pon(r, { bod: e.target.value })}>{D.bodegas.filter((k) => k.a || k.n === b.bod).map((k) => <option key={k.c}>{k.n}</option>)}</select></label>
            <label><span className="dc">Observación <i>opcional</i></span><input className="input" data-ob="" maxLength={300} value={b.ob} placeholder="Ej: caja con un golpe" autoComplete="off" onChange={(e) => pon(r, { ob: e.target.value })} /></label>
          </div>
          {ed === r.id && <label className="rx-p"><span className="dc">¿Qué se corrige?</span><input className="input" data-pq="" maxLength={300} value={b.pq} placeholder="Ej: marqué dañado y estaba bueno" autoComplete="off" onChange={(e) => pon(r, { pq: e.target.value })} /></label>}
        </div>
        <aside className="rx-r" data-side="">{lado(r, b)}</aside>
      </div>
    );
  };

  return (
    <div className="dp cq rx" id="rx" ref={W}>
      <div className="page-head">
        <div><p className="eyebrow">Operación<i>/</i>Revisión de devoluciones</p><h1>Revisión de devoluciones</h1><p className="sub">Mira cómo llegó cada producto y decide si vuelve al stock.</p></div>
        <div className="actions"><Link className="btn sec" href="/devoluciones" prefetch={false}>{DZ.reloj}Ver historial</Link></div>
      </div>
      <Filtros id="rq" ph="Busca por producto, cliente, guía o cotización" valor={v} cambia={setV} campos={[
        { k: "cl", t: "Cliente", o: iguales("Todos", [...Object.values(D.C), ...D.devs].map((c) => c.cl)) },
        { k: "pr", t: "Producto", o: deProductos(D.prods, (p) => !!D.V[p.c]) },
        { k: "dd", t: "Esperando", o: [["", "Cualquier tiempo"], ["a", "Hoy o ayer"], ["b", "2 a 6 días"], ["c", "7 días o más"]] },
        { k: "ct", t: "Cotización", o: [["", "Todas"], ["si", "Con cotización"], ["no", "Sin cotización"]] },
      ]} />
      <ul className="rx-l" id="rxl" ref={u1}>
        {L.map((r, i) => {
          const o = op === r.id, n = espera0(r);
          return (
            <li key={r.id} className={p1.cl(i, "rx-c" + (o ? " op" : ""))} data-id={r.id}>
              <div className="rx-t">
                <button type="button" className="rx-tb" data-a="op" aria-expanded={o} onClick={(e) => { const h = e.currentTarget.closest("li")!; setEd(""); setOp(o ? "" : r.id); if (!o) tras(() => { if (h.getBoundingClientRect().top < 76) sube(r.id); }); }}>
                  <Ft c={r.c} /><span className="nm"><b>{r.c}</b><span>{D.P[r.c].d}</span></span><span className="nm"><b className="w5">{r.cl}</b><span className="num">{unidades(r.q)}</span></span><span className={"rx-n" + (n >= 7 ? " hot" : "")}>{espera(n)}</span><span className="rx-ab">{o ? "Cerrar" : "Revisar"}{DZ.abajo}</span>
                </button>
              </div>
              <div className="rx-ks"><span className="rx-k">{DZ.guia}<span className="num">{r.g ? `Guía ${r.g}` : "Sin guía registrada"}</span></span>{cotiz(r)}</div>
              {o && cuerpo(r)}
            </li>
          );
        })}
      </ul>
      <Paginas pg={p1} lista={u1} />
      <p className="d-none" id="rxn" role="status" hidden={L.length > 0}>{R.length ? "Ninguna devolución calza con lo que buscas." : "No queda nada por revisar."}</p>
      <section id="rxh" hidden={!HE.length}>
        <div className="b-h"><h2>Revisadas hace poco</h2><span className="muted">Si hubo un error, corrígelo aquí</span></div>
        <ul className="rx-l" ref={u2}>
          {HE.map((r, i) => {
            const o = op === r.id && ed === r.id;
            return (
              <li key={r.id} className={p2.cl(i, "rx-c hc" + (o ? " op" : ""))} data-id={r.id}>
                <div className="hr"><Ft c={r.c} /><span className="nm"><b>{r.c}</b><span>{r.cl + (r.g ? `, guía ${r.g}` : "") + (r.cot ? `, ${r.cot}` : "")}</span></span><span className="nm"><b className="w5">{resultado(r.e)}</b><span>{r.bod}</span></span>
                  {o ? <button type="button" className="pa-c" data-a="ex" onClick={() => { suelta(r.id); foco(`[data-id="${r.id}"] [data-a=ed]`); }}>{DZ.x}Cancelar</button> : <button type="button" className="pa-c" data-a="ed" onClick={() => edita(r)}>{DZ.corregir}Corregir</button>}
                </div>
                {o && cuerpo(r)}
              </li>
            );
          })}
        </ul>
        <Paginas pg={p2} lista={u2} />
      </section>
    </div>
  );
}
