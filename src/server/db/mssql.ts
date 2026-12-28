import "server-only";
import sql from "mssql";

/**
 * Conexión a SQL Server: un solo pool por instancia, con las mismas variables que Cotizaciones y Técnicos (ver .env.example).
 * Toda consulta va parametrizada: nunca se concatena texto de una persona en el SQL.
 */
const g = globalThis as unknown as { __dmcPool?: Promise<sql.ConnectionPool> };

/** `DATA_SOURCE=mssql` usa la base; `mock`, los datos de la demo en memoria. */
export const enSql = (): boolean => process.env.DATA_SOURCE === "mssql";

function config(): sql.config {
  const { DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD, DB_TLS_SERVERNAME, DB_CA_CERT, VERCEL } = process.env;
  if (!DB_SERVER || !DB_NAME || !DB_USER || !DB_PASSWORD) throw new Error("Faltan variables de la base: DB_SERVER, DB_NAME, DB_USER o DB_PASSWORD.");
  const [server, instanceName] = DB_SERVER.trim().split("\\");
  return {
    server, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    ...(instanceName ? {} : { port: Number(process.env.DB_PORT) || 1433 }),
    options: {
      encrypt: process.env.DB_ENCRYPT !== "false",
      trustServerCertificate: process.env.DB_TRUST_CERT === "true",
      ...(instanceName ? { instanceName } : {}),
      ...(DB_TLS_SERVERNAME ? { serverName: DB_TLS_SERVERNAME } : {}),
      // Certificado propio (PEM). Admite "\n" escritos como texto.
      ...(DB_CA_CERT ? { cryptoCredentialsDetails: { ca: DB_CA_CERT.replace(/\\n/g, "\n") } } : {}),
    },
    // En Vercel: pocas conexiones y se sueltan pronto, porque la instancia puede quedar suspendida.
    pool: { max: Number(process.env.DB_POOL_MAX) || (VERCEL ? 5 : 10), min: 0, idleTimeoutMillis: VERCEL ? 5000 : 30000 },
    connectionTimeout: 15000,
    requestTimeout: 30000,
  };
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function abrir(): Promise<sql.ConnectionPool> {
  // Se reintenta solo al conectar: repetir una operación podría hacerla dos veces.
  for (let i = 0; ; i++) {
    const pool = new sql.ConnectionPool(config());
    pool.on("error", (e: Error) => console.error("[base] pool:", e.message)); // sin esto, un error de fondo tumba el proceso
    try { return await pool.connect(); } catch (e) {
      void pool.close().catch(() => {});
      if (i >= 1 || (e as { code?: string }).code === "ELOGIN") throw e;
      await espera(400);
    }
  }
}
export async function getPool(): Promise<sql.ConnectionPool> {
  const actual = g.__dmcPool;
  if (actual) {
    const pool = await actual;
    if (pool.connected) return pool;
    if (g.__dmcPool === actual) g.__dmcPool = undefined; // quedó cerrado: se arma otro
  }
  return (g.__dmcPool ??= abrir().catch((e) => { g.__dmcPool = undefined; throw e; }));
}

/** Un error para el registro: sin los valores que SQL Server pone entre comillas o paréntesis. */
export function paraLog(e: unknown): string {
  const x = e as { code?: string; number?: number; lineNumber?: number; message?: string; stack?: string };
  if (x?.number) return `SQL ${x.number}, línea ${x.lineNumber}: ${(x.message ?? "").replace(/'[^']*'|\([^)]*\)/g, "…").slice(0, 300)}`;
  return x?.code ? `${x.code}: sin conexión con la base` : (x?.stack ?? String(e));
}
export type Valor = string | number | boolean | Buffer | null;
export type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Origen = sql.ConnectionPool | sql.Transaction;

/** Los bigint llegan como texto: aquí todos los id caben en un número. */
function filas(r: sql.IRecordSet<Fila>): Fila[] {
  const B = Object.entries(r.columns).filter(([, c]) => (c.type as unknown) === sql.BigInt).map(([k]) => k);
  if (B.length) for (const f of r) for (const k of B) if (f[k] !== null) f[k] = Number(f[k]);
  return [...r];
}
/** Ejecuta un lote y devuelve cada resultado. Los valores van en `@nombre`. */
export async function lotes(o: Origen, texto: string, p: Record<string, Valor> = {}): Promise<Fila[][]> {
  const r = o instanceof sql.Transaction ? new sql.Request(o) : o.request();
  for (const [k, v] of Object.entries(p)) {
    if (Buffer.isBuffer(v)) r.input(k, sql.VarBinary(sql.MAX), v);
    else if (typeof v === "string") r.input(k, v.length > 4000 ? sql.NVarChar(sql.MAX) : sql.NVarChar(4000), v);
    else if (typeof v === "boolean") r.input(k, sql.Bit, v);
    else if (v === null) r.input(k, sql.NVarChar(1), null);
    else r.input(k, Number.isInteger(v) ? sql.BigInt : sql.Decimal(18, 3), v);
  }
  return ((await r.query(texto)).recordsets as unknown as sql.IRecordSet<Fila>[]).map(filas);
}
export const consulta = async (o: Origen, texto: string, p?: Record<string, Valor>): Promise<Fila[]> => (await lotes(o, texto, p))[0] ?? [];

/** Agrega una fila y devuelve su id. Tabla y columnas las escribe el programa, nunca una persona. */
export async function agrega(o: Origen, tabla: string, x: Record<string, Valor>): Promise<number> {
  const K = Object.keys(x);
  return (await consulta(o, `INSERT INTO bodega.${tabla} (${K.join(", ")}) OUTPUT INSERTED.id VALUES (${K.map((k) => `@${k}`).join(", ")});`, x))[0].id;
}
export async function cambia(o: Origen, tabla: string, id: number, x: Record<string, Valor>): Promise<void> {
  await consulta(o, `UPDATE bodega.${tabla} SET ${Object.keys(x).map((k) => `${k} = @${k}`).join(", ")} WHERE id = @_id;`, { ...x, _id: id });
}
/** Muchas filas en un solo viaje. `texto` las lee desde `@filas` con OPENJSON. */
export const conFilas = (o: Origen, texto: string, L: object[], p: Record<string, Valor> = {}): Promise<Fila[]> => (L.length ? consulta(o, texto, { ...p, filas: JSON.stringify(L) }) : Promise.resolve([]));

export { sql };
