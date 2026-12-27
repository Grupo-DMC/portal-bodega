import "server-only";
import { destinatarios, hace } from "@/lib/bodega/critico";
import type { RegistroCritico } from "@/lib/bodega/tipos";
import { fm } from "@/lib/bodega/util";
import { correo } from "@/server/correo";
import { ahora, avisar, calcular, db, no, producto, proximo } from "./almacen";
import { hoy } from "./hoy";

const lista = (L: { c: string; q: number }[]) => L.map((l) => `${fm(l.q)} de ${l.c}`).join(", ");

// ───────────── Reservas ─────────────

/** Lo descartado queda libre para otras; la cotización sigue abierta y se puede volver a reservar. */
export function descartarReserva(x: { k: string; cs: string[]; m: string }, quien: string): void {
  const D = calcular(), c = D.C[x.k] ?? no(`No existe la cotización ${x.k}.`);
  const r = [...new Set(x.cs)].map((p) => ({ c: p, q: D.V[p]?.rc.find((k) => k[0] === x.k)?.[2] ?? no(`${p} ya no está reservado para ${x.k}.`) }));
  const d = db(), [w, h] = ahora().split(" ");
  d.descartes.unshift({ id: proximo("reserva_descarte", () => Math.max(0, ...d.descartes.map((k) => k.id)) + 1), k: x.k, r, m: x.m, a: quien, w, h });
  avisar({ t: "resv", a: quien, v: "descartó la reserva de", r: x.k, d: `de ${c.cl}`, l: `${lista(r)}. ${x.m}`, u: "/reservas" });
}
export function volverAReservar(id: number, quien: string): void {
  const d = db(), x = d.descartes.find((k) => k.id === id) ?? no("Esa reserva ya se recuperó."), c = calcular().C[x.k];
  if (c?.di == null) no(`${x.k} ya no está abierta.`);
  d.descartes = d.descartes.filter((k) => k !== x);
  avisar({ t: "resv", a: quien, v: "volvió a reservar", r: x.k, d: `de ${c.cl}`, l: lista(x.r), u: "/reservas" });
}

// ───────────── Stock crítico ─────────────

const anota = (c: string, x: Omit<RegistroCritico, "w">) => { (db().critico.log[c] ??= []).push({ ...x, w: ahora() }); };
const lleva = (c: string) => calcular().V[c] ?? no(`${c} no lleva stock.`);

export function anotarSeguimiento(x: { c: string; e: string; n: string }, quien: string): void {
  lleva(x.c);
  const otro = x.e === "Otro", e = x.e.charAt(0).toLowerCase() + x.e.slice(1);
  if (otro && !x.n) no("Cuenta qué se hizo.");
  db().critico.sg[x.c] = { e: otro ? x.n : x.e, n: otro ? "" : x.n, w: ahora(), a: quien };
  anota(x.c, { a: quien, t: `anotó: ${otro ? "otro" : e}`, d: x.n });
  avisar({ t: "segui", a: quien, v: "anotó en", r: x.c, d: otro ? x.n : e, l: otro ? "" : x.n, u: "/stock-critico" });
}
export function cambiarMinimo(x: { c: string; n: number; m: string }, quien: string): void {
  const v = lleva(x.c), p = producto(x.c);
  if (v.mi === x.n) no("Es el mismo mínimo de ahora.");
  p.mi0 ??= v.mi;
  p.mi = x.n;
  anota(x.c, { a: quien, t: `cambió el mínimo de ${fm(v.mi)} a ${fm(x.n)}`, d: x.m });
  avisar({ t: "minimo", a: quien, v: "cambió el mínimo de", r: x.c, d: `de ${fm(v.mi)} a ${fm(x.n)}`, l: x.m, u: "/stock-critico" });
}
export function avisarPorCorreo(c: string, quien: string): void {
  const v = lleva(c), para = destinatarios(db().cfg);
  if (!para.length) no("No hay correos activos en Configuración.");
  correo.enviar({ para, asunto: `Stock bajo: ${c}`, cuerpo: `${c}, ${v.d}: hay ${fm(v.di)} y el mínimo es ${fm(v.mi)}.`, w: ahora() });
  anota(c, { a: quien, k: "mail", t: "volvió a avisar por correo", d: `A ${para.join(", ")}` });
}
export const cuandoSeAviso = (c: string): string | undefined => { const w = db().critico.mail[c]; return w && hace(w, hoy()); };
