"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { activarFamiliaAction, eliminarFamiliaAction, guardarFamiliaAction, guardarSubfamiliaAction, moverProductosAction } from "@/actions/bodega";
import { codigoAuto, enCaja, errorFamilia, ICONOS, prodsDe, subsDe } from "@/lib/bodega/familias";
import { listado } from "@/lib/bodega/productos";
import type { Familia, Producto, Subfamilia } from "@/lib/bodega/tipos";
import { clave, norm, pl } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { Csv } from "./Csv";
import { Dialogo } from "./Dialogo";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { enfoca } from "./foco";
import { conCursor } from "./Formulario";
import { DZ, dz } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft, IcoFam } from "./piezas";

type Res = { ok: true } | { ok: false; error: string };
type Que = { t: "f"; o?: Familia } | { t: "s"; o?: Subfamilia; f?: string };
/** Guarda, avisa y lleva el foco a lo que quedó. */
type Guarda = (f: () => Promise<Res>, t: string, foco: string, listo?: () => void) => void;

export function Familias() {
  const D = useDatos(), { toast } = useUi(), [v, set] = useRecordado("familias", SIN_FILTRO), ul = useRef<HTMLUListElement>(null), s = norm(v.s.trim()), k = clave(v.s), [ocupado, empezar] = useTransition();
  const [caja, setCaja] = useState({ f: "", s: "", on: false }), [form, setForm] = useState<{ q: Que; on: boolean; n: number }>({ q: { t: "f" }, on: false, n: 0 }), [apaga, setApaga] = useState<{ q: Que; on: boolean }>({ q: { t: "f" }, on: false }), [nueva, setNueva] = useState("");
  const F = D.fams, hit = (p: Producto) => norm(`${p.c} ${p.d}`).includes(s) || (!!k && clave(p.c).includes(k)), deS = (x: Subfamilia) => norm(`${x.n} ${x.c}`).includes(s);
  const L = F.filter((f) => {
    const S = subsDe(D, f), o = !s || norm(`${f.n} ${f.c} ${f.d}`).includes(s) || S.some(deS) || prodsDe(D, f).some(hit);
    return o && (!v.f.es || (v.f.es === "a") === f.a) && (!v.f.mo || (v.f.mo === "s" ? enCaja(D, f, null).length > 0 : S.some((x) => !enCaja(D, f, x).length)));
  }).sort((a, b) => +b.a - +a.a);
  const pg = usePaginas(L.length, JSON.stringify(v));

  // Las cajas se deslizan a su lugar nuevo en vez de saltar.
  const antes = useRef<Map<string, number> | null>(null), cajas = () => [...(ul.current?.querySelectorAll<HTMLElement>("[data-fb],[data-ns]") ?? [])], id = (x: HTMLElement) => x.dataset.fb ?? x.dataset.ns ?? "";
  useLayoutEffect(() => {
    const R = antes.current;
    if (!R) return;
    antes.current = null;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    for (const x of cajas()) {
      const o = R.get(id(x)), n = x.getBoundingClientRect();
      if (o !== undefined && n.width && Math.abs(o - n.left) > 2) x.animate([{ transform: `translateX(${o - n.left}px)` }, { transform: "none" }], { duration: 260, easing: "ease-out" });
    }
  }, [D.fams, D.subs, D.prods]);
  const guarda: Guarda = (f, t, foco, listo) => {
    if (ocupado) return;
    empezar(async () => {
      antes.current = new Map(cajas().filter((x) => x.offsetParent).map((x) => [id(x), x.getBoundingClientRect().left]));
      const r = await f();
      if (!r.ok) { antes.current = null; toast(r.error); return; }
      toast(t); listo?.();
      if (foco) enfoca(() => document.querySelector<HTMLElement>(foco), { preventScroll: true });
    });
  };
  const abre = (q: Que) => { setCaja((x) => ({ ...x, on: false })); setForm((x) => ({ q, on: true, n: x.n + 1 })); };
  const cierra = () => { setCaja((x) => ({ ...x, on: false })); setForm((x) => ({ ...x, on: false })); setApaga((x) => ({ ...x, on: false })); };
  const ref = (q: Que) => (q.t === "s" ? `[data-fb="${q.o!.f}|${q.o!.c}"]` : `[data-of="${q.o!.c}"]`);
  const alterna = (q: Que) => {
    const o = q.o!;
    if (!o.a) { cierra(); if (q.t === "s") { const f = F.find((x) => x.c === q.o!.f)!; if (!f.a) { toast(`Primero activa la familia ${f.n}`); return; } } guarda(() => activarFamiliaAction({ t: q.t, c: o.c, on: true }), `${o.n} está activa otra vez`, ref(q)); return; }
    cierra(); setApaga({ q, on: true });
  };
  const elimina = (q: Que) => { cierra(); guarda(() => eliminarFamiliaAction({ t: q.t, c: q.o!.c }), `${q.o!.n} se eliminó`, q.t === "s" ? `[data-ns="${q.o!.f}"]` : "[data-nf]"); };
  const creada = (q: Que, c: string) => {
    if (q.o) return;
    set(SIN_FILTRO); setNueva(q.t + c);
    const fc = q.t === "f" ? c : q.f, A = F.filter((f) => f.a);
    pg.ver(q.t === "f" ? A.length : Math.max(0, A.findIndex((f) => f.c === fc)));
  };

  const una = (f: Familia, x: Subfamilia | null) => {
    const P = enCaja(D, f, x), h = !!s && ((!!x && deS(x)) || P.some(hit));
    return (
      <li key={x?.c ?? ""} className={"fm-b" + (x ? (x.a ? "" : " off") : " sin") + (h ? " hit" : "") + (x && nueva === `s${x.c}` ? " new" : "")}>
        <button type="button" data-fb={`${f.c}|${x?.c ?? ""}`} onClick={() => setCaja({ f: f.c, s: x?.c ?? "", on: true })}>
          <span className={`fm-c n${Math.min(P.length, 4)}`}>{P.length ? <>{P.slice(0, P.length > 4 ? 3 : 4).map((p) => <Ft key={p.c} c={p.c} />)}{P.length > 4 && <em className="num">+{P.length - 3}</em>}</> : <i>{DZ.caja}</i>}</span>
          <b>{x ? x.n : "Sin subfamilia"}</b><small>{x && !x.a ? "Inactiva" : P.length ? pl(P.length, "producto", "productos") : "Vacía"}</small>
        </button>
      </li>
    );
  };
  const estante = (f: Familia, j: number) => {
    // Primero lo que tiene productos; las vacías y las inactivas quedan al final.
    const S = subsDe(D, f), O = S.map((x) => ({ x, k: !x.a ? 2 : enCaja(D, f, x).length ? 0 : 1 })).sort((a, b) => a.k - b.k);
    return (
      <li key={f.c} className={pg.cl(j, "fm-r" + (f.a ? "" : " off") + (nueva === `f${f.c}` ? " new" : ""))} data-f={f.c}>
        <div className="fm-h">
          <span className="fm-i"><IcoFam f={f.n} /></span><div className="fm-t"><h2>{f.n}</h2><p>{f.d || "Sin descripción"}</p><p className="fm-n num">{!f.a && <b>Inactiva</b>}{pl(S.length, "subfamilia", "subfamilias")}, {pl(prodsDe(D, f).length, "producto", "productos")}</p></div>
          <div className="fm-a"><button type="button" className="rv-i" data-ef={f.c} aria-label={`Editar ${f.n}`} onClick={() => abre({ t: "f", o: f })}>{DZ.lapiz}Editar</button><button type="button" className="rv-i" data-of={f.c} aria-label={(f.a ? "Desactivar " : "Activar ") + f.n} onClick={() => alterna({ t: "f", o: f })}>{DZ.apagar}{f.a ? "Desactivar" : "Activar"}</button></div>
        </div>
        <ul className="fm-s">
          {O.filter((o) => !o.k).map((o) => una(f, o.x))}{enCaja(D, f, null).length > 0 && una(f, null)}{O.filter((o) => o.k).map((o) => una(f, o.x))}
          {f.a && <li className="fm-b mas"><button type="button" data-ns={f.c} aria-label={`Agregar subfamilia a ${f.n}`} onClick={() => abre({ t: "s", f: f.c })}><span className="fm-c"><i>{DZ.mas}</i></span><b>Agregar</b><small>subfamilia</small></button></li>}
        </ul>
      </li>
    );
  };
  const Z = D.prods.filter((p) => p.s === "—"), csv = (X: Familia[]) => X.flatMap((f) => {
    const e = f.a ? "Activa" : "Inactiva", z = enCaja(D, f, null), S = subsDe(D, f);
    return [...S.map((x) => { const P = enCaja(D, f, x); return [f.c, f.n, e, x.c, x.n, x.a ? "Activa" : "Inactiva", P.length, P.map((p) => p.c).join(", ")]; }), ...(z.length || !S.length ? [[f.c, f.n, e, "", z.length ? "Sin subfamilia" : "", "", z.length, z.map((p) => p.c).join(", ")]] : [])];
  });
  const fA = F.find((f) => f.c === caja.f), sA = caja.s ? (D.subs.find((x) => x.c === caja.s) ?? null) : null;
  return (
    <div className="dp cq fmx" id="fmx">
      <div className="page-head">
        <div><p className="eyebrow">Maestros<i>/</i>Familias y subfamilias</p><h1>Familias y subfamilias</h1><p className="sub">Cada estante es una familia y cada caja una subfamilia. Toca una caja para ver o mover lo que tiene.</p></div>
        <div className="actions"><Csv id="familias" nombre="familias-y-subfamilias" unidad="familias" titulos={["Código familia", "Familia", "Estado", "Código subfamilia", "Subfamilia", "Estado subfamilia", "N° de productos", "Productos"]} todo={() => csv(F)} filtrado={() => csv(L)} cuenta={(r) => new Set(r.map((x) => x[0])).size} /><button type="button" className="btn pri" data-nf="" onClick={() => abre({ t: "f" })}>{DZ.mas}Nueva familia</button></div>
      </div>
      <Filtros id="fmq" ph="Busca una familia, subfamilia o producto" valor={v} cambia={set} campos={[{ k: "es", t: "Estado", o: [["", "Todas"], ["a", "Activas"], ["i", "Inactivas"]] }, { k: "mo", t: "Mostrar", o: [["", "Todo"], ["s", "Con productos sin subfamilia"], ["v", "Con subfamilias vacías"]] }]} />
      <div id="fma">{Z.length > 0 && <p className="fm-w">{DZ.alerta}<span>{Z.length < 4 ? `${listado(Z.map((p) => p.c))} ${Z.length === 1 ? "no tiene" : "no tienen"}` : `${Z.length} productos no tienen`} subfamilia.</span><button type="button" onClick={() => setCaja({ f: F.find((f) => f.n === Z[0].f)?.c ?? "", s: "", on: true })}>Ordenar{DZ.flecha}</button></p>}</div>
      <ul className="fm-l" id="fml" ref={ul}>{L.map(estante)}</ul>
      <Paginas pg={pg} lista={ul} />
      <p className="d-none" id="fmn" role="status" hidden={L.length > 0}>Ninguna familia calza con lo que buscas.</p>
      <Dialogo fuera className="nd mvd fm-dr" id="fmd" aria-labelledby="fmdt" abierto={caja.on} cerrar={() => setCaja((x) => ({ ...x, on: false }))} foco="#fmdt">
        {fA && (!caja.s || sA) && <Adentro key={`${caja.f}|${caja.s}|${enCaja(D, fA, sA).map((p) => p.c).join()}`} f={fA} s={sA} cerrar={cierra} guarda={guarda} edita={() => abre({ t: "s", o: sA! })} alterna={() => alterna({ t: "s", o: sA! })} elimina={() => elimina({ t: "s", o: sA! })} />}
      </Dialogo>
      <Dialogo fuera className="pa-d fm-dg" id="fmg" aria-labelledby="fmgt" abierto={form.on || apaga.on} cerrar={cierra} foco={apaga.on ? "[type=submit]" : form.q.t === "s" && !form.q.o && !form.q.f ? "#fgf" : "#fgn"}>
        {apaga.q.o && !form.on ? <Apaga q={apaga.q} cerrar={cierra} acepta={() => { const { q } = apaga; cierra(); guarda(() => activarFamiliaAction({ t: q.t, c: q.o!.c, on: false }), `${q.o!.n} quedó inactiva`, ref(q)); }} />
          : form.n > 0 && <Formulario key={form.n} q={form.q} cerrar={cierra} guarda={guarda} creada={creada} elimina={() => elimina(form.q)} />}
      </Dialogo>
    </div>
  );
}

/** Una caja abierta: ver y mover sus productos. */
function Adentro({ f, s, cerrar, guarda, edita, alterna, elimina }: { f: Familia; s: Subfamilia | null; cerrar: () => void; guarda: Guarda; edita: () => void; alterna: () => void; elimina: () => void }) {
  const D = useDatos(), { toast } = useUi(), P = enCaja(D, f, s), [sel, setSel] = useState<string[]>(P.length === 1 ? [P[0].c] : []), [a, setA] = useState(""), ul = useRef<HTMLUListElement>(null), pg = usePaginas(P.length), n = sel.length;
  const mueve = () => {
    const d = ul.current?.closest("dialog");
    if (!n) { toast("Elige al menos un producto"); d?.querySelector<HTMLElement>("[data-pm]")?.focus(); return; }
    if (!a) { toast("Elige a dónde moverlos"); d?.querySelector<HTMLElement>("[data-mv2]")?.focus(); return; }
    const x = D.subs.find((y) => y.c === a)!, todo = n === P.length;
    guarda(() => moverProductosAction({ P: sel, s: a }), `${n === 1 ? `${sel[0]} ahora está` : `${n} productos ahora están`} en ${x.n}`, todo ? `[data-fb="${x.f}|${x.c}"]` : "#fmdt", todo ? cerrar : undefined);
  };
  return <>
    <div className="nd-head"><div className="gr"><h2 id="fmdt" tabIndex={-1}>{s ? s.n : "Sin subfamilia"}</h2><div className="nd-sub">{f.n + (s ? `, ${s.c}` : "") + (s && !s.a ? ", inactiva" : "")}</div></div><button type="button" className="nd-ib" data-x="" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>{DZ.x}</button></div>
    <div className="nd-scroll dp">
      {P.length ? <>
        {P.length > 1 && <label className="rd-t"><input type="checkbox" data-all="" checked={n === P.length} ref={(e) => { if (e) e.indeterminate = n > 0 && n < P.length; }} onChange={(e) => setSel(e.target.checked ? P.map((p) => p.c) : [])} /><span>Elegir todos</span></label>}
        <ul className="fm-p" ref={ul}>{P.map((p, i) => <li key={p.c} className={pg.cl(i) || undefined}><label><input type="checkbox" data-pm={p.c} checked={sel.includes(p.c)} aria-label={`Elegir ${p.c}`} onChange={(e) => setSel(e.target.checked ? [...sel, p.c] : sel.filter((c) => c !== p.c))} /><Ft c={p.c} /></label><Link href={`/ficha/${encodeURIComponent(p.c)}`} prefetch={false}><b>{p.c}</b><small>{p.d + (p.ac ? "" : ", inactivo")}</small></Link></li>)}</ul>
        <Paginas pg={pg} lista={ul} />
        <div className="fm-m">
          <label className="field"><span id="fmc">{n ? `Mover ${pl(n, "producto", "productos")} a` : "Elige qué productos mover"}</span><select className="select" data-mv2="" aria-label="Mover a" value={a} onChange={(e) => setA(e.target.value)}><option value="">Elige a dónde</option>{D.fams.filter((x) => x.a).map((x) => { const O = subsDe(D, x).filter((y) => y.a && y.c !== s?.c); return O.length > 0 && <optgroup key={x.c} label={x.n}>{O.map((y) => <option key={y.c} value={y.c}>{y.n}</option>)}</optgroup>; })}</select></label>
          <button type="button" className="btn pri" data-go2="" aria-disabled={!n || !a} onClick={mueve}>{DZ.repartir}Mover</button>
        </div>
      </> : <div className="fm-e">{DZ.caja}<b>Está vacía</b><span>Mueve productos hasta aquí desde otra caja, o elígela al agregar un producto.</span></div>}
    </div>
    {s && <div className="nd-foot">{!P.length && <button type="button" className="btn sec fm-x" data-xs={s.c} onClick={elimina}>{DZ.quitar}Eliminar</button>}<button type="button" className="btn sec" data-os={s.c} onClick={alterna}>{DZ.apagar}{s.a ? "Desactivar" : "Activar"}</button><button type="button" className="btn sec" data-es={s.c} onClick={edita}>{DZ.lapiz}Editar</button></div>}
  </>;
}

function Apaga({ q, cerrar, acepta }: { q: Que; cerrar: () => void; acepta: () => void }) {
  const D = useDatos(), o = q.o!, P = q.t === "s" ? enCaja(D, D.fams.find((f) => f.c === q.o!.f)!, q.o!) : prodsDe(D, q.o!), ns = q.t === "f" && subsDe(D, q.o!).some((s) => s.a);
  return (
    <form onSubmit={(e) => { e.preventDefault(); acepta(); }}>
      <h2 id="fmgt">Desactivar {o.n}</h2><p>No se podrá elegir en productos nuevos. Puedes activarla cuando quieras.</p>
      {P.length > 0 && <p className="fm-o">{DZ.alerta}<span>{P.length === 1 ? `${P[0].c} sigue` : `Sus ${P.length} productos siguen`} aquí y se {P.length === 1 ? "puede" : "pueden"} vender igual.{ns && " Sus subfamilias tampoco se podrán elegir."}</span></p>}
      <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cerrar}>Volver</button><button type="submit" className="btn pri">{DZ.apagar}Desactivar</button></div>
    </form>
  );
}

function Formulario({ q, cerrar, guarda, creada, elimina }: { q: Que; cerrar: () => void; guarda: Guarda; creada: (q: Que, c: string) => void; elimina: () => void }) {
  const D = useDatos(), sub = q.t === "s", o = q.o, ed = !!o, F = useRef<HTMLFormElement>(null);
  const [n, setN] = useState(o?.n ?? ""), [f, setF] = useState(q.t === "s" ? (q.o?.f ?? q.f ?? "") : ""), [d, setD] = useState(q.t === "f" ? (q.o?.d ?? "") : ""), [ic, setIc] = useState(q.t === "f" ? (q.o?.i ?? "caja") : ""), [mano, setMano] = useState(o?.c ?? ""), [int, setInt] = useState(false);
  const c = mano || codigoAuto(n, sub ? f : ""), e = errorFamilia({ n: n.trim(), c: c.trim(), f: sub ? f : null }, o, D), k = sub ? "subfamilia" : "familia";
  const P = q.t === "s" ? (q.o ? enCaja(D, D.fams.find((x) => x.c === q.o!.f)!, q.o) : []) : q.o ? prodsDe(D, q.o) : [], vacia = ed && !P.length && (q.t === "s" || !subsDe(D, q.o!).length), se = (x: "f" | "n" | "c") => (int || (x === "c" && !!mano && /existe/.test(e.c ?? "")) ? e[x] : undefined);
  const envia = (ev: React.FormEvent) => {
    ev.preventDefault(); setInt(true);
    const x = (["f", "n", "c"] as const).find((y) => e[y]);
    if (x) { F.current?.querySelector<HTMLElement>(`#fg${x}`)?.focus(); return; }
    const N = n.trim(), C = c.trim(), fam = D.fams.find((y) => y.c === f);
    guarda(() => (sub ? guardarSubfamiliaAction({ ed, c: C, n: N, f }) : guardarFamiliaAction({ ed, c: C, n: N, d: d.trim(), i: ic })), ed ? "Cambios guardados" : N + (sub ? ` ya está en ${fam!.n}` : " ya tiene su estante"), sub ? `[data-fb="${f}|${C}"]` : ed ? `[data-ef="${C}"]` : `[data-ns="${C}"]`, () => {
      cerrar(); creada(q.t === "s" ? { ...q, f } : q, C);
      if (!ed) enfoca(() => { const z = document.querySelector<HTMLElement>(sub ? `[data-fb="${f}|${C}"]` : `[data-ns="${C}"]`); if (z?.checkVisibility()) z.scrollIntoView({ block: "center" }); return z; }, { preventScroll: true });
    });
  };
  return (
    <form noValidate ref={F} onSubmit={envia}>
      <h2 id="fmgt">{ed ? "Editar" : "Nueva"} {k}</h2>
      {sub && <div className="fm-f"><label className="field"><span>Familia</span><select className="select" id="fgf" value={f} onChange={(x) => setF(x.target.value)}><option value="">Elige la familia</option>{D.fams.filter((y) => y.a || y.c === f).map((y) => <option key={y.c} value={y.c}>{y.n}</option>)}</select></label><em id="fe-f" role="alert">{se("f")}</em></div>}
      <div className="fm-2">
        <div className="fm-f"><label className="field"><span>Nombre</span><input className="input" id="fgn" value={n} maxLength={80} placeholder={`Ej: ${sub ? "Rígidos" : "Alarmas"}`} autoComplete="off" aria-describedby="fe-n" aria-invalid={int && !!e.n} onChange={(x) => setN(x.target.value)} /></label><em id="fe-n" role="alert">{se("n")}</em></div>
        <div className="fm-f"><label className="field"><span>Código</span><input className="input" id="fgc" value={c} maxLength={10} placeholder={`Ej: ${sub ? "ETQ-RIG" : "ALA"}`} autoComplete="off" spellCheck={false} aria-describedby="fe-c" aria-invalid={int && !!e.c} readOnly={ed} onChange={(x) => setMano(conCursor(x, (t) => t.toUpperCase().replace(/\s+/g, "-")))} /></label><em id="fe-c" role="alert">{se("c")}</em></div>
      </div>
      {!sub && <><label className="field"><span>Descripción <small>opcional</small></span><input className="input" id="fgd" value={d} maxLength={200} placeholder="Qué productos van aquí" autoComplete="off" onChange={(x) => setD(x.target.value)} /></label><fieldset className="fm-k"><legend>Icono</legend>{ICONOS.map(([y, t]) => <button key={y} type="button" data-ik={y} aria-pressed={y === ic} aria-label={t} title={t} onClick={() => setIc(y)}>{dz(y)}</button>)}</fieldset></>}
      <p className="fm-o" id="fgo" hidden={!(ed && sub && f && f !== (q.o as Subfamilia).f && P.length)}>{ed && sub && f && <>{DZ.alerta}<span>{P.length === 1 ? "Su producto pasa" : `Sus ${P.length} productos pasan`} también a {D.fams.find((y) => y.c === f)?.n}.</span></>}</p>
      <div className="pa-a">{vacia && <button type="button" className="rv-i" data-del="" onClick={elimina}>{DZ.quitar}Eliminar</button>}<button type="button" className="btn sec" data-x="" onClick={cerrar}>Volver</button><button type="submit" className="btn pri">{DZ.ck}{ed ? "Guardar" : "Agregar"}</button></div>
    </form>
  );
}
