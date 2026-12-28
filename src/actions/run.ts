import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { z } from "zod";
import type { Usuario } from "@/lib/rbac";
import { firstError } from "@/lib/schemas";
import { authorize, type Exige } from "@/server/auth";
import { Aviso_, type Res } from "@/server/bodega/almacen";
import { operar } from "@/server/bodega/sql/unidad";
import { enviarPendientes } from "@/server/bodega/tarea";
import { enSql, paraLog } from "@/server/db/mssql";

/**
 * Envoltorio común de TODAS las acciones: sesión → permiso → validación Zod → lógica (en una transacción si hay base) → revalidar.
 * La entrada del cliente se trata siempre como `unknown` (nunca se confía en tipos ni roles que envíe).
 */
export async function run<S extends z.ZodType, R extends object>(
  permiso: Exige,
  schema: S,
  input: unknown,
  fn: (data: z.output<S>, user: Usuario) => Res<R>,
  clave: string | null = null,
): Promise<Res<R>> {
  const a = await authorize(permiso);
  if ("error" in a) return { ok: false, error: a.error };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  let out: Res<R>;
  try {
    out = enSql() ? await operar(a.user.username, clave, () => fn(parsed.data, a.user)) : fn(parsed.data, a.user);
  } catch (e) {
    if (e instanceof Aviso_) return { ok: false, error: e.message };
    console.error("[accion]", enSql() ? paraLog(e) : e); // detalle solo en el log del servidor
    return { ok: false, error: "No se pudo completar la operación. Intente nuevamente." };
  }
  if (out.ok) {
    revalidatePath("/", "layout");
    if (enSql()) after(() => enviarPendientes().catch((e) => console.error("[correo]", paraLog(e)))); // lo que quedó en la cola sale enseguida
  }
  return out;
}

/** Igual que `run`, para operaciones de bodega: si algo no se puede, la operación lanza el aviso y no cambia nada. `llave` evita repetir un envío. */
export async function hacer<S extends z.ZodType, R extends object = object>(permiso: Exige, schema: S, input: unknown, fn: (data: z.output<S>, quien: string, user: Usuario) => R | void): Promise<Res<R>> {
  const k = (input as { llave?: unknown } | null)?.llave, clave = typeof k === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(k) ? k : null;
  return run(permiso, schema, input, (d, u) => {
    try {
      return { ok: true, ...(fn(d, u.nombre, u) ?? {}) } as Res<R>;
    } catch (e) {
      if (e instanceof Aviso_) return { ok: false, error: e.message };
      throw e;
    }
  }, clave);
}
