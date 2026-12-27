import { numero } from "@/lib/bodega/productos";
import type { Medidas } from "@/lib/bodega/tipos";

type Punto = [string, string];
/** Caja a escala con sus medidas; sin medidas queda en gris. */
export function Caja({ m }: { m: Medidas | null }) {
  const k = m ? ({ mm: 0.1, cm: 1, m: 100 }[m.u] ?? 1) : 1;
  let L = m ? numero(m.l) * k : 0, A = m ? numero(m.a) * k : 0, H = m ? numero(m.h) * k : 0;
  const ok = !!m && !!(L && A && H);
  if (!ok) { L ||= 30; A ||= 20; H ||= 16; }
  const c = 0.866, s = Math.min(190 / ((L + A) * c), 128 / ((L + A) * 0.5 + H));
  L *= s; A *= s; H *= s;
  const ox = 140 - ((L - A) * c) / 2, oy = 88 + ((L + A) * 0.5 + H) / 2;
  const P = (x: number, y: number, z: number): Punto => [(ox + (x - y) * c).toFixed(1), (oy - (L + A) * 0.5 + (x + y) * 0.5 - z).toFixed(1)];
  const F = (a: Punto[], cl: string) => <path className={cl} d={`M${a.map((p) => p.join(" ")).join("L")}Z`} />;
  const T = (p: Punto, q: Punto, dx: number, dy: number, an: "start" | "end", t: string) => <text x={(+p[0] + +q[0]) / 2 + dx} y={(+p[1] + +q[1]) / 2 + dy} textAnchor={an}>{t}</text>;
  const a = P(0, A, 0), b = P(L, A, 0), e = P(L, 0, 0), a1 = P(0, A, H), b1 = P(L, A, H), e1 = P(L, 0, H), z1 = P(0, 0, H);
  return (
    <svg className={"cj3" + (ok ? "" : " no")} viewBox="0 0 280 180" role="img" aria-label={ok ? `Caja de ${m!.l} por ${m!.a} por ${m!.h} ${m!.u}` : "Sin medidas"}>
      {F([a, b, b1, a1], "f1")}{F([b, e, e1, b1], "f2")}{F([a1, b1, e1, z1], "f3")}
      {ok && <>{T(a, b, -8, 16, "end", `${m!.l} ${m!.u}`)}{T(b, e, 10, 16, "start", `${m!.a} ${m!.u}`)}{T(e, e1, 8, 4, "start", `${m!.h} ${m!.u}`)}</>}
    </svg>
  );
}
