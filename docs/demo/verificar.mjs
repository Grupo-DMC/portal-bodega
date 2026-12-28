#!/usr/bin/env node
/* Construye la app, la levanta con la fecha de la demo y corre comparador, recorridos y probar-csp por vista.
   Uso: node docs/demo/verificar.mjs despacho parciales   ·   node docs/demo/verificar.mjs --todo
   Opciones: --sin-build · --sin-csp · --sin-recorridos · --sin-comparar · --estado x · --ancho 390 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { RECORRIDOS } from './recorridos-lista.mjs';
const A = process.argv.slice(2), op = (k) => A.includes(k), val = (k) => (op(k) ? A[A.indexOf(k) + 1] : null);
const PUERTO = process.env.PUERTO ?? '3100', next = 'node_modules/next/dist/bin/next';
const env = { ...process.env, DEMO_HOY: '2026-12-18', DATA_SOURCE: 'mock', SOLO_DEMO: '1', SESSION_SECRET: 'solo-para-comparar-0123456789abcdef0123456789', DEMO_PASSWORD: 'dmc2026', DEMO: 'docs/demo/bodega-dmc.html', APP: `http://localhost:${PUERTO}`, APP_USER: 'avidal', APP_PASS: 'dmc2026' };
if (!op('--sin-build')) {
  const b = spawnSync(process.execPath, [next, 'build'], { env, encoding: 'utf8' });
  if (b.status) { console.log((b.stdout + b.stderr).slice(-6000)); process.exit(1); }
  console.log('build OK');
}
const fuera = new Set([val('--estado'), val('--ancho')].filter(Boolean)), vistas = op('--todo') ? [null] : A.filter((x) => !x.startsWith('--') && !fuera.has(x));
let malo = 0;
async function con(f) { // servidor limpio para cada pasada
  const log = fs.openSync('comparacion/servidor.log', 'w'), p = spawn(process.execPath, [next, 'start', '-p', PUERTO], { env, stdio: ['ignore', log, log] });
  try { for (let i = 0; i < 80; i++) { try { await fetch(env.APP + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } } await f(); }
  finally { p.kill(); await new Promise((r) => setTimeout(r, 400)); }
}
fs.mkdirSync('comparacion', { recursive: true });
const corre = (...a) => { const r = spawnSync(process.execPath, a, { env, encoding: 'utf8', maxBuffer: 1e8 }); if (r.status) malo++; return r.stdout + r.stderr; };
for (const v of vistas) {
  const f = v ? ['--vista', v] : ['--todo'];
  if (!op('--sin-comparar')) await con(() => {
    const t = corre('docs/demo/comparar-bodega.mjs', ...f, ...(val('--estado') ? ['--estado', val('--estado')] : []), ...(val('--ancho') ? ['--ancho', val('--ancho')] : []));
    fs.writeFileSync(`comparacion/salida-${v ?? 'todo'}.txt`, t);
    console.log(t.split('\n').filter((x) => !/^OK /.test(x) && x.trim()).map((x) => x.slice(0, 900)).join('\n'));
  });
  if (!op('--sin-recorridos')) for (const w of ['1440', '390']) {
    // Lo que solo mira comparte servidor; cada recorrido que guarda parte de datos limpios, igual que la demo recién abierta.
    let ok = 0, n = 0;
    const suma = (t) => { const m = /Recorridos: (\d+) de (\d+)/.exec(t); if (m) { ok += +m[1]; n += +m[2]; } const r = t.replace(/Recorridos: .*/g, '').trim(); if (r) console.log(r); }, L = RECORRIDOS.filter((e) => (!v || e.v === v) && (!e.w || e.w === +w));
    if (L.some((e) => !e.g)) await con(() => suma(corre('docs/demo/recorridos.mjs', ...f, '--ancho', w, '--lee')));
    for (const e of L.filter((x) => x.g)) await con(() => suma(corre('docs/demo/recorridos.mjs', '--vista', e.v, '--n', e.n, '--ancho', w)));
    console.log(`Recorridos a ${w}: ${ok} de ${n} iguales paso a paso`);
    if (ok < L.length) malo++;
  }
  if (!op('--sin-csp')) await con(() => console.log(corre('docs/demo/probar-csp.mjs', ...f).trim()));
}
process.exit(malo ? 1 : 0);
