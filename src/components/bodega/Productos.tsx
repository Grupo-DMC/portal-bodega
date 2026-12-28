"use client";

import { useRef } from "react";
import Link from "next/link";
import { deFamilias } from "@/lib/bodega/opciones";
import { faltaEnFicha, listado, UNIDAD } from "@/lib/bodega/productos";
import { clave, fm, norm } from "@/lib/bodega/util";
import { useActivar } from "./Activar";
import { useDatos, useRecordado } from "./contexto";
import { Csv } from "./Csv";
import { Filtros, SIN_FILTRO } from "./Filtros";
import { DZ } from "./iconos";
import { Paginas, usePaginas } from "./Paginas";
import { Ft, IcoFam } from "./piezas";

export function Productos() {
  const D = useDatos(), { V, P } = D, [v, set] = useRecordado("productos", SIN_FILTRO), [W, setW] = useRecordado<"l" | "g">("productos.vista", "l"), { pide, dialogo } = useActivar(), ul = useRef<HTMLUListElement>(null), f = v.f;
  const lugar = (c: string) => { const i = D.familias.indexOf(P[c].f); return i < 0 ? 98 : i; };
  const T = D.prods.map((p) => p.c).sort((a, b) => (f.or === "co" ? (a < b ? -1 : 1) : f.or === "no" ? (norm(P[a].d) < norm(P[b].d) ? -1 : 1) : +P[b].ac - +P[a].ac || lugar(a) - lugar(b)));
  const s = norm(v.s.trim()), k = clave(v.s);
  const L = T.filter((c) => {
    const p = P[c];
    return (!s || norm([c, p.d, p.f, p.s, p.fo].join(" ")).includes(s) || (!!k && clave(c).includes(k))) && (!f.fa || p.f === f.fa) && (!f.su || p.s === f.su) && (!f.es || (f.es === "a") === p.ac) && (!f.sk || (f.sk === "si") === p.inv) && (!f.fi || (f.fi === "me" ? p.inv && !p.md : !D.fotos[c]));
  });
  const pg = usePaginas(L.length, JSON.stringify(v) + W), n = L.length, i = L.filter((c) => !P[c].ac).length;
  const hay = (c: string) => (!V[c] ? (P[c].inv ? "Sin stock" : "No lleva stock") : V[c].di ? `${fm(V[c].di)}${P[c].um === "MT" ? " metros" : ""} en bodega` : "Sin stock");
  const bts = (c: string) => (
    <div className="pr-a"><Link className="pr-b" href={`/producto-editar/${encodeURIComponent(c)}`} prefetch={false} aria-label={`Editar ${c}`}>{DZ.lapiz}Editar</Link><button type="button" className="pr-b" data-off={c} aria-label={(P[c].ac ? "Desactivar " : "Activar ") + c} onClick={() => pide(c)}>{DZ.apagar}{P[c].ac ? "Desactivar" : "Activar"}</button></div>
  );
  const tarjeta = (c: string, j: number) => {
    const p = P[c];
    return (
      <li key={c} className={pg.cl(j, "pr-c" + (p.ac ? "" : " off"))}>
        <Link className="pr-l" href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><span className="pr-f"><Ft c={c} />{!p.ac && <em>Inactivo</em>}</span><span className="pr-n"><b>{c}</b><span>{p.d}</span></span><span className={`pr-s ${V[c]?.e ?? ""}`}>{hay(c)}</span></Link>{bts(c)}
      </li>
    );
  };
  const fila = (c: string, j: number) => {
    const p = P[c];
    return (
      <li key={c} className={pg.cl(j, "pr-r" + (p.ac ? "" : " off"))}>
        <Ft c={c} /><div className="pr-n"><Link href={`/ficha/${encodeURIComponent(c)}`} prefetch={false}><b>{c}</b><span>{p.d}</span></Link></div>
        <div className="pr-g"><IcoFam f={p.f} /><span>{p.f}{p.s !== "—" && <small>{p.s}</small>}</span></div><span className="pr-v">{p.fo || `Por ${UNIDAD[p.um].toLowerCase()}`}</span><span className={`pr-s ${V[c]?.e ?? ""}`}>{p.ac ? hay(c) : "Inactivo"}</span>{bts(c)}
      </li>
    );
  };
  const csv = (X: string[]) => X.map((c) => {
    const p = P[c], m = p.md;
    return [c, p.d, p.f, p.s === "—" ? "" : p.s, UNIDAD[p.um], p.fo, p.inv ? "Sí" : "No", p.ac ? "Activo" : "Inactivo", V[c]?.di, V[c]?.mi || "", m?.t, m?.l, m?.a, m?.h, m?.u, m?.p ? `${m.p} ${m.pu}` : "", listado(faltaEnFicha(p, !!D.fotos[c]))];
  });
  return (
    <div className="dp cq pr" id="pr">
      <div className="page-head">
        <div><p className="eyebrow">Maestros<i>/</i>Productos</p><h1>Productos</h1></div>
        <div className="actions">
          <Csv id="productos" nombre="productos" unidad="productos" titulos={["Código", "Nombre", "Familia", "Subfamilia", "Unidad", "Se vende por", "Lleva stock", "Estado", "Disponible", "Mínimo", "Medidas de", "Largo", "Ancho", "Alto", "Unidad de medida", "Peso", "Falta en la ficha"]} todo={() => csv(T)} filtrado={() => csv(L)} />
          <Link className="btn pri" href="/producto-nuevo" prefetch={false}>{DZ.mas}Agregar producto</Link>
        </div>
      </div>
      <Filtros id="prq" ph="Busca por código, nombre o familia" valor={v} cambia={set} campos={[
        { k: "fa", t: "Familia", o: deFamilias(D) },
        { k: "su", t: "Subfamilia", o: [["", "Todas"], ...[...new Set(D.subs.map((x) => x.n))].map((x): [string, string] => [x, x])] },
        { k: "es", t: "Estado", o: [["", "Todos"], ["a", "Activos"], ["i", "Inactivos"]] },
        { k: "sk", t: "Stock", o: [["", "Todos"], ["si", "Llevan stock"], ["no", "No llevan stock"]] },
        { k: "fi", t: "Ficha", o: [["", "Todas"], ["me", "Sin medidas"], ["fo", "Sin foto propia"]] },
        { k: "or", t: "Ordenar", o: [["", "Por familia"], ["co", "Por código"], ["no", "Por nombre"]] },
      ]} />
      <div className="mo-h pr-h">
        <div className="seg" role="group" aria-label="Cómo ver los productos"><button type="button" data-pw="l" aria-pressed={W === "l"} onClick={() => setW("l")}>En lista</button><button type="button" data-pw="g" aria-pressed={W === "g"} onClick={() => setW("g")}>Con foto</button></div>
        <p id="prt" role="status">{n > 0 && <><b>{n}</b> {n === 1 ? "producto" : "productos"}{i > 0 && `, ${i === 1 ? "1 inactivo" : `${i} inactivos`}`}</>}</p>
      </div>
      <div id="prl">{n > 0 && <ul className={W === "g" ? "pr-gr" : "pr-li"} ref={ul}>{L.map(W === "g" ? tarjeta : fila)}</ul>}</div>
      <Paginas pg={pg} lista={ul} />
      <p className="d-none" id="prn" role="status" hidden={n > 0}>Ningún producto calza con lo que buscas.</p>
      {dialogo}
    </div>
  );
}
