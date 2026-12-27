import "server-only";
import { consulta, getPool, type Fila } from "@/server/db/mssql";
import { hora, hoy } from "./hoy";
import { revisarHora } from "./reloj";
import { ahoraSql, operar, ponerAlDia } from "./sql/unidad";

/** Lo que tiene que pasar aunque nadie entre: traer cotizaciones, avisar vencimientos, correo diario y correos en espera. Repetirla no duplica nada. */
export async function correrTarea(): Promise<{ correos: number }> {
  await ponerAlDia(true);
  // La hora es la de Santiago, así que el cambio de hora no la mueve.
  const toca = await consulta(await getPool(), `
    SELECT 1 AS si FROM bodega.configuracion WHERE id = 1 AND correo_frecuencia = 'diaria' AND correo_hora <= CAST(@hora AS time)
       AND NOT EXISTS (SELECT 1 FROM bodega.tarea_ejecucion WHERE tarea = 'correo_diario' AND fecha = @hoy AND terminada_en IS NOT NULL);`, { hora: hora(), hoy: hoy() });
  if (toca.length) await operar(null, null, () => { revisarHora(); return { ok: true }; });
  return { correos: await enviarPendientes() };
}

/** Envía lo que espera en la cola. Sin cuenta de correo configurada no toca nada: los mensajes siguen guardados. */
export async function enviarPendientes(): Promise<number> {
  const { RESEND_API_KEY: clave, CORREO_DE: de } = process.env;
  if (!clave || !de) return 0;
  const pool = await getPool();
  // Cada mensaje lo toma un solo proceso. Si ese proceso se cae, otro lo retoma a los 10 minutos.
  const L = await consulta(pool, `
    DECLARE @t TABLE (id bigint, asunto nvarchar(500), cuerpo nvarchar(max), intentos tinyint);
    UPDATE TOP (20) c SET c.estado = 'enviando', c.intentos = c.intentos + 1, c.proximo_intento_en = DATEADD(minute, 10, CAST(@ahora AS datetime2(0)))
    OUTPUT INSERTED.id, INSERTED.asunto, INSERTED.cuerpo, INSERTED.intentos INTO @t
      FROM bodega.correo_cola AS c WITH (READPAST, UPDLOCK, ROWLOCK) WHERE c.estado IN ('pendiente', 'enviando') AND c.proximo_intento_en <= @ahora;
    SELECT t.id, t.asunto, t.cuerpo, t.intentos, (SELECT d.correo FROM bodega.correo_cola_destinatario AS d WHERE d.correo_id = t.id FOR JSON PATH) AS para FROM @t AS t;`, { ahora: ahoraSql() });
  let n = 0;
  for (const m of L) {
    const error = await enviar(m, clave, de);
    if (!error) n++;
    await consulta(pool, `UPDATE bodega.correo_cola SET estado = @estado, error = @error, enviado_en = CASE WHEN @estado = 'enviado' THEN CAST(@ahora AS datetime2(0)) END,
      proximo_intento_en = DATEADD(minute, @en, CAST(@ahora AS datetime2(0))) WHERE id = @id;`, { id: m.id, estado: !error ? "enviado" : m.intentos >= 8 ? "fallido" : "pendiente", error, en: 5 * 2 ** Math.min(m.intentos, 6), ahora: ahoraSql() });
    if (error) console.error(`[correo] mensaje ${m.id}: ${error}`);
  }
  return n;
}
/** null = salió. La llave por mensaje evita que un reintento lo mande dos veces. */
async function enviar(m: Fila, clave: string, de: string): Promise<string | null> {
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", "Idempotency-Key": `bodega-${m.id}` },
      body: JSON.stringify({ from: de, to: (JSON.parse(m.para) as { correo: string }[]).map((x) => x.correo), subject: m.asunto, text: m.cuerpo }),
    });
    return r.ok ? null : `el servicio de correo respondió ${r.status}`;
  } catch (e) { return `sin respuesta del servicio de correo (${e instanceof Error ? e.name : "error"})`; }
}
