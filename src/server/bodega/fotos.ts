import "server-only";
import { contexto, db, no } from "./almacen";

export const MAX_FOTO = 2 * 1024 * 1024;
type Archivo = { tipo: string; datos: Uint8Array };
const g = globalThis as unknown as { __fotos?: Map<string, Archivo>; __foto?: number };
const guardadas = () => (g.__fotos ??= new Map());

/** El tipo se reconoce por el contenido, no por el nombre ni por lo que diga el navegador. */
function tipo(b: Uint8Array): string | null {
  const t = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && t(1, "PNG\r\n")) return "image/png";
  if (t(0, "GIF87a") || t(0, "GIF89a")) return "image/gif";
  if (t(0, "RIFF") && t(8, "WEBP")) return "image/webp";
  if (t(4, "ftypavif")) return "image/avif";
  return null;
}
/** Guarda una imagen y devuelve su dirección. */
export function guardarFoto(clave: string, datos: Uint8Array): string {
  if (datos.length > MAX_FOTO) no("La foto pesa más de 2 MB");
  const t = tipo(datos) ?? no("Ese archivo no es una imagen");
  const x = contexto(), u = `nueva-${clave}`;
  if (x) { x.fotosNuevas.set(u, { tipo: t, datos }); return u; } // el número lo pone la base al guardar
  guardadas().set(clave, { tipo: t, datos });
  g.__foto = (g.__foto ?? 0) + 1;
  return `/api/foto/${encodeURIComponent(clave)}?v=${g.__foto}`;
}
export const quitarFoto = (clave: string): void => { guardadas().delete(clave); };
export const leerFotoGuardada = (clave: string): Archivo | undefined => guardadas().get(clave);
/** La foto de un producto es la misma en todo el sistema. */
export const fotoProducto = (c: string, datos: Uint8Array | null): void => {
  const d = db();
  if (datos) d.fotos[c] = guardarFoto(`producto-${c}`, datos);
  else { delete d.fotos[c]; quitarFoto(`producto-${c}`); }
};
