/** Miles con punto. */
export const fm = (n: number | string): string => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
/** Con signo explícito. */
export const sg = (n: number): string => (n < 0 ? "−" : "+") + fm(Math.abs(n));
/** Sin tildes ni mayúsculas. */
export const norm = (s: string | undefined): string => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Además sin guiones ni espacios: "sd51" encuentra "SD-51". */
export const clave = (s: string): string => norm(s).replace(/[^a-z0-9]/g, "");
export const pl = (n: number, a: string, b: string): string => (n === 1 ? `1 ${a}` : `${fm(n)} ${b}`);

const DIA = 864e5;
export const utc = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
export const isoDe = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const masDias = (iso: string, n: number): string => isoDe(utc(iso) + n * DIA);
/** Días de `a` hasta `b`. */
export const dias = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / DIA);
export const dmy = (iso: string): string => iso.split("-").reverse().join("/");
export const dm = (iso: string): string => dmy(iso).slice(0, 5);
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export const vence = (d: number): string => (d === 0 ? "Vence hoy" : d === 1 ? "Vence mañana" : `Vence en ${d} días`);
export const iniciales = (n: string): string => n.trim().split(/\s+/).map((x) => x[0] ?? "").slice(0, 2).join("").toUpperCase();
