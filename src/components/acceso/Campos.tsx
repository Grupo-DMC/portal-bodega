"use client";

import { useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Icono, type NombreIcono } from "./Icono";

type Entrada = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; ref: RefObject<HTMLInputElement | null> };

/** Mensaje bajo un campo: error (rojo) o aviso (ámbar). */
const Mensaje = ({ id, aviso, children }: { id: string; aviso?: boolean; children?: ReactNode }) => children ? <p className={aviso ? "note" : "msg"} id={id}><Icono n="alert" /><span>{children}</span></p> : null;

export function Texto({ id, label, icono, error, ref, ...x }: Entrada & { icono: NombreIcono }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control"><Icono n={icono} className="ico" /><input ref={ref} id={id} type="text" aria-invalid={error ? "true" : undefined} aria-describedby={error ? `${id}Msg` : undefined} {...x} /></div>
      <Mensaje id={`${id}Msg`}>{error}</Mensaje>
    </div>
  );
}

/** Contraseña con botón para mostrarla y aviso de Bloq Mayús. */
export function Contrasena({ id, label, error, ref, ...x }: Entrada) {
  const [ve, setVe] = useState(false), [mayus, setMayus] = useState(false), revisa = (e: KeyboardEvent) => setMayus(e.getModifierState("CapsLock"));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control has-action">
        <Icono n="lock" className="ico" />
        <input ref={ref} id={id} type={ve ? "text" : "password"} aria-invalid={error ? "true" : undefined} aria-describedby={[error && `${id}Msg`, mayus && `${id}Caps`].filter(Boolean).join(" ") || undefined} onKeyDown={revisa} onKeyUp={revisa} onBlur={() => setMayus(false)} {...x} />
        <button className="reveal" type="button" aria-label={ve ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={ve} onClick={() => { setVe(!ve); ref.current?.focus(); }}><Icono n={ve ? "eyeOff" : "eye"} /></button>
      </div>
      <Mensaje id={`${id}Msg`}>{error}</Mensaje>
      <Mensaje id={`${id}Caps`} aviso>{mayus && "Bloq Mayús está activado."}</Mensaje>
    </div>
  );
}

export const Enviar = ({ cargando, flecha, children }: { cargando: boolean; flecha?: boolean; children: ReactNode }) => (
  <button className="btn" type="submit" data-state={cargando ? "loading" : undefined} aria-busy={cargando}><span>{children}</span>{flecha && <Icono n="arrow" className="arrow" />}<span className="spinner" aria-hidden="true" /></button>
);

/** Caja de error o de aviso cumplido. */
export const Caja = ({ ok, children }: { ok?: boolean; children?: ReactNode }) => children ? <div className={ok ? "notice" : "alert"} role={ok ? "status" : "alert"}><Icono n={ok ? "check" : "alert"} /><span>{children}</span></div> : null;
