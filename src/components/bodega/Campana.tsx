"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { guardarPreferenciasAction, leerAvisosAction } from "@/actions/bodega";
import type { Aviso, Nivel } from "@/lib/bodega/tipos";
import { MESES } from "@/lib/bodega/util";
import { useDatos } from "./contexto";
import { Dialogo } from "./Dialogo";
import { Paginas, usePaginas } from "./Paginas";
import { IC } from "./piezas";

const CL = "dmc-bodega-notif";
type Pref = { mine: boolean; desk: boolean; sound: boolean; lv: Record<string, Nivel> };
type Tab = "todo" | "avisos" | "mios";
/** "despachó" → "despachaste", para lo que hizo uno mismo. */
const RARAS: Record<string, string> = { movió: "moviste", corrigió: "corregiste", volvió: "volviste", pidió: "pediste" };
const yo = (v: string) => v.replace(/^\S+/, (p) => RARAS[p] ?? p.replace(/ó$/, "aste"));
const NIVELES: [Nivel, string, string][] = [["avisar", "Avisar", "a"], ["mostrar", "Mostrar", "m"], ["ocultar", "Ocultar", "o"]];
const SP = "El navegador no dio permiso para mostrar avisos. Permítelos en los ajustes del sitio y vuelve a marcar la casilla.";
const soporta = () => "Notification" in window && window.isSecureContext;
async function permiso(): Promise<string> {
  if (!soporta()) return "Este navegador no permite avisos en pantalla.";
  try {
    return (Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission) === "granted" ? "" : SP;
  } catch {
    return SP;
  }
}
function ding() {
  try {
    const A = new AudioContext(), o = A.createOscillator(), v = A.createGain();
    o.frequency.value = 880;
    v.gain.setValueAtTime(0.12, A.currentTime);
    v.gain.exponentialRampToValueAtTime(0.001, A.currentTime + 0.35);
    o.connect(v); v.connect(A.destination); o.start(); o.stop(A.currentTime + 0.36);
    o.onended = () => void A.close();
  } catch { /* sin audio */ }
}
const siglas = (s: string) => { const p = s.trim().split(/\s+/); return (p[1] ? p[0][0] + p[1][0] : s.slice(0, 2)).toUpperCase(); };

export type PedidoCampana = { n: number; pref: boolean };

/** El botón va en la barra y el panel al final de la página: `children` recibe el botón y decide dónde ponerlo. */
export function Campana({ pedido, children }: { pedido: PedidoCampana; children: (boton: ReactNode) => ReactNode }) {
  const D = useDatos(), router = useRouter(), [, empezar] = useTransition();
  const TP = useMemo(() => Object.fromEntries(D.grupos.flatMap((g) => g[2].map((t) => [t[0], { g: g[1], r: t[2] }]))), [D.grupos]);
  const rec = (): Pref => ({ mine: true, desk: false, sound: false, lv: Object.fromEntries(Object.entries(TP).map(([k, t]) => [k, t.r])) });
  const [pf, setPf] = useState<Pref>(() => ({ ...rec(), ...D.pref, lv: { ...rec().lv, ...D.pref?.lv } })), [bo, setBo] = useState<Pref | null>(null), [alerta, setAlerta] = useState("");
  const [ab, setAb] = useState(false), [tab, setTab] = useState<Tab>("todo");
  const [IT, leer] = useOptimistic(D.avisos, (L: Aviso[], ids: number[] | null) => L.map((a) => (!ids || ids.includes(a.i) ? { ...a, s: 1 as const } : a)));
  const caja = useRef<HTMLDialogElement>(null), lista = useRef<HTMLDivElement>(null), boton = useRef<HTMLButtonElement>(null);
  const visto = useRef(Math.max(0, ...D.avisos.map((a) => a.i)));

  useEffect(() => {
    if (D.pref) return; // vienen de la base
    try {
      const g = JSON.parse(localStorage.getItem(CL) || "null");
      if (g) setPf((p) => ({ mine: g.mine !== false, desk: !!g.desk, sound: !!g.sound, lv: Object.fromEntries(Object.entries(p.lv).map(([k, v]) => [k, /^(avisar|mostrar|ocultar)$/.test(g.lv?.[k]) ? g.lv[k] : v])) }));
    } catch { /* sin preferencias guardadas */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la aplicación
  }, []);

  const own = (n: Aviso) => n.a === D.yo.n || D.yo.antes.includes(n.a), avi = (n: Aviso) => !own(n) && pf.lv[n.t] === "avisar", nue = (n: Aviso) => avi(n) && !n.s;
  const V = IT.filter((n) => (own(n) ? pf.mine : pf.lv[n.t] !== "ocultar")), c = V.filter(nue).length;
  const L = V.filter((n) => tab === "todo" || (tab === "avisos" ? avi(n) : own(n)));
  const hoy = L.filter((n) => n.f === D.hoy), antes = L.filter((n) => n.f !== D.hoy);
  const pg = usePaginas(L.length, tab);

  // Lo que llega mientras se mira la pantalla
  useEffect(() => {
    const N = D.avisos.filter((n) => n.i > visto.current && n.a !== D.yo.n && !D.yo.antes.includes(n.a) && pf.lv[n.t] === "avisar" && !n.s);
    visto.current = Math.max(visto.current, ...D.avisos.map((a) => a.i));
    if (!N.length) return;
    if (pf.sound) ding();
    if (!pf.desk || !soporta() || Notification.permission !== "granted") return;
    for (const n of N) try { new Notification("Bodega DMC", { body: [n.a, n.v, n.r, n.d].filter(Boolean).join(" "), tag: `bod-${n.i}` }); } catch { /* el equipo no lo permite */ }
  }, [D.avisos, D.yo, pf]);

  const enfoca = (s: string) => requestAnimationFrame(() => caja.current?.querySelector<HTMLElement>(s)?.focus());
  const borrador = (): Pref => ({ ...pf, lv: { ...pf.lv } });
  const [ultimo, setUltimo] = useState(0);
  if (pedido.n !== ultimo) { setUltimo(pedido.n); setAb(true); setAlerta(""); setBo(pedido.pref ? borrador() : null); }

  const cerrar = () => { setAb(false); setBo(null); boton.current?.focus({ preventScroll: true }); };
  const marca = (ids: number[] | null) => empezar(async () => { leer(ids); await leerAvisosAction({ ids }); });
  const cuando = (n: Aviso) => {
    if (n.f === D.hoy) return n.rec ? "hoy, recién" : `hoy ${n.h}`.trim();
    const [, m, d] = n.f.split("-");
    return `${+d} ${MESES[+m - 1].slice(0, 3)} ${n.h}`.trim();
  };
  const item = (n: Aviso, i: number) => {
    const o = own(n), sis = !n.a, u = nue(n);
    return (
      <button key={n.i} type="button" className={pg.cl(i, "nd-item" + (u ? " unread" : ""))} data-i={n.i} onClick={() => { marca([n.i]); if (n.u) { cerrar(); router.push(n.u); } }}>
        <span className={"nd-av" + (sis ? " warn" : o ? "" : avi(n) ? " strong" : " other")} aria-hidden="true">{o ? "TÚ" : sis ? "BO" : siglas(n.a)}</span>
        <span className="nd-tx">
          <span>{!sis && <><b>{o ? "Tú" : n.a}</b> </>}{o ? yo(n.v) : n.v}{n.r && <> <b>{n.r}</b></>}{n.d && ` ${n.d}`}</span>
          {n.l && <span className="nd-where">{n.l}</span>}
          <span className="nd-meta">{cuando(n)}<span className="nd-tag">{TP[n.t]?.g}</span>{u && <span className="nd-tag new">Nuevo</span>}</span>
        </span>
      </button>
    );
  };
  const grupo = (t: string, x: Aviso[], base: number) =>
    x.length ? [<h3 key={t} className={"nd-group" + (x.every((_, i) => pg.oculto(base + i)) ? " pgx" : "")}>{t}</h3>, ...x.map((n, i) => item(n, base + i))] : null;
  const pestana = (t: Tab, x: string, n?: number) => (
    <button type="button" data-t={t} aria-pressed={tab === t} onClick={() => { setTab(t); if (lista.current) lista.current.scrollTop = 0; }}>{x}{n !== undefined && <em>{n}</em>}</button>
  );
  const casilla = (k: "mine" | "desk" | "sound", t: string, x: string) => bo && (
    <label className="nd-chk">
      <input type="checkbox" data-c={k} checked={bo[k]} onChange={async (e) => {
        const on = e.target.checked;
        setBo({ ...bo, [k]: on });
        if (k !== "desk" || !on) return;
        const m = await permiso();
        if (m) { setAlerta(m); setBo((b) => b && { ...b, desk: false }); enfoca("[data-c=desk]"); }
      }} />
      <span><b>{t}</b><span>{x}</span></span>
    </label>
  );
  const guarda = () => {
    if (!bo) return;
    setPf(bo);
    if (D.pref) empezar(async () => { await guardarPreferenciasAction(bo); });
    else try { localStorage.setItem(CL, JSON.stringify(bo)); } catch { /* sin espacio */ }
    setBo(null);
    enfoca("[data-n=cfg]");
  };

  return (
    <>
      {children(
      <div className="bell">
        <button className="bell-btn" id="nb" type="button" ref={boton} aria-haspopup="dialog" aria-expanded={ab} aria-controls="nd" aria-label={c ? `Notificaciones, ${c} sin leer` : "Notificaciones"} title="Notificaciones" onClick={() => { setBo(null); setAb(true); }}>
          {IC.campana}<span className="bell-badge" id="nbb" aria-hidden="true" hidden={!c}>{c > 9 ? "9+" : c}</span>
        </button>
      </div>,
      )}
      <Dialogo abierto={ab} cerrar={cerrar} foco={bo ? "[data-n=back]" : "#ndt"} caja={caja} className="nd" id="nd" aria-labelledby="ndt">
        <div className="nd-view" id="nv1" hidden={!!bo}>
          <div className="nd-head">
            <div className="gr"><h2 id="ndt" tabIndex={-1}>Notificaciones</h2><div className="nd-sub"><span id="nds" aria-live="polite">{c ? c + (c === 1 ? " aviso sin leer" : " avisos sin leer") : "Estás al día"}</span><button type="button" className="nd-all" data-n="all" hidden={!c} onClick={() => { marca(null); enfoca("#ndt"); }}>Marcar todo como leído</button></div></div>
            <button type="button" className="nd-ib" data-n="cfg" aria-label="Qué quiero ver" title="Qué quiero ver" onClick={() => { setAlerta(""); setBo(borrador()); enfoca("[data-n=back]"); }}>{IC.ajustes}</button>
            <button type="button" className="nd-ib" data-n="x" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>{IC.x}</button>
          </div>
          <div className="nd-tabs" role="group" aria-label="Filtrar notificaciones">{pestana("todo", "Todo", V.length)}{pestana("avisos", "Avisos", c)}{pestana("mios", "Mis cambios")}</div>
          <div className="nd-scroll" id="ndl" ref={lista}>
            {L.length
              ? <>{grupo("Hoy", hoy, 0)}{grupo("Antes", antes, hoy.length)}</>
              : <div className="nd-empty"><b>Nada por aquí</b>{tab === "mios" && !pf.mine ? 'Tus cambios están ocultos en "Qué quiero ver".' : "Cuando pase algo, aparecerá en esta lista."}</div>}
          </div>
          <Paginas pg={pg} lista={lista} />
        </div>
        <div className="nd-view" id="nv2" hidden={!bo}>
          <div className="nd-head centrada">
            <button type="button" className="nd-ib box" data-n="back" aria-label="Volver sin guardar" title="Volver sin guardar" onClick={() => { setBo(null); enfoca("[data-n=cfg]"); }}>{IC.atras}</button>
            <div className="gr"><h2>Qué quiero ver</h2></div>
            <button type="button" className="nd-ib" data-n="x" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>{IC.x}</button>
          </div>
          <div className="nd-scroll" id="ndp">
            {bo && <>
              <p className="nd-legend"><i className="a">Avisar</i> suma al número rojo. <i className="m">Mostrar</i> lo deja en la lista sin avisar. <i>Ocultar</i> no lo muestra. Vale para lo que hacen los demás.</p>
              <div className="nd-checks">
                {casilla("mine", "Mostrar mis propios cambios", 'Lo que despachas, ingresas o sacas, en "Mis cambios". Nunca suma al número.')}
                {casilla("desk", "Avisos del navegador en este equipo", 'Un aviso en pantalla con lo que es "Avisar", aunque estés en otra pestaña.')}
                {alerta && <p className="nd-alerta" role="alert">{alerta}</p>}
                {casilla("sound", "Sonido al llegar un aviso", 'Un "ding" corto con lo que es "Avisar".')}
              </div>
              {D.grupos.map((g) => [
                <h3 key={g[0]} className="nd-group">{g[0]}</h3>,
                ...g[2].map((t) => (
                  <div key={t[0]} className="nd-row" role="group" aria-label={t[1]}><span>{t[1]}</span><span className="nd-seg">
                    {NIVELES.map(([k, x, v]) => <button key={k} type="button" data-l={t[0]} data-k={k} data-v={v} aria-pressed={bo.lv[t[0]] === k} onClick={() => setBo({ ...bo, lv: { ...bo.lv, [t[0]]: k } })}>{x}</button>)}
                  </span></div>
                )),
              ])}
              <p className="nd-mail">Los correos de stock bajo se configuran aparte, en <Link href="/configuracion" prefetch={false}>Configuración</Link>.</p>
            </>}
          </div>
          <div className="nd-foot"><button type="button" className="btn sec" data-n="rec" onClick={() => { setAlerta(""); setBo(rec()); }}>Volver a lo recomendado</button><button type="button" className="btn pri" data-n="save" onClick={guarda}>Guardar</button></div>
        </div>
      </Dialogo>
    </>
  );
}
