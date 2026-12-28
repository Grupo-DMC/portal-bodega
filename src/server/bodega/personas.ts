import "server-only";
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { CAMPOS, cambiosDatos, errorDato, erroresPersona, errorRol, limpia, nombreUsado, permisosDe, PM, puedeQue, reglasClave, type FormPersona, type MisDatos } from "@/lib/bodega/personas";
import type { Foto, Persona, Rol } from "@/lib/bodega/tipos";
import { dias, dmy } from "@/lib/bodega/util";
import type { Usuario } from "@/lib/rbac";
import { avisar, contexto, db, no, type Clave, type Sesion } from "./almacen";
import { guardarFoto, quitarFoto } from "./fotos";
import { hora, hoy } from "./hoy";

// ───────────── Contraseñas (scrypt + sal por persona) y sesiones ─────────────
// Van aparte del almacén: nunca viajan a las pantallas.

const g = globalThis as unknown as { __claves?: Map<string, Clave>; __falsa?: Clave; __sesiones?: Map<string, Sesion>; __ingresos?: Map<string, string>; __pedidas?: Map<string, number> };
const INICIALES = ["avidal", "lperez", "gcoloma"];

export const cifra = (pw: string, tmp?: boolean, salt = randomBytes(16)): Clave => ({ salt, hash: scryptSync(pw, salt, 64), tmp });
function claveInicial(): string {
  const p = process.env.DEMO_PASSWORD;
  if (p) return p;
  if (process.env.NODE_ENV === "production") throw new Error("Defina DEMO_PASSWORD (o conecte SQL Server) antes de ejecutar en producción.");
  return "dmc2026";
}
const claves = (): Map<string, Clave> => contexto()?.claves ?? (g.__claves ??= new Map());
function claveDe(u: string): Clave | undefined {
  if (!contexto() && !claves().has(u) && INICIALES.includes(u)) claves().set(u, cifra(claveInicial()));
  return claves().get(u);
}
export const calza = (pw: string, c: Clave): boolean => timingSafeEqual(scryptSync(pw, c.salt, 64), c.hash);

const persona = (u: string): Persona => db().personas.find((p) => p.u === u) ?? no("Esa persona ya no existe.");
function usuario(p: Persona, sesion: string): Usuario {
  return { username: p.u, nombre: p.n, email: p.m, rol: p.r, permisos: permisosDe(db().roles.find((r) => r.n === p.r)), antes: p.h ?? [], tmp: !!claveDe(p.u)?.tmp, sesion };
}
/** Se puede entrar con el usuario o con el correo. */
export const usuarioPor = (x: string): string => (x.includes("@") && db().personas.find((p) => p.m === x)?.u) || x;
/** Alguien olvidó su contraseña: lo ven solo quienes pueden darle una nueva, y no se repite antes de 15 minutos. */
export function pedirClave(u: string): void {
  const p = db().personas.find((x) => x.u === u), P = (g.__pedidas ??= new Map()), t = Date.now();
  if (!p?.a || t - (P.get(u) ?? 0) < 9e5) return;
  P.set(u, t);
  avisar({ t: "conf", a: p.n, v: "pidió", r: "una clave nueva", l: "Dásela en Configuración, Personas y roles", u: "/configuracion/personas", solo: "config" });
}
/** Tarda lo mismo aunque el usuario no exista o esté inactivo (evita averiguar usuarios por los tiempos). */
export function verificarIngreso(u: string, pw: string): Usuario | null {
  const c = claveDe(u), p = db().personas.find((x) => x.u === u);
  g.__falsa ??= cifra(randomBytes(12).toString("hex"));
  return calza(pw, c ?? g.__falsa) && c && p?.a ? usuario(p, "") : null;
}

const UA = { android: "Mozilla/5.0 (Linux; Android 14) Chrome/140.0", edge: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Edg/140.0" };
function sesiones(): Map<string, Sesion> {
  const x = contexto();
  if (x) return x.sesiones;
  if (!g.__sesiones) {
    g.__sesiones = new Map(); g.__ingresos = new Map();
    // Solo con la fecha de la demo: las otras sesiones y el ingreso anterior que ella muestra.
    if (process.env.DEMO_HOY) {
      const x = { u: "avidal", f: hoy(), ing: "", exp: Infinity };
      g.__sesiones.set("demo-1", { ...x, ua: UA.android, h: "11:48" }); g.__sesiones.set("demo-2", { ...x, ua: UA.edge, h: "09:05" });
      g.__ingresos.set("avidal", `${hoy()} 08:12`);
    }
  }
  return g.__sesiones;
}
export function abrirSesion(u: string, ua: string, dura: number): string {
  const S = sesiones(), I = g.__ingresos!, id = randomBytes(18).toString("base64url"), t = Date.now(), w = `${hoy()} ${hora()}`;
  for (const [k, s] of S) if (s.exp < t) S.delete(k);
  S.set(id, { u, ua: ua.slice(0, 300), f: hoy(), h: hora(), ing: I.get(u) ?? w, exp: t + dura * 1000 });
  I.set(u, w);
  return id;
}
export const cerrarSesion = (id: string): void => { const x = contexto(); sesiones().delete(id); if (x) (x.cerradas ??= new Set()).add(id); };
const cerrarTodas = (u: string, menos = ""): number => { let n = 0; for (const [k, s] of sesiones()) if (s.u === u && k !== menos) { cerrarSesion(k); n++; } return n; };
export function usuarioDeSesion(id: string, u: string): Usuario | null {
  const s = sesiones().get(id), p = db().personas.find((x) => x.u === u);
  if (!s || s.u !== u || s.exp < Date.now() || !p?.a) return null;
  s.f = hoy(); s.h = hora();
  return usuario(p, id);
}
/** "Chrome en Windows", a partir de lo que dice el navegador. */
function equipo(a: string): string {
  const b = /Edg\//.test(a) ? "Edge" : /OPR\//.test(a) ? "Opera" : /Firefox\//.test(a) ? "Firefox" : /Chrome\//.test(a) ? "Chrome" : /Safari\//.test(a) ? "Safari" : "Navegador";
  return `${b} en ${/iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android" : /Windows/.test(a) ? "Windows" : /Mac OS/.test(a) ? "Mac" : /Linux/.test(a) ? "Linux" : "este equipo"}`;
}
const cuando = (f: string, h: string): string => { const n = dias(f, hoy()); return `${n === 0 ? "Hoy" : n === 1 ? "Ayer" : dmy(f)}, ${h}`; };
/** Lo que cada uno ve en Mi cuenta. */
export function cuentaDe(u: Usuario): Foto["cuenta"] {
  const p = persona(u.username), t = Date.now(), L = [...sesiones()].filter(([, s]) => s.u === p.u && s.exp > t), [f, h] = (L.find(([k]) => k === u.sesion)?.[1].ing || `${hoy()} ${hora()}`).split(" ");
  return {
    m: p.m, t: p.t, c: p.c, ing: cuando(f, h),
    ses: L.map(([id, s]) => ({ id, cel: /iPhone|Android/.test(s.ua), t: equipo(s.ua), s: cuando(s.f, s.h), mia: id === u.sesion, o: s.f + s.h })).sort((a, b) => +b.mia - +a.mia || (a.o < b.o ? 1 : -1)).map(({ o: _o, ...s }) => s),
  };
}

// ───────────── Personas ─────────────

const reg = (quien: string, v: string, r: string, l: string) => avisar({ t: "conf", a: quien, v, r, l, u: "/configuracion/personas" });
const rol = (n: string): Rol => db().roles.find((r) => r.n === n) ?? no("Ese rol ya no existe.");
/** Nadie puede dar, quitar ni tocar permisos que no tiene. */
function alcanza(yo: Usuario, p: boolean[]): void {
  const q = PM.find((x, i) => p[i] && !yo.permisos.includes(x[3]));
  if (q) no(`Tu rol no puede ${q[1].toLowerCase()}: pídeselo a un administrador.`);
}
function otra(u: string, yo: Usuario): Persona {
  if (u === yo.username) no("Lo tuyo se cambia en Mi cuenta.");
  const p = persona(u);
  alcanza(yo, rol(p.r).p);
  return p;
}
function quedaAdmin(menos: Persona): void {
  if (!db().personas.some((p) => p !== menos && p.a && rol(p.r).fx)) no("Tiene que quedar al menos un administrador activo.");
}

/** Quienes pueden quedar a cargo de una bodega: `m` nombre nuevo, null = ya no se puede elegir. */
function responsable(n: string, m?: string | null): void {
  const d = db(), i = d.responsables.indexOf(n);
  if (m === null) { if (i > -1) d.responsables.splice(i, 1); }
  else if (m) { if (i > -1) d.responsables[i] = m; else d.responsables.push(m); for (const b of d.bodegas) if (b.r === n) b.r = m; }
  else if (i < 0) d.responsables.push(n);
}
/** El correo de stock bajo sigue a la persona cuando cambia su dirección. */
function correoNuevo(m: string, antes: string): void {
  const k = db().cfg;
  k.ml = k.ml.some((y) => y.m === m) ? k.ml.filter((y) => y.m !== antes) : k.ml.map((y) => (y.m === antes ? { ...y, m } : y));
}
function renombrar(p: Persona, n: string): void {
  p.h = [...(p.h ?? []).filter((x) => x !== n), p.n];
  if (p.a) responsable(p.n, n);
  p.n = n;
}
/** Clave al azar para que la persona entre por primera vez. Se muestra una sola vez y cierra lo que tuviera abierto. */
function temporal(u: string): string {
  const A = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", k = Array.from({ length: 12 }, () => A[randomInt(A.length)]).join("").replace(/(.{4})(?=.)/g, "$1-");
  claves().set(u, cifra(k, true));
  cerrarTodas(u);
  return k;
}
export function guardarPersona(x: { nuevo: boolean; F: FormPersona }, quien: string, yo: Usuario): { clave?: string } {
  const d = db(), p = x.nuevo ? undefined : otra(x.F.u, yo), F = { n: limpia(x.F.n), m: x.F.m.trim().toLowerCase(), u: x.F.u, r: x.F.r }, e = Object.values(erroresPersona(F, p, d.personas))[0];
  if (e) no(e);
  if (F.r !== p?.r) alcanza(yo, rol(F.r).p);
  if (!p) {
    d.personas.push({ ...F, t: "", c: "", a: true });
    responsable(F.n);
    reg(quien, "agregó a", F.n, `Se agrega ${F.n} como ${F.r}`);
    return { clave: temporal(F.u) };
  }
  const L: string[] = [];
  if (p.a && F.r !== p.r && !rol(F.r).fx) quedaAdmin(p);
  if (F.n !== p.n) { L.push(`Nombre: ${p.n} a ${F.n}`); renombrar(p, F.n); }
  if (F.m !== p.m) { L.push(`Correo: ${p.m} a ${F.m}`); correoNuevo(F.m, p.m); p.m = F.m; }
  if (F.r !== p.r) { L.push(`Rol: ${p.r} a ${F.r}`); p.r = F.r; }
  if (L.length) reg(quien, "editó a", p.n, `${p.n}. ${L.join(". ")}`);
  return {};
}
export function claveNueva(u: string, quien: string, yo: Usuario): { clave: string } {
  const p = otra(u, yo);
  reg(quien, "dio una clave nueva a", p.n, `Clave nueva para ${p.n}`);
  return { clave: temporal(u) };
}
/** Al desactivar pierde sus sesiones, deja de recibir correos y no se puede elegir como responsable. */
export function activarPersona(x: { u: string; on: boolean }, quien: string, yo: Usuario): void {
  const p = otra(x.u, yo);
  if (p.a === x.on) return;
  if (!x.on) quedaAdmin(p);
  p.a = x.on;
  if (x.on) responsable(p.n);
  else { responsable(p.n, null); for (const m of db().cfg.ml) if (m.m === p.m) m.on = false; cerrarTodas(p.u); }
  reg(quien, x.on ? "activó a" : "desactivó a", p.n, `${p.n} ${x.on ? "puede entrar otra vez" : "ya no puede entrar"}`);
}

// ───────────── Roles ─────────────

export function guardarRol(x: { antes: string; n: string; p: boolean[] }, quien: string, yo: Usuario): void {
  const d = db(), n = limpia(x.n), e = errorRol(n, x.antes, d.roles), r = x.antes ? rol(x.antes) : undefined;
  if (r?.fx) no(`${r.n} siempre puede todo.`);
  if (e) no(e);
  alcanza(yo, x.p);
  if (!r) { d.roles.push({ n, p: x.p }); reg(quien, "agregó el rol", n, `Se agrega el rol ${n}. ${puedeQue(x.p)}`); return; }
  alcanza(yo, r.p);
  const L: string[] = [];
  if (n !== r.n) { L.push(`Nombre: ${r.n} a ${n}`); for (const p of d.personas) if (p.r === r.n) p.r = n; r.n = n; }
  PM.forEach((q, i) => { if (x.p[i] !== r.p[i]) L.push((x.p[i] ? "Ahora puede " : "Ya no puede ") + q[1].toLowerCase()); });
  r.p = x.p;
  if (L.length) reg(quien, "editó el rol", n, `${n}. ${L.join(". ")}`);
}
export function eliminarRol(n: string, quien: string, yo: Usuario): void {
  const d = db(), r = rol(n);
  if (r.fx) no(`${r.n} no se puede eliminar.`);
  if (d.personas.some((p) => p.r === n)) no(`${n} tiene personas: cámbiales el rol primero.`);
  alcanza(yo, r.p);
  d.roles.splice(d.roles.indexOf(r), 1);
  reg(quien, "eliminó el rol", n, `Se elimina el rol ${n}`);
}

// ───────────── Mi cuenta ─────────────

const mio = (a: string, r: string, d = "") => avisar({ t: "cuenta", a, v: "cambió", r, d, u: "/mi-cuenta" });
export function guardarMisDatos(x: MisDatos, yo: Usuario): void {
  const d = db(), p = persona(yo.username), D: MisDatos = { n: limpia(x.n), m: x.m.trim().toLowerCase(), t: x.t.trim(), c: limpia(x.c) }, C = cambiosDatos(p, D);
  for (const k of Object.keys(CAMPOS) as (keyof MisDatos)[]) { const e = errorDato(k, D); if (e) no(e); }
  if (d.personas.some((y) => y !== p && y.m === D.m)) no("Ese correo ya lo usa otra persona.");
  if (nombreUsado(D.n, p.u, d.personas)) no("Ya hay una persona con ese nombre.");
  if (!C.length) return;
  if (D.n !== p.n) renombrar(p, D.n);
  if (D.m !== p.m) correoNuevo(D.m, p.m);
  Object.assign(p, { m: D.m, t: D.t, c: D.c });
  mio(p.n, "tus datos", `(${C.map((k) => CAMPOS[k].toLowerCase()).join(", ")})`);
}
export function guardarMiFoto(b: Uint8Array | null, yo: Usuario): void {
  const p = persona(yo.username);
  if (b) p.f = guardarFoto(`persona-${p.u}`, b); else { delete p.f; quitarFoto(`persona-${p.u}`); }
}
export function misAvisos(on: boolean, yo: Usuario): void {
  const L = db().cfg.ml, m = L.find((y) => y.m === yo.email);
  if (m) m.on = on; else if (on) L.push({ m: yo.email, on });
}
/** null = la contraseña actual no es esa. Al cambiarla se cierran las otras sesiones. */
export function cambiarClave(x: { a: string; n: string }, yo: Usuario): { n: number } | null {
  if (!calza(x.a, claveDe(yo.username) ?? no("Esa persona ya no existe."))) return null;
  const b = reglasClave(yo.username, yo.email).find((r) => !r[1](x.a, x.n, x.n));
  if (b) no(`Falta: ${b[0].charAt(0).toLowerCase()}${b[0].slice(1)}.`);
  claves().set(yo.username, cifra(x.n));
  mio(yo.nombre, "tu contraseña");
  return { n: cerrarTodas(yo.username, yo.sesion) };
}
/** Cierra una sesión propia, o todas menos esta. */
export function cerrarMias(id: string | null, yo: Usuario): { n: number } {
  if (id === null) return { n: cerrarTodas(yo.username, yo.sesion) };
  if (id === yo.sesion || sesiones().get(id)?.u !== yo.username) return { n: 0 };
  cerrarSesion(id);
  return { n: 1 };
}
