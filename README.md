# DMC Bodega

Sistema de control de inventario de **Comercializadora DMC S.P.A.**: stock por bodega, despachos por cotización aprobada, entradas (packing list y devoluciones), revisión de devoluciones, salida manual, reservas, stock crítico, kardex, toma de inventario, maestros y configuración.

La interfaz es idéntica a la demo aprobada, [`docs/demo/bodega-dmc.html`](docs/demo/bodega-dmc.html), y se compara con ella de forma automática (ver [Comparar con la demo](#comparar-con-la-demo)). Trabaja con datos **ficticios en memoria** por ahora. La capa de acceso a datos está aislada para conectarla a SQL Server sin tocar la interfaz.

> **Estado:** todas las pantallas de la demo funcionan, con la lógica y los permisos en el servidor. No apto para producción hasta completar la sección [Pendiente para producción](#pendiente-para-producción).

---

## Contenido

- [Stack](#stack)
- [Requisitos](#requisitos)
- [Inicio rápido](#inicio-rápido)
- [Variables de entorno](#variables-de-entorno)
- [Scripts](#scripts)
- [Usuarios demo y permisos](#usuarios-demo-y-permisos)
- [Pantallas](#pantallas)
- [Reglas de negocio](#reglas-de-negocio)
- [Arquitectura](#arquitectura)
- [Seguridad](#seguridad)
- [Diseño y accesibilidad](#diseño-y-accesibilidad)
- [Comparar con la demo](#comparar-con-la-demo)
- [Pasar a SQL Server](#pasar-a-sql-server)
- [Pendiente para producción](#pendiente-para-producción)
- [Control de versiones](#control-de-versiones)
- [Limitaciones conocidas](#limitaciones-conocidas)

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, `proxy.ts`) |
| UI | React 19 y las hojas de estilo de la demo. El login usa su propia hoja, `src/styles/acceso.css` |
| Lenguaje | TypeScript 5 (estricto) |
| Validación | Zod 4 |
| Base de datos | SQL Server con `mssql`, consultas parametrizadas y sin ORM |
| Tipografía | Outfit y Figtree (vía `next/font`, sin peticiones externas) |
| Pruebas | Playwright, pixelmatch y pngjs (comparación con la demo) |

## Requisitos

- Node.js ≥ 20.9 (recomendado LTS actual)
- npm ≥ 10

## Inicio rápido

```bash
npm install
cp .env.example .env.local       # en PowerShell: Copy-Item .env.example .env.local
# edite .env.local y defina SESSION_SECRET (≥ 32 caracteres), ver abajo
npm run dev                       # http://localhost:3000
```

Genere un secreto de sesión:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Compilación de producción local:

```bash
npm run build
npm run start                     # con la base; para ver la demo, SOLO_DEMO=1 y DEMO_PASSWORD
```

## Variables de entorno

Se leen de `.env.local` (nunca se versiona; ver [Control de versiones](#control-de-versiones)). La plantilla es `.env.example`.

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `SESSION_SECRET` | Sí | Clave HMAC para firmar la cookie de sesión (≥ 32 caracteres). |
| `DEMO_PASSWORD` | Solo en producción | Contraseña de los usuarios demo. Si falta en desarrollo se usa `dmc2026`; en producción la app **se niega a iniciar sesión** sin ella. |
| `DEMO_HOY` | No | Congela «hoy» (`AAAA-MM-DD`) para comparar con la demo. También agrega las sesiones de ejemplo. Vacía = fecha real de Santiago y solo sesiones reales. **No usar en producción.** |
| `NEXT_PUBLIC_SHOW_DEMO_USERS` | No | `1` muestra la etiqueta «Modo demostración» en el login (solo desarrollo). |
| `SOLO_DEMO` | No | `1` permite ejecutar la compilación con datos de ejemplo. Nunca en Vercel. |
| `DATA_SOURCE` | Sí | `mock` = datos de ejemplo en memoria. `mssql` = SQL Server. En producción, siempre `mssql`. |
| `DB_SCHEMA` · `DB_SERVER` · `DB_PORT` · `DB_NAME` · `DB_USER` · `DB_PASSWORD` | Con `mssql` | Conexión a SQL Server. El esquema es siempre `bodega`. |
| `DB_ENCRYPT` · `DB_TRUST_CERT` · `DB_CA_CERT` · `DB_TLS_SERVERNAME` · `DB_POOL_MAX` | No | Cifrado, certificado y conexiones. Ver `.env.example`. |
| `CRON_SECRET` | No | Protege `/api/tarea` (≥ 32 caracteres). Vacía, la app funciona, pero no sale el correo diario. |
| `RESEND_API_KEY` · `CORREO_DE` | No | Envío de correos. Sin ellas, quedan en la cola. |

En producción la app **no arranca** si falta una variable o queda alguna de la demo. `npm run verificar-env` lo revisa sin mostrar valores.

> Variables `NEXT_PUBLIC_*` quedan expuestas al navegador. **Nunca** ponga secretos en ellas.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con Turbopack. |
| `npm run build` | Compila para producción (también verifica tipos). |
| `npm run start` | Sirve la compilación con la base real: lee `.env.production`. |
| `npm run produccion` | Igual que `start`, pero ignora lo que diga `.env.local`. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run clave` | Pone una clave nueva a quien no puede entrar. |
| `npm run verificar-env` | Revisa `.env.production` sin mostrar valores. |
| `npm run sql` | Muestra qué migraciones faltan (necesita la carpeta `sql/`, que no se versiona). |
| `node docs/demo/verificar.mjs --todo` | Compila y compara todas las pantallas con la demo. |
| `node docs/demo/ingreso.mjs` | Prueba del login: errores, límites, sesión, clave olvidada y tamaños de pantalla. |
| `node docs/demo/flujo.mjs` | Recorrido cruzado sobre la compilación: stock, roles, sesiones y correo. |

## Usuarios demo y permisos

Contraseña: `dmc2026` si no define `DEMO_PASSWORD`.

| Usuario | Rol | Puede |
| --- | --- | --- |
| `avidal` | Administrador | Todo |
| `lperez` | Bodeguero | Operar |
| `gcoloma` | Ventas | Solo mirar |

Los roles son datos: se crean y editan en **Configuración → Personas y roles** combinando cuatro permisos (`src/lib/rbac.ts`). Administrador siempre puede todo.

| Permiso | Permite |
| --- | --- |
| `operar` | Despachar, ingresar, recibir y revisar devoluciones, sacar sin cotización y contar |
| `aprobar` | Aprobar conteos, cerrar cotizaciones con saldo y descartar reservas |
| `maestros` | Productos, familias, bodegas, mínimos y fotos |
| `config` | Todo Configuración, incluidas las personas y los roles |

- Cada acción valida el permiso **en el servidor**. Los botones se ven igual que en la demo; si el rol no puede, el aviso explica por qué.
- Nadie puede dar ni tocar permisos que su propio rol no tiene, y siempre queda un administrador activo.
- Una persona nueva recibe una **clave temporal** que se muestra una sola vez y que debe cambiar al entrar.

## Pantallas

| Grupo | Ruta | Descripción |
| --- | --- | --- |
| – | `/login` | Inicio de sesión, con usuario o correo, y solicitud de una clave nueva a los administradores. |
| – | `/` | Inicio: estantería, lo que falta y lo que está por hacer. |
| Operación | `/despacho` · `/despachar/[cot]` | Buscar una cotización y despacharla. |
| | `/cotizaciones` · `/parciales` | Cotizaciones aprobadas y las que tienen saldo. |
| | `/entradas` | Packing list (Excel, CSV o a mano) y devoluciones de clientes. |
| | `/revision` · `/devoluciones` | Revisar lo devuelto e historial. |
| | `/salida-manual` | Salidas sin cotización, con motivo. |
| Control | `/inventario` · `/ficha/[codigo]` | Stock por producto y bodega, y su ficha. |
| | `/reservas` · `/stock-critico` | Stock reservado y productos bajo el mínimo. |
| | `/movimientos` · `/movimientos/[codigo]` | Kardex, por día o en tabla. |
| | `/toma-inventario` · `/conteo/[id]` | Conteos, diferencias y aprobación. |
| Maestros | `/productos` · `/producto-nuevo` · `/producto-editar/[codigo]` | Catálogo. |
| | `/maestros/familias` | Familias y subfamilias. |
| | `/maestros/bodegas` · `/bodega/[codigo]` · `/bodega-nueva` · `/bodega-editar/[codigo]` · `/auditar/[codigo]` | Bodegas y su auditoría. |
| Sistema | `/configuracion/[tema]` | Colores, avisos, correo, reservas, motivos, personas y roles. |
| | `/mi-cuenta` | Datos, foto, contraseña, avisos y sesiones. |

Las direcciones anteriores al rediseño redirigen a las nuevas (`next.config.ts`). Las fotos se sirven por `/api/foto/[id]`, que exige sesión.

## Reglas de negocio

- **Stock nunca negativo**, tampoco con dos despachos a la vez. Se valida en el servidor; el esquema SQL lo refuerza con `CHECK`.
- **Despacho todo o nada:** si una línea supera el stock, no sale nada. La cotización basta; la guía no es obligatoria.
- **Cotizaciones vencidas:** no se despachan ni reservan stock. La fecha viene de cada cotización, desde DMC Sistema.
- **Conteos:** al aprobar se aplica la **diferencia** sobre el stock de ese momento, así lo que se movió mientras tanto no se pierde.
- **Devoluciones:** no suman stock hasta revisarlas. Al corregir una revisión, el stock cambia solo en la diferencia.
- **Familias:** mover o renombrar una subfamilia se lleva sus productos.
- **Productos, bodegas y personas** se desactivan y conservan su historial; lo inactivo no se puede elegir en nada nuevo.
- **Kardex:** cada cambio de stock deja un movimiento con saldo; quién lo hizo sale de la **sesión**, nunca del navegador.
- **Configuración:** cada cambio guarda quién, cuándo, el valor anterior y el nuevo.
- Fechas en ISO y zona horaria `America/Santiago`.

### Correo de stock bajo

Todo correo pasa por la interfaz de `src/server/correo.ts`. Hoy es **simulada**: escribe en el registro del servidor y no envía nada. «Una vez al día» lo dispara un reloj dentro del servidor (`src/server/bodega/reloj.ts`), que necesita un proceso siempre encendido; «Apenas pase», la salida que cruza el mínimo.

## Arquitectura

```
src/
  proxy.ts               CSP con nonce por petición y filtro de acceso (sin sesión → /login)
  instrumentation.ts     revisa las variables y arranca el reloj del correo diario
  app/
    (acceso)/            login, con sus propios estilos
    (bodega)/            una carpeta por pantalla, con los estilos de la demo
    api/foto/[id]/       fotos, con sesión
    api/salud · api/tarea   estado para el monitoreo y tarea programada
  actions/
    run.ts               sesión → permiso → Zod → lógica → foto nueva de los datos
    bodega.ts · auth.ts  todas las acciones
  server/
    auth.ts              sesiones registradas, scrypt, límite de intentos
    correo.ts            interfaz de correo: cola en la base, o simulada con la demo
    entorno.ts           revisión de las variables
    bodega/              reglas de negocio
      almacen.ts         los datos con que trabaja cada operación
      sql/               los lee de la base y guarda lo que cambió
      datos.ts           lo que recibe cada persona, según su rol
      semilla/           datos ficticios de la demo
    db/mssql.ts          conexión a SQL Server
  lib/bodega/            cálculos puros, los mismos en servidor y navegador
  components/bodega/     una por pantalla y las piezas comunes
docs/demo/               demo, inventario, avance y herramientas de comparación
```

- **Una sola fuente:** el servidor entrega los datos y cada pantalla calcula lo suyo con las mismas funciones de `lib/bodega`. Por eso Inicio, Inventario, Reservas, Movimientos, el menú y la campana siempre dicen lo mismo.
- **Decisiones de cada pantalla:** en [`docs/demo/avance.md`](docs/demo/avance.md).

## Seguridad

- **Autenticación:** contraseñas con `scrypt` + sal por usuario, comparación en tiempo constante (también si el usuario no existe), mensaje de error genérico.
- **Sesión:** cookie firmada con HMAC, `HttpOnly`, `SameSite=Lax`, `Secure` y prefijo `__Host-` en producción, dura hasta cerrar el navegador y 8 h como máximo, o 30 días con «Mantener sesión». Cada sesión se registra en el servidor: cerrarla, desactivar a la persona o cambiar la contraseña la invalida de inmediato, aunque alguien haya copiado la cookie. El rol se relee en cada petición.
- **Límite de intentos:** 5 fallos por IP+usuario y 20 por IP en 15 minutos (en la base).
- **Autorización en servidor:** páginas, acciones y rutas de API. Ocultar un botón nunca es el control.
- **Entrada:** todo pasa por Zod 4; cantidades enteras y longitudes máximas.
- **Cabeceras:** CSP con nonce (`script-src 'self' 'nonce-…' 'strict-dynamic'`), `X-Frame-Options: DENY`, `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy`, `COOP`. `Cache-Control: private, no-store`.
- **CSV:** con protección contra inyección de fórmulas de Excel.
- **Archivos:** se validan el tipo real y el tamaño en el servidor (fotos hasta 2 MB).
- **Errores:** los internos no se muestran al usuario.

Para reportar una vulnerabilidad, avise al responsable del proyecto en privado; no abra un issue público.

## Diseño y accesibilidad

- Los estilos salen de la demo sin cambios. No se agregan colores, textos ni pantallas que no estén en ella.
- De 320 a 1920 px sin desborde lateral.
- Foco visible y conservado al guardar, diálogos con `Escape`, avisos con `aria-live` y `prefers-reduced-motion`.

## Comparar con la demo

```bash
node docs/demo/verificar.mjs --todo          # todo: compila, compara, recorre y revisa la CSP
node docs/demo/verificar.mjs despacho        # una vista
node docs/demo/flujo.mjs                     # recorrido cruzado, después de compilar
```

- **Comparador:** cada estado a 1440, 1024, 768 y 390 px; exige 0 diferencias de estructura y texto.
- **Recorridos:** repiten los mismos pasos en la demo y en la app y comparan después de cada uno.
- **CSP:** sin bloqueos ni errores en la consola.
- **Flujo:** ingresar, despachar, devolver, revisar, contar y ajustar; permisos de los tres roles en el servidor; claves, sesiones y correo.

El resultado queda en `comparacion/` (no se versiona).

## Pasar a SQL Server

La app trabaja con la base cuando `DATA_SOURCE=mssql`. Los scripts y el diseño de la base no están en este repositorio, porque es público.

## Pendiente para producción

La guía de salida se guarda fuera del repositorio.

## Control de versiones

El repositorio versiona solo código y configuración reproducible. `.gitignore` excluye:

- **Secretos y entorno:** `.env`, `.env.*` (se conserva `.env.example`), claves y certificados.
- **Dependencias y build:** `node_modules/`, `.next/`, `out/`, `next-env.d.ts`, `*.tsbuildinfo`.
- **Cachés y logs:** `.cache/`, `*.log`, cobertura, volcados.
- **Herramientas locales:** `.impeccable/`, `.claude/settings.local.json`.
- **Datos locales:** `uploads/`, respaldos y bases de datos (`*.bak`, `*.mdf`, `*.sqlite`…).
- **Editor y sistema operativo:** `.idea/`, `.vscode/` (salvo configuración compartida), `.DS_Store`, `Thumbs.db`.

`.gitattributes` normaliza los saltos de línea a LF (sin avisos LF/CRLF en Windows). `package-lock.json` **sí** se versiona.

Primer commit:

```bash
git init -b main
git add .
git status          # revise: no debe aparecer .env ni node_modules
git commit -m "feat: réplica de Sys Bodega DMC con datos ficticios"
```

> Si alguna vez se subió un secreto por error, **rótelo** (cambie `SESSION_SECRET`/credenciales): borrarlo del último commit no lo elimina del historial.

## Limitaciones conocidas

- Al reiniciar el servidor se pierden los cambios y todos deben entrar de nuevo.
- Los días de reserva se guardan, pero hoy no cambian nada: la fecha de vencimiento viene en cada cotización.
- El responsive se verificó en Chromium, no en teléfonos reales.
- `pdf-lib`, `lucide-react` y Tailwind siguen instalados, pero ya no se usan. El comprobante PDF no está en la demo y quedó en `_ELIMINADOS/`.
