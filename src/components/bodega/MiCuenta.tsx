"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { cambiarClaveAction, cerrarSesionesAction, guardarMiFotoAction, guardarMisDatosAction, misAvisosAction } from "@/actions/bodega";
import type { Borrador } from "@/lib/bodega/ajustes";
import { cambiosDatos, CAMPOS, errorDato, fuerza, NIVEL_CLAVE, PM, reglasClave, type MisDatos } from "@/lib/bodega/personas";
import type { TipoMov } from "@/lib/bodega/tipos";
import { dmy, iniciales, sg } from "@/lib/bodega/util";
import { useDatos, useRecordado, useUi } from "./contexto";
import { enfoca } from "./foco";
import { DZ, type Icono } from "./iconos";
import { Ft } from "./piezas";

const HICE: Record<TipoMov, string> = { "DESPACHO COT": "Despachaste", "ENTRADA PACKING": "Ingresaste", "SALIDA MANUAL": "Sacaste", "DEVOLUCIÓN": "Recibiste de vuelta", "AJUSTE CONTEO": "Ajustaste por conteo", "CAMBIO DE ESTADO": "Cambiaste el estado de" };
const tel = (t: string) => t.replace(/^(\d)(\d{0,4})(\d{0,4}).*/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" "));
const foco = (s: string) => enfoca(() => document.querySelector<HTMLElement>(`#yo ${s}`));
const Sec = ({ i, t, x, children }: { i: Icono; t: string; x?: ReactNode; children: ReactNode }) => <section className="cf-c yo-s"><h2>{DZ[i]}{t}{x}</h2>{children}</section>;

/** Cuadrada y de 320 px: pesa poco y se ve bien en todas partes. */
function recorta(f: File): Promise<File> {
  return new Promise((ok, mal) => {
    const u = URL.createObjectURL(f), i = new Image(), no = () => { URL.revokeObjectURL(u); mal(new Error("foto")); };
    i.onerror = no;
    i.onload = () => {
      const c = document.createElement("canvas"), s = Math.min(i.width, i.height);
      c.width = c.height = 320;
      c.getContext("2d")!.drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, 320, 320);
      c.toBlob((b) => { if (!b) { no(); return; } URL.revokeObjectURL(u); ok(new File([b], "foto.jpg", { type: "image/jpeg" })); }, "image/jpeg", 0.88);
    };
    i.src = u;
  });
}

export function MiCuenta() {
  const D = useDatos(), [, empezar] = useTransition(), { campana, doc } = useUi(), nombres = [D.yo.n, ...D.yo.antes], L = D.movs.filter((m) => nombres.includes(m.u)).slice(0, 5);
  return (
    <div className="dp cf yo" id="yo">
      <div className="page-head"><div><h1>Mi cuenta</h1></div><div className="actions"><button type="button" className="btn sec" onClick={() => empezar(() => logoutAction())}>{DZ.salir}Cerrar sesión</button></div></div>
      <div className="yo-g">
        <aside className="yo-c" id="yoc" aria-label="Tu credencial"><Credencial /></aside>
        <div className="yo-m">
          <Sec i="persona" t="Mis datos"><Datos /></Sec>
          <Sec i="candado" t="Contraseña"><Clave /></Sec>
          <div className="yo-d">
            <Sec i="campana" t="Mis avisos"><Avisos /><button type="button" className="cf-cam" data-yc="" onClick={() => campana(true)}>{DZ.campana}<span><b>Avisos de la campana</b><small>Elige cuáles quieres ver</small></span>{DZ.flecha}</button></Sec>
            <Sec i="pantalla" t="Sesiones abiertas"><Sesiones /></Sec>
          </div>
          <Sec i="movs" t="Lo último que hiciste" x={<Link href={`/movimientos/${encodeURIComponent(D.yo.n)}`} prefetch={false}>Ver todo</Link>}><div id="yoh">{L.length ? <ul className="yo-a">{L.map((m) => {
            const id = D.R.find((r) => r.id === m.id)?.e.id;
            return <li key={m.id}><Ft c={m.c} /><span><b>{HICE[m.t] ?? "Moviste"} {m.c}</b><small>{D.P[m.c]?.d}</small></span><em className="num">{sg(m.q)}</em><time className="num">{m.f === D.hoy ? "Hoy" : dmy(m.f)}, {m.h}</time>{id !== undefined && <button type="button" className="rv-i" data-ev={id} aria-label={`Ver el documento de ${m.c}`} onClick={() => doc(id)}>{DZ.ojo}Ver</button>}</li>;
          })}</ul> : <p className="cf-x">Cuando muevas stock, lo verás aquí.</p>}</div></Sec>
        </div>
      </div>
    </div>
  );
}

function Credencial() {
  const { yo, cuenta } = useDatos(), { toast } = useUi(), [ocupado, empezar] = useTransition(), P = PM.filter((p) => yo.permisos.includes(p[3]));
  const guarda = (f: () => Promise<File | null>, t: string) => {
    if (ocupado) return;
    empezar(async () => {
      let ph: File | null;
      try { ph = await f(); } catch { toast("No se pudo abrir esa foto"); return; }
      const r = await guardarMiFotoAction({ ph });
      toast(r.ok ? t : r.error);
      if (r.ok && !ph) foco("[data-yf]");
    });
  };
  const sube = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast("Solo sirven fotos JPG, PNG o WebP"); return; }
    if (f.size > 2097152) { toast("La foto pesa más de 2 MB"); return; }
    guarda(() => recorta(f), "Foto actualizada");
  };
  return <>
    <div className="yo-k"><span className="yo-h" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <label className="yo-f">{yo.f ? <img src={yo.f} alt="Tu foto" /> : <b aria-hidden="true">{iniciales(yo.n)}</b>}<span>{DZ.foto}{yo.f ? "Cambiar foto" : "Subir foto"}</span><input type="file" accept="image/jpeg,image/png,image/webp" data-yf="" aria-label={`${yo.f ? "Cambiar" : "Subir"} tu foto, JPG, PNG o WebP de hasta 2 MB`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; sube(f); }} /></label>
      <h2>{yo.n}</h2><p>{cuenta.c || "Bodega"}</p><strong>{yo.rol}</strong></div>
    <dl><div><dt>Usuario para entrar</dt><dd>{yo.u}</dd></div><div><dt>Último ingreso</dt><dd className="num">{cuenta.ing}</dd></div></dl>
    <div className="yo-p"><h3>Lo que puedes hacer</h3><ul>{P.length ? P.map((p) => <li key={p[1]}>{DZ[p[0]]}{p[1]}</li>) : <li>{DZ.ojo}Solo mirar</li>}</ul></div>
    {yo.f && <button type="button" className="rv-i" data-yq="" onClick={() => guarda(async () => null, "Foto quitada")}>{DZ.quitar}Quitar foto</button>}
  </>;
}

type Errs = Partial<Record<keyof MisDatos, string>>;
function Datos() {
  const { yo, cuenta } = useDatos(), { toast } = useUi(), O: MisDatos = { n: yo.n, m: cuenta.m, t: cuenta.t, c: cuenta.c }, [X, setX] = useRecordado<Partial<MisDatos>>("cuenta.borrador", {}), [E, setE] = useState<Errs>({}), [ocupado, empezar] = useTransition(), D = { ...O, ...X }, C = cambiosDatos(O, D);
  const guarda = () => {
    const N: Errs = Object.fromEntries((Object.keys(CAMPOS) as (keyof MisDatos)[]).map((k) => [k, errorDato(k, D)])), b = (Object.keys(CAMPOS) as (keyof MisDatos)[]).find((k) => N[k]);
    setE(N);
    if (b) { foco(`#yo_${b}`); return; }
    if (!C.length || ocupado) return;
    empezar(async () => {
      const r = await guardarMisDatosAction(D);
      if (r.ok) setX({});
      toast(r.ok ? "Datos guardados" : r.error);
    });
  };
  const campo = (k: keyof MisDatos, t: string, x: React.InputHTMLAttributes<HTMLInputElement>) => {
    const i = <input className="input" id={`yo_${k}`} data-y={k} value={k === "t" ? tel(D.t) : D[k]} {...x} aria-describedby={`yoe_${k}`} aria-invalid={E[k] ? true : undefined}
      onChange={(e) => { setX({ ...X, [k]: k === "t" ? e.target.value.replace(/\D/g, "").replace(/^56(?=\d{9})/, "").slice(0, 9) : e.target.value }); setE({ ...E, [k]: "" }); }}
      onBlur={() => { if (D[k].trim() !== O[k]) setE((y) => ({ ...y, [k]: errorDato(k, D) })); }} />;
    return <div className="field"><label htmlFor={`yo_${k}`}>{t}</label>{k === "t" ? <span className="yo-t"><i>+56</i>{i}</span> : i}<p className="pa-e" id={`yoe_${k}`} role="alert">{E[k]}</p></div>;
  };
  return (
    <form id="yod" noValidate onSubmit={(e) => { e.preventDefault(); guarda(); }}>
      <div className="yo-2">{campo("n", "Nombre y apellido", { autoComplete: "name", maxLength: 80 })}{campo("c", "Cargo", { autoComplete: "organization-title", maxLength: 60, placeholder: "Opcional" })}{campo("m", "Correo", { type: "email", autoComplete: "email", maxLength: 120 })}{campo("t", "Teléfono", { type: "tel", inputMode: "numeric", autoComplete: "tel-national", maxLength: 20, placeholder: "9 1234 5678" })}</div>
      <div className="yo-b" id="yob" hidden={!C.length}><button type="button" className="btn sec" data-yu="" onClick={() => { setX({}); setE({}); foco("#yo_n"); }}>{DZ.rehacer}Deshacer</button><button type="submit" className="btn pri">{DZ.ck}Guardar datos</button></div>
    </form>
  );
}

type Tres = { a: string; n: string; r: string };
const VACIA: Tres = { a: "", n: "", r: "" };
function Clave() {
  const { yo, cuenta } = useDatos(), { toast } = useUi(), [p, setP] = useState(VACIA), [ve, setVe] = useState({ a: false, n: false, r: false }), [e, setE] = useState(""), [ocupado, empezar] = useTransition(), R = reglasClave(yo.u, cuenta.m), f = fuerza(p.n), pasa = (r: (typeof R)[number]) => r[1](p.a, p.n, p.r);
  const guarda = () => {
    const b = R.find((r) => !pasa(r)), m = !p.a ? "Escribe tu contraseña actual." : b ? `Falta: ${b[0].charAt(0).toLowerCase()}${b[0].slice(1)}.` : "";
    setE(m);
    if (m) { foco(`#yop_${!p.a ? "a" : b === R[3] ? "r" : "n"}`); return; }
    if (ocupado) return;
    empezar(async () => {
      const r = await cambiarClaveAction({ a: p.a, n: p.n });
      if (!r.ok) { setE(r.error); foco("#yop_a"); return; }
      setP(VACIA); setVe({ a: false, n: false, r: false });
      toast(`Contraseña cambiada${r.n ? ". Se cerraron tus otras sesiones" : ""}`);
    });
  };
  const campo = (k: keyof Tres, t: string, a: string) => <div className="field"><label htmlFor={`yop_${k}`}>{t}</label><span className="yo-w"><input className="input" type={ve[k] ? "text" : "password"} id={`yop_${k}`} autoComplete={a} maxLength={128} spellCheck={false} aria-describedby={k === "n" ? "yor" : undefined} value={p[k]} onChange={(x) => { setP({ ...p, [k]: x.target.value }); setE(""); }} /><button type="button" data-yo="" aria-pressed={ve[k]} aria-label={`Mostrar ${t.toLowerCase()}`} onClick={() => setVe({ ...ve, [k]: !ve[k] })}>{DZ.ojo}</button></span></div>;
  return (
    <form id="yop" className="yo-q" noValidate onSubmit={(x) => { x.preventDefault(); guarda(); }}>
      <input type="text" autoComplete="username" value={yo.u} readOnly hidden />
      <div>{campo("a", "Contraseña actual", "current-password")}{campo("n", "Contraseña nueva", "new-password")}{campo("r", "Repite la nueva", "new-password")}</div>
      <div className="yo-r"><div className="yo-z" id="yom" data-f={f}><i /><i /><i /><i /><b aria-live="polite">{NIVEL_CLAVE[f]}</b></div>
        <ul id="yor">{R.map((r) => { const ok = pasa(r); return <li key={r[0]} className={ok ? "si" : ""}>{ok ? DZ.ck : <i />}{r[0]}<span className="sr">{ok ? ", listo" : ", falta"}</span></li>; })}</ul>
        <p className="pa-e" id="yope" role="alert">{e || (yo.tmp ? "Entraste con una clave temporal. Cámbiala para seguir." : "")}</p><button type="submit" className="btn pri">{DZ.candado}Cambiar contraseña</button><small>Se cierran tus otras sesiones.</small></div>
    </form>
  );
}

function Avisos() {
  const { cfg, cuenta } = useDatos(), { toast } = useUi(), [ocupado, empezar] = useTransition(), on = cfg.ml.some((m) => m.m === cuenta.m && m.on), [X, setX] = useRecordado<Partial<Borrador>>("cfg.borrador", {});
  const cambia = (si: boolean) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await misAvisosAction({ on: si });
      if (!r.ok) { toast(r.error); return; }
      // Si había una lista a medio cambiar en Configuración, también lo toma.
      if (X.ml) setX({ ...X, ml: X.ml.some((m) => m.m === cuenta.m) ? X.ml.map((m) => (m.m === cuenta.m ? { ...m, on: si } : m)) : si ? [...X.ml, { m: cuenta.m, on: true }] : X.ml });
      toast(si ? "Te llegará el correo de stock bajo" : "Ya no te llegará el correo de stock bajo");
    });
  };
  return <div id="yoa"><label className="cf-s"><input type="checkbox" role="switch" data-ym="" checked={on} onChange={(e) => cambia(e.target.checked)} /><span><b>Correo de stock bajo</b><small>{on ? (cfg.fr === "diaria" ? `Te llega una vez al día, a las ${cfg.h}` : "Te llega apenas baja un producto") : "No te está llegando"}</small></span></label></div>;
}

function Sesiones() {
  const { cuenta: { ses } } = useDatos(), { toast } = useUi(), [ocupado, empezar] = useTransition();
  const cierra = (id: string | null) => {
    if (ocupado) return;
    empezar(async () => {
      const r = await cerrarSesionesAction({ id });
      toast(!r.ok ? r.error : r.n === 1 ? "Sesión cerrada" : `${r.n} sesiones cerradas`);
      if (r.ok) foco(id !== null && ses.length > 2 ? "[data-ys]" : "[data-yc]");
    });
  };
  return <>
    <ul className="cf-o" id="yos">{ses.map((s) => <li key={s.id}>{s.cel ? DZ.celular : DZ.pantalla}<span><b>{s.t}</b><small className={s.mia ? "on" : "num"}>{s.mia ? "Este equipo, activa ahora" : s.s}</small></span>{!s.mia && <button type="button" className="rv-i" data-ys={s.id} aria-label={`Cerrar la sesión de ${s.t}`} onClick={() => cierra(s.id)}>{DZ.x}Cerrar</button>}</li>)}</ul>
    <button type="button" className="btn sec" id="yoz" data-yz="" hidden={ses.length < 2} onClick={() => cierra(null)}>{DZ.salir}Cerrar las demás</button>
  </>;
}
