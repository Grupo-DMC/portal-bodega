"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { eliminarBodegaAction, guardarBodegaAction } from "@/actions/bodega";
import { cambiosBodega, erroresBodega, formBodega, sinUso, USO, type FormBodega as F_ } from "@/lib/bodega/auditoria";
import type { Bodega, TipoBodega } from "@/lib/bodega/tipos";
import { iniciales, pl } from "@/lib/bodega/util";
import { DibBodega, enMapa, NoExiste, rutaBodega } from "./Bodegas";
import { useDatos, useMemoria, useUi } from "./contexto";
import { conCursor, SubirFoto } from "./Formulario";
import { DZ, type Icono } from "./iconos";

type Borrador = { k: string; O: F_; F: F_; file: File | null; int: boolean };
export function FormBodega({ c = "" }: { c?: string }) {
  const D = useDatos(), b = D.bodegas.find((k) => k.c === c);
  return <div className="dp pf" id="bdo">{c && !b ? <NoExiste c={c} /> : <Formulario b={b} />}</div>;
}
const Sec = ({ i, t, children }: { i: Icono; t: string; children: ReactNode }) => <section className="pf-s"><h2>{DZ[i]}{t}</h2>{children}</section>;

function Formulario({ b }: { b?: Bodega }) {
  const D = useDatos(), mem = useMemoria(), { toast } = useUi(), router = useRouter(), el = useRef<HTMLFormElement>(null), [ocupado, empezar] = useTransition(), k = b?.c ?? "";
  // Lo que se llevaba escrito se recupera al volver a la misma bodega.
  const [B, setB] = useState<Borrador>(() => {
    const m = mem.current.get("bodega.borrador") as Borrador | undefined;
    return m?.k === k && cambiosBodega(m.O, m.F).length ? m : { k, O: formBodega(b), F: formBodega(b), file: null, int: false };
  });
  const [recupera] = useState(() => mem.current.get("bodega.borrador") === B);
  useEffect(() => { if (recupera) toast("Recuperé lo que llevabas"); }, [recupera, toast]);
  useEffect(() => { mem.current.set("bodega.borrador", B); }, [B, mem]);
  const olvida = () => requestAnimationFrame(() => mem.current.delete("bodega.borrador"));
  const { F, O, int } = B, cambia = (x: Partial<F_>, y: Partial<Borrador> = {}) => setB((z) => ({ ...z, ...y, F: { ...z.F, ...x } }));
  const E = erroresBodega(F, b, D.bodegas), K = cambiosBodega(O, F), libre = !b || sinUso(D, b), volver = b ? rutaBodega(b.c) : "/maestros/bodegas", er = (x: "n" | "c" | "r") => (int || (x === "c" && /ya lo usa/.test(E.c ?? "")) ? E[x] : undefined);

  const guarda = (e: React.FormEvent) => {
    e.preventDefault();
    setB((z) => ({ ...z, int: true }));
    const x = (["n", "c", "r"] as const).find((y) => E[y]);
    if (x) { toast(E[x]!); el.current?.querySelector<HTMLElement>(x === "r" ? "[data-rs]" : `[data-pf=${x}]`)?.focus(); return; }
    if (b && !K.length) { toast("Todavía no cambias nada"); return; }
    if (ocupado) return;
    empezar(async () => {
      const { ph, ...G } = F, r = await guardarBodegaAction({ ed: !!b, F: G, ...(ph === O.ph ? {} : { ph: ph && B.file }) });
      if (!r.ok) { toast(r.error); return; }
      olvida();
      toast(b ? "Cambios guardados" : `${F.n.trim()} ya está creada`);
      router.push(rutaBodega(r.c));
    });
  };
  const elimina = () => {
    if (ocupado || !b) return;
    empezar(async () => {
      const r = await eliminarBodegaAction({ c: b.c });
      if (!r.ok) { toast(r.error); return; }
      olvida(); toast(`${b.n} se eliminó`); router.push("/maestros/bodegas");
    });
  };
  const inp = (x: "n" | "c" | "d", l: string, ph: string, y: React.InputHTMLAttributes<HTMLInputElement>) => {
    const t = x === "d" ? undefined : er(x);
    return <label className="pf-f"><span>{l}</span><input className="input" data-pf={x} value={F[x]} placeholder={ph} autoComplete="off" {...y} aria-describedby={`be-${x}`} aria-invalid={!!t} onChange={(e) => cambia({ [x]: x === "c" ? conCursor(e, (z) => z.toUpperCase().replace(/\s+/g, "-")) : e.target.value })} /><em id={`be-${x}`} role="alert">{t}</em></label>;
  };
  const li = (x: "n" | "c" | "r", si: string, no: string) => <li className={E[x] ? "" : "y"}>{DZ.ck}{E[x] ? no : si}</li>;
  return <>
    <Link className="d-back" href={volver} prefetch={false}>{DZ.back}{b ? b.n : "Bodegas"}</Link>
    <header className="pf-h"><h1 data-title={b ? `Editar ${b.n}` : "Agregar bodega"}>{b ? `Editar ${b.n}` : "Agregar bodega"}</h1></header>
    <form className="dd-g" noValidate ref={el} onSubmit={guarda}>
      <div className="dd-l">
        <Sec i="lugar" t="¿Qué bodega es?"><div className="pf-1">
          <div className="pf-ph" id="bdp"><SubirFoto ph={F.ph} alt="Foto de la bodega" vacia={DZ.foto} cambia={(file, ph) => cambia({ ph }, { file })} /></div>
          <div className="pf-c">{inp("n", "Nombre", "Ej: Bodega Valparaíso", { maxLength: 80 })}{b ? <div className="pf-f"><span>Código</span><b className="pf-cod">{b.c}</b></div> : inp("c", "Código", "Ej: BV", { maxLength: 10, spellCheck: false })}</div>
        </div></Sec>
        <Sec i="caja" t="¿Para qué se usa?"><div className="pf-2 bd-3" role="group" aria-label="Para qué se usa">{(Object.keys(USO) as TipoBodega[]).map((t) => <button key={t} type="button" data-ty={t} aria-pressed={F.t === t} disabled={!libre && F.t !== t} onClick={() => cambia({ t })}>{DZ[USO[t][0]]}<span><b>{USO[t][1]}</b><small>{USO[t][2]}</small></span></button>)}</div></Sec>
        <Sec i="pin" t="¿Dónde queda?">{inp("d", "Dirección", "Ej: Madrid 1269, Santiago", { maxLength: 200 })}<a className="bd-m" id="bdm" target="_blank" rel="noopener" hidden={!F.d.trim()} href={enMapa(F.d)}>{DZ.pin}Ver en el mapa</a></Sec>
        <Sec i="persona" t="¿Quién responde por ella?"><div className="bd-z" role="group" aria-label="Responsable">{D.responsables.map((n) => <button key={n} type="button" data-rs={n} aria-pressed={F.r === n} onClick={() => cambia({ r: n })}><span className="avatar" aria-hidden="true">{iniciales(n)}</span><b>{n}</b></button>)}</div><em id="be-r" role="alert">{er("r")}</em></Sec>
      </div>
      <aside className="dd-r pf-a">
        <div className="bd-v" id="bdv"><DibBodega b={{ c: F.c, t: F.t, x: b?.x ?? -1, ph: F.ph ?? undefined }} n={6} /><div className="pr-n"><b>{F.n || "Nombre de la bodega"}</b><span>{F.d || "Sin dirección"}</span><small>{F.r || "Sin responsable"}</small></div></div>
        <div className="sum" id="bdu" aria-live="polite">{b ? (K.length ? <><h2>{pl(K.length, "cambio", "cambios")}</h2><dl className="pf-x">{K.map((x) => <div key={x[0]}><dt>{x[0]}</dt><dd><s>{x[1]}</s> {x[2]}</dd></div>)}</dl></> : <><h2>Sin cambios</h2><p>Lo que cambies aparecerá aquí antes de guardar.</p></>)
          : <ul className="ck">{li("n", "Nombre listo", "Falta el nombre")}{li("c", "Código libre", F.c ? "Revisa el código" : "Falta el código")}{li("r", "Con responsable", "Falta el responsable")}</ul>}</div>
        <button type="submit" className="btn pri" aria-disabled={Object.keys(E).length > 0 || (!!b && !K.length)}>{DZ.ck}{b ? "Guardar cambios" : "Agregar bodega"}</button><Link className="btn sec" href={volver} prefetch={false} data-can="" onClick={olvida}>Cancelar</Link>
        {b && libre && <button type="button" className="rv-i bd-x" data-del="" onClick={elimina}>{DZ.quitar}Eliminar bodega</button>}
      </aside>
    </form>
  </>;
}
