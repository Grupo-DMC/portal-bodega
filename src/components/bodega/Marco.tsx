"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logoutAction } from "@/actions/auth";
import type { Foto } from "@/lib/bodega/tipos";
import { Campana, type PedidoCampana } from "./Campana";
import { ProveedorDatos, ProveedorUi, useDatos } from "./contexto";
import { Desplegable } from "./Desplegable";
import { PanelDoc, PanelMovs } from "./Paneles";
import { Cara, IC } from "./piezas";

type Numero = "cotizaciones" | "parciales" | "revision" | "critico";
type Entrada = { h: string; t: string; s?: string; n?: Numero };
const OP: Entrada[] = [
  { h: "/despacho", t: "Despacho", s: "Salida por N° de cotización" },
  { h: "/cotizaciones", t: "Cotizaciones aprobadas", s: "Listas para despachar", n: "cotizaciones" },
  { h: "/parciales", t: "Despachos parciales", s: "Con saldo pendiente", n: "parciales" },
  { h: "/entradas", t: "Entradas", s: "Packing list y devoluciones" },
  { h: "/revision", t: "Revisión de devoluciones", s: "Reingresar o dar de baja", n: "revision" },
  { h: "/salida-manual", t: "Salida manual", s: "Sin cotización" },
];
const CTL: Entrada[] = [
  { h: "/inventario", t: "Inventario", s: "Stock por producto" },
  { h: "/reservas", t: "Reservas", s: "Stock comprometido" },
  { h: "/stock-critico", t: "Stock crítico", s: "Bajo o cerca del mínimo", n: "critico" },
  { h: "/movimientos", t: "Movimientos", s: "Kardex" },
  { h: "/devoluciones", t: "Devoluciones", s: "Historial y auditoría" },
  { h: "/toma-inventario", t: "Toma de inventario", s: "Conteos físicos" },
];
const MAE: Entrada[] = [
  { h: "/productos", t: "Productos", s: "Fichas y medidas" },
  { h: "/maestros/familias", t: "Familias y subfamilias", s: "Cómo se ordenan los productos" },
  { h: "/maestros/bodegas", t: "Bodegas" },
];
/** Qué entrada del menú queda marcada en las pantallas que no están en él. */
const ALIAS: [RegExp, string][] = [
  [/^\/despachar\//, "/despacho"], [/^\/conteo\//, "/toma-inventario"], [/^\/producto-(nuevo|editar)/, "/productos"],
  [/^\/(bodega|bodega-nueva|bodega-editar|auditar)(\/|$)/, "/maestros/bodegas"], [/^\/movimientos\//, "/movimientos"], [/^\/configuracion\//, "/configuracion"],
];

const FICHA_DESDE = ["/inventario", "/productos", "/movimientos", "/reservas", "/stock-critico"];
function Barra({ campana, vuelta }: { campana: React.ReactNode; vuelta: string }) {
  const D = useDatos(), ruta = usePathname(), act = ruta.startsWith("/ficha/") ? vuelta : ALIAS.find(([r]) => r.test(ruta))?.[1] ?? ruta;
  const [dd, setDd] = useState(""), [menu, setMenu] = useState(false), [, empezar] = useTransition(), [antes, setAntes] = useState(ruta);
  const cierra = () => { setDd(""); setMenu(false); };
  if (antes !== ruta) { setAntes(ruta); cierra(); }
  useEffect(() => {
    const f = (e: MouseEvent) => { if (!(e.target as Element).closest(".menu")) setDd(""); };
    document.addEventListener("click", f);
    return () => document.removeEventListener("click", f);
  }, []);
  const n = D.numeros, on = (h: string) => (act === h ? ("page" as const) : undefined);
  const cuenta = (x: number, bad?: boolean) => x > 0 && <em className={"mc" + (bad ? " bad" : "")}>{x}</em>;
  const grupo = (id: string, t: string, L: Entrada[], total: number, bad?: boolean) => (
    <li>
      <button className={"menu-link" + (L.some((x) => x.h === act) ? " on" : "")} type="button" aria-expanded={dd === id} aria-controls={`dd-${id}`} onClick={() => setDd(dd === id ? "" : id)}>{t}{cuenta(total, bad)}{IC.abre}</button>
      <div className="dropdown" id={`dd-${id}`} hidden={dd !== id}>
        {L.map((x) => <Link key={x.h} href={x.h} prefetch={false} aria-current={on(x.h)} onClick={cierra}><b>{x.t}{x.n && cuenta(n[x.n], bad)}</b>{x.s && <span>{x.s}</span>}</Link>)}
      </div>
    </li>
  );
  return (
    <header className="topbar"><div className="topbar-in">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <Link className="brand" href="/" prefetch={false}><img src="/logo-dmc.png" alt="Grupo DMC, ir al inicio" /></Link>
      <button className="menu-toggle" type="button" aria-label="Abrir menú" aria-controls="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{IC.menu}</button>
      <nav aria-label="Menú principal" style={{ display: "contents" }}><ul className={"menu" + (menu ? " open" : "")} id="menu">
        <li><Link className="menu-link" href="/" prefetch={false} aria-current={on("/")} onClick={cierra}>Inicio</Link></li>
        {grupo("op", "Operación", OP, n.cotizaciones + n.parciales + n.revision)}
        {grupo("ctl", "Control", CTL, n.critico, true)}
        {D.puede("maestros") && grupo("mae", "Maestros", MAE, 0)}
        {D.puede("config") && <li><Link className="menu-link" href="/configuracion" prefetch={false} aria-current={on("/configuracion")} onClick={cierra}>Configuración</Link></li>}
      </ul></nav>
      <div className="user">
        {campana}
        <Link id="cta" href="/mi-cuenta" prefetch={false} aria-label={`Mi cuenta, ${D.yo.n}`} aria-current={on("/mi-cuenta")}><Cara n={D.yo.n} f={D.yo.f} /><span className="user-meta"><b>{D.yo.n}</b><span>{D.yo.rol}</span></span></Link>
        <a className="btn-logout" href="#" onClick={(e) => { e.preventDefault(); empezar(() => logoutAction()); }}>Salir</a>
      </div>
    </div></header>
  );
}

/** Barra, contenido, pie, paneles y aviso flotante: lo que rodea a todas las pantallas. */
export function Marco({ foto, children }: { foto: Foto; children: React.ReactNode }) {
  const router = useRouter(), ruta = usePathname();
  const [aviso, setAviso] = useState({ t: "", on: false }), reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [prod, setProd] = useState({ c: "", on: false }), [docu, setDocu] = useState({ id: 0, on: false });
  const [pedido, setPedido] = useState<PedidoCampana>({ n: 0, pref: false }), [antes, setAntes] = useState(ruta), [vuelta, setVuelta] = useState("/productos");
  if (antes !== ruta) {
    const de = `/${antes.split("/")[1]}`;
    if (ruta.startsWith("/ficha/") && de !== "/ficha") setVuelta(FICHA_DESDE.includes(de) ? de : "/productos");
    setAntes(ruta); setProd((x) => ({ ...x, on: false })); setDocu((x) => ({ ...x, on: false }));
  }
  const toast = useCallback((t: string) => {
    setAviso({ t, on: true });
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setAviso((a) => ({ ...a, on: false })), 2400);
  }, []);
  const ui = useMemo(() => ({
    toast,
    movs: (c: string) => setProd({ c, on: true }),
    doc: (id: number) => setDocu({ id, on: true }),
    campana: (pref = false) => setPedido((p) => ({ n: p.n + 1, pref })),
    vuelta,
  }), [toast, vuelta]);
  // Lo que hicieron otros aparece al volver a la pestaña y cada minuto.
  useEffect(() => {
    // Si la base no responde no se refresca: así no se pierde lo que se está escribiendo.
    const f = async () => { if (document.visibilityState === "visible" && (await fetch("/api/salud", { cache: "no-store" }).then((r) => r.ok, () => false))) router.refresh(); };
    const t = setInterval(f, 6e4);
    document.addEventListener("visibilitychange", f);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); };
  }, [router]);
  // Con una clave temporal solo se puede estar en Mi cuenta hasta cambiarla.
  const fuera = foto.yo.tmp && ruta !== "/mi-cuenta";
  useEffect(() => { if (fuera) router.replace("/mi-cuenta"); }, [fuera, router]);
  return (
    <ProveedorDatos foto={foto}><ProveedorUi value={ui}>
      <Campana pedido={pedido}>{(boton) => (
        <>
          <Barra campana={boton} vuelta={vuelta} />
          <main className="wrap" id="app">{children}</main>
          <footer className="foot"><span>Comercializadora DMC S.p.A. · Sistema de bodega</span><span>v1.0</span></footer>
        </>
      )}</Campana>
      <PanelMovs c={prod.c} abierto={prod.on} cerrar={() => setProd((x) => ({ ...x, on: false }))} />
      <PanelDoc id={docu.id} abierto={docu.on} cerrar={() => setDocu((x) => ({ ...x, on: false }))} ir={(id) => setDocu({ id, on: true })} />
      <div className={"toast" + (aviso.on ? " show" : "")} id="toast" role="status" aria-live="polite">{aviso.t}</div>
      <Desplegable />
    </ProveedorUi></ProveedorDatos>
  );
}
