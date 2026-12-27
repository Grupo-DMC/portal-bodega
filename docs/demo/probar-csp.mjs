#!/usr/bin/env node
/* Recorre los mismos estados que el comparador, sobre la app construida y SIN saltarse la CSP.
   Falla con cualquier bloqueo de la CSP o error de consola.
   Uso: node probar-csp.mjs --vista inicio | --todo   (APP, APP_USER, APP_PASS) */
import { chromium } from 'playwright';
import { ESTADOS } from './estados-bodega.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] ?? true; };
const APP = (process.env.APP ?? 'http://localhost:3000').replace(/\/$/, '');
const lista = ESTADOS.filter((e) => arg('todo') || e.v === arg('vista'));
if (!lista.length) { console.log('Falta --vista o --todo'); process.exit(2); }

const nav = await chromium.launch();
const cx0 = await nav.newContext(), l = await cx0.newPage();
await l.goto(APP + '/login'); await l.fill('[name=username]', process.env.APP_USER ?? ''); await l.fill('[name=password]', process.env.APP_PASS ?? '');
await l.click('[type=submit]'); await l.waitForURL((u) => !u.pathname.startsWith('/login'), { waitUntil: 'commit' });
const sesion = await cx0.storageState(); await cx0.close();

let malos = 0, total = 0;
for (const e of lista) for (const w of [1440, 390]) {
  total++;
  const cx = await nav.newContext({ viewport: { width: w, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago', reducedMotion: 'reduce', storageState: sesion });
  const pg = await cx.newPage(), er = [];
  pg.setDefaultTimeout(8000);
  await pg.exposeFunction('__csp', (t) => er.push('CSP ' + t));
  await pg.addInitScript(() => document.addEventListener('securitypolicyviolation', (v) => window.__csp(`${v.violatedDirective} ${v.blockedURI} ${v.sourceFile}:${v.lineNumber}`)));
  pg.on('pageerror', (x) => er.push(String(x).slice(0, 200)));
  pg.on('console', (m) => m.type() === 'error' && er.push(m.text().slice(0, 200)));
  try {
    const r = await pg.goto(APP + e.r, { waitUntil: 'load' });
    if (!/script-src [^;]*'nonce-/.test(r.headers()['content-security-policy'] ?? '') || /unsafe-eval/.test(r.headers()['content-security-policy'])) er.push('La página no trae la CSP de producción');
    await pg.waitForTimeout(400);
    for (const [k, s, v] of e.p ?? []) {
      const op = s.endsWith('?'), q = pg.locator(op ? s.slice(0, -1) : s).first();
      if (op && !(await q.isVisible())) continue;
      if (k === 'press') await pg.keyboard.press(s);
      else if (k === 'fill') await q.fill(v);
      else if (k === 'select') await q.selectOption(v, { force: true });
      else await ((await q.evaluate((n) => n.tagName)) === 'SELECT' ? q.focus().then(() => pg.keyboard.press('Enter')) : q.click());
      await pg.waitForTimeout(120);
    }
    await pg.waitForTimeout(300);
  } catch (x) { er.push('FALLA ' + String(x.message ?? x).split('\n')[0]); }
  if (er.length) { malos++; console.log(`MAL ${e.v}-${e.n}-${w}\n      ${[...new Set(er)].join('\n      ')}`); }
  await cx.close();
}
console.log(`CSP: ${total - malos} de ${total} sin bloqueos ni errores de consola`);
await nav.close(); process.exit(malos ? 1 : 0);
