import type { Icono } from "@/components/bodega/iconos";
import type { Permiso } from "@/lib/rbac";
import { listado } from "./productos";
import type { Persona, Rol } from "./tipos";
import { norm } from "./util";

/** En el mismo orden que `Rol.p`. */
export const PM: [Icono, string, string, Permiso][] = [
  ["camion", "Operar", "Despachar, ingresar, sacar, revisar devoluciones y contar", "operar"], ["ck", "Aprobar", "Aprobar conteos y cerrar cotizaciones con saldo", "aprobar"],
  ["caja", "Maestros", "Productos, familias y bodegas", "maestros"], ["ajuste", "Configurar", "Todo lo de esta sección", "config"],
];
export const permisosDe = (r: Rol | undefined): Permiso[] => PM.filter((_, i) => r?.p[i]).map((q) => q[3]);
/** "Puede operar y aprobar", "Solo mira"… */
export function puedeQue(p: boolean[]): string {
  const L = PM.filter((_, i) => p[i]).map((q) => q[1].toLowerCase());
  return L.length === 4 ? "Puede hacer todo" : L.length ? `Puede ${listado(L).replace("maestros", "cambiar maestros")}` : "Solo mira";
}
export const MAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
/** "Marcela Soto" → "msoto". */
export const usuarioDe = (n: string): string => { const w = norm(n).replace(/[^a-z ]/g, "").trim().split(/\s+/); return w.length > 1 ? (w[0].charAt(0) + w[1]).slice(0, 32) : ""; };
export const limpia = (t: string): string => t.trim().replace(/\s+/g, " ");
/** El nombre firma lo que cada uno hace: no puede repetirse, tampoco con uno que otra persona usó antes. */
export const nombreUsado = (n: string, u: string, US: Persona[]): boolean => US.some((y) => y.u !== u && [y.n, ...(y.h ?? [])].some((x) => norm(x) === norm(limpia(n))));

export type FormPersona = { n: string; m: string; u: string; r: string };
export type ErrPersona = Partial<Record<keyof FormPersona, string>>;
export function erroresPersona(F: FormPersona, ed: Persona | undefined, US: Persona[]): ErrPersona {
  const E: ErrPersona = {}, m = F.m.trim().toLowerCase(), k = F.u.trim(), otra = (f: (y: Persona) => boolean) => US.some((y) => y.u !== ed?.u && f(y));
  if (limpia(F.n).split(" ").length < 2) E.n = "Escribe nombre y apellido.";
  else if (nombreUsado(F.n, ed?.u ?? "", US)) E.n = "Ya hay una persona con ese nombre.";
  if (!MAIL.test(m)) E.m = m ? "Ese correo no está completo." : "Escribe el correo.";
  else if (otra((y) => y.m === m)) E.m = "Ese correo ya lo usa otra persona.";
  if (!k) E.u = "Escribe el usuario.";
  else if (!/^[a-z0-9._-]+$/.test(k)) E.u = "Usa solo letras sin tilde, números, punto o guion.";
  else if (otra((y) => y.u === k)) E.u = "Ese usuario ya existe.";
  if (!F.r) E.r = "Elige el rol.";
  return E;
}
export const errorRol = (n: string, antes: string, RO: Rol[]): string => (!limpia(n) ? "Escribe el nombre." : RO.some((y) => y.n !== antes && norm(y.n) === norm(limpia(n))) ? "Ya existe un rol con ese nombre." : "");

// ───────────── Mi cuenta ─────────────
export type MisDatos = { n: string; m: string; t: string; c: string };
export const CAMPOS: Record<keyof MisDatos, string> = { n: "Nombre", m: "Correo", t: "Teléfono", c: "Cargo" };
export function errorDato(k: keyof MisDatos, D: MisDatos): string {
  const v = D[k].trim();
  if (k === "n") return v.split(/\s+/).length < 2 ? "Escribe tu nombre y apellido." : "";
  if (k === "m") return MAIL.test(v) ? "" : "Ese correo no está completo.";
  return k === "t" && v && !/^\d{9}$/.test(v) ? "El teléfono lleva 9 números." : "";
}
export const cambiosDatos = (O: MisDatos, D: MisDatos): (keyof MisDatos)[] => (Object.keys(CAMPOS) as (keyof MisDatos)[]).filter((k) => D[k].trim() !== O[k]);

/** Reglas de la contraseña nueva: a = actual, n = nueva, r = repetida. Las revisa la pantalla y también el servidor. */
export const reglasClave = (u: string, m: string): [string, (a: string, n: string, r: string) => boolean][] => [
  ["Al menos 10 caracteres", (_, n) => n.length >= 10],
  ["Distinta de tu usuario y tu correo", (_, n) => !!n && !norm(n).includes(u) && norm(n) !== norm(m)],
  ["Distinta de la actual", (a, n) => !!n && n !== a],
  ["Las dos nuevas son iguales", (_, n, r) => !!n && n === r],
];
export const NIVEL_CLAVE = ["", "Débil", "Regular", "Buena", "Muy segura"];
export function fuerza(v: string): number {
  if (!v) return 0;
  if (v.length < 10 || /^(.)\1+$/.test(v) || /^(\d+|dmc\d*)$/i.test(v)) return 1;
  return Math.min(4, 1 + +(v.length >= 14) + +(/[a-z]/.test(v) && /[A-Z]/.test(v)) + +/\d/.test(v) + +/[^\w\s]|\s/.test(v));
}
