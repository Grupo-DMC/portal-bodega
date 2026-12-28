import "server-only";
import { masDias } from "@/lib/bodega/util";
import { consulta, getPool, paraLog } from "@/server/db/mssql";
import { Aviso_, unidad, type Almacen, type Contexto, type Res } from "../almacen";
import { hoy } from "../hoy";
import { guardarCambios } from "./guardar";
import { desdeCuando, leerAlmacen, OCUPADO, turno } from "./leer";

const reloj = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
/** "2026-12-25 23:01:07" en Santiago. */
export const ahoraSql = (): string => `${hoy()} ${reloj.format(new Date())}`;

const sinTurno = (e: unknown): boolean => (e as { number?: number })?.number === OCUPADO;

/**
 * Ejecuta una operación de bodega contra la base, todo o nada. Quien escribe espera a que termine el anterior (así dos
 * despachos a la vez no se pisan) y quien lee nunca ve una operación a medias.
 * `clave` repetida = ya se hizo: responde bien y no la repite.
 */
export async function operar<R extends object>(yo: string | null, clave: string | null, fn: () => Res<R>): Promise<Res<R>> {
  const o = (await getPool()).transaction();
  await o.begin();
  let abierta = true;
  o.on("rollback", () => { abierta = false; }); // la base ya la deshizo por su cuenta
  const deshace = async () => { if (abierta) await o.rollback().catch(() => {}); };
  try {
    const ya = await consulta(o, `${turno("Exclusive")} SELECT 1 AS ya FROM bodega.operacion WHERE clave = @clave;`, { clave });
    if (ya.length) { await deshace(); return { ok: true } as Res<R>; }
    const A = await leerAlmacen(o, { desde: desdeCuando(hoy()), yo: "", guardar: true });
    const p = yo ? A.personas.find((x) => x.u === yo) : undefined, id = p ? A.x.ids.get(p)! : null, v = unidad.run(A, fn);
    if (!v.ok) { await deshace(); return v; }
    await guardarCambios(o, A, A.x, { yo: id, clave, ahora: ahoraSql() });
    await o.commit();
    return v;
  } catch (e) {
    await deshace();
    if (sinTurno(e)) throw new Aviso_("Hay mucho movimiento en este momento. Inténtalo otra vez.");
    throw e;
  }
}
/** Lee todo lo que muestran las pantallas y se lo pasa a `fn`. */
export async function mirar<T>(yo: string, fn: (A: Almacen & { x: Contexto }) => T): Promise<T> {
  await ponerAlDia();
  const A = await leerAlmacen(await getPool(), { desde: desdeCuando(hoy()), yo, guardar: false });
  return unidad.run(A, () => fn(A));
}

const g = globalThis as unknown as { __alDia?: number };
/** Trae las cotizaciones aprobadas y avisa las reservas que vencen. Lo llama la tarea y también las pantallas, como mucho una vez por minuto. */
export async function ponerAlDia(siempre = false): Promise<void> {
  const t = Date.now();
  if (!siempre && t - (g.__alDia ?? 0) < 60_000) return;
  g.__alDia = t;
  try {
    await consulta(await getPool(), `
      SET XACT_ABORT ON; BEGIN TRAN; ${turno("Exclusive")}
      EXEC bodega.incorporar_pedidos;
      INSERT INTO bodega.notificacion (tipo, verbo, referencia, detalle, texto, enlace, clave_unica, creado_en)
      SELECT 'cot', N'Se aprobó', v.numero, N'y quedó lista para despachar', v.cliente, CONCAT('/despachar/', v.numero), CONCAT('cot|', v.id), @ahora
        FROM bodega.v_pedido AS v WHERE v.estado = 'Pendiente' AND NOT EXISTS (SELECT 1 FROM bodega.notificacion AS n WHERE n.clave_unica = CONCAT('cot|', v.id));
      INSERT INTO bodega.notificacion (tipo, verbo, referencia, texto, enlace, clave_unica, creado_en)
      SELECT x.tipo, x.verbo, x.numero, x.texto, CONCAT('/despachar/', x.numero), x.clave, @ahora
        FROM (SELECT v.numero, CASE WHEN v.estado = 'Vencida' THEN 'vencida' ELSE 'vence' END AS tipo,
                     CASE WHEN v.estado = 'Vencida' THEN N'Venció la reserva de' WHEN v.vence_el = @hoy THEN N'Vence hoy la reserva de' WHEN v.vence_el = @manana THEN N'Vence mañana la reserva de' ELSE CONCAT(N'Vence en ', DATEDIFF(day, CAST(@hoy AS date), v.vence_el), N' días la reserva de') END AS verbo,
                     CASE WHEN v.estado = 'Vencida' THEN v.cliente ELSE CONCAT(v.cliente, N'. ', CASE WHEN v.pedido > 0 THEN (v.pedido - v.pendiente) * 100 / v.pedido ELSE 0 END, N'% despachado') END AS texto,
                     CONCAT(CASE WHEN v.estado = 'Vencida' THEN 'vencida|' ELSE 'vence|' END, v.id) AS clave
                FROM bodega.v_pedido AS v WHERE v.estado = 'Vencida' OR (v.estado IN ('Pendiente', 'Parcial') AND v.vence_el <= @semana)) AS x
       WHERE NOT EXISTS (SELECT 1 FROM bodega.notificacion AS n WHERE n.clave_unica = x.clave);
      COMMIT;`, { ahora: ahoraSql(), hoy: hoy(), manana: masDias(hoy(), 1), semana: masDias(hoy(), 7) });
  } catch (e) {
    g.__alDia = 0;
    if (siempre) throw e;
    console.error("[al día]", paraLog(e)); // las pantallas se muestran igual
  }
}
