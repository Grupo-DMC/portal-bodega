# Avance: la app igual a la demo

Cada vista se aprueba solo en producción: comparador a 1440, 1024, 768 y 390 (0 diferencias), recorridos paso a paso contra la demo
(`recorridos.mjs`), `probar-csp` y flujo de guardado. Todo junto: `node docs/demo/verificar.mjs <vista>`.

| Vista | Comparador | Recorridos | CSP | Commit | Pendiente |
|---|---|---|---|---|---|
| Marco y piezas comunes | 32/32 | incluidos en cada vista | 16/16 | `508290f` | – |
| Inicio | 24/24 | – | 12/12 | `508290f` | – |
| Movimientos | 20/20 | – | 10/10 | `508290f` | – |
| Despacho | 28/28 | 16/16 | 14/14 | `9d8cf92` | – |
| Cotizaciones aprobadas | 8/8 | 2/2 | 4/4 | `3c71e0d` (junto con Parciales) | – |
| Despachos parciales | 8/8 | 4/4 | 4/4 | `3c71e0d` | – |
| Entradas | 16/16 | 10/10 | 8/8 | `04974f3` | – |
| Revisión y Devoluciones | 16/16 | 16/16 | 8/8 | `a9a12b9` | – |
| Salida manual | 20/20 | 8/8 | 10/10 | `be35be7` | – |
| Inventario y ficha | 36/36 | 10/10 | 18/18 | `d20e1ad` | – |
| Reservas | 16/16 | 6/6 | 8/8 | `9657b7a` | – |
| Stock crítico | 12/12 | 6/6 | 6/6 | `7bb42dd` | – |
| Toma de inventario y conteo | 28/28 | 14/14 | 14/14 | `81a457b` | – |
| Productos y su formulario | 28/28 | 14/14 | 14/14 | `3be7547` | – |
| Familias y subfamilias | 24/24 | 10/10 | 12/12 | `5881e74` | – |
| Bodegas y Auditoría | 28/28 | 22/22 | 14/14 | `b569eb4` | – |
| Configuración | 52/52 | 23/23 | 26/26 | `f4cd3a3` | – |
| Mi cuenta | 12/12 | 6/6 | 6/6 | `7191cb8` | – |

**Cierre, todo junto en producción** (`verificar.mjs --todo`): comparador 408/408, recorridos 84/84 a 1440 y 83/83 a 390, CSP 204/204. Recorrido cruzado: `flujo.mjs`.

## Decisiones

- **Comparador:** solo `bypassCSP: true` en el contexto que abre la app. Nada más cambió.
- **Avisos «Maqueta»:** se quitan. Donde la demo decía «Maqueta: COT… quedaría cerrada con saldo», la app dice «COT… quedó cerrada con saldo».
- **Despacho:** la cotización basta; la guía no es obligatoria. Los servicios se dan por entregados al confirmar. Lo que va de más queda explicado en el movimiento.
- **Bajo 360 px** la demo se desborda en Despacho; `angosto.css` lo corrige sin tocar los anchos que se comparan.
- **Permisos:** los botones se ven como en la demo y el servidor rechaza la acción si el rol no puede, con el motivo en el aviso.
- **Más de dos bodegas:** al despachar, «la otra bodega» es la que tiene más stock entre las demás.
- **Entradas:** lo que llega a una bodega baja lo que venía en Tránsito. El código del proveedor que se asocia queda recordado para la próxima planilla.
- **Revisión:** al corregir, el stock cambia solo en la diferencia entre lo que se dijo antes y lo que se dice ahora.
- **Salida manual:** «Repetir una salida» sale de los movimientos reales, así que tras registrar una aparece primero (en la demo la lista es fija).
- **Foco:** al guardar o abrir algo, el foco va al elemento que sigue aunque tarde en aparecer; en algunos pasos la demo lo pierde.
- **Reservas:** descartar o volver a reservar pide el permiso Aprobar.
- **Stock crítico:** cambiar un mínimo pide el permiso Maestros; anotar y avisar, Operar. El correo va por `src/server/correo.ts`, simulado.
- **Producto inactivo:** no se puede elegir en nada nuevo, pero si le queda stock se sigue viendo en Inventario.
- **Menú del CSV a 390 px:** en la demo empuja la página hacia el lado; en la app la página no se mueve.
- **Conteos:** al contar se guarda lo que el sistema tenía en ese momento y al aprobar se suma la diferencia al stock de ahora. Si dejaría stock negativo, pide contar de nuevo.
- **Conteo en Tránsito:** la demo da por hecho que el sistema tiene 0; la app usa lo que de verdad viene en camino.
- **Conteo a medias:** lo escrito se guarda solo, sin botón, y queda para cualquiera que siga contando.
- **Aprobar un conteo** pide el permiso Aprobar.
- **Recorridos que guardan:** cada uno corre en un servidor recién levantado, porque la demo también parte de cero.
- **Bodegas:** al cambiar el nombre, los movimientos y devoluciones de esa bodega lo toman también. Una bodega creada y nunca usada se puede eliminar; si ya se usó, solo desactivar.
- **Bodegas:** siempre queda al menos una activa (la demo no lo impedía y dejaba sin dónde operar).
- **Auditoría:** lo marcado y las notas se guardan en el servidor, así se puede seguir después o desde otro equipo. Al cerrar, el servidor confirma que no falte ningún punto.
- **Configuración:** los cambios sin guardar son solo lo distinto de lo guardado, así dos personas en temas distintos no se pisan. Queda registrado quién, cuándo, el valor de antes y el nuevo.
- **Correo de stock bajo:** simulado, por `src/server/correo.ts`. «Una vez al día» sale a la hora elegida (`src/server/bodega/reloj.ts`); «Apenas pase», cuando una salida cruza el mínimo. «Enviarme una prueba» va solo a quien la pide.
- **Días de reserva:** se guardan y se validan, pero la fecha de vencimiento viene en cada cotización desde DMC Sistema; se usará cuando esa conexión exista.
- **Roles:** nadie puede dar, quitar ni tocar permisos que su propio rol no tiene, y siempre queda un administrador activo. La demo no lo impedía.
- **Nombres:** no se pueden repetir, porque el nombre firma cada movimiento. Al cambiarlo, lo hecho con el nombre anterior sigue siendo de esa persona.
- **Clave temporal:** quien entra con ella solo puede usar Mi cuenta hasta cambiarla; el servidor rechaza todo lo demás. El único texto que no está en la demo es ese aviso: «Entraste con una clave temporal. Cámbiala para seguir.»
- **Sesiones:** se registran en el servidor. Reiniciarlo obliga a entrar de nuevo. «Último ingreso» es el ingreso anterior al actual.
- **Páginas de Maestros y Configuración:** sin permiso, el servidor lleva al Inicio.
- **PDF de despacho y exportaciones antiguas:** no están en la demo; quedaron en `_ELIMINADOS/`.
- **Login:** es el diseño de `login-dmc.zip`, con la información de Bodega DMC. Se entra con usuario o correo; no con RUT, porque las personas no lo tienen registrado. «Mantener sesión» dura 30 días y se puede cerrar desde Mi cuenta. «¿Olvidaste tu contraseña?» avisa en la campana a quienes tienen el permiso Configurar, porque el correo todavía es simulado. Se prueba con `ingreso.mjs`.
