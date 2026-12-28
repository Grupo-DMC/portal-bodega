"use server";

import { redirect } from "next/navigation";
import { errorCuenta } from "@/lib/acceso";
import { can } from "@/lib/rbac";
import { loginSchema } from "@/lib/schemas";
import { clearFails, endSession, isLocked, limiterKeys, recoverKeys, registerFail, SIN_BASE, startSession, verifyLogin } from "@/server/auth";
import * as demo from "@/server/bodega/personas";
import * as base from "@/server/bodega/sql/acceso";
import { enSql, paraLog } from "@/server/db/mssql";

/** `ir`: ingreso correcto, a dónde llevar a la persona (siempre una ruta propia). */
export type LoginState = { error?: string; ir?: string };
export type PedirState = { error?: string; ok?: boolean };
const DEMASIADOS = "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";

/** Si la base no responde, lo dice en la misma pantalla. Con la demo no cambia nada. */
async function conBase<T extends { error?: string }>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (!enSql()) throw e;
    console.error("[ingreso]", paraLog(e));
    return { error: SIN_BASE } as T;
  }
}
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> { return conBase(() => ingresa(formData)); }
async function ingresa(formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ username: formData.get("username"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa tus datos." };
  // Con correo o con usuario es la misma cuenta, también para contar los intentos.
  const username = await (enSql() ? base : demo).usuarioPor(parsed.data.username);

  const key = await limiterKeys(username);
  if (await isLocked(key)) return { error: DEMASIADOS };

  const user = await verifyLogin(username, parsed.data.password);
  if (!user) {
    await registerFail(key);
    // Mensaje genérico: no revela si el usuario existe.
    return { error: "Usuario o contraseña incorrectos." };
  }
  await clearFails(key);
  await startSession(user.username, formData.get("mantener") === "on");
  return { ir: user.tmp ? "/mi-cuenta" : can(user, "operar") && !can(user, "aprobar") ? "/despacho" : "/" };
}

/** Responde lo mismo exista o no la cuenta. */
export async function pedirClaveAction(_prev: PedirState, formData: FormData): Promise<PedirState> { return conBase(() => pide(formData)); }
async function pide(formData: FormData): Promise<PedirState> {
  const v = String(formData.get("cuenta") ?? "").trim().toLowerCase(), e = errorCuenta(v);
  if (e) return { error: e };
  const key = await recoverKeys();
  if (await isLocked(key)) return { error: DEMASIADOS };
  await registerFail(key);
  const de = enSql() ? base : demo;
  await de.pedirClave(await de.usuarioPor(v));
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
