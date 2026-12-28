"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { registrarDevolucionAction } from "@/actions/bodega";
import { despachado } from "@/lib/bodega/devoluciones";
import type { Cot } from "@/lib/bodega/stock";
import { fm } from "@/lib/bodega/util";
import { useLlave } from "./llave";
import { useDatos, useUi } from "./contexto";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Camion, Ft } from "./piezas";

const MOTIVOS = ["Falla técnica", "Golpeado en traslado", "Error de pedido", "Producto sin uso", "Otro"];
/** `n` despachado, `mx` lo que todavía puede volver, `x` no estaba en la cotización. */
type Linea = { i: number; c: string; n: number; mx: number; g: string; q: number; x: boolean };
const TOPE = 9999999;

/** Devolución de un cliente a partir de la cotización con que se despachó. */
export function DevolucionCliente() {
  const D = useDatos(), [cot, setCot] = useState(""), [v, setV] = useState(""), [err, setErr] = useState(""), caja = useRef<HTMLDivElement>(null);
  const foco = () => enfoca(() => caja.current?.querySelector<HTMLElement>("#dvq"));
  const lineas = (c: Cot) => despachado(c, D.movs, D.devs, D.P), ultima = (id: string) => D.movs.filter((m) => m.k === id && m.t === "DESPACHO COT").reduce((a, m) => (m.f + m.h > a ? m.f + m.h : a), "");
  const inicio = (m = "", n = "") => { setCot(""); setErr(m); setV(n); };
  const ir = (e: React.FormEvent) => {
    e.preventDefault();
    const n = v.replace(/\D/g, ""), k = `COT${n}`, c = D.C[k];
    if (c && lineas(c).length) { setCot(k); return; }
    inicio(!n ? "Escribe el N° de la cotización." : !c ? `No existe la cotización ${k}. Revisa el número.` : c.pc ? `${k} no tiene guías de despacho registradas.` : `${k} todavía no tiene despachos, así que no hay nada que devolver.`, n);
    foco();
  };
  if (cot) return <div id="edv" ref={caja}><Vuelve key={cot} c0={D.C[cot]} cambiar={() => { inicio(); foco(); }} otra={() => inicio()} /></div>;
  const recientes = Object.values(D.C).filter((c) => lineas(c).length).sort((a, b) => (ultima(a.id) < ultima(b.id) ? 1 : -1)).slice(0, 4);
  return (
    <div id="edv" ref={caja}>
      <div className="dv-s">
        <h2>¿De qué cotización vuelve?</h2>
        <form onSubmit={ir}><div className="search d-q">{DZ.lupa}<input className="input" id="dvq" inputMode="numeric" placeholder="N° de cotización" aria-label="N° de cotización" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} /></div><button className="btn pri" type="submit">{DZ.vuelve}Ver productos</button></form>
        <p className="en-er" role="alert">{err}</p><p className="muted">O elige una despachada hace poco</p>
        <div className="dv-c">{recientes.map((c) => <button key={c.id} type="button" data-dv={c.id} onClick={() => setCot(c.id)}><Camion cols={lineas(c).map((l) => ({ c: l.c, a: 1, b: 0 }))} /><span><b className="num">{c.id}</b><small>{c.cl}</small></span></button>)}</div>
      </div>
    </div>
  );
}

function Vuelve({ c0, cambiar, otra }: { c0: Cot; cambiar: () => void; otra: () => void }) {
  const llave = useLlave();
  const D = useDatos(), { toast } = useUi(), caja = useRef<HTMLDivElement>(null), [ocupado, empezar] = useTransition();
  const [R, setR] = useState<Linea[]>(() => despachado(c0, D.movs, D.devs, D.P).map((l, i) => ({ ...l, i, q: 0, x: false })));
  const [mo, setMo] = useState(""), [det, setDet] = useState(""), [listo, setListo] = useState(false);
  const foco = (s: string) => enfoca(() => caja.current?.querySelector<HTMLElement>(s));
  const B = R.filter((l) => !l.x), X = R.filter((l) => l.x), go = R.filter((l) => l.q && l.c), falta = X.filter((l) => !l.c || !l.q).length, bien = !!mo && (mo !== "Otro" || !!det.trim());
  const todo = B.every((l) => l.q === l.mx), txt = go.map((l) => `${fm(l.q)} de ${l.c}`).join(", ");
  const pon = (l: Linea, q: number) => setR((A) => A.map((k) => (k.i === l.i ? { ...k, q: Math.max(0, Math.min(k.mx, q || 0)) } : k)));
  const registra = () => {
    if (!go.length || !bien || falta) {
      if (falta) { toast("Elige el producto agregado y su cantidad"); foco("#dvx select"); }
      else if (!go.length) { toast("Indica cuánto vuelve de al menos un producto"); foco(".dvl input"); }
      else if (!mo) { toast("Elige el motivo"); foco("[name=dvm]"); }
      else { toast("Cuéntanos el detalle"); foco("#dvd"); }
      return;
    }
    if (ocupado) return;
    empezar(async () => {
      const x = { cot: c0.id, motivo: mo, det: det.trim(), L: go.map((l) => ({ c: l.c, q: l.q, x: l.x })) }, r = await registrarDevolucionAction({ ...x, llave: llave.de(x) });
      if (r.ok) { llave.lista(); setListo(true); foco("#dvu .btn"); } else toast(r.error);
    });
  };
  const fila = (l: Linea) => {
    const n = l.c || "producto agregado", s = !l.x && l.n >= 1000 ? 1000 : 1;
    return (
      <li key={l.i} className={"ln dvl" + (l.x ? " ex" : "") + (l.q > 0 ? " on" : "")} data-i={l.i}>
        {l.c ? <Ft c={l.c} /> : <span className="ico">{DZ.duda}</span>}
        {l.x ? (
          <label className="ex-s"><span>No está en la cotización</span>
            <select className="select" data-xs="" value={l.c} onChange={(e) => {
              const c = e.target.value;
              if (c && R.some((k) => k !== l && k.c === c)) { toast(`${c} ya está en la lista`); return; }
              setR((A) => A.map((k) => (k.i === l.i ? { ...k, c } : k))); foco(`[data-i="${l.i}"] input`);
            }}>
              <option value="">Elige el producto</option>
              {D.familias.map((f) => { const P = D.activos.filter((k) => D.V[k].f === f); return P.length > 0 && <optgroup key={f} label={f}>{P.map((k) => <option key={k} value={k}>{`${k}, ${D.V[k].d}`}</option>)}</optgroup>; })}
            </select>
          </label>
        ) : <><div className="nm"><b>{l.c}</b><span>{D.P[l.c].d}</span></div><div className="pe"><b className="num">Se despacharon {fm(l.n)}</b><span className="num">{l.g ? `Guía ${l.g}` : c0.id}{l.mx < l.n ? `, ya volvieron ${fm(l.n - l.mx)}` : ""}</span></div></>}
        <div className="st">
          <button type="button" data-s={-1} aria-label={`Quitar ${n}`} disabled={!l.q} onClick={() => pon(l, l.q - s)}>{DZ.menos}</button>
          <input inputMode="numeric" value={fm(l.q)} aria-label={`Cantidad que vuelve de ${n}`} onFocus={(e) => e.target.select()}
            onChange={(e) => { const q = +e.target.value.replace(/\D/g, "").slice(0, 8); if (q > l.mx) toast(l.mx < l.n ? `De ${l.c} quedan ${fm(l.mx)} por devolver` : `Solo se despacharon ${fm(l.n)} de ${l.c}`); pon(l, q); }} />
          <button type="button" data-s={1} aria-label={`Agregar ${n}`} disabled={l.q >= l.mx} onClick={() => pon(l, l.q + s)}>{DZ.mas}</button>
        </div>
        {l.x ? <button type="button" className="rm" data-xr="" aria-label={`Quitar ${n} de la lista`} onClick={() => { setR((A) => A.filter((k) => k.i !== l.i)); foco("[data-ax]"); }}>{DZ.quitar}</button>
          : <button type="button" className="all" data-t="" onClick={() => pon(l, l.mx)}>Todo</button>}
      </li>
    );
  };
  return (
    <div className={"dd-g" + (listo ? " sent" : "")} ref={caja}>
      <div className="dd-l" inert={listo}>
        <section>
          <div className="b-h">
            <div className="dv-h"><h2>{c0.cl}</h2><p><b className="num">{c0.id}</b><button type="button" className="all" data-dv0="" onClick={cambiar}>Cambiar</button></p></div>
            <button type="button" className="btn sec sm" data-all="" onClick={() => setR((A) => A.map((l) => (l.x ? l : { ...l, q: l.mx })))}>{DZ.vuelve}Devolver todo</button>
          </div>
          <ul className="lns">{B.map(fila)}</ul><ul className="lns" id="dvx">{X.map(fila)}</ul>
          <button type="button" className="en-ad" data-ax="" onClick={() => {
            const i = Math.max(-1, ...R.map((l) => l.i)) + 1;
            setR([...R, { i, c: "", n: TOPE, mx: TOPE, g: R[0]?.g ?? "", q: 0, x: true }]); foco(`#dvx [data-i="${i}"] select`);
          }}>{DZ.mas}Agregar un producto que no está en la cotización</button>
        </section>
        <section>
          <div className="b-h"><h2>¿Por qué vuelve?</h2></div>
          <div className="dv-m">
            <div role="radiogroup" aria-label="Motivo">{MOTIVOS.map((m) => <label key={m}><input type="radio" name="dvm" value={m} checked={mo === m} onChange={() => { setMo(m); if (m === "Otro") foco("#dvd"); }} /><span>{m}</span></label>)}</div>
            <label><span className="dc">Detalle <i>{mo === "Otro" ? "cuéntanos qué pasó" : "opcional"}</i></span><input className="input" id="dvd" maxLength={200} placeholder="Ej: no cuenta en una dirección" autoComplete="off" value={det} onChange={(e) => setDet(e.target.value)} /></label>
          </div>
        </section>
      </div>
      <aside className="dd-r">
        <div className={"road big rev" + (listo ? " bye" : "")} id="dvt"><Camion cols={R.map((l) => ({ c: l.c, a: 0, b: l.x ? (l.q ? 1 : 0) : l.q / l.n }))} /></div>
        <div className="sum" id="dvu" aria-live="polite">
          {listo ? <>
            <h2>Devolución registrada</h2><p>{txt}. Queda en revisión.</p>
            <Link className="btn pri" href="/revision" prefetch={false}>Ir a revisión</Link><button type="button" className="btn sec" data-dvn="" onClick={otra}>Registrar otra</button>
          </> : <>
            <h2>{!go.length ? "¿Cuánto vuelve?" : todo ? `Vuelve todo${X.length ? " y algo más" : ""}` : "Vuelve una parte"}</h2>
            <p>{txt ? `${txt}. ` : ""}Queda en revisión y no suma al stock hasta que la revises.</p>
            <ul className="ck">
              <li className={go.length && !falta ? "y" : ""}>{DZ.ck}{falta ? "Completa el producto agregado" : go.length ? "Cantidades listas" : "Faltan las cantidades"}</li>
              <li className={bien ? "y" : ""}>{DZ.ck}{bien ? mo : mo ? "Falta el detalle" : "Falta el motivo"}</li>
            </ul>
          </>}
        </div>
        {!listo && <button type="button" className="btn pri" id="dvk" aria-disabled={!(go.length && bien && !falta)} onClick={registra}>{DZ.vuelve}Registrar devolución</button>}
      </aside>
    </div>
  );
}
