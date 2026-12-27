import type { Producto } from "./tipos";
import { norm } from "./util";

/** Lectura de Excel (.xlsx) y CSV en el navegador, sin librerías, y cruce con el catálogo. */
export type FilaPlanilla = { fc: string; fd: string; q: number };
type Celda = string | number | undefined;

const infla = (b: Uint8Array<ArrayBuffer>) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
async function xlsx(buf: ArrayBuffer): Promise<Celda[][]> {
  const v = new DataView(buf), u = new Uint8Array(buf), td = new TextDecoder(), Z: Record<string, { m: number; cs: number; o: number }> = {};
  let i = buf.byteLength - 22;
  while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error("No es un zip");
  let n = v.getUint16(i + 10, true), p = v.getUint32(i + 16, true);
  while (n--) {
    const nl = v.getUint16(p + 28, true);
    Z[td.decode(u.subarray(p + 46, p + 46 + nl))] = { m: v.getUint16(p + 10, true), cs: v.getUint32(p + 20, true), o: v.getUint32(p + 42, true) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const lee = async (f: string) => {
    const z = Z[f];
    if (!z) return null;
    const s = z.o + 30 + v.getUint16(z.o + 26, true) + v.getUint16(z.o + 28, true), b = u.slice(s, s + z.cs);
    return new DOMParser().parseFromString(z.m ? await infla(b) : td.decode(b), "text/xml");
  };
  const tg = (d: Document | Element, t: string) => [...d.getElementsByTagNameNS("*", t)];
  const wb = (await lee("xl/workbook.xml"))!, rl = (await lee("xl/_rels/workbook.xml.rels"))!, id = tg(wb, "sheet")[0].getAttribute("r:id");
  const pt = tg(rl, "Relationship").find((r) => r.getAttribute("Id") === id)!.getAttribute("Target")!;
  const sh = (await lee(pt[0] === "/" ? pt.slice(1) : `xl/${pt}`))!, ss = await lee("xl/sharedStrings.xml"), S = ss ? tg(ss, "si").map((x) => tg(x, "t").map((t) => t.textContent).join("")) : [];
  return tg(sh, "row").map((r) => {
    const o: Celda[] = [];
    tg(r, "c").forEach((c, k) => {
      const a = (c.getAttribute("r") ?? "").replace(/\d/g, ""), x = a ? [...a].reduce((s, l) => s * 26 + l.charCodeAt(0) - 64, 0) - 1 : k, t = c.getAttribute("t"), w = tg(c, "v")[0];
      if (x > 200) return;
      o[x] = t === "inlineStr" ? tg(c, "t").map((q) => q.textContent).join("") : !w || t === "e" ? "" : t === "s" ? S[+(w.textContent ?? 0)] : t === "str" ? (w.textContent ?? "") : +(w.textContent ?? 0);
    });
    return o;
  });
}
function csv(x: string): string[][] {
  const t = x.replace(/^\uFEFF/, ""), l1 = t.split(/\r?\n/, 1)[0], d = [";", "\t", ","].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], R: string[][] = [[]];
  let f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], fila = R[R.length - 1];
    if (q) { if (c !== '"') f += c; else if (t[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === d) { fila.push(f); f = ""; }
    else if (c === "\n") { fila.push(f.replace(/\r$/, "")); f = ""; R.push([]); }
    else f += c;
  }
  R[R.length - 1].push(f.replace(/\r$/, ""));
  return R;
}
function cantidad(x: Celda): number {
  if (typeof x === "number") return Number.isInteger(x) && x > 0 && x < 1e8 ? x : 0;
  let s = String(x ?? "").trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  return /^\d{1,8}$/.test(s) ? +s : 0;
}
const txt = (x: Celda) => String(x ?? "").trim();
/** Busca los títulos de código y cantidad en las primeras filas; null si no están. */
function tabla(R: Celda[][]): FilaPlanilla[] | null {
  for (let i = 0; i < Math.min(R.length, 25); i++) {
    const h = Array.from(R[i] ?? [], (x) => norm(txt(x)));
    const q = h.findIndex((x) => /^(cant|qty|quantity|unidades|pcs)/.test(x)), c = h.findIndex((x) => /^(cod|sku|item|ref|part|model|articulo)/.test(x));
    const d = h.findIndex((x, k) => k !== c && /^(desc|product|nombre|name|detalle)/.test(x));
    if (q < 0 || c < 0) continue;
    return R.slice(i + 1).map((r) => ({ fc: txt(r[c]).slice(0, 80), fd: d < 0 ? "" : txt(r[d]).slice(0, 200), q: cantidad(r[q]) })).filter((r) => (r.fc || r.fd) && !/^(sub)?total/i.test(r.fc || r.fd));
  }
  return null;
}
/** Filas del archivo, o el motivo por el que no sirve. */
export async function leerPlanilla(f: File): Promise<FilaPlanilla[] | string> {
  if (f.size > 1048576) return "El archivo pesa más de 1 MB. Divídelo en partes más chicas.";
  if (!/\.(xlsx|csv)$/i.test(f.name)) return "Ese archivo no es un Excel .xlsx ni un .csv. Ábrelo en Excel y guárdalo como .xlsx.";
  try {
    const b = await f.arrayBuffer();
    let R: Celda[][];
    if (/\.csv$/i.test(f.name)) {
      let t: string;
      try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { t = new TextDecoder("windows-1252").decode(b); }
      R = csv(t);
    } else R = await xlsx(b);
    const r = tabla(R);
    if (!r) return "No encontré las columnas de código y cantidad. Revisa que tengan título, por ejemplo Código y Cantidad.";
    if (!r.length) return "El archivo no trae productos.";
    if (r.length > 2000) return "El archivo trae más de 2.000 filas. Divídelo en partes.";
    return r;
  } catch {
    return "No pude leer el archivo. Ábrelo en Excel, guárdalo como .xlsx e inténtalo de nuevo.";
  }
}

const trozos = (s: string) => [...new Set(norm(s).match(/[a-z]+|\d+/g) ?? [])];
/** El producto que más se parece a lo que trae la fila, si se parece bastante. */
export function parecido(r: FilaPlanilla, L: Producto[]): string | null {
  const t = trozos(`${r.fc} ${r.fd}`);
  let b: string | null = null, bs = 0;
  for (const p of L) {
    const s = trozos(`${p.c} ${p.d}`).reduce((a, x) => a + (!t.includes(x) ? 0 : /^\d{2,}$/.test(x) ? 2 : x.length > 1 ? 1 : 0.5), 0);
    if (s > bs) { bs = s; b = p.c; }
  }
  return bs >= 2.5 ? b : null;
}
