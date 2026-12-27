#!/usr/bin/env node
/* Prueba del ingreso sobre la app construida: errores, correo o usuario, «Mantener sesión», clave olvidada, límites, CSP y desborde.
   Uso (después de `next build`): node docs/demo/ingreso.mjs */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';

const PUERTO = process.env.PUERTO ?? '3100', APP = `http://localhost:${PUERTO}`, CLAVE = 'dmc2026';
const env = { ...process.env, DATA_SOURCE: 'mock', SOLO_DEMO: '1', SESSION_SECRET: 'solo-para-comparar-0123456789abcdef0123456789', DEMO_PASSWORD: CLAVE, DEMO_HOY: '' };
let ok = 0, mal = 0;
const si = (t, x, d = '') => { if (x) ok++; else mal++; console.log(`${x ? 'OK ' : 'MAL'} ${t}${x || d === '' ? '' : `  → ${JSON.stringify(d)}`}`); };
const igual = (t, a, b) => si(t, JSON.stringify(a) === JSON.stringify(b), [a, b]);
fs.mkdirSync('comparacion', { recursive: true });
const log = fs.openSync('comparacion/ingreso.log', 'w'), srv = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PUERTO], { env, stdio: ['ignore', log, log] });
for (let i = 0; i < 80; i++) { try { await fetch(APP + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
const nav = await chromium.launch(), errores = [];
// Cada equipo con su IP, para que los límites de uno no toquen a otro.
let ip = 1;
async function abre(op = {}) {
  const cx = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL', extraHTTPHeaders: { 'x-forwarded-for': `10.0.0.${ip++}` }, ...op }), pg = await cx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on('pageerror', (e) => errores.push(String(e).slice(0, 200))); pg.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 200)));
  await pg.goto(APP + '/login'); return pg;
}
const entra = async (pg, u, c = CLAVE) => { await pg.fill('#user', u); await pg.fill('#pass', c); await pg.click('[type=submit]'); };
const llega = async (pg) => { await pg.waitForURL((x) => !x.pathname.startsWith('/login')); return new URL(pg.url()).pathname; };
const foco = (pg) => pg.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
try {
  const p = await abre();
  igual('Título', await p.title(), 'Iniciar sesión — Bodega DMC'); igual('Foco en usuario', await foco(p), 'user');
  await p.waitForTimeout(700); await p.screenshot({ path: 'comparacion/ingreso-1440.png' });
  await p.click('[type=submit]'); igual('Vacío', await p.locator('.msg').allInnerTexts(), ['Ingresa tu usuario o correo.', 'Ingresa tu contraseña.']); igual('Foco al primer error', await foco(p), 'user');
  await entra(p, 'nadie@dmc'); si('Correo incompleto', (await p.locator('#userMsg').innerText()).startsWith('El correo no es válido'));
  await entra(p, 'nadie', 'x'); await p.waitForSelector('.alert'); const e1 = await p.locator('.alert').innerText();
  igual('Error genérico', e1, 'Usuario o contraseña incorrectos.'); igual('Borra la contraseña y deja el foco ahí', [await p.inputValue('#pass'), await foco(p)], ['', 'pass']);
  await p.screenshot({ path: 'comparacion/ingreso-error.png' });
  await p.fill('#pass', 'a'); igual('Al escribir se va el error', await p.locator('.alert').count(), 0);
  await p.click('.reveal'); igual('Mostrar contraseña', await p.getAttribute('#pass', 'type'), 'text');
  await entra(p, 'LPEREZ'); await p.waitForSelector('.done-ico'); await p.screenshot({ path: 'comparacion/ingreso-listo.png' }); igual('Bodeguero va a Despacho', await llega(p), '/despacho');
  const ck = (await p.context().cookies()).find((c) => c.name.includes('session')); igual('Sin mantener: cookie de sesión', ck.expires, -1);
  await p.goto(APP + '/login'); igual('Con sesión, /login lleva al inicio', new URL(p.url()).pathname, '/');
  const m = await abre(); await m.check('#remember'); await entra(m, 'gcoloma@dmc.cl'); igual('Entra con el correo', await llega(m), '/');
  const c2 = (await m.context().cookies()).find((c) => c.name.includes('session')), dias = (c2.expires - Date.now() / 1000) / 86400; si('Mantener sesión: 30 días', dias > 29.9 && dias < 30.1, dias); si('Cookie protegida', c2.httpOnly && c2.secure && c2.sameSite === 'Lax');
  // Clave olvidada
  const r = await abre(); await r.fill('#user', 'lperez'); await r.click('.link'); igual('Lleva el usuario escrito', await r.inputValue('#rUser'), 'lperez');
  await r.click('[type=submit]'); await r.waitForSelector('.notice'); const t1 = await r.locator('.notice').innerText(); await r.screenshot({ path: 'comparacion/ingreso-recuperar.png' });
  await r.fill('#rUser', 'noexiste'); await r.click('[type=submit]'); await r.waitForSelector('.notice'); igual('Responde lo mismo si no existe', await r.locator('.notice').innerText(), t1);
  await r.fill('#rUser', 'lperez@dmc.cl'); await r.click('[type=submit]'); await r.waitForSelector('.notice');
  for (let i = 0; i < 3; i++) { await r.fill('#rUser', `otro${i}`); await r.click('[type=submit]'); await r.waitForSelector('.notice, .alert'); await r.waitForTimeout(250); }
  si('Límite de solicitudes', (await r.locator('.alert').innerText()).startsWith('Demasiados intentos'));
  await r.click('.btn-ghost'); igual('Vuelve a iniciar sesión', await r.locator('h1').innerText(), 'Iniciar sesión');
  const a = await abre(); await entra(a, 'avidal'); igual('Administrador va al inicio', await llega(a), '/');
  await a.click('#nb'); igual('El administrador ve el pedido una sola vez', (await a.locator('#nd .nd-item').allInnerTexts()).filter((x) => /una clave nueva/.test(x)).length, 1);
  const aviso = (await a.locator('#nd .nd-item').allInnerTexts()).find((x) => /una clave nueva/.test(x)); si('Dice quién', /Pérez/.test(aviso ?? '') && /pidió/.test(aviso ?? ''), aviso);
  si('Los demás no lo reciben', !(await (await m.request.get(APP + '/')).text()).includes('una clave nueva'));
  // Límite de intentos: usuario y correo cuentan juntos
  const l = await abre(); for (let i = 0; i < 5; i++) { await entra(l, i % 2 ? 'gcoloma' : 'gcoloma@dmc.cl', 'mala'); await l.waitForFunction(() => document.querySelector('.alert') && !document.querySelector('[data-state]')); }
  await entra(l, 'gcoloma'); await l.waitForFunction(() => document.querySelector('.alert') && !document.querySelector('[data-state]')); si('Se bloquea al quinto intento', (await l.locator('.alert').innerText()).startsWith('Demasiados intentos'), await l.locator('.alert').innerText());
  // Sin red
  const s = await abre(); await s.context().setOffline(true); const antes = errores.length; await entra(s, 'avidal'); await s.waitForSelector('.alert'); si('Sin conexión lo dice', (await s.locator('.alert').innerText()).startsWith('No pudimos conectar')); errores.length = antes;
  // Todo cabe, con y sin errores
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 650], [1440, 900], [1920, 1080]]) {
    const q = await abre({ viewport: { width: w, height: h } });
    const cabe = () => q.evaluate(() => { const x = [...document.querySelectorAll('.logo, h1, input, .btn, .btn-ghost, .link, .panel-foot')].filter((e) => e.offsetParent).map((e) => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, b]) => b.top < -1 || b.bottom > innerHeight + 1 || b.left < -1 || b.right > innerWidth + 1).map(([n]) => n); const f = document.querySelector('.panel-foot').getBoundingClientRect(), u = document.querySelector('.form-wrap').getBoundingClientRect(); if (u.bottom > f.top + 1) x.push('se monta con el pie'); return x; });
    await q.waitForTimeout(650); const N = await cabe(); if (w === 390) await q.screenshot({ path: 'comparacion/ingreso-390.png' });
    await q.click('[type=submit]'); await q.waitForTimeout(500); const E = await cabe(); await q.click('.link'); await q.waitForTimeout(100); const R = await cabe();
    igual(`Cabe en ${w}×${h}`, [N, E, R], [[], [], []]); await q.context().close();
  }
  // Teclado
  const k = await abre(); await k.keyboard.type('avidal'); await k.keyboard.press('Tab'); await k.keyboard.type(CLAVE); await k.keyboard.press('Enter'); igual('Solo con teclado', await llega(k), '/');
} catch (e) { si('sin errores', false, String(e.stack).slice(0, 700)); }
si('Consola y CSP limpias', !errores.length, errores.slice(0, 6));
await nav.close(); srv.kill();
console.log(`\nIngreso: ${ok} de ${ok + mal} bien`);
process.exit(mal ? 1 : 0);
