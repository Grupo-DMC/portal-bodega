"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { loginAction, pedirClaveAction, type LoginState, type PedirState } from "@/actions/auth";
import { errorCuenta } from "@/lib/acceso";
import { Caja, Contrasena, Enviar, Texto } from "./Campos";
import { Icono } from "./Icono";
import { Ondas } from "./Ondas";

const SIN_RED = "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo nuevamente.";
/** Si la red falla, el formulario lo dice en vez de caerse. */
const entrar = (p: LoginState, f: FormData): Promise<LoginState> => loginAction(p, f).catch(() => ({ error: SIN_RED }));
const pedir = (p: PedirState, f: FormData): Promise<PedirState> => pedirClaveAction(p, f).catch(() => ({ error: SIN_RED }));

type Vista = { k: "entrar"; u: string } | { k: "recuperar"; u: string } | { k: "listo"; a: string };

export function Ingreso({ demo }: { demo: boolean }) {
  const [v, setV] = useState<Vista>({ k: "entrar", u: "" }), foto = useRef<HTMLElement>(null), pulso = useRef(() => {}), caja = useRef<HTMLElement>(null);
  const sacude = () => { const e = caja.current; if (e) { e.classList.remove("shake"); void e.offsetWidth; e.classList.add("shake"); } };
  const ir = (x: Vista) => { caja.current?.classList.remove("shake"); setV(x); };
  return (
    <div className="shell">
      <aside className="brand" ref={foto} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="photo" src="/banner-acceso.jpg" alt="" />
        <Ondas zona={foto} pulso={pulso} />
        <div className="brand-copy"><p className="brand-kicker">Bodega DMC</p><h2>El stock de tus bodegas, claro y al día.</h2><p>Despachos, entradas y conteos en un solo lugar.</p></div>
      </aside>
      <main className="panel">
        <div className="stage">
          <section className="form-wrap" ref={caja}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="logo" src="/logo-dmc.png" alt="DMC, Ideas Tecnológicas de Seguridad" width="561" height="199" />
            {v.k === "entrar" ? <Entrar u={v.u} sacude={sacude} olvido={(u) => ir({ k: "recuperar", u })} listo={(a) => { pulso.current(); ir({ k: "listo", a }); }} />
              : v.k === "recuperar" ? <Recuperar u={v.u} sacude={sacude} volver={() => ir({ k: "entrar", u: v.u })} />
              : <Listo a={v.a} />}
          </section>
        </div>
        <footer className="panel-foot"><span>© {new Date().getFullYear()} Comercializadora DMC S.P.A. · Bodega DMC</span>{demo && <span className="badge-demo">Modo demostración</span>}</footer>
      </main>
    </div>
  );
}

/** Lo que responde el servidor se atiende una sola vez, cuando llega. */
function useRespuesta<S extends object>(s: S, f: (s: S) => void) {
  const vista = useRef(s), g = useRef(f);
  useEffect(() => { g.current = f; });
  useEffect(() => { if (vista.current !== s) { vista.current = s; g.current(s); } }, [s]);
}
const valor = (r: RefObject<HTMLInputElement | null>) => r.current?.value.trim() ?? "";

function Entrar({ u, sacude, olvido, listo }: { u: string; sacude: () => void; olvido: (u: string) => void; listo: (a: string) => void }) {
  const [s, accion, cargando] = useActionState<LoginState, FormData>(entrar, {}), [E, setE] = useState({ u: "", p: "" }), [callado, setCallado] = useState(false);
  const cu = useRef<HTMLInputElement>(null), cp = useRef<HTMLInputElement>(null), h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { (u ? h.current : cu.current)?.focus(); }, [u]);
  useRespuesta(s, (r) => {
    if (r.ir) { listo(r.ir); return; }
    setCallado(false);
    if (cp.current) { cp.current.value = ""; cp.current.focus(); }
    sacude();
  });
  const envia = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cargando) return;
    const N = { u: errorCuenta(valor(cu)), p: cp.current?.value ? "" : "Ingresa tu contraseña." }, f = new FormData(e.currentTarget);
    setE(N); setCallado(true);
    if (N.u || N.p) { (N.u ? cu : cp).current?.focus(); sacude(); return; }
    startTransition(() => accion(f));
  };
  return (
    <div>
      <h1 ref={h} tabIndex={-1}>Iniciar sesión</h1>
      <p className="sub">Ingresa a Bodega DMC con tu usuario.</p>
      <Caja>{!callado && s.error}</Caja>
      <form action={accion} onSubmit={envia} noValidate>
        <Texto ref={cu} id="user" name="username" label="Usuario o correo" icono="user" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={120} placeholder="Ej: nombre@dmc.cl" defaultValue={u} error={E.u} onChange={() => { setE({ ...E, u: "" }); setCallado(true); }} />
        <Contrasena ref={cp} id="pass" name="password" label="Contraseña" autoComplete="current-password" maxLength={128} placeholder="Tu contraseña" error={E.p} onChange={() => { setE({ ...E, p: "" }); setCallado(true); }} />
        <div className="row"><label className="check"><input type="checkbox" id="remember" name="mantener" /><span>Mantener sesión</span></label><button className="link" type="button" onClick={() => olvido(valor(cu))}>¿Olvidaste tu contraseña?</button></div>
        <Enviar cargando={cargando} flecha>Ingresar</Enviar>
      </form>
      <p className="help">¿Problemas para ingresar? Contacta a un administrador.</p>
    </div>
  );
}

function Recuperar({ u, sacude, volver }: { u: string; sacude: () => void; volver: () => void }) {
  const [s, accion, cargando] = useActionState<PedirState, FormData>(pedir, {}), [e, setE] = useState(""), [callado, setCallado] = useState(false), cu = useRef<HTMLInputElement>(null);
  useEffect(() => { cu.current?.focus(); }, []);
  useRespuesta(s, (r) => { setCallado(false); if (r.error) sacude(); });
  const envia = (x: FormEvent<HTMLFormElement>) => {
    x.preventDefault();
    if (cargando) return;
    const m = errorCuenta(valor(cu)), f = new FormData(x.currentTarget);
    setE(m); setCallado(true);
    if (m) { cu.current?.focus(); sacude(); return; }
    startTransition(() => accion(f));
  };
  return (
    <div>
      <h1>Recuperar contraseña</h1>
      <p className="sub">Un administrador te dará una clave temporal.</p>
      <Caja ok>{!callado && s.ok && "Si existe una cuenta con esos datos, avisamos a los administradores para que te den una clave temporal."}</Caja>
      <Caja>{!callado && s.error}</Caja>
      <form action={accion} onSubmit={envia} noValidate>
        <Texto ref={cu} id="rUser" name="cuenta" label="Usuario o correo" icono="user" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={120} defaultValue={u} error={e} onChange={() => { setE(""); setCallado(true); }} />
        <div className="gap-8" />
        <Enviar cargando={cargando}>Pedir una clave</Enviar>
      </form>
      <button className="btn-ghost" type="button" onClick={volver}><Icono n="arrowLeft" />Volver a iniciar sesión</button>
    </div>
  );
}

/** Acceso correcto: tras una breve pausa entra al sistema. */
function Listo({ a }: { a: string }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); const t = setTimeout(() => window.location.assign(a), 700); return () => clearTimeout(t); }, [a]);
  return (
    <div>
      <div className="done-ico"><svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path className="tick" d="m5 12.5 4.5 4.5L19 7.5" /></svg></div>
      <h1 ref={h} tabIndex={-1}>Acceso correcto</h1><p className="sub">Te estamos redirigiendo…</p><div className="bar" aria-hidden="true"><i /></div>
    </div>
  );
}
