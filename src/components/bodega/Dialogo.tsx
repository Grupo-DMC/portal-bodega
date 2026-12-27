"use client";

import { useEffect, useRef, useState, type DialogHTMLAttributes, type RefObject } from "react";
import { createPortal } from "react-dom";

type P = Omit<DialogHTMLAttributes<HTMLDialogElement>, "open" | "onClose"> & {
  abierto: boolean;
  cerrar: () => void;
  /** Selector que recibe el foco al abrir. */
  foco?: string;
  /** Cierra al seguir un enlace. */
  enlaces?: boolean;
  /** Lo dibuja al final de la página: fuera de los estilos de la pantalla que lo abre. */
  fuera?: boolean;
  caja?: RefObject<HTMLDialogElement | null>;
};
/** Ventana o panel lateral: atrapa el foco, cierra con Escape o tocando fuera y devuelve el foco. */
export function Dialogo({ abierto, cerrar, foco, enlaces = true, fuera: aparte, caja, onClick, onMouseDown, children, ...x }: P) {
  const mio = useRef<HTMLDialogElement>(null), ref = caja ?? mio, fuera = useRef(false), [ya, setYa] = useState(false);
  if (abierto && !ya) setYa(true);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) {
      d.showModal();
      if (foco) d.querySelector<HTMLElement>(foco)?.focus();
    } else if (!abierto && d.open) d.close();
  }, [abierto, foco, ref, ya]);
  if (aparte && !ya) return null;
  const d = (
    <dialog
      ref={ref}
      {...x}
      onClose={(e) => { if (e.target === e.currentTarget) cerrar(); }}
      onMouseDown={(e) => { fuera.current = e.target === e.currentTarget; onMouseDown?.(e); }}
      onClick={(e) => {
        onClick?.(e);
        if ((fuera.current && e.target === e.currentTarget) || (enlaces && (e.target as Element).closest("a"))) cerrar();
      }}
    >
      {children}
    </dialog>
  );
  return aparte ? createPortal(d, document.body) : d;
}
