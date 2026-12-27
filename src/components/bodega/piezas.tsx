"use client";

import { DZ, dz } from "./iconos";
import { PIC } from "./fotos";
import type { Stock } from "@/lib/bodega/stock";
import { fm, iniciales } from "@/lib/bodega/util";
import { useDatos } from "./contexto";

/** Foto del producto: la misma en todo el sistema. */
export function Ft({ c, mi, dibujo }: { c: string; /** En chico, dentro de un texto. */ mi?: boolean; /** Solo el dibujo, sin marco. */ dibujo?: boolean }) {
  const { fotos, P } = useDatos();
  if (dibujo) return Object.hasOwn(PIC, c) ? <svg viewBox="0 0 64 64" aria-hidden="true">{PIC[c]}</svg> : DZ.foto;
  return (
    <span className={mi ? "ico ft mi" : "ico ft"} data-ft={c}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {fotos[c] ? <img src={fotos[c]} alt="" /> : Object.hasOwn(PIC, c) ? <svg viewBox="0 0 64 64" aria-hidden="true">{PIC[c]}</svg> : (dz(c) ?? <IcoFam f={P[c]?.f ?? ""} />)}
    </span>
  );
}

/** Foto o iniciales de una persona. */
export function Cara({ n, f }: { n: string; f?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="avatar" aria-hidden="true">{f ? <img src={f} alt="" /> : iniciales(n)}</span>;
}

/** Camión: una columna por producto. `a` = ya despachado, `b` = se carga ahora (0 a 1). */
export function Camion({ cols, hot, lab }: { cols: { c: string; a: number; b: number }[]; hot?: boolean; lab?: boolean }) {
  const n = cols.length, x0 = 6, W = 158, g = 5, w = (W - g * (n + 1)) / n, B = 70, H = 50;
  return (
    <svg className={"truck" + (hot ? " hot" : "")} viewBox={`0 0 232 ${lab ? 108 : 92}`} aria-hidden="true">
      <path className="t-top" d="M6 14 16 5H174L164 14Z" /><path className="t-side" d="M164 14 174 5V66L164 74Z" /><rect className="t-box" x="6" y="14" width="158" height="60" />
      {cols.map((k, i) => {
        const x = x0 + g + i * (w + g), a = Math.min(1, k.a) * H, b = k.b * H;
        return [
          <rect key={`g${i}`} className="t-bg" x={x} y={B - H} width={w} height={H} />,
          a ? <rect key={`a${i}`} className="t-a" x={x} y={B - a} width={w} height={a} /> : null,
          <rect key={`b${i}`} className="t-b" x={x} y={B - a - b} width={w} height={b} />,
          lab ? <text key={`t${i}`} x={x + w / 2} y="103" textAnchor="middle">{k.c.replace("ETQ-", "").replace("CAB-", "")}</text> : null,
        ];
      })}
      <path className="t-ch" d="M4 74H222V79H4Z" /><path className="t-cab" d="M178 24H204Q209 24 211 28L219 46Q224 47 224 52V75H178Z" /><path className="t-win" d="M185 30H202Q205 30 206 33L212 46H185Z" /><path className="t-ln" d="M185 54H192" /><rect className="t-lamp" x="219" y="58" width="5" height="7" rx="1" />
      <g className="t-w"><circle cx="34" cy="80" r="10" /><circle cx="58" cy="80" r="10" /><circle cx="198" cy="80" r="10" /></g><g className="t-h"><circle cx="34" cy="80" r="4" /><circle cx="58" cy="80" r="4" /><circle cx="198" cy="80" r="4" /></g>
    </svg>
  );
}

/** Grúa con el pallet: una caja por producto. */
export function Pallet({ cajas }: { cajas: string[] }) {
  return (
    <svg className="truck pal" viewBox="0 0 232 96" aria-hidden="true">
      <path className="t-ch" d="M112 81h110v4H112z" /><path d="M117 85v5h12v-5M161 85v5h12v-5M205 85v5h12v-5" fill="#E2A13B" />
      {cajas.slice(0, 12).map((b, i) => (
        <g key={i} transform={`translate(${119 + (i % 4) * 25} ${59 - Math.floor(i / 4) * 24})`}>
          <rect className={`p-${b}`} width="23" height="22" rx="1.5" />
          {b === "q" ? <text x="11.5" y="16" textAnchor="middle">?</text> : <path d="M9 0h5v22H9z" fill="#fff" fillOpacity=".25" />}
        </g>
      ))}
      <path d="M104 8v80" stroke="#231A29" strokeWidth="5" /><path d="M40 46V16h40l16 38" fill="none" stroke="#231A29" strokeWidth="4.5" strokeLinejoin="round" /><path d="M14 50q0-6 6-6h26l9 13h46v27H14z" fill="#E2A13B" /><circle cx="62" cy="29" r="7" fill="#6A1F7E" /><path d="M57 57V46q0-6 6-6t6 6l2 11z" fill="#6A1F7E" />
      <g className="t-w"><circle cx="32" cy="83" r="12" /><circle cx="86" cy="83" r="12" /></g><g className="t-h"><circle cx="32" cy="83" r="4.5" /><circle cx="86" cy="83" r="4.5" /></g>
    </svg>
  );
}

/** Íconos sueltos de la barra, la campana y los buscadores (los de clase "i"). */
const I = ({ children }: { children: React.ReactNode }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
export const IC = {
  menu: <I><path d="M4 7h16M4 12h16M4 17h16" /></I>,
  abre: <I><path d="m6 9 6 6 6-6" /></I>,
  campana: <I><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></I>,
  ajustes: <I><path d="M4 8h9M17 8h3M4 16h3M11 16h9" /><circle cx="15" cy="8" r="2" /><circle cx="9" cy="16" r="2" /></I>,
  x: <I><path d="M18 6 6 18M6 6l12 12" /></I>,
  atras: <I><path d="m15 18-6-6 6-6" /></I>,
  lupa: <I><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></I>,
};

/** Ícono de una familia: el que se eligió en Maestros. */
export function IcoFam({ f }: { f: string }) {
  const { fams } = useDatos();
  return dz(fams.find((x) => x.n === f)?.i) ?? DZ.todas;
}
/** "Faltan 3 para el mínimo", "Justo, cerca del mínimo" o "Bien". */
export const cuantoFalta = (v: Stock): string => {
  const d = v.mi - v.di;
  return v.e === "lo" ? `${d === 1 ? "Falta 1" : `Faltan ${fm(d)}`} para el mínimo` : v.e === "ne" ? "Justo, cerca del mínimo" : "Bien";
};
/** Cuánto del stock está libre, reservado y cuánto falta para lo reservado. */
export function Uso({ c }: { c: string }) {
  const v = useDatos().V[c], T = Math.max(v.di, v.re, 1), l = v.di - v.re, r = Math.min(v.re, v.di), o = Math.max(0, -l), p = (n: number) => ({ width: `${(n / T) * 100}%` });
  return (
    <div className="ub">
      <div className="ubb" aria-hidden="true">{l > 0 && <i className="l" style={p(l)} />}{r > 0 && <i className="r" style={p(r)} />}{o > 0 && <i className="o" style={p(o)} />}</div>
      <p className="num">{l > 0 && <span className="l">{fm(l)} libre{l === 1 ? "" : "s"}</span>}{v.re ? <span className="r">{fm(r)} reservado{r === 1 ? "" : "s"}</span> : <span>Sin reservas</span>}{o > 0 && <span className="o">{o === 1 ? "Falta 1" : `Faltan ${fm(o)}`} para lo reservado</span>}</p>
    </div>
  );
}
/** Contenedor del rack lleno según el mínimo del producto. */
export function BinStock({ h, mi }: { h: number; mi: number }) {
  const y = 72 - Math.min(1, (h / (mi || h || 1)) * 0.4) * 58;
  return (
    <svg className="bin v-st" viewBox="-1 2 98 72" aria-hidden="true">
      <path className="bk" d="M0 14 12 4H95V62L83 72H0Z" />{h > 0 && <><path className="tp" d={`M0 ${y} 12 ${y - 10}H95L83 ${y}Z`} /><path className="sd" d={`M83 ${y} 95 ${y - 10}V62L83 72Z`} /><path className="fr" d={`M0 ${y}H83V72H0Z`} /></>}
      <path className="ed" d="M0 14 12 4H95V62L83 72H0ZM0 14H83V72M83 14 95 4" />
    </svg>
  );
}
