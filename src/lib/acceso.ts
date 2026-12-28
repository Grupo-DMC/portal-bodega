import { MAIL } from "./bodega/personas";

/** Validación del campo "Usuario o correo", igual en el navegador y en el servidor. Devuelve el error, o "". */
export function errorCuenta(v: string): string {
  if (!v) return "Ingresa tu usuario o correo.";
  if (v.includes("@")) return MAIL.test(v) && v.length <= 120 ? "" : "El correo no es válido. Revisa que esté completo, por ejemplo nombre@dmc.cl.";
  return /^[a-z0-9._-]{1,32}$/i.test(v) ? "" : "El usuario no es válido. Usa letras sin tilde, números, punto o guion.";
}
