/**
 * Lo que puede hacer una persona sale de su rol, y los roles se editan en Configuración.
 * Se valida en el SERVIDOR (páginas y acciones); en la interfaz solo sirve para mostrar u ocultar.
 *  - operar:    despachar, ingresar, sacar, revisar devoluciones y contar
 *  - aprobar:   aprobar conteos y cerrar cotizaciones con saldo
 *  - maestros:  productos, familias y bodegas
 *  - config:    todo Configuración
 */
export type Permiso = "operar" | "aprobar" | "maestros" | "config";
export type Usuario = {
  username: string; nombre: string; email: string; rol: string; permisos: Permiso[];
  /** Nombres que tuvo antes: lo que hizo con ellos sigue siendo suyo. */
  antes: string[];
  /** Entró con una clave temporal: tiene que cambiarla antes de seguir. */
  tmp: boolean;
  /** Sesión abierta en el servidor. */
  sesion: string;
};
export const can = (u: Pick<Usuario, "permisos">, p: Permiso): boolean => u.permisos.includes(p);
