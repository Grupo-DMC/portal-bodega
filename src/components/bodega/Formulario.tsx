"use client";

import { useRef, useState, type ReactNode } from "react";
import { useUi } from "./contexto";
import { enfoca } from "./foco";
import { DZ } from "./iconos";

/** Corrige lo escrito (mayúsculas, solo números) sin mover el cursor. */
export function conCursor(e: React.ChangeEvent<HTMLInputElement>, f: (t: string) => string): string {
  const i = e.target, p = i.selectionStart, t = f(i.value);
  if (i.value !== t) { i.value = t; i.setSelectionRange(p, p); }
  return t;
}

/** Cuadro para subir una foto: con un toque o arrastrándola. El servidor la vuelve a revisar. */
export function SubirFoto({ ph, alt, vacia, cambia }: { ph: string | null; alt: string; vacia: ReactNode; cambia: (f: File | null, url: string | null) => void }) {
  const { toast } = useUi(), i = useRef<HTMLInputElement>(null), [sobre, setSobre] = useState(false);
  const carga = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) { toast("Solo sirven fotos JPG o PNG"); return; }
    if (f.size > 2097152) { toast("La foto pesa más de 2 MB"); return; }
    cambia(f, URL.createObjectURL(f));
    enfoca(() => i.current);
  };
  return <>
    <label className={"pf-d" + (ph ? " si" : "") + (sobre ? " dr" : "")} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={(e) => { e.preventDefault(); setSobre(false); carga(e.dataTransfer.files[0]); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ph ? <img src={ph} alt={alt} /> : <>{vacia}<span><b>Subir foto</b><small>JPG o PNG, hasta 2 MB</small></span></>}
      <input ref={i} type="file" accept="image/jpeg,image/png" data-pff="" aria-label={alt} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; carga(f); }} />
    </label>
    {ph && <button type="button" className="rv-i" data-pfx="" onClick={() => { cambia(null, null); enfoca(() => i.current); }}>{DZ.quitar}Quitar</button>}
  </>;
}
