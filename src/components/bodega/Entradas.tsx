"use client";

import { useRef, useState, useTransition } from "react";
import { ingresarAction, recordarCodigoAction } from "@/actions/bodega";
import { leerPlanilla, parecido, type FilaPlanilla } from "@/lib/bodega/planilla";
import { clave, fm } from "@/lib/bodega/util";
import { useLlave } from "./llave";
import { useDatos, useRecordado, useUi } from "./contexto";
import { DevolucionCliente } from "./DevolucionCliente";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft, Pallet } from "./piezas";

/** `c` producto nuestro, `m` reconocido por un código recordado, `s` sugerencia, `x` no se ingresa, `ed` eligiendo de nuevo, `man` agregada a mano. */
type Fila = FilaPlanilla & { i: number; c: string | null; m: boolean; s: string | null; x: boolean; ed: boolean; man: boolean };
type Campo = "prov" | "bod" | "pl" | "fac" | "cot";
type Ingreso = { abierto: boolean; src: string; L: Fila[]; d: Record<Campo, string> };
const VACIO: Ingreso = { abierto: false, src: "", L: [], d: { prov: "", bod: "", pl: "", fac: "", cot: "" } };
const NOMBRE = { prov: "proveedor", pl: "packing list", fac: "factura o DI" } as const;
const EJEMPLO = "/packing-list-ejemplo.xlsx";
const lista = (l: Fila) => !!l.c && !l.ed;

export function Entradas() {
  const [t, setT] = useRecordado<0 | 1>("entradas.tipo", 0), tabs = useRef<HTMLDivElement>(null);
  const tab = (i: 0 | 1, ico: React.ReactNode, a: string, b: string) => (
    <button type="button" role="tab" id={`ent${i + 1}`} aria-controls={`enp${i + 1}`} aria-selected={t === i} onClick={() => setT(i)}
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const o = (1 - i) as 0 | 1; setT(o); tabs.current?.querySelector<HTMLElement>(`#ent${o + 1}`)?.focus(); } }}>{ico}<span><b>{a}</b><small>{b}</small></span></button>
  );
  return (
    <div className="dp en">
      <div className="page-head"><div><p className="eyebrow">Operación<i>/</i>Entradas</p><h1>Entradas</h1></div></div>
      <div className="en-m" role="tablist" aria-label="Tipo de entrada" ref={tabs}>{tab(0, DZ.llega, "Llegó mercadería", "Con el Excel del packing list")}{tab(1, DZ.vuelve, "Devolución de cliente", "Con el N° de cotización")}</div>
      <Packing oculto={t !== 0} />
      <div role="tabpanel" id="enp2" aria-labelledby="ent2" hidden={t !== 1}><DevolucionCliente /></div>
    </div>
  );
}

function Packing({ oculto }: { oculto: boolean }) {
  const llave = useLlave();
  const vivo = useDatos(), { toast } = useUi(), [guardado, pon] = useRecordado("entradas.ingreso", VACIO), [err, setErr] = useState(""), [sobre, setSobre] = useState(0), [ocupado, empezar] = useTransition();
  // Confirmado: se sigue viendo lo que se ingresó, con el stock de ese momento.
  const [fin, setFin] = useState<{ E: Ingreso; D: typeof vivo; ok: boolean } | null>(null);
  const D = fin?.D ?? vivo, E = fin?.E ?? guardado, { L, d } = E, listo = !!fin?.ok;
  const caja = useRef<HTMLDivElement>(null), archivo = useRef<HTMLInputElement>(null), ul = useRef<HTMLUListElement>(null), pg = usePaginas(L.length);
  const foco = (s: string) => enfoca(() => caja.current?.querySelector<HTMLElement>(s));
  const cat = D.activos.map((c) => D.P[c]);

  const abre = (R: FilaPlanilla[], src: string, x?: Partial<Ingreso["d"]>) => {
    const N = R.map((r, i): Fila => {
      const k = clave(r.fc), propio = cat.find((p) => clave(p.c) === k)?.c, rec = k ? D.codigos[k] : undefined, c = propio ?? (rec && D.V[rec] ? rec : null);
      return { ...r, i, c, m: !propio && !!c, s: c ? null : parecido(r, cat), x: false, ed: false, man: false };
    }).sort((a, b) => +!!a.c - +!!b.c);
    pon({ abierto: true, src, L: N, d: { ...VACIO.d, ...x } });
  };
  const lee = async (f: File | undefined, x?: Partial<Ingreso["d"]>) => {
    if (!f) return;
    setErr("");
    const r = await leerPlanilla(f);
    if (archivo.current) archivo.current.value = "";
    if (typeof r === "string") setErr(r); else abre(r, f.name, x);
  };
  const ejemplo = async () => {
    const r = await fetch(EJEMPLO);
    if (!r.ok) { setErr("No pude leer el archivo. Ábrelo en Excel, guárdalo como .xlsx e inténtalo de nuevo."); return; }
    await lee(new File([await r.blob()], "packing-list-ejemplo.xlsx"), { prov: "Hangzhou Century Co., Ltd.", pl: "PL-2026-119", fac: "DI 8836640" });
  };
  const filas = (f: (L: Fila[]) => Fila[]) => pon({ ...E, L: f(L) });
  const una = (l: Fila, x: Partial<Fila>) => filas((A) => A.map((k) => (k.i === l.i ? { ...k, ...x } : k)));
  const nueva = (A: Fila[]): Fila => ({ i: Math.max(-1, ...A.map((l) => l.i)) + 1, fc: "", fd: "", q: 0, c: null, m: false, s: null, x: false, ed: false, man: true });
  const agrega = (base: Ingreso) => { pon({ ...base, abierto: true, L: [...base.L, nueva(base.L)] }); pg.ver(base.L.length); requestAnimationFrame(() => [...(ul.current?.querySelectorAll<HTMLElement>("[data-pk]") ?? [])].pop()?.focus()); };
  const reinicia = () => { setFin(null); pon(VACIO); setErr(""); foco("#enf"); };
  const elige = (l: Fila, c: string) => {
    if (!c) { if (l.ed) una(l, { ed: false }); return; }
    const k = clave(l.fc), N = L.map((o) => (o.i === l.i ? { ...o, c, ed: false } : k && !o.c && clave(o.fc) === k ? { ...o, c } : o));
    pon({ ...E, L: N });
    const falta = N.findIndex((o) => !o.x && !lista(o)), a = falta < 0 ? N.findIndex((o) => o.i === l.i) : falta;
    pg.ver(a);
    foco(falta < 0 ? `[data-i="${a}"] input` : ".un [data-pk]");
    if (k) empezar(async () => { const r = await recordarCodigoAction({ fc: l.fc, c }); toast(r.ok ? `${l.fc} es ${c}. Lo recordaré la próxima vez` : r.error); });
  };

  // Resumen
  const on = L.filter((l) => !l.x), un = on.filter((l) => !lista(l)), nq = on.filter((l) => lista(l) && !l.q), da = (["prov", "pl", "fac"] as const).filter((k) => !d[k].trim());
  const tot: Record<string, number> = {};
  for (const l of on) if (lista(l)) tot[l.c!] = (tot[l.c!] ?? 0) + l.q;
  const np = Object.keys(tot).length, u = Object.values(tot).reduce((a, b) => a + b, 0), om = L.length - on.length, ok = on.length > 0 && !un.length && !nq.length;
  const bod = D.enUso.find((b) => b.n === d.bod) ?? D.enUso[0], cn = d.cot.replace(/\D/g, ""), cc = D.C[`COT${cn}`];
  const resumen = (np ? `${np === 1 ? "1 producto, " : `${np} productos, `}${fm(u)}${u === 1 ? " unidad." : " unidades."}` : un.length ? "Dinos qué producto es cada uno, o quítalo de la lista." : "Agrega al menos un producto.") + (om ? ` ${om === 1 ? "1 fila no se ingresa." : `${om} filas no se ingresan.`}` : "");
  const confirma = () => {
    if (!ok || da.length) {
      if (!on.length) { toast("Agrega al menos un producto"); return; }
      if (un.length) { toast(`Falta reconocer ${un.length === 1 ? "1 código" : `${un.length} códigos`}`); pg.ver(L.indexOf(un[0])); foco("#enl .un [data-pk]"); }
      else if (nq.length) { toast("Falta una cantidad"); pg.ver(L.indexOf(nq[0])); foco("#enl .nq input"); }
      else { toast(`Falta ${NOMBRE[da[0]]}`); foco(`[data-d=${da[0]}]`); }
      return;
    }
    if (ocupado) return;
    setFin({ E, D, ok: false });
    empezar(async () => {
      const x = { L: on.map((l) => ({ c: l.c, q: l.q })), bod: bod.x, prov: d.prov, pl: d.pl, fac: d.fac, cot: d.cot }, r = await ingresarAction({ ...x, llave: llave.de(x) });
      if (r.ok) { llave.lista(); setFin({ E, D, ok: true }); pon(VACIO); foco("#ensu .btn"); } else { setFin(null); toast(r.error); }
    });
  };

  const opciones = <>
    <option value="">Elige el producto</option>
    {D.familias.map((f) => { const P = cat.filter((p) => p.f === f); return P.length > 0 && <optgroup key={f} label={f}>{P.map((p) => <option key={p.c} value={p.c}>{`${p.c}, ${p.d}`}</option>)}</optgroup>; })}
  </>;
  const fila = (l: Fila, n: number) => {
    const y = lista(l), igual = !!l.c && clave(l.fc) === clave(l.c), falta = y && !l.q, v = l.c ? D.V[l.c] : undefined, nom = l.c || l.fc;
    if (l.x) return <li key={l.i} className={pg.cl(n, "er x")} data-i={n}><span className="ico">{DZ.quitar}</span><div className="nm"><b>{l.fc || "Sin código"}</b><span>No se va a ingresar</span></div><button type="button" className="all" data-a="back" onClick={() => una(l, { x: false })}>Deshacer</button></li>;
    return (
      <li key={l.i} className={pg.cl(n, "er" + (y ? "" : " un") + (falta ? " nq" : ""))} data-i={n}>
        {y ? <>
          <Ft c={l.c!} />
          <div className="nm"><b>{l.c}</b><span>{D.P[l.c!]?.d}</span>{l.fc && !igual && <span className="or2">En el Excel: {l.fc}{l.m ? ", recordado" : ""}</span>}</div>
          {!(l.fc && igual) && <button type="button" className="all" data-a="ed" onClick={() => { una(l, { ed: true }); foco(`#enl [data-i="${n}"] [data-pk]`); }}>Cambiar</button>}
        </> : <>
          <span className="ico q">{DZ.duda}</span>
          <div className="nm"><b>{l.fc || (l.man ? "Producto nuevo en la lista" : "Sin código")}</b><span>{l.fd}</span></div>
          <div className="pk">
            <label><span>{l.man ? "¿Qué producto es?" : "No está en el sistema. ¿Qué producto es?"}</span><select className="select" data-pk="" value={l.c ?? ""} onChange={(e) => elige(l, e.target.value)}>{opciones}</select></label>
            {l.s && !l.c && <button type="button" className="sg" data-a="sg" onClick={() => elige(l, l.s!)}>{DZ.ck}Parece {l.s}. Usar este</button>}
          </div>
        </>}
        <div className="qt"><input className="input num" inputMode="numeric" value={l.q ? fm(l.q) : ""} placeholder="Cantidad" aria-label={`Cantidad de ${nom || "producto"}`} onChange={(e) => una(l, { q: +e.target.value.replace(/\D/g, "").slice(0, 8) })} /><span className="num" data-af="">{falta ? "Falta la cantidad" : y && v ? `Quedará en ${fm((bod.t === "tran" ? v.tr : v.di) + tot[l.c!])}` : ""}</span></div>
        <button type="button" className="rm" data-a="x" aria-label={`No ingresar ${nom || "esta fila"}`} title="No ingresar" onClick={() => filas((A) => (l.man && !l.c ? A.filter((k) => k.i !== l.i) : A.map((k) => (k.i === l.i ? { ...k, x: true } : k))))}>{DZ.quitar}</button>
      </li>
    );
  };
  const campo = (k: Campo, t: React.ReactNode, ph: string) => <label><span className="dc">{t}</span><input className="input" data-d={k} placeholder={ph} maxLength={80} autoComplete="off" value={d[k]} onChange={(e) => pon({ ...E, d: { ...d, [k]: e.target.value } })} />{k === "cot" && <small className="co-h" role="status">{cc ? `Es de ${cc.cl}` : cn.length > 4 ? "No existe esa cotización" : ""}</small>}</label>;
  const ck = (y: boolean, a: string, b: string) => <li className={y ? "y" : ""}>{DZ.ck}{y ? a : b}</li>;

  return (
    <div role="tabpanel" id="enp1" aria-labelledby="ent1" hidden={oculto} ref={caja}>
      <div className={"en-z" + (sobre > 0 ? " ov" : "")} id="enz" hidden={E.abierto}
        onDragEnter={(e) => { e.preventDefault(); setSobre((n) => n + 1); }} onDragOver={(e) => e.preventDefault()} onDragLeave={(e) => { e.preventDefault(); setSobre((n) => n - 1); }}
        onDrop={(e) => { e.preventDefault(); setSobre(0); void lee(e.dataTransfer.files[0]); }}>
        <div className="en-zi" id="enzi"><Pallet cajas={["r", "r", "r", "r", "r", "r", "r"]} /></div>
        <div>
          <h2>Elige el Excel del packing list</h2><p>El sistema lee los códigos y las cantidades, y te arma la lista. También puedes arrastrarlo aquí.</p>
          <div className="en-zb"><button type="button" className="btn pri" id="enf" onClick={() => archivo.current?.click()}>{DZ.excel}Elegir Excel</button><button type="button" className="btn sec" id="ene" onClick={() => void ejemplo()}>{DZ.prueba}Probar con un ejemplo</button></div>
          <p className="en-zl"><button type="button" id="end" onClick={() => { const a = document.createElement("a"); a.href = EJEMPLO; a.download = EJEMPLO.slice(1); a.click(); }}>{DZ.bajar}Descargar el Excel de ejemplo</button><button type="button" id="enm" onClick={() => agrega(VACIO)}>{DZ.mano}Ingresar a mano</button></p>
          <p className="en-er" id="ener" role="alert">{err}</p>
        </div>
        <input type="file" id="eni" accept=".xlsx,.csv" hidden aria-label="Archivo del packing list" ref={archivo} onChange={(e) => void lee(e.target.files?.[0])} />
      </div>
      <div id="enw" hidden={!E.abierto}>
        {E.abierto && <div className={"dd-g" + (listo ? " sent" : "")}>
          <div className="dd-l" inert={listo}>
            <section>
              <div className="b-h"><h2>{E.src ? "Lo que trae el Excel" : "Lo que llegó"}</h2><button type="button" className="en-ch" data-a="new" onClick={reinicia}>{DZ.excel}{E.src ? <><span>{E.src}</span><b>Cambiar</b></> : <b>Usar un Excel</b>}</button></div>
              <ul className="lns" id="enl" ref={ul}>{L.map(fila)}</ul>
              <Paginas pg={pg} lista={ul} />
              <button type="button" className="en-ad" data-a="add" onClick={() => agrega(E)}>{DZ.mas}Agregar producto</button>
            </section>
            <section>
              <div className="b-h"><h2>Datos del ingreso</h2></div>
              <div className="docs en-da">
                {campo("prov", "Proveedor", "Ej: Hangzhou Century")}
                <label><span className="dc">Bodega donde queda</span><select className="select" data-d="bod" value={bod.n} onChange={(e) => pon({ ...E, d: { ...d, bod: e.target.value } })}>{D.enUso.map((b) => <option key={b.x}>{b.n}</option>)}</select></label>
                {campo("pl", "N° de packing list", "Ej: PL-2026-119")}
                {campo("fac", "N° de factura o DI", "Ej: DI 8836640")}
                {campo("cot", <>Cotización <i>opcional</i></>, "Ej: COT20887")}
              </div>
            </section>
          </div>
          <aside className="dd-r">
            <div className={"road big" + (listo ? " bye" : "")} id="entr"><Pallet cajas={on.map((l) => (lista(l) && l.q ? "r" : "q"))} /></div>
            <div className="sum" id="ensu" aria-live="polite">
              {listo ? <><h2>Ingreso confirmado</h2><p>{`${resumen} Quedan en ${bod.n}.`}</p><button type="button" className="btn pri" data-a="new" onClick={reinicia}>{DZ.excel}Ingresar otro</button></> : <>
                <h2>{!on.length ? "La lista está vacía" : un.length ? (un.length === 1 ? "1 código por reconocer" : `${un.length} códigos por reconocer`) : !ok ? "Faltan cantidades" : da.length ? "Faltan datos del ingreso" : "Listo para ingresar"}</h2>
                <p>{resumen}</p>
                <ul className="ck">
                  {ck(on.length > 0 && !un.length, "Todos los códigos reconocidos", un.length ? "Elige los productos marcados" : "Falta agregar productos")}
                  {nq.length > 0 && ck(false, "", `Falta la cantidad en ${nq.length}`)}
                  {ck(!da.length, "Datos completos", `Falta ${da.map((k) => NOMBRE[k]).join(", ")}`)}
                </ul>
              </>}
            </div>
            {!listo && <button type="button" className="btn pri" id="enok" aria-disabled={!(ok && !da.length)} onClick={confirma}>{DZ.llega}Confirmar ingreso</button>}
          </aside>
        </div>}
      </div>
    </div>
  );
}
