"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TipoMov } from "@/lib/bodega/tipos";
import type { Datos } from "@/lib/bodega/stock";
import { dias, dm, fm, isoDe, masDias, MESES, pl, sg, utc, vence } from "@/lib/bodega/util";
import { DZ, dz, type Icono } from "./iconos";
import { useDatos, useMemoria, useRecordado, useUi } from "./contexto";
import { FILTRO_MOV } from "./Paneles";
import { SIN_FILTRO } from "./Filtros";
import { Camion, Ft } from "./piezas";

const CAP = 14;
const NU = ["", "Un", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve"];
const VB: Record<TipoMov, string> = { "DESPACHO COT": "Despacho", "ENTRADA PACKING": "Entrada", "SALIDA MANUAL": "Salida manual", "AJUSTE CONTEO": "Ajuste de conteo", "CAMBIO DE ESTADO": "Cambio de estado", "DEVOLUCIÓN": "Devolución" };
const ficha = (c: string) => `/ficha/${encodeURIComponent(c)}`;
const urg = (V: Datos["V"]) => (a: string, b: string) => {
  const o = { lo: 0, ne: 1, ok: 2 };
  return o[V[a].e] - o[V[b].e] || V[a].di / (V[a].mi || 1) - V[b].di / (V[b].mi || 1);
};

/** Cajón transparente que se llena según el stock. */
function Cajon({ l, n, cl, mn }: { l: number; n: string; cl: string; mn?: boolean }) {
  const y = (72 - 58 * l).toFixed(1), z = (+y - 10).toFixed(1), w = n.length * 7.2;
  return (
    <svg className={`bin ${cl}`} viewBox="-1 2 98 72" aria-hidden="true">
      <path className="bk" d="M0 14 12 4H95L83 14Z" /><path className="bk" d="M83 14 95 4V62L83 72Z" /><path className="bk" d="M0 14H83V72H0Z" />
      {l > 0 && <><path className="tp" d={`M0 ${y} 12 ${z}H95L83 ${y}Z`} /><path className="sd" d={`M83 ${y} 95 ${z}V62L83 72Z`} /><path className="fr" d={`M0 ${y}H83V72H0Z`} /></>}
      <path className="ed" d="M0 14 12 4H95V62L83 72H0ZM0 14H83V72M83 14 95 4" />
      {mn && <path className="mn" d="M-1 48.8H83L96 38" />}
      <rect className="st" x={(35.5 - w / 2).toFixed(1)} y="52.5" width={(w + 12).toFixed(1)} height="16.5" rx="2" /><text x="41.5" y="65.3" textAnchor="middle">{n}</text>
    </svg>
  );
}

function Casilla({ c, on, elige }: { c: string; on: boolean; elige: () => void }) {
  const D = useDatos(), v = D.V[c], f = v.mi - v.di, t = v.e === "lo" ? (f === 1 ? "Falta 1" : `Faltan ${fm(f)}`) : v.e === "ne" ? "Justo" : "Bien", d = D.top[c] ?? 0;
  return (
    <button type="button" className={`bay ${v.e === "ok" ? "" : v.e}`} data-bay={c} aria-pressed={on} aria-label={`${c}, ${v.d}: quedan ${fm(v.di)}, mínimo ${fm(v.mi)}. ${t}`} onClick={elige}>
      <Cajon l={v.di ? Math.min(1, v.mi ? (v.di / v.mi) * 0.4 : 1) : 0} n={fm(v.di)} cl="v-st" mn={v.mi > 0} />
      <Cajon l={Math.min(1, d / 18)} n={d ? String(d) : "–"} cl="v-ro" />
      <span className="beam" />
      <span className="b-et"><Ft c={c} /><span><b>{c}</b><span className="es v-st">{t}</span><span className="es v-ro">{d ? (d === 1 ? "despacho" : "despachos") : "sin datos"}</span></span></span>
    </button>
  );
}

/** Reparte las familias en filas del ancho del rack; las grandes se parten. */
function filasRack(D: Pick<Datos, "KS" | "V"> & { familias: string[] }, S: string[], cols: number) {
  const R: { n: number; L: [string, string[]][] }[] = [];
  for (const f of new Set([...D.familias, ...D.KS.map((c) => D.V[c].f)])) {
    const L = S.filter((c) => D.V[c].f === f);
    while (L.length) {
      const x = L.splice(0, cols);
      let r = R.find((q) => q.n + x.length <= cols);
      if (!r) { r = { n: 0, L: [] }; R.push(r); }
      r.L.push([f, x]); r.n += x.length;
    }
  }
  return R;
}

function Tarjeta({ c }: { c: string }) {
  const D = useDatos(), { movs } = useUi(), v = D.V[c], l = v.di - v.re, fin = v.di + v.tr;
  const t = v.tr
    ? `Vienen ${fm(v.tr)} en camino. Quedará en ${fm(fin)}${v.e === "ok" ? "." : fin >= v.mi ? ", sobre el mínimo." : ", aún bajo el mínimo."}`
    : v.e === "ok" ? "" : "No viene reposición en camino.";
  const dl: [string, number, boolean?][] = [["En bodega", v.di], ["Mínimo", v.mi], ["Reservado", v.re], [l < 0 ? "Falta para reservas" : "Libre", Math.abs(l), l < 0]];
  return (
    <>
      <div className="tg-h"><Ft c={c} /><div><h2>{c}</h2><p>{v.d}</p></div></div>
      <dl>{dl.map(([k, n, mal]) => <div key={k}><dt>{k}</dt><dd className={"num" + (mal ? " neg" : "")}>{fm(n)}</dd></div>)}</dl>
      {t && <p className="tx">{t}</p>}
      {v.rc.length > 0 && <>
        <ul className="tg-c">{v.rc.slice(0, 3).map((r) => <li key={r[0]}><Link href={`/despachar/${r[0]}`} prefetch={false}><b className="num">{r[0]}</b><span>{r[1]}</span><b className="num">{fm(r[2])}</b></Link></li>)}</ul>
        {v.rc.length > 3 && <Link className="tg-m" href={ficha(c)} prefetch={false}>Ver las {v.rc.length} reservas</Link>}
      </>}
      <div className="tg-b"><Link className="btn sec" href={ficha(c)} prefetch={false}>{DZ.ojo}Ver ficha</Link><button type="button" className="btn sec" data-mv={c} onClick={() => movs(c)}>{DZ.movs}Movimientos</button></div>
    </>
  );
}

function Rack() {
  const D = useDatos(), [modo, setModo] = useRecordado<"st" | "ro">("inicio.modo", "st"), [elegido, setElegido] = useRecordado("inicio.producto", "");
  const [tocado, setTocado] = useRecordado("inicio.tocado", false), [cols, setCols] = useState(7), escena = useRef<HTMLElement>(null), grua = useRef<SVGSVGElement>(null);
  const K = D.KS, orden = urg(D.V), S = K.length > CAP ? [...K].sort(orden).slice(0, CAP) : K;
  const sel = S.includes(elegido) ? elegido : ([...S].sort(orden)[0] ?? "");
  // La grúa se estaciona bajo el producto elegido
  const estaciona = useCallback(() => {
    const e = escena.current, g = grua.current, b = e?.querySelector('.bay[aria-pressed="true"]'), f = e?.querySelector(".floor")?.getBoundingClientRect();
    if (!g || !b || !f) return;
    const r = b.getBoundingClientRect(), w = g.getBoundingClientRect().width;
    g.style.transform = `translateX(${Math.max(0, Math.min(f.width - w, r.left - f.left + r.width / 2 - w / 2))}px)`;
  }, []);
  useLayoutEffect(() => {
    const f = () => { setCols(innerWidth <= 700 ? 5 : 7); estaciona(); };
    f();
    window.addEventListener("resize", f);
    void document.fonts?.ready.then(estaciona);
    return () => window.removeEventListener("resize", f);
  }, [estaciona]);
  useLayoutEffect(() => {
    grua.current?.classList.remove("up");
    estaciona();
    const t = requestAnimationFrame(() => grua.current?.classList.add("up"));
    return () => cancelAnimationFrame(t);
  }, [sel, cols, estaciona]);
  const boton = (m: "st" | "ro", t: string) => <button type="button" data-rk={m} aria-pressed={modo === m} onClick={() => setModo(m)}>{t}</button>;
  return (
    // La demo marca la sección como presionada al primer toque; se copia igual.
    <section className="scene" data-mode={modo} aria-label="Stock por producto" aria-pressed={tocado || undefined} onClick={() => setTocado(true)} ref={escena}>
      <div className="s-l">
        <div className="s-bar">
          <div className="seg" role="group" aria-label="Qué muestra el rack">{boton("st", "Stock")}{boton("ro", "Más despachados")}</div>
          <ul className="key k-st"><li><i className="c lo" />Bajo el mínimo</li><li><i className="c ne" />Justo</li><li><i className="c" />Bien</li><li><span className="lmi" />Mínimo</li></ul>
          <p className="key k-ro">Despachos de {MESES[+D.hoy.slice(5, 7) - 1]}</p>
          <Link className="b-all" href="/inventario" prefetch={false} id="ina">{K.length > CAP ? `Ver los ${K.length}` : "Ver inventario"}{DZ.flecha}</Link>
        </div>
        <div className="racks" id="racks" style={{ "--k": cols } as CSSProperties}>
          {filasRack(D, S, cols).map((r) => r.L.map(([f, L], i) => (
            <section key={f + L[0]} className={"rack" + (i ? "" : " ini nl")} style={{ "--n": L.length } as CSSProperties}><h3>{dz(f)}{f}</h3><div className="bays">{L.map((c) => <Casilla key={c} c={c} on={c === sel} elige={() => setElegido(c)} />)}</div></section>
          )))}
        </div>
        <div className="floor">
          <svg className="lift" viewBox="0 0 92 62" aria-hidden="true" ref={grua}>
            <g className="fork"><path d="M66 50h24" stroke="#231A29" strokeWidth="3.5" /><rect x="69" y="30" width="18" height="18" rx="2" fill="#9B4DB5" /><path d="M78 30v18" stroke="#2A0A36" strokeOpacity=".35" strokeWidth="3" /></g>
            <path d="M64 4v50" stroke="#231A29" strokeWidth="4" /><path d="M22 28V8h26l10 24" fill="none" stroke="#231A29" strokeWidth="3.5" strokeLinejoin="round" /><path d="M6 30q0-4 4-4h16l6 8h28v18H6z" fill="#E2A13B" /><circle cx="36" cy="16" r="4.5" fill="#6A1F7E" /><path d="M33 34v-7q0-4 4-4t4 4l1 7z" fill="#6A1F7E" />
            <g fill="#231A29"><circle cx="17" cy="53" r="8" /><circle cx="52" cy="53" r="8" /></g><g fill="#F6F3F8"><circle cx="17" cy="53" r="3" /><circle cx="52" cy="53" r="3" /></g>
          </svg>
        </div>
      </div>
      <aside className="tag" id="tag" aria-live="polite">{sel && <Tarjeta c={sel} />}</aside>
    </section>
  );
}

function Seccion({ id, i, t, enlace, children, vacio }: { id: string; i: Icono; t: string; enlace?: ReactNode; children?: ReactNode; vacio: string }) {
  return <section className="b-sec" id={id}><div className="b-h"><h2>{DZ[i]}{t}</h2>{enlace}</div>{children || <p className="b-no">{DZ.ck}{vacio}</p>}</section>;
}

function Listas() {
  const D = useDatos(), { movs, doc } = useUi(), mem = useMemoria(), router = useRouter(), V = D.V;
  const A = D.abiertas, T = D.KS.filter((c) => V[c].tr).sort(urg(V)), H = D.R.filter((m) => m.f === D.hoy);
  const G = D.pendientes.map((r) => ({ ...r, n: r.f ? dias(r.f, D.hoy) : 0 })).sort((a, b) => b.n - a.n);
  return (
    <>
      <div className="b-row">
        <Seccion id="in1" i="camion" t="Por despachar" vacio="No hay nada por despachar." enlace={A.length > 0 && <Link href="/despacho" prefetch={false}>Ver las {A.length}</Link>}>
          {A.length > 0 && <ol className="b-l la">{A.slice(0, 5).map((c) => (
            <li key={c.id}><Link href={`/despachar/${c.id}`} prefetch={false}><Camion hot={c.di <= 8} cols={D.itemsStock(c).map((i) => ({ c: i[0], a: i[2] / i[1], b: 0 }))} /><span className="tx"><b className="num">{c.id}</b><small>{c.cl}</small></span><span className="de"><b className={c.di <= 8 ? "hot" : ""}>{vence(c.di)}</b><small className="num">{c.pc ? `${c.pc}% despachado` : "Sin despachar"}</small></span></Link></li>
          ))}</ol>}
        </Seccion>
        <Seccion id="in2" i="llega" t="En camino" vacio="No viene nada en camino." enlace={T.length > 5
          ? <button type="button" className="b-ic" data-ic="" onClick={() => { mem.current.set("inventario", { ...SIN_FILTRO, f: { bo: "2" } }); router.push("/inventario"); }}>Ver los {T.length}</button>
          : T.length > 0 && <Link href="/entradas" prefetch={false}>Registrar llegada</Link>}>
          {T.length > 0 && <ul className="b-l">{T.slice(0, 5).map((c) => {
            const v = V[c], q = v.di + v.tr;
            return <li key={c}><Link href={ficha(c)} prefetch={false}><Ft c={c} /><span className="tx"><b>{c}</b><small>{v.d}</small></span><span className="de"><b className="num pos">+{fm(v.tr)}</b><small className="num">{v.e === "lo" && q >= v.mi ? "Repone el mínimo" : `Quedará en ${fm(q)}`}</small></span></Link></li>;
          })}</ul>}
        </Seccion>
      </div>
      <div className="b-row">
        <Seccion id="in3" i="vuelve" t="Devoluciones por revisar" vacio="No hay devoluciones esperando." enlace={G.length > 0 && <Link href="/revision" prefetch={false}>{G.length > 5 ? `Ver las ${G.length}` : "Revisar"}</Link>}>
          {G.length > 0 && <ul className="b-l">{G.slice(0, 5).map((r) => (
            <li key={r.id}><Link href="/revision" prefetch={false} data-ir={r.id} onClick={() => mem.current.set("revision", { ...SIN_FILTRO, s: r.c })}><Ft c={r.c} /><span className="tx"><b>{r.c}</b><small>{r.m || r.cl}</small></span><span className="de"><b className={r.n >= 7 ? "hot" : ""}>{r.n ? `Hace ${pl(r.n, "día", "días")}` : "Llegó hoy"}</b><small className="num">{r.cot || (r.g ? `Guía ${r.g}` : r.id)}</small></span></Link></li>
          ))}</ul>}
        </Seccion>
        <Seccion id="in4" i="reloj" t="Movimientos de hoy" vacio="Hoy no se ha movido nada." enlace={<Link href="/movimientos" prefetch={false}>Ver todos</Link>}>
          {H.length > 0 && <ul className="b-l">{H.slice(0, 5).map((m) => (
            <li key={m.id}><button type="button" data-ev={m.e.id} onClick={() => (m.e ? doc(m.e.id) : movs(m.c))}><Ft c={m.c} /><span className="tx"><b>{VB[m.t]} de {m.c}</b><small className="num">{`${m.h}, ${m.e.D[0]}${m.k ? `, ${m.k}` : ""}`}</small></span><span className="de"><b className={"num " + (m.q < 0 ? "" : "pos")}>{sg(m.q)}</b><small>{m.u}</small></span></button></li>
          ))}</ul>}
        </Seccion>
      </div>
    </>
  );
}

/** Entradas y salidas por día: lo anterior viene resumido y lo reciente sale de los movimientos. */
function Pulso() {
  const D = useDatos(), [per, setPer] = useRecordado<7 | 30>("inicio.periodo", 30);
  const viejo = new Map(D.serie.map((x) => [x[0], x]));
  const d = Array.from({ length: per }, (_, i): [string, number, number] => {
    const f = masDias(D.hoy, i - per + 1), M = D.movs.filter((m) => m.f === f);
    return viejo.get(f) ?? [f, M.filter((m) => m.q >= 0).length, M.filter((m) => m.q < 0).length];
  });
  const mx = Math.max(...d.map((x) => Math.max(x[1], x[2]))) || 1, te = d.reduce((s, x) => s + x[1], 0), ts = d.reduce((s, x) => s + x[2], 0);
  const boton = (n: 7 | 30) => <button type="button" data-p={n} aria-pressed={per === n} onClick={() => setPer(n)}>{n} días</button>;
  return (
    <section className="b-sec">
      <div className="b-h">
        <h2><svg className="dz" viewBox="0 0 32 32" aria-hidden="true"><path className="a" d="M4 7h11v7H4zM17 18h11v7H17z" /><path d="M9 25V9M4.5 13.5 9 9l4.5 4.5M23 7v16M18.5 18.5 23 23l4.5-4.5" /></svg>Entradas y salidas</h2>
        <div className="seg" role="group" aria-label="Periodo">{boton(7)}{boton(30)}</div>
      </div>
      <div className="b-pu">
        <div className="pulse" id="pulse" role="img" aria-label={`${te} entradas y ${ts} salidas en ${per} días`}>
          {d.map((x) => <div key={x[0]} title={`${dm(x[0])}: ${pl(x[1], "entrada", "entradas")}, ${pl(x[2], "salida", "salidas")}`}><span><i style={{ height: `${(x[1] / mx) * 100}%` }} /></span><span><i style={{ height: `${(x[2] / mx) * 100}%` }} /></span></div>)}
        </div>
        <div className="p-ax num" id="pax"><span>{dm(d[0][0])}</span><span><i className="e" /><b>{te}</b> entradas</span><span><i /><b>{ts}</b> salidas</span><span>Hoy</span></div>
      </div>
    </section>
  );
}

function Avisos() {
  const D = useDatos(), mem = useMemoria(), router = useRouter(), R = D.conteos.filter((k) => k.es === "r"), X = D.R.filter((r) => r.ok === false).length;
  return (
    <div className="b-av" id="inv0">
      {R.length > 0 && <p>{DZ.contar}<span><b>{R.length === 1 ? `${R[0].id} espera aprobación` : `${R.length} conteos esperan aprobación`}</b></span><Link href={R.length === 1 ? `/conteo/${R[0].id}` : "/toma-inventario"} prefetch={false}>Revisar{DZ.flecha}</Link></p>}
      {X > 0 && <p>{DZ.alerta}<span><b>{pl(X, "saldo no calza", "saldos no calzan")}</b> en los movimientos</span><button type="button" data-ix="" onClick={() => {
        const f = { ...FILTRO_MOV, f: { re: "no" } }, u = D.R.find((r) => r.ok === false);
        mem.current.set("mov", f);
        if (u) mem.current.set("mov.semana", Math.floor((utc(u.f) - utc(lunes(D.hoy))) / 6048e5));
        router.push("/movimientos");
      }}>Ver{X === 1 ? "lo" : "los"}{DZ.flecha}</button></p>}
    </div>
  );
}
export const lunes = (hoy: string) => isoDe(utc(hoy) - ((new Date(utc(hoy)).getUTCDay() + 6) % 7) * 864e5);

export function Inicio() {
  const D = useDatos(), L = D.zona("lo"), k = L.filter((c) => D.V[c].di + D.V[c].tr >= D.V[c].mi).length;
  return (
    <div className="page" data-r="/"><div className="bd dp">
      <header className="b-top">
        <div>
          <h1 data-title="Inicio" id="inh">{L.length ? `${NU[L.length] || L.length}${L.length === 1 ? " producto" : " productos"} bajo el mínimo` : "Todo está sobre el mínimo"}</h1>
          <p id="ins">{!L.length ? "No falta reponer nada." : k === L.length ? `Lo que viene en camino alcanza para ${k === 1 ? "reponerlo." : "reponerlos."}` : k ? `Lo que viene en camino repone ${k}. Falta pedir ${L.length - k}.` : "No viene reposición suficiente en camino."}</p>
        </div>
        <div className="actions">
          <Link className="btn pri" href="/despacho" prefetch={false}><svg className="dz" viewBox="0 0 32 32" aria-hidden="true"><path className="a" d="M20 12h5l4 5v6h-9z" /><path d="M3 8h17v15H3zM20 12h5l4 5v6h-9" /><g fill="var(--w,#fff)"><circle cx="9" cy="24" r="2.8" /><circle cx="23" cy="24" r="2.8" /></g></svg>Despachar</Link>
          <Link className="btn sec" href="/entradas" prefetch={false}><svg className="dz" viewBox="0 0 32 32" aria-hidden="true"><path className="a" d="M4 14h15v12H4z" /><path d="M4 14h15v12H4zM9.5 14v4.5h4V14M28 9H15M20 4l-5 5 5 5" /></svg>Registrar entrada</Link>
        </div>
      </header>
      <Avisos />
      <Rack />
      <Listas />
      <Pulso />
    </div></div>
  );
}
