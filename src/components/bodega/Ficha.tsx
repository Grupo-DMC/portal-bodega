"use client";

import Link from "next/link";
import { useRef, useTransition, type ReactNode } from "react";
import { fotoProductoAction } from "@/actions/bodega";
import { faltaEnFicha, listado, UNIDAD, volumen } from "@/lib/bodega/productos";
import { dmy, fm, vence } from "@/lib/bodega/util";
import { useActivar } from "./Activar";
import { Caja } from "./Caja";
import { useCodigo, useDatos, useUi } from "./contexto";
import { DZ, type Icono } from "./iconos";
import { Curva, MovProducto } from "./Paneles";
import { BinStock, cuantoFalta, Ft, IcoFam, Uso } from "./piezas";

const DESDE: Record<string, string> = { "/inventario": "Inventario", "/productos": "Productos", "/movimientos": "Movimientos", "/reservas": "Reservas", "/stock-critico": "Stock crítico" };
const Sec = ({ i, t, x, children }: { i: Icono; t: string; x?: ReactNode; children: ReactNode }) => <section className="fx-s"><header>{DZ[i]}<h2>{t}</h2>{x}</header>{children}</section>;

/** Revisa la foto antes de enviarla; el servidor la vuelve a revisar. */
export function fotoValida(f: File, toast: (t: string) => void): boolean {
  if (!/^image\//.test(f.type)) { toast("Ese archivo no es una imagen"); return false; }
  if (f.size > 2097152) { toast("La foto pesa más de 2 MB"); return false; }
  return true;
}

export function Ficha({ c: escrito }: { c: string }) {
  const c = useCodigo(escrito);
  const D = useDatos(), { movs, toast, vuelta } = useUi(), { pide, dialogo } = useActivar(), p = D.P[c], v = D.V[c], caja = useRef<HTMLDivElement>(null), [, empezar] = useTransition();
  const bk = <Link className="d-back" href={vuelta} prefetch={false}>{DZ.back}{DESDE[vuelta]}</Link>, a = encodeURIComponent(c);
  if (!p) return <div className="dp iv" id="fi">{bk}<h1 className="sr">Producto no encontrado</h1><p className="d-none">No existe el producto {c}. <Link href="/productos" prefetch={false}>Ver todos los productos</Link></p></div>;
  const M = D.movs.filter((m) => m.c === c), m = p.md, con = !!D.fotos[c], fa = faltaEnFicha(p, con), falta = fa.length === 1 && fa[0] === "foto propia" ? [] : fa;
  const sube = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !fotoValida(f, toast)) return;
    empezar(async () => { const r = await fotoProductoAction({ c, f }); toast(r.ok ? `Foto de ${c} cambiada en todo el sistema` : r.error); });
  };
  const lugares = v && D.bodegas.filter((b) => b.t !== "tran" && ((b.a && !b.nueva) || v.b[b.x]));
  const A = v && <>
    <Sec i="lugar" t="Dónde está"><ul className="fx-w">
      {lugares!.map((b) => <li key={b.x} className={v.e}><div><BinStock h={v.b[b.x]} mi={v.mi} /></div><b className="num">{fm(v.b[b.x])}</b><span>{b.n}</span></li>)}
      <li className="tran"><div>{DZ.camion}</div><b className="num">{fm(v.tr)}</b><span>{v.tr ? "Viene en camino" : "Nada en camino"}</span></li>
    </ul></Sec>
    <Sec i="movs" t="Cómo se ha movido" x={M.length > 5 && <button type="button" className="fx-l" data-mv={c} onClick={() => movs(c)}>Ver los {M.length}</button>}>
      {M.length > 0 && <div className="fx-v"><Curva c={c} solo /></div>}
      {M.length ? <ul className="mvl">{M.slice(0, 5).map((x) => <MovProducto key={x.id} m={x} />)}</ul> : <p className="fi-no">No se ha movido en el último mes.</p>}
    </Sec>
  </>;
  const vol = m && volumen(m), hayB = !!v || p.inv || !!p.lg?.length;
  const B = <>
    {v && <Sec i="reloj" t="Reservado para">{v.rc.length ? <ul className="fi-r">{[...v.rc].sort((x, y) => x[3] - y[3]).map((r) => <li key={r[0]}><Link href={`/despachar/${r[0]}`} prefetch={false}><b className="num">{r[0]}</b><span>{r[1]}</span><span className={r[3] <= 8 ? "hot" : "muted"}>{vence(r[3])}</span><b className="num">{fm(r[2])}</b></Link></li>)}</ul> : <p className="fi-no">Ninguna cotización lo tiene reservado.</p>}</Sec>}
    {p.inv && <Sec i="regla" t="Medidas">{m
      ? <div className="fx-m"><Caja m={m} /><dl><div><dt>Se midió</dt><dd>{m.t === "Producto" ? "El producto" : "Con embalaje"}</dd></div>{m.p && <div><dt>Peso</dt><dd className="num">{m.p} {m.pu}</dd></div>}{vol && <div><dt>Ocupa</dt><dd className="num">{vol}</dd></div>}</dl></div>
      : <div className="fx-e"><Caja m={null} /><p>Todavía no tiene medidas.</p><Link className="btn sec sm" href={`/producto-editar/${a}`} prefetch={false}>{DZ.regla}Agregar medidas</Link></div>}</Sec>}
    {!!p.lg?.length && <Sec i="nota" t="Cambios en la ficha"><ol className="ra-h">{p.lg.map((l, i) => <li key={i}><b>{l.a}</b> {l.t}<time className="num">{l.w}</time>{l.d && <p>{l.d}</p>}</li>)}</ol></Sec>}
  </>;
  return (
    <div className="dp iv" id="fi" ref={caja}>
      {bk}
      <section className={"fx-h" + (p.ac ? "" : " off")}>
        <label className="fx-p"><Ft c={c} /><span className="fx-c">{DZ.foto}{con ? "Cambiar foto" : "Subir foto"}</span><input type="file" accept="image/*" data-fup={c} aria-label={`Cambiar la foto de ${c}`} onChange={sube} /></label>
        <div className="fx-i fi-i">
          <div className="fx-t">
            <div><h1 data-title={c}>{c}</h1><p>{p.d}</p></div>
            <ul className="fx-g"><li><IcoFam f={p.f} />{p.f + (p.s !== "—" ? `, ${p.s}` : "")}</li><li>{DZ.etiqueta}{p.fo || `Se vende por ${UNIDAD[p.um].toLowerCase()}`}</li>{!p.ac && <li className="no">{DZ.apagar}Inactivo</li>}</ul>
          </div>
          {v ? <>
            <div className={`fx-q ${v.e}`}><p className="fi-q"><b className="num">{fm(v.di)}</b> {p.um === "MT" ? "metros disponibles" : v.di === 1 ? "disponible" : "disponibles"}</p><p className="es">{cuantoFalta(v)}</p><Uso c={c} /></div>
            <dl>
              <div><dt>Mínimo</dt><dd className="num">{fm(v.mi)}</dd></div>
              <div><dt>Viene en camino</dt><dd className={"num" + (v.tr ? " pos" : "")}>{v.tr ? fm(v.tr) : "Nada"}</dd></div>
              <div><dt>En revisión</dt><dd className="num">{v.rv ? fm(v.rv) : "Nada"}</dd></div>
              <div><dt>Último ingreso</dt><dd className="num">{v.ul ? dmy(v.ul) : "Ninguno"}</dd></div>
            </dl>
          </> : <p className="fx-n">{p.inv ? "Está inactivo y no tiene stock." : "Es un servicio: se cotiza, pero no descuenta stock."}</p>}
          <div className="fx-b">
            <Link className="btn pri" href={`/producto-editar/${a}`} prefetch={false}>{DZ.lapiz}Editar</Link>
            {v && <button type="button" className="btn sec" data-mv={c} onClick={() => movs(c)}>{DZ.movs}Movimientos</button>}
            <Link className="btn sec" href={`/producto-nuevo/${a}`} prefetch={false}>{DZ.copiar}Crear uno parecido</Link>
            <button type="button" className="btn sec" data-off={c} onClick={() => pide(c)}>{DZ.apagar}{p.ac ? "Desactivar" : "Activar"}</button>
          </div>
        </div>
      </section>
      {falta.length > 0 && <p className="fx-f">{DZ.lapiz}<span>A esta ficha le falta {listado(falta)}.</span><Link href={`/producto-editar/${a}`} prefetch={false}>Completar</Link></p>}
      {v ? <div className="fx-2"><div>{A}</div><div>{B}</div></div> : hayB && <div className="fx-2 u"><div>{B}</div></div>}
      {dialogo}
    </div>
  );
}
