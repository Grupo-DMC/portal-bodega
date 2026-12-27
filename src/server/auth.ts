import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { REMEMBER_TTL_S, SESSION_COOKIE, SESSION_TTL_S, signSession, verifySession } from "@/lib/session-token";
import { can, type Permiso, type Usuario } from "@/lib/rbac";
import { abrirSesion, cerrarSesion, usuarioDeSesion, verificarIngreso } from "./bodega/personas";
import * as base from "./bodega/sql/acceso";
import { enSql, paraLog } from "./db/mssql";

export const verifyLogin = async (u: string, pw: string): Promise<Usuario | null> => (enSql() ? base.verificar(u, pw) : verificarIngreso(u, pw));
const g = globalThis as unknown as { __dmcLimiter?: Map<string, { n: number; first: number }> };

// ───────────── Límite de intentos (en la base, o en memoria con los datos de la demo) ─────────────

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

export async function clientKey(username: string): Promise<string> {
  const h = await headers();
  // x-forwarded-for solo es confiable detrás de su propio proxy/balanceador.
  const ip = (h.get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 64);
  return `${ip}|${username}`;
}

/** Claves de límite: por IP+usuario (5 fallos) y por IP sola (20 fallos, frena probar muchos usuarios). */
export async function limiterKeys(username: string): Promise<{ key: string; max: number }[]> {
  const k = await clientKey(username);
  return [{ key: k, max: MAX_FAILS }, { key: k.split("|")[0], max: MAX_FAILS * 4 }];
}

/** Pedir una clave: 5 solicitudes por IP. */
export async function recoverKeys(): Promise<{ key: string; max: number }[]> {
  return [{ key: `clave|${(await clientKey("")).split("|")[0]}`, max: MAX_FAILS }];
}

export async function isLocked(keys: { key: string; max: number }[]): Promise<boolean> {
  if (enSql()) return base.bloqueado(keys);
  const m = (g.__dmcLimiter ??= new Map());
  return keys.some(({ key, max }) => {
    const l = m.get(key);
    if (!l) return false;
    if (Date.now() - l.first > WINDOW_MS) {
      m.delete(key);
      return false;
    }
    return l.n >= max;
  });
}
export async function registerFail(keys: { key: string; max: number }[]): Promise<void> {
  if (enSql()) return base.fallo(keys);
  const m = (g.__dmcLimiter ??= new Map());
  const now = Date.now();
  for (const { key } of keys) {
    const l = m.get(key);
    if (!l || now - l.first > WINDOW_MS) m.set(key, { n: 1, first: now });
    else l.n++;
  }
  // Tope de memoria: descarta primero lo vencido y luego lo más antiguo (nunca vaciar todo: reiniciaría los bloqueos).
  if (m.size > 5000) {
    for (const [k, v] of m) if (now - v.first > WINDOW_MS) m.delete(k);
    for (const k of m.keys()) { if (m.size <= 4500) break; m.delete(k); }
  }
}
export async function clearFails(keys: { key: string; max: number }[]): Promise<void> {
  if (enSql()) return base.limpia(keys[0].key);
  // Solo se limpia la clave IP+usuario; el contador por IP sigue su ventana.
  g.__dmcLimiter?.delete(keys[0].key);
}

// ───────────── Sesión ─────────────

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

/** Registra la sesión en el servidor y la deja en la cookie. Sin `mantener` dura hasta cerrar el navegador, y como máximo 8 horas. */
export async function startSession(username: string, mantener = false): Promise<void> {
  const dura = mantener ? REMEMBER_TTL_S : SESSION_TTL_S, ua = (await headers()).get("user-agent") ?? "", id = enSql() ? await base.abrir(username, ua, dura) : abrirSesion(username, ua, dura);
  (await cookies()).set(SESSION_COOKIE, signSession(username, id, dura), { ...cookieOpts, ...(mantener ? { maxAge: dura } : {}) });
}

export async function endSession(): Promise<void> {
  const c = await cookies(), p = verifySession(c.get(SESSION_COOKIE)?.value);
  if (p) { if (enSql()) await base.cerrar(p.s); else cerrarSesion(p.s); }
  // Mismos atributos que al crearla (el prefijo __Host- exige Secure y Path=/ también para borrarla).
  c.set(SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0, expires: new Date(0) });
}

/** Usuario autenticado o null. La sesión, la persona y su rol se leen de lo guardado en cada petición. */
export const getSession = cache(async (): Promise<Usuario | null> => {
  const p = verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  return p && (enSql() ? base.deSesion(p.s, p.u) : usuarioDeSesion(p.s, p.u));
});

/** Para páginas/layouts: redirige a /login si no hay sesión, y a Mi cuenta si falta cambiar la clave temporal. */
export async function requireSession(): Promise<Usuario> {
  const u = await getSession();
  if (!u) redirect("/login");
  if (u.tmp && (await headers()).get("x-ruta") !== "/mi-cuenta") redirect("/mi-cuenta");
  return u;
}

/** Para páginas: además exige un permiso; si no lo tiene vuelve al inicio. */
export async function requirePermission(permiso: Permiso): Promise<Usuario> {
  const u = await requireSession();
  if (!can(u, permiso)) redirect("/");
  return u;
}

/** Lo que se le dice a la persona si la base no responde. */
export const SIN_BASE = "No pudimos conectarnos. Inténtalo en un momento.";
/** Permiso que pide una acción. "clave" = basta la sesión, aunque la clave sea temporal. */
export type Exige = Permiso | "clave" | undefined;
/** Para acciones de servidor y rutas de API: nunca redirige, devuelve un error tipado. */
export async function authorize(permiso?: Exige): Promise<{ user: Usuario } | { error: string }> {
  let user: Usuario | null;
  try { user = await getSession(); } catch (e) {
    if (!enSql()) throw e;
    console.error("[base]", paraLog(e));
    return { error: SIN_BASE };
  }
  if (!user) return { error: "Su sesión expiró. Vuelva a ingresar." };
  if (permiso === "clave") return { user };
  if (user.tmp) return { error: "Primero cambia tu clave temporal en Mi cuenta." };
  if (permiso && !can(user, permiso)) return { error: "Su perfil no tiene permiso para realizar esta acción." };
  return { user };
}
