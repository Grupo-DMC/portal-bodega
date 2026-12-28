import "server-only";
import { can, type Usuario } from "@/lib/rbac";
import type { Foto, GrupoAvisos, Revision } from "@/lib/bodega/tipos";
import { kardex } from "@/lib/bodega/movimientos";
import { enSql } from "@/server/db/mssql";
import { ahora, contexto, db, type Res } from "./almacen";
import { hoy } from "./hoy";
import { cuentaDe } from "./personas";
import * as base from "./sql/acceso";
import { mirar } from "./sql/unidad";
import grupos from "./semilla/grupos-avisos.json";
import top from "./semilla/mas-despachados.json";
import serie from "./semilla/serie.json";

/** Todo lo que necesitan las pantallas, ya filtrado para quien pregunta. */
export const leerFoto = async (u: Usuario): Promise<Foto> => (enSql() ? mirar(u.username, () => armarFoto(u)) : armarFoto(u));
/** Nombre de una bodega, para el título de la página. */
export const nombreBodega = async (c: string): Promise<string | undefined> => (enSql() ? base.nombreBodega(c) : db().bodegas.find((b) => b.c === c)?.n);
function armarFoto(u: Usuario): Foto {
  const x = contexto(), d = db(), L = d.leidos.get(u.username), t = Date.now(), ve = can(u, "config") && !u.tmp;
  return {
    hoy: hoy(),
    yo: { u: u.username, n: u.nombre, rol: u.rol, permisos: u.permisos, antes: u.antes, tmp: u.tmp, f: d.personas.find((p) => p.u === u.username)?.f },
    cuenta: cuentaDe(u), personas: ve ? d.personas : [], roles: ve ? d.roles : [], correoHoy: d.diario === hoy(),
    cots: d.cots, prods: d.prods, movs: d.movs, devs: d.devs, conteos: d.conteos, descartes: d.descartes, critico: d.critico, bodegas: d.bodegas,
    // Los cambios de la cuenta solo los ve su dueño.
    avisos: d.avisos.filter((a) => (!a.solo || can(u, a.solo)) && (a.t !== "cuenta" || [u.nombre, ...u.antes].includes(a.a))).map(({ en, solo: _s, ...a }) => ({ ...a, s: d.viejos.has(a.i) || L?.has(a.i) ? 1 : 0, rec: !!en && t - en < 6e4 })),
    grupos: grupos as unknown as GrupoAvisos[], revisiones: d.revisiones, cfg: d.cfg,
    serie: x ? x.serie : (serie as [string, number, number][]), top: x ? x.top : masDespachados(), pref: x?.pref ?? null, fotos: d.fotos, familias: d.fams.filter((f) => f.c !== "SRV").map((f) => f.n), fams: d.fams, subs: d.subs, auditorias: d.auditorias, marcas: d.marcas, responsables: d.responsables, codigos: d.codigos,
  };
}
/** Despachos del mes por producto: los que ya venían contados más los que se han hecho en el sistema. */
function masDespachados(): Record<string, number> {
  const T: Record<string, number> = { ...top };
  for (const m of db().movs) if (m.g && m.t === "DESPACHO COT") T[m.c] = (T[m.c] ?? 0) + 1;
  return T;
}

/** Marca avisos como leídos para una persona; sin lista, todos. */
export function leerAvisos(usuario: string, ids: number[] | null): Res {
  const d = db(), L = d.leidos.get(usuario) ?? new Set<number>();
  for (const a of d.avisos) if (!ids || ids.includes(a.i)) L.add(a.i);
  d.leidos.set(usuario, L);
  return { ok: true };
}

function revision(id: number): Revision | null {
  const d = db();
  if (!kardex(d.movs).EV.some((e) => e.id === id)) return null;
  return (d.revisiones[id] ??= { n: [], m: false });
}
export function anotarDocumento(id: number, t: string, quien: string): Res {
  const x = revision(id);
  if (!x) return { ok: false, error: "Ese documento ya no existe." };
  x.n.push({ a: quien, w: ahora(), t });
  return { ok: true };
}
export function marcarDocumento(id: number, m: boolean, quien: string): Res {
  const x = revision(id);
  if (!x) return { ok: false, error: "Ese documento ya no existe." };
  if (x.m !== m) { x.m = m; x.n.push({ a: quien, w: ahora(), k: m ? "lo marcó para revisar" : "quitó la marca" }); }
  return { ok: true };
}
