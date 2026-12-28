"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { sacarAction } from "@/actions/bodega";
import { deFamilias } from "@/lib/bodega/opciones";
import { empaque } from "@/lib/bodega/productos";
import { corta } from "@/lib/bodega/stock";
import { clave, dm, fm, norm } from "@/lib/bodega/util";
import { useLlave } from "./llave";
import { useDatos, useUi } from "./contexto";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ, type Icono } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft, Pallet } from "./piezas";

/** Qué se pregunta según el motivo: [pregunta, ejemplo, ícono]. */
const MOTIVO: Record<string, [string, string, Icono]> = {
  "Préstamo a técnico": ["¿Qué técnico se lo lleva?", "Nombre del técnico", "m_tec"],
  Garantía: ["¿Para qué cliente?", "Nombre del cliente", "m_gar"],
  Reposición: ["¿Para qué cliente?", "Nombre del cliente", "m_rep"],
  "Uso interno": ["¿Para qué se va a usar?", "Ej: muestra para ventas", "m_int"],
  Otro: ["Cuéntanos el motivo", "Ej: donación, prueba en terreno", "m_otro"],
};
const DOCS = [["guia", "Guía de despacho", "45933"], ["oc", "Orden de compra", "4500123877"], ["hep", "HEP", "HEP-88120"], ["cot", "Cotización", "COT20887"]] as const;
type Campo = (typeof DOCS)[number][0];
const SIN_DOCS: Record<Campo, string> = { guia: "", oc: "", hep: "", cot: "" };
const num = (s: string) => +s.replace(/\D/g, "").slice(0, 8);

/** Contenedor del rack: lo que queda y, arriba, lo que sale. */
function Bin({ h, q, mi }: { h: number; q: number; mi: number }) {
  const T = Math.min(1, (h * 0.4) / (mi || h || 1)) * 58, o = q ? Math.min(T, Math.max(7, (q / h) * T)) : 0, a = T - o, z = 72 - T;
  const capa = (y: number, h: number, cl: string) => h > 0 && <><path className={`${cl} sd`} d={`M83 ${y} 95 ${y - 10}V${y - 10 + h}L83 ${y + h}Z`} /><path className={`${cl} fr`} d={`M0 ${y}H83V${y + h}H0Z`} /></>;
  return <svg className="bin" viewBox="-1 2 98 72" aria-hidden="true"><path className="bk" d="M0 14 12 4H95V62L83 72H0Z" />{capa(72 - a, a, "b0")}{capa(z, o, "bo")}{T > 0 && <path className={`${o ? "bo" : "b0"} tp`} d={`M0 ${z} 12 ${z - 10}H95L83 ${z}Z`} />}<path className="ed" d="M0 14 12 4H95V62L83 72H0ZM0 14H83V72M83 14 95 4" /></svg>;
}


type Linea = { c: string; b: number; q: number };
type Salida = { mo: string; det: string; docs: Record<Campo, string>; b: number; L: Linea[] };
const VACIA: Salida = { mo: "", det: "", docs: SIN_DOCS, b: 0, L: [] };

export function SalidaManual() {
  const llave = useLlave();
  const vivo = useDatos(), { toast } = useUi(), [S, setS] = useState(VACIA), [v, setV] = useState(SIN_FILTRO), [ocupado, empezar] = useTransition(), W = useRef<HTMLDivElement>(null), sag = useRef<HTMLDivElement>(null);
  const [fin, setFin] = useState<{ D: typeof vivo; ok: boolean } | null>(null), D = fin?.D ?? vivo, listo = !!fin?.ok, { mo, det, docs, L } = S;
  /** Cantidad que se está borrando para escribir otra: la línea no desaparece mientras tanto. */
  const [borra, setBorra] = useState("");
  const B = D.guardan.find((b) => b.x === S.b)?.x ?? D.guardan[0].x, nom = (x: number) => D.bodegas.find((b) => b.x === x)!;
  const hay = (c: string, b = B) => D.V[c]?.b[b] ?? 0, van = (c: string, b = B) => L.find((l) => l.c === c && l.b === b)?.q ?? 0, pk = (c: string) => empaque(D.P[c].fo)?.n ?? 1;
  const KS = D.familias.flatMap((f) => D.activos.filter((c) => D.V[c].f === f));
  const q = (x: string) => W.current?.querySelector<HTMLElement>(x), foco = (x: string) => enfoca(() => q(x));

  const pon = (c: string, n: number, b = B, base = S): Salida => {
    const h = hay(c, b), k = Math.max(0, Math.min(h, n || 0));
    if (n > h) toast(`${nom(b).n} tiene ${fm(h)} de ${c}`);
    const ya = base.L.some((l) => l.c === c && l.b === b);
    return { ...base, L: ya ? base.L.map((l) => (l.c === c && l.b === b ? { ...l, q: k } : l)) : [...base.L, { c, b, q: k }] };
  };
  const vivas = L.filter((l) => l.q || borra === `${l.c}|${l.b}`), go = L.filter((l) => l.q), u = go.reduce((a, l) => a + l.q, 0), np = new Set(go.map((l) => l.c)).size, dv = DOCS.filter(([k]) => docs[k].trim());
  const bien = !!mo && (mo !== "Otro" || !!det.trim()), dn = dv.map(([k, t]) => `${t} ${docs[k].trim()}`).join(", ");
  const elige = (m: string, base = S): Salida => ({ ...base, mo: m, det: "" });
  const aviso = (l: Linea) => {
    const x = D.V[l.c], s = x.di - go.filter((k) => k.c === l.c).reduce((a, k) => a + k.q, 0);
    return s < x.re ? "Usa stock reservado para cotizaciones" : s < x.mi ? `Queda bajo el mínimo de ${fm(x.mi)}` : "";
  };

  const s = norm(v.s.trim()), k = clave(v.s);
  const VS = KS.filter((c) => (!v.f.fa || D.P[c].f === v.f.fa) && (!v.f.sk || (v.f.sk === "si" ? hay(c) > 0 : van(c) > 0)) && (!s || (!!k && clave(c).includes(k)) || norm(`${D.P[c].d} ${D.P[c].f}`).includes(s)));
  const pg = usePaginas(VS.length, JSON.stringify(v));
  const escanea = () => {
    if (!k) return;
    const i = q("#saq input") as HTMLInputElement, x = KS.find((c) => clave(c) === k) ?? (VS.length === 1 ? VS[0] : undefined);
    if (!x) { toast(VS.length ? "Hay varios: toca el que sale" : "No existe ese código"); i.select(); return; }
    const h = hay(x), n = van(x);
    if (!h) { toast(`${x} no tiene stock en ${nom(B).n}`); i.select(); return; }
    if (n >= h) toast(`Ya va todo el stock de ${x}`);
    else { const m = Math.min(n + pk(x), h); setS(pon(x, m)); toast(`${x}: van ${fm(m)}`); }
    setV({ ...v, s: "" });
  };
  const cn = docs.cot.replace(/\D/g, ""), cc = cn.length > 4 ? D.C[`COT${cn}`] : undefined;
  // Las tres últimas salidas, una por producto movido.
  const previas = D.movs.filter((m) => m.t === "SALIDA MANUAL" && D.V[m.c]).map((m) => ({ m, b: D.bodegas.find((b) => b.n === m.b) })).filter((x) => x.b).sort((a, b) => (a.m.f + a.m.h < b.m.f + b.m.h ? 1 : -1)).slice(0, 3);

  const registra = () => {
    if (!bien || !np || !dv.length) {
      if (!mo) { toast("Elige por qué sale"); q(".sa-m")?.focus(); }
      else if (!bien) { toast("Cuéntanos el motivo"); q("#saw input")?.focus(); }
      else if (!go.length) { toast("Elige al menos un producto"); q("#saq input")?.focus(); }
      else { toast("Falta un documento: guía, orden de compra, HEP o cotización"); q("[data-doc]")?.focus(); }
      return;
    }
    if (ocupado) return;
    setFin({ D, ok: false });
    empezar(async () => {
      const x = { mo, det: det.trim(), docs, L: go.map((l) => ({ c: l.c, x: l.b, q: l.q })) }, r = await sacarAction({ ...x, llave: llave.de(x) });
      if (r.ok) { llave.lista(); setFin({ D, ok: true }); foco("#sax"); } else { setFin(null); toast(r.error); }
    });
  };
  const paso = (l: Linea, s: 1 | -1) => {
    setS(pon(l.c, Math.min(l.q + s * pk(l.c), hay(l.c, l.b)), l.b));
    const id = `[data-ck="${l.c}|${l.b}"]`;
    requestAnimationFrame(() => (q(`${id}[data-cs="${s}"]:not(:disabled)`) ?? q(`${id}:not(:disabled)`))?.focus());
  };

  const ficha = (c: string, i: number) => {
    const h = hay(c), n = van(c), e = empaque(D.P[c].fo), en = `[data-c="${c}"] .sa-x `, ed = borra === `${c}|${B}|t`;
    const otra = D.guardan.filter((b) => b.x !== B && hay(c, b.x)).sort((a, b) => hay(c, b.x) - hay(c, a.x))[0];
    const suma = (s: 1 | -1) => { setS(pon(c, s > 0 ? Math.min(n + pk(c), h) : n - pk(c))); };
    const desde = (s: 1 | -1) => { suma(s); requestAnimationFrame(() => { const x = q(`${en}[data-a=${s > 0 ? "add" : "sub"}]:not(:disabled)`) ?? q(`${en}button:not(:disabled)`); x?.focus(); }); };
    return (
      <div key={c} className={pg.cl(i, "sa-p" + (n > 0 ? " on" : "") + (h ? "" : " no"))} data-c={c}>
        <button type="button" className="sa-t" data-a="add" aria-label={`Agregar ${c}, ${D.P[c].d}`} disabled={!h || n >= h} onClick={() => suma(1)}><span className="bw"><Ft c={c} /></span><b>{c}</b><span className="ds">{D.P[c].d}</span><span className="hy num">{h ? (n ? `Quedan ${fm(h - n)} de ${fm(h)}` : `Hay ${fm(h)}`) : "Sin stock aquí"}</span></button>
        <div className="sa-x">
          {!h ? (otra ? <button type="button" className="ag ot" data-a="otra" onClick={() => setS({ ...S, b: otra.x })}>Hay {fm(hay(c, otra.x))} en {corta(otra)}</button> : <span className="ag">Agotado</span>)
            : n || ed ? <div className="st">
              <button type="button" data-a="sub" aria-label={`Quitar ${c}`} onClick={() => desde(-1)}>{DZ.menos}</button>
              <input inputMode="numeric" value={n ? fm(n) : ""} aria-label={`Cantidad de ${c}`} onFocus={(x) => x.target.select()} onBlur={() => { if (ed) setBorra(""); }} onChange={(x) => { const m = num(x.target.value); setBorra(m ? "" : `${c}|${B}|t`); setS(pon(c, m)); }} />
              <button type="button" data-a="add" aria-label={`Sumar ${c}`} disabled={n >= h} onClick={() => desde(1)}>{DZ.mas}</button>
            </div> : <button type="button" className="ag" data-a="add" onClick={() => desde(1)}>{DZ.mas}{e && h >= e.n ? e.t.charAt(0).toUpperCase() + e.t.slice(1) : "Agregar"}</button>}
        </div>
      </div>
    );
  };
  const ck = (y: boolean, a: string, b: string) => <li className={y ? "y" : ""}>{DZ.ck}{y ? a : b}</li>, unid = fm(u) + (u === 1 ? " unidad" : " unidades");
  return (
    <div className="dp sa" id="sa" ref={W}>
      <div className="page-head"><div><p className="eyebrow">Operación<i>/</i>Salida manual</p><h1>Salida manual</h1><p className="sub">Para lo que sale fuera del despacho de una cotización.</p></div></div>
      <div className={"dd-g" + (listo ? " sent" : "")}>
        <div className="dd-l" inert={listo}>
          <section>
            <div className="b-h"><h2>¿Por qué sale?</h2></div>
            <div className={"sa-ms" + (D.cfg.ms.length !== 5 ? " var" : "")} role="group" aria-label="Motivo">{D.cfg.ms.map((m) => <button key={m} type="button" className="sa-m" data-m={m} aria-pressed={m === mo} onClick={() => { setS(elige(m)); requestAnimationFrame(() => q("#saw input")?.focus({ preventScroll: true })); }}>{DZ[MOTIVO[m]?.[2] ?? "etiqueta"]}<b>{m}</b></button>)}</div>
            <label className="sa-w" id="saw" hidden={!mo}><span className="dc">{mo && (MOTIVO[mo]?.[0] ?? "Agrega un detalle")}{mo && mo !== "Otro" && <> <i>opcional</i></>}</span><input className="input" maxLength={200} autoComplete="off" placeholder={mo ? (MOTIVO[mo]?.[1] ?? "Ej: quién lo pidió") : undefined} value={det} onChange={(e) => setS({ ...S, det: e.target.value })} /></label>
          </section>
          <section id="sad">
            <div className="b-h"><h2>Documento</h2><span className="muted">Con uno basta</span></div>
            <div className="docs">
              {DOCS.map(([d, t, ej]) => <label key={d}><span className="dc">{DZ[d]}{t}</span><input className="input" data-doc={t} placeholder={`Ej: ${ej}`} maxLength={d === "cot" ? 20 : 40} autoComplete="off" value={docs[d]} onChange={(e) => setS({ ...S, docs: { ...docs, [d]: e.target.value } })} /></label>)}
              <p className="sa-co" id="sacot" role="status" hidden={!cc}>{cc && <><b className="num">{cc.id}</b> es de {cc.cl}. {cc.di != null ? <>Esta salida no descuenta lo pendiente de esa cotización. Si es parte de ella, <Link href={`/despachar/${cc.id}`} prefetch={false}>despáchala aquí</Link>.</> : `Está ${cc.es.toLowerCase()}.`}</>}</p>
            </div>
          </section>
          <section>
            <div className="b-h"><h2>¿Qué sale?</h2><div className="seg" role="group" aria-label="Bodega de origen">{D.guardan.map((b) => <button key={b.x} type="button" data-b={b.x} aria-pressed={b.x === B} onClick={() => setS({ ...S, b: b.x })}>{b.n}</button>)}</div></div>
            <div id="sar">{previas.length > 0 && <div className="sa-r"><span>{DZ.rehacer}Repetir una salida</span>{previas.map(({ m, b }, i) => {
              const mt = D.cfg.ms.find((x) => m.m.startsWith(x)) ?? m.m;
              return <button key={m.id} type="button" data-rep={i} onClick={() => { setS(pon(m.c, -m.q, b!.x, { ...elige(D.cfg.ms.includes(mt) ? mt : ""), b: b!.x })); toast(`Cargué ${fm(Math.min(-m.q, hay(m.c, b!.x)))} de ${m.c}. Falta el documento`); }}><b>{fm(-m.q)} de {m.c}</b><small>{mt}, {dm(m.f)}</small></button>;
            })}</div>}</div>
            <div className="cq"><Filtros id="saq" ph="Busca o escanea un código" valor={v} cambia={setV} enter={escanea} campos={[
              { k: "fa", t: "Familia", o: deFamilias(D) },
              { k: "sk", t: "Stock", o: [["", "Todos"], ["si", "Con stock en esta bodega"], ["el", "Lo que ya elegí"]] },
            ]} /></div>
            <div className="sa-g" id="sag" ref={sag}>{VS.map(ficha)}</div>
            <Paginas pg={pg} lista={sag} />
            <p className="d-none" id="san" role="status" hidden={VS.length > 0}>Ningún producto calza con lo que buscas.</p>
          </section>
        </div>
        <aside className="dd-r">
          <div className={"road big" + (listo ? " bye" : "")} id="sat"><Pallet cajas={go.map(() => "r")} /></div>
          <div className="sum" id="sau" aria-live="polite">
            {listo ? <><h2>Salida registrada</h2><p>{`${go.map((l) => `${fm(l.q)} de ${l.c}${l.b === D.guardan[0].x ? "" : ` (${corta(nom(l.b))})`}`).join(", ")}. ${mo}${det.trim() ? `: ${det.trim()}` : ""}. ${dn}.`}</p></>
              : <><h2>{!np ? "Pallet vacío" : np === 1 ? "Sale 1 producto" : `Salen ${np} productos`}</h2><p>{np ? `${unid} en total.` : "Toca los productos que van a salir."}</p></>}
          </div>
          <ul className="sa-c" id="sac">
            {!listo && vivas.map((l) => {
              const id = `${l.c}|${l.b}`, w = l.q ? aviso(l) : "", h = hay(l.c, l.b);
              return (
                <li key={id}><Ft c={l.c} /><span><b>{l.c}</b><small>{nom(l.b).n}</small></span>
                  <span className="st"><button type="button" data-cs={-1} data-ck={id} aria-label={`Bajar ${l.c}`} onClick={() => paso(l, -1)}>{DZ.menos}</button>
                    <input inputMode="numeric" data-ci={id} value={l.q ? fm(l.q) : ""} aria-label={`Cantidad de ${l.c} en ${nom(l.b).n}`} onFocus={(e) => e.target.select()} onBlur={() => { if (borra === id) setBorra(""); }} onChange={(e) => { const n = num(e.target.value); setBorra(n ? "" : id); setS(pon(l.c, n, l.b)); }} />
                    <button type="button" data-cs={1} data-ck={id} aria-label={`Subir ${l.c}`} disabled={l.q >= h} onClick={() => paso(l, 1)}>{DZ.mas}</button></span>
                  <button type="button" className="rm" data-rm={id} aria-label={`Quitar ${l.c} de ${nom(l.b).n}`} onClick={() => setS(pon(l.c, 0, l.b))}>{DZ.quitar}</button>{w && <p>{w}</p>}
                </li>
              );
            })}
          </ul>
          <div className="sum sa-k" id="sak">
            {listo ? <button type="button" className="btn pri" id="sax" onClick={() => { setFin(null); setS(VACIA); setV({ ...v, s: "" }); window.scrollTo(0, 0); }}>{DZ.saca}Registrar otra</button>
              : <ul className="ck">{ck(bien, mo, mo ? "Falta contar el motivo" : "Falta el motivo")}{ck(np > 0, "Productos listos", "Faltan los productos")}{ck(dv.length > 0, dv.map((d) => d[1]).join(", "), "Falta un documento")}</ul>}
          </div>
          <button type="button" className="btn pri" id="sao" hidden={listo} aria-disabled={!(bien && np && dv.length)} onClick={registra}>{DZ.saca}Registrar salida</button>
        </aside>
      </div>
      <button type="button" className="sa-bar" id="sab" hidden={!np || listo} onClick={() => { const d = q(".dd-r")!; window.scrollTo(0, d.getBoundingClientRect().top + window.scrollY - 84); q("#sao")?.focus({ preventScroll: true }); }}><span>{np === 1 ? "1 producto" : `${np} productos`}, {unid}</span><b>Continuar</b></button>
    </div>
  );
}
