"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type RefObject } from "react";
import { derivar } from "@/lib/bodega/stock";
import { kardex, type Evento, type Fila } from "@/lib/bodega/movimientos";
import type { Foto } from "@/lib/bodega/tipos";

type Todo = ReturnType<typeof derivar<Foto>> & { puede: (p: Foto["yo"]["permisos"][number]) => boolean; R: Fila[]; EV: Evento[] };
type Ui = {
  toast: (m: string) => void;
  /** Abre el panel con los movimientos de un producto. */
  movs: (c: string) => void;
  /** Abre el panel de un documento. */
  doc: (id: number) => void;
  campana: (preferencias?: boolean) => void;
  /** Desde dónde se llegó a la ficha de un producto. */
  vuelta: string;
};
const CtxDatos = createContext<Todo | null>(null);
const CtxUi = createContext<Ui | null>(null);
const CtxMemoria = createContext<RefObject<Map<string, unknown>> | null>(null);

export function ProveedorDatos({ foto, children }: { foto: Foto; children: React.ReactNode }) {
  const v = useMemo(() => ({ ...derivar(foto), ...kardex(foto.movs), puede: (p: Foto["yo"]["permisos"][number]) => foto.yo.permisos.includes(p) }), [foto]);
  const m = useRef(new Map<string, unknown>());
  return <CtxMemoria value={m}><CtxDatos value={v}>{children}</CtxDatos></CtxMemoria>;
}
export const ProveedorUi = CtxUi;

function usa<T>(v: T | null): T {
  if (!v) throw new Error("Falta el marco de bodega");
  return v;
}
export const useDatos = () => usa(useContext(CtxDatos));
/** El código tal como está guardado: en la dirección puede venir con otras mayúsculas. */
export function useCodigo(c: string): string {
  const { P } = useDatos();
  return useMemo(() => (!c || Object.hasOwn(P, c) ? c : (Object.keys(P).find((k) => k.toLowerCase() === c.toLowerCase()) ?? c)), [P, c]);
}
export const useUi = () => usa(useContext(CtxUi));
/** Lo que cada pantalla recuerda al ir y volver: filtros, orden y vista. */
export const useMemoria = () => usa(useContext(CtxMemoria));

export function useRecordado<T>(k: string, inicial: T): [T, (x: T) => void] {
  const m = useMemoria();
  const [v, set] = useState<T>(() => (m.current.has(k) ? (m.current.get(k) as T) : inicial));
  const pon = useCallback((x: T) => { m.current.set(k, x); set(x); }, [m, k]);
  return [v, pon];
}
