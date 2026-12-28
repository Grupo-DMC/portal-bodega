// Saca de la demo los datos y los dibujos, tal cual, para que nada se transcriba a mano.
// Uso: node docs/demo/extraer.mjs   (escribe src/components/bodega/iconos.tsx, fotos.tsx y src/server/bodega/semilla/*.json)
import fs from 'node:fs';
import vm from 'node:vm';
const js = fs.readFileSync(new URL('./partes/script.js', import.meta.url), 'utf8');
/** Literal balanceado que empieza después de `marca`. */
export function literal(marca, desde = 0) {
  const p = js.indexOf(marca, desde); if (p < 0) throw new Error('No está: ' + marca);
  let i = p + marca.length, n = 0, q = null; const a = i;
  for (; i < js.length; i++) {
    const c = js[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c; else if ('{['.includes(c)) n++; else if ('}]'.includes(c) && --n === 0) return vm.runInNewContext('(' + js.slice(a, i + 1) + ')');
  }
  throw new Error('Sin cierre: ' + marca);
}
const RAIZ = new URL('../../', import.meta.url);
const pon = (f, t) => { const u = new URL(f, RAIZ); fs.mkdirSync(new URL('.', u), { recursive: true }); fs.writeFileSync(u, t); };
const json = (n, o) => pon(`src/server/bodega/semilla/${n}.json`, JSON.stringify(o, null, 1) + '\n');
const ATR = { class: 'className', 'stroke-width': 'strokeWidth', 'stroke-linejoin': 'strokeLinejoin', 'stroke-linecap': 'strokeLinecap', 'stroke-opacity': 'strokeOpacity', 'stroke-dasharray': 'strokeDasharray', 'fill-opacity': 'fillOpacity', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule', 'text-anchor': 'textAnchor' };
const jsx = (s) => s.replace(/ ([a-z-]+)="/g, (m, k) => ` ${ATR[k] ?? k}="`);
// ---- íconos
const DZ = literal('DZ=');
pon('src/components/bodega/iconos.tsx', `import type { ReactNode } from "react";

/** Íconos de la demo con sus mismos trazos (DZ). Generado con docs/demo/extraer.mjs: no editar a mano. */
export const DZ = {
${Object.entries(DZ).map(([k, v]) => `  ${JSON.stringify(k)}: ${jsx(v)},`).join('\n')}
} satisfies Record<string, ReactNode>;

export type Icono = keyof typeof DZ;
/** Ícono por nombre dinámico (familias); si no existe devuelve el genérico. */
export const dz = (k: string | undefined): ReactNode => (k !== undefined && Object.hasOwn(DZ, k) ? DZ[k as Icono] : null);
`);
// ---- fotos dibujadas
const a = js.indexOf('PIC=(function(){'), b = js.indexOf('function ftIn(c)');
const PIC = vm.runInNewContext('var ' + js.slice(a, b) + ';PIC');
pon('src/components/bodega/fotos.tsx', `import type { ReactNode } from "react";

/** Dibujo de cada producto cuando no tiene foto subida (PIC). Generado con docs/demo/extraer.mjs: no editar a mano. */
export const PIC: Record<string, ReactNode> = {
${Object.entries(PIC).map(([k, v]) => `  ${JSON.stringify(k)}: <>${jsx(v)}</>,`).join('\n')}
};
`);
// ---- datos
const iso = (s) => s.replace(/^(\d\d)\/(\d\d)\/(\d{4})/, '$3-$2-$1');
const DD = literal('var DD='), INV = literal('var ficha,INV;(function(){var X='), DEV = literal('var RVadd,DEVS;(function(){var X=');
const K = literal('var conteo,CNT;(function(){var K='), N = literal('var NOTI;(function(){var N='), SERIE = literal('var SERIE='), TOP = literal('(function(){var TOP=');
json('cotizaciones', Object.values(DD.c).map(({ di, pc, ap, ve, ...c }) => ({ ...c, ap: iso(ap), ve: iso(ve) })));
json('productos', Object.entries(INV.p).map(([c, { re, rc, e, di, ul, rv, ...v }]) => ({ c, o: Object.keys(DD.p).indexOf(c), ...v, ul: ul ? iso(ul) : '' })));
const num = (s) => (/^[−-]/.test(s) ? -1 : 1) * +String(s).replace(/\D/g, '');
json('movimientos', INV.m.map((m, i) => ({ id: INV.m.length - i, f: iso(m[0]), h: m[1], t: m[2], c: m[3], q: num(m[4]), b: m[5], doc: m[6], k: m[7], cl: m[8], m: m[9], u: m[10], s: num(m[11]) })));
json('devoluciones', DEV.r.map(({ n, f, ...r }) => ({ ...r, f: iso(f) })));
json('conteos', K.map((k) => ({ ...k, fe: iso(k.fe) })));
const MES = { nov: '11', dic: '12' };
json('avisos', N.n.map(({ w, y, ...n }) => { const x = /^(?:hoy|(\d+) (\w+))(?: (\d\d:\d\d))?$/.exec(w); if (!x) throw new Error(w); return { ...n, u: n.u.replace(/^#/, ''), v: n.v.replace(/^(\w+?)aste\b/, '$1ó'), f: x[1] ? `2026-${MES[x[2]]}-${x[1].padStart(2, '0')}` : '2026-12-18', h: x[3] ?? '' }; }));
json('grupos-avisos', N.g);
json('serie', SERIE.map(([d, e, s]) => [`2026-${d.slice(3)}-${d.slice(0, 2)}`, e, s]));
json('mas-despachados', TOP);
// ---- lo que la app calcula tiene que dar lo mismo que trae la demo
const V = INV.p, C = DD.c, HOY = Date.UTC(2026, 11, 18), mal = [];
for (const [c, v] of Object.entries(V)) {
  if (v.di == null) continue;
  const rc = Object.values(C).filter((x) => x.di != null).flatMap((x) => x.it.filter((i) => i[0] === c && i[1] > i[2]).map((i) => [x.id, x.cl, i[1] - i[2], x.di]));
  const re = rc.reduce((s, r) => s + r[2], 0), rv = DEV.r.filter((r) => r.c === c && !r.done).reduce((s, r) => s + r.q, 0);
  const e = v.di < v.mi ? 'lo' : v.mi && v.di <= v.mi + 5 ? 'ne' : 'ok';
  if (v.di !== v.b[0] + v.b[1]) mal.push([c, 'di', v.di, v.b]);
  if (re !== v.re) mal.push([c, 're', v.re, re]); if (rv !== v.rv) mal.push([c, 'rv', v.rv, rv]); if (e !== v.e) mal.push([c, 'e', v.e, e]);
  if (JSON.stringify(rc) !== JSON.stringify(v.rc)) mal.push([c, 'rc', JSON.stringify(v.rc), JSON.stringify(rc)]);
}
for (const x of Object.values(C)) {
  const f = x.ve.split('/'), d = (Date.UTC(f[2], f[1] - 1, f[0]) - HOY) / 864e5; if (x.di != null && x.di !== d) mal.push([x.id, 'di', x.di, d]);
  const L = x.it.filter((i) => V[i[0]]?.inv ?? DD.p[i[0]].s), T = L.reduce((s, i) => s + i[1], 0), D = L.reduce((s, i) => s + i[2], 0), P = Math.round((D / T) * 100), Q = Math.round((L.reduce((s, i) => s + i[2] / i[1], 0) / L.length) * 100), todos = Math.round((x.it.reduce((s, i) => s + i[2], 0) / x.it.reduce((s, i) => s + i[1], 0)) * 100);
  if (x.pc !== P) mal.push([x.id, 'pc', x.pc, P, Q, todos]);
}
console.log(mal.length ? mal.map((m) => m.join(' | ')).join('\n') : 'Todo lo calculado coincide');
console.log(Object.keys(DZ).join(' ')); console.log(Object.keys(V).join(' '));
console.log(JSON.stringify(V.VIA), JSON.stringify(Object.values(V).filter((v) => !v.ac)), JSON.stringify(Object.keys(INV)), JSON.stringify(DEV.r[0]), JSON.stringify(DEV.r.at(-1)), JSON.stringify(Object.keys(DEV)));
