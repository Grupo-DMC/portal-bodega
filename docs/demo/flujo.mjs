#!/usr/bin/env node
/* Recorrido cruzado sobre la app construida: ingresar, despachar parcial, devolver, revisar, contar y ajustar,
   y que Inicio, Inventario, Ficha, Reservas, Movimientos, menú y campana digan lo mismo. Después: permisos de los
   tres roles en el servidor, sesiones, claves temporales, dos despachos a la vez y la app sin DEMO_HOY.
   Uso (después de `next build`): node docs/demo/flujo.mjs */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';

const PUERTO = process.env.PUERTO ?? '3100', APP = `http://localhost:${PUERTO}`, CLAVE = 'dmc2026';
const base = { ...process.env, DATA_SOURCE: 'mock', SOLO_DEMO: '1', SESSION_SECRET: 'solo-para-comparar-0123456789abcdef0123456789', DEMO_PASSWORD: CLAVE };
delete base.DEMO_HOY;
let ok = 0, mal = 0;
const si = (t, x, d = '') => { if (x) ok++; else mal++; console.log(`${x ? 'OK ' : 'MAL'} ${t}${x || d === '' ? '' : `  → ${typeof d === 'string' ? d : JSON.stringify(d)}`}`); };
const igual = (t, a, b) => si(t, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
fs.mkdirSync('comparacion', { recursive: true });
async function con(env, f) {
  const log = fs.openSync('comparacion/flujo.log', 'w'), p = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PUERTO], { env, stdio: ['ignore', log, log] });
  try { for (let i = 0; i < 80; i++) { try { await fetch(APP + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } } await f(); }
  catch (e) { si('sin errores', false, String(e.stack).slice(0, 900)); }
  finally { p.kill(); await new Promise((r) => setTimeout(r, 500)); }
}
const nav = await chromium.launch(), errores = [];
async function entra(u, pw = CLAVE, ua) {
  const cx = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago', reducedMotion: 'reduce', ...(ua ? { userAgent: ua } : {}) }), pg = await cx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on('pageerror', (e) => errores.push(`${u} ${pg.url()} ${String(e).slice(0, 200)}`));
  pg.on('console', (m) => m.type() === 'error' && errores.push(`${u} ${pg.url()} ${m.text().slice(0, 200)}`));
  await pg.goto(APP + '/login'); await pg.fill('[name=username]', u); await pg.fill('[name=password]', pw); await pg.click('[type=submit]');
  await pg.waitForURL((x) => !x.pathname.startsWith('/login'), { waitUntil: 'load' }).catch(() => {});
  return pg;
}
const ve = async (pg, r) => { await pg.goto(APP + r, { waitUntil: 'load' }); await pg.waitForTimeout(250); return new URL(pg.url()).pathname; };
const c = (pg, s) => pg.locator(s).locator('visible=true').first().click();
const toast = async (pg) => { await pg.waitForSelector('#toast.show'); return pg.locator('#toast').innerText(); };
const num = (t) => +String(t).replace(/\./g, '').replace('−', '-');

/** Lo que cada pantalla dice de un producto. */
async function dice(pg, p) {
  await ve(pg, '/inventario');
  const inv = num(await pg.locator(`.iv-l li:has([data-mv="${p}"]) .iv-q b`).first().textContent());
  await ve(pg, `/ficha/${p}`);
  const fic = await pg.locator('.fx-w > li:not(.tran) > b').evaluateAll((L) => L.map((x) => +x.textContent.replace(/\./g, '')));
  const res = await pg.locator('.fi-r li b.num:last-child').evaluateAll((L) => L.reduce((s, x) => s + +x.textContent.replace(/\./g, ''), 0));
  await ve(pg, `/movimientos/${p}`); await c(pg, '[data-mw=t]');
  const F = await pg.locator('#mol tbody tr').evaluateAll((L) => L.map((r) => [...r.cells].map((x) => x.textContent)));
  const saldo = {}; for (const f of F) saldo[f[6]] ??= num(f[5]);
  await ve(pg, '/');
  const bay = pg.locator(`[data-bay="${p}"]`), ini = (await bay.count()) ? num(/quedan ([\d.]+)/.exec(await bay.first().getAttribute('aria-label'))[1]) : null;
  await ve(pg, '/reservas');
  const rv = pg.locator(`.iv-r:has([data-mv="${p}"]) .iv-q b, li:has(> * a[href="/ficha/${p}"]) .iv-q b`), rsv = (await rv.count()) ? num(await rv.first().textContent()) : 0;
  return { inv, fic, res, saldo, ini, rsv, ult: F[0] };
}
/** Las cuatro cuentas del menú contra sus listas. */
async function menu(pg) {
  await ve(pg, '/');
  const n = async (h) => { const e = pg.locator(`#menu a[href="${h}"] em`); return (await e.count()) ? num(await e.first().textContent()) : 0; };
  const M = { cotizaciones: await n('/cotizaciones'), parciales: await n('/parciales'), revision: await n('/revision'), critico: await n('/stock-critico') };
  const L = {};
  await ve(pg, '/cotizaciones'); L.cotizaciones = await pg.locator('.cq-r').evaluateAll((X) => X.filter((x) => /Pendiente/.test(x.textContent)).length);
  await ve(pg, '/parciales'); L.parciales = await pg.locator('#pal > li').count();
  await ve(pg, '/revision'); L.revision = await pg.locator('#rxl > li').count();
  await ve(pg, '/stock-critico'); L.critico = (await pg.locator('#scl h2 .num').allTextContents()).reduce((s, x) => s + num(x), 0);
  return [M, L];
}
const campana = async (pg) => { await ve(pg, '/'); await c(pg, '#nb'); const t = (await pg.locator('#nd .nd-item').allInnerTexts()).slice(0, 4).map((x) => x.replace(/\s+/g, ' ')); await pg.keyboard.press('Escape'); return t; };
const acuerdo = (t, d, central, tecnicos) => {
  igual(`${t}: Ficha por bodega`, d.fic, [central, tecnicos]); igual(`${t}: Inventario`, d.inv, central + tecnicos);
  if (d.ini !== null) igual(`${t}: Inicio`, d.ini, central + tecnicos);
  igual(`${t}: Reservas y Ficha`, d.rsv, d.res);
  for (const [b, x] of [['Central', central], ['Técnicos', tecnicos]]) if (d.saldo[b] !== undefined) igual(`${t}: saldo de Movimientos en ${b}`, d.saldo[b], x);
};

console.log('── Recorrido cruzado');
const POST = {}; // acciones capturadas del administrador, para repetirlas con otros roles
await con({ ...base, DEMO_HOY: '2026-12-18' }, async () => {
  const a = await entra('avidal');
  a.on('request', (r) => { const h = r.headers(); if (r.method() === 'POST' && h['next-action']) POST[h['next-action']] ??= { url: r.url(), h, d: r.postDataBuffer(), v: new URL(r.url()).pathname }; });
  const P = 'SD52', d0 = await dice(a, P); let [C, T] = d0.fic;
  acuerdo('Al partir', d0, C, T);
  // 1 ingresar 5 a Central
  await ve(a, '/entradas'); await c(a, '#enm'); await a.locator('[data-pk]').first().selectOption(P); await a.locator('.er input').first().fill('5').catch(async () => a.keyboard.type('5'));
  await a.fill('[data-d=prov]', 'Proveedor'); await a.fill('[data-d=pl]', 'PL-9001'); await a.fill('[data-d=fac]', 'F-9001'); await c(a, '#enok'); await a.waitForTimeout(700);
  let d = await dice(a, P); C += 5; acuerdo('Tras ingresar 5', d, C, T);
  // 2 despachar parcial
  await ve(a, '/reservas');
  await ve(a, `/ficha/${P}`); const cot = (await a.locator('.fi-r li a b').first().textContent()).trim(), antes = d.res;
  await ve(a, `/despachar/${cot}`);
  const i = await a.locator('.ln').evaluateAll((L, p) => L.find((x) => x.textContent.includes(p))?.getAttribute('data-i'), P);
  await c(a, `.ln[data-i="${i}"] [data-s="1"]`); await a.fill('[data-doc="Guía de despacho"]', '47001'); await c(a, '#dok'); await a.waitForTimeout(800);
  d = await dice(a, P); C -= 1; acuerdo(`Tras despachar 1 de ${cot}`, d, C, T); igual('La reserva baja en 1', d.res, antes - 1);
  si('Movimientos dice la cotización', d.ult.join(' ').includes(cot), d.ult);
  let [M, L] = await menu(a); igual('Menú igual a las listas', M, L);
  si(`${cot} quedó en Parciales`, (await ve(a, '/parciales'), await a.locator('#pal').innerText()).includes(cot));
  si('La campana lo cuenta', (await campana(a)).some((x) => x.includes(cot)), await campana(a));
  // 3 devolver
  await ve(a, '/entradas'); await c(a, '#ent2'); await a.fill('#dvq', cot.replace('COT', '')); await a.keyboard.press('Enter'); await a.waitForTimeout(200);
  await a.locator('li.dvl', { hasText: P }).locator('[data-s="1"]').first().click(); await c(a, '[name=dvm][value="Error de pedido"]'); await c(a, '#dvk'); await a.waitForTimeout(800);
  const rev = M.revision; [M, L] = await menu(a); igual('Menú tras devolver', M, L); igual('Una devolución más por revisar', M.revision, rev + 1);
  d = await dice(a, P); acuerdo('Tras devolver (no suma todavía)', d, C, T);
  // 4 revisar: vuelve al stock
  await ve(a, '/revision'); const id = (await a.locator('#rxl > li', { hasText: cot }).evaluateAll((L) => L.map((x) => x.getAttribute('data-id')))).sort().pop(), li = a.locator(`[data-id=${id}]`).first();
  if (!(await li.locator('[data-e=nuevo]').first().isVisible())) await li.locator('.rx-tb').first().click();
  await a.locator(`[data-id=${id}] [data-e=nuevo]`).first().click(); await a.locator(`[data-id=${id}] [data-a=ok]`).first().click(); await a.waitForTimeout(700);
  d = await dice(a, P); C += 1; acuerdo(`Tras revisar ${id}`, d, C, T); [M, L] = await menu(a); igual('Menú tras revisar', M, L); igual('Una menos por revisar', M.revision, rev);
  // 5 contar y ajustar: mientras se cuenta sale otra; se aplica la diferencia
  await ve(a, '/bodega/BC'); await c(a, '[data-bc=BC]'); await a.waitForURL(/\/conteo\//); const cnt = a.url().split('/').pop();
  await a.locator(`[data-c="${P}"] input`).first().fill(String(C + 2)); await a.waitForTimeout(900);
  await ve(a, '/salida-manual'); await c(a, `[data-c=${P}] .ag`); await c(a, '[data-m="Uso interno"]'); await a.fill('#saw input', 'prueba'); await a.fill('[data-doc="Guía de despacho"]', '47002'); await c(a, '#sao'); await a.waitForTimeout(700); C -= 1;
  await ve(a, `/conteo/${cnt}`); await c(a, '[data-go=fin]'); await a.waitForTimeout(700); if (await a.locator('[data-go=ok]').count() === 0) { await a.reload(); await a.waitForTimeout(400); }
  await c(a, '[data-go=ok]'); await a.waitForTimeout(800); C += 2;
  d = await dice(a, P); acuerdo('Tras ajustar +2 con una salida en medio', d, C, T);
  si('La campana cuenta el conteo', (await campana(a)).some((x) => x.includes(cnt)), await campana(a));
  [M, L] = await menu(a); igual('Menú al final', M, L);

  // 6 dos despachos a la vez de lo mismo
  const n0 = (await dice(a, P)).fic[0], b1 = await entra('avidal'), b2 = await entra('avidal');
  for (const p of [b1, b2]) { await ve(p, '/salida-manual'); await c(p, `[data-c=${P}] .ag`); const q = p.locator(`[data-c=${P}] input[inputmode=numeric]`).first(); await q.fill(String(n0)); await c(p, '[data-m="Uso interno"]'); await p.fill('#saw input', 'todo'); await p.fill('[data-doc="Guía de despacho"]', '47003'); }
  await Promise.all([c(b1, '#sao'), c(b2, '#sao')]); await a.waitForTimeout(1200);
  d = await dice(a, P); igual('Dos salidas simultáneas de todo: solo una pasa, nunca negativo', d.fic[0], 0);

  // 7 correo "Apenas pase": sale al cruzar el mínimo
  const log = () => fs.readFileSync('comparacion/flujo.log', 'utf8').split('\n').filter((x) => x.includes('[correo simulado]')), n1 = log().length;
  await ve(a, '/configuracion/avisos'); await c(a, '[data-fr=inmediata]'); await c(a, '[data-gu]'); await a.waitForTimeout(600);
  await ve(a, '/ficha/SD60'); const [q60] = await a.locator('.fx-w > li:not(.tran) > b').evaluateAll((L) => L.map((x) => +x.textContent.replace(/\./g, '')));
  await ve(a, '/salida-manual'); await c(a, '[data-c=SD60] .ag'); await a.locator('[data-c=SD60] input[inputmode=numeric]').first().fill(String(q60)); await c(a, '[data-m="Uso interno"]'); await a.fill('#saw input', 'x'); await a.fill('[data-doc="Guía de despacho"]', '47004'); await c(a, '#sao'); await a.waitForTimeout(800);
  si('Correo al cruzar el mínimo', log().length === n1 + 1 && /3 destinatarios: Alerta de stock: SD60/.test(log().at(-1)), log());

  // más acciones de administrador, para probarlas con otros roles
  await ve(a, '/maestros/bodegas'); await c(a, '[data-bo=BTR]').catch(() => {});
  await ve(a, '/producto-editar/SD60'); await a.fill('[data-pf=d]', 'Antena de prueba'); await c(a, '#pf [type=submit]'); await a.waitForTimeout(600);
  await ve(a, '/configuracion/reservas'); await c(a, '[data-dn="30"]'); await c(a, '[data-gu]'); await a.waitForTimeout(600);
  await ve(a, '/configuracion/personas'); await c(a, '.cf-hd [data-rn=""]'); await a.fill('#cu_n', 'Supervisor'); await c(a, '[data-pi="0"]'); await c(a, '[data-pi="3"]'); await c(a, '#cfu [type=submit]'); await a.waitForTimeout(600);

  console.log('── Roles');
  const l = await entra('lperez'), g = await entra('gcoloma');
  igual('Bodeguero entra a Despacho', new URL(l.url()).pathname, '/despacho'); igual('Ventas entra a Inicio', new URL(g.url()).pathname, '/');
  for (const [p, n] of [[l, 'Bodeguero'], [g, 'Ventas']]) {
    for (const r of ['/productos', '/producto-nuevo', '/producto-editar/SD51', '/maestros/familias', '/maestros/bodegas', '/bodega/BC', '/bodega-nueva', '/bodega-editar/BC', '/auditar/BC', '/configuracion', '/configuracion/personas']) igual(`${n} no abre ${r}`, await ve(p, r), '/');
    for (const r of ['/inventario', '/reservas', '/movimientos', '/stock-critico', '/mi-cuenta', '/ficha/SD51']) igual(`${n} abre ${r}`, await ve(p, r), r);
    igual(`${n}: el menú no ofrece Maestros ni Configuración`, await p.locator('#dd-mae, #menu a[href="/configuracion"]').count(), 0);
    const html = await (await p.request.get(APP + '/inventario')).text(); si(`${n}: no recibe datos de otras personas`, !html.includes('gcoloma@dmc.cl') || n === 'Ventas');
  }
  // Las mismas peticiones del administrador, enviadas por quien no puede.
  const repite = async (p, x) => { const r = await p.request.fetch(x.url, { method: 'POST', headers: Object.fromEntries(Object.entries(x.h).filter(([k]) => /^(next-action|content-type|accept|next-router-state-tree)$/.test(k))), data: x.d, maxRedirects: 0 }); return r.text(); };
  const esperado = { Bodeguero: { '/producto-editar/SD60': 1, '/configuracion/reservas': 1, '/configuracion/personas': 1 }, Ventas: { '/entradas': 1, '/salida-manual': 1, '/producto-editar/SD60': 1, '/configuracion/reservas': 1, '/configuracion/personas': 1, '/bodega/BC': 1, [`/conteo/${cnt}`]: 1, [`/despachar/${cot}`]: 1, '/revision': 1 } };
  for (const [p, n] of [[l, 'Bodeguero'], [g, 'Ventas']]) for (const x of Object.values(POST)) if (esperado[n][x.v]) si(`${n}: el servidor rechaza la acción de ${x.v}`, (await repite(p, x)).includes('no tiene permiso'));
  await ve(l, '/conteo/CNT-0034'); await c(l, '[data-go=ok]'); si('Bodeguero no aprueba conteos', /permiso/.test(await toast(l)));
  await ve(g, '/salida-manual'); await c(g, '[data-c=PED-01] .ag'); await c(g, '[data-m="Uso interno"]'); await g.fill('#saw input', 'x'); await g.fill('[data-doc="Guía de despacho"]', '1'); await c(g, '#sao'); await g.waitForTimeout(400); si('Ventas no saca stock', /permiso/.test(await g.locator('#toast').innerText()), await g.locator('#toast').innerText());
  const nadie = await nav.newContext(); si('Sin sesión el servidor rechaza', /sesión expiró|login/.test(await repite({ request: nadie.request }, Object.values(POST)[0])));

  console.log('── Personas, claves y sesiones');
  // Un rol con Configurar pero sin Maestros no puede dar lo que no tiene.
  await ve(a, '/configuracion/personas'); await c(a, '.cf-hd [data-pn=""]'); await a.fill('#cu_n', 'Marcela Soto'); await a.fill('#cu_m', 'msoto@dmc.cl'); await a.selectOption('#cu_r', 'Supervisor'); await c(a, '#cfu [type=submit]');
  const tmp = await a.locator('#cfuk').innerText(); await c(a, '#cfu [data-x]'); si('Clave temporal', /^\w{4}-\w{4}-\w{4}$/.test(tmp), tmp);
  await a.reload(); si('No se vuelve a mostrar', !(await a.content()).includes(tmp));
  const m = await entra('msoto', tmp); igual('Con clave temporal llega a Mi cuenta', new URL(m.url()).pathname, '/mi-cuenta'); igual('…y no puede ir a otra parte', await ve(m, '/inventario'), '/mi-cuenta');
  si('…ni ejecutar acciones', (await repite(m, Object.values(POST)[0])).includes('clave temporal'));
  await m.fill('#yop_a', 'no es esta'); await m.fill('#yop_n', 'Bodega norte 27'); await m.fill('#yop_r', 'Bodega norte 27'); await c(m, '#yop [type=submit]'); await m.waitForTimeout(500); igual('Contraseña actual mala', await m.locator('#yope').innerText(), 'Tu contraseña actual no es esa.');
  await m.fill('#yop_a', tmp); await c(m, '#yop [type=submit]'); await m.waitForTimeout(700); igual('Con la clave cambiada entra a todo', await ve(m, '/inventario'), '/inventario');
  await ve(m, '/configuracion/personas'); await c(m, '[data-pe=lperez]'); await m.selectOption('#cu_r', 'Administrador'); await c(m, '#cfu [type=submit]'); si('No puede dar permisos que no tiene', /Tu rol no puede/.test(await toast(m)));
  await c(m, '#cfu [data-x]'); await c(m, '[data-pe=avidal]'); await c(m, '[data-pk]'); await m.waitForTimeout(400); si('Ni cambiar la clave de un administrador', /Tu rol no puede/.test(await m.locator('#toast').innerText()));
  // Desactivar corta la sesión
  await ve(a, '/configuracion/personas'); await c(a, '[data-pe=msoto]'); await c(a, '[data-po]'); await c(a, '#cfu [type=submit]'); await a.waitForTimeout(600); igual('Desactivada pierde la sesión', await ve(m, '/inventario'), '/login');
  const m2 = await entra('msoto', 'Bodega norte 27'); igual('…y no puede entrar', new URL(m2.url()).pathname, '/login');
  // Cerrar sesiones y cambiar contraseña
  const g2 = await entra('gcoloma', CLAVE, 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36');
  await ve(g, '/mi-cuenta'); si('Mi cuenta muestra el otro equipo', (await g.locator('#yos').innerText()).includes('Chrome en Android')); await c(g, '[data-ys]'); await g.waitForTimeout(500); igual('Cerrar una sesión la corta en el servidor', await ve(g2, '/inventario'), '/login');
  const g3 = await entra('gcoloma'); await ve(g, '/mi-cuenta'); await g.fill('#yop_a', CLAVE); await g.fill('#yop_n', 'Ventas del sur 88'); await g.fill('#yop_r', 'Ventas del sur 88'); await c(g, '#yop [type=submit]'); await g.waitForTimeout(700);
  igual('Cambiar la contraseña cierra las otras', await ve(g3, '/'), '/login'); igual('…y conserva esta', await ve(g, '/'), '/');
  const ga = await entra('gcoloma'); igual('La contraseña anterior ya no sirve', new URL(ga.url()).pathname, '/login');
  // Cookie copiada tras salir
  const ck = await l.context().cookies(); await c(l, '.btn-logout'); await l.waitForURL(/login/); const l2 = await nav.newContext(); await l2.addCookies(ck); const lp = await l2.newPage(); igual('Una cookie copiada no sirve después de salir', await ve(lp, '/'), '/login');
  // Foto de perfil
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP8z8DAwMDAxAADCBYAG9sBBNvm4OEAAAAASUVORK5CYII=', 'base64');
  await ve(a, '/mi-cuenta'); await a.setInputFiles('[data-yf]', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }); si('Foto: rechaza otro archivo', /Solo sirven/.test(await toast(a)));
  await a.setInputFiles('[data-yf]', { name: 'yo.png', mimeType: 'image/png', buffer: png }); await a.waitForSelector('#cta .avatar img'); si('Foto en la barra', true);
  const src = await a.locator('#cta .avatar img').getAttribute('src'); si('La foto pide sesión', (await (await nav.newContext()).request.get(APP + src, { maxRedirects: 0 })).status() === 401); await c(a, '[data-yq]'); await a.waitForTimeout(500); igual('Quitar foto', await a.locator('#cta .avatar img').count(), 0);
});

console.log('── Sin DEMO_HOY');
await con(base, async () => {
  const a = await entra('avidal'), hoy = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()).replace(/-/g, '/');
  await ve(a, '/mi-cuenta'); const t = await a.locator('#yo').innerText(); si('Solo la sesión real', (await a.locator('#yos li').count()) === 1 && !/Android|11:48|08:12/.test(t), t.slice(0, 300));
  await ve(a, '/auditar/BC'); si(`Fecha real (${hoy})`, (await a.locator('.kn-h').innerText()).includes(hoy), await a.locator('.kn-h').innerText());
  for (const [r, x] of [['/productos/nuevo', '/producto-nuevo'], ['/productos/SD51', '/ficha/SD51'], ['/productos/SD51/editar', '/producto-editar/SD51'], ['/maestros/subfamilias', '/maestros/familias'], ['/toma-inventario/CNT-0033', '/conteo/CNT-0033'], ['/maestros', '/'], ['/login', '/']]) igual(`Dirección anterior ${r}`, await ve(a, r), x);
  // Correo diario: se pone la hora del minuto que viene
  const h = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(Date.now() + 6e4));
  if (h !== '00:00') {
    await ve(a, '/configuracion/avisos'); await a.fill('#cfh', h); await c(a, '[data-gu]'); await a.waitForTimeout(600); si('Dice que sale hoy', (await a.locator('#cfn').innerText()).includes(`hoy a las ${h}`), await a.locator('#cfn').innerText());
    await a.waitForTimeout(95e3); const L = fs.readFileSync('comparacion/flujo.log', 'utf8').split('\n').filter((x) => x.includes('[correo simulado]')); si('Correo diario a su hora, una sola vez', L.length === 1 && /y \d+ más/.test(L[0]), L);
  }
  for (const w of [320, 360, 390, 768, 1024, 1440, 1920]) {
    await a.setViewportSize({ width: w, height: 900 }); const M = [];
    for (const r of ['/', '/despacho', '/despachar/COT20887', '/cotizaciones', '/parciales', '/entradas', '/revision', '/devoluciones', '/salida-manual', '/inventario', '/ficha/SD51', '/reservas', '/stock-critico', '/movimientos', '/toma-inventario', '/conteo/CNT-0033', '/productos', '/producto-nuevo', '/producto-editar/SD51', '/maestros/familias', '/maestros/bodegas', '/bodega/BC', '/bodega-nueva', '/bodega-editar/BT', '/auditar/BC', '/configuracion/semaforo', '/configuracion/avisos', '/configuracion/correo', '/configuracion/reservas', '/configuracion/motivos', '/configuracion/personas', '/mi-cuenta']) { await ve(a, r); const x = await a.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 0) M.push(`${r} +${x}`); }
    si(`Sin desborde a ${w}`, !M.length, M);
  }
  await a.setViewportSize({ width: 1440, height: 900 });
  // Borrador que se recupera y foto de producto
  await ve(a, '/producto-editar/SD51'); await a.fill('[data-pf=d]', 'A medias'); await c(a, '.d-back'); await a.waitForTimeout(500); await a.goBack(); await a.waitForSelector('[data-pf=d]'); igual('Recupera lo que se llevaba escrito', await a.inputValue('[data-pf=d]'), 'A medias');
  await ve(a, '/ficha/SD51'); const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP8z8DAwMDAxAADCBYAG9sBBNvm4OEAAAAASUVORK5CYII=', 'base64');
  await a.setInputFiles('[data-fup]', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('no soy una imagen') }); si('Foto falsa: el servidor la rechaza', /no es una imagen/.test(await toast(a))); await a.waitForTimeout(2600);
  await a.setInputFiles('[data-fup]', { name: 'x.png', mimeType: 'image/png', buffer: png }); await a.waitForTimeout(700); await ve(a, '/inventario'); si('La foto se ve en Inventario', (await a.locator('[data-ft=SD51] img').count()) > 0);
  for (const r of ['/', '/despacho', '/cotizaciones', '/parciales', '/entradas', '/revision', '/devoluciones', '/salida-manual', '/inventario', '/reservas', '/stock-critico', '/movimientos', '/toma-inventario', '/productos', '/maestros/familias', '/maestros/bodegas', '/configuracion']) igual(`Abre ${r}`, await ve(a, r), r);
});
si('Consola limpia', !errores.length, errores.slice(0, 8));
await nav.close();
console.log(`\nFlujo: ${ok} de ${ok + mal} bien`);
process.exit(mal ? 1 : 0);
