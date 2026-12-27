"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { aprobarConteoAction, empezarConteoAction, enviarConteoAction, guardarConteoAction, seguirContandoAction } from "@/actions/bodega";
import { contados, dia, diferencia, diferencias, enOrden, enSistema, nombreBodega, queSeCuenta, signo } from "@/lib/bodega/conteos";
import { deFamilias } from "@/lib/bodega/opciones";
import { empaque, listado } from "@/lib/bodega/productos";
import type { Conteo as TConteo } from "@/lib/bodega/tipos";
import { clave, dmy, fm, norm, pl } from "@/lib/bodega/util";
import { useDatos, useUi } from "./contexto";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft } from "./piezas";

const num = (s: string) => s.replace(/\D/g, "").slice(0, 8), ficha = (c: string) => `/ficha/${encodeURIComponent(c)}`;
type Pon = (c: string, q: number | null) => void;

/** Un producto por contar: de a uno, o cajas más sueltas si viene en caja. */
function Casilla({ k, c, ojo, cl, pon, sigue }: { k: TConteo; c: string; ojo: boolean; cl: string; pon: Pon; sigue: (c: string) => void }) {
  const D = useDatos(), { toast } = useUi(), el = useRef<HTMLDivElement>(null), [ed, setEd] = useState<[string, string] | null>(null);
  const q = k.q[c] as number | undefined, h = q != null, p = empaque(D.P[c].fo), s = enSistema(k, c, D.V), d = (q ?? 0) - s, foco = (x: string) => requestAnimationFrame(() => el.current?.querySelector<HTMLElement>(x)?.focus());
  const enter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!h) { toast(`Escribe cuántos hay de ${c}`); return; }
    sigue(c);
  };
  const caja = (i: 0 | 1, t: string) => {
    const va = ed ? ed[i] : h ? fm(i ? q % p!.n : Math.floor(q / p!.n)) : "";
    return (
      <label><input inputMode="numeric" data-i={i ? "s" : "p"} value={va} placeholder="0" onFocus={(e) => e.target.select()} onKeyDown={enter}
        onChange={(e) => {
          const n = num(e.target.value), a: [string, string] = ed ?? (h ? [fm(Math.floor(q / p!.n)), fm(q % p!.n)] : ["", ""]);
          a[i] = n === "" ? "" : fm(+n);
          setEd([...a]);
          const x = num(a[0]), y = num(a[1]);
          pon(c, x === "" && y === "" ? null : +x * p!.n + +y);
        }} /><span>{t}</span></label>
    );
  };
  return (
    <div className={cl + (h ? " on" : "")} data-c={c} ref={el} onBlur={(e) => { if (!el.current?.contains(e.relatedTarget)) setEd(null); }}>
      <div className="bw"><Ft c={c} />{h && <span className="tk">{DZ.ck}</span>}</div><b>{c}</b><span className="ds">{D.P[c].d}</span>
      {p ? <div className="kn-2">{caja(0, `${p.de[0]} de ${fm(p.n)}`)}{caja(1, p.de[1])}</div> : <div className="st">
        <button type="button" data-k1="-1" aria-label={`Uno menos de ${c}`} disabled={!q} onClick={() => { pon(c, (q ?? 0) - 1); if (q === 1) foco('[data-k1="1"]'); }}>{DZ.menos}</button>
        <input inputMode="numeric" data-i="u" value={h ? fm(q) : ""} placeholder="?" aria-label={`Cuántos ${c} hay`} onFocus={(e) => e.target.select()} onKeyDown={enter} onChange={(e) => { const n = num(e.target.value); pon(c, n === "" ? null : +n); }} />
        <button type="button" data-k1="1" aria-label={`Uno más de ${c}`} onClick={() => pon(c, (q ?? 0) + 1)}>{DZ.mas}</button>
      </div>}
      <div className="kn-f">
        {ojo && <span className="sy num">Sistema: {fm(s)}</span>}
        {h ? <><span className={`rs ${ojo && d ? (d < 0 ? "no" : "me") : "ok"}`}>{ojo ? (d ? diferencia(d) : "Calza") : p ? `Son ${fm(q)}` : q ? "Contado" : "No hay"}</span><button type="button" data-kz={c} aria-label={`Borrar lo contado de ${c}`} onClick={() => { setEd(null); pon(c, null); foco("input"); }}>Borrar</button></>
          : <>{ojo && s > 0 && <button type="button" data-ki={c} onClick={() => { pon(c, s); foco("[data-kz]"); }}>Está igual</button>}<button type="button" data-k0={c} aria-label={`No hay ${c}`} onClick={() => { pon(c, 0); foco("[data-kz]"); }}>No hay</button></>}
      </div>
    </div>
  );
}

export function Conteo({ id }: { id: string }) {
  const D = useDatos(), K = D.conteos.find((k) => k.id === id) ?? D.conteos.find((k) => k.es === "c") ?? D.conteos[0];
  return K ? <Hoja key={K.id} K={K} /> : null;
}

function Hoja({ K }: { K: TConteo }) {
  const D = useDatos(), { toast, movs } = useUi(), router = useRouter(), V = D.V, W = useRef<HTMLDivElement>(null), G = useRef<HTMLDivElement>(null), [ocupado, empezar] = useTransition(), [, enFondo] = useTransition();
  /** Lo escrito que todavía no confirma el servidor. */
  const [loc, setLoc] = useState<Record<string, number | null>>({}), cola = useRef<Record<string, number | null>>({}), reloj = useRef<ReturnType<typeof setTimeout>>(undefined), vuelo = useRef<Promise<boolean>>(Promise.resolve(true));
  const [ojo, setOjo] = useState(false), [v, setV] = useState(SIN_FILTRO), [mo, setMo] = useState<Record<string, string>>({}), ed = K.es === "c", MT = D.cfg.ma, bod = nombreBodega(D, K.b);
  const k: TConteo = !ed ? K : { ...K, cs: [...K.cs, ...Object.keys(loc).filter((c) => !K.cs.includes(c))], q: Object.fromEntries(Object.entries({ ...K.q, ...loc }).filter((x): x is [string, number] => x[1] != null)), s: Object.fromEntries(Object.entries(K.s ?? {}).filter(([c]) => !(c in loc))) };
  // En el orden de las familias; lo que se agrega al contar queda al final.
  const base = enOrden(D), [iniciales] = useState(() => [...K.cs].sort((a, b) => base.indexOf(a) - base.indexOf(b)));
  k.cs = [...iniciales, ...k.cs.filter((c) => !iniciales.includes(c))];
  const q = (x: string) => W.current?.querySelector<HTMLElement>(x), n = contados(k).length, T = k.cs.length, F = k.cs.filter((c) => k.q[c] == null), X = diferencias(k, V);

  /** Guarda lo pendiente y responde si todo lo escrito quedó en el servidor, incluido lo que ya iba en camino. */
  const guarda = (): Promise<boolean> => (vuelo.current = envia(vuelo.current));
  const envia = async (antes: Promise<boolean>) => {
    clearTimeout(reloj.current);
    const x = cola.current;
    if (!Object.keys(x).length) return antes;
    cola.current = {};
    const r = await guardarConteoAction({ id: K.id, q: x });
    if (!r.ok) toast(r.error);
    setLoc((L) => Object.fromEntries(Object.entries(L).filter(([c, y]) => !(c in x) || (r.ok && y !== x[c]))));
    return (await antes) && r.ok;
  };
  const ultima = useRef(guarda);
  useEffect(() => { ultima.current = guarda; });
  useEffect(() => () => void ultima.current(), []);
  const pon: Pon = (c, y) => {
    const z = y === null ? null : Math.max(0, y);
    cola.current[c] = z;
    setLoc((L) => ({ ...L, [c]: z }));
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => enFondo(async () => { await ultima.current(); }), 500);
  };

  // Lo que calza con el filtro se decide al filtrar: así una tarjeta no desaparece mientras se cuenta.
  const cl = JSON.stringify(v) + k.cs.length, filtra = () => { const s = norm(v.s.trim()), kk = clave(v.s); return k.cs.filter((c) => (!v.f.fa || D.P[c].f === v.f.fa) && (!v.f.es || (v.f.es === "c") === (k.q[c] != null)) && (!s || (!!kk && clave(c).includes(kk)) || norm(`${D.P[c].d} ${D.P[c].f}`).includes(s))); };
  const [corte, setCorte] = useState(() => ({ cl, L: k.cs }));
  if (corte.cl !== cl) setCorte({ cl, L: filtra() });
  const L = corte.L, pg = usePaginas(L.length, JSON.stringify(v));
  const muestra = (c: string, L0 = L) => { pg.ver(L0.indexOf(c)); enfoca(() => { const e = q(`.kn-c[data-c="${CSS.escape(c)}"]`); if (e?.checkVisibility()) e.scrollIntoView({ block: "center" }); return e?.querySelector<HTMLElement>("input"); }, { preventScroll: true }); };
  const sigue = (c: string) => {
    const j = L.indexOf(c), o = [...L.slice(j + 1), ...L.slice(0, j + 1)].find((x) => k.q[x] == null);
    if (o) { pg.ver(L.indexOf(o)); enfoca(() => q(`.kn-c[data-c="${CSS.escape(o)}"] input`)); } else q("[data-go=fin]")?.focus();
  };
  const escanea = () => {
    const i = q("#knq input") as HTMLInputElement, y = clave(v.s);
    if (!y) return;
    const x = D.activos.find((c) => clave(c) === y) ?? (L.length === 1 ? L[0] : undefined);
    if (!x) { toast(L.length ? "Hay varios: toca el que estás contando" : "No existe ese código"); i.select(); return; }
    const nu = !k.cs.includes(x), t = (k.q[x] ?? 0) + (empaque(D.P[x].fo)?.n ?? 1);
    pon(x, t); toast((nu ? `${x} no estaba en el conteo, lo agregué. Van ` : `${x}: van `) + fm(t)); setV({ ...v, s: "" });
  };

  const paso = (f: () => Promise<{ ok: boolean; error?: string }>, t = "") => {
    if (ocupado) return;
    empezar(async () => {
      const r = await f();
      if (!r.ok) { if (r.error) toast(r.error); return; }
      if (t) toast(t);
      window.scrollTo(0, 0);
      enfoca(() => q("#knh h1"), { preventScroll: true });
    });
  };
  const termina = () => {
    if (!n) { toast("Cuenta al menos un producto"); q(".kn-c input")?.focus(); return; }
    clearTimeout(reloj.current);
    paso(async () => ((await ultima.current()) ? enviarConteoAction({ id: K.id }) : { ok: false }));
  };
  const recuenta = (c: string) => empezar(async () => {
    const r = await seguirContandoAction({ id: K.id, c });
    if (!r.ok) { toast(r.error); return; }
    setV(SIN_FILTRO); toast(`Cuenta ${c} otra vez`); muestra(c, k.cs);
  });
  const ir = (c: string) => { if (!ed) { router.push(ficha(c)); return; } setV({ ...v, s: "" }); muestra(c, v.s ? k.cs : L); };

  const mapa = (
    <div className="kn-m">{k.cs.map((c) => {
      const x = X.find((y) => y[0] === c), h = k.es === "a" ? k.d !== null && (!!x || !!k.ok?.includes(c)) : k.q[c] != null, ciego = ed && !ojo, y = ciego || !x ? 0 : x[2] - x[1];
      const t = `${c}, ${!h ? (k.es === "a" && !k.nv ? "sin detalle" : "sin contar") : y ? diferencia(y) : ciego ? "contado" : "calza"}`;
      return <button key={c} type="button" data-ir={c} className={!h ? "" : y ? (y < 0 ? "f" : "s") : "h"} aria-label={t} title={t} onClick={() => ir(c)}><i>{h && (y ? signo(y) : DZ.ck)}</i><span>{c}</span></button>;
    })}</div>
  );
  const lado: Record<TConteo["es"], () => ReactNode> = {
    b: () => <div className="sum"><h2>Programado para {dia(k.fe, D.hoy)}</h2><p>{pl(T, "producto", "productos")} de {bod}.</p><button type="button" className="btn pri" data-go="emp" onClick={() => paso(() => empezarConteoAction({ id: K.id }))}>{DZ.contar}Empezar ahora</button></div>,
    c: () => <>
      <div className="sum" aria-live="polite"><h2>{n === T ? "Listo, contaste todo" : n ? `Llevas ${n} de ${T}` : "Nada contado todavía"}</h2><p>{n === T ? "Ahora revisa las diferencias." : n ? `${F.length > 4 ? `Quedan ${F.length} productos.` : `${F.length === 1 ? "Falta" : "Faltan"} ${listado(F)}.`} Lo que no cuentes no se ajusta.` : "Escribe cuántos hay de cada producto, o escanéalos uno a uno."}</p></div>
      <div className="sum kn-bt"><button type="button" className="btn pri" data-go="fin" aria-disabled={!n} onClick={termina}>{DZ.lupa}{n && n < T ? `Terminar con ${n} de ${T}` : "Terminar y revisar"}</button><button type="button" className="btn sec" data-go="imp" onClick={() => window.print()}>{DZ.imprimir}Imprimir hoja</button></div>
    </>,
    r: () => <>
      <div className="sum" aria-live="polite"><h2>{X.length ? pl(X.length, "diferencia", "diferencias") : "Todo calza"}</h2><p>{(X.length ? `Al aprobar, el stock de ${bod} queda con lo contado.` : "No hay nada que ajustar.") + (F.length ? ` ${F.length > 3 ? `${F.length} productos` : listado(F)}${F.length === 1 ? " no se contó y queda igual." : " no se contaron y quedan igual."}` : "")}</p></div>
      <div className="sum kn-bt"><button type="button" className="btn pri" data-go="ok" onClick={() => paso(() => aprobarConteoAction({ id: K.id, mo: Object.fromEntries(X.map((x) => [x[0], mo[x[0]] ?? MT[0]])) }), X.length ? "Stock ajustado" : "Conteo cerrado, todo calzó")}>{DZ.ck}{X.length ? "Aprobar y ajustar" : "Aprobar y cerrar"}</button><button type="button" className="btn sec" data-go="vol" onClick={() => paso(() => seguirContandoAction({ id: K.id, c: "" }))}>{DZ.contar}Seguir contando</button></div>
    </>,
    a: () => <>
      <div className="sum"><h2>{k.d === null || X.length ? "Stock ajustado" : "Todo calzó"}</h2><p>{k.d === null ? `La diferencia total fue de ${signo(k.n ?? 0)}.` : X.length ? `${pl(X.length, "producto cambió", "productos cambiaron")} en ${bod}.` : "No hubo que ajustar nada."}</p></div>
      <div className="sum kn-bt"><Link className="btn sec" href="/toma-inventario" prefetch={false}>{DZ.back}Volver a los conteos</Link></div>
    </>,
  };
  const chips = (Y: string[]) => <ul className="kn-ok">{Y.map((c) => <li key={c}><Ft c={c} mi /><Link href={ficha(c)} prefetch={false}>{c}</Link>{k.q[c] != null && <span className="num">{fm(k.q[c])}</span>}</li>)}</ul>;
  const revisa = () => {
    const r = k.es === "r", ok = k.es === "a" ? (k.ok ?? []) : contados(k).filter((c) => !X.some((x) => x[0] === c)), sin = k.es === "a" && !k.nv ? [] : F;
    return <>
      {k.d === null && <p className="fi-no">El detalle por producto de este conteo no viene en los datos de ejemplo.</p>}
      {X.length > 0 && <section><h2>{r ? "No calzan" : "Se ajustó"}</h2><ul className="kn-d">{X.map(([c, s, y]) => {
        const d = y - s, x = V[c], t = (x?.di ?? 0) + d, w = !r || !x || d >= 0 ? "" : t < x.re ? `Quedarían ${fm(t)} y hay ${fm(x.re)} reservados para cotizaciones` : t < x.mi && x.di >= x.mi ? `Queda bajo el mínimo de ${fm(x.mi)}` : "";
        return (
          <li key={c} className={d < 0 ? "f" : "s"}>
            <Ft c={c} /><div className="kn-n"><Link href={ficha(c)} prefetch={false}><b>{c}</b></Link><small>{D.P[c].d}</small></div>
            <div className="kn-v num"><span><small>Sistema</small>{fm(s)}</span><i>{DZ.flecha}</i><span><small>Contado</small><b>{fm(y)}</b></span></div><b className="kn-x num">{diferencia(d)}</b>
            {r ? <><label className="kn-q"><span className="sr">Por qué no calza {c}</span><select className="select" data-mo={c} value={mo[c] ?? MT[0]} onChange={(e) => setMo({ ...mo, [c]: e.target.value })}>{MT.map((m) => <option key={m}>{m}</option>)}</select></label><button type="button" className="kn-re" data-rc={c} aria-label={`Volver a contar ${c}`} onClick={() => recuenta(c)}>{DZ.rehacer}Contar de nuevo</button></>
              : <><span className="kn-q muted">{k.mo?.[c] ?? MT[0]}</span><button type="button" className="kn-re" data-mv={c} aria-label={`Ver movimientos de ${c}`} onClick={() => movs(c)}>{DZ.movs}Movimientos</button></>}
            {w && <p>{DZ.alerta}{w}</p>}
          </li>
        );
      })}</ul></section>}
      {ok.length > 0 && <section><h2>Calzan</h2>{chips(ok)}</section>}
      {sin.length > 0 && <section><h2>Sin contar</h2>{chips(sin)}</section>}
    </>;
  };
  const z = "bcra".indexOf(k.es) - 1;
  return (
    <div className="dp kn" id="kn" ref={W}>
      <div id="knh">
        <Link className="d-back" href="/toma-inventario" prefetch={false}>{DZ.back}Toma de inventario</Link>
        <header className="kn-h">
          <div><h1 tabIndex={-1} data-title={`Conteo ${k.id}`}>{queSeCuenta(k)}</h1><p><span className="num">{k.id}</span>, {bod}. {k.u}, {dia(k.fe, D.hoy)}</p></div>
          <ol className="kn-s">{["Contar", "Revisar", "Ajustar"].map((t, i) => { const y = i < z || k.es === "a"; return <li key={t} className={y ? "y" : i === z ? "z" : ""} aria-current={i === z ? "step" : undefined}>{y ? DZ.ck : <i>{i + 1}</i>}{t}</li>; })}</ol>
        </header>
      </div>
      <div className="dd-g">
        <div className="dd-l">
          {ed ? <div id="knc">
            <div className="kn-t">
              <div className="cq"><Filtros id="knq" ph="Busca o escanea un código" valor={v} cambia={setV} enter={escanea} campos={[{ k: "es", t: "Mostrar", o: [["", "Todos"], ["f", "Lo que falta contar"], ["c", "Lo ya contado"]] }, { k: "fa", t: "Familia", o: deFamilias(D) }]} /></div>
              <button type="button" className="kn-o" id="kno" aria-pressed={ojo} onClick={() => setOjo(!ojo)}>{DZ.ojo}<span>{ojo ? "Ocultar stock del sistema" : "Ver stock del sistema"}</span></button>
            </div>
            <div className="kn-g" id="kng" ref={G}>{L.map((c, i) => <Casilla key={c} k={k} c={c} ojo={ojo} cl={pg.cl(i, "kn-c")} pon={pon} sigue={sigue} />)}</div>
            <Paginas pg={pg} lista={G} />
            <p className="d-none" id="knx" role="status" hidden={L.length > 0}>Ningún producto calza con lo que buscas.</p>
          </div> : <div id="knr">{k.es === "b" ? <section><h2>Vas a contar</h2><ul className="kn-ok">{k.cs.map((c) => <li key={c}><Ft c={c} mi /><Link href={ficha(c)} prefetch={false}>{c}</Link><span>{D.P[c].d}</span></li>)}</ul></section> : revisa()}</div>}
        </div>
        <aside className="dd-r" id="kna">{mapa}{lado[k.es]()}</aside>
      </div>
      <button type="button" className="sa-bar" id="knb" hidden={!ed} onClick={() => { const d = q("#kna")!; window.scrollTo(0, d.getBoundingClientRect().top + window.scrollY - 84); d.querySelector<HTMLElement>("[data-go]")?.focus({ preventScroll: true }); }}><span>{n} de {T} contados</span><b>{n === T ? "Revisar" : "Ver avance"}</b></button>
      <div className="kn-p" id="knp" aria-hidden="true">
        <h1>Conteo {k.id}</h1><p>{queSeCuenta(k)}, {bod}. Fecha: {dmy(k.fe)}. Contó: ____________________</p>
        <table><thead><tr><th>Código</th><th>Producto</th><th>Cuántos hay</th><th>Observación</th></tr></thead><tbody>{k.cs.map((c) => { const p = empaque(D.P[c].fo); return <tr key={c}><td><b>{c}</b></td><td>{D.P[c].d + (p ? ` (${p.t})` : "")}</td><td /><td /></tr>; })}</tbody></table>
      </div>
    </div>
  );
}
