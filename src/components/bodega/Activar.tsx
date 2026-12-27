"use client";

import { useState, useTransition } from "react";
import { activarProductoAction } from "@/actions/bodega";
import { fm } from "@/lib/bodega/util";
import { useDatos, useUi } from "./contexto";
import { Dialogo } from "./Dialogo";
import { enfoca } from "./foco";
import { DZ } from "./iconos";
import { Ft } from "./piezas";

/** Activar o desactivar un producto: desactivar pregunta antes y avisa lo que queda pendiente. */
export function useActivar() {
  const D = useDatos(), { toast } = useUi(), [x, setX] = useState({ c: "", on: false }), [ocupado, empezar] = useTransition(), v = D.V[x.c], w: string[] = [];
  if (v?.di) w.push(`Quedan ${fm(v.di)} en bodega.`);
  if (v?.re) w.push(`${v.re === 1 ? "Hay 1 reservado" : `Hay ${fm(v.re)} reservados`} para cotizaciones.`);
  if (v?.tr) w.push(`${v.tr === 1 ? "Viene 1" : `Vienen ${fm(v.tr)}`} en camino.`);
  const cierra = () => setX((k) => ({ ...k, on: false }));
  const guarda = (c: string, on: boolean) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await activarProductoAction({ c, on });
      cierra();
      toast(r.ok ? (on ? `${c} está activo otra vez` : `${c} quedó inactivo`) : r.error);
      enfoca(() => document.querySelector<HTMLElement>(`[data-off="${CSS.escape(c)}"]`));
    });
  };
  const dialogo = (
    <Dialogo fuera className="pa-d" id="prd" aria-labelledby="prdt" abierto={x.on} cerrar={cierra} foco="[type=submit]">
      {x.c && <form method="dialog" onSubmit={(e) => { e.preventDefault(); guarda(x.c, false); }}>
        <h2 id="prdt">Desactivar {x.c}</h2><div className="pr-w"><Ft c={x.c} /><p>Ya no se podrá cotizar, despachar ni ingresar. Su historial se conserva y puedes activarlo cuando quieras.</p></div>
        {w.length > 0 && <p className="pr-o">{DZ.alerta}<span>{w.join(" ")}</span></p>}
        <div className="pa-a"><button type="button" className="btn sec" data-x="" onClick={cierra}>Volver</button><button type="submit" className="btn pri">{DZ.apagar}Desactivar</button></div>
      </form>}
    </Dialogo>
  );
  return { pide: (c: string) => (D.P[c].ac ? setX({ c, on: true }) : guarda(c, true)), dialogo };
}
