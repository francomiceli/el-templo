// Módulo: tenant-manifest — clasificación canónica "¿esta ruta ve datos de UN
//                           gimnasio?" (v6.0, fase 171, ISO-01)
//
// POR QUÉ EXISTE ESTE ARCHIVO
// ---------------------------
// El aislamiento multi-tenant se construyó de abajo hacia arriba: la columna
// (fase 166/167), las uniques compuestas (168), los helpers de escritura (169)
// y el sentinel + lint (170). Falta el backstop de arriba: una ruta nueva que
// consulte una tabla gym-owned sin scope de gimnasio no la atrapa ninguna de
// esas capas si el autor simplemente no pensó en el tema.
//
// Este registro es la contrapartida por el eje "rutas" de lo que
// `src/db/tenant-tables.ts` es por el eje "tablas": una lista escrita a mano,
// versionada, que un gate cruza contra la realidad. El gate es
// `test/tenancy/iso-01-manifiesto.test.ts` y es fail-closed en las dos
// direcciones: una ruta registrada sin entrada acá deja la suite en rojo
// nombrándola, y una entrada que ya no corresponde a ninguna ruta registrada
// (typo, rename, ruta borrada) también.
//
// DE DÓNDE SALE LA LISTA
// ----------------------
// De un volcado one-shot del hook `onRoute` de Fastify sobre `buildApp()`,
// hecho una sola vez al construir la fase 171 (el seam es `BuildAppOptions` en
// `src/app.ts`).
//
// Volcado del 2026-07-29 sobre `feat/170-sentinel-lint`: 569 eventos `onRoute`,
// 199 de ellos `HEAD` sintéticos, **370 rutas** clasificadas acá — 221
// `tenant-scoped`, 141 `templo-module` (102 training, 35 marketing, 3
// onboarding, 1 gamification) y 8 `global`. 0 claves duplicadas, 0 `HEAD`
// huérfanos.
//
// 2026-07-30 — **372 rutas** (223 `tenant-scoped`): el merge de `origin/staging`
// para el tren a master trajo dos rutas de caja en efectivo escritas en paralelo
// a esta fase, el gate ISO-01 las nombró en CI y se clasificaron `tenant-scoped`
// (las dos ya llamaban `assertTenant`). Ver el docblock de `ENTRADAS_BASELINE`
// en `test/tenancy/iso-01-manifiesto.test.ts`.
//
// 2026-08-04 — **373 rutas** (224 `tenant-scoped`): `e1952606` agregó
// `POST /api/admin/members/:userId/referrals` (asignar referidor desde la ficha
// del alumno). Ese commit movió `ENTRADAS_BASELINE` a 373 en
// `test/tenancy/iso-01-manifiesto.test.ts` y agregó la entrada al registro de
// abajo, pero NO actualizó ESTE header ni el del `TENANT_MANIFEST`: los dos
// siguieron declarando 372 / 223. La fase 173 (plan 173-02) los sincroniza.
//
// LA UNIDAD GANADA, CONTABILIZADA (regla del doc 07 §6: un número pelado que se
// mueve está prohibido). +1 entra por `tenant-scoped` y por el TOTAL, y NADA
// más se mueve:
//
//   tenant-scoped  223 → 224   (+1, la ruta nueva)
//   templo-module  141 → 141   (sin cambio)
//   global           8 →   8   (sin cambio)
//   ─────────────────────────
//   TOTAL          372 → 373   (+1)
//
// Es una ruta NUEVA, no una recategorización: por eso se mueven el total y una
// sola categoría. (El caso del 2026-07-29 fue el opuesto — tres rutas cambiaron
// de etiqueta, se movieron dos categorías y el total no.)
//
// 2026-08-07 — **374 rutas** (225 `tenant-scoped`): el merge de `origin/staging`
// hacia esta fase trajo los aniversarios de permanencia con
// `GET /api/admin/anniversaries`, ya clasificada `tenant-scoped` en staging
// (commit `ced0fecf`, que también movió `ENTRADAS_BASELINE` a 374). Este header
// se sincroniza en el mismo merge. La unidad ganada, contabilizada:
//
//   tenant-scoped  224 → 225   (+1, la ruta nueva)
//   templo-module  141 → 141   (sin cambio)
//   global           8 →   8   (sin cambio)
//   ─────────────────────────
//   TOTAL          373 → 374   (+1)
//
// ⚠️ 374 son las ENTRADAS del registro, y una de las 8 `global` es `OPTIONS *`,
// el preflight de CORS, que no es una ruta de negocio. De ahí que un conteo de
// "rutas" que la excluya dé 373 y uno que la incluya dé 374. `ENTRADAS_BASELINE`
// cuenta ENTRADAS: es 374. Quien vuelva a medir esto: contá entradas del
// `Record`, no rutas conceptuales, o vas a "corregir" un número que estaba bien.
//
// NOTA: entre el 2026-08-07 y este bloque, otras fases sumaron rutas al
// registro sin actualizar ESTE header (el propio texto de arriba ya advierte
// que esto pasa — "el header quedó stale"). El baseline real vive en
// `ENTRADAS_BASELINE` (`iso-01-manifiesto.test.ts`), que estaba en 389 antes
// de este plan — no en 374. La cuenta de abajo parte de ESE número real, no
// del 374 stale de arriba (deuda preexistente, fuera de alcance de este plan).
//
// 2026-09-02 — **396 rutas** (246 `tenant-scoped`): plan 193-04 (Fase 193,
// Comunicaciones) agregó las 7 rutas admin de avisos bajo `/api/communications`
// — CRUD, "ver socios" (D-18) y número de ventas por país (D-20). Todas
// `tenant-scoped`, gateadas por `ADMIN_ROLES` (D-30). La unidad ganada:
//
//   tenant-scoped  239 → 246   (+7, las rutas nuevas)
//   templo-module  142 → 142   (sin cambio)
//   global           8 →   8   (sin cambio)
//   ─────────────────────────
//   TOTAL          389 → 396   (+7)
//
// 2026-09-02 — **400 rutas** (250 `tenant-scoped`): plan 193-05 (Fase 193,
// Comunicaciones) agregó las 4 rutas member-facing bajo `/api/communications/me`
// — "qué pop-up toca hoy" (D-07), registro de eventos (D-11), tarjetas del
// carrusel (D-15b) y config del socio con el número de ventas (D-20). Todas
// `tenant-scoped`; el `userId` sale SIEMPRE de `request.user.userId`, nunca de
// params/body (T-193-16). La unidad ganada:
//
//   tenant-scoped  246 → 250   (+4, las rutas nuevas)
//   templo-module  142 → 142   (sin cambio)
//   global           8 →   8   (sin cambio)
//   ─────────────────────────
//   TOTAL          396 → 400   (+4)
//
// 2026-09-02 — **405 rutas** (250 `tenant-scoped`): plan 193-07 (Fase 193,
// Comunicaciones) agregó las 5 rutas de avisos de TV bajo
// `/api/communications/tv` — CRUD admin (D-24) + lectura del activo por sede
// para el control del profe (D-29). Entidad APARTE de `avisos`. Única
// superficie `templo-module` de esta fase (D-23): gateada por
// `templo-training`, el mismo módulo que el resto del TV en vivo —
// `tvControlRoutes` sigue SIN `moduleScope`, fuera de alcance. La unidad
// ganada:
//
//   tenant-scoped  250 → 250   (sin cambio)
//   templo-module  142 → 147   (+5, las rutas nuevas)
//   global           8 →   8   (sin cambio)
//   ─────────────────────────
//   TOTAL          400 → 405   (+5)
//
// 2026-10-22 — **493 rutas**: Conquer v2 (fase 201, plan 10): Subir la
// progresión de arranque de un combo de Toro (`POST
// /api/members/conquer/combos/:comboKey/subir`). Es `templo-module`
// (`moduleScope` de `templo-training`).
//
//   tenant-scoped  sin cambio
//   templo-module  +1   (la ruta nueva)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          492 → 493   (+1)
//
// 2026-10-22 — **492 rutas**: Conquer v2 (fase 201, plan 09): tablero con
// semáforo (`GET /api/admin/conquer/members`) y estado de una alerta (`PATCH
// /api/admin/conquer/alerts/:id`) para owner/admin. Las 2 son `templo-module`
// (`moduleScope` de `templo-training`).
//
//   tenant-scoped  sin cambio
//   templo-module  +2   (las rutas nuevas)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          490 → 492   (+2)
//
// 2026-10-21 — **487 rutas**: Conquer v2 (fase 201, plan 07): Hoy
// (`GET /api/members/conquer/today`), guardado de la sesión (`PUT
// /api/members/conquer/sessions`) y cambio de progresión de un escalón (`PUT
// /api/members/conquer/steps/:exerciseId/:step`). Las 3 son `templo-module`
// (`moduleScope` de `templo-training`).
//
//   tenant-scoped  sin cambio
//   templo-module  +3   (las rutas nuevas)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          484 → 487   (+3)
//
// 2026-10-21 — **484 rutas**: Conquer v2 (fase 201, plan 06): alta
// (`POST /api/admin/conquer/members`) y edición (`PUT
// /api/admin/conquer/members/:userId`) del alumno por owner/admin. Las 2 son
// `templo-module` (`moduleScope` de `templo-training`).
//
//   tenant-scoped  sin cambio
//   templo-module  +2   (las rutas nuevas)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          482 → 484   (+2)
//
// 2026-10-21 — **482 rutas**: Conquer v2 (fase 201, plan 05): estado y pedido
// de desbloqueo del alumno (`GET /api/members/conquer/state`, `POST
// /api/members/conquer/unlock-request`) y lista + contador de pedidos para
// owner/admin (`GET /api/admin/conquer/requests`, `.../requests/count`). Las 4
// son `templo-module` (`moduleScope` de `templo-training`).
//
//   tenant-scoped  sin cambio
//   templo-module  +4   (las rutas nuevas)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          478 → 482   (+4)
//
// 2026-10-21 — **478 rutas**: la anatomía funcional (fase 200) agregó
// `GET /api/admin/anatomy` (vista de profe, ANATOMIA_STAFF_ROLES) y
// `GET /api/anatomy` (vista de alumno, cualquier autenticado). Las 2 son
// `templo-module` (`moduleScope` de `templo-training`). Entre 431 y 476 hubo
// altas que no actualizaron este header (ver el bloque de `ENTRADAS_BASELINE`
// en `iso-01-manifiesto.test.ts`), así que acá solo se contabiliza esta unidad:
//
//   tenant-scoped  sin cambio
//   templo-module  +2   (las rutas nuevas)
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          476 → 478   (+2)
//
// 2026-09-10 — **431 rutas**: "Planis", vista previa de la plani para el staff
// (reemplaza el PDF que se subía al Drive): `GET /api/admin/tv/preview/day` +
// `GET /api/admin/tv/preview/week`. Las 2 son `tenant-scoped` (gate
// TV_CONTROL_ROLES del plugin; sin `branchId`, la plani es una sola).
//
//   tenant-scoped  +2   (las rutas nuevas)
//   templo-module  sin cambio
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          429 → 431   (+2)
//
// 2026-09-08 — **429 rutas**: arqueo / cierre de caja del profe (brief de
// Nacho, opción A): `coach-load/caja-expected` + `coach-load/cash-count` (el
// profe), `cash-counts` ×3 (gestión: historial, esperado, alta) y
// `cash-registers/:id/change-fund` (fondo de cambio, admin/owner). Las 6 son
// `tenant-scoped` (assertTenant + enforceCajaScope / requireBranchAccess).
//
//   tenant-scoped  +6   (las rutas nuevas)
//   templo-module  sin cambio
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          423 → 429   (+6)
//
// 2026-09-07 — **418 rutas**: feedback de caja/cobros (Martín) agregó los
// retiros de caja (`/api/admin/finance/withdrawals` ×5: pending,
// responsibles, listado, detalle, alta) e `income-by-branch` (ingresos por
// sede y medio de pago para la pestaña Saldos). Las 6 son `tenant-scoped`:
// leen/escriben `financial_transactions` del gimnasio vía `assertTenant` y los
// guards de caja/fila del plugin. Entre 405 y 412 hubo altas que no
// actualizaron este header (ver el bloque de `ENTRADAS_BASELINE` en
// `iso-01-manifiesto.test.ts`), así que acá solo se contabiliza esta unidad:
//
//   tenant-scoped  +6   (las rutas nuevas)
//   templo-module  sin cambio
//   global         sin cambio
//   ─────────────────────────
//   TOTAL          412 → 418   (+6)
//
// Ese reparto es el APROBADO en el checkpoint del plan 171-06 (Franco,
// 2026-07-29). El volcado del plan 171-02 había propuesto 221 / 11 / 138; la
// única diferencia son las 3 rutas de `labs-inquiries`, que pasaron de `global`
// a `templo-marketing` por decisión de Franco (ver el veredicto del caso 3, en
// el bloque templo-marketing · app-landing). Por eso se movieron SOLO dos
// números —`global` 11 → 8 y `templo-module` 138 → 141— y `tenant-scoped` quedó
// en 221: las tres rutas salieron de `global`, no de la masa. El TOTAL tampoco
// se movió: una recategorización cambia la etiqueta, no la cantidad de rutas.
//
// Siguiendo D-16 de la fase 170: **no se commitea ningún
// regenerador**. Refrescar la lista con un script convertiría la clasificación
// en un trámite ("correr el script y commitear el diff") en vez de una decisión
// por ruta, que es exactamente lo que este archivo compra. Toda ruta nueva
// agrega su línea a mano, y esa edición ES la decisión consciente.
//
// POR QUÉ NO HAY COMODINES
// ------------------------
// D-01: entradas explícitas por ruta exacta (método + path), sin reglas por
// prefijo. Una regla comodín del estilo "todo `/api/admin/*` es tenant-scoped"
// clasificaría automáticamente rutas que todavía no existen, y con eso vaciaría
// el criterio 2 del ROADMAP de la fase 171 (una ruta nueva sin clasificar tiene
// que romper CI). Por eso el registro es un `Record` de clave exacta y no hay,
// en todo este archivo, ningún matching por prefijo.
//
// POR QUÉ EL MOTIVO ES OBLIGATORIO EN global
// ------------------------------------------
// D-02: `global` es la categoría peligrosa — es la que dice "esta ruta ve datos
// de todos los gimnasios y está bien". Sin motivo escrito, en un año nadie
// puede auditar si esa decisión fue deliberada o un descuido, y la categoría se
// vuelve la alfombra debajo de la cual barrer rutas que no se quiso pensar. Es
// el mismo espíritu de las exenciones `/* tenant-safe: <motivo> */` del lint de
// la 170 y de `TENANT_GLOBAL_UNIQUES` en `src/db/tenant-tables.ts`. El motivo
// se valida en runtime (`compararManifiesto` → `sinMotivo`): vacío o con un
// marcador de trabajo pendiente cuenta como ausente.
// Las `tenant-scoped` no llevan anotación: son el default masivo, y equivocarse
// hacia tenant-scoped sobra protección en vez de faltar.
//
// POR QUÉ templo-module SE ETIQUETA HOY
// -------------------------------------
// D-07: los features exclusivos de El Templo (SPOM, gladius, academy,
// tree-editor…) se marcan `templo-module` ya en esta fase aunque el enforcement
// `requireModule` llegue recién en la fase 176 — esa fase va a LEER esta
// etiqueta, no a re-decidirla. La decisión consciente se toma una sola vez, con
// revisión humana de la lista corta, y de paso las fases 172-175 no arrastran
// esas rutas a la batería de aislamiento sin necesidad. Toda entrada
// `templo-module` declara CUÁL módulo (`sinModulo` lo valida en runtime).
//
// QUÉ NO ES ESTE ARCHIVO
// ----------------------
// No es runtime de producción: nada en `src/` lo importa ni puede importarlo.
// Vive en `test/` a propósito, y por eso el lint de tenancy de la fase 170 —que
// solo mira `src/`— no lo analiza.
//
// Fase 176 Plan 05 (MOD-01): hasta acá, este archivo declaraba su propia lista
// `MODULOS_TEMPLO` — duplicada, sin exportar, y sin ninguna garantía de que
// coincidiera con la que el guard `requireModule` usa en runtime. Ahora
// IMPORTA `MODULE_NAMES` de `src/modules/shared/modules.ts`, la fuente única
// (176-01): un typo en el nombre de un módulo deja de ser posible, porque hay
// UN solo lugar del repo donde ese nombre se escribe. Precedente de `test/`
// importando de `src/` sin problema: `test/helpers.ts` importa
// `../src/modules/shared/tenant`. El único costo real es que `tsc` suelto
// sobre este archivo ahora arrastra el grafo de tipos de `modules.ts` (que no
// tiene dependencias propias, así que el costo es mínimo) — sigue sin
// necesitar MySQL ni ningún runtime de Fastify, que es la propiedad que de
// verdad importaba (`tsconfig.json` incluye solo `src/**`, así que CI no
// typechequea `test/` de todos modos; la validación de forma real corre en
// runtime, ver `iso-01-manifiesto.test.ts`).

import { MODULE_NAMES } from "../src/modules/shared/modules";

/** Las tres categorías posibles. No hay una cuarta, y agregarla es una decisión de diseño. */
const CATEGORIAS = ["tenant-scoped", "global", "templo-module"] as const;

/**
 * - `tenant-scoped`: la ruta lee o escribe datos de UN gimnasio. Es el default
 *   masivo y no lleva anotación.
 * - `global`: la ruta es genuinamente transversal a todos los gimnasios (o
 *   pre-scope: resuelve el tenant recién a partir de lo que encuentra). Lleva
 *   `motivo` obligatorio (D-02).
 * - `templo-module`: la ruta pertenece a un feature exclusivo de El Templo.
 *   Lleva `modulo` obligatorio (D-07).
 */
export type Categoria = (typeof CATEGORIAS)[number];

/**
 * Alias local de la fuente única (`src/modules/shared/modules.ts`, 176-01).
 * Do NOT re-declare esta lista: importa de acá, que a su vez importa de `src/`.
 * El nombre `MODULOS_TEMPLO` se conserva para no tocar el resto del archivo
 * (`MODULOS_VALIDOS` más abajo lo consume tal cual).
 */
const MODULOS_TEMPLO = MODULE_NAMES;

export type ModuloTemplo = (typeof MODULOS_TEMPLO)[number];

export interface EntradaManifiesto {
  categoria: Categoria;
  /**
   * D-02: OBLIGATORIO y no vacío cuando `categoria === "global"`. Oración
   * completa que nombra la causa concreta ("el webhook se procesa antes de
   * saber a qué gimnasio pertenece"), no una etiqueta ("es global"). Un
   * "TODO" o un "pendiente" cuentan como ausente.
   */
  motivo?: string;
  /**
   * D-07: OBLIGATORIO cuando `categoria === "templo-module"`. Es la etiqueta
   * que la fase 176 va a leer para exigir `requireModule` en la ruta.
   */
  modulo?: ModuloTemplo;
}

/**
 * El manifiesto. La clave es `` `${MÉTODO} ${url}` `` con la url tal cual la
 * reporta el hook `onRoute` (ya viene con el prefijo compuesto del plugin).
 *
 * **374 entradas**, una por ruta exacta (D-01). Orden: plataforma, auth, los
 * prefijos del API alfabéticamente, y al final los cuatro bloques `templo-*`.
 * Reparto: **225 `tenant-scoped` · 8 `global` · 141 `templo-module`**.
 *
 * Este número es el mismo `ENTRADAS_BASELINE` de
 * `test/tenancy/iso-01-manifiesto.test.ts`, que es el gate que lo hace cumplir.
 * Si acá dice un número y allá otro, el que manda es el gate — y el header
 * quedó stale, que es exactamente lo que pasó entre el `e1952606` y el plan
 * 173-02 (ver el bloque "2026-08-04" del header del archivo).
 *
 * La clasificación está APROBADA por el dueño del producto: Franco revisó las
 * dos listas peligrosas (`global` entera y las fronteras de `templo-module`) y
 * los 14 grupos dudosos uno por uno en el checkpoint del plan 171-06, el
 * 2026-07-29 (D-03 / D-04). Cada grupo que estuvo en duda lleva arriba un
 * comentario que arranca con `D-04 veredicto:` con la decisión y su fuente: la
 * duda existió, y su resolución es información que se conserva. No queda
 * ninguna duda abierta.
 *
 * El único override sobre la recomendación del plan 171-02 fue el de las tres
 * rutas de `labs-inquiries`, que pasaron de `global` a `templo-marketing` (bajó
 * `global` de 11 a 8 y subió `templo-module` de 138 a 141; `tenant-scoped` no se
 * movió). Está registrado en `171-CLASIFICACION.md`, sección C caso 3, con el
 * motivo textual de Franco.
 *
 * El precedente de "el registro existe con el motivo al lado" es
 * `TENANT_GLOBAL_UNIQUES` de `src/db/tenant-tables.ts`: la única forma de
 * eximir algo es escribir por qué.
 */
export const TENANT_MANIFEST: Record<string, EntradaManifiesto> = {
  // ── plataforma ────────────────────────────────────────────────────────────
  "GET /health": {
    categoria: "global",
    motivo:
      "Liveness probe del proceso: devuelve un objeto fijo y no consulta ninguna tabla, así que no hay datos de ningún gimnasio que aislar.",
  },
  "OPTIONS *": {
    categoria: "global",
    motivo:
      "Preflight CORS que registra @fastify/cors: responde cabeceras y termina, sin ejecutar una sola línea de lógica de negocio ni tocar la base.",
  },

  // ── auth ──────────────────────────────────────────────────────────────────
  "POST /api/auth/login": {
    categoria: "global",
    motivo:
      "Resuelve la identidad ANTES de conocer el gimnasio: busca por el email pelado y el tenant sale de la fila encontrada, no al revés.",
  },
  "POST /api/auth/refresh": {
    categoria: "global",
    motivo:
      "Mismo lookup pre-scope que el login pero sobre el hash del refresh token: el tenant se deriva de la fila del token, que se encuentra sin ningún scope.",
  },
  "POST /api/auth/logout": {
    categoria: "global",
    motivo:
      "Invalida el refresh token del portador y no lee ni escribe una sola fila de datos de un gimnasio.",
  },
  // Olvidé mi contraseña por código de 6 dígitos (2026-09-15). Las dos son el
  // MISMO caso que /login: públicas, sin sesión ni selector de gimnasio, buscan
  // por el email pelado (cross-tenant a propósito, .limit(1), misma deuda de
  // la fase 168) y el tenant sale de la fila encontrada. Todo write posterior
  // (código hasheado, contraseña nueva) va con tenantWhere derivado de esa fila.
  "POST /api/auth/forgot-password": {
    categoria: "global",
    motivo:
      "Mismo lookup pre-scope que el login: busca por el email pelado y el tenant sale de la fila encontrada. Escribe el código hasheado en esa fila con tenantWhere derivado de ella.",
  },
  "POST /api/auth/reset-password": {
    categoria: "global",
    motivo:
      "Mismo lookup pre-scope que el login: busca por el email pelado y el tenant sale de la fila encontrada. La contraseña nueva se escribe en esa fila con tenantWhere derivado de ella.",
  },
  // D-04 veredicto (caso 1): confirmada `tenant-scoped`. Es pública y sin sesión
  // como sus tres hermanas `global`, pero CREA una fila gym-owned, y eso manda.
  // Hoy cae en el DEFAULT 1 de la columna porque auth no es tenant-aware hasta la
  // fase 175 (ADO-06). Aprobado por Franco en el checkpoint del plan 171-06,
  // 2026-07-29.
  "POST /api/auth/register": { categoria: "tenant-scoped" },
  // D-04 veredicto (caso 2): confirmadas `tenant-scoped`. Son self-scoped por el
  // token del portador; que cuelguen de /api/auth —global en sus otras rutas— es
  // una frontera de prefijo, no un argumento. Sin conflicto documental. Aprobado
  // por Franco en el checkpoint del plan 171-06, 2026-07-29. Nota de exactitud:
  // las dos últimas se registran como POST, no como PATCH/DELETE que anotaba el
  // RESEARCH — el volcado del app real es la única fuente válida de la clave.
  "GET /api/auth/me": { categoria: "tenant-scoped" },
  "POST /api/auth/me/change-password": { categoria: "tenant-scoped" },
  "POST /api/auth/me/delete-account": { categoria: "tenant-scoped" },
  // SPEC "Empezá acá" B (2026-09-24): mismo criterio que sus 2 hermanas de
  // arriba — self-scoped por el token del portador, userId sale SIEMPRE de
  // request.user.
  "POST /api/auth/me/intro-stories": { categoria: "tenant-scoped" },
  "PUT /api/auth/me/address": { categoria: "tenant-scoped" },

  // ── /api/admin/analytics ──────────────────────────────────────────────────
  "GET /api/admin/analytics": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/advanced-finance": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/attendance": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/attendance/checkin-adoption": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/analytics/attendance/unique-members": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/analytics/churn": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/churned-members": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/churned-members/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/analytics/class-ratings": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/community/numbers": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/community/people": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/engagement": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/especiales": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/especiales/export": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/financial": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/frequency": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/funnel": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/ltv": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/member-flows": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/members": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/renewal": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/retention": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/ticket": { categoria: "tenant-scoped" },
  "GET /api/admin/analytics/trial-funnel": { categoria: "tenant-scoped" },

  // ── /api/admin/anniversaries ──────────────────────────────────────────────
  // Cartelera de aniversarios de permanencia: lee alumnos de UNA sede (branchId
  // + requireBranchAccess). Datos de un solo gimnasio → tenant-scoped.
  "GET /api/admin/anniversaries": { categoria: "tenant-scoped" },
  // ── /api/admin/attendance ─────────────────────────────────────────────────
  "DELETE /api/admin/attendance/:attendanceId": { categoria: "tenant-scoped" },
  "GET /api/admin/attendance/member/:userId": { categoria: "tenant-scoped" },
  "GET /api/admin/attendance/slot/:scheduleId/:date": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/attendance/force": { categoria: "tenant-scoped" },
  // Fase 222 (plan 02): textos de los accionables del profe, por gimnasio (D-13).
  "GET /api/admin/attendance/accionables/texts": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/attendance/accionables/texts/:groupKey": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/admin/attendance/accionables/texts/:groupKey": {
    categoria: "tenant-scoped",
  },
  // 2026-12-07: título del bloque de alumnos sin grupo ("Sin novedades"), por gimnasio.
  "PUT /api/admin/attendance/accionables/rest-title": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/admin/attendance/accionables/rest-title": {
    categoria: "tenant-scoped",
  },
  // Fase 222 (plan 03): preferencia "Ocultar viñetas" del profe (D-18).
  "PUT /api/admin/attendance/accionables/preference": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/attendance/slot/:scheduleId/:date/check-in": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/coach ──────────────────────────────────────────────────────
  "GET /api/admin/coach/outstanding-balances": { categoria: "tenant-scoped" },

  // ── /api/admin/finance ────────────────────────────────────────────────────
  "GET /api/admin/finance/cash-registers": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/cash-registers/balances": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/cash-registers/balances/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/coach-load/autocompletar/:userId": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/coach-load/bank-accounts": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/coach-load/caja-efectivo": {
    categoria: "tenant-scoped",
  },
  // Arqueo del profe (2026-09-08): esperado en el cajón + registro del conteo.
  "GET /api/admin/finance/coach-load/caja-expected": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/coach-load/cash-count": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/coach-load/mis-cargas": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/cost-centers": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/cost-centers/all": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/movements-history": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/movements-history/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/pending-tray": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/pending-tray/export": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/transactions": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/transactions/export": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/transactions/pending-misc/:memberId": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/transactions/summary": { categoria: "tenant-scoped" },
  "PATCH /api/admin/finance/cash-registers/:id": { categoria: "tenant-scoped" },
  "PATCH /api/admin/finance/cost-centers/:id": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/cash-registers": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/cash-registers/:id/close": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/cash-registers/:id/reactivate": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/cash-registers/efectivo": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/cash-registers/treasury": {
    categoria: "tenant-scoped",
  },
  // Fase 208-04: arqueo de apertura de Central/Tesoro (owner-only).
  "POST /api/admin/finance/cash-registers/:id/opening-count": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/coach-load/alta": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/coach-load/misc": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/coach-load/pay-plan": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/cost-centers": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/cost-centers/:id/deactivate": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/cost-centers/:id/reactivate": {
    categoria: "tenant-scoped",
  },
  // Egresos (fase 209): gastos del gimnasio vía assertTenant; país del scope.
  "GET /api/admin/finance/expense-records": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/expense-records/:id": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/expense-records/form-options": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/expense-records/result": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/expense-records/result/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/expense-records/summary": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/expense-records/summary/detail": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/expense-records/summary/export": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/finance/expense-records/:id": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/expense-records": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/expense-records/:id/void": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/expense-records/:id/payments": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/expense-records/:id/payments/:paymentId/void": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/expenses": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/expenses/:id/void": { categoria: "tenant-scoped" },
  // Retiros de caja (feedback 2026-09-07): todas leen/escriben el ledger del
  // gimnasio vía assertTenant + enforceCajaScope/enforceRowScope.
  "GET /api/admin/finance/withdrawals": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/withdrawals/:id": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/withdrawals/destinations": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/withdrawals/pending": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/withdrawals/responsibles": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/withdrawals": { categoria: "tenant-scoped" },
  // Arqueos (2026-09-08): historial, esperado, alta (gestión) y fondo de cambio.
  "GET /api/admin/finance/cash-counts": { categoria: "tenant-scoped" },
  "GET /api/admin/finance/cash-counts/expected": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/cash-counts": { categoria: "tenant-scoped" },
  "PATCH /api/admin/finance/cash-registers/:id/change-fund": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/finance/transactions/income-by-branch": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/movements": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/movements/:id/void": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/transactions": { categoria: "tenant-scoped" },
  "POST /api/admin/finance/transactions/:id/correct": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/transactions/:id/observe": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/transactions/:id/validate": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/finance/transactions/:id/void": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/improvement-proposals ──────────────────────────────────────
  "GET /api/admin/improvement-proposals": { categoria: "tenant-scoped" },
  "GET /api/admin/improvement-proposals/export": { categoria: "tenant-scoped" },

  // ── /api/admin/leads ──────────────────────────────────────────────────────
  "PATCH /api/admin/leads/:userId": { categoria: "tenant-scoped" },
  // Sella trial_followup_started_at del lead (inicia el seguimiento de una SP de
  // app). Opera sobre users con tenantWhere + gate de sede por canAccessBranch.
  "POST /api/admin/leads/:userId/start-followup": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/members ────────────────────────────────────────────────────
  "DELETE /api/admin/members/:userId": { categoria: "tenant-scoped" },
  "DELETE /api/admin/members/:userId/notes/:noteId": {
    categoria: "tenant-scoped",
  },
  // Revoca el vínculo de partner del socio (fase 179 plan 09, D-14): void en
  // cascada de las comisiones `pending`. tenant-scoped, ver el par POST más
  // abajo (mismo motivo).
  "DELETE /api/admin/members/:userId/partner-referral": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/admin/members/:userId/profile-photo": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/members": { categoria: "tenant-scoped" },
  "GET /api/admin/members/:userId": { categoria: "tenant-scoped" },
  "GET /api/admin/members/:userId/financial-history": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/members/:userId/notes": { categoria: "tenant-scoped" },
  "GET /api/admin/members/:userId/outstanding-concepts": {
    categoria: "tenant-scoped",
  },
  // Vínculo de partner de la ficha del alumno (fase 179 plan 14, D-15):
  // lectura, mismo motivo que el par POST/DELETE de más abajo.
  "GET /api/admin/members/:userId/partner-referral": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/members/:userId/referrals": { categoria: "tenant-scoped" },
  "GET /api/admin/members/:userId/session-levels": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/members/branches": { categoria: "tenant-scoped" },
  "GET /api/admin/members/profile-photos": { categoria: "tenant-scoped" },
  "GET /api/admin/members/check-dni": { categoria: "tenant-scoped" },
  "GET /api/admin/members/check-duplicates": { categoria: "tenant-scoped" },
  "GET /api/admin/members/export": { categoria: "tenant-scoped" },
  "GET /api/admin/members/export-sepa": { categoria: "tenant-scoped" },
  "GET /api/admin/members/search": { categoria: "tenant-scoped" },
  "POST /api/admin/members": { categoria: "tenant-scoped" },
  "POST /api/admin/members/:userId/convert-to-trial": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/:userId/notes": { categoria: "tenant-scoped" },
  // Atribución retroactiva de referidor (fase 173). tenant-scoped: escribe en
  // `referrals`, que es gym-owned — el INSERT toma el gimnasio de
  // `assertTenant(request.scope)`, nunca del body.
  "POST /api/admin/members/:userId/referrals": { categoria: "tenant-scoped" },
  // Fase 194-12 (D-16/D-04): canal asistido de invitaciones. tenant-scoped:
  // escriben en `invitations`/`subscriptions`/`users` (gym-owned); el gimnasio
  // sale de `assertTenant(request.scope)` y el invitado (`:userId`) y el
  // invitador (`inviterId`) se validan en el gimnasio y el scope de país del
  // staff — uno ajeno es indistinguible de uno inexistente (404).
  "POST /api/admin/members/:userId/invitations": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/:userId/invitations/:invitationId/void": {
    categoria: "tenant-scoped",
  },
  // Asignación retroactiva de partner (fase 179 plan 09, D-15). tenant-scoped:
  // escribe en `partner_referrals`/`partner_commissions`, gym-owned — el
  // gimnasio sale de `assertTenant(request.scope, …)`, nunca del body. Caso
  // normal de D-02.
  "POST /api/admin/members/:userId/partner-referral": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/:userId/photo/upload-url": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/:userId/profile-photo/approve": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/:userId/profile-photo/reject": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/members/trial": { categoria: "tenant-scoped" },
  "PUT /api/admin/members/:userId": { categoria: "tenant-scoped" },
  "PUT /api/admin/members/:userId/notes/:noteId": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/members/:userId/password": { categoria: "tenant-scoped" },
  // Fase 204 (D-20/D-26): card Wellhub y acceso a la app. Leen
  // users/attendance/bookings/wellhub_bookings con tenantWhere (cada tabla unida).
  "GET /api/admin/members/:userId/wellhub": { categoria: "tenant-scoped" },
  "POST /api/admin/members/:userId/app-access": { categoria: "tenant-scoped" },
  // Fase 204 D-21: unir duplicado Wellhub; escribe users/bookings/attendance/wellhub_bookings/member_notes/audit_log con tenantWhere
  "POST /api/admin/members/:userId/wellhub-merge": {
    categoria: "tenant-scoped",
  },

  // ── Oficina (fase 205, prefijo admin/office) ──────────────────────────────
  // Fase 205 (Oficina): central de temas de gestión (owner/admin/gestion). Las 8
  // tenant-scoped: leen/escriben `office_topics`/`office_topic_events`/
  // `office_topic_reads`/`office_mentions` (gym-owned, módulo strict) y leen
  // `users`/`branches` del gimnasio — el tenant sale SIEMPRE de
  // `assertTenant(request.scope, …)`, nunca del body/query. Un tema de otro
  // gimnasio da 404, igual que uno inexistente. Las 2 de `auto-topics/settings`
  // (avisos automáticos, 0321) leen/escriben `office_auto_topic_mutes` y leen
  // `branches` del gimnasio, con el mismo origen del tenant.
  "GET /api/admin/office/topics": { categoria: "tenant-scoped" },
  "POST /api/admin/office/topics": { categoria: "tenant-scoped" },
  "GET /api/admin/office/topics/:id": { categoria: "tenant-scoped" },
  "PATCH /api/admin/office/topics/:id": { categoria: "tenant-scoped" },
  "POST /api/admin/office/topics/:id/comments": { categoria: "tenant-scoped" },
  "POST /api/admin/office/topics/:id/seen": { categoria: "tenant-scoped" },
  "GET /api/admin/office/badge": { categoria: "tenant-scoped" },
  "GET /api/admin/office/staff": { categoria: "tenant-scoped" },
  "GET /api/admin/office/auto-topics/settings": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/office/auto-topics/settings/:detector": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/ratings ────────────────────────────────────────────────────
  // D-04 veredicto (caso 6): confirmadas `tenant-scoped` (core). "Rating de clase"
  // suena a feature Templo, pero `coach_ratings` es tabla core y la usa cualquier
  // gimnasio que tenga coaches; el doc 04 §2.1 no lista `ratings` en ningún
  // módulo. Aprobado por Franco en el checkpoint del plan 171-06, 2026-07-29
  // (idem /api/members/ratings más abajo, caso 7).
  "GET /api/admin/ratings": { categoria: "tenant-scoped" },
  "GET /api/admin/ratings/coaches": { categoria: "tenant-scoped" },
  "GET /api/admin/ratings/roster": { categoria: "tenant-scoped" },
  "GET /api/admin/ratings/roster/coach-today": { categoria: "tenant-scoped" },
  "POST /api/admin/ratings/roster": { categoria: "tenant-scoped" },

  // ── /api/admin/referral-partners ──────────────────────────────────────────
  // Fase 179 (D-20): CRUD de partners de comercio/marca. tenant-scoped: lee/
  // escribe en `referral_partners`, que es gym-owned — el gimnasio sale de
  // `assertTenant(request.scope)` en las 4 rutas, nunca del body.
  "GET /api/admin/referral-partners": { categoria: "tenant-scoped" },
  "GET /api/admin/referral-partners/:id": { categoria: "tenant-scoped" },
  "POST /api/admin/referral-partners": { categoria: "tenant-scoped" },
  "PATCH /api/admin/referral-partners/:id": { categoria: "tenant-scoped" },
  // Fase 179 plan 10 (D-08 reescrita/D-16/D-20): liquidación batch de
  // comisiones y los dos reportes de negocio. Las 3 tenant-scoped: leen/
  // escriben `partner_referrals`/`partner_commissions`, gym-owned, y el
  // gimnasio sale de `assertTenant(request.scope)`, nunca del body.
  "GET /api/admin/referral-partners/conversions": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/referral-partners/benefits-without-conversion": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/referral-partners/:id/settle": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/referrals ──────────────────────────────────────────────────
  "GET /api/admin/referrals/ab-results": { categoria: "tenant-scoped" },
  "GET /api/admin/referrals/code-lookup": { categoria: "tenant-scoped" },
  // Fase 194-20 (D-19 / D-18): reporte del programa de Invitaciones y bandeja de
  // leads de invitación. Leen `invitations`, `referral_credits`, `subscriptions`,
  // `users` y `attendance` (gym-owned) con `tenantWhere` en cada tabla; el gate del reporte
  // es gestion/admin/owner (como ab-results) y el de la bandeja, desde el seguimiento de
  // invitados, es gestion/admin_sede/admin/owner (ver más abajo).
  "GET /api/admin/referrals/invitations/report": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/referrals/invitations": { categoria: "tenant-scoped" },
  // Seguimiento de invitados (la bandeja pasa a ser una lista de seguimiento como
  // Renovaciones): `pending-count` (aviso rojo), `PATCH .../followup` (escribe
  // `renewal_followups` sobre la sub de accesos de la invitación, `audit_log` y, en la misma
  // transacción, `users.lead_status`) y `POST .../notes` (`member_notes`). Las tres
  // resuelven el gimnasio con `assertTenant(request.scope, …)`, llevan `tenantWhere` /
  // `tenantValues` en cada tabla y responden 404 igual que un inexistente ante una
  // invitación de otro gimnasio. Gate: gestion/admin_sede/admin/owner (admin_sede acotado
  // a sus sedes), no el de los reportes agregados.
  "GET /api/admin/referrals/invitations/pending-count": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/referrals/invitations/:invitationId/followup": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/referrals/invitations/:invitationId/notes": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/renewals ───────────────────────────────────────────────────
  // Módulo de Renovaciones (brief Nacho, 2026-09-24): pantalla operativa de
  // seguimiento de vencimientos, reemplaza el Excel semanal. Las 6
  // tenant-scoped: leen/escriben `renewal_followups`/`renewal_reasons`
  // (gym-owned, módulo strict) y `subscriptions`/`member_notes` del gimnasio
  // — el tenant sale SIEMPRE de `assertTenant(request.scope, …)`, nunca del
  // body/query. Sin `/templates`: el negocio manda WhatsApp desde su CRM
  // (Kommo), no desde el admin — el listado expone `phoneE164` para ese
  // copy/paste en vez de plantillas server-side.
  "GET /api/admin/renewals": { categoria: "tenant-scoped" },
  // 2026-11-12: el mismo listado como XLSX (reusa `listRenewals`, mismo
  // `assertTenant` y mismo recorte por sede).
  "GET /api/admin/renewals/export": { categoria: "tenant-scoped" },
  "PATCH /api/admin/renewals/:subscriptionId": { categoria: "tenant-scoped" },
  "POST /api/admin/renewals/:subscriptionId/notes": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/renewals/reasons": { categoria: "tenant-scoped" },
  "POST /api/admin/renewals/reasons": { categoria: "tenant-scoped" },
  "PATCH /api/admin/renewals/reasons/:id": { categoria: "tenant-scoped" },

  // ── /api/admin/weekly-board ───────────────────────────────────────────────
  // Tablero semanal de gerencia (fase 206). Las 2 tenant-scoped: leen/escriben
  // `weekly_board_snapshots`/`weekly_board_leads` (gym-owned, módulo strict) y
  // las fuentes del gimnasio (cobros, deuda, suscripciones, pruebas). El tenant
  // sale SIEMPRE de `assertTenant(request.scope, …)`, nunca del body/query.
  "GET /api/admin/weekly-board": { categoria: "tenant-scoped" },
  "PUT /api/admin/weekly-board/leads": { categoria: "tenant-scoped" },

  // ── /api/admin/reports ────────────────────────────────────────────────────
  // Fase 195 (plan 10): origen de altas (owner/admin), `tenant-scoped`.
  "GET /api/admin/reports/attribution": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/attribution/search-console": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/access": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/access/export": { categoria: "tenant-scoped" },
  // Fase 204 D-16: reporte Wellhub por sede y mes; lee attendance/bookings/wellhub_*/subscriptions/users con tenantWhere
  "GET /api/admin/reports/wellhub": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/charges": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/charges/export": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/expired-members": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/expiring": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/expiring/export": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/inactive": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/inactive/export": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/inactive/pending-count": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/reports/inactive/:userId/followup": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/reports/inactive/:userId/notes": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/multibranch-reassignment-preview": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/multibranch-reassignments": {
    categoria: "tenant-scoped",
  },
  // 2026-11-13: el mismo histórico como XLSX (reusa `getMultibranchReassignments`:
  // mismos gates, mismo `assertTenant` y mismo candado de país).
  "GET /api/admin/reports/multibranch-reassignments/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/outstanding-balances": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/outstanding-balances/export": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/trial-conversion": { categoria: "tenant-scoped" },
  "GET /api/admin/reports/trial-sessions": { categoria: "tenant-scoped" },
  // Contador de la "pelotita": SP de app pendientes de seguimiento en el país
  // del usuario. Reusa getTrialSessionsReport (mismo ctx + country-scope).
  "GET /api/admin/reports/trial-sessions/app-pending-count": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/trial-sessions/export": {
    categoria: "tenant-scoped",
  },
  // Cadencia de mensajes en Sesiones de Prueba (brief Nacho, 2026-09-26).
  "PATCH /api/admin/reports/trial-sessions/:bookingId/followup": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/reports/trial-sessions/shifts": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/reports/trial-sessions/shifts/:branchId": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/reports/outstanding-balances/:balanceId/management": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/scheduling ─────────────────────────────────────────────────
  "DELETE /api/admin/scheduling/bookings/:bookingId": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/admin/scheduling/holidays/:holidayId": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/admin/scheduling/schedules/:scheduleId/cancel-date/:date": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/scheduling/activities": { categoria: "tenant-scoped" },
  "GET /api/admin/scheduling/class-label-descriptions": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/scheduling/holidays": { categoria: "tenant-scoped" },
  "GET /api/admin/scheduling/schedules/:scheduleId/deletion-preview": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/scheduling/schedules/:scheduleId/detail": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/scheduling/schedules/:scheduleId/next-available": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/scheduling/schedules/weekly": { categoria: "tenant-scoped" },
  "GET /api/admin/scheduling/trials": { categoria: "tenant-scoped" },
  "GET /api/admin/scheduling/trials/eligible": { categoria: "tenant-scoped" },
  "PATCH /api/admin/scheduling/schedules/:scheduleId/activity": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/scheduling/schedules/:scheduleId/coach": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/scheduling/schedules/:scheduleId/time": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/scheduling/activities": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/bookings": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/holidays": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/schedules": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/schedules/:scheduleId/cancel-date": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/scheduling/schedules/:scheduleId/delete-from-date": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/scheduling/schedules/seed": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/trials": { categoria: "tenant-scoped" },
  "POST /api/admin/scheduling/trials/:bookingId/reschedule": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/scheduling/activities/:activityId": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/scheduling/class-label-descriptions": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/scheduling/schedules/:scheduleId/toggle": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/settings ───────────────────────────────────────────────────
  "GET /api/admin/settings/pricing/card-surcharge": {
    categoria: "tenant-scoped",
  },
  // Fase 194 (D-10c): parámetros del programa de Invitaciones en `tenant_settings`.
  "GET /api/admin/settings/invitations": { categoria: "tenant-scoped" },
  "GET /api/admin/settings/pricing/zero-price": { categoria: "tenant-scoped" },
  "PUT /api/admin/settings/pricing/card-surcharge": {
    categoria: "tenant-scoped",
  },
  "PUT /api/admin/settings/invitations": { categoria: "tenant-scoped" },
  "PUT /api/admin/settings/pricing/zero-price": { categoria: "tenant-scoped" },
  // Fase 179-12 (D-20): `system_settings` es una de las 4 `TENANT_EXEMPT_TABLES`
  // (src/db/tenant-tables.ts) — config global heredada SIN tenant_id, a
  // diferencia de las claves de pricing de arriba (etiquetadas tenant-scoped
  // por precedente de fase 154/156, no reabierto acá). Las URLs de tienda son
  // un valor único de instalación (una sola app El Templo en las stores, no
  // una por gimnasio), así que la clasificación correcta según la propia
  // definición de este archivo es `global`.
  "GET /api/admin/settings/store-urls": {
    categoria: "global",
    motivo:
      "Lee `system_settings` (TENANT_EXEMPT_TABLES): las URLs de Play/App Store son un valor único de instalación, no por gimnasio — no hay tenant que aislar.",
  },
  "PUT /api/admin/settings/store-urls": {
    categoria: "global",
    motivo:
      "Escribe `system_settings` (TENANT_EXEMPT_TABLES): mismo motivo que el GET hermano — valor único de instalación, gateado owner-only server-side.",
  },

  // ── /api/admin/sponsors (fase 199, patrocinadores) ───────────────────────
  // `sponsor_brands` es la quinta de las `TENANT_EXEMPT_TABLES`: catálogo de
  // patrocinadores de la PLATAFORMA sin `tenant_id` (D-18). Un plugin con un
  // único guard `isTemploPlatformAdmin` (owner/admin del tenant El Templo,
  // D-26) cubre las 7 rutas.
  "GET /api/admin/sponsors": {
    categoria: "global",
    motivo:
      "Lee `sponsor_brands` (TENANT_EXEMPT_TABLES): catálogo de patrocinadores de la PLATAFORMA sin tenant_id (D-18), gateado server-side a owner/admin del tenant El Templo con `isTemploPlatformAdmin`. Las métricas por marca del listado se leen con `tenantWhere` sobre `sponsor_views`.",
  },
  "POST /api/admin/sponsors": {
    categoria: "global",
    motivo:
      "Escribe `sponsor_brands` (TENANT_EXEMPT_TABLES): catálogo de patrocinadores de la PLATAFORMA sin tenant_id (D-18), gateado server-side a owner/admin del tenant El Templo con `isTemploPlatformAdmin`. El partner vinculado se valida con `tenantWhere` sobre `referral_partners`.",
  },
  "PUT /api/admin/sponsors/:id": {
    categoria: "global",
    motivo:
      "Edita una fila de `sponsor_brands` (TENANT_EXEMPT_TABLES): catálogo de patrocinadores de la PLATAFORMA sin tenant_id (D-18), gateado server-side a owner/admin del tenant El Templo con `isTemploPlatformAdmin`. El partner vinculado se valida con `tenantWhere` sobre `referral_partners`.",
  },
  "DELETE /api/admin/sponsors/:id": {
    categoria: "global",
    motivo:
      "Borra una fila de `sponsor_brands` (TENANT_EXEMPT_TABLES): catálogo de patrocinadores de la PLATAFORMA sin tenant_id (D-18), gateado server-side a owner/admin del tenant El Templo con `isTemploPlatformAdmin`. Las vistas de los socios caen por ON DELETE CASCADE.",
  },
  "GET /api/admin/sponsors/settings": {
    categoria: "global",
    motivo:
      "Lee `system_settings` (TENANT_EXEMPT_TABLES): el límite de patrocinadores activos por país es configuración de plataforma (D-24), un valor único de instalación, gateado a admins de El Templo.",
  },
  "PUT /api/admin/sponsors/settings": {
    categoria: "global",
    motivo:
      "Escribe `system_settings` (TENANT_EXEMPT_TABLES): el límite de patrocinadores activos por país es configuración de plataforma (D-24), un valor único de instalación, gateado a admins de El Templo.",
  },
  "POST /api/admin/sponsors/logo-upload-url": {
    categoria: "global",
    motivo:
      "Genera una URL prefirmada de R2 bajo `sponsors/logos/` sin leer ni escribir datos de ningún gimnasio: el logo pertenece a una marca de plataforma (D-19), gateado a admins de El Templo.",
  },

  // ── /api/admin/staff-attendance ───────────────────────────────────────────
  "GET /api/admin/staff-attendance/me": { categoria: "tenant-scoped" },
  "POST /api/admin/staff-attendance/check-in": { categoria: "tenant-scoped" },
  "POST /api/admin/staff-attendance/check-out": { categoria: "tenant-scoped" },
  "GET /api/admin/staff-attendance/shifts": { categoria: "tenant-scoped" },
  // 2026-10-08: tablero de jornadas (owner/admin), sedes del alcance del actor.
  "GET /api/admin/staff-attendance/dashboard": { categoria: "tenant-scoped" },
  // 2026-10-08: cierre forzado de una jornada abierta (owner/admin).
  "POST /api/admin/staff-attendance/shifts/:id/force-checkout": {
    categoria: "tenant-scoped",
  },

  // ── /api/admin/subscriptions ──────────────────────────────────────────────
  "GET /api/admin/subscriptions/members/:userId/class-usage": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/members/:userId/subscription": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/members/:userId/subscription/assign-proration-preview":
    { categoria: "tenant-scoped" },
  "GET /api/admin/subscriptions/members/:userId/subscription/change-plan-preview":
    { categoria: "tenant-scoped" },
  "GET /api/admin/subscriptions/members/:userId/subscription/history": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/members/:userId/subscription/pricing-preview": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/members/:userId/subscription/renewal-preview": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/members/:userId/subscriptions": {
    categoria: "tenant-scoped",
  },
  "GET /api/admin/subscriptions/plans": { categoria: "tenant-scoped" },
  "GET /api/admin/subscriptions/plans/:planId": { categoria: "tenant-scoped" },
  "GET /api/admin/subscriptions/promo-plans": { categoria: "tenant-scoped" },
  "GET /api/admin/subscriptions/subscriptions/:subscriptionId/schedule-changes":
    { categoria: "tenant-scoped" },
  "PATCH /api/admin/subscriptions/plans/:planId/deactivate": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/subscriptions/promo-plans/:promoId": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/subscriptions/promo-plans/:promoId/deactivate": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/subscriptions/subscriptions/:subscriptionId/schedules": {
    categoria: "tenant-scoped",
  },
  "PATCH /api/admin/subscriptions/subscriptions/:subscriptionId/start-date": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/bulk-migrate": { categoria: "tenant-scoped" },
  "POST /api/admin/subscriptions/members/:userId/subscription/assign": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/members/:userId/subscription/cancel": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/members/:userId/subscription/change-plan": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/members/:userId/subscription/pause": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/members/:userId/subscription/renew": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/members/:userId/subscription/resume": {
    categoria: "tenant-scoped",
  },
  "POST /api/admin/subscriptions/plans": { categoria: "tenant-scoped" },
  "POST /api/admin/subscriptions/promo-plans": { categoria: "tenant-scoped" },
  "POST /api/admin/subscriptions/subscriptions/:subscriptionId/compensate-days":
    { categoria: "tenant-scoped" },
  "PUT /api/admin/subscriptions/plans/:planId": { categoria: "tenant-scoped" },

  // ── /api/admin/tv ─────────────────────────────────────────────────────────
  // TV sin emparejamiento por código (2026-08-12): la pantalla TV pasó a ser una
  // vista del admin AUTENTICADA, así que se borraron el pairing (`/pair/claim`) y
  // el panel de dispositivos (`/devices`, `/devices/:id/revoke`). `/control/screen`
  // es la proyección TV-facing por sede que reemplaza al viejo device poll.
  // 2026-09-07: sedes para la sección TV (rol `tv` no entra al plugin de socios).
  "GET /api/admin/tv/branches": { categoria: "tenant-scoped" },
  "GET /api/admin/tv/control/context": { categoria: "tenant-scoped" },
  "GET /api/admin/tv/control/screen": { categoria: "tenant-scoped" },
  // Planis (2026-09): vista previa de la plani (incluye `pending_review`)
  // para el staff; misma plani para todas las sedes, gate = TV_CONTROL_ROLES.
  "GET /api/admin/tv/preview/day": { categoria: "tenant-scoped" },
  "GET /api/admin/tv/preview/week": { categoria: "tenant-scoped" },
  "POST /api/admin/tv/control/end-class": { categoria: "tenant-scoped" },
  "POST /api/admin/tv/control/state": { categoria: "tenant-scoped" },

  // ── /api/admin/users ──────────────────────────────────────────────────────
  "GET /api/admin/users": { categoria: "tenant-scoped" },
  "PATCH /api/admin/users/:userId/status": { categoria: "tenant-scoped" },
  "POST /api/admin/users": { categoria: "tenant-scoped" },
  "PUT /api/admin/users/:userId": { categoria: "tenant-scoped" },

  // ── /api/app ──────────────────────────────────────────────────────────────
  // El prefijo entero vive en templo-marketing (app-landing), más abajo: no se
  // parte. Ver el veredicto del caso 3 del checkpoint 171-06.

  // ── /api/campaigns ────────────────────────────────────────────────────────
  "GET /api/campaigns/admin": { categoria: "tenant-scoped" },
  "GET /api/campaigns/admin/:id/funnel": { categoria: "tenant-scoped" },
  "GET /api/campaigns/admin/eligible-count": { categoria: "tenant-scoped" },
  "GET /api/campaigns/admin/sender": { categoria: "tenant-scoped" },
  "POST /api/campaigns/admin": { categoria: "tenant-scoped" },
  "POST /api/campaigns/admin/:id/send": { categoria: "tenant-scoped" },
  "POST /api/campaigns/admin/:id/test": { categoria: "tenant-scoped" },
  // D-04 veredicto (caso 5 — el segundo conflicto de docs): confirmadas
  // `tenant-scoped`, NO `global`. Son públicas y se resuelven por token, que es el
  // perfil típico de una `global`, pero la decisión Q5 del doc 06 §8 hizo la
  // supresión de unsubscribes POR TENANT (`uq (tenant_id, email)`): marcarlas
  // `global` contradiría esa decisión y dejaría Q5 sin backstop en la fase 175.
  // Aprobado por Franco en el checkpoint del plan 171-06, 2026-07-29, con una
  // salvedad textual que es material de PLANNING de la fase 175 y no cambia la
  // clasificación de hoy: "queda por verificar si campaigns está realmente
  // preparado para que cada tenant lo use (armando su propia campaña con su
  // propio mail saliente, etc.) — es material de la fase 175 (adopción)".
  //
  // Fase 180 Plan 06 (D-01/D-02): `POST /exchange` es pública por el MISMO
  // motivo — se resuelve por token, sin `request.scope` — así que sigue el
  // precedente de arriba: `tenant-scoped`, NO `global`. El tenant sale de
  // `campaign_sends` (T-180-23), nunca del payload del token.
  "GET /api/campaigns/track/click": { categoria: "tenant-scoped" },
  "GET /api/campaigns/track/open": { categoria: "tenant-scoped" },
  "GET /api/campaigns/unsubscribe": { categoria: "tenant-scoped" },
  "POST /api/campaigns/exchange": { categoria: "tenant-scoped" },

  // ── /api/communications ───────────────────────────────────────────────────
  // Fase 193 Plan 04 (COM-01/COM-02, D-12..D-20): CRUD admin de avisos +
  // métricas "ver socios" + número de ventas por país. Core para todos los
  // tenants (D-23) — NO envuelto en `moduleScope` (a diferencia de las rutas
  // de avisos de TV, plan 07, gateadas por `templo-training`).
  "DELETE /api/communications/admin/avisos/:id": { categoria: "tenant-scoped" },
  "GET /api/communications/admin/avisos": { categoria: "tenant-scoped" },
  "GET /api/communications/admin/avisos/:id/clickers": {
    categoria: "tenant-scoped",
  },
  "GET /api/communications/admin/sales-number": { categoria: "tenant-scoped" },
  "POST /api/communications/admin/avisos": { categoria: "tenant-scoped" },
  "POST /api/communications/admin/avisos/restore-system": {
    categoria: "tenant-scoped",
  },
  "PUT /api/communications/admin/avisos/:id": { categoria: "tenant-scoped" },
  "PUT /api/communications/admin/sales-number": { categoria: "tenant-scoped" },
  // Fase 193 Plan 05 (COM-02/COM-03, D-06/D-07/D-11/D-15b/D-20): 4 rutas
  // member-facing — "qué pop-up toca hoy", registro de eventos, tarjetas del
  // carrusel y config del socio (número de ventas). El `userId` sale SIEMPRE
  // de `request.user.userId` (T-193-16, mismo criterio que `/coverage`).
  "GET /api/communications/me/prompt": { categoria: "tenant-scoped" },
  "POST /api/communications/me/avisos/:id/event": {
    categoria: "tenant-scoped",
  },
  "GET /api/communications/me/tarjetas": { categoria: "tenant-scoped" },
  "GET /api/communications/me/config": { categoria: "tenant-scoped" },
  // Novedades en Mi Templo (2026-10-14, mig 0275): CRUD admin (ADMIN_ROLES) +
  // feed y eventos del socio. Entidad APARTE de `avisos`. Core, sin
  // `moduleScope`. El `userId` sale SIEMPRE de `request.user.userId`.
  "DELETE /api/communications/admin/novedades/:id": {
    categoria: "tenant-scoped",
  },
  "GET /api/communications/admin/novedades": { categoria: "tenant-scoped" },
  "POST /api/communications/admin/novedades": { categoria: "tenant-scoped" },
  "PUT /api/communications/admin/novedades/:id": {
    categoria: "tenant-scoped",
  },
  "GET /api/communications/me/novedades": { categoria: "tenant-scoped" },
  "POST /api/communications/me/novedades/:id/event": {
    categoria: "tenant-scoped",
  },

  // ── encuentros del admin ──────────────────────────────────────────────────
  // Fase 219 (plan 04, EVT-01/EVT-04): calendario y alta de encuentros de
  // gerencia. Leen owner, admin y admin_sede (acotado a sus sedes); escriben
  // owner y admin. Core, sin `moduleScope`. `assertTenant` + `tenantWhere` /
  // `tenantValues` en el servicio; `createdBy` sale de `request.user.userId`.
  "GET /api/admin/encuentros": { categoria: "tenant-scoped" },
  "GET /api/admin/encuentros/schedules": { categoria: "tenant-scoped" },
  "GET /api/admin/encuentros/:id": { categoria: "tenant-scoped" },
  "POST /api/admin/encuentros": { categoria: "tenant-scoped" },
  "POST /api/admin/encuentros/cover-upload-url": {
    categoria: "tenant-scoped",
  },
  // Fase 219 (plan 07, EVT-01/EVT-02/EVT-05): editar, cancelar y sumar fechas
  // (solo owner y admin) y ver anotados (también admin_sede de sus sedes).
  "PATCH /api/admin/encuentros/:id": { categoria: "tenant-scoped" },
  "POST /api/admin/encuentros/:id/cancel": { categoria: "tenant-scoped" },
  "POST /api/admin/encuentros/:id/dates": { categoria: "tenant-scoped" },
  "GET /api/admin/encuentros/:id/attendees": { categoria: "tenant-scoped" },
  // Hotfix 2026-12-03 (mig 0374): borradores del asistente de alta. `assertTenant`
  // + `tenantWhere`/`tenantValues` en `drafts-service.ts`; solo owner y admin.
  "GET /api/admin/encuentros/borradores": { categoria: "tenant-scoped" },
  "POST /api/admin/encuentros/borradores": { categoria: "tenant-scoped" },
  "GET /api/admin/encuentros/borradores/:id": { categoria: "tenant-scoped" },
  "PUT /api/admin/encuentros/borradores/:id": { categoria: "tenant-scoped" },
  "DELETE /api/admin/encuentros/borradores/:id": {
    categoria: "tenant-scoped",
  },

  // ── encuentros del alumno ─────────────────────────────────────────────────
  // Fase 219 (plan 05, EVT-02/EVT-05): el alumno se anota ("Asisto", con lista
  // de espera si la pide) y se da de baja. Core, sin `moduleScope` (el Aura se
  // acredita solo si `templo-gamification` está prendido, adentro del servicio).
  // `userId` SIEMPRE de `request.user`; `assertTenant` + `tenantWhere` /
  // `tenantValues` en el servicio.
  // Fase 219 (plan 06, EVT-03/EVT-06): el próximo encuentro, la página y quiénes
  // van. Solo lectura; la visibilidad (218) y el 404 indistinguible viven en el
  // servicio, con `assertTenant` + `tenantWhere` en cada tabla.
  // Fase 221 (plan 08, D-24): `POST /seen` marca que el alumno entró a Ágora y
  // `GET /unseen-count` dice cuántos encuentros nuevos de su país no vio.
  // `userId` del token, sin nombres ni fotos; `assertTenant` + `tenantWhere` /
  // `tenantValues` en `agora-seen.ts`.
  "GET /api/members/encuentros/next": { categoria: "tenant-scoped" },
  "GET /api/members/encuentros/unseen-count": { categoria: "tenant-scoped" },
  "POST /api/members/encuentros/seen": { categoria: "tenant-scoped" },
  // Fase 221 (plan 09, D-25): los últimos encuentros que ya pasaron, con cuántos
  // fueron o se anotaron. Solo números. `assertTenant` + `tenantWhere` en
  // `agora-past.ts`.
  "GET /api/members/encuentros/past": { categoria: "tenant-scoped" },
  // Fase 221 (plan 11, D-21): la lista de próximos de Ágora, con el mismo
  // encuentro que `GET /:id`. `assertTenant` + `tenantWhere` en
  // `member-read-service.ts` y `agora-seen.ts`.
  "GET /api/members/encuentros/upcoming": { categoria: "tenant-scoped" },
  "GET /api/members/encuentros/:id": { categoria: "tenant-scoped" },
  "GET /api/members/encuentros/:id/attendees": { categoria: "tenant-scoped" },
  "POST /api/members/encuentros/:id/attend": { categoria: "tenant-scoped" },
  "DELETE /api/members/encuentros/:id/attend": { categoria: "tenant-scoped" },

  // Fase 222.1 (DP-13): El comienzo. assertTenant + tenantWhere en comienzo/service.ts.
  "GET /api/members/comienzo/state": { categoria: "tenant-scoped" },
  "POST /api/members/comienzo/sections/:section/read": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/comienzo/close": { categoria: "tenant-scoped" },

  // Fase 228: Tu camino. assertTenant + tenantWhere/tenantValues en camino/service.ts y events-service.ts.
  "GET /api/members/camino/state": { categoria: "tenant-scoped" },
  "POST /api/members/camino/steps/:step/complete": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/camino/steps/:step/skip": { categoria: "tenant-scoped" },
  "POST /api/members/camino/splash/shown": { categoria: "tenant-scoped" },
  "POST /api/members/camino/events": { categoria: "tenant-scoped" },
  // Fase 228 (plan 26): catálogo de El método. assertTenant + tenantWhere en camino/catalog-service.ts.
  "GET /api/members/camino/catalog": { categoria: "tenant-scoped" },

  // Fase 223 (plan 06): la función de compartir del alumno. assertTenant +
  // tenantWhere en share/service.ts.
  "GET /api/members/share/context": { categoria: "tenant-scoped" },
  "POST /api/members/share/events": { categoria: "tenant-scoped" },

  // Fase 225 (plan 02): el resumen del año del alumno. assertTenant + tenantWhere en
  // share/year-summary.ts.
  "GET /api/members/share/year": { categoria: "tenant-scoped" },

  // Fase 227 (D-09): la última semana y el último mes cerrados. assertTenant + tenantWhere en
  // share/period-summary.ts.
  "GET /api/members/share/period": { categoria: "tenant-scoped" },

  // Fase 226 (plan 06): las hazañas del alumno. assertTenant + tenantWhere en
  // share/achievement-summary.ts.
  "GET /api/members/share/achievements": { categoria: "tenant-scoped" },

  // ── /api/communications/tv ────────────────────────────────────────────────
  // Fase 193 Plan 07 (COM-04, D-24/D-29): CRUD admin de avisos de TV + lectura
  // del activo por sede para el control del profe. Entidad APARTE de
  // `avisos` (arriba). Única superficie de Comunicaciones gateada por módulo
  // (D-23): `templo-training`, el mismo que gatea el resto del TV en vivo —
  // `tvControlRoutes` (`/api/admin/tv/*`, arriba) queda sin `moduleScope` a
  // propósito, fuera de alcance de este plan.
  "DELETE /api/communications/tv/admin/tv-avisos/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/communications/tv/admin/tv-avisos": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/communications/tv/control/tv-aviso-activo": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/communications/tv/admin/tv-avisos": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/communications/tv/admin/tv-avisos/image-upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/communications/tv/admin/tv-avisos/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── /api/members/attendance ───────────────────────────────────────────────
  "GET /api/members/attendance/history": { categoria: "tenant-scoped" },
  "POST /api/members/attendance/check-in": { categoria: "tenant-scoped" },

  // ── /api/members/profile-photo (fase 214, foto propia del alumno) ─────────
  "POST /api/members/profile-photo/upload-url": { categoria: "tenant-scoped" },
  "POST /api/members/profile-photo/confirm": { categoria: "tenant-scoped" },
  "DELETE /api/members/profile-photo": { categoria: "tenant-scoped" },
  "DELETE /api/members/profile-photo/ficha": { categoria: "tenant-scoped" },
  "POST /api/members/profile-photos/:photoId/report": {
    categoria: "tenant-scoped",
  },

  // ── /api/members/improvement-proposals ────────────────────────────────────
  "GET /api/members/improvement-proposals/prompt-status": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/improvement-proposals": { categoria: "tenant-scoped" },

  // ── /api/members/ratings ──────────────────────────────────────────────────
  // D-04 veredicto (caso 7): confirmadas `tenant-scoped` (core). Misma duda que
  // /api/admin/ratings y misma razón: `coach_ratings` es tabla core. Aprobado por
  // Franco en el checkpoint del plan 171-06, 2026-07-29.
  "GET /api/members/ratings/pending": { categoria: "tenant-scoped" },
  "POST /api/members/ratings": { categoria: "tenant-scoped" },

  // ── /api/members/referrals ────────────────────────────────────────────────
  "GET /api/members/referrals": { categoria: "tenant-scoped" },
  "POST /api/members/referrals/cta-click": { categoria: "tenant-scoped" },
  // Fase 194-10 (D-06): activación de invitaciones del socio. `users` es tabla
  // strict: el ctx sale de la fila del socio autenticado (`attachCountryScope`),
  // el invitado es SIEMPRE el token y el invitador sale del `code` del mismo
  // gimnasio.
  "GET /api/members/referrals/invitations/eligibility": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/referrals/invitations/activate": {
    categoria: "tenant-scoped",
  },
  // Fase 224 (D-11): anota la llegada por un alumno sin cupo o sin membresía.
  // El invitado es el token, el ctx sale de su fila (`attachCountryScope`).
  "POST /api/members/referrals/invitations/fallback": {
    categoria: "tenant-scoped",
  },

  // ── /api/members/scheduling ───────────────────────────────────────────────
  "DELETE /api/members/scheduling/bookings/:bookingId": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/scheduling/bonus-usage": { categoria: "tenant-scoped" },
  "GET /api/members/scheduling/branches": { categoria: "tenant-scoped" },
  "GET /api/members/scheduling/my-bookings": { categoria: "tenant-scoped" },
  // Fase 179-08 (D-06): elegibilidad de la semana de regalo de partner — lee
  // partner_referrals + subscriptions del socio.
  "GET /api/members/scheduling/partner-benefit": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/scheduling/trial-eligibility": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/scheduling/weekly": { categoria: "tenant-scoped" },
  "POST /api/members/scheduling/cancel-trial": { categoria: "tenant-scoped" },
  "POST /api/members/scheduling/reserve": { categoria: "tenant-scoped" },
  // Fase 179-08 (D-05/D-06): activa la semana de regalo (subscriptions) y
  // consume el beneficio (partner_referrals) en el mismo request.
  "POST /api/members/scheduling/reserve-partner-week": {
    categoria: "tenant-scoped",
  },
  // 2026-09-29 (yoga de Moreno): clase de prueba gratis de un pase especial —
  // asigna el pase de $0 (subscriptions) y reserva el turno (bookings) en un
  // request, tenant desde `assertTenant`.
  "POST /api/members/scheduling/especial-trial": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/scheduling/reserve-trial": { categoria: "tenant-scoped" },
  // Fase 214 (D-05, D-06): preferencia de visibilidad en la lista de anotados y
  // aviso visto. Upsert en member_profiles (strict), `userId` del JWT.
  "PUT /api/members/scheduling/attendees/visibility": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/scheduling/attendees/notice-seen": {
    categoria: "tenant-scoped",
  },
  // Fase 219.1 (D-01, D-04): respuesta al pop-up de la comunidad. Upsert en
  // member_profiles (strict) + fila en community_consent_log (strict) en una
  // transacción, `userId` del JWT.
  "POST /api/members/scheduling/attendees/consent": {
    categoria: "tenant-scoped",
  },
  // Fase 214 (D-01..D-09): anotados de un horario y fecha. Solo lectura, cada
  // tabla del join con `tenantWhere`.
  "GET /api/members/scheduling/slots/:scheduleId/:date/attendees": {
    categoria: "tenant-scoped",
  },
  // 2026-11-20 (D-59 revisada): primeras caras de los anotados de todos los
  // horarios de una sede en un dia (fila de la Reservas). Solo lectura, misma
  // regla de privacidad que la lista de un horario, cada tabla con `tenantWhere`.
  "GET /api/members/scheduling/day-attendees": {
    categoria: "tenant-scoped",
  },

  // ── /api/members/sponsors (fase 199, patrocinadores) ─────────────────────
  // Feed del socio y eventos (escriben `sponsor_views`, gym-owned). El
  // `userId` sale siempre del token.
  "GET /api/members/sponsors": { categoria: "tenant-scoped" },
  "POST /api/members/sponsors/:id/event": { categoria: "tenant-scoped" },

  // ── /api/members/subscription ─────────────────────────────────────────────
  "GET /api/members/subscription/coverage": { categoria: "tenant-scoped" },
  "GET /api/members/subscription/me/especial-pass": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/subscription/me/plan-status": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/subscription/me/plan-summary": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/subscription/me/plan-summary/seen": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/subscription/me/subscription": {
    categoria: "tenant-scoped",
  },
  "GET /api/members/subscription/plans": { categoria: "tenant-scoped" },

  // ── /api/notifications ────────────────────────────────────────────────────
  "GET /api/notifications/admin/templates": { categoria: "tenant-scoped" },
  "GET /api/notifications/preferences": { categoria: "tenant-scoped" },
  "POST /api/notifications/:id/opened": { categoria: "tenant-scoped" },
  "POST /api/notifications/admin/seed-templates": {
    categoria: "tenant-scoped",
  },
  "POST /api/notifications/admin/send-segment": { categoria: "tenant-scoped" },
  "POST /api/notifications/token": { categoria: "tenant-scoped" },
  "PUT /api/notifications/admin/templates/:id": { categoria: "tenant-scoped" },
  "POST /api/notifications/admin/templates": { categoria: "tenant-scoped" },
  "POST /api/notifications/admin/templates/preview-audience": {
    categoria: "tenant-scoped",
  },
  "POST /api/notifications/admin/templates/send-test": {
    categoria: "tenant-scoped",
  },
  "DELETE /api/notifications/admin/templates/:id": {
    categoria: "tenant-scoped",
  },
  "PUT /api/notifications/preferences": { categoria: "tenant-scoped" },

  // ── /api/members/notifications (fase 215, bandeja) ────────────────────────
  // Bandeja de avisos de la app. Núcleo (sin `moduleScope`): `assertTenant` +
  // `tenantWhere` en cada lectura y escritura del servicio.
  "GET /api/members/notifications": { categoria: "tenant-scoped" },
  "GET /api/members/notifications/unread-count": {
    categoria: "tenant-scoped",
  },
  "POST /api/members/notifications/:id/read": { categoria: "tenant-scoped" },
  "POST /api/members/notifications/read-all": { categoria: "tenant-scoped" },

  // ── /api/tv (kiosco anónimo) — RETIRADO 2026-08-12 ──────────────────────────
  // Todo el plugin de device (pairing público + poll device-authed + telemetría)
  // se eliminó al pasar la pantalla TV a una vista autenticada del admin. Ya no hay
  // ninguna ruta `/api/tv/*`: el estado se lee por `/api/admin/tv/control/screen`.

  // ── /api/web (Fase 195) ───────────────────────────────────────────────────
  // Datos públicos de sedes y horarios para el build de eltemplo.org. Anónima:
  // el tenant sale del servidor (`DEFAULT_PUBLIC_TENANT_ID`), como el resto de
  // la superficie pública de marketing.
  "GET /api/web/site-data": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── /api/public/invitations (Fase 224) ────────────────────────────────────
  // Página de llegada del invitado: anónimas, el tenant sale del servidor
  // (`DEFAULT_PUBLIC_TENANT_ID`), nunca del pedido.
  "GET /api/public/invitations/:code": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/public/invitations/:code/opens": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── /api/webhooks ─────────────────────────────────────────────────────────
  "POST /api/webhooks/wellhub": {
    categoria: "global",
    motivo:
      "Entrada pública sin sesión: Wellhub no manda tenant y el gimnasio se DERIVA server-side desde `gym.id` contra `branches.wellhub_gym_id` (CON-04, cerrado en 169-05).",
  },

  // ══ templo-training ═══════════════════════════════════════════════════════
  // Doc 04 §2.1: spom, sessions, admin(editor), exercises, exercise-adjustments,
  // tree-editor, tree-progress, goal-plans, progression, programs, check-ins,
  // formats, routes, day-modes, weekly-rotator, saved-blocks, evaluation-requests.

  // ── templo-training · /spom (fuera de /api) ───────────────────────────────
  "GET /spom/exercises": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /spom/lookup": { categoria: "templo-module", modulo: "templo-training" },
  "GET /spom/tables": { categoria: "templo-module", modulo: "templo-training" },
  "GET /spom/week": { categoria: "templo-module", modulo: "templo-training" },
  "PUT /spom/week": { categoria: "templo-module", modulo: "templo-training" },

  // ── templo-training · /api/sessions ───────────────────────────────────────
  "GET /api/sessions/daily": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/sessions/free-blocks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/sessions/free-blocks/:blockId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/sessions/free-blocks/complete": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/sessions/stretch/today": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/sessions/stretch/events": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/sessions/stretch/complete": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/sessions/weekly": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/sessions/complete": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/sessions/generate": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · /api/admin/sessions ─────────────────────────────────
  "DELETE /api/admin/sessions/:sessionId/blocks/:blockId/exercises/:prescriptionId":
    { categoria: "templo-module", modulo: "templo-training" },
  "GET /api/admin/sessions": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/:id/preview": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/coverage": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/day-details": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/day-modes": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/sessions/pending-count": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/custom-title": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/exercises/:prescriptionId":
    { categoria: "templo-module", modulo: "templo-training" },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/exercises/:prescriptionId/reorder":
    { categoria: "templo-module", modulo: "templo-training" },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/format": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/format-params": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/role": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/sessions/:sessionId/blocks/:blockId/route": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:id/approve": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:id/reset": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:id/revert": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:sessionId/blocks/:blockId/exercises": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:sessionId/blocks/:blockId/exercises/:prescriptionId/swap":
    { categoria: "templo-module", modulo: "templo-training" },
  "POST /api/admin/sessions/:sessionId/blocks/:blockId/mobility/swap": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/:sessionId/blocks/:blockId/swap": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/sessions/bulk-approve": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/sessions/day-modes": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · editor (blocks, generate, routes, weeks, saved-blocks,
  //    formats) ──────────────────────────────────────────────────────────────
  "GET /api/admin/blocks/pool": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/generate": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  // 2026-12-21: qué se borraría al regenerar (cartel de confirmación del admin).
  "POST /api/admin/generate/impact": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/routes": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/weeks/:week/summary": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "DELETE /api/admin/saved-blocks/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/saved-blocks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/saved-blocks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/formats/compatible": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/formats/compatible-batch": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · /api/admin/exercises ────────────────────────────────
  "DELETE /api/admin/exercises/:exerciseId/video": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises/mobility-pool": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises/pool": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises/proposals": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises/route-progression-map": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/exercises/search": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/exercises/:exerciseId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/:exerciseId/upload-complete": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/:exerciseId/upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/bulk-update-equipment": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/bulk-upload-urls": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/proposals/:id/accept": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/proposals/:id/reject": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/exercises/proposals/bulk-accept": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · exercise-adjustments ────────────────────────────────
  "GET /api/admin/exercise-adjustments/:memberId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/exercise-adjustments": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · tree-editor ─────────────────────────────────────────
  "GET /api/admin/tree-editor/milestone-review": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/tree-editor/milestone/:exerciseId/variants": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/tree-editor/tree": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/milestone-review/accept": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/milestone-review/reject": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/milestone/promote": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/precedence": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/regroup": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/tree-editor/reorder": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · tree-progress ───────────────────────────────────────
  "GET /api/tree-progress/me": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · goal-plans ──────────────────────────────────────────
  "GET /api/admin/goal-plans/members": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/goal-plans/members/:userId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/goal-plans/generate": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/goal-plans/active": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/goal-plans/archived": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/goal-plans/metadata": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/goal-plans/session": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/goal-plans/stats": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/goal-plans/complete": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · progression / evaluation-requests ───────────────────
  "GET /api/progression/stats": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/progression/weekly-summary": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/progression/request-evaluation": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · anatomy (fase 200) ─────────────────────────────────
  "GET /api/admin/anatomy": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/anatomy": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · exercises-3d (revisión de ejercicios 3D) ───────────
  "GET /api/admin/exercises-3d/reviews": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/exercises-3d/reviews": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · conquer (fase 201) ─────────────────────────────────
  "GET /api/members/conquer/state": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/unlock-request": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/requests": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/requests/count": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/members": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/members/:userId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/today": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/members/conquer/sessions": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/members/conquer/steps/:exerciseId/:step": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/progress": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/steps/:exerciseId/:step/subir": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/calibration/:exerciseId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/members": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PATCH /api/admin/conquer/alerts/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/combos/:comboKey/subir": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/members/:userId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/members/:userId/steps/:exerciseId/:step": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/members/:userId/recortes": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/members/:userId/level-up": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/body-checks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/body-checks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/body-checks/:checkId/photos/:pose/upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/body-checks/:checkId/photos/:pose/confirm": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/body-checks/:checkId/photos/:pose/url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/body-checks/skip-day0": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/guide-seen": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/corrections": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/corrections/upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/corrections": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/corrections/:id/video-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/members/conquer/corrections/seen": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/corrections": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/corrections/count": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/corrections/:id/video-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "DELETE /api/admin/conquer/corrections/:id/video": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/corrections/:id/reply-upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/corrections/:id/reply": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/conquer/tutorials": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/tutorials": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/tutorials/upload-url": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/tutorials": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "DELETE /api/admin/conquer/tutorials/exercise/:exerciseId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "DELETE /api/admin/conquer/tutorials/combo/:comboKey": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/members/conquer/publish-permission": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/members/:userId/body-checks": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/members/:userId/body-checks/:checkId/photos/:pose/url":
    {
      categoria: "templo-module",
      modulo: "templo-training",
    },
  "GET /api/admin/conquer/gallery": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/catalog": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/conquer/ladders/:ladderId/rungs": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/rungs/:rungId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/ladders/:ladderId/order": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/exercises/:exerciseId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/template-days/:id": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/conquer/settings": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/conquer/settings": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · programs ────────────────────────────────────────────
  "GET /api/admin/programs": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/programs/:programId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/programs/analytics": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/admin/programs/enrollments/user/:userId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/programs": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/programs/:programId/content": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/programs/:programId/deactivate": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  // Fase 176 Plan 05 (MOD-01): reclasificada de `tenant-scoped` a
  // `templo-module`/`templo-training`. Vivía bajo la sección alfabética
  // "/api/admin/users" desde el volcado original de la fase 171 — un desliz de
  // clasificación manual (D-01: 370 entradas a mano, ninguna regla de prefijo),
  // NO una recategorización de producto. Se descubrió con el gate de
  // CONTENCIÓN de esta fase (`iso-01-manifiesto.test.ts`, test 7): el registro
  // real es `programRoutes` (src/modules/programs/routes.ts), la MISMA fábrica
  // de plugin que registra los otros 15 endpoints de este bloque —
  // `moduleScope(app, "templo-training", programRoutes, ...)` los cubre a
  // TODOS por igual (176-03), así que el guard ya corría acá desde esa fase; lo
  // que estaba desactualizado era el manifiesto. El endpoint asigna un
  // "program add-on" (`EnrollmentService.enrollAddon`, Fase 112 D-10) — es
  // inscripción a un PROGRAMA de entrenamiento, el mismo concepto que
  // `/api/members/me/current-program` de abajo, cuyo veredicto D-04 (caso 9,
  // checkpoint 171-06) ya cita el doc 04 §2.1: "programs" es templo-training.
  // Recategorización, no ruta nueva: ENTRADAS_BASELINE (370) no se mueve —
  // ver el header del archivo, "recategorizar una ruta no lo pone rojo".
  "POST /api/admin/users/:userId/program-addons": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/programs/enrollments/:enrollmentId/advance": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/admin/programs/enrollments/:enrollmentId/cancel": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/admin/programs/:programId": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/programs/catalog": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/programs/has-goal-plan-access": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/programs/my-progress": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  // D-04 veredicto (caso 9): confirmadas `templo-training`. Viven bajo
  // /api/members/me, que en el resto del API es core, pero lo que sirven es el
  // programa de ENTRENAMIENTO y sus inscripciones, y el doc 04 §2.1 pone
  // `programs` en templo-training. Aprobado por Franco en el checkpoint del plan
  // 171-06, 2026-07-29.
  "GET /api/members/me/current-program": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "GET /api/members/me/enrollments": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "PUT /api/members/me/current-program": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ── templo-training · check-ins ───────────────────────────────────────────
  // D-04 veredicto (caso 10): confirmadas `templo-training`. El doc 04 §2.1 lista
  // `check-ins` (el feature de entrenamiento) como Templo. TRAMPA DE NOMBRE que la
  // revisión confirmó a propósito: NO es el check-in de asistencia
  // (POST /api/members/attendance/check-in), que es CORE y quedó tenant-scoped.
  // Aprobado por Franco en el checkpoint del plan 171-06, 2026-07-29.
  "GET /api/admin/check-ins": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  // El roster de "Registros del día" (card de Horarios, coach + admin/dueño) NO
  // es templo-module como sus hermanas de arriba: lee los asistentes de UNA sede
  // en una fecha (branchId + requireBranchAccess) para mostrar su check-in.
  // Datos de un solo gimnasio → tenant-scoped, igual que /anniversaries.
  "GET /api/admin/check-ins/roster": { categoria: "tenant-scoped" },
  // Fase 223 (D-16): cuenta de Instagram por sede. assertTenant + tenantWhere en
  // share/instagram.ts.
  "GET /api/admin/share/instagram": { categoria: "tenant-scoped" },
  "PUT /api/admin/share/instagram/:branchId": { categoria: "tenant-scoped" },
  // Fase 227 (D-15): grupo de prueba de compartir. assertTenant + tenantWhere en
  // share/access.ts y share/access-admin.ts.
  "GET /api/admin/share/access": { categoria: "tenant-scoped" },
  "PUT /api/admin/share/access": { categoria: "tenant-scoped" },
  "GET /api/check-ins/today": {
    categoria: "templo-module",
    modulo: "templo-training",
  },
  "POST /api/check-ins": {
    categoria: "templo-module",
    modulo: "templo-training",
  },

  // ══ templo-gamification ═══════════════════════════════════════════════════
  // Doc 04 §2.1: aura + aura-*, lifestyle, bar-challenge. AURA no expone rutas
  // propias (es un service interno), así que el módulo aporta una sola. Fase 214
  // (D-13) suma el detalle privado de la Aura propia.
  "POST /api/bar-challenge/result": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "GET /api/members/aura/movements": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (plan 06): regalo de Aura del alumno.
  "GET /api/members/aura/gifts/pending": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "GET /api/members/aura/gifts/candidates": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "POST /api/members/aura/gifts": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (plan 08): regalo del profe y su valor, del lado del staff.
  "POST /api/admin/aura/gifts": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "GET /api/admin/aura/gift-settings": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "PUT /api/admin/aura/gift-settings": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (plan 09): anular un regalo vigente.
  "POST /api/admin/aura/gifts/:id/void": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (plan 10): lista de regalos y medición para el staff.
  "GET /api/admin/aura/gifts": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // 2026-12-08: Aura que da el gimnasio (solo dueño y admin).
  "POST /api/admin/aura/grants": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "GET /api/admin/aura/grants": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "POST /api/admin/aura/grants/:batchKey/void": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (ajustes, ME-06): regalos de cada profe por semana.
  "GET /api/admin/aura/gifts/by-coach": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 215 (ajustes, #33): celebración de Aura al abrir Mi Templo.
  "GET /api/members/aura/celebration": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  "POST /api/members/aura/celebration/ack": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // Fase 221 (plan 04): la tabla del Olimpo (Ágora).
  "GET /api/members/aura/olimpo": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },
  // 2026-12-08: el desglose del Aura de una fila del Olimpo.
  "GET /api/members/aura/olimpo/desglose": {
    categoria: "templo-module",
    modulo: "templo-gamification",
  },

  // ══ templo-marketing ══════════════════════════════════════════════════════
  // Doc 04 §2.1: blog, academy, gladius, franchise, app-landing.

  // ── templo-marketing · blog ───────────────────────────────────────────────
  // D-04 veredicto (caso 11): confirmadas `templo-marketing`. Son rutas públicas de
  // eltemplo.org —contenido de marca, no del gimnasio— y el doc 04 §2.1 pone
  // `blog` en templo-marketing; las tablas de blog son gym-owned. Aprobado por
  // Franco en el checkpoint del plan 171-06, 2026-07-29.
  "DELETE /api/blog/admin/posts/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "DELETE /api/blog/admin/tags/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/admin/posts": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/admin/posts/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/admin/tags": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/posts": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/posts/:slug": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/posts/:slug/related": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/tags": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/blog/tags/:slug/posts": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/blog/admin/posts": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/blog/admin/tags": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/blog/admin/upload-image": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PUT /api/blog/admin/posts/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PUT /api/blog/admin/posts/:id/tags": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PUT /api/blog/admin/tags/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── templo-marketing · academy ────────────────────────────────────────────
  // D-04 veredicto (caso 12): confirmadas `templo-marketing`. La academia es
  // formación de marca y el doc 04 §2.1 pone `academy` en templo-marketing;
  // `academy_inquiries` es gym-owned. Aprobado por Franco en el checkpoint del
  // plan 171-06, 2026-07-29.
  "GET /api/academy/admin/inquiries": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PATCH /api/academy/admin/inquiries/:id/status": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/academy/inquire": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── templo-marketing · gladius ────────────────────────────────────────────
  // D-04 veredicto (caso 13): confirmadas `templo-marketing`. Tienda pública de la
  // marca y el doc 04 §2.1 pone `gladius` en templo-marketing; `gladius_products`
  // y sus consultas son gym-owned. Aprobado por Franco en el checkpoint del plan
  // 171-06, 2026-07-29.
  "DELETE /api/gladius/admin/products/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/gladius/admin/products": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/gladius/products": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/gladius/products/:slug": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/gladius/admin/products": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/gladius/inquire": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PUT /api/gladius/admin/products/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── templo-marketing · franchise ──────────────────────────────────────────
  // D-04 veredicto (caso 14): confirmadas `templo-marketing`. Franquiciar "El
  // Templo" es la MARCA y no el gimnasio —roza plataforma, como las labs-inquiries
  // del caso 3—, pero el doc 04 §2.1 lo pone en templo-marketing y ninguna decisión
  // del doc 06 §8 lo contradice. Aprobado por Franco en el checkpoint del plan
  // 171-06, 2026-07-29, en la misma dirección que el override del caso 3: lo de la
  // marca es del Templo, o sea tenant #1, no de la plataforma.
  "GET /api/franchise/admin/applications": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/franchise/admin/applications/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PATCH /api/franchise/admin/applications/:id": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/franchise/admin/applications/:id/generate": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/franchise/apply": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ── templo-marketing · app-landing (waitlist + labs-inquiries) ────────────
  // D-04 veredicto (caso 4): confirmada `templo-marketing`. `app_waitlist` SÍ es
  // gym-owned y el doc 04 §2.1 la pone acá. Aprobado por Franco en el checkpoint
  // del plan 171-06, 2026-07-29.
  "GET /api/app/admin/waitlist": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/app/waitlist": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  // D-04 veredicto (caso 3 — OVERRIDE, el único de la revisión): estas tres eran
  // el conflicto real de documentación. El plan 171-02 las recomendaba `global`
  // siguiendo la decisión Q2 del doc 06 §8 (`labs_inquiries` = tabla de
  // PLATAFORMA, leads del propio SaaS). Franco decidió lo contrario en el
  // checkpoint del plan 171-06, el 2026-07-29, con estas palabras: "todo eso es
  // parte del Templo". Van a `templo-marketing`, o sea que para la clasificación
  // de RUTAS gana el mapeo carpeta → módulo del doc 04 §2.1 (`app-landing`
  // entero es templo-marketing) por sobre la recomendación Q2-global, y el
  // prefijo /api/app deja de partirse. Fuente: veredicto de Franco en el
  // checkpoint 171-06 (2026-07-29), registrado en 171-CLASIFICACION.md §C caso
  // 3; supersede la recomendación Q2-global PARA ESTAS RUTAS. Consecuencia
  // buscada: quedan protegidas por el aislamiento en vez de exentas.
  "GET /api/app/admin/landing-inbox": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "GET /api/app/admin/labs-inquiries": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "PATCH /api/app/admin/labs-inquiries/:id/status": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },
  "POST /api/app/labs-inquiry": {
    categoria: "templo-module",
    modulo: "templo-marketing",
  },

  // ══ templo-onboarding ═════════════════════════════════════════════════════
  // Doc 04 §2.1: onboarding, onboarding-analytics.
  "GET /api/onboarding/profile": {
    categoria: "templo-module",
    modulo: "templo-onboarding",
  },
  "POST /api/onboarding/analytics": {
    categoria: "templo-module",
    modulo: "templo-onboarding",
  },
  "POST /api/onboarding/complete": {
    categoria: "templo-module",
    modulo: "templo-onboarding",
  },
};

/**
 * Claves de ruta de UN evento `onRoute`.
 *
 * Fastify dispara un solo evento para `app.route({ method: ["POST", "PUT"] })`,
 * con `method` como array. Expandirlo es obligatorio: una ruta declarada con
 * dos métodos son dos entradas del manifiesto, porque son dos decisiones
 * distintas (el GET de un recurso puede ser global y su PUT no).
 *
 * Acepta `string | readonly string[]` porque eso es literalmente lo que trae
 * `RouteOptions["method"]` en runtime.
 */
export function clavesDeEvento(
  metodo: string | readonly string[],
  url: string,
): string[] {
  const metodos = typeof metodo === "string" ? [metodo] : metodo;
  return metodos.map((m) => `${m.trim().toUpperCase()} ${url}`);
}

/** Resultado de `particionarObservadas`. */
export interface Particion {
  /** Claves que van al manifiesto (todo lo que no es HEAD), únicas y ordenadas. */
  rutas: string[];
  /** HEAD que NO se explican por un GET hermano. Deben ser cero. */
  headHuerfanos: string[];
}

/**
 * Separa los `HEAD` del resto y, de paso, deja evidencia de que ninguno se
 * descartó a ciegas.
 *
 * POR QUÉ EL FILTRO NO ES COSMÉTICO
 * ---------------------------------
 * Fastify 5 trae `exposeHeadRoutes: true` por default: por cada `GET` dispara
 * también un evento `HEAD` sintético (199 de los 569 eventos del app real).
 * Meterlos al manifiesto sería duplicar cada decisión sin agregar información.
 *
 * Pero filtrar `HEAD` a secas sería el anti-patrón: si mañana alguien declara
 * un `HEAD` A MANO —una ruta real, con su handler y su acceso a datos— el
 * filtro ciego la dejaría fuera del backstop en silencio, que es exactamente lo
 * que este archivo existe para impedir. Un HEAD manual tiene DOS formas
 * posibles y las dos se detectan (WR-03 de la review de fase):
 *
 *   1. HEAD sin `GET` hermano: sale por `headHuerfanos` y el gate lo pone en
 *      rojo.
 *   2. HEAD conviviendo con un `GET` de la misma url — que en Fastify obliga a
 *      registrar ese GET con `exposeHeadRoute: false` (si no, el HEAD sintético
 *      choca con el manual). Un GET así NO genera HEAD sintético, o sea que
 *      cualquier HEAD observado en su url es a mano seguro: va a `rutas` y el
 *      manifiesto tiene que clasificarlo como a cualquier otra. Para eso existe
 *      el segundo parámetro, `urlsGetSinHeadSintetico`: las urls de los GET que
 *      el hook `onRoute` vio con `exposeHeadRoute: false`. Sin ese dato, este
 *      caso era indistinguible de un sintético y se colaba por el filtro en
 *      silencio.
 *
 * POR QUÉ SE COMPARA TAMBIÉN SIN LA BARRA FINAL
 * ---------------------------------------------
 * Una ruta declarada en `"/"` dentro de un plugin con prefijo dispara un tercer
 * evento fantasma, `HEAD <prefijo>/` con barra final, que no tiene `GET`
 * hermano con esa url exacta (son 7 en el app real). Se resuelve comparando el
 * HEAD contra el set de GET con y sin barra final (mismo criterio para
 * `urlsGetSinHeadSintetico`).
 *
 * Lo que NO se hace es normalizar la barra final de TODAS las urls:
 * `ignoreTrailingSlash` está en su default `false`, o sea que
 * `/api/admin/analytics` y `/api/admin/analytics/` son rutas DISTINTAS para
 * find-my-way. Colapsarlas escondería una ruta real detrás de otra.
 */
export function particionarObservadas(
  claves: readonly string[],
  urlsGetSinHeadSintetico: readonly string[] = [],
): Particion {
  const heads: string[] = [];
  const rutas = new Set<string>();
  const urlsGet = new Set<string>();
  const sinSintetico = new Set(urlsGetSinHeadSintetico);

  for (const clave of claves) {
    const corte = clave.indexOf(" ");
    const metodo = corte === -1 ? clave : clave.slice(0, corte);
    const url = corte === -1 ? "" : clave.slice(corte + 1);

    if (metodo === "HEAD") {
      // Caso 2 del docblock: el GET de esta url renunció al HEAD sintético
      // (`exposeHeadRoute: false`), así que este HEAD es una ruta declarada a
      // mano. Se clasifica como cualquier otra, no se filtra.
      if (sinSintetico.has(url) || sinSintetico.has(url.replace(/\/$/, ""))) {
        rutas.add(clave);
        continue;
      }
      heads.push(clave);
      continue;
    }
    rutas.add(clave);
    if (metodo === "GET") urlsGet.add(url);
  }

  const headHuerfanos = new Set(
    heads.filter((clave) => {
      const url = clave.slice(clave.indexOf(" ") + 1);
      return !urlsGet.has(url) && !urlsGet.has(url.replace(/\/$/, ""));
    }),
  );

  return {
    rutas: Array.from(rutas).sort(),
    headHuerfanos: Array.from(headHuerfanos).sort(),
  };
}

/** Las cinco formas en que el manifiesto y la realidad pueden discrepar. */
export interface Discrepancias {
  /** Observadas en runtime que no tienen entrada. Una ruta nueva sin clasificar cae acá. */
  faltantes: string[];
  /** Entradas que ya no corresponden a ninguna ruta registrada (typo, rename, ruta borrada). */
  fantasmas: string[];
  /** Entradas `global` sin motivo utilizable (D-02). */
  sinMotivo: string[];
  /** Entradas `templo-module` sin módulo declarado o con uno inválido (D-07). */
  sinModulo: string[];
  /** Entradas con una `categoria` fuera de las tres. Solo pasa porque nadie typechequea `test/`. */
  categoriaInvalida: string[];
}

/**
 * Marcadores que convierten un motivo escrito en un motivo inservible.
 *
 * Son DOS regex a propósito, no una con flag `i` (WR-01 de la review de fase):
 *
 * - Los marcadores de trabajo (TODO/FIXME/TBD/XXX) se buscan case-SENSITIVE.
 *   Con la flag `i`, `\bTODO\b` matchea la palabra castellana "todo" — una de
 *   las más comunes del idioma en el que D-02 exige escribir los motivos: un
 *   motivo legítimo como "aplica a todo el sistema" quedaría reportado como
 *   pendiente. Falso negativo aceptado a cambio: un "todo"/"fixme" en
 *   minúsculas usado como marcador no se detecta — la convención universal los
 *   escribe en mayúsculas y ningún linter del repo los busca en minúsculas
 *   tampoco.
 * - "pendiente" sí es case-insensitive (es prosa castellana, puede arrancar
 *   oración) pero lleva `\b` en los dos extremos: sin límites de palabra,
 *   "independiente" y "dependiente" —adjetivos normales en un motivo tipo "el
 *   endpoint es independiente del gimnasio"— disparaban el marcador.
 */
const MARCADORES_TRABAJO = /\b(TODO|FIXME|TBD|XXX)\b/;
const MARCADOR_PENDIENTE = /\bpendiente\b/i;

/** ¿El motivo es en realidad un marcador de trabajo pendiente? */
function esMotivoPendiente(motivo: string): boolean {
  return MARCADORES_TRABAJO.test(motivo) || MARCADOR_PENDIENTE.test(motivo);
}

const CATEGORIAS_VALIDAS: ReadonlySet<string> = new Set(CATEGORIAS);
const MODULOS_VALIDOS: ReadonlySet<string> = new Set(MODULOS_TEMPLO);

/**
 * Compara lo observado en runtime contra el manifiesto y devuelve las cinco
 * listas de discrepancias, cada una única y ordenada.
 *
 * ES UNA FUNCIÓN PURA Y EL MANIFIESTO ES UN PARÁMETRO
 * ---------------------------------------------------
 * El segundo parámetro tiene default, pero existe: NO borrarlo ni volverlo
 * obligatorio. Es lo que permite que el gate del plan 171-03 demuestre el
 * criterio 2 del ROADMAP ("una ruta nueva sin clasificar rompe CI") con
 * fixtures sintéticos —una lista de rutas inventada, un manifiesto inventado—
 * en vez de asumirlo. El precedente es `lintTenantSources` de la fase 170, que
 * `con-06` invoca dos veces: una sobre fixtures y otra sobre el repo real.
 *
 * `observadas` se espera SIN los HEAD (ver `particionarObservadas`), y se
 * declara `readonly string[]` y no un tipo literal de las claves porque las
 * claves salen de `onRoute` en runtime, no del compilador.
 */
export function compararManifiesto(
  observadas: readonly string[],
  manifiesto: Readonly<Record<string, EntradaManifiesto>> = TENANT_MANIFEST,
): Discrepancias {
  const observadasSet = new Set(observadas);
  const clavesManifiesto = Object.keys(manifiesto);

  const faltantes = new Set(
    Array.from(observadasSet).filter((clave) => !(clave in manifiesto)),
  );
  const fantasmas = new Set(
    clavesManifiesto.filter((clave) => !observadasSet.has(clave)),
  );

  const sinMotivo: string[] = [];
  const sinModulo: string[] = [];
  const categoriaInvalida: string[] = [];

  for (const clave of clavesManifiesto) {
    const entrada: EntradaManifiesto | undefined = manifiesto[clave];
    if (!entrada) continue;

    const categoria: string = entrada.categoria;
    if (!CATEGORIAS_VALIDAS.has(categoria)) {
      // Categoría inválida y listo: no tiene sentido exigirle motivo o módulo
      // a una entrada cuya categoría no se entiende.
      categoriaInvalida.push(clave);
      continue;
    }

    if (categoria === "global") {
      const motivo = entrada.motivo;
      const utilizable =
        typeof motivo === "string" &&
        motivo.trim().length > 0 &&
        !esMotivoPendiente(motivo);
      if (!utilizable) sinMotivo.push(clave);
    }

    if (categoria === "templo-module") {
      const modulo: string | undefined = entrada.modulo;
      if (modulo === undefined || !MODULOS_VALIDOS.has(modulo)) {
        sinModulo.push(clave);
      }
    }
  }

  return {
    faltantes: Array.from(faltantes).sort(),
    fantasmas: Array.from(fantasmas).sort(),
    sinMotivo: Array.from(new Set(sinMotivo)).sort(),
    sinModulo: Array.from(new Set(sinModulo)).sort(),
    categoriaInvalida: Array.from(new Set(categoriaInvalida)).sort(),
  };
}
