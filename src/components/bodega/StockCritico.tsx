"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { anotarSeguimientoAction, avisarPorCorreoAction, cambiarMinimoAction } from "@/actions/bodega";
import { hace, historial, pedir, queHacer, ultimoCorreo } from "@/lib/bodega/critico";
import { deFamilias } from "@/lib/bodega/opciones";
import type { Stock } from "@/lib/bodega/stock";
import { clave, dmy, fm, norm } from "@/lib/bodega/util";
import { useDatos, useMemoria, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Dialogo } from "./Dialogo";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft } from "./piezas";

const HECHO = ["Ya se pidió al proveedor", "Se está cotizando", "No se va a reponer", "Otro"];
const GRUPOS = [["lo", "Bajo el mínimo"], ["ne", "Cerca del mínimo"], ["ok", "Ya no están críticos"]] as const;
const falta = (v: Stock) => { const n = v.mi - v.di; return n > 0 ? (n === 1 ? "Falta 1" : `Faltan ${fm(n)}`) : v.e === "ne" ? "Cerca del mínimo" : "Bien"; };

/** Lo que hay, lo que viene y dónde está el mínimo. */
function Regla({ v }: { v: Stock }) {
  const T = Math.max(v.di + v.tr, v.mi * 1.25) || 1, p = (n: number) => `${(n / T) * 100}%`;
  return (
    <div className="sc-g">
      <div className="sc-b" aria-hidden="true"><i className="h" style={{ width: p(v.di) }} />{v.tr > 0 && <i className="t" style={{ width: p(v.tr) }} />}<u style={{ left: p(v.mi) }} /></div>
      <p className="num"><span className="h">Hay {fm(v.di)}</span>{v.tr ? <span className="t">{v.tr === 1 ? "Viene" : "Vienen"} {fm(v.tr)}</span> : <span>No viene nada</span>}<span className="mnm">Mínimo {fm(v.mi)}</span></p>
    </div>
  );
}
function consejo(v: Stock): [string, ReactNode, string, string] {
  const n = pedir(v), q = v.di + v.tr, k = queHacer(v), r = `${fm(v.re)}${v.re === 1 ? " está reservado" : " están reservados"}`, m = v.di - v.mi;
  if (k === "pe") return ["no", DZ.pedir, `Pedir ${fm(n)}${v.tr ? " más" : ""}`, v.re ? (v.tr ? `Quedará en ${fm(q)}, pero ${r}` : `Hay ${fm(v.di)} y ${r}`) : v.tr ? "Con lo que viene no llega al mínimo" : "No viene reposición"];
  if (k === "es") return ["ok", DZ.camion, "Esperar lo que viene", `Quedará en ${fm(q)}${v.re ? `, con ${fm(v.re)} reservados` : ", sobre el mínimo"}`];
  return ["me", DZ.ojo, "Vigilar", m === 0 ? "Está justo en el mínimo" : `Le ${m === 1 ? "queda 1" : `quedan ${fm(m)}`} antes de llegar al mínimo`];
}

export function StockCritico() {
  const D = useDatos(), mem = useMemoria(), { toast, movs } = useUi(), V = D.V, X = D.critico, [v, set] = useRecordado("critico", SIN_FILTRO), s = norm(v.s.trim()), k = clave(v.s), f = v.f;
  const caja = useRef<HTMLDivElement>(null), lista = useRef<HTMLDivElement>(null), [op, setOp] = useState(""), [ocupado, empezar] = useTransition();
  const [dl, setDl] = useState<{ q: "nota" | "min"; c: string; on: boolean; n: number }>({ q: "nota", c: "", on: false, n: 0 }), [e0, setE] = useState(HECHO[0]), [tx, setTx] = useState(""), [mi, setMi] = useState(""), [err, setErr] = useState("");
  // Los que estaban críticos al entrar siguen a la vista aunque se arreglen.
  const [ini] = useState(() => {
    const y = new Set([...((mem.current.get("critico.ini") as Set<string>) ?? []), ...D.KS.filter((c) => V[c].e !== "ok")]);
    return y;
  });
  const vis = (s: string, k: string, f: Record<string, string>) => D.KS.filter((c) => {
    const x = V[c];
    return (x.e !== "ok" || ini.has(c)) && (!s || norm(`${c} ${x.d} ${x.f}`).includes(s) || (!!k && clave(c).includes(k))) && (!f.es || x.e === f.es) && (!f.qh || (x.e !== "ok" && queHacer(x) === f.qh)) &&
      (!f.fa || x.f === f.fa) && (!f.se || (f.se === "si") === !!X.sg[c]);
  }).sort((a, b) => V[a].di / V[a].mi - V[b].di / V[b].mi);
  const A = vis(s, k, f), G = GRUPOS.map(([e, t]) => ({ e, t, L: A.filter((c) => V[c].e === e) })).filter((g) => g.L.length), L = G.flatMap((g) => g.L), pg = usePaginas(L.length, JSON.stringify(v));
  const csv = (Y: string[]) => Y.map((c) => {
    const x = V[c], g = X.sg[c];
    return [c, x.d, x.f, { lo: "Bajo el mínimo", ne: "Cerca del mínimo", ok: "Bien" }[x.e], x.di, x.mi, Math.max(0, x.mi - x.di), x.tr, x.re, pedir(x), x.ul && dmy(x.ul), ultimoCorreo(c, X), g ? g.e + (g.n ? `: ${g.n}` : "") : "", g?.a ?? "", g?.w ?? ""];
  });
  const foco = (c: string, x: string) => enfoca(() => caja.current?.querySelector<HTMLElement>(`[data-c="${c}"] ${x}`));
  const abre = (c: string) => {
    const o = op === c;
    setOp(o ? "" : c);
    requestAnimationFrame(() => {
      const r = caja.current?.querySelector(`[data-c="${c}"]`)?.getBoundingClientRect();
      if (!o && r && r.top < 76) window.scrollBy(0, r.top - 84);
    });
  };
  const dialogo = (q: "nota" | "min", c: string) => { setE(HECHO[0]); setTx(""); setErr(""); setMi(fm(V[c].mi)); setDl((x) => ({ q, c, on: true, n: x.n + 1 })); };
  const cierra = () => setDl((x) => ({ ...x, on: false }));
  const correo = (c: string) => empezar(async () => {
    const r = await avisarPorCorreoAction({ c });
    toast(r.ok ? `Aviso de ${c} enviado. Quedó en el historial` : r.error);
    foco(c, "[data-a=mail]");
  });
  const envia = (ev: React.FormEvent) => {
    ev.preventDefault();
    const { q, c } = dl, t = tx.trim(), n = +mi.replace(/\D/g, "");
    if (q === "nota" ? e0 === "Otro" && !t : false) { setErr("Cuenta qué se hizo."); return; }
    if (q === "min") {
      if (!n) { setErr("Escribe un número mayor que cero."); return; }
      if (n === V[c].mi) { setErr("Es el mismo mínimo de ahora."); return; }
      if (!t) { document.getElementById("sci")?.focus(); setErr("Escribe el motivo del cambio."); return; }
    }
    if (ocupado) return;
    empezar(async () => {
      const r = q === "nota" ? await anotarSeguimientoAction({ c, e: e0, n: t }) : await cambiarMinimoAction({ c, n, m: t });
      if (!r.ok) { setErr(r.error); return; }
      cierra(); toast(q === "nota" ? `Anotado en el historial de ${c}` : `El mínimo de ${c} ahora es ${fm(n)}`); foco(c, `[data-a=${q}]`);
    });
  };

  const detalle = (c: string) => {
    const x = V[c], n = pedir(x), q = x.di + x.tr;
    return (
      <div className="ra-d sc-d">
        <div><h3>Qué ha pasado</h3><ol className="ra-h">{historial(c, D).map((h, i) => (
          <li key={i} className={h.c ? "cr" : h.s ? "av" : ""}>{h.a ? <><b>{h.a}</b> {h.t}</> : <b>{h.t}</b>}{h.q && <> <b className={`num ${h.q.startsWith("−") ? "neg" : "pos"}`}>{h.q}</b></>}<time className="num">{h.w}</time>{h.c && <em>Aquí bajó del mínimo</em>}{h.d && <p>{h.d}</p>}</li>
        ))}</ol></div>
        <div className="ra-f">
          <h3>La cuenta</h3>
          <dl className="sc-c num">
            <div><dt>Hay en bodega</dt><dd>{fm(x.di)}</dd></div><div><dt>Viene en camino</dt><dd>+ {fm(x.tr)}</dd></div><div><dt>Reservado para cotizaciones</dt><dd>− {fm(x.re)}</dd></div>
            <div className="t"><dt>Quedarían libres</dt><dd>{fm(q - x.re).replace("-", "−")}</dd></div><div><dt>Mínimo</dt><dd>{fm(x.mi)}</dd></div>
          </dl>
          <p className={`sc-v ${n ? "no" : "ok"}`}>{n ? `Faltan ${fm(n)} para cumplir lo reservado y quedar en el mínimo.` : "Alcanza para lo reservado y queda sobre el mínimo."}</p>
          <div className="sc-k">
            <button type="button" className="btn pri" data-a="nota" onClick={() => dialogo("nota", c)}>{DZ.nota}Anotar qué se hizo</button><button type="button" className="btn sec" data-a="min" onClick={() => dialogo("min", c)}>{DZ.nivel}Cambiar mínimo</button>
            <button type="button" className="btn sec" data-a="mail" onClick={() => correo(c)}>{DZ.correo}Avisar por correo</button><button type="button" className="btn sec" data-mv={c} onClick={() => movs(c)}>{DZ.movs}Movimientos</button>
          </div>
        </div>
      </div>
    );
  };
  const fila = (c: string) => {
    const x = V[c], o = op === c, h = consejo(x), g = X.sg[c], w = ultimoCorreo(c, X);
    return (
      <li key={c} className={pg.cl(L.indexOf(c), `sc-r ${x.e}${o ? " op" : ""}`)} data-c={c}>
        <div className="iv-r">
          <div className="iv-b"><Ft c={c} /></div>
          <div className="iv-n"><Link href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><b>{c}</b><span>{x.d}</span></Link><small className="es">{falta(x)}</small></div>
          <Regla v={x} />
          <div className={`rs sc-h ${h[0]}`}>{h[1]}<span>{h[2]}<small>{h[3]}</small></span></div>
          <div className="sc-a">{g ? <><b>{g.e}</b><span>{g.a}, {hace(g.w, D.hoy)}</span></> : w ? <><b>Avisado {hace(w, D.hoy)}</b><span>por correo</span></> : <><b>Sin avisar todavía</b><span>{D.cfg.fr === "diaria" ? `se avisa a las ${D.cfg.h}` : "se avisa apenas baje"}</span></>}</div>
          <button type="button" className="rx-ab sc-t" data-a="op" aria-expanded={o} onClick={() => abre(c)}>{o ? "Cerrar" : "Historial"}{DZ.abajo}</button>
        </div>
        {o && detalle(c)}
      </li>
    );
  };
  const x = V[dl.c];
  return (
    <div className="dp cq iv sc" id="sc" ref={caja}>
      <div className="page-head">
        <div><p className="eyebrow">Control<i>/</i>Stock crítico</p><h1>Stock crítico</h1><p className="sub">Qué se está acabando, si lo que viene alcanza y qué se ha hecho.</p></div>
        <div className="actions"><Csv id="stock-critico" nombre="stock-critico" unidad="productos" titulos={["Código", "Descripción", "Familia", "Estado", "Hay", "Mínimo", "Faltan", "En tránsito", "Reservado", "Hay que pedir", "Último ingreso", "Último aviso por correo", "Seguimiento", "Persona", "Fecha seguimiento"]} todo={() => csv(vis("", "", {}))} filtrado={() => csv(L)} /></div>
      </div>
      <Filtros id="kq" ph="Busca por código o descripción" valor={v} cambia={set} campos={[
        { k: "es", t: "Estado", o: [["", "Todos"], ["lo", "Bajo el mínimo"], ["ne", "Cerca del mínimo"]] },
        { k: "qh", t: "Qué hacer", o: [["", "Todos"], ["pe", "Hay que pedir"], ["es", "Esperar lo que viene"], ["vi", "Vigilar"]] },
        { k: "fa", t: "Familia", o: deFamilias(D) },
        { k: "se", t: "Seguimiento", o: [["", "Todos"], ["no", "Sin seguimiento"], ["si", "Con seguimiento"]] },
      ]} />
      <div id="scl" ref={lista}>{G.map((g) => <section key={g.e} className={g.L.every((c) => pg.oculto(L.indexOf(c))) ? "pgx" : undefined}><h2>{g.t} <span className="num">{g.L.length}</span></h2><ul className="iv-l">{g.L.map(fila)}</ul></section>)}</div>
      <Paginas pg={pg} lista={lista} />
      <p className="d-none" id="scn" role="status" hidden={L.length > 0}>Ningún producto calza con lo que buscas.</p>
      <Dialogo fuera className="pa-d" id="scd" aria-labelledby="scdt" abierto={dl.on} cerrar={cierra} foco={dl.q === "min" ? "#scm" : "input"}>
        {x && <form key={dl.n} method="dialog" noValidate onSubmit={envia}>
          <h2 id="scdt">{dl.q === "nota" ? `Qué se hizo con ${dl.c}` : `Cambiar el mínimo de ${dl.c}`}</h2>
          {dl.q === "nota" ? <>
            <div className="rv-o" role="radiogroup" aria-label="Qué se hizo">{HECHO.map((t) => <label key={t}><input type="radio" name="sco" value={t} checked={e0 === t} onChange={() => setE(t)} /><span><b>{t}</b></span></label>)}</div>
            <label className="field"><span>Detalle</span><input className="input" id="sci" maxLength={200} placeholder="Ej: orden 7790, llega en enero" autoComplete="off" aria-describedby="sce" value={tx} onChange={(e) => setTx(e.target.value)} /></label>
          </> : <>
            <p>Hoy es {fm(x.mi)} y hay {fm(x.di)} en bodega.</p>
            <label className="field"><span>Nuevo mínimo</span><input className="input num" id="scm" inputMode="numeric" autoComplete="off" value={mi} onFocus={(e) => e.target.select()} onChange={(e) => setMi(e.target.value)} /></label>
            <label className="field"><span>Motivo</span><input className="input" id="sci" maxLength={200} placeholder="Ej: se vende menos que antes" autoComplete="off" aria-describedby="sce" value={tx} onChange={(e) => setTx(e.target.value)} /></label>
          </>}
          <p className="pa-e" id="sce" role="alert">{err}</p>
          <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{dl.q === "nota" ? <>{DZ.nota}Guardar</> : <>{DZ.nivel}Cambiar mínimo</>}</button></div>
        </form>}
      </Dialogo>
    </div>
  );
}
