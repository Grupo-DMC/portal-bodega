"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { despacharAction } from "@/actions/bodega";
import { corta, type Cot } from "@/lib/bodega/stock";
import { dmy, fm, vence } from "@/lib/bodega/util";
import { useLlave } from "./llave";
import { useDatos, useUi } from "./contexto";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Camion, Ft } from "./piezas";

type Datos = ReturnType<typeof useDatos>;
/** `b` de dónde sale, `m` cuánto de ahí, `o` cuánto de la otra (si `x`), `ex` mandar más de una línea completa, `w` por qué va de más. */
type Linea = { c: string; b: number; m: number; o: number; x: boolean; ex: boolean; w: string };
const DOCS = [["cot", "Cotización", ""], ["guia", "Guía de despacho", "45932"], ["oc", "Orden de compra", "4500123877"], ["hep", "HEP", "HEP-88120"]] as const;
type Campo = (typeof DOCS)[number][0];
const num = (s: string) => +s.replace(/\D/g, "").slice(0, 8);

/** La bodega con más stock (la primera si empatan); con `menos`, la mejor de las otras. −1 si no hay otra. */
function mejor(D: Pick<Datos, "guardan" | "V">, c: string, menos = -1): number {
  const s = D.V[c]?.b ?? [], G = D.guardan.filter((b) => b.x !== menos);
  return G.length ? G.reduce((a, b) => ((s[b.x] ?? 0) > (s[a.x] ?? 0) ? b : a)).x : menos < 0 ? 0 : -1;
}
/** Al subir de a pasos se detiene justo en lo pendiente antes de pasarse. */
function freno(k: "s" | "t", l: { m: number; o: number; p: number; paso: number }, v: number, s: 1 | -1): number {
  const n = v + l.paso * s;
  return k === "s" && l.m < l.p - l.o && n > l.p - l.o ? l.p - l.o : n;
}

export function Despachar({ id }: { id: string }) {
  const D = useDatos(), c = D.C[id];
  if (!c) return <div className="dp" id="dd"><h1 className="sr">Cotización no encontrada</h1><p className="d-none">No existe la cotización {id}. <Link href="/despacho" prefetch={false}>Volver a Despacho</Link></p></div>;
  return <Carga c0={c} />;
}

function Carga({ c0 }: { c0: Cot }) {
  const llave = useLlave();
  const vivo = useDatos(), { toast } = useUi(), caja = useRef<HTMLDivElement>(null), [ocupado, empezar] = useTransition();
  // Al confirmar, la pantalla se queda con lo que había: el stock ya cambió, pero el resumen es de esta carga.
  const [quieto, setQuieto] = useState<Datos | null>(null), [listo, setListo] = useState(false);
  const D = quieto ?? vivo, c = D.C[c0.id] ?? c0, act = c.di != null, hot = act && c.di! <= 8;
  const nueva = (cod: string): Linea => ({ c: cod, b: mejor(D, cod), m: 0, o: 0, x: false, ex: false, w: "" });
  const [L, setL] = useState<Linea[]>(() => D.itemsStock(c).map((i) => nueva(i[0])));
  const [docs, setDocs] = useState<Record<Campo, string>>({ cot: c.id, guia: "", oc: "", hep: "" }), [ob, setOb] = useState("");
  const foco = (s: string) => enfoca(() => caja.current?.querySelector<HTMLElement>(s));
  const nom = (x: number) => D.bodegas.find((b) => b.x === x)!;

  // Todo lo que se muestra sale de aquí, con el stock de este momento.
  const F = D.itemsStock(c).map((i) => {
    const l = L.find((k) => k.c === i[0]) ?? nueva(i[0]), v = D.V[i[0]], s = v?.b ?? [], h = s[l.b] ?? 0, b2 = mejor(D, i[0], l.b), o2 = b2 < 0 ? 0 : (s[b2] ?? 0);
    const m = Math.min(l.m, h), o = l.x ? Math.min(l.o, o2) : 0, q = m + o, n = i[1], d = i[2], p = Math.max(0, n - d), mia = v?.rc.find((r) => r[0] === c.id)?.[2] ?? 0;
    return { ...l, m, o, q, n, d, p, h, b2, o2, s, sobra: Math.max(0, q - p), ajeno: v ? Math.max(0, q - (v.di - (v.re - mia))) : 0, paso: n >= 1000 ? 1000 : n >= 100 ? 10 : 1 };
  });
  type Fila = (typeof F)[number];
  const pon = (cod: string, x: Partial<Linea>) => setL((A) => (A.some((l) => l.c === cod) ? A : [...A, nueva(cod)]).map((l) => {
    if (l.c !== cod) return l;
    const k = { ...l, ...x }, s = D.V[cod]?.b ?? [], p = F.find((f) => f.c === cod)!.p, b2 = mejor(D, cod, k.b);
    k.m = Math.max(0, Math.min(s[k.b] ?? 0, k.m));
    k.o = Math.max(0, Math.min(b2 < 0 ? 0 : (s[b2] ?? 0), k.o));
    if (k.m + k.o <= p) k.w = "";
    return k;
  }));
  const todo = (l: Fila) => { if (l.p) { const m = Math.min(l.p, l.h); pon(l.c, { m, o: l.x ? l.p - m : 0 }); } };

  const go = F.filter((l) => l.q), pe = F.filter((l) => l.p > l.q), ma = F.filter((l) => l.sobra), sin = ma.filter((l) => !l.w.trim());
  const dv = DOCS.filter(([k]) => docs[k].trim()), dn = dv.map(([k, t]) => `${t} ${docs[k].trim()}`).join(", ");
  const sv = c.it.filter((i) => !D.P[i[0]]?.inv);

  const confirma = () => {
    if (sin.length) { toast(`Explica por qué va de más ${sin[0].c}`); foco(`.ln[data-i="${F.indexOf(sin[0])}"] [data-pq]`); return; }
    if (!go.length) { toast("Indica cuánto sale de al menos un producto"); foco(".st:not([hidden]) input"); return; }
    if (ocupado) return;
    setQuieto(D);
    empezar(async () => {
      const x = {
        cot: c.id, ob: ob.trim(), docs: { ...docs, cot: "" },
        L: go.map((l) => ({ c: l.c, w: l.w.trim(), de: [[l.b, l.m], [l.b2, l.o]].filter((k) => k[1]) })),
      }, r = await despacharAction({ ...x, llave: llave.de(x) });
      if (r.ok) { llave.lista(); setListo(true); foco("#dsum .btn"); } else { setQuieto(null); toast(r.error); }
    });
  };

  const paso = (k: "s" | "t", l: Fila, v: number, tope: number, extra: string, hidden?: boolean) => {
    const cambia = (n: number) => pon(l.c, k === "s" ? { m: n } : { o: n });
    const boton = (s: 1 | -1) => ({ type: "button" as const, "data-s": k === "s" ? s : undefined, "data-t": k === "t" ? s : undefined, onClick: () => cambia(freno(k, l, v, s)) });
    return (
      <div className="st" hidden={hidden}>
        <button {...boton(-1)} aria-label={`Quitar ${l.c}${extra}`} disabled={!v}>{DZ.menos}</button>
        <input inputMode="numeric" value={fm(v)} data-ns={k === "s" ? "" : undefined} data-nt={k === "t" ? "" : undefined} aria-label={`Cantidad de ${l.c}${extra}`} onFocus={(e) => e.target.select()}
          onChange={(e) => { const n = num(e.target.value); if (n > tope) toast(`${nom(k === "s" ? l.b : l.b2).n} tiene ${fm(tope)} de ${l.c}`); cambia(n); }} />
        <button {...boton(1)} aria-label={`Agregar ${l.c}${extra}`} disabled={v >= tope}>{DZ.mas}</button>
      </div>
    );
  };
  const linea = (l: Fila, i: number) => {
    const done = !l.p, ver = !done || l.ex, corto = l.p > 0 && l.p > l.h, pd = l.p - l.h - (l.x ? l.o2 : 0), avisa = corto && (!l.x || pd > 0), en = (s: string) => `.ln[data-i="${i}"] ${s}`;
    const quedan = pd === 1 ? "Quedaría 1 pendiente." : `Quedarían ${fm(pd)} pendientes.`;
    return (
      <li key={l.c} className={"ln" + (done ? " done" : "") + (l.q > 0 ? " on" : "")} data-i={i}>
        <Ft c={l.c} /><div className="nm"><b>{l.c}</b><span>{D.P[l.c].d}</span></div>
        <div className="pe"><b className="num">{done ? "Completo" : `${fm(l.p)} por despachar`}</b><span className="num">{l.d ? `Ya salieron ${fm(l.d)} de ${fm(l.n)}` : `Cotizado ${fm(l.n)}`}</span></div>
        {act && <>
          {done && <button type="button" className="mas" data-ex="" hidden={l.ex} onClick={() => { pon(l.c, { ex: true }); foco(en("[data-ns]")); }}>{DZ.mas}Mandar más</button>}
          <label className="or" hidden={!ver}><span>Sale de</span>
            <select className="select" value={l.b} onChange={(e) => pon(l.c, { b: +e.target.value, x: false, o: 0, m: Math.min(l.m, l.p || l.m) })}>
              {D.guardan.filter((b) => l.s[b.x]).map((b) => <option key={b.x} value={b.x}>{`${corta(b)}, hay ${fm(l.s[b.x])}`}</option>)}
            </select>
          </label>
          {paso("s", l, l.m, l.h, "", !ver)}
          {!done && <button type="button" className="all" onClick={() => todo(l)}>Todo</button>}
          <div className="xb" hidden={!l.x}>
            <span>También de {l.b2 < 0 ? "" : corta(nom(l.b2))}<small className="num">Hay {fm(l.o2)}</small></span>
            {paso("t", l, l.o, l.o2, ", de la otra bodega")}
            <button type="button" className="rm" data-xo="" aria-label={`No sacar ${l.c} de la otra bodega`} onClick={() => { pon(l.c, { x: false, o: 0 }); foco(en(corto && l.o2 ? "[data-ad]" : "[data-ns]")); }}>{DZ.quitar}</button>
          </div>
          <p className="wa" hidden={!avisa}>
            <span>{!corto ? "" : l.x ? `Entre las dos bodegas hay ${fm(l.h + l.o2)}. ${quedan}` : !l.o2 ? `${nom(l.b).n} solo tiene ${fm(l.h)} y la otra no tiene. ${quedan}` : `${nom(l.b).n} solo tiene ${fm(l.h)}. Hay ${fm(l.o2)} en ${corta(nom(l.b2))}.`}</span>
            <button type="button" data-ad="" hidden={l.x || !l.o2 || !corto} onClick={() => { pon(l.c, { x: true, m: l.h, o: l.p - l.h }); foco(en("[data-nt]")); }}>{DZ.mas}<span>{l.b2 < 0 ? "" : `Agregar ${fm(Math.min(l.o2, l.p - l.h))} de ${corta(nom(l.b2))}`}</span></button>
          </p>
          <div className="xs" hidden={!l.sobra}>
            <label><span>{`Van ${fm(l.sobra)} más de lo cotizado. ¿Por qué?`}</span><input className="input" data-pq="" maxLength={200} placeholder="Ej: el cliente pidió 2 de repuesto" autoComplete="off" value={l.w} onChange={(e) => pon(l.c, { w: e.target.value })} /></label>
            <p hidden={!(l.sobra && l.ajeno)}>{`Ojo: ${l.ajeno === 1 ? "1 está reservado" : `${fm(l.ajeno)} están reservados`} para otras cotizaciones.`}</p>
          </div>
        </>}
      </li>
    );
  };

  return (
    <div className="dp" id="dd" ref={caja}>
      <Link className="d-back" href="/despacho" prefetch={false}>{DZ.back}Despacho</Link>
      <header className="dd-h">
        <div><h1 data-title={c.id}>{c.cl}</h1><p><b className="num">{c.id}</b>{c.ob && <span>{c.ob}</span>}</p></div>
        <dl><div><dt>Ejecutivo</dt><dd>{c.ej}</dd></div><div><dt>Aprobada</dt><dd className="num">{dmy(c.ap)}</dd></div><div><dt>Reserva</dt><dd className={"num" + (hot ? " hot" : "")}>{act ? vence(c.di!) : `Venció el ${dmy(c.ve)}`}</dd></div></dl>
      </header>
      <div className={"dd-g" + (listo ? " sent" : "")}>
        <div className="dd-l" inert={listo}>
          <section>
            <div className="b-h"><h2>Qué se carga</h2>{act && <button type="button" className="btn sec sm" id="dall" onClick={() => F.forEach(todo)}>Cargar todo</button>}</div>
            <ul className="lns">{F.map(linea)}</ul>
            {sv.length > 0 && <p className="sv"><span className="ico">{DZ.Servicio}</span><span>{sv.map((i) => `${D.P[i[0]]?.d ?? i[0]} (${i[1]})`).join(" y ") + (sv.length > 1 ? " no descuentan stock" : " no descuenta stock") + (act ? (sv.length > 1 ? ". Se dan por entregados al confirmar." : ". Se da por entregada al confirmar.") : ".")}</span></p>}
          </section>
          {act && <section>
            <div className="b-h"><h2>Documento</h2><span className="muted">La cotización ya va puesta</span></div>
            <div className="docs">
              {DOCS.map(([k, t, ej]) => <label key={k}><span className="dc">{DZ[k]}{t}</span><input className="input" data-doc={t} readOnly={k === "cot"} placeholder={ej ? `Ej: ${ej}` : undefined} maxLength={40} autoComplete="off" value={docs[k]} onChange={(e) => setDocs({ ...docs, [k]: e.target.value })} /></label>)}
              <label className="w"><span className="dc">{DZ.nota}Observación <i>opcional</i></span><input className="input" maxLength={300} autoComplete="off" value={ob} onChange={(e) => setOb(e.target.value)} /></label>
            </div>
          </section>}
        </div>
        <aside className="dd-r">
          <div className={"road big" + (listo ? " bye" : "")} id="dtr"><Camion lab hot={hot} cols={F.map((l) => { const a = Math.min(1, l.d / l.n); return { c: l.c, a, b: Math.min(1 - a, l.q / l.n) }; })} /></div>
          <div id="dsum" aria-live="polite">
            {!act ? <><h2>Cotización {c.es.toLowerCase()}</h2><p>{`No se puede despachar. Salió el ${c.pc}% de lo cotizado.`}</p></>
              : listo ? <>
                <h2>Despacho confirmado</h2><p>{`${dn}. ${c.id} queda ${pe.length ? "parcial" : "completa"}.`}</p>
                {go.filter((l) => l.m && l.o).map((l) => <p key={l.c}>{`${l.c}: ${fm(l.m)} de ${corta(nom(l.b))} y ${fm(l.o)} de ${corta(nom(l.b2))}.`}</p>)}
                {ma.map((l) => <p key={l.c}>{`${l.c} lleva ${fm(l.sobra)} de más: ${l.w.trim()}.`}</p>)}
                <Link className="btn pri" href="/despacho" prefetch={false}>Despachar otra</Link>
              </> : <>
                <h2>{!go.length ? "Camión vacío" : pe.length ? "Queda parcial" : "Queda completa"}</h2>
                <p>{!go.length ? "Indica cuánto sale de cada producto." : (go.length === 1 ? "Sale 1 producto. " : `Salen ${go.length} productos. `) + (pe.length ? `Quedan pendientes: ${pe.map((l) => `${l.c} (${fm(l.p - l.q)})`).join(", ")}.` : "No queda nada pendiente.") + (ma.length ? ` Va de más: ${ma.map((l) => `${l.c} (${fm(l.sobra)})`).join(", ")}.` : "")}</p>
                <ul className="ck">
                  <li className={go.length ? "y" : ""}>{DZ.ck}{go.length ? "Cantidades listas" : "Faltan las cantidades"}</li>
                  {ma.length > 0 && <li className={sin.length ? "" : "y"}>{DZ.ck}{sin.length ? "Falta explicar por qué va de más" : "Explicado por qué va de más"}</li>}
                  <li className="y">{DZ.ck}{dv.map((d) => d[1]).join(", ")}</li>
                </ul>
                {go.length > 0 && dv.length === 1 && <p className="muted">Va solo con la cotización. Si ya tienes la guía, agrégala.</p>}
              </>}
          </div>
          {!act ? <Link className="btn sec" href="/despacho" prefetch={false}>Elegir otra cotización</Link>
            : !listo && <button type="button" className="btn pri" id="dok" aria-disabled={!(go.length && !sin.length)} onClick={confirma}>{DZ.camion}Confirmar despacho</button>}
        </aside>
      </div>
    </div>
  );
}
