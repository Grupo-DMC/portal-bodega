"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { activarBodegaAction, crearConteoAction } from "@/actions/bodega";
import { busca, conteosDe, cuando, iso, loQueHay, movsDe, revisa, USO } from "@/lib/bodega/auditoria";
import { PASO, queSeCuenta } from "@/lib/bodega/conteos";
import { iguales } from "@/lib/bodega/opciones";
import type { Bodega } from "@/lib/bodega/tipos";
import { dmy, fm, iniciales, norm, pl } from "@/lib/bodega/util";
import { useDatos, useMemoria, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Dialogo } from "./Dialogo";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ, type Icono } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { MovProducto } from "./Paneles";
import { Camion, Ft } from "./piezas";

const TOPE = 15, MAY = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const enMapa = (d: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d)}`;
export const rutaBodega = (c: string, r = "bodega") => `/${r}/${encodeURIComponent(c)}`;

/** La bodega abierta con lo que tiene de verdad. `b.x` negativo = todavía no existe. */
export function DibBodega({ b, n = 8 }: { b: Pick<Bodega, "c" | "t" | "x" | "ph">; n?: number }) {
  const D = useDatos(), P = b.x < 0 ? [] : loQueHay(D, b as Bodega), h = n / 2;
  // eslint-disable-next-line @next/next/no-img-element
  if (b.ph) return <div className="bd-d ph"><img src={b.ph} alt="" /></div>;
  if (b.t === "tran") return <div className="bd-d cam"><Camion cols={P.length ? P.slice(0, 6).map((c) => ({ c, a: 0, b: Math.min(1, 0.35 + (D.V[c].b[b.x] / (D.V[c].mi || D.V[c].b[b.x])) * 0.4) })) : [{ c: "", a: 0, b: 0 }]} /></div>;
  const x: ReactNode[] = P.slice(0, P.length > n ? n - 1 : n).map((c) => <Ft key={c} c={c} />);
  if (P.length > n) x.push(<em key="+" className="num">+{P.length - n + 1}</em>);
  return <div className={"bd-d" + (b.t === "tec" ? " tec" : "")}><div className="bd-t"><span>{b.c || "Código"}</span></div><div className="bd-c"><div className="bd-s">{x.slice(0, h)}</div><div className="bd-s">{x.slice(h)}</div></div></div>;
}
/** Puntos de la revisión que nadie ha marcado. */
const porRevisar = (D: ReturnType<typeof useDatos>, b: Bodega) => revisa(D, b).reduce((n, g) => n + g.L.filter((x) => !D.marcas[b.c]?.[x.id]?.ok).length, 0);
const ultimo = (D: ReturnType<typeof useDatos>, b: Bodega) => conteosDe(D, b).find((k) => k.es === "a");

/** Activar o desactivar una bodega: con stock o conteos abiertos explica por qué no se puede. */
function useActivarBodega() {
  const D = useDatos(), { toast } = useUi(), [x, setX] = useState({ c: "", on: false }), [ocupado, empezar] = useTransition(), b = D.bodegas.find((k) => k.c === x.c), cierra = () => setX((k) => ({ ...k, on: false }));
  const guarda = (k: Bodega, on: boolean) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await activarBodegaAction({ c: k.c, on });
      cierra();
      toast(r.ok ? (on ? `${k.n} está activa otra vez` : `${k.n} quedó inactiva`) : r.error);
      enfoca(() => document.querySelector<HTMLElement>(`[data-bo="${CSS.escape(k.c)}"]`), { preventScroll: true });
    });
  };
  const n = b ? loQueHay(D, b).length : 0, ab = b ? conteosDe(D, b).filter((k) => k.es === "c" || k.es === "r").length : 0, st = n || ab;
  const dialogo = (
    <Dialogo fuera className="pa-d fm-dg" id="bdd" aria-labelledby="bddt" abierto={x.on} cerrar={cierra} foco=".pri">
      {b && <form onSubmit={(e) => { e.preventDefault(); guarda(b, false); }}>
        <h2 id="bddt">{st ? "No se puede desactivar todavía" : `Desactivar ${b.n}`}</h2>
        <p>{st ? `${b.n} tiene ${[n && (b.t === "tran" ? `${pl(n, "producto", "productos")} en camino` : `${pl(n, "producto", "productos")} con stock`), ab && pl(ab, "conteo abierto", "conteos abiertos")].filter(Boolean).join(" y ")}. Si la desactivas, eso queda fuera de vista.` : "No se podrá elegir para ingresar, despachar ni contar. Su historial se conserva."}</p>
        <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierra}>{st ? "Entendido" : "Volver"}</button>{st ? <Link className="btn pri" href={rutaBodega(b.c)} prefetch={false}>{DZ.ojo}Ver qué tiene</Link> : <button type="submit" className="btn pri">{DZ.apagar}Desactivar</button>}</div>
      </form>}
    </Dialogo>
  );
  return { pide: (k: Bodega) => (k.a ? setX({ c: k.c, on: true }) : guarda(k, true)), dialogo };
}
/** Crea un conteo de esos productos y lo abre. */
export function useContar() {
  const D = useDatos(), { toast } = useUi(), router = useRouter(), [ocupado, empezar] = useTransition();
  return (b: Bodega, cs: string[]) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await crearConteoAction({ b: b.x, f: "", p: cs.length < loQueHay(D, b).length, cs, fe: "" });
      toast(r.ok ? `${r.id} creado` : r.error);
      if (r.ok) router.push(`/conteo/${r.id}`);
    });
  };
}

export function Bodegas() {
  const D = useDatos(), [v, set] = useRecordado("bodegas", SIN_FILTRO), ul = useRef<HTMLUListElement>(null), s = norm(v.s.trim()), f = v.f, { pide, dialogo } = useActivarBodega();
  const ulta = (b: Bodega) => D.auditorias.find((h) => h.b === b.c);
  const L = D.bodegas.filter((b) => (!s || norm([b.c, b.n, b.d, b.r].join(" ")).includes(s)) && (!f.es || (f.es === "a") === b.a) && (!f.re || b.r === f.re) && (!f.au || (f.au === "p" ? porRevisar(D, b) > 0 : !ulta(b)))).sort((a, b) => +b.a - +a.a);
  const pg = usePaginas(L.length, JSON.stringify(v));
  const csv = (X: Bodega[]) => X.map((b) => { const k = ultimo(D, b); return [b.c, b.n, USO[b.t][1], b.d, b.r, b.a ? "Activa" : "Inactiva", loQueHay(D, b).length, k ? `${k.id}, ${dmy(k.fe)}` : "", porRevisar(D, b), ulta(b)?.w]; });
  const tarjeta = (b: Bodega, j: number) => {
    const p = porRevisar(D, b), u = ulta(b), k = ultimo(D, b), n = loQueHay(D, b).length;
    return (
      <li key={b.c} className={pg.cl(j, "bd-r" + (b.a ? "" : " off"))}>
        <Link className="bd-a" href={rutaBodega(b.c)} prefetch={false}><DibBodega b={b} /><span className="bd-n"><b>{b.n}</b>{!b.a && <em>Inactiva</em>}</span></Link>
        <ul className="bd-i"><li>{DZ.pin}<span>{b.d || "Sin dirección"}</span></li><li>{DZ.persona}<span>{b.r || "Sin responsable"}</span></li><li>{DZ.caja}<span>{b.t === "tran" ? pl(n, "producto en camino", "productos en camino") : pl(n, "producto", "productos")}</span></li><li>{DZ.contar}<span>{k ? `Último conteo: ${cuando(k.fe, D.hoy)}` : "Sin conteos cerrados"}</span></li></ul>
        <div className="bd-u"><p className={p ? "no" : "ok"}>{p ? <>{DZ.alerta}{pl(p, "punto por revisar", "puntos por revisar")}</> : <>{DZ.ck}Nada por revisar</>}<small>{u ? `Auditada ${cuando(iso(u.w), D.hoy)}` : "Sin auditorías cerradas"}</small></p><Auditar b={b} /></div>
        <div className="pr-a"><Link className="pr-b" href={rutaBodega(b.c, "bodega-editar")} prefetch={false} aria-label={`Editar ${b.n}`}>{DZ.lapiz}Editar</Link><button type="button" className="pr-b" data-bo={b.c} aria-label={(b.a ? "Desactivar " : "Activar ") + b.n} onClick={() => pide(b)}>{DZ.apagar}{b.a ? "Desactivar" : "Activar"}</button></div>
      </li>
    );
  };
  return (
    <div className="dp cq bdx" id="bdx">
      <div className="page-head">
        <div><p className="eyebrow">Maestros<i>/</i>Bodegas</p><h1>Bodegas</h1></div>
        <div className="actions"><Csv id="bodegas" nombre="bodegas" unidad="bodegas" titulos={["Código", "Bodega", "Para qué se usa", "Dirección", "Responsable", "Estado", "Productos", "Último conteo", "Puntos por revisar", "Última auditoría"]} todo={() => csv(D.bodegas)} filtrado={() => csv(L)} /><Link className="btn pri" href="/bodega-nueva" prefetch={false}>{DZ.mas}Agregar bodega</Link></div>
      </div>
      <Filtros id="bdq" ph="Busca por nombre, dirección o responsable" valor={v} cambia={set} campos={[
        { k: "es", t: "Estado", o: [["", "Todas"], ["a", "Activas"], ["i", "Inactivas"]] },
        { k: "re", t: "Responsable", o: iguales("Todos", [...D.responsables, ...D.bodegas.map((b) => b.r)]) },
        { k: "au", t: "Auditoría", o: [["", "Todas"], ["p", "Con puntos por revisar"], ["n", "Sin auditar todavía"]] },
      ]} />
      <ul className="bd-l" id="bdl" ref={ul}>{L.map(tarjeta)}</ul>
      <Paginas pg={pg} lista={ul} />
      <p className="d-none" id="bdn" role="status" hidden={L.length > 0}>Ninguna bodega calza con lo que buscas.</p>
      {dialogo}
    </div>
  );
}
const Auditar = ({ b }: { b: Bodega }) => <Link className="btn pri" href={rutaBodega(b.c, "auditar")} prefetch={false} aria-label={`Auditar ${b.n}`}>{DZ.auditar}Auditar</Link>;
const Sec = ({ i, t, x, children }: { i: Icono; t: string; x?: ReactNode; children: ReactNode }) => <section className="fx-s"><header>{DZ[i]}<h2>{t}</h2>{x}</header>{children}</section>;
export const NoExiste = ({ c }: { c: string }) => <><Link className="d-back" href="/maestros/bodegas" prefetch={false}>{DZ.back}Bodegas</Link><h1 className="sr">Bodega no encontrada</h1><p className="d-none">No existe la bodega {c}. <Link href="/maestros/bodegas" prefetch={false}>Ver todas las bodegas</Link></p></>;

export function FichaBodega({ c }: { c: string }) {
  const D = useDatos(), b = D.bodegas.find((k) => k.c === c);
  return <div className="dp iv" id="bdf">{b ? <Detalle b={b} /> : <NoExiste c={c} />}</div>;
}
function Detalle({ b }: { b: Bodega }) {
  const D = useDatos(), mem = useMemoria(), router = useRouter(), contar = useContar(), { pide, dialogo } = useActivarBodega(), [q, setQ] = useState("");
  const P = loQueHay(D, b), M = movsDe(D, b), C = conteosDe(D, b), k = ultimo(D, b), p = porRevisar(D, b), H = D.auditorias.filter((h) => h.b === b.c), X = busca(D, P, q), tr = b.t === "tran", ge = new Map<string, number>();
  for (const m of M) ge.set(m.u, (ge.get(m.u) ?? 0) + 1);
  const G = [...ge].sort((x, y) => y[1] - x[1]);
  // Abre otra pantalla con el filtro de esta bodega puesto.
  const ir = (pantalla: string, ruta: string, bo: string, s = "") => { mem.current.set(pantalla, { s, f: { bo }, dia: "" }); router.push(ruta); };
  return <>
    <Link className="d-back" href="/maestros/bodegas" prefetch={false}>{DZ.back}Bodegas</Link>
    <section className={"fx-h bd-h" + (b.a ? "" : " off")}>
      <div className="bd-w"><DibBodega b={b} /></div>
      <div className="fx-i fi-i">
        <div className="fx-t">
          <div><h1 data-title={b.n}>{b.n}</h1><p><a href={enMapa(b.d)} target="_blank" rel="noopener">{b.d}</a>{!b.d && "Sin dirección"}</p></div>
          <ul className="fx-g"><li>{DZ[USO[b.t][0]]}{USO[b.t][1]}</li><li>{DZ.etiqueta}{b.c}</li>{!b.a && <li className="no">{DZ.apagar}Inactiva</li>}</ul>
        </div>
        <p className="bd-e"><span className="avatar" aria-hidden="true">{b.r ? iniciales(b.r) : "?"}</span><span><b>{b.r || "Sin responsable"}</b><small>Responsable</small></span></p>
        <dl>
          <div><dt>{tr ? "Vienen en camino" : "Productos"}</dt><dd className="num">{P.length}</dd></div>
          <div><dt>Movimientos del mes</dt><dd className="num">{M.length}</dd></div>
          <div><dt>Último conteo</dt><dd className="num">{k ? MAY(cuando(k.fe, D.hoy)) : "Ninguno"}</dd></div>
          <div><dt>Última auditoría</dt><dd className="num">{H.length ? MAY(cuando(iso(H[0].w), D.hoy)) : "Ninguna"}</dd></div>
        </dl>
        <div className="fx-b"><Auditar b={b} />{P.length > 0 && !tr && <button type="button" className="btn sec" data-bc={b.c} onClick={() => contar(b, P)}>{DZ.contar}Contar</button>}<Link className="btn sec" href={rutaBodega(b.c, "bodega-editar")} prefetch={false}>{DZ.lapiz}Editar</Link><button type="button" className="btn sec" data-bo={b.c} onClick={() => pide(b)}>{DZ.apagar}{b.a ? "Desactivar" : "Activar"}</button></div>
      </div>
    </section>
    {p > 0 && <p className="fx-f">{DZ.alerta}<span>Hay {pl(p, "punto", "puntos")} por revisar en esta bodega.</span><Link href={rutaBodega(b.c, "auditar")} prefetch={false}>Auditar</Link></p>}
    <div className="fx-2">
      <div>
        <Sec i="caja" t={tr ? "Qué viene" : "Qué hay"}>{P.length ? <>
          {P.length > 5 && <div className="search bd-q">{DZ.lupa}<input className="input" type="search" id="bdfq" placeholder="Busca un producto" aria-label="Busca un producto en esta bodega" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
          <div id="bdfp">{X.length ? <><ul className="bd-p">{X.slice(0, TOPE).map((x) => <li key={x}><Ft c={x} /><Link href={`/ficha/${encodeURIComponent(x)}`} prefetch={false}><b>{x}</b><small>{D.V[x].d}</small></Link><b className="num">{fm(D.V[x].b[b.x])}</b></li>)}</ul><button type="button" className="bd-v" data-bi={b.x} onClick={() => ir("inventario", "/inventario", String(b.x), q)}>{X.length > TOPE ? `Ver más, son ${X.length}` : "Ver en Inventario"}{DZ.flecha}</button></> : <p className="fi-no">Ningún producto calza.</p>}</div>
        </> : <p className="fi-no">Está vacía.</p>}</Sec>
        <Sec i="movs" t="Últimos movimientos" x={M.length > 5 && <button type="button" className="fx-l" data-bm={b.c} onClick={() => { mem.current.delete("mov.semana"); mem.current.delete("mov.enlace"); ir("mov", "/movimientos", b.n); }}>Ver los {M.length}</button>}>{M.length ? <ul className="mvl">{M.slice(0, 5).map((m) => <MovProducto key={m.id} m={m} cod />)}</ul> : <p className="fi-no">No ha tenido movimientos en el último mes.</p>}</Sec>
      </div>
      <div>
        {H.length > 0 && <Sec i="auditar" t="Auditorías"><ol className="ra-h">{H.map((h, i) => <li key={i}><b>{h.a}</b> cerró una auditoría<time className="num">{h.w}</time><p>{h.t}</p>{h.L.filter((x) => x[1]).map((x) => <p key={x[0]}>{x[0]}: {x[1]}</p>)}</li>)}</ol></Sec>}
        {G.length > 0 && <Sec i="persona" t="Quién la ha movido"><ul className="bd-g">{G.map(([n, x]) => <li key={n}><span className="avatar" aria-hidden="true">{iniciales(n)}</span><div><b>{n}</b><i style={{ width: `${(x / G[0][1]) * 100}%` }} /></div><span className="num">{pl(x, "movimiento", "movimientos")}</span></li>)}</ul></Sec>}
        <Sec i="contar" t="Conteos">{C.length ? <><ul className="bd-k">{C.slice(0, TOPE).map((x) => <li key={x.id}><Link href={`/conteo/${x.id}`} prefetch={false}><b className="num">{x.id}</b><span>{queSeCuenta(x)}</span><small>{PASO[x.es][1]}, {cuando(x.fe, D.hoy)}</small></Link></li>)}</ul>{C.length > TOPE && <button type="button" className="bd-v" data-bk={b.x} onClick={() => ir("toma", "/toma-inventario", String(b.x))}>Ver más, son {C.length}{DZ.flecha}</button>}</> : <p className="fi-no">No se ha contado todavía.</p>}</Sec>
        {!!b.lg?.length && <Sec i="nota" t="Cambios"><ol className="ra-h">{b.lg.map((l, i) => <li key={i}><b>{l.a}</b> {l.t}<time className="num">{l.w}</time>{l.d && <p>{l.d}</p>}</li>)}</ol></Sec>}
      </div>
    </div>
    {dialogo}
  </>;
}
