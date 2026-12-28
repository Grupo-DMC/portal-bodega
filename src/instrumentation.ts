/** Se ejecuta una vez al iniciar el servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  (await import("./server/entorno")).exigirEntorno(process.env);
  (await import("./server/bodega/reloj")).arrancarReloj();
}
