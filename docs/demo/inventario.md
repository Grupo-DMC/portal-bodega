# Inventario de la demo

Fuente: `bodega-dmc.html`. `partes/script.js` es su `<script>` sin cambios y `partes/cuerpo.html` su HTML
(sin el base64 del logo). Los números `L…` son líneas de `partes/script.js`. El `<style>` está, sin cambios, en
`src/styles/bodega.css`.

## Marco (L1-22, L425-466)
- Barra: logo → Inicio; menús Operación (`dd-op`), Control (`dd-ctl`), Maestros (`dd-mae`), enlace Configuración.
  Un solo desplegable abierto; se cierra al tocar fuera o cambiar de ruta. Celular: `.menu-toggle` alterna `.menu.open`.
- `aria-current` en el enlace activo y `.on` en su botón. Rutas de detalle marcan a su padre (`ALIAS`, L13);
  la ficha marca la pantalla desde donde se llegó.
- Título: `<h1 data-title | texto> — Bodega DMC`. Cada ruta parte arriba.
- Campana (`#nd`, dialog): Todo, Avisos, Mis cambios; grupos Hoy/Antes; número = avisos sin leer (máx. `9+`).
  Mis cambios nunca suman. Tocar uno lo marca leído y navega. Vacío: «Nada por aquí».
- Qué quiero ver (`#nv2`): 3 casillas (mis cambios, navegador, sonido) y Avisar/Mostrar/Ocultar por tipo.
  Volver descarta, Guardar persiste en `localStorage['dmc-bodega-notif']`, «Volver a lo recomendado».
  Permiso denegado: muestra `.nd-alerta` y desmarca.
- `NOTI()` (L463) agrega aviso propio. `NOTI.stock` (L465) avisa si una salida deja en cero o cruza el mínimo.
- Aviso `#toast`: 2,4 s.

## Piezas comunes
- **Semáforo** (L27-30): `lo` bajo mínimo, `ne` hasta el tope, `ok`. Tope por unidades, porcentaje o el mayor.
- **Foto** (L33-58): `PH` propia → `PIC` ilustrada → ícono de familia. Errores: «Ese archivo no es una imagen»,
  «La foto pesa más de 2 MB». Éxito: «Foto de X cambiada en todo el sistema».
- **Lista que filtra** (L60-78): `.cbx` sobre el select; en `body` (absolute) o en el `dialog` (fixed). Abre hacia
  arriba si quedan <240 px abajo y >300 arriba. Flechas, Enter, Escape, Tab; escribir sobre el select la abre con esa letra.
  Vacío: «Nada calza con “x”».
- **Paginador** (L80-92): 15 por lista; las filas fuera de página llevan `.pgx`. `nav.pgr` va después de la lista.
  Con >7 páginas usa «…». Buscar/filtrar vuelve a la 1. Selectores exactos en `CF` (L80).
- **Buscador** `qbar` (L182): etiquetas `.cq-c`, «Limpiar todo» con 2 o más, Escape cierra.
- **CSV** (L468-473): `Lo filtrado` deshabilitado si no hay filtros o da 0. BOM, `;`, CRLF, apóstrofo ante `= + - @`.
- **Camión** `truck` L100 · **pallet** `PAL` L248 · **cajón** `bin` L316, L380, L484 (tres variantes) · **rack** L688 · **caja 3D** L797.
- **Movimientos de un producto** `#mvd` L501 · **Documento** `#mdd` L644.
- Ventanas: Escape, clic fuera (solo si el mousedown fue fuera), foco devuelto, se cierran al cambiar de ruta.

## Despacho (L94-156)
- Elegir: 7 cotizaciones abiertas por vencimiento + «Salida sin cotización». Filtros mostrar/cliente/producto.
  Enter con un solo resultado entra. Si no es despachable: «COT20860 de … está vencida, no se puede despachar.»
- Cargar: paso 1/10/1000 según cotizado; origen por defecto la bodega con más stock; «Agregar N de Técnicos»;
  «Mandar más» en líneas completas; más de lo cotizado pide porqué; «Ojo: N reservados para otras cotizaciones».
- Resumen: Camión vacío / Queda parcial / Queda completa. Botón con `aria-disabled` que explica qué falta y enfoca.
- Confirmado: `.sent`, camión `.bye`, «Despacho confirmado», «Despachar otra». Cotización no encontrada.

## Cotizaciones (L158-179) y Parciales (L193-210)
- Dos grupos: Por despachar / Ya no se despachan. Filtros estado, cliente, ejecutivo, aprobación, reserva.
- Parciales: filtros cliente, ejecutivo, producto que falta, último despacho, reserva. Cerrar con saldo `#pad`:
  «Escribe el motivo para poder cerrarla.»

## Entradas (L212-301)
- Pestañas con flechas. Zona de arrastre, Elegir Excel, ejemplo, descargar ejemplo, a mano.
- Errores: >1 MB, extensión, sin columnas, sin productos, >2.000 filas, ilegible.
- Lector xlsx/csv propio (L221-231), sugerencia por tokens (L234), memoria de códigos `MEM`, Deshacer fila quitada.
- Datos: proveedor, packing list y factura obligatorios; cotización opcional con «Es de …» / «No existe esa cotización».
- Devolución: N° de cotización o despachadas recientes; errores por número vacío, inexistente, sin guías, sin despachos.
  Cantidad por línea, Todo, Devolver todo, producto fuera de la cotización, motivo (Otro exige detalle).

## Revisión e historial de devoluciones (L303-372)
- 4 estados, repartir cantidades, bodega, observación. Asociar cotización: sugerida, otra (avisa si es de otro cliente,
  «Asociar igual»), quitar. Corregir exige qué se corrige y compara antes/ahora.
- Historial con bitácora por persona y resultado; «Revisar ahora» / «Corregir» llevan a Revisión.

## Salida manual (L374-424)
- Motivos de Configuración; Otro exige detalle. Un documento basta; COT avisa a quién pertenece.
- Bodega de origen, bloque por producto con paso de caja, tope de stock, avisos «usa stock reservado» / «bajo el mínimo».
- Repetir una salida (3). Enter en el buscador = escáner. Barra fija en celular. Registrar otra.

## Inventario y ficha (L482-514; la ficha vigente es L827)
- Por familia u ordenado; filtros familia, subfamilia, estado, bodega, reservas. Datos en `INV.V`.
- Ficha: hero, foto, Dónde está, Reservado para, Medidas, curva e historial, Cambios en la ficha. Servicio e inactivo sin stock.

## Reservas (L517-557)
- `plan()` reparte el stock por vencimiento. Por producto (No alcanza / Alcanza) o por cotización.
- Estado (`#rvp`), Descartar (`#rvq`: buscador, todos, motivo), Descartadas con «Volver a reservar».

## Stock crítico (L559-592)
- Pedir = mínimo + reservado − hay − en camino. Pedir / Esperar / Vigilar. Historial con «Aquí bajó del mínimo».
- Anotar, cambiar mínimo (número, distinto, motivo), avisar por correo. Grupo «Ya no están críticos».

## Movimientos (L594-665)
- Semana navegable, día, por día o tabla, curva si hay un solo producto. Control de saldos (`ok/es/pv`, L600).
- Documento: dibujo, cambios, cotización, devoluciones, conteo, relacionados, notas, imprimir, marcar, ←/→.

## Toma de inventario (L667-785)
- Crear: bodega, qué (todo, familia, a mano, con problemas), hoy u otro día; avisa si otro conteo ya lo incluye.
- Contar: cajas + sueltas, No hay, Está igual (con stock a la vista), escáner, agregar no previstos, imprimir hoja.
- Revisar diferencias con motivo, contar de nuevo, aprobar, seguir contando.

## Productos (L787-886)
- Lista o con foto; filtros familia, subfamilia, estado, stock, ficha, orden. Desactivar `#prd` advierte stock/reservas/tránsito.
- Formulario único: errores de código, duplicado, nombre, familia, medidas incompletas. Resumen de cambios al editar.
  «Recuperé lo que llevabas» si se vuelve sin guardar.

## Familias (L888-…)
- Estantes y cajas; con productos primero, vacías e inactivas al final; animación al reordenar (260 ms).
- Caja (`#fmd`): elegir productos, mover, eliminar si vacía, desactivar, editar. Aviso de productos sin subfamilia.
- Crear/editar (`#fmg`): código automático desde el nombre, ícono (14), unicidad de nombre y código; mover una
  subfamilia avisa que sus productos también pasan. No se activa una subfamilia con la familia inactiva.
- Los íconos de familia (`DZ[nombre]`) se remapean al renombrar o cambiar ícono (L891, L953).

## Bodegas (L967-1082)
- Tarjeta dibujada con lo que tiene (tránsito = camión). Puntos por revisar y último conteo. Filtros estado, responsable, auditoría.
- Ficha: 15 productos y «Ver más» → Inventario filtrado; movimientos, quién la movió, conteos, auditorías, cambios.
- Desactivar: bloqueado si tiene stock o conteos abiertos. Eliminar solo una creada por el usuario.
- Auditoría automática `revisa()` (L987): saldos, stock contra movimiento, conteos, sin contar, devoluciones,
  salidas sin cotización / en camino. Marcar con nota, cerrar solo con todo revisado, imprimir.
- Formulario: nombre, código, uso, dirección con mapa, responsable, foto. «Recuperé lo que llevabas».
- `/bodega/ZZ`: «No existe la bodega ZZ.»

## Configuración (L1084-1231)
- Seis temas con índice; `/configuracion` muestra «semaforo» y en celular solo el índice (clase `en`).
- Borrador `D` contra guardado `CFG`: barra con número de cambios, Deshacer, Guardar. `err()` lleva al campo con error.
- Colores: unidades, porcentaje, los dos; recomienda «Usar los dos». Vista previa por producto.
- Avisos: destinatarios, frecuencia, hora, incluir amarillos. Texto: datos insertables, párrafo repetido por producto,
  tabla, datos inexistentes marcados, prueba y envío inmediato con varios productos.
- Reservas 1-365 días con calendario. Motivos (2 listas, máx. 30, «Otro» fijo en salidas).
- Personas y roles se aplican de inmediato: clave temporal visible una vez, activar/desactivar, rol con 4 permisos,
  Administrador fijo, eliminar rol sin personas. Aviso de quien tiene movimientos sin usuario.

## Mi cuenta (L1233-1279)
- Credencial con foto recortada a 320×320; datos con validación al salir del campo; teléfono +56 y 9 dígitos.
- Contraseña: 4 reglas y medidor; cambiarla cierra las otras sesiones. Avisos por correo y campana. Sesiones. Últimos 5 movimientos.

## Inicio (L1281-1325)
- Título según productos bajo el mínimo y si lo que viene alcanza. Avisos solo si hay.
- Rack: 7 columnas (5 si ≤700 px), hasta 14 productos, urgentes primero; elige el más urgente. Grúa `.lift` con translateX.
- Stock / Más despachados (`data-mode`). Listas de 5: por despachar, en camino, devoluciones, movimientos de hoy.
- Entradas y salidas: 7 o 30 días. Los números del menú se calculan (`MENUN`, L1322).

## Lo que en la demo es maqueta y en la app debe ocurrir
Despachar, ingresar, devolver, revisar, sacar, cerrar con saldo y ajustar conteos no cambian el stock en la demo.
Textos con «Maqueta»: L155, L209, L278, L299, L354-355, L422, L588, L746, L1211, L1221, L1262 y el botón Salir.

## Tensiones detectadas
- Los datos traen inconsistencias a propósito (saldos que no calzan, L600). No se corrigen: Inicio y Auditoría las muestran.
- Sesiones abiertas: la demo muestra dos ficticias («Chrome en Android», «Edge en Windows») y el comparador las exige,
  pero el requisito pide registrar sesiones reales.
- El «Último ingreso» de la credencial es fijo («Hoy, 08:12») y el comparador lo exige.
