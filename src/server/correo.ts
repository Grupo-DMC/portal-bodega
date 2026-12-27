import "server-only";
import { contexto } from "./bodega/almacen";

/** Todo correo del sistema sale por aquí. Con la base queda en su cola, en la misma transacción, y lo envía la tarea. */
export type Mensaje = { para: string[]; asunto: string; cuerpo: string; w: string };
export interface Correo { enviar(m: Mensaje): void }

const g = globalThis as unknown as { __correos?: Mensaje[] };
/** Simulado: no sale nada a la red; queda registrado en la memoria y en el log del servidor. */
const simulado: Correo = {
  enviar(m) {
    const x = contexto();
    if (x) { x.correos.push(m); return; }
    const L = (g.__correos ??= []);
    L.unshift(m);
    L.length = Math.min(L.length, 200);
    console.info(`[correo simulado] ${m.para.length} destinatarios: ${m.asunto}`);
  },
};
export const correo: Correo = simulado;
export const enviados = (): Mensaje[] => g.__correos ?? [];
