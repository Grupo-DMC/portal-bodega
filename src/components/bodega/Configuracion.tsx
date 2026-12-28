"use client";

import { Fragment, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { enviarAvisoAction, guardarAjustesAction } from "@/actions/bodega";
import { activosDe, asunto, cambiosAjustes, DATOS, errorAjustes, errorMotivo, frecuencia, malas, margen, mensaje, ORIGINAL, TEMAS, TOPE_CORREO, type Borrador, type Tema } from "@/lib/bodega/ajustes";
import { MAIL } from "@/lib/bodega/personas";
import { listado } from "@/lib/bodega/productos";
import { sema, tope } from "@/lib/bodega/stock";
import type { Ajustes, Semaforo } from "@/lib/bodega/tipos";
import { dias, fm, iniciales, isoDe, masDias, MESES, pl, SEMANA, utc } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Dialogo } from "./Dialogo";
import { enfoca } from "./foco";
import { DZ, type Icono } from "./iconos";
import { Personas } from "./Personas";
import { Ft } from "./piezas";

type Todo = ReturnType<typeof useDatos>;
/** Lo que comparten los temas: el borrador, cómo cambiarlo y en qué zona queda cada producto con él. */
type T = { d: Todo; D: Borrador; pon: (x: Partial<Borrador>) => void; zona: (z: Semaforo) => string[] };
const foco = (s: string) => enfoca(() => document.querySelector<HTMLElement>(`#cf ${s}`), { preventScroll: true });
const solo = (t: string, n: number): number | "" => { const x = t.replace(/\D/g, "").slice(0, n); return x === "" ? "" : +x; };

export function Configuracion({ tema }: { tema: Tema | "" }) {
  const d = useDatos(), { toast } = useUi(), router = useRouter(), [ocupado, empezar] = useTransition(), s = tema || "semaforo";
  // Se guarda solo lo distinto: si otra persona cambia otro tema mientras tanto, se ve al instante y no se pisa.
  const [X, setX] = useRecordado<Partial<Borrador>>("cfg.borrador", {}), O = d.cfg, D = useMemo<Borrador>(() => ({ ...O, ...X }), [O, X]), C = cambiosAjustes(O, D);
  const pon = (x: Partial<Borrador>) => setX(Object.fromEntries(Object.entries({ ...X, ...x }).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(O[k as keyof Ajustes]))));
  const zona = (z: Semaforo) => d.KS.filter((c) => sema(d.V[c], D as Ajustes) === z), t: T = { d, D, pon, zona }, x = TEMAS.find((y) => y[0] === s)!;
  const res: Record<Tema, string> = {
    semaforo: margen(D), avisos: `${pl(activosDe(D).length, "persona", "personas")}, ${frecuencia(D).toLowerCase()}`, correo: "Asunto y mensaje", reservas: D.di === "" ? "Sin definir" : `Duran ${pl(D.di, "día", "días")}`,
    motivos: `${D.ms.length} de salida, ${D.ma.length} de ajuste`, personas: `${pl(d.personas.filter((u) => u.a).length, "persona", "personas")}, ${pl(d.roles.length, "rol", "roles")}`,
  };
  const guarda = () => {
    const e = errorAjustes(D);
    if (e) {
      if (s !== e[0]) router.push(`/configuracion/${e[0]}`);
      toast(e[1]); foco(e[2]);
      return;
    }
    if (ocupado) return;
    empezar(async () => {
      const r = await guardarAjustesAction(X);
      toast(r.ok ? "Configuración guardada" : r.error);
      if (r.ok) { setX({}); foco("#cft"); }
    });
  };
  const P: Record<Tema, [string, ReactNode]> = {
    semaforo: ["Rojo, amarillo y verde en Inventario, Stock crítico y las fichas.", <Colores key="s" {...t} />], avisos: ["El correo que sale cuando un producto baja del mínimo.", <Avisos key="a" {...t} />], correo: ["Lo que lee quien recibe el aviso.", <Correo key="c" {...t} />],
    reservas: ["Cuánto tiempo se guarda el stock para una cotización aprobada.", <Reservas key="r" {...t} />], motivos: ["Las razones que puede elegir quien mueve stock.", <Motivos key="m" {...t} />], personas: ["Quién entra al sistema y qué puede hacer.", <Personas key="p" />],
  };
  return (
    <div className={"dp cf" + (tema ? " en" : "")} id="cf">
      <div className="page-head"><div><h1 data-title="Configuración">Configuración</h1></div></div>
      <div className="cf-g">
        <nav aria-label="Temas de configuración"><ul className="cf-i" id="cfi">{TEMAS.map((y) => (
          <li key={y[0]}><Link href={`/configuracion/${y[0]}`} prefetch={false} aria-current={y[0] === s ? "true" : undefined}>{DZ[y[1]]}<span><b>{y[2]}</b><small>{res[y[0]]}</small></span>{C.some((c) => c[0] === y[0]) && <em title="Sin guardar"><span className="sr">Sin guardar</span></em>}<i>{DZ.der}</i></Link></li>
        ))}</ul></nav>
        <section className="cf-c" id="cfc" aria-labelledby="cft">
          <Link className="d-back cf-bk" href="/configuracion" prefetch={false}>{DZ.back}Configuración</Link>
          <header><span className="cf-ic">{DZ[x[1]]}</span><div><h2 id="cft" tabIndex={-1}>{x[2]}</h2><p id="cfp">{P[s][0]}</p></div></header>
          <div id="cfx">{P[s][1]}</div>
        </section>
      </div>
      <div className="cf-b" id="cfb" hidden={!C.length}>
        <div id="cfbt" role="status">{C.length > 0 && <><b>{pl(C.length, "cambio sin guardar", "cambios sin guardar")}</b><span>{C.slice(0, 3).map((c) => (c[2] ? `${c[1]}: ${c[2]} a ${c[3]}` : c[3])).join(". ")}{C.length > 3 && ` y ${C.length - 3} más`}</span></>}</div>
        <button type="button" className="btn sec" data-un="" onClick={() => { setX({}); foco("#cft"); toast("Todo quedó como estaba"); }}>{DZ.rehacer}Deshacer</button>
        <button type="button" className="btn pri" data-gu="" onClick={guarda}>{DZ.ck}Guardar</button>
      </div>
    </div>
  );
}

// ───────────── Colores del stock ─────────────

const Mas = ({ L, n }: { L: string[]; n: number }) => <>{L.slice(0, n).map((c) => <Ft key={c} c={c} />)}{L.length > n && <em>+{L.length - n}</em>}</>;
function Colores({ d, D, pon, zona }: T) {
  const [pv, setPv] = useRecordado("cfg.ejemplo", "ETQ-AM58"), { V, KS } = d, ej = KS.includes(pv) ? pv : KS[0], v = V[ej];
  const mide = (mt: Ajustes["mt"]) => { if (D.mt !== mt) pon({ mt, ...(D.m === "" ? { m: d.cfg.m } : {}), ...(D.pc === "" ? { pc: d.cfg.pc } : {}) }); };
  const paso = (k: "m" | "pc", i: string, t: string) => {
    const suma = (n: number) => pon({ [k]: Math.max(0, Math.min(k === "m" ? 1000 : 200, (+D[k] || 0) + n * (k === "pc" ? 5 : 1))) });
    return <span className="cf-st"><span className="st"><button type="button" data-mm="-1" data-w={k} aria-label={`Menos ${t}`} onClick={() => suma(-1)}>{DZ.menos}</button><input id={i} data-w={k} inputMode="numeric" value={D[k]} aria-label={`Margen en ${t}`} onFocus={(e) => e.target.select()} onChange={(e) => pon({ [k]: solo(e.target.value, 4) })} /><button type="button" data-mm="1" data-w={k} aria-label={`Más ${t}`} onClick={() => suma(1)}>{DZ.mas}</button></span>{t}</span>;
  };
  const pc = +D.pc || 0, g = D.mt === "u" ? KS.filter((c) => V[c].mi >= 1000) : [], q = D.mt === "p" ? KS.filter((c) => V[c].mi > 0 && (V[c].mi * pc) / 100 < 2) : [];
  const dos = <button type="button" data-us="" onClick={() => { mide("a"); foco("[data-mt=a]"); }}>Usar los dos</button>;
  const barra = () => {
    const t = tope(v.mi, D as Ajustes), mx = Math.max(t * 1.35, v.di * 1.08, v.mi * 1.5) || 1, h = Math.min(98.5, (v.di / mx) * 100);
    return <><div className="cf-t"><i className="lo" style={{ width: `${(v.mi / mx) * 100}%` }} /><i className="ne" style={{ width: `${Math.max(0, ((t - v.mi) / mx) * 100)}%` }} /><i className="ok" /><span className={"num" + (h > 75 ? " de" : h < 15 ? " iz" : "")} style={{ left: `${h}%` }}><b>Hay {fm(v.di)}</b></span></div>
      <ul className="cf-l"><li className="lo">{v.mi ? `Rojo hasta ${fm(v.mi - 1)}` : "Nunca rojo"}</li><li className="ne">{v.mi && t >= v.mi ? `Amarillo de ${fm(v.mi)} a ${fm(t)}` : "Sin amarillo"}</li><li className="ok">Verde desde {fm(v.mi ? t + 1 : 0)}</li></ul></>;
  };
  return <>
    <div className="cf-z" id="cfz">{([["lo", "Rojo", "Bajo el mínimo"], ["ne", "Amarillo", "Cerca del mínimo"], ["ok", "Verde", "Bien"]] as [Semaforo, string, string][]).map((x) => {
      const L = zona(x[0]);
      return <div key={x[0]} className={`cz ${x[0]}`}><div className="cz-p">{L.length ? <Mas L={L} n={L.length > 9 ? 8 : 9} /> : <small>Ninguno</small>}</div><b className="num">{L.length}</b><span>{x[1]}</span><small>{x[2]}</small></div>;
    })}</div>
    <div className="cf-k"><h3>¿Cuándo empieza el amarillo?</h3>
      <div className="cf-r"><div className="seg" role="group" aria-label="Cómo se mide">{([["u", "Por unidades"], ["p", "Por porcentaje"], ["a", "Los dos"]] as [Ajustes["mt"], string][]).map((x) => <button key={x[0]} type="button" data-mt={x[0]} aria-pressed={D.mt === x[0]} onClick={() => mide(x[0])}>{x[1]}</button>)}</div></div>
      <div className="cf-r cf-r2">{D.mt !== "p" && paso("m", "cfm", "unidades")}{D.mt === "a" && <span>o</span>}{D.mt !== "u" && paso("pc", "cfpc", "% del mínimo")}<span>{D.mt === "a" ? "El que sea mayor en cada producto" : "sobre el mínimo"}</span></div>
      <div id="cfw">{q.length > 0 ? <p className="fm-o">{DZ.alerta}<span>{pl(q.length, "producto tiene", "productos tienen")} un mínimo tan chico que {pc}% es 1 unidad o menos. Con los dos también avisan a tiempo.</span>{dos}</p> : g.length > 0 && <p className="fm-o">{DZ.alerta}<span>En {listado(g)} el mínimo es de miles, así que {pl(+D.m || 0, "unidad", "unidades")} casi no avisa. Usa los dos: unidades para los chicos y porcentaje para los grandes.</span>{dos}</p>}</div>
    </div>
    <div className="cf-k"><label className="cf-e"><h3>Así queda en</h3><select className="select" id="cfe" aria-label="Producto de ejemplo" value={ej} onChange={(e) => setPv(e.target.value)}>{KS.map((c) => <option key={c} value={c}>{c}, {V[c].d}</option>)}</select></label><div id="cfx1">{v && barra()}</div></div>
  </>;
}

// ───────────── Avisos por correo ─────────────

function Avisos({ d, D, pon, zona }: T) {
  const { toast, campana } = useUi(), [e, setE] = useState(""), i = useRef<HTMLInputElement>(null), di = D.fr === "diaria", n = activosDe(D).length, R = zona("lo"), A = D.am ? zona("ne") : [], L = [...R, ...A];
  const nom = (m: string) => { const u = m.split("@")[0]; return d.personas.find((x) => x.m === m)?.n ?? u.charAt(0).toUpperCase() + u.slice(1); };
  const agrega = () => {
    const v = i.current!.value.trim().toLowerCase(), m = !v ? "Escribe el correo." : !MAIL.test(v) ? "Ese correo no está completo." : D.ml.some((x) => x.m === v) ? "Ese correo ya está en la lista." : "";
    setE(m);
    if (!m) { pon({ ml: [...D.ml, { m: v, on: true }] }); i.current!.value = ""; }
    i.current!.focus();
  };
  const llevan = `${pl(R.length, "producto en rojo", "productos en rojo")}${A.length ? ` y ${A.length} en amarillo` : ""}.`;
  return <>
    <div className="cf-k"><h3>¿Quién lo recibe?</h3>
      <ul className="cf-m" id="cfml">{D.ml.map((m, j) => (
        <li key={m.m} className={m.on ? "" : "no"}><label className="cf-s"><input type="checkbox" role="switch" data-ma={j} checked={m.on} aria-label={`Enviar a ${m.m}`} onChange={(x) => pon({ ml: D.ml.map((y) => (y === m ? { ...m, on: x.target.checked } : y)) })} /></label><span className="avatar" aria-hidden="true">{iniciales(nom(m.m))}</span><span><b>{nom(m.m)}</b><small>{m.m}</small></span>
          <button type="button" className="rv-i" data-mq={j} aria-label={`Quitar ${m.m}`} onClick={() => { pon({ ml: D.ml.filter((y) => y !== m) }); foco("#cfam"); toast(`${m.m} ya no está en la lista`); }}>{DZ.quitar}Quitar</button></li>
      ))}</ul>
      <form className="cf-a" id="cfaf" noValidate onSubmit={(x) => { x.preventDefault(); agrega(); }}><input ref={i} className="input" id="cfam" type="email" maxLength={120} placeholder="Agrega un correo, ej: ventas@dmc.cl" aria-label="Correo nuevo" autoComplete="off" aria-describedby="cfae" onChange={() => setE("")} /><button type="submit" className="btn sec">{DZ.mas}Agregar</button></form><p className="pa-e" id="cfae" role="alert">{e}</p>
    </div>
    <div className="cf-k"><h3>¿Cuándo se envía?</h3>
      <div className="pf-2">{([["diaria", "calen", "Una vez al día", "Un solo correo con todo"], ["inmediata", "rayo", "Apenas pase", "Un correo con lo que bajó en ese momento"]] as [string, Icono, string, string][]).map((x) => <button key={x[0]} type="button" data-fr={x[0]} aria-pressed={di === (x[0] === "diaria")} onClick={() => pon({ fr: x[0] })}>{DZ[x[1]]}<span><b>{x[2]}</b><small>{x[3]}</small></span></button>)}</div>
      <label className="cf-h" id="cfhw" hidden={!di}><span>Hora</span><input className="input num" type="time" id="cfh" value={D.h} onChange={(x) => pon({ h: x.target.value })} /></label>
      <label className="cf-s"><input type="checkbox" role="switch" id="cfam2" checked={D.am} onChange={(x) => pon({ am: x.target.checked })} /><span><b>Incluir también los amarillos</b><small>Los que están cerca del mínimo</small></span></label>
    </div>
    <div className={"cf-n" + (n ? "" : " mal")} id="cfn" aria-live="polite">{n ? DZ.enviar : DZ.alerta}<div>
      <b>{!n ? "Nadie va a recibir los avisos" : di ? `El próximo sale ${d.correoHoy ? "mañana" : "hoy"}${D.h ? ` a las ${D.h}` : ""}, a ${pl(n, "persona", "personas")}` : `Saldrá apenas baje un producto, a ${pl(n, "persona", "personas")}`}</b>
      <span>{!n ? "Activa al menos un correo." : di ? `Con lo de hoy llevaría ${llevan}` : `Hoy ya están así: ${llevan}`}</span>
      {n > 0 && <p><Mas L={L} n={10} /></p>}
    </div></div>
    <button type="button" className="cf-cam" data-cam="" onClick={() => campana(true)}>{DZ.campana}<span><b>Los avisos de tu campana van aparte</b><small>Elige qué te avisa a ti dentro del sistema</small></span>{DZ.flecha}</button>
  </>;
}

// ───────────── Texto del correo ─────────────

const Prods = ({ L, quita }: { L: string[]; quita?: (c: string) => void }) => <>{L.slice(0, TOPE_CORREO).map((c) => <span key={c} className="cf-pc"><Ft c={c} /><b>{c}</b>{quita && <button type="button" data-zx={c} aria-label={`Quitar ${c} del correo`} onClick={() => quita(c)}>{DZ.x}</button>}</span>)}{L.length > TOPE_CORREO && <em>y {L.length - TOPE_CORREO} más</em>}</>;
function Correo({ d, D, pon, zona }: T) {
  const { toast } = useUi(), [PZ, setPZ] = useRecordado<string[] | null>("cfg.elegidos", null), ul = useRef<"cfas" | "cfcu" | null>(null), as = useRef<HTMLInputElement>(null), cu = useRef<HTMLTextAreaElement>(null), [ab, setAb] = useState(false), [ocupado, empezar] = useTransition();
  const { V, KS } = d, lo = zona("lo"), ne = zona("ne"), hoy = [...lo, ...(D.am ? ne : [])], L = PZ ? PZ.filter((c) => KS.includes(c)) : hoy, para = activosDe(D), m = malas(`${D.as} ${D.cu}`);
  // Inserta el dato donde estaba el cursor; la tabla siempre va en el mensaje.
  const inserta = (k: string) => {
    const tabla = k === "tabla_productos", enAs = ul.current === "cfas" && !tabla, t = (enAs ? as.current : cu.current)!, w = `{${k}}`, fin = tabla && ul.current !== "cfcu", s = fin ? t.value.length : t.selectionStart ?? 0, z = fin ? s : t.selectionEnd ?? s;
    pon({ [enAs ? "as" : "cu"]: t.value.slice(0, s) + w + t.value.slice(z) });
    requestAnimationFrame(() => { t.focus({ preventScroll: true }); t.setSelectionRange(s + w.length, s + w.length); });
  };
  const listo = (todos: boolean): boolean => {
    const x = !L.length ? "Elige al menos un producto" : !D.as.trim() ? "Escribe el asunto" : !D.cu.trim() ? "Escribe el mensaje" : m.length ? `No existe el dato ${m[0]}` : todos && !para.length ? "Nadie recibe los avisos. Activa un correo en Avisos por correo" : "";
    if (x) toast(x);
    return !x;
  };
  const envia = (prueba: boolean) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await enviarAvisoAction({ as: D.as, cu: D.cu, cs: L, para, prueba });
      setAb(false);
      toast(!r.ok ? r.error : prueba ? `Prueba enviada a ${d.cuenta.m} con ${pl(L.length, "producto", "productos")}` : `Aviso enviado a ${pl(para.length, "persona", "personas")}`);
      if (!prueba) foco("[data-ev2]");
    });
  };
  const tabla = <>
    <table><thead><tr><th>Producto</th><th className="r">Hay</th><th className="r">Mínimo</th></tr></thead><tbody>{L.slice(0, TOPE_CORREO).map((c) => <tr key={c}><td><span className="cf-tp"><Ft c={c} /><span><b>{c}</b> {V[c].d}</span></span></td><td className={`r num ${sema(V[c], D as Ajustes)}`}>{fm(V[c].di)}</td><td className="r num">{fm(V[c].mi)}</td></tr>)}</tbody></table>
    {L.length > TOPE_CORREO && <p>Y {L.length - TOPE_CORREO} más en Stock crítico.</p>}
  </>;
  const renglones = (t: string) => t.split("\n").map((x, i) => <Fragment key={i}>{i > 0 && <br />}{x}</Fragment>);
  const parrafo = (p: ReturnType<typeof mensaje>[number], i: number) => {
    const G: ReactNode[][] = [[]];
    p.forEach((x, j) => { if ("tabla" in x) G.push([]); else G[G.length - 1].push("t" in x ? <Fragment key={j}>{renglones(x.t)}</Fragment> : <mark key={j} className={x.mal ? "mal" : undefined}>{x.v}</mark>); });
    return <Fragment key={i}>{G.map((x, j) => <Fragment key={j}>{j > 0 && tabla}<p>{x}</p></Fragment>)}</Fragment>;
  };
  const zonas: ["lo" | "ne", string[], string][] = [["lo", lo, "en rojo"], ["ne", [...lo, ...ne], "en rojo y amarillo"]];
  return <div className="cf-2">
    <div>
      <div className="cf-v"><h3>Agrega un dato</h3><p>Si van varios productos, el párrafo que usa sus datos se repite por cada uno.</p><div className="d-chips">{DATOS.map((v) => <button key={v[0]} type="button" className="d-chip" data-vr={v[0]} onClick={() => inserta(v[0])}>{DZ.mas}<span>{v[1]}</span></button>)}</div></div>
      <label className="field"><span>Asunto</span><input ref={as} className="input" id="cfas" value={D.as} maxLength={200} autoComplete="off" onFocus={() => { ul.current = "cfas"; }} onChange={(e) => pon({ as: e.target.value })} /></label>
      <label className="field"><span>Mensaje</span><textarea ref={cu} className="input" id="cfcu" rows={13} maxLength={5000} spellCheck value={D.cu} onFocus={() => { ul.current = "cfcu"; }} onChange={(e) => pon({ cu: e.target.value })} /></label>
      <p className="pa-e" id="cfce" role="alert">{!D.as.trim() ? "Escribe el asunto." : !D.cu.trim() ? "Escribe el mensaje." : m.length ? `No existe el dato ${m[0]}. Usa los botones de arriba.` : ""}</p>
      <button type="button" className="rv-i" data-or="" onClick={() => { pon(ORIGINAL); foco("#cfas"); }}>{DZ.rehacer}Volver al texto original</button>
    </div>
    <div className="cf-pv"><h3>¿Qué productos van?</h3>
      <div className="cf-pz" id="cfpz">{L.length ? <Prods L={L} quita={(c) => { const N = L.filter((x) => x !== c); setPZ(N); foco(N.length ? "[data-zx]" : "#cfpp"); }} /> : <p className="cf-x">Elige al menos un producto.</p>}</div>
      <select className="select" id="cfpp" aria-label="Agregar un producto al correo" value="" onChange={(e) => { if (e.target.value) { setPZ([...L, e.target.value]); e.target.focus({ preventScroll: true }); } }}><option value="">Agregar producto</option>{KS.filter((c) => !L.includes(c)).map((c) => <option key={c} value={c}>{c}, {V[c].d}</option>)}</select>
      <div className="cf-pq">{zonas.map(([k, Z, t]) => <button key={k} type="button" data-pz={k} hidden={!Z.length || (k === "ne" && !ne.length)} aria-pressed={Z.length === L.length && Z.every((c) => L.includes(c))} onClick={() => setPZ(Z)}>{Z.length === 1 ? "El que está " : `Los ${Z.length} `}{t}</button>)}</div>
      <h3>Así llega</h3>
      <article className="cf-w" id="cfpw" aria-live="off"><header><span className="cf-lg">DMC</span><div><b>{asunto(D.as, L, d) || "Sin asunto"}</b><small>De alertas@dmc.cl para {para.length ? para.slice(0, 2).join(", ") + (para.length > 2 ? ` y ${para.length - 2} más` : "") : "nadie"}</small></div></header><div className="cf-bd">{L.length ? mensaje(D.cu, L, d).map(parrafo) : <p className="cf-x">Elige un producto para ver el correo.</p>}</div></article>
      <div className="cf-pe"><button type="button" className="btn sec" data-pr="" onClick={() => { if (listo(false)) envia(true); }}>{DZ.ojo}Enviarme una prueba</button><button type="button" className="btn pri" data-ev2="" onClick={() => { if (listo(true)) setAb(true); }}>{DZ.enviar}<span>{para.length ? `Enviar ahora a ${pl(para.length, "persona", "personas")}` : "Enviar ahora"}</span></button></div>
    </div>
    <Dialogo fuera className="pa-d fm-dg cfu" id="cfu" aria-labelledby="cfut" abierto={ab} cerrar={() => setAb(false)} foco="[type=submit]">
      <form onSubmit={(e) => { e.preventDefault(); envia(false); }}>
        <h2 id="cfut">Enviar el aviso ahora</h2><p>Va un solo correo con {pl(L.length, "producto", "productos")}.</p><p className="cf-pz"><Prods L={L} /></p>
        <ul className="cf-de">{para.slice(0, 15).map((x) => <li key={x}>{DZ.correo}{x}</li>)}{para.length > 15 && <li>y {para.length - 15} más</li>}</ul>
        <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={() => setAb(false)}>Volver</button><button type="submit" className="btn pri">{DZ.enviar}Enviar</button></div>
      </form>
    </Dialogo>
  </div>;
}

// ───────────── Reservas ─────────────

function Reservas({ d, D, pon }: T) {
  const n = +D.di || 0, ok = n >= 1 && n <= 365, H = d.hoy, f = new Date(utc(masDias(H, n))), dia = `${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`, a = utc(H) - ((new Date(utc(H)).getUTCDay() + 6) % 7) * 864e5, w = Math.min(8, Math.ceil((n + 5) / 7));
  const suma = (x: number) => pon({ di: Math.max(1, Math.min(365, n + x)) });
  return <>
    <div className="cf-k"><h3>¿Cuántos días dura una reserva?</h3>
      <div className="cf-r"><div className="st"><button type="button" data-dd="-1" aria-label="Un día menos" onClick={() => suma(-1)}>{DZ.menos}</button><input id="cfd" inputMode="numeric" value={D.di} aria-label="Días que dura una reserva" onFocus={(e) => e.target.select()} onChange={(e) => pon({ di: solo(e.target.value, 3) })} /><button type="button" data-dd="1" aria-label="Un día más" onClick={() => suma(1)}>{DZ.mas}</button></div><span>días desde que se aprueba la cotización</span></div>
      <div className="pf-sg">{[7, 15, 30, 45].map((x) => <button key={x} type="button" data-dn={x} onClick={() => pon({ di: x })}>{x} días</button>)}</div>
    </div>
    <div className="cf-k"><h3 id="cfdt">{ok ? `Si se aprueba hoy, vence el ${SEMANA[f.getUTCDay()].toLowerCase()} ${dia}` : "Escribe entre 1 y 365 días"}</h3>
      <div className="cf-cl" id="cfdl" aria-hidden="true">{ok && <>{["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map((x) => <b key={x}>{x}</b>)}{Array.from({ length: w * 7 }, (_, i) => { const x = isoDe(a + i * 864e5), k = dias(H, x); return <span key={x} className={k < 0 || k > n ? "" : k === 0 ? "on ini" : k === n ? "on fin" : "on"}>{+x.slice(8)}</span>; })}{n > w * 7 - 5 && <em>y sigue hasta el {dia} de {f.getUTCFullYear()}</em>}</>}</div>
      <p className="cf-x">Las que ya están reservadas conservan su fecha.</p>
    </div>
  </>;
}

// ───────────── Motivos ─────────────

const IM: Record<string, Icono> = { "Préstamo a técnico": "m_tec", Garantía: "m_gar", Reposición: "m_rep", "Uso interno": "m_int", Otro: "m_otro", "Conteo físico": "contar", Merma: "e_malo", "Error de digitación": "lapiz" };
const GRUPOS: ["ms" | "ma", Icono, string, string][] = [["ms", "saca", "Al sacar sin cotización", "Salen como botones en Salida manual"], ["ma", "ajuste", "Al ajustar un conteo", "Se eligen cuando un producto no calza"]];
function Motivos({ d, D, pon }: T) {
  const { toast } = useUi(), [E, setE] = useState({ ms: "", ma: "" }), refs = useRef<Record<string, HTMLInputElement | null>>({});
  const usos = (k: "ms" | "ma", m: string) => d.movs.filter((r) => r.t === (k === "ms" ? "SALIDA MANUAL" : "AJUSTE CONTEO") && (r.m === m || r.m.startsWith(`${m}: `))).length;
  const agrega = (k: "ms" | "ma") => {
    const i = refs.current[k]!, v = i.value.trim(), e = errorMotivo(v, D[k]);
    setE({ ...E, [k]: e });
    if (!e) { const L = [...D[k]], o = L.indexOf("Otro"); L.splice(o < 0 ? L.length : o, 0, v.charAt(0).toUpperCase() + v.slice(1)); pon({ [k]: L }); i.value = ""; }
    i.focus();
  };
  return <>{GRUPOS.map(([k, ic, t, s]) => (
    <div key={k} className="cf-k"><h3>{DZ[ic]}{t}</h3><p className="cf-x">{s}</p>
      <ul className="cf-o" data-l={k}>{D[k].map((m) => { const n = usos(k, m); return <li key={m}>{Object.hasOwn(IM, m) ? DZ[IM[m]] : DZ.etiqueta}<span><b>{m}</b><small>{n ? `Usado ${pl(n, "vez", "veces")} este mes` : "Sin uso este mes"}</small></span>{m === "Otro" && k === "ms" ? <small className="fx">Siempre está</small> : <button type="button" className="rv-i" data-mx={m} aria-label={`Quitar ${m}`} onClick={() => { if (D[k].length < 2) { toast("Tiene que quedar al menos un motivo"); return; } pon({ [k]: D[k].filter((x) => x !== m) }); refs.current[k]?.focus({ preventScroll: true }); }}>{DZ.quitar}Quitar</button>}</li>; })}</ul>
      <form className="cf-a" data-fm={k} noValidate onSubmit={(e) => { e.preventDefault(); agrega(k); }}><input ref={(x) => { refs.current[k] = x; }} className="input" placeholder="Agrega un motivo" aria-label={`Motivo nuevo: ${t}`} maxLength={60} autoComplete="off" /><button type="submit" className="btn sec">{DZ.mas}Agregar</button></form><p className="pa-e" role="alert">{E[k]}</p>
    </div>
  ))}</>;
}
