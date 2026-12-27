import { z } from "zod";
import { errorCuenta } from "./acceso";

/** Validación compartida. Cada acción define su propio esquema en `src/actions/bodega.ts`. */
export const loginSchema = z.object({
  /** Usuario o correo. */
  username: z.string().trim().toLowerCase().superRefine((v, c) => { const m = errorCuenta(v); if (m) c.addIssue({ code: "custom", message: m }); }),
  password: z.string().min(1, "Ingresa tu contraseña.").max(128),
});

export function firstError(e: z.ZodError): string {
  const i = e.issues[0];
  if (!i) return "Revise los datos ingresados.";
  return /^Invalid|^Expected|^Too (small|big)|^Required/i.test(i.message) ? "Revise los datos ingresados." : i.message;
}
