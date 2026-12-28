import type { Permiso } from "@/lib/rbac";

/** Datos de la bodega tal como los entrega el servidor. Fechas en ISO (aaaa-mm-dd). */
export type Semaforo = "lo" | "ne" | "ok";
/** [código, cantidad, despachado] */
export type ItemCot = [string, number, number];
export type EstadoCot = "Pendiente" | "Parcial" | "Completa" | "Vencida" | "Cerrada";
export type Cotizacion = { id: string; cl: string; rut: string; ej: string; ap: string; ve: string; es: EstadoCot; ob: string; it: ItemCot[] };
export type Producto = {
  c: string; o: number; d: string; f: string; s: string; fo: string; inv: boolean; ac: boolean;
  /** `tr` solo viene en los datos iniciales; al cargar pasa a ser el stock de Tránsito. */
  tr?: number; mi?: number; b?: number[]; ul: string;
  /** Unidad: UN, MT, KG, LT o CJ. */
  um: string; md: Medidas | null;
  /** Cambios en la ficha, el último primero. */
  lg?: Registro[];
  /** Mínimo de antes de cambiarlo por primera vez. */
  mi0?: number;
};
/** De qué son (Producto o Embalaje), largo, ancho, alto, unidad, peso y unidad del peso. */
export type Medidas = { t: string; l: string; a: string; h: string; u: string; p: string; pu: string };
/** Reserva descartada: la cotización sigue abierta pero ya no aparta esos productos. */
export type Descarte = { id: number; k: string; r: { c: string; q: number }[]; m: string; a: string; w: string; h: string };
export type RegistroCritico = Registro & { k?: "mail" };
/** Último aviso automático, historial y seguimiento de cada producto con poco stock. */
export type Critico = { mail: Record<string, string>; log: Record<string, RegistroCritico[]>; sg: Record<string, { e: string; n: string; w: string; a: string }> };
/** `i` ícono. Inactiva: no se puede elegir en productos nuevos. */
export type Familia = { c: string; n: string; d: string; a: boolean; i: string };
export type Subfamilia = { c: string; n: string; f: string; a: boolean };
export type TipoMov = "ENTRADA PACKING" | "DEVOLUCIÓN" | "DESPACHO COT" | "SALIDA MANUAL" | "AJUSTE CONTEO" | "CAMBIO DE ESTADO";
export type Movimiento = { id: number; f: string; h: string; t: TipoMov; c: string; q: number; b: string; doc: string; k: string; cl: string; m: string; u: string; s: number; /** Agrupa los productos de una misma operación. */ g?: number };
/** Para qué se usa: guarda stock, de técnicos o lo que viene en camino. */
export type TipoBodega = "stock" | "tec" | "tran";
/** `x` = lugar que ocupa en el stock de cada producto. */
export type Bodega = { c: string; n: string; d: string; r: string; a: boolean; x: number; t: TipoBodega; ph?: string; /** Creada en el sistema: se puede eliminar si no se ha usado. */ nueva?: boolean; /** Cambios en la bodega, el último primero. */ lg?: Registro[] };
/** Auditoría cerrada: quién, cuándo, resumen y [punto, qué se encontró]. */
export type Auditoria = { b: string; a: string; w: string; t: string; L: [string, string][] };
/** Lo que se lleva revisado de una auditoría abierta: bodega → punto. */
export type Marcas = Record<string, Record<string, { ok: boolean; n: string }>>;
export type Registro = { a: string; w: string; t: string; d: string };
export type Devolucion = { id: string; c: string; q: number; cl: string; g: string; f: string; m: string; cot: string; /** No estaba en la cotización. */ x?: boolean; done?: number; cor?: boolean; bod?: string; ob?: string; e?: Record<string, number>; log: Registro[] };
/** `b` bodega, `f` familia, `p` productos elegidos, `cs` qué se cuenta, `es` programado, contando, por aprobar o ajustado. */
export type Conteo = {
  id: string; b: number; f: string; p?: boolean; cs: string[]; fe: string; u: string; es: "b" | "c" | "r" | "a";
  /** Contado y lo que decía el sistema en ese momento. */
  q: Record<string, number>; s?: Record<string, number>;
  /** Motivo de cada ajuste. */
  mo?: Record<string, string>;
  /** Al ajustar: [producto, sistema, contado] (null = sin detalle), los que calzaron y la diferencia total. */
  d?: [string, number, number][] | null; ok?: string[]; n?: number;
  /** Hecho en el sistema (no viene de los datos iniciales). */
  nv?: boolean;
};
/** `v` va en tercera persona; a quien lo hizo se le muestra en segunda. `rec` = recién llegado. */
export type Aviso = { i: number; t: string; a: string; v: string; r: string; d: string; l: string; u: string; f: string; h: string; s: 0 | 1; rec?: boolean; /** Lo ven solo quienes tienen este permiso. */ solo?: Permiso };
export type Nivel = "avisar" | "mostrar" | "ocultar";
/** Qué quiere ver cada uno en la campana. `lv` lleva solo lo que cambió. */
export type PrefAvisos = { mine: boolean; desk: boolean; sound: boolean; lv: Record<string, Nivel> };
export type GrupoAvisos = [string, string, [string, string, Nivel][]];
export type NotaDoc = { a: string; w: string; t?: string; k?: string };
export type Revision = { n: NotaDoc[]; m: boolean };
export type Correo = { m: string; on: boolean };
/** Mínimos (`mt`, `m`, `pc`), correo de stock bajo (`fr` frecuencia, `h` hora, `am` incluye amarillos, `ml` destinatarios, `as` asunto, `cu` mensaje), `di` días que dura una reserva y motivos de salida y ajuste. */
export type Ajustes = { mt: "u" | "p" | "a"; m: number; pc: number; fr: string; h: string; am: boolean; ml: Correo[]; as: string; cu: string; di: number; ms: string[]; ma: string[] };

/** `u` usuario para entrar, `r` rol, `t` teléfono, `c` cargo, `f` foto, `h` nombres anteriores. */
export type Persona = { u: string; n: string; m: string; r: string; t: string; c: string; a: boolean; f?: string; h?: string[] };
/** `p`: operar, aprobar, maestros y configurar. `fx` = no se puede cambiar. */
export type Rol = { n: string; p: boolean[]; fx?: boolean };
export type SesionAbierta = { id: string; cel: boolean; t: string; s: string; mia: boolean };

export type Foto = {
  hoy: string;
  yo: { u: string; n: string; rol: string; permisos: Permiso[]; /** Nombres anteriores. */ antes: string[]; f?: string; /** Tiene que cambiar su clave temporal. */ tmp: boolean };
  /** Lo que solo ve cada uno en Mi cuenta. */
  cuenta: { m: string; t: string; c: string; ing: string; ses: SesionAbierta[] };
  /** Solo para quien puede configurar; para el resto van vacías. */
  personas: Persona[]; roles: Rol[];
  /** El correo diario de hoy ya salió. */
  correoHoy: boolean;
  cots: Cotizacion[];
  prods: Producto[];
  movs: Movimiento[];
  devs: Devolucion[];
  conteos: Conteo[];
  descartes: Descarte[];
  critico: Critico;
  bodegas: Bodega[];
  avisos: Aviso[];
  grupos: GrupoAvisos[];
  revisiones: Record<string, Revision>;
  cfg: Ajustes;
  serie: [string, number, number][];
  top: Record<string, number>;
  /** Nombres de las familias que llevan stock, en orden. */
  familias: string[];
  fams: Familia[]; subs: Subfamilia[];
  auditorias: Auditoria[]; marcas: Marcas;
  /** Quiénes pueden quedar a cargo de una bodega. */
  responsables: string[];
  /** Código del proveedor → código nuestro. */
  codigos: Record<string, string>;
  /** Preferencias de la campana guardadas en la base; null = las guarda el navegador. */
  pref: PrefAvisos | null;
  /** Fotos subidas: código → dirección. */
  fotos: Record<string, string>;
};
