"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { crearConteoAction, empezarConteoAction } from "@/actions/bodega";
import { conProblemas, contados, dia, diferencia, diferencias, enOrden, neta, nombreBodega, PASO, queSeCuenta, signo } from "@/lib/bodega/conteos";
import { deFamilias, iguales } from "@/lib/bodega/opciones";
import { listado } from "@/lib/bodega/productos";
import type { Conteo } from "@/lib/bodega/tipos";
import { clave, dmy, fm, masDias, norm, pl } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ, type Icono } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft, IcoFam } from "./piezas";

type Modo = "t" | "f" | "p" | "r";

/** Estante chico con lo que hay en la bodega. */
function Rack({ L, x }: { L: string[]; x: number }) {
  const { V } = useDatos(), S = L.slice(0, 8);
  return (
    <svg className="ti-rk" viewBox="0 0 120 66" aria-hidden="true">
      {[0, 1].map((r) => {
        const y = r * 33;
        return [...S.slice(r * 4, r * 4 + 4).map((c, i) => {
          const h = Math.max(4, Math.min(1, (V[c].b[x] / (V[c].mi || V[c].b[x] || 1)) * 0.4) * 24);
          return [<path key={`v${c}`} className="v" d={`M${6 + i * 28} ${y + 3}h24v25h-24z`} />, <path key={`l${c}`} className="l" d={`M${6 + i * 28} ${y + 28 - h}h24v${h}h-24z`} />];
        }), <path key={`s${r}`} className="s" d={`M0 ${y + 28}h120v5H0z`} />];
      })}
    </svg>
  );
}

function Crear({ alCrear }: { alCrear: () => void }) {
  const D = useDatos(), V = D.V, router = useRouter(), { toast } = useUi(), W = useRef<HTMLElement>(null), [ocupado, empezar] = useTransition();
  const [nb, setNb] = useState(D.enUso[0].x), [mo0, setMo] = useState<Modo>("t"), [nf0, setNf] = useState(""), [sel, setSel] = useState<string[]>([]), [otro, setOtro] = useState(false), [pq, setPq] = useState(""), [fe, setFe] = useState(masDias(D.hoy, 3));
  const B = D.enUso.find((b) => b.x === nb) ?? D.enUso[0], KS = enOrden(D), en = (x: number) => KS.filter((c) => V[c].b[x] > 0), T = en(B.x), P = conProblemas(D, B), np = Object.keys(P).length;
  const mo = mo0 === "r" && !np ? "t" : mo0, fams = [...new Set(KS.map((c) => V[c].f))].filter((f) => T.some((c) => V[c].f === f)), nf = fams.includes(nf0) ? nf0 : (fams[0] ?? "");
  const act = KS.filter((c) => V[c].ac), E = mo === "t" ? T : mo === "f" ? T.filter((c) => V[c].f === nf) : KS.filter((c) => (mo === "r" ? !!P[c] : sel.includes(c)));
  const ab = E.length ? D.conteos.find((k) => k.es !== "a" && k.b === B.x && k.cs.some((c) => E.includes(c))) : undefined;
  const s = norm(pq.trim()), k = clave(pq), ve = act.filter((c) => !s || norm(`${V[c].d} ${V[c].f}`).includes(s) || (!!k && clave(c).includes(k))), alterna = (c: string) => setSel(sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]);
  const foco = (x: string) => requestAnimationFrame(() => W.current?.querySelector<HTMLElement>(x)?.focus());
  const crea = () => {
    if (!E.length) { toast("Elige al menos un producto"); foco("[data-ts]"); return; }
    if (otro && !(fe > D.hoy)) { toast("Elige un día desde mañana"); foco("#tiw input"); return; }
    if (ocupado) return;
    empezar(async () => {
      const r = await crearConteoAction({ b: B.x, f: mo === "f" ? nf : "", p: mo === "p" || mo === "r", cs: E, fe: otro ? fe : "" });
      if (!r.ok) { toast(r.error); return; }
      setMo("t"); setSel([]); setPq(""); setOtro(false); alCrear();
      if (otro) { toast(`${r.id} programado para ${dia(fe, D.hoy)}`); } else router.push(`/conteo/${r.id}`);
    });
  };
  const modos: [Modo, Icono, string, string][] = [["t", "todas", "Todo", `Los ${T.length} productos de la bodega`], ["f", "Antenas", "Una familia", "Por ejemplo, solo las antenas"], ["p", "mano", "Yo elijo", "Marcas los productos uno a uno"]];
  if (np) modos.push(["r", "alerta", "Los que tienen problemas", `${pl(np, "producto", "productos")} que conviene revisar`]);
  return (
    <section className="ti-n" id="tin" ref={W}>
      <div className="ti-s"><h2>¿Dónde vas a contar?</h2><div className="ti-b" role="group" aria-label="Bodega" id="tib">
        {D.enUso.map((b) => {
          const a = D.conteos.find((k) => k.b === b.x && k.es === "a"), tr = b.t === "tran", L = en(b.x);
          return (
            <button key={b.x} type="button" data-tb={b.x} aria-pressed={b === B} onClick={() => setNb(b.x)}>
              {tr ? <span className="ti-rk">{DZ.camion}</span> : <Rack L={L} x={b.x} />}
              <span><b>{b.n}</b><small>{tr ? "Lo que viene en camino" : pl(L.length, "producto", "productos")}</small><small>{a ? `Último conteo: ${dia(a.fe, D.hoy)}${a.f ? `, ${a.f}` : ""}` : "Sin conteos cerrados"}</small></span>
            </button>
          );
        })}
      </div></div>
      <div className="ti-s"><h2>¿Qué vas a contar ahí?</h2>
        <div className="ti-m4" role="group" aria-label="Qué vas a contar" id="tim">{modos.map(([m, i, t, x]) => <button key={m} type="button" data-tm={m} aria-pressed={m === mo} onClick={() => setMo(m)}>{DZ[i]}<span><b>{t}</b><small>{x}</small></span></button>)}</div>
        <div id="tio">
          {mo === "f" && <><h3>¿Cuál familia?</h3><div className="d-chips ti-f" role="group" aria-label="Familia">{fams.map((f) => <button key={f} type="button" className="d-chip" data-tf={f} aria-pressed={f === nf} onClick={() => setNf(f)}><IcoFam f={f} /><span>{f}</span><b className="num">{T.filter((c) => V[c].f === f).length}</b></button>)}</div></>}
          {mo === "p" && <><h3>Marca los que vas a contar</h3>
            <div className="search d-q">{DZ.lupa}<input className="input" id="tiq" type="search" placeholder="Busca por código o nombre" aria-label="Busca un producto para contar" autoComplete="off" value={pq} onChange={(e) => setPq(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (ve.length === 1) { alterna(ve[0]); e.currentTarget.select(); } } }} /></div>
            <div className="ti-g" id="tig" role="group" aria-label="Productos">{act.map((c) => <button key={c} type="button" data-ts={c} aria-pressed={sel.includes(c)} hidden={!ve.includes(c)} onClick={() => alterna(c)}><Ft c={c} /><span><b>{c}</b><small>{V[c].d}</small></span><span className="ok">{DZ.ck}</span></button>)}</div>
            <p className="fi-no" id="tiz" hidden={ve.length > 0}>Ningún producto calza.</p></>}
          {mo === "r" && <><h3>Se van a contar estos</h3><ul className="ti-pr">{E.map((c) => <li key={c}><Ft c={c} /><span><b>{c}</b><small>{P[c].join(". ")}</small></span></li>)}</ul></>}
        </div>
      </div>
      <div className="ti-go">
        <p id="tip" aria-live="polite">{E.length ? <>Vas a contar <b>{E.length < 4 ? listado(E) : pl(E.length, "producto", "productos")}</b> en {B.n}</> : <b>Marca al menos un producto</b>}{ab && <span>{DZ.alerta}<Link href={`/conteo/${ab.id}`} prefetch={false}>{ab.id}</Link> ya incluye {E.length === 1 ? "este producto" : "algunos de estos"}</span>}</p>
        <label className="ti-w" id="tiw" hidden={!otro}><span className="sr">¿Qué día?</span><input className="input" type="date" min={masDias(D.hoy, 1)} value={fe} onChange={(e) => setFe(e.target.value)} /></label>
        <button type="button" className="btn sec" id="tid" aria-expanded={otro} onClick={() => { setOtro(!otro); if (!otro) foco("#tiw input"); }}>{DZ.calen}<span>{otro ? "Mejor hoy" : "Otro día"}</span></button>
        <button type="button" className="btn pri" id="tie" aria-disabled={!E.length} onClick={crea}>{DZ.contar}<span>{otro ? "Programar conteo" : "Empezar a contar"}</span></button>
      </div>
    </section>
  );
}

const BOTON: Record<Conteo["es"], [string, Icono, string]> = { b: ["pri", "contar", "Empezar"], c: ["pri", "contar", "Seguir contando"], r: ["pri", "lupa", "Revisar"], a: ["sec", "cot", "Ver"] };

function Detalle({ k }: { k: Conteo }) {
  const { V, P } = useDatos();
  if (k.d === null) return <div className="ti-d"><p className="muted">El detalle por producto de este conteo no viene en los datos de ejemplo.</p></div>;
  const dd = Object.fromEntries(diferencias(k, V).map((x) => [x[0], x])), ver = k.es === "r" || k.es === "a";
  return (
    <div className="ti-d"><ul>{[...k.cs].sort((a, b) => +!!dd[b] - +!!dd[a]).map((c) => {
      const x = dd[c], q = k.q[c];
      return (
        <li key={c}><Ft c={c} /><Link href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><b>{c}</b><small>{P[c].d}</small></Link>
          {ver && x ? <><span className="num">{fm(x[1])} en sistema, {fm(x[2])} contados</span><b className={x[2] < x[1] ? "neg" : "sob"}>{diferencia(x[2] - x[1])}</b></>
            : ver && (q != null || k.ok?.includes(c)) ? <><span className="num">{q != null && pl(q, "contado", "contados")}</span><b className="pos">Calza</b></>
              : q != null ? <><span /><b className="pos">{pl(q, "contado", "contados")}</b></> : <><span /><b className="muted">{k.es === "b" ? "Por contar" : "Sin contar"}</b></>}
        </li>
      );
    })}</ul></div>
  );
}

function Grupo({ id, t, i, L, ab, abre, op, setOp }: { id: "p" | "t"; t: string; i: Icono; L: Conteo[]; ab: boolean; abre: () => void; /** Conteo con el detalle a la vista: uno solo entre las dos secciones. */ op: string; setOp: (id: string) => void }) {
  const D = useDatos(), { toast } = useUi(), router = useRouter(), ul = useRef<HTMLUListElement>(null), pg = usePaginas(L.length, L.map((k) => k.id).join()), [, empezar] = useTransition();
  const n = (e: Conteo["es"]) => L.filter((k) => k.es === e).length;
  const res = id === "p" ? [n("r") && `${n("r")} por aprobar`, n("c") && `${n("c")} contando`, n("b") && pl(n("b"), "programado", "programados")].filter(Boolean).join(", ") : `Último: ${L[0].id}, ${dia(L[0].fe, D.hoy)}`;
  const entra = (k: Conteo) => (e: React.MouseEvent) => {
    if (k.es !== "b" || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    empezar(async () => { const r = await empezarConteoAction({ id: k.id }); if (r.ok) router.push(`/conteo/${k.id}`); else toast(r.error); });
  };
  const fila = (k: Conteo, j: number) => {
    const c = contados(k).length, T = k.cs.length, X = diferencias(k, D.V), o = op === k.id, bt = BOTON[k.es], emp = k.es === "b" ? k.id : undefined;
    return (
      <li key={k.id} className={pg.cl(j, "ti-i" + (o ? " op" : ""))}>
        <div className={`ti-r e-${k.es}`}>
          <span className="ico">{DZ[PASO[k.es][0]]}</span>
          <div className="ti-t"><Link href={`/conteo/${k.id}`} prefetch={false} data-emp={emp} onClick={entra(k)}>{queSeCuenta(k)}</Link><small>{nombreBodega(D, k.b)}</small></div>
          <div className="ti-m"><b className="num">{k.id}</b><small>{k.u + (k.es === "b" ? "" : `, ${dia(k.fe, D.hoy)}`)}</small></div>
          <div className="ti-e num">
            {k.es === "b" ? <span>{pl(T, "producto", "productos")}, para {dia(k.fe, D.hoy)}</span>
              : k.es === "c" ? <><div className="ti-pb" aria-hidden="true"><i style={{ width: `${(c / T) * 100}%` }} /></div><span>{c} de {T} contados</span></>
                : k.d === null ? <span className="df">Diferencia total: {signo(k.n ?? 0)}</span>
                  : X.length ? <>{X.slice(0, 2).map((x) => <span key={x[0]} className="df"><b className={x[2] < x[1] ? "neg" : "sob"}>{diferencia(x[2] - x[1])}</b> de {x[0]}</span>)}{X.length > 2 && <span>y {X.length - 2} más</span>}</> : <span className="rs ok">{DZ.ck}Todo calzó</span>}
          </div>
          <button type="button" className="rx-ab ti-x" data-od={k.id} aria-expanded={o} aria-label={`${o ? "Ocultar" : "Ver"} detalle de ${k.id}`} onClick={() => setOp(o ? "" : k.id)}>{o ? "Ocultar" : "Detalle"}{DZ.abajo}</button>
          <Link className={`btn ${bt[0]} sm`} href={`/conteo/${k.id}`} prefetch={false} data-emp={emp} aria-label={`${bt[2]} ${k.id}`} onClick={entra(k)}>{DZ[bt[1]]}{bt[2]}</Link>
        </div>
        {o && <Detalle k={k} />}
      </li>
    );
  };
  return (
    <section className={"ti-ac" + (ab ? " ab" : "")}>
      <h2><button type="button" data-ac={id} aria-expanded={ab} onClick={abre}>{DZ[i]}<span>{t} <b className="num">{L.length}</b><small>{res}</small></span>{DZ.abajo}</button></h2>
      <ul className="ti-l" ref={ul} hidden={!ab}>{L.map(fila)}</ul>
      {ab && <Paginas pg={pg} lista={ul} />}
    </section>
  );
}

export function Toma() {
  const D = useDatos(), V = D.V, [v, set] = useRecordado("toma", SIN_FILTRO), [ab, setAb] = useRecordado("toma.abiertos", { p: false, t: false }), [op, setOp] = useState(""), s = norm(v.s.trim()), f = v.f;
  const L = D.conteos.filter((k) => {
    const con = k.d === null || diferencias(k, V).length > 0;
    return (!s || norm([k.id, queSeCuenta(k), nombreBodega(D, k.b), k.u, k.cs.join(" "), PASO[k.es][1]].join(" ")).includes(s)) && (!f.es || k.es === f.es) && (!f.bo || k.b === +f.bo) &&
      (!f.fa || k.f === f.fa || k.cs.some((c) => D.P[c].f === f.fa)) && (!f.us || k.u === f.us) && (!f.di || ((k.es === "a" || k.es === "r") && (f.di === "si" ? con : !con)));
  });
  const A = L.filter((k) => k.es !== "a"), B = L.filter((k) => k.es === "a"), bus = !!s || Object.values(f).some(Boolean);
  const csv = (X: Conteo[]) => X.map((k) => {
    const d = diferencias(k, V);
    return [k.id, nombreBodega(D, k.b), queSeCuenta(k), dmy(k.fe), k.u, PASO[k.es][1], k.cs.length, k.es === "a" && !k.nv ? k.cs.length : contados(k).length, k.d === null ? "" : d.length, k.es === "b" || k.es === "c" ? "" : neta(k, V), k.es === "c" ? "" : d.map((x) => `${x[0]}: ${x[1]} a ${x[2]}`).join(" / ")];
  });
  return (
    <div className="dp cq ti" id="ti">
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Toma de inventario</p><h1>Toma de inventario</h1><p className="sub">Cuenta lo que hay de verdad y el sistema ajusta el stock.</p></div>
        <div className="actions"><Csv id="conteos" nombre="conteos" unidad="conteos" titulos={["N° conteo", "Bodega", "Qué se contó", "Fecha", "Responsable", "Estado", "Productos", "Contados", "Con diferencia", "Diferencia neta", "Detalle"]} todo={() => csv(D.conteos)} filtrado={() => csv(L)} /></div>
      </div>
      <Crear alCrear={() => setAb({ ...ab, p: true })} />
      <Filtros id="tq" ph="Busca por número, producto o persona" valor={v} cambia={set} campos={[
        { k: "es", t: "Estado", o: [["", "Todos"], ["b", "Programado"], ["c", "Contando"], ["r", "Por aprobar"], ["a", "Ajustado"]] },
        { k: "bo", t: "Bodega", o: [["", "Todas"], ...D.bodegas.map((b): [string, string] => [String(b.x), b.n])] },
        { k: "fa", t: "Familia", o: deFamilias(D) },
        { k: "us", t: "Persona", o: iguales("Todas", D.conteos.map((k) => k.u)) },
        { k: "di", t: "Resultado", o: [["", "Todos"], ["si", "Con diferencias"], ["no", "Todo calzó"]] },
      ]} />
      <div id="til">
        {A.length > 0 && <Grupo id="p" t="Por terminar" i="contar" L={A} ab={bus || ab.p} abre={() => setAb({ ...ab, p: !(bus || ab.p) })} op={op} setOp={setOp} />}
        {B.length > 0 && <Grupo id="t" t="Terminados" i="ck" L={B} ab={bus || ab.t} abre={() => setAb({ ...ab, t: !(bus || ab.t) })} op={op} setOp={setOp} />}
      </div>
      <p className="d-none" id="tix" role="status" hidden={L.length > 0}>Ningún conteo calza con lo que buscas.</p>
    </div>
  );
}
