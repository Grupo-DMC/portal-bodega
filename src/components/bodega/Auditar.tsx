"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cerrarAuditoriaAction, marcarPuntoAction } from "@/actions/bodega";
import { revisa, type Punto } from "@/lib/bodega/auditoria";
import type { Bodega } from "@/lib/bodega/tipos";
import { dmy } from "@/lib/bodega/util";
import { DibBodega, NoExiste, rutaBodega, useContar } from "./Bodegas";
import { useDatos, useUi } from "./contexto";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft } from "./piezas";

type Marca = { ok: boolean; n: string };
const VACIA: Marca = { ok: false, n: "" };

export function Auditar({ c }: { c: string }) {
  const D = useDatos(), b = D.bodegas.find((k) => k.c === c);
  return <div className="dp au" id="aud">{b ? <Revision b={b} /> : <NoExiste c={c} />}</div>;
}
function Revision({ b }: { b: Bodega }) {
  const D = useDatos(), { toast } = useUi(), router = useRouter(), [ocupado, empezar] = useTransition(), [, enFondo] = useTransition();
  const N = revisa(D, b), mal = N.filter((g) => g.L.length), bien = N.filter((g) => !g.L.length), T = mal.flatMap((g) => g.L);
  const [mio, setMio] = useState<Record<string, Marca>>({}), m = (id: string): Marca => mio[id] ?? D.marcas[b.c]?.[id] ?? VACIA, r = T.filter((x) => m(x.id).ok).length, f = T.length - r;
  const [ir, setIr] = useState({ id: "", n: 0 });
  const marca = (id: string, x: Marca) => {
    setMio((y) => ({ ...y, [id]: x }));
    enFondo(async () => { const z = await marcarPuntoAction({ c: b.c, id, ...x }); if (!z.ok) { toast(z.error); setMio(({ [id]: _, ...y }) => y); } });
  };
  const cierra = () => {
    if (f) {
      toast(f === 1 ? "Falta 1 punto por revisar" : `Faltan ${f} puntos por revisar`);
      setIr({ id: T.find((x) => !m(x.id).ok)!.id, n: ir.n + 1 });
      return;
    }
    if (ocupado) return;
    empezar(async () => {
      const z = await cerrarAuditoriaAction({ c: b.c, n: Object.fromEntries(T.map((x) => [x.id, m(x.id).n.trim()])) });
      toast(z.ok ? "Auditoría cerrada" : z.error);
      if (z.ok) router.push(rutaBodega(b.c));
    });
  };
  return <>
    <Link className="d-back" href={rutaBodega(b.c)} prefetch={false}>{DZ.back}{b.n}</Link>
    <header className="kn-h"><div><h1 data-title={`Auditar ${b.n}`}>Auditar {b.n}</h1><p>{b.d || "Sin dirección"}. Responsable: {b.r || "sin asignar"}. Hoy, {dmy(D.hoy)}, {D.yo.n}</p></div></header>
    <div className="dd-g">
      <div className="dd-l">
        {mal.map((g) => <section key={g.k} className="au-s"><h2>{DZ[g.i]}<span>{g.t}</span><b className="num">{g.L.length}</b></h2><Lista key={ir.n} b={b} L={g.L} m={m} marca={marca} escribe={(id, x) => setMio((y) => ({ ...y, [id]: x }))} ir={ir.id} /></section>)}
        {bien.length > 0 && <section className="au-s bien"><h2>{DZ.ck}<span>En orden</span></h2><ul>{bien.map((g) => <li key={g.k}>{DZ[g.i]}<div><b>{g.t}</b><small>{g.ok}</small></div></li>)}</ul></section>}
        {!N.length && <p className="fi-no">Esta bodega es nueva y todavía no tiene nada que revisar.</p>}
      </div>
      <aside className="dd-r">
        <div className="au-d"><DibBodega b={b} n={6} /></div>
        <div className="sum" id="aus" aria-live="polite"><h2>{!T.length ? "Todo en orden" : f ? `${r} de ${T.length} revisados` : "Ya revisaste todo"}</h2><div className="au-p" aria-hidden="true"><i style={{ width: `${T.length ? (r / T.length) * 100 : 100}%` }} /></div><p>{f ? "Mira cada punto y márcalo cuando sepas qué pasó." : "Ciérrala para que quede en el historial de la bodega."}</p></div>
        <button type="button" className="btn pri" id="auc" aria-disabled={f > 0} onClick={cierra}>{DZ.auditar}Cerrar auditoría</button>
        <button type="button" className="btn sec" id="aui" onClick={() => window.print()}>{DZ.imprimir}Imprimir informe</button>
      </aside>
    </div>
  </>;
}

function Lista({ b, L, m, marca, escribe, ir }: { b: Bodega; L: Punto[]; m: (id: string) => Marca; marca: (id: string, x: Marca) => void; escribe: (id: string, x: Marca) => void; ir: string }) {
  const { doc } = useUi(), contar = useContar(), ul = useRef<HTMLUListElement>(null), pg = usePaginas(L.length), j = ir ? L.findIndex((x) => x.id === ir) : -1;
  const foco = (id: string, q: string, centro = false) => enfoca(() => { const e = ul.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] ${q}`); if (centro && e?.checkVisibility()) e.closest("li")!.scrollIntoView({ block: "center" }); return e; }, { preventScroll: true });
  // Al faltar puntos, abre la página del primero y lo muestra.
  useEffect(() => { if (j >= 0) { pg.ir(Math.floor(j / 15)); foco(ir, "[data-ok]", true); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <ul ref={ul}>{L.map((x, i) => {
      const a = m(x.id);
      return (
        <li key={x.id} className={pg.cl(i, "au-r" + (a.ok ? " si" : ""))} data-id={x.id}>
          {x.c ? <Ft c={x.c} /> : x.cs ? <span className="au-f">{x.cs.slice(0, 3).map((c) => <Ft key={c} c={c} />)}</span> : <span className="ico">{DZ[x.ic!]}</span>}
          <div className="au-t"><b>{x.t}</b><small>{x.s}</small></div>
          <div className="au-b">
            {x.ev != null ? <button type="button" className="rv-i" data-ev={x.ev} onClick={() => doc(x.ev!)}>{DZ.ojo}Ver documento</button> : x.ct ? <button type="button" className="rv-i" data-ct="" onClick={() => contar(b, x.ct!)}>{DZ.contar}Contarlos</button> : x.ir && <Link className="rv-i" href={x.ir[0]} prefetch={false}>{DZ[x.ir[2]]}{x.ir[1]}</Link>}
            <button type="button" className="au-ok" data-ok="" aria-pressed={a.ok} onClick={() => { marca(x.id, { ok: !a.ok, n: a.n }); if (!a.ok) foco(x.id, "[data-nt]"); }}>{DZ.ck}{a.ok ? "Revisado" : "Marcar revisado"}</button>
          </div>
          <label className="au-n" hidden={!a.ok}><span className="sr">Qué encontraste en {x.t}</span><input className="input" data-nt="" value={a.n} maxLength={300} placeholder="Qué encontraste (opcional)" autoComplete="off" onChange={(e) => escribe(x.id, { ok: a.ok, n: e.target.value })} onBlur={() => marca(x.id, a)} /></label>
        </li>
      );
    })}</ul>
    <Paginas pg={pg} lista={ul} />
  </>;
}
