"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { guardarProductoAction } from "@/actions/bodega";
import { elegible } from "@/lib/bodega/familias";
import { cambiosFicha, erroresFicha, formDe, lugares, medidasDe, repetido, UNIDAD, volumen, type FormProducto as F_ } from "@/lib/bodega/productos";
import { fm } from "@/lib/bodega/util";
import { Caja } from "./Caja";
import { useCodigo, useDatos, useMemoria, useUi } from "./contexto";
import { conCursor, SubirFoto } from "./Formulario";
import { DZ, type Icono } from "./iconos";
import { Ft, IcoFam } from "./piezas";

const FORMATOS = ["Caja x 1000", "Caja x 500", "Rollo x 305 m", "Kit"];
type Borrador = { k: string; O: F_; F: F_; file: File | null; int: boolean };

export function FormProducto({ modo, c: escrito = "" }: { modo: "n" | "e"; c?: string }) {
  const c = useCodigo(escrito);
  const D = useDatos();
  if (c && !D.P[c]) return <div className="dp pf" id="pf"><Link className="d-back" href="/productos" prefetch={false}>{DZ.back}Productos</Link><h1 className="sr">Producto no encontrado</h1><p className="d-none">No existe el producto {c}. <Link href="/productos" prefetch={false}>Ver todos los productos</Link></p></div>;
  return <Formulario modo={modo} c={c} />;
}
const Sec = ({ i, t, op, children }: { i: Icono; t: string; op?: boolean; children: ReactNode }) => <section className="pf-s"><h2>{DZ[i]}{t}{op && <> <small>opcional</small></>}</h2>{children}</section>;

function Formulario({ modo, c }: { modo: "n" | "e"; c: string }) {
  const D = useDatos(), mem = useMemoria(), { toast } = useUi(), router = useRouter(), el = useRef<HTMLFormElement>(null), [ocupado, empezar] = useTransition(), nuevo = modo === "n", k = modo + c, p = D.P[c], v = D.V[c];
  // Lo que se llevaba escrito se recupera al volver a la misma ficha.
  const [B, setB] = useState<Borrador>(() => {
    const m = mem.current.get("producto.borrador") as Borrador | undefined, nb = lugares(D.bodegas);
    if (m?.k === k && cambiosFicha(m.O, m.F, D.bodegas).length) return m;
    return { k, O: nuevo ? formDe(undefined, true, null, nb) : formDe(p, false, D.fotos[c] ?? null, nb), F: formDe(p, nuevo, D.fotos[c] ?? null, nb), file: null, int: false };
  });
  const [recupera] = useState(() => mem.current.get("producto.borrador") === B);
  useEffect(() => { if (recupera) toast("Recuperé lo que llevabas"); }, [recupera, toast]);
  useEffect(() => { mem.current.set("producto.borrador", B); }, [B, mem]);
  const olvida = () => requestAnimationFrame(() => mem.current.delete("producto.borrador"));
  const { F, O, int } = B, cambia = (x: Partial<F_>, y: Partial<Borrador> = {}) => setB((b) => ({ ...b, ...y, F: { ...b.F, ...x } }));
  const E = erroresFicha(F, nuevo, D.prods), K = cambiosFicha(O, F, D.bodegas), dup = nuevo && F.c ? repetido(F.c, D.prods) : undefined, m = medidasDe(F), er = (x: "c" | "d" | "f" | "m") => (int ? E[x] : undefined);
  const volver = c ? `/ficha/${encodeURIComponent(c)}` : "/productos", tr = !nuevo && !!v && !!(v.di || v.tr || v.re || v.rv), ini = F.b.reduce((s, x) => s + +x, 0);

  const guarda = (e: React.FormEvent) => {
    e.preventDefault();
    setB((b) => ({ ...b, int: true }));
    const x = (["c", "d", "f", "m"] as const).find((y) => E[y]);
    if (x) { toast(E[x]!); el.current?.querySelector<HTMLElement>({ c: "[data-pf=c]", d: "[data-pf=d]", f: "[data-pc=f]", m: "[data-pf=l]" }[x])?.focus(); return; }
    if (!nuevo && !K.length) { toast("Todavía no cambias nada"); return; }
    if (ocupado) return;
    empezar(async () => {
      const { ph, ...G } = F, r = await guardarProductoAction({ nuevo, F: G, ...(ph === O.ph ? {} : { ph: ph && B.file }) });
      if (!r.ok) { toast(r.error); return; }
      olvida();
      toast(nuevo ? `${r.c} ya está en el catálogo` : `Cambios guardados en ${r.c}`);
      router.push(`/ficha/${encodeURIComponent(r.c)}`);
    });
  };
  const elige = (f: string) => { if (f !== F.f) cambia({ f, s: "", ...(nuevo && f === "Servicios" ? { inv: false } : nuevo && F.f === "Servicios" ? { inv: true } : {}) }); };
  const ch = (x: "f" | "s" | "um", val: string, t: ReactNode, i?: ReactNode) => (
    <button key={val} type="button" className="d-chip" data-pc={x} data-v={val} aria-pressed={F[x] === val} onClick={() => (x === "f" ? elige(val) : cambia({ [x]: x === "s" && F.s === val ? "" : val }))}>{i}<span>{t}</span></button>
  );
  const inp = (x: "c" | "d", l: string, ph: string, y: React.InputHTMLAttributes<HTMLInputElement>, err: ReactNode) => (
    <label className="pf-f"><span>{l}</span><input className="input" data-pf={x} value={F[x]} placeholder={ph} autoComplete="off" {...y} aria-describedby={`pe-${x}`} aria-invalid={!!er(x) || (x === "c" && !!dup)} onChange={(e) => cambia({ [x]: x === "c" ? conCursor(e, (t) => t.toUpperCase().replace(/\s+/g, "-")) : e.target.value })} /><em id={`pe-${x}`} role="alert">{err}</em></label>
  );
  const dec = (x: "l" | "a" | "h" | "p", l: string) => <label className="pf-f"><span>{l}</span><input className="input num" inputMode="decimal" data-pf={x} value={F[x]} maxLength={12} autoComplete="off" onChange={(e) => cambia({ [x]: conCursor(e, (t) => t.replace(".", ",").replace(/[^\d,]/g, "")) })} /></label>;
  const uni = (x: "u" | "pu", L: string[]) => <label className="pf-f"><span>Unidad</span><select className="select" data-pf={x} value={F[x]} onChange={(e) => cambia({ [x]: e.target.value })}>{L.map((u) => <option key={u}>{u}</option>)}</select></label>;
  const fams = D.fams.filter((f) => elegible(D, f.n) || f.n === F.f), fam = D.fams.find((f) => f.n === F.f), subs = fam ? D.subs.filter((s) => s.f === fam.c && (elegible(D, fam.n, s.n) || s.n === F.s)) : [];
  const li = (y: boolean, a: string, b = "") => <li className={y ? "y" : ""}>{DZ.ck}{y ? a : b}</li>;
  const n9 = (t: string, n: number) => t.replace(/\D/g, "").slice(0, n);
  return (
    <div className="dp pf" id="pf">
      <Link className="d-back" href={volver} prefetch={false}>{DZ.back}{c || "Productos"}</Link>
      <header className="pf-h"><h1 data-title={nuevo ? "Agregar producto" : `Editar ${c}`}>{nuevo ? "Agregar producto" : `Editar ${c}`}</h1>{nuevo && c && <p>Copié los datos de {c}. Cambia el código y lo que sea distinto.</p>}</header>
      <form className="dd-g" noValidate ref={el} onSubmit={guarda}>
        <div className="dd-l">
          <Sec i="etiqueta" t="¿Qué producto es?"><div className="pf-1">
            <div className="pf-ph" id="pfp"><SubirFoto ph={F.ph} alt="Foto del producto" vacia={!nuevo && !D.fotos[c] ? <Ft c={c} dibujo /> : DZ.foto} cambia={(file, ph) => cambia({ ph }, { file })} /></div>
            <div className="pf-c">
              {nuevo ? inp("c", "Código", "Ej: SD53", { maxLength: 30, autoCapitalize: "characters", spellCheck: false }, dup ? <>Ya existe. <Link href={`/ficha/${encodeURIComponent(dup.c)}`} prefetch={false}>Ver {dup.c}</Link></> : er("c")) : <div className="pf-f"><span>Código</span><b className="pf-cod">{c}</b></div>}
              {inp("d", "Nombre", "Ej: SD-53 Master AM", { maxLength: 200 }, er("d"))}
            </div>
          </div></Sec>
          <Sec i="todas" t="¿De qué familia es?">
            <div className="d-chips pf-fa" role="group" aria-label="Familia">{fams.map((f) => ch("f", f.n, f.n, <IcoFam f={f.n} />))}</div><em className="pf-e" id="pe-f" role="alert">{er("f")}</em>
            <div id="pfs">{F.f && <><h3>Subfamilia <small>opcional</small></h3><div className="d-chips" role="group" aria-label="Subfamilia">{subs.map((s) => ch("s", s.n, s.n))}</div></>}</div>
          </Sec>
          <Sec i="caja" t="¿Cómo se maneja?">
            <div className="pf-2" role="group" aria-label="¿Lleva stock?">
              <button type="button" data-pc="inv" data-v="true" aria-pressed={F.inv} onClick={() => cambia({ inv: true })}>{DZ.lugar}<span><b>Lleva stock</b><small>Se cuenta, se reserva y se descuenta</small></span></button>
              <button type="button" data-pc="inv" data-v="false" aria-pressed={!F.inv} disabled={tr} onClick={() => cambia({ inv: false })}>{DZ.Servicio}<span><b>No lleva stock</b><small>{tr ? "No se puede mientras tenga stock" : "Instalación, viáticos y otros servicios"}</small></span></button>
            </div>
            <div className="pf-r">
              <div><h3>Se cuenta por</h3><div className="d-chips" role="group" aria-label="Unidad">{Object.keys(UNIDAD).map((u) => ch("um", u, UNIDAD[u]))}</div></div>
              <div><h3>Se vende por <small>opcional</small></h3><input className="input" data-pf="fo" value={F.fo} placeholder="Ej: Caja x 100" aria-label="Se vende por" maxLength={60} autoComplete="off" onChange={(e) => cambia({ fo: e.target.value })} /><div className="pf-sg">{FORMATOS.map((x) => <button key={x} type="button" data-fo={x} onClick={() => cambia({ fo: x })}>{x}</button>)}</div></div>
            </div>
          </Sec>
          <div id="pfk">{F.inv && <Sec i="lugar" t="Stock"><div className="pf-r">
            <div><h3>Avisar cuando baje de</h3><input className="input num pf-n" data-pf="mi" inputMode="numeric" value={F.mi ? fm(F.mi) : ""} placeholder="Ej: 6" aria-label="Stock mínimo" autoComplete="off" onChange={(e) => cambia({ mi: n9(e.target.value, 9).replace(/^0+/, "") })} /><p className="pf-t">Bajo ese número sale en Stock crítico y se avisa por correo.</p></div>
            <div>{nuevo ? <><h3>¿Ya tienes en bodega? <small>opcional</small></h3><div className="pf-b">{D.enUso.map((b) => <label key={b.x}><span>{b.n}</span><input className="input num" inputMode="numeric" data-pb={b.x} value={F.b[b.x] ? fm(+F.b[b.x]) : ""} placeholder="0" autoComplete="off" onChange={(e) => { const x = [...F.b]; x[b.x] = n9(e.target.value, 8); cambia({ b: x }); }} /></label>)}</div></>
              : <><h3>Hay ahora</h3><p className="pf-now"><b className="num">{fm(v?.di ?? 0)}</b> en bodega</p><p className="pf-t">Cambia con entradas, salidas y conteos, no desde aquí.</p></>}</div>
          </div></Sec>}</div>
          <Sec i="regla" t="Medidas" op><div className="pf-m">
            <div>
              <div className="seg" role="group" aria-label="Qué se mide">{[["Producto", "El producto"], ["Embalaje", "Con embalaje"]].map(([x, t]) => <button key={x} type="button" data-pc="mt" data-v={x} aria-pressed={F.mt === x} onClick={() => cambia({ mt: x })}>{t}</button>)}</div>
              <div className="pf-4">{dec("l", "Largo")}{dec("a", "Ancho")}{dec("h", "Alto")}{uni("u", ["cm", "mm", "m"])}{dec("p", "Peso")}{uni("pu", ["kg", "g"])}</div><em className="pf-e" id="pe-m" role="alert">{er("m")}</em>
            </div>
            <div id="pfb"><Caja m={m} /><p>{m && volumen(m) ? `Ocupa ${volumen(m)}` : "Así se verá la caja"}</p></div>
          </div></Sec>
        </div>
        <aside className="dd-r pf-a">
          <div className="pf-v" id="pfv">
            <div className="pr-f">{!nuevo && !F.ph && !D.fotos[c] ? <Ft c={c} /> : <span className="ico ft">{F.ph ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={F.ph} alt="" /> : F.f ? <IcoFam f={F.f} /> : DZ.caja}</span>}</div>
            <div className="pr-n"><b>{F.c || "Código"}</b><span>{F.d || "Nombre del producto"}</span><small>{F.f ? F.f + (F.s ? `, ${F.s}` : "") : "Sin familia"}</small></div>
          </div>
          <div className="sum" id="pfu" aria-live="polite">{nuevo ? (
            <ul className="ck">{li(!E.c, "Código libre", dup ? "Ese código ya existe" : "Falta el código")}{li(!E.d, "Nombre listo", "Falta el nombre")}{li(!E.f, "Familia elegida", "Falta la familia")}{E.m ? li(false, "", "Medidas incompletas") : m && li(true, "Con medidas")}{ini > 0 && F.inv && li(true, `Parte con ${fm(ini)} en stock`)}</ul>
          ) : K.length ? <>
            <h2>{K.length === 1 ? "1 cambio" : `${K.length} cambios`}</h2><dl className="pf-x">{K.map((x) => <div key={x[0]}><dt>{x[0]}</dt><dd>{x[1] && <><s>{x[1]}</s> </>}{x[2]}</dd></div>)}</dl>
            {F.mi && v && F.mi !== O.mi && v.di < +F.mi && <p className="pf-w">Hay {fm(v.di)}, así que quedará bajo el mínimo.</p>}
          </> : <><h2>Sin cambios</h2><p>Lo que cambies aparecerá aquí antes de guardar.</p></>}</div>
          <button type="submit" className="btn pri" aria-disabled={Object.keys(E).length > 0 || (!nuevo && !K.length)}>{DZ.ck}{nuevo ? "Agregar producto" : "Guardar cambios"}</button><Link className="btn sec" href={volver} prefetch={false} data-can="" onClick={olvida}>Cancelar</Link>
        </aside>
      </form>
    </div>
  );
}
