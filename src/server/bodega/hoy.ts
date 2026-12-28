import "server-only";

const TZ = "America/Santiago";
/** Hoy en Santiago. `DEMO_HOY=aaaa-mm-dd` lo congela para comparar con la demo; el navegador recibe el mismo valor. */
export function hoy(): string {
  const f = process.env.DEMO_HOY;
  if (f && /^\d{4}-\d{2}-\d{2}$/.test(f)) return f;
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export const hora = (): string => new Intl.DateTimeFormat("es-CL", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
