#!/usr/bin/env node
/* Compara la app con la demo: estructura, textos, medidas, estilos, íconos y píxeles.
   Uso:  node comparar-bodega.mjs --vista inicio
         node comparar-bodega.mjs --vista despacho --estado cot20874 --ancho 390
         node comparar-bodega.mjs --todo
   Variables: DEMO (ruta del html), APP (http://localhost:3000), APP_USER, APP_PASS, SALIDA */
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ESTADOS } from './estados-bodega.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] ?? true; };
const DEMO = pathToFileURL(path.resolve(process.env.DEMO ?? 'bodega-dmc.html')).href + '#';
const APP = (process.env.APP ?? 'http://localhost:3000').replace(/\/$/, '');
const SALIDA = path.resolve(process.env.SALIDA ?? 'comparacion');
const ANCHOS = arg('ancho') ? [+arg('ancho')] : [1440, 1024, 768, 390];
const TOL = 1, PIX = 0.1; // px de tolerancia y % máximo de píxeles distintos
const EST = ['color','backgroundColor','backgroundImage','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','textAlign','textDecorationLine','textOverflow','whiteSpace','opacity','boxShadow','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderTopStyle','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor','borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','paddingTop','paddingRight','paddingBottom','paddingLeft','fill','stroke','strokeWidth','cursor','position'];

const lista = ESTADOS.filter((e) => arg('todo') || ((!arg('vista') || e.v === arg('vista')) && (!arg('estado') || e.n === arg('estado'))));
if (!lista.length || (!arg('todo') && !arg('vista'))) { console.log('Vistas:', [...new Set(ESTADOS.map((e) => e.v))].join(', ')); process.exit(2); }

const leer = (EST) => {
  const fam = (s) => s.split(',')[0].replace(/["']/g, '').replace(/^_*/, '').replace(/_[0-9a-f]+$|__?variable.*$/i, '').trim().toLowerCase();
  const ver = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return !(s.display === 'none' || s.visibility === 'hidden') && (r.width > 0 || r.height > 0 || s.display === 'contents'); };
  const nodo = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el), svg = el.ownerSVGElement || el.tagName === 'svg', o = {};
    for (const k of EST) o[k] = k === 'fontFamily' ? fam(s[k]) : s[k];
    return { t: el.tagName.toLowerCase(), c: [...el.classList].sort().join(' '),
      x: [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim(),
      a: ['placeholder', 'aria-label', 'd', 'viewBox', 'type', 'role', 'aria-pressed', 'aria-current'].map((k) => el.getAttribute(k) ?? '').join('|'),
      v: el.matches('input,textarea,select') ? (el.type === 'checkbox' || el.type === 'radio' ? String(el.checked) : el.type === 'file' ? '' : el.value) : '',
      r: [r.x, r.y + scrollY, r.width, r.height], s: svg && el.tagName !== 'svg' ? { fill: o.fill, stroke: o.stroke, strokeWidth: o.strokeWidth, opacity: o.opacity } : o,
      h: el.tagName === 'SELECT' ? [] : [...el.children].filter(ver).map(nodo) };
  };
  return ['header.topbar', 'main .page:not([hidden])', 'dialog[open]', '.cbx'].map((q) => { const e = document.querySelector(q); return e && ver(e) ? { q, n: nodo(e) } : { q, n: null }; });
};
function comparar(a, b, ruta, o) {
  if (o.length > 400) return;
  const di = (que, d, p) => o.push({ ruta, que, demo: String(d).slice(0, 160), app: String(p).slice(0, 160) });
  if (a.t !== b.t) return di('etiqueta', a.t, b.t);
  if (a.c !== b.c) di('clases', a.c, b.c);
  if (a.x !== b.x) di('texto', a.x, b.x);
  if (a.a !== b.a) di('atributos o ícono', a.a, b.a);
  if (a.v !== b.v) di('valor', a.v, b.v);
  a.r.forEach((n, i) => { if (Math.abs(n - b.r[i]) > TOL) di(['x', 'y', 'ancho', 'alto'][i], n.toFixed(1), b.r[i].toFixed(1)); });
  for (const k in a.s) if (a.s[k] !== b.s[k]) di(k, a.s[k], b.s[k]);
  if (a.h.length !== b.h.length) return di('hijos visibles', a.h.length + ': ' + a.h.map((n) => n.t + '.' + n.c).join(', '), b.h.length + ': ' + b.h.map((n) => n.t + '.' + n.c).join(', '));
  a.h.forEach((n, i) => comparar(n, b.h[i], `${ruta} > ${n.t}${n.c ? '.' + n.c.split(' ')[0] : ''}[${i + 1}]`, o));
}
async function abrir(ctx, base, e) {
  const pg = await ctx.newPage(), er = [];
  pg.setDefaultTimeout(8000);
  pg.on('pageerror', (x) => er.push(String(x).slice(0, 200)));
  pg.on('console', (m) => m.type() === 'error' && !/fonts\.g|ERR_FAILED|ERR_CERT/.test(m.text() + m.location().url) && er.push(m.text().slice(0, 200)));
  await pg.goto(base + e.r, { waitUntil: 'load' });
  await pg.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}#toast{display:none!important}' });
  await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(400);
  for (const [k, s, v] of e.p ?? []) {
    const op = s.endsWith('?'), q = pg.locator(op ? s.slice(0, -1) : s).first(); // "?" = solo si se ve
    if (op && !(await q.isVisible())) continue;
    if (k === 'press') await pg.keyboard.press(s);
    else if (k === 'fill') await q.fill(v);
    else if (k === 'select') await q.selectOption(v, { force: true });
    else await ((await q.evaluate((n) => n.tagName)) === 'SELECT' ? q.focus().then(() => pg.keyboard.press('Enter')) : q.click());
    await pg.waitForTimeout(120);
  }
  await pg.mouse.move(0, 0); await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(350);
  const modal = await pg.evaluate(() => !!document.querySelector('dialog[open]'));
  return { nodos: await pg.evaluate(leer, EST), png: PNG.sync.read(await pg.screenshot({ fullPage: !modal })), er, ov: await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), pg };
}
const lienzo = (p, w, h) => { const o = new PNG({ width: w, height: h, fill: true }); o.data.fill(255); PNG.bitblt(p, o, 0, 0, p.width, p.height, 0, 0); return o; };

const nav = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let sesion;
if (process.env.APP_USER) {
  const cx = await nav.newContext(), pg = await cx.newPage();
  await pg.goto(APP + '/login'); await pg.fill('[name=username]', process.env.APP_USER); await pg.fill('[name=password]', process.env.APP_PASS ?? '');
  await pg.click('[type=submit]'); await pg.waitForURL((u) => !u.pathname.startsWith('/login')); sesion = await cx.storageState(); await cx.close();
}
fs.mkdirSync(SALIDA, { recursive: true });
const filas = []; let malos = 0;
for (const e of lista) for (const w of ANCHOS) {
  const id = `${e.v}-${e.n}-${w}`, op = { viewport: { width: w, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago', reducedMotion: 'reduce', colorScheme: 'light' };
  const A = await nav.newContext(op), B = await nav.newContext({ ...op, storageState: sesion, bypassCSP: true });
  let f;
  try {
    const [d, a] = await Promise.all([abrir(A, DEMO, e), abrir(B, APP, e)]), o = [];
    d.nodos.forEach((n, i) => { const m = a.nodos[i]; if (!n.n && !m.n) return; if (!n.n || !m.n) return o.push({ ruta: n.q, que: 'existe', demo: !!n.n, app: !!m.n }); comparar(n.n, m.n, n.q, o); });
    const W = Math.max(d.png.width, a.png.width), H = Math.max(d.png.height, a.png.height), x = new PNG({ width: W, height: H }), P = lienzo(d.png, W, H), Q = lienzo(a.png, W, H);
    const pc = (pixelmatch(P.data, Q.data, x.data, W, H, { threshold: 0.1 }) / (W * H)) * 100, tri = new PNG({ width: W * 3 + 40, height: H, fill: true });
    tri.data.fill(255); [P, Q, x].forEach((p, i) => PNG.bitblt(p, tri, 0, 0, W, H, i * (W + 20), 0));
    fs.writeFileSync(path.join(SALIDA, id + '.png'), PNG.sync.write(tri)); // demo | app | diferencia
    fs.writeFileSync(path.join(SALIDA, id + '.json'), JSON.stringify(o, null, 1));
    f = { id, dif: o.length, pc, er: a.er.length, ov: a.ov > 0, ej: a.er[0] ?? o.slice(0, 3).map((k) => `${k.ruta}: ${k.que} demo=${k.demo} app=${k.app}`).join(' · ') };
  } catch (x) { f = { id, dif: 'FALLA', pc: 100, er: 0, ov: false, ej: String(x.message ?? x).split('\n').slice(0, 3).join(' ') }; }
  const ok = f.dif === 0 && f.pc <= PIX && !f.er && !f.ov; if (!ok) malos++;
  console.log(`${ok ? 'OK ' : 'MAL'} ${f.id}  diferencias=${f.dif}  píxeles=${f.pc.toFixed(2)}%  errores=${f.er}${f.ov ? '  SE DESBORDA' : ''}${ok ? '' : '\n      ' + f.ej}`);
  filas.push(`| ${ok ? '✅' : '❌'} | ${f.id} | ${f.dif} | ${f.pc.toFixed(2)}% | ${f.er} | ${f.ov ? 'sí' : 'no'} |`);
  await A.close(); await B.close();
}
fs.writeFileSync(path.join(SALIDA, 'reporte.md'), `# Demo contra app\n\n${filas.length - malos} de ${filas.length} iguales\n\n| | Estado | Diferencias | Píxeles | Errores | Desborda |\n|---|---|---|---|---|---|\n${filas.join('\n')}\n`);
console.log(`\n${filas.length - malos} de ${filas.length} iguales. Reporte: ${path.join(SALIDA, 'reporte.md')}`);
await nav.close(); process.exit(malos ? 1 : 0);
