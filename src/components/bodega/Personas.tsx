"use client";

import { useEffect, useRef, useState, useTransition, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { activarPersonaAction, claveNuevaAction, eliminarRolAction, guardarPersonaAction, guardarRolAction } from "@/actions/bodega";
import { erroresPersona, errorRol, limpia, PM, puedeQue, usuarioDe, type ErrPersona, type FormPersona } from "@/lib/bodega/personas";
import { listado } from "@/lib/bodega/productos";
import type { Persona, Rol } from "@/lib/bodega/tipos";
import { norm, pl } from "@/lib/bodega/util";
import { useDatos, useUi } from "./contexto";
import { Dialogo } from "./Dialogo";
import { enfoca } from "./foco";
import { conCursor } from "./Formulario";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Cara } from "./piezas";

/** Lo que muestra la ventana. */
type Vista = { k: "persona"; u?: Persona; n?: string } | { k: "apaga"; u: Persona } | { k: "clave"; n: string; u: string; clave: string; nueva: boolean } | { k: "rol"; r?: Rol };
type Hacer = <R extends { ok: true } | { ok: false; error: string }>(f: () => Promise<R>, listo: (r: Extract<R, { ok: true }>) => void) => void;
type P = { cierra: () => void; hacer: Hacer; ver: (v: Vista) => void };
const foco = (s: string) => enfoca(() => document.querySelector<HTMLElement>(`#cf ${s}`), { preventScroll: true });
const dePersona = (u: string) => foco(`[data-pe="${CSS.escape(u)}"]`);
/** Al cambiar lo que muestra la ventana, el foco va a su primer paso. */
const useFoco = (s: string) => useEffect(() => { enfoca(() => document.querySelector<HTMLElement>(`#cfu ${s}`)); }, [s]);

export function Personas() {
  const d = useDatos(), { toast } = useUi(), US = d.personas, RO = d.roles, [v, setV] = useState<{ v: Vista; x: number; on: boolean }>({ v: { k: "persona" }, x: 0, on: false }), [q, setQ] = useState(""), [ocupado, empezar] = useTransition(), ul = useRef<HTMLUListElement>(null);
  const ver = (n: Vista) => setV((o) => ({ v: n, x: o.x + 1, on: true })), cierra = () => setV((o) => ({ ...o, on: false }));
  const hacer: Hacer = (f, listo) => { if (!ocupado) empezar(async () => { const r = await f(); if (r.ok) listo(r as never); else toast(r.error); }); };
  // Nombres que aparecen moviendo stock y no tienen usuario.
  const N = new Map<string, number>();
  for (const m of d.movs) if (m.u) N.set(m.u, (N.get(m.u) ?? 0) + 1);
  const sin = [...N].find(([n]) => !US.some((u) => u.n === n || u.h?.includes(n)));
  const s = norm(q.trim()), L = US.filter((u) => !s || norm([u.n, u.m, u.u, u.r].join(" ")).includes(s)).sort((a, b) => +b.a - +a.a), pg = usePaginas(L.length, s), gente = (r: Rol) => US.filter((u) => u.r === r.n), p = { cierra, hacer, ver };
  return <>
    {sin && <p className="fm-o">{DZ.alerta}<span>{sin[0]} aparece en {pl(sin[1], "movimiento", "movimientos")} y no tiene usuario.</span><button type="button" data-pn={sin[0]} onClick={() => ver({ k: "persona", n: sin[0] })}>Crear usuario</button></p>}
    <div className="cf-k"><div className="cf-hd"><h3>{DZ.persona}Personas</h3><button type="button" className="btn pri" data-pn="" onClick={() => ver({ k: "persona" })}>{DZ.mas}Agregar persona</button></div>
      {US.length > 8 && <div className="search bd-q cf-q">{DZ.lupa}<input className="input" type="search" id="cfuq" placeholder="Busca por nombre, correo o rol" aria-label="Busca una persona" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <ul className="cf-us" id="cfus" ref={ul}>{L.map((u, j) => { const yo = u.u === d.yo.u; return (
        <li key={u.u} className={pg.cl(j, "cf-ur" + (u.a ? "" : " off"))}><Cara n={u.n} f={u.f} /><span><b>{u.n}{yo && <> <em>Tú</em></>}{!u.a && <> <em className="no">Inactiva</em></>}</b><small>{u.m}</small></span><span className="cf-ro"><b>{u.r}</b><small>Entra con {u.u}</small></span>
          {yo ? <Link className="rv-i" href="/mi-cuenta" prefetch={false}>{DZ.persona}Mi cuenta</Link> : <button type="button" className="rv-i" data-pe={u.u} aria-label={`Editar a ${u.n}`} onClick={() => ver({ k: "persona", u })}>{DZ.lapiz}Editar</button>}</li>
      ); })}</ul><Paginas pg={pg} lista={ul} />
      <p className="cf-x" id="cfun" hidden={L.length > 0}>Nadie calza con lo que buscas.</p>
    </div>
    <div className="cf-k"><div className="cf-hd"><h3>{DZ.candado}Roles</h3><button type="button" className="btn sec" data-rn="" onClick={() => ver({ k: "rol" })}>{DZ.mas}Agregar rol</button></div>
      <ul className="cf-u">{RO.map((r) => { const G = gente(r); return (
        <li key={r.n}><header><div><b>{r.n}</b><small>{G.length ? pl(G.length, "persona", "personas") : "Sin personas"}</small></div><span className="cf-ca">{G.slice(0, 3).map((u) => <Cara key={u.u} n={u.n} f={u.f} />)}{G.length > 3 && <em>+{G.length - 3}</em>}</span></header>
          <ul>{PM.map((x, i) => <li key={x[1]} className={r.p[i] ? "si" : ""}>{r.p[i] ? DZ.ck : DZ.x}<span><b>{x[1]}</b><small>{x[2]}</small></span><span className="sr">{r.p[i] ? "Puede" : "No puede"}</span></li>)}</ul>
          {r.fx ? <p>{DZ.candado}Siempre puede todo</p> : <button type="button" className="rv-i" data-rn={r.n} aria-label={`Editar el rol ${r.n}`} onClick={() => ver({ k: "rol", r })}>{DZ.lapiz}Editar</button>}</li>
      ); })}</ul>
    </div>
    <Dialogo fuera className="pa-d fm-dg cfu" id="cfu" aria-labelledby="cfut" abierto={v.on} cerrar={cierra}>
      {v.v.k === "persona" ? <Ficha key={v.x} {...p} u={v.v.u} n={v.v.n ?? ""} /> : v.v.k === "apaga" ? <Apaga key={v.x} {...p} u={v.v.u} /> : v.v.k === "clave" ? <Clave key={v.x} {...p} v={v.v} /> : <Roles key={v.x} {...p} r={v.v.r} G={v.v.r ? gente(v.v.r) : []} />}
    </Dialogo>
  </>;
}

const Campo = ({ k, t, e, ...x }: { k: string; t: string; e: string | undefined } & InputHTMLAttributes<HTMLInputElement>) => <div className="fm-f"><label className="field"><span>{t}</span><input className="input" id={`cu_${k}`} autoComplete="off" {...x} aria-describedby={`cue_${k}`} /></label><em id={`cue_${k}`} role="alert">{e}</em></div>;

function Ficha({ u, n, cierra, hacer, ver }: P & { u?: Persona; n: string }) {
  const d = useDatos(), { toast } = useUi(), el = useRef<HTMLFormElement>(null), [F, setF] = useState<FormPersona>(() => (u ? { n: u.n, m: u.m, u: u.u, r: u.r } : { n, m: "", u: usuarioDe(n), r: "" })), [mano, setMano] = useState(!!u), [ya, setYa] = useState(false);
  useFoco(n && !u ? "#cu_m" : "#cu_n");
  const E: ErrPersona = erroresPersona(F, u, d.personas), er = (k: keyof FormPersona) => (ya ? E[k] : undefined), mal = (k: keyof FormPersona) => (ya ? !!E[k] : undefined), r = d.roles.find((x) => x.n === F.r);
  const guarda = () => {
    setYa(true);
    const k = (["n", "m", "u", "r"] as const).find((x) => E[x]);
    if (k) { el.current?.querySelector<HTMLElement>(`#cu_${k}`)?.focus(); return; }
    hacer(() => guardarPersonaAction({ nuevo: !u, F }), (x) => {
      if (!u) { ver({ k: "clave", n: limpia(F.n), u: F.u, clave: x.clave ?? "", nueva: true }); return; }
      cierra();
      if (limpia(F.n) !== u.n || F.m.trim().toLowerCase() !== u.m || F.r !== u.r) toast("Cambios guardados");
      dePersona(u.u);
    });
  };
  const activa = () => u && hacer(() => activarPersonaAction({ u: u.u, on: true }), () => { cierra(); toast(`${u.n} puede entrar otra vez`); dePersona(u.u); });
  return (
    <form ref={el} noValidate onSubmit={(e) => { e.preventDefault(); guarda(); }}>
      <h2 id="cfut">{u ? `Editar a ${u.n}` : "Agregar persona"}</h2>
      <Campo k="n" t="Nombre y apellido" e={er("n")} aria-invalid={mal("n")} value={F.n} maxLength={80} placeholder="Ej: Marcela Soto" onChange={(e) => setF({ ...F, n: e.target.value, ...(mano ? {} : { u: usuarioDe(e.target.value) }) })} />
      <Campo k="m" t="Correo" e={er("m")} aria-invalid={mal("m")} value={F.m} type="email" maxLength={120} placeholder="Ej: msoto@dmc.cl" onChange={(e) => setF({ ...F, m: e.target.value })} />
      <Campo k="u" t="Usuario para entrar" e={er("u")} aria-invalid={mal("u")} value={F.u} maxLength={32} spellCheck={false} autoCapitalize="none" placeholder="Ej: msoto" readOnly={!!u} onChange={(e) => { const t = conCursor(e, (x) => x.toLowerCase().replace(/\s/g, "")); setMano(!!t); setF({ ...F, u: t }); }} />
      <div className="fm-f"><label className="field"><span>Rol</span><select className="select" id="cu_r" aria-describedby="cue_r" aria-invalid={mal("r")} value={F.r} onChange={(e) => setF({ ...F, r: e.target.value })}><option value="">Elige el rol</option>{d.roles.map((x) => <option key={x.n} value={x.n}>{x.n}</option>)}</select></label><em id="cue_r" role="alert">{er("r")}</em><small id="cu_p">{r && `${puedeQue(r.p)}.`}</small></div>
      {u && <div className="cf-ac"><button type="button" className="rv-i" data-pk="" onClick={() => hacer(() => claveNuevaAction({ u: u.u }), (x) => ver({ k: "clave", n: u.n, u: u.u, clave: x.clave, nueva: false }))}>{DZ.candado}Darle una clave nueva</button><button type="button" className="rv-i" data-po="" onClick={() => (u.a ? ver({ k: "apaga", u }) : activa())}>{DZ.apagar}{u.a ? "Desactivar" : "Activar"}</button></div>}
      <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{DZ.ck}{u ? "Guardar" : "Agregar"}</button></div>
    </form>
  );
}

/** La clave se ve una sola vez: el servidor solo guarda su huella. */
function Clave({ v, cierra }: P & { v: Extract<Vista, { k: "clave" }> }) {
  const { toast } = useUi(), dd = useRef<HTMLElement>(null);
  useFoco("[data-cc]");
  const copia = async () => {
    try { await navigator.clipboard.writeText(`Bodega DMC\nUsuario: ${v.u}\nClave temporal: ${v.clave}`); toast("Usuario y clave copiados"); } catch {
      const s = getSelection(), r = document.createRange();
      if (dd.current) { r.selectNodeContents(dd.current); s?.removeAllRanges(); s?.addRange(r); }
      toast("Selecciónala y cópiala con Ctrl + C");
    }
  };
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <h2 id="cfut">{v.nueva ? `${v.n} ya tiene usuario` : `Clave nueva para ${v.n}`}</h2><dl className="cf-cl2"><div><dt>Usuario</dt><dd>{v.u}</dd></div><div><dt>Clave temporal</dt><dd className="num" id="cfuk" ref={dd}>{v.clave}</dd></div></dl>
      <p>Cópiala ahora, no se vuelve a mostrar. Al entrar tendrá que cambiarla.</p>
      <div className="pa-a"><button type="button" className="btn sec" data-cc="" onClick={copia}>{DZ.copiar}Copiar</button><button type="button" className="btn pri" data-x="" onClick={cierra}>{DZ.ck}Listo</button></div>
    </form>
  );
}

function Apaga({ u, cierra, hacer }: P & { u: Persona }) {
  const d = useDatos(), { toast } = useUi(), B = d.bodegas.filter((b) => b.a && b.r === u.n).map((b) => b.n), c = d.cfg.ml.some((m) => m.m === u.m && m.on);
  useFoco("[type=submit]");
  return (
    <form onSubmit={(e) => { e.preventDefault(); hacer(() => activarPersonaAction({ u: u.u, on: false }), () => { cierra(); toast(`${u.n} quedó inactiva`); dePersona(u.u); }); }}>
      <h2 id="cfut">Desactivar a {u.n}</h2><p>No podrá entrar{c && " ni recibirá el correo de stock bajo"}. Lo que hizo se conserva y puedes activarla cuando quieras.</p>
      {B.length > 0 && <p className="fm-o">{DZ.alerta}<span>Está a cargo de {listado(B)}. Elige a otra persona en Maestros, Bodegas.</span></p>}
      <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{DZ.apagar}Desactivar</button></div>
    </form>
  );
}

function Roles({ r, G, cierra, hacer }: P & { r?: Rol; G: Persona[] }) {
  const d = useDatos(), { toast } = useUi(), el = useRef<HTMLFormElement>(null), [n, setN] = useState(r?.n ?? ""), [p, setP] = useState(r?.p ?? [false, false, false, false]), [e, setE] = useState<string>();
  useFoco("#cu_n");
  const guarda = () => {
    const m = errorRol(n, r?.n ?? "", d.roles), N = limpia(n);
    setE(m);
    if (m) { el.current?.querySelector<HTMLElement>("#cu_n")?.focus(); return; }
    hacer(() => guardarRolAction({ antes: r?.n ?? "", n, p }), () => {
      cierra();
      if (!r) toast(`${N} ya se puede elegir`); else if (N !== r.n || p.some((x, i) => x !== r.p[i])) toast("Rol guardado");
      foco(`[data-rn="${CSS.escape(N)}"]`);
    });
  };
  return (
    <form ref={el} noValidate onSubmit={(x) => { x.preventDefault(); guarda(); }}>
      <h2 id="cfut">{r ? `Editar ${r.n}` : "Agregar rol"}</h2><Campo k="n" t="Nombre del rol" e={e} aria-invalid={e === undefined ? undefined : !!e} value={n} maxLength={40} placeholder="Ej: Supervisor" onChange={(x) => { setN(x.target.value); setE(""); }} />
      <fieldset className="cf-pp"><legend>Qué puede hacer</legend>{PM.map((q, i) => <label key={q[1]} className="cf-s"><input type="checkbox" role="switch" data-pi={i} checked={p[i]} onChange={(x) => { const on = x.target.checked; setP((y) => y.map((z, j) => (j === i ? on : z))); }} /><span><b>{q[1]}</b><small>{q[2]}</small></span></label>)}</fieldset><p className="cf-x" id="cu_p">{p.some(Boolean) ? "" : "Sin nada activado, solo puede mirar."}</p>
      {G.length > 0 && <p className="fm-o">{DZ.alerta}<span>El cambio vale para {G.length === 1 ? G[0].n : `${G.length} personas`}.</span></p>}
      <div className="pa-a">{r && !G.length && <button type="button" className="rv-i" data-rx="" onClick={() => hacer(() => eliminarRolAction({ n: r.n }), () => { cierra(); toast(`${r.n} se eliminó`); foco('[data-rn=""]'); })}>{DZ.quitar}Eliminar</button>}<button type="button" className="btn sec" data-x="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{DZ.ck}{r ? "Guardar" : "Agregar"}</button></div>
    </form>
  );
}
