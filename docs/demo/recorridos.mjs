#!/usr/bin/env node
/* Recorre cada vista completa en la demo y en la app con los mismos clics y teclas, y compara paso a paso
   textos, valores, botones habilitados, foco y alto. Cubre errores, diálogos y listas vacías que no están en estados-bodega.
   Uso: node docs/demo/recorridos.mjs --vista despacho [--ancho 1440]   (APP, APP_USER, APP_PASS, DEMO) */
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RECORRIDOS } from './recorridos-lista.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] ?? true; };
const APP = (process.env.APP ?? 'http://localhost:3000').replace(/\/$/, ''), DEMO = pathToFileURL(path.resolve(process.env.DEMO ?? 'docs/demo/bodega-dmc.html')).href;
const anchos = arg('ancho') ? [+arg('ancho')] : [1440, 390], lista = RECORRIDOS.filter((e) => (arg('todo') || e.v === arg('vista')) && (!arg('n') || e.n === arg('n')) && (!arg('lee') || !e.g));
const nav = await chromium.launch(), F0 = '2026-12-18T12:00:00-03:00';
const cx0 = await nav.newContext(), l = await cx0.newPage();
await l.goto(APP + '/login'); await l.fill('[name=username]', process.env.APP_USER ?? 'avidal'); await l.fill('[name=password]', process.env.APP_PASS ?? '');
await l.click('[type=submit]'); await l.waitForURL((u) => !u.pathname.startsWith('/login'), { waitUntil: 'commit' });
const sesion = await cx0.storageState(); await cx0.close();

const foto = () => {
  const ve = (n) => n.checkVisibility() && getComputedStyle(n).visibility !== 'hidden', t = (n) => n.innerText.replace(/\s+/g, ' ').trim();
  const zona = [...document.querySelectorAll('main .page')].filter(ve), dg = [...document.querySelectorAll('dialog[open]')], R = [...zona, ...dg], ts = document.querySelector('#toast.show');
  const quien = (n) => (!n || n === document.body ? '-' : `${n.tagName.toLowerCase()} ${n.getAttribute('aria-label') ?? (n.tagName === 'SELECT' ? '' : n.placeholder || t(n)).slice(0, 60)}`);
  const lineas = R.flatMap((z) => z.innerText.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean));
  const ctl = R.flatMap((z) => [...z.querySelectorAll('button,input,select,textarea,a.btn')].filter(ve).map((n) => `${quien(n)}${n.tagName === 'INPUT' ? ` =${n.type === 'radio' || n.type === 'checkbox' ? n.checked : n.value}` : ''}${n.disabled ? ' [no]' : ''}${n.getAttribute('aria-disabled') === 'true' ? ' [gris]' : ''}${n.getAttribute('aria-pressed') ? ` [${n.getAttribute('aria-pressed')}]` : ''}`));
  return { lineas, ctl, toast: ts ? [t(ts)] : [], foco: [quien(document.activeElement)], alto: Math.round(zona.reduce((a, z) => a + z.getBoundingClientRect().height, 0)), titulo: [document.querySelector('.page:not([hidden]) h1')?.textContent ?? ''] };
};
const difs = (a, b) => { const A = a.filter((x) => !b.includes(x)), B = b.filter((x) => !a.includes(x)); return A.length || B.length ? `demo ${JSON.stringify(A.slice(0, 6))}\n          app  ${JSON.stringify(B.slice(0, 6))}` : ''; };
async function paso(pg, [k, s, v], demo) {
  if (k === 'press') { await pg.keyboard.press(s); return; }
  if (k === 'tipea') { await pg.keyboard.type(s); return; }
  if (k === 'espera') { await pg.waitForTimeout(s); return; }
  if (k === 'archivo') { await pg.locator(s).setInputFiles(v); return; }
  const op = s.endsWith('?'), q = pg.locator(op ? s.slice(0, -1) : s).locator('visible=true').first();
  if (op && !(await q.count())) return;
  if (k === 'fill') await q.fill(v); else if (k === 'select') await q.selectOption(v); else if (k === 'focus') await q.focus(); else await q.click({ force: (await q.getAttribute('aria-disabled')) === 'true' });
}
let malos = 0, total = 0;
for (const w of anchos) for (const e of lista) {
  if (e.w && e.w !== w) continue;
  total++;
  const op = { viewport: { width: w, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago', reducedMotion: 'reduce' };
  const A = await nav.newContext(op), B = await nav.newContext({ ...op, storageState: sesion }), a = await A.newPage(), b = await B.newPage(), er = [];
  // La demo solo necesita el HTML: sin las fuentes de Google no hay esperas ni cortes.
  await a.clock.install({ time: new Date(F0) }); a.setDefaultTimeout(6000); b.setDefaultTimeout(6000);
  b.on('pageerror', (x) => er.push('ERROR ' + String(x).slice(0, 300))); b.on('console', (m) => m.type() === 'error' && er.push('CONSOLA ' + m.text().slice(0, 300)));
  const quita = [/maqueta/i, ...(e.x ?? [])], lim = (L) => L.filter((x) => !quita.some((r) => r.test(x)));
  try {
    await Promise.all([a.goto(`${DEMO}#${e.r}`, { waitUntil: 'load', timeout: 60000 }), b.goto(APP + e.r, { waitUntil: 'load', timeout: 30000 })]);
    await b.waitForTimeout(500);
    let n = 0, ta = '', tb = '';
    for (const p of [['espera', 60], ...(e.p ?? [])]) {
      try { await paso(a, p, true); } catch (x) { er.push(`paso ${n} ${JSON.stringify(p)} en la DEMO: ${String(x.message).split('\n')[0]}`); break; }
      try { await paso(b, p); } catch (x) { er.push(`paso ${n} ${JSON.stringify(p)} en la APP: ${String(x.message).split('\n')[0]}`); break; }
      await a.clock.runFor(120); await b.waitForTimeout(p[0] === 'guarda' || e.g ? 450 : 130);
      const x = await a.evaluate(foto), y = await b.evaluate(foto), T = [];
      // Un aviso que sigue a la vista desde el paso anterior no cuenta: los relojes de la demo y de la app no van iguales.
      const na = x.toast[0] ?? '', nb = y.toast[0] ?? ''; if (na && na === ta) x.toast = []; if (nb && nb === tb) y.toast = []; if ((na === ta) !== (nb === tb) && na === nb) x.toast = y.toast = []; ta = na || ta; tb = nb || tb;
      for (const k of ['lineas', 'ctl', 'toast', 'foco', 'titulo']) { if (e.sin?.includes(k)) continue; const d = difs(lim(x[k]), lim(y[k])); if (d) T.push(`${k}: ${d}`); }
      if (!e.sin?.includes('alto') && !lim(x.lineas).some((_, i) => x.lineas.length !== lim(x.lineas).length) && Math.abs(x.alto - y.alto) > 1) T.push(`alto: demo ${x.alto}, app ${y.alto}`);
      if (T.length) er.push(`paso ${n} ${JSON.stringify(p).slice(0, 120)}\n        ${T.join('\n        ')}`);
      n++;
    }
    for (const m of [320, 390, 768, 1024, 1440, 1920]) { await b.setViewportSize({ width: m, height: 900 }); await b.waitForTimeout(120); if (await b.evaluate(() => document.documentElement.scrollWidth > innerWidth)) { await b.waitForTimeout(1600); const D = () => [document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll('main *')].filter((n) => { if (n.getBoundingClientRect().right <= innerWidth + 1) return false; for (let p = n.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false; return true; }).slice(0, 3).map((n) => `${n.tagName}.${n.getAttribute('class')} en ${n.parentElement.className}`).join(', ')]; const [s1, w1, q] = await b.evaluate(D); if (s1 > w1) { await a.setViewportSize({ width: m, height: 900 }); er.push(`se desborda a ${m}: ${s1} (${q}); demo: ${(await a.evaluate(D))[0]}`); } } }
  } catch (x) { er.push('FALLA ' + String(x.message ?? x).split('\n')[0]); }
  if (er.length) malos++;
  if (er.length || arg('ver')) console.log(`${er.length ? 'MAL' : 'OK '} ${e.v} · ${e.n} · ${w}${er.length ? '\n      ' + er.join('\n      ') : ''}`);
  await A.close(); await B.close();
}
console.log(`Recorridos: ${total - malos} de ${total} iguales paso a paso`);
await nav.close(); process.exit(malos ? 1 : 0);
