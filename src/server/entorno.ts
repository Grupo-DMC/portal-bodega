/**
 * Revisa las variables de entorno. Lo usan el arranque del servidor y `npm run verificar-env`.
 * Los avisos nombran la variable y qué le falta, nunca su valor. Sin importaciones, para poder correrlo suelto.
 */
type Entorno = Record<string, string | undefined>;
const PENDIENTE = /<<.*>>/;
export function revisarEntorno(e: Entorno, vercel: boolean): { errores: string[]; avisos: string[] } {
  const E: string[] = [], A: string[] = [], hay = (k: string) => !!e[k]?.trim() && !PENDIENTE.test(e[k]!);
  if (e.DATA_SOURCE !== "mssql") E.push("DATA_SOURCE tiene que ser mssql: con otro valor se usarían datos de ejemplo.");
  for (const k of ["DB_SERVER", "DB_NAME", "DB_USER", "DB_PASSWORD", "SESSION_SECRET"]) if (!hay(k)) E.push(`Falta ${k}.`);
  for (const k of ["DB_CA_CERT", "DB_TLS_SERVERNAME"]) if (PENDIENTE.test(e[k] ?? "")) E.push(`${k} está sin completar: complétela o quítela.`);
  if (e.DB_SCHEMA !== "bodega") E.push("DB_SCHEMA tiene que ser bodega.");
  if (hay("SESSION_SECRET") && e.SESSION_SECRET!.length < 32) E.push("SESSION_SECRET necesita al menos 32 caracteres.");
  for (const k of ["DEMO_HOY", "DEMO_PASSWORD", "SOLO_DEMO", "NEXT_PUBLIC_SHOW_DEMO_USERS"]) if (e[k]) E.push(`${k} es solo para la demo: quítela.`);
  for (const k of Object.keys(e)) if (/^NEXT_PUBLIC_.*(SECRET|PASSWORD|KEY|TOKEN|DB_)/.test(k)) E.push(`${k} quedaría visible en el navegador: quítela.`);
  for (const k of ["DB_PORT", "DB_POOL_MAX"]) if (e[k] && !/^[1-9]\d*$/.test(e[k]!)) E.push(`${k} tiene que ser un número.`);
  const grave = vercel ? E : A;
  if (e.DB_ENCRYPT === "false") grave.push("DB_ENCRYPT=false manda los datos sin cifrar.");
  if (e.DB_TRUST_CERT === "true") A.push("DB_TRUST_CERT=true: la conexión va cifrada, pero no se comprueba que el servidor sea el correcto.");
  if (!hay("CRON_SECRET") || e.CRON_SECRET!.length < 32) A.push("CRON_SECRET falta o es corto (mínimo 32): sin él no sale el correo diario ni corre la tarea programada. Lo demás funciona.");
  if (!hay("RESEND_API_KEY") || !hay("CORREO_DE")) A.push("Sin RESEND_API_KEY y CORREO_DE los correos quedan guardados en la cola y no salen.");
  return { errores: E, avisos: A };
}
/** Al iniciar en producción: si falta algo, no arranca. `SOLO_DEMO=1` permite construir y comparar con la demo, nunca en Vercel. */
export function exigirEntorno(e: Entorno): void {
  if (e.NODE_ENV !== "production" || (e.SOLO_DEMO === "1" && !e.VERCEL)) return;
  const { errores, avisos } = revisarEntorno(e, !!e.VERCEL);
  for (const a of avisos) console.warn(`[variables] ${a}`);
  if (errores.length) throw new Error(`Bodega no puede iniciar:\n${errores.map((x) => `  - ${x}`).join("\n")}`);
}
