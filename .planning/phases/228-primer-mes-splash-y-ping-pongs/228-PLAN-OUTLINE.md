# Phase 228 — Outline de planes (contratos compartidos + tabla de planes)

> **Corregido por `228-REVISION-PLANES.md` (15-12).** Donde este outline y los planes difieren, mandan los planes. Queda falso:
> (1) typecheck de la app: no hay `vue-tsc` local; se usa `typecheck-app.sh` con «0 errores nuevos contra
> `228-TYPECHECK-BASE-app.txt`» (base de 228-01); el admin no tiene typecheck. (2) §1 0393 y §7: la migración NO toca
> `routes.display_name`; el catálogo devuelve `displayName` tal cual (puede ser nulo) y El método usa para HT, NC y QC los
> nombres de `el-templo-app/src/constants/route-labels.ts`. (3) §4 contenido: el tipo real es el que dejan 228-10/11
> (`steps[].image`, `figure`, `romanStates`, `coin`); 228-13 dibuja desde ahí y suma `CAMINO_SKIP_LABEL`. (4) §8 navegador:
> si ninguno anda, no se pide instalar nada y la cadena sigue; 228-02 deja `228-NAVEGADOR.md`. (5) §4 reproductor: en modo
> `metodo` el cierre va sin moneda ni línea de próxima clase; `METODO_COPY` lo crea 228-12.

**Para quién:** los planificadores que escriben cada `228-NN-PLAN.md` por separado. Todo nombre de esta Parte 1 es
FINAL: si un plan y este outline difieren, manda el outline. Verificado contra `feat/primer-mes` el 2026-12-15
(última migración `0391`, también en `origin/master` y `origin/staging`; `ENTRADAS_BASELINE = 663`; tablas 150 / 5 / 155).

Fuentes que mandan sobre este outline: `228-CONTEXT.md` (P-xx, R-xx, T-xx, F-xx) y los HTML `063`-`069`.
Reglas de ejecución heredadas: `222.1-EJECUTORES.md` (secciones «Reglas», «Comandos de verificación» y
«Lecciones») con estos reemplazos: worktree `/home/franco/projects/et-primer-mes`, rama `feat/primer-mes`,
mensajes `feat(228-NN): …`, y SÍ se crean 2 tablas (plan 228-03). Cada plan cita como «red» los 5 archivos de
caracterización de `228-PUERTAS.md` (claves A, C, P, R, D) que le tocan: sus afirmaciones existentes NO se cambian.

---

## Parte 1 — Contratos compartidos

### 1. Base de datos

#### Migración `0392_primer_mes_camino.sql` (plan 228-03)

Antes de crearla, el ejecutor confirma que `0392` sigue libre (`git fetch origin`, `ls-tree` de `origin/master` y
`origin/staging`, `ls` local). Si está tomada, usa la libre siguiente y la reemplaza en archivo, test, comentario
del schema y SUMMARY (y la de E8 corre un número). Sentencias separadas por `--> statement-breakpoint`, sin `;` en
comentarios.

1. `ALTER TABLE member_profiles`
   - `ADD COLUMN camino2_entered_at TIMESTAMP NULL` — marca nueva de «entró por el camino nuevo» (T-01, T-04).
   - `ADD COLUMN camino2_splash_offered_at TIMESTAMP NULL` — el splash ya se mostró (T-10).
   - `ADD COLUMN camino_goal VARCHAR(20) NULL` — objetivo del ping pong I (P-05). Valores (validados en la API,
     no ENUM de MySQL): `calistenia`, `fuerza`, `resistencia`, `bajar_peso`.
   - `pain_point` NO se toca: se reusa (T-14), con los mismos 6 valores del tipo `PainPoint` del módulo
     `onboarding` (`el-templo-api/src/modules/onboarding/routes.ts`, propiedad `painPoint` del schema).
2. `CREATE TABLE camino_steps` (avance del camino nuevo, T-08)
   - `id INT AUTO_INCREMENT PK`, `tenant_id INT NOT NULL DEFAULT 1` (mismo DDL que las tablas de gimnasio de la
     0192+), `user_id INT NOT NULL` (FK `users.id`), `step TINYINT NOT NULL` (1..7),
     `offered_at TIMESTAMP NULL` (saltó solo al abrir la app; solo pasos 2..7), `skipped_at TIMESTAMP NULL`,
     `completed_at TIMESTAMP NULL`, `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`,
     `updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`.
   - `UNIQUE KEY uq_camino_steps_tenant_user_step (tenant_id, user_id, step)`.
   - La fila nace la primera vez que el paso se ofrece, se saltea o se completa (upsert). Sin fila = nada hecho.
3. `CREATE TABLE camino_events` (registro por pantalla, T-15, T-20)
   - `id INT AUTO_INCREMENT PK`, `tenant_id INT NOT NULL DEFAULT 1`, `user_id INT NOT NULL` (FK `users.id`),
     `step TINYINT NULL` (1..7; NULL solo en `reached_home`), `screen TINYINT NULL` (el `data-s` del HTML, 1..7),
     `event ENUM('shown','skipped','answered','completed','error','reached_home') NOT NULL`,
     `choice VARCHAR(60) NULL` (texto de la opción elegida en preguntas; clave en objetivo y dolor),
     `correct BOOLEAN NULL` (solo preguntas), `error_code VARCHAR(40) NULL` (solo `error`),
     `app_version VARCHAR(20) NULL`, `platform VARCHAR(10) NULL` (`ios`|`android`|`web`),
     `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`.
   - `KEY idx_camino_events_tenant_created (tenant_id, created_at)`, `KEY idx_camino_events_user_created (user_id, created_at)`.
   - Solo inserciones. Nadie la actualiza ni la borra.
4. `ALTER TABLE member_logins ADD COLUMN app_version VARCHAR(20) NULL, ADD COLUMN platform VARCHAR(10) NULL` (T-16).
5. `INSERT INTO tenant_settings (tenant_id, setting_key, setting_value) SELECT 1, 'primer_mes.desde', DATE_FORMAT(DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR), '%Y-%m-%d') WHERE NOT EXISTS (… tenant_id = 1 AND setting_key = 'primer_mes.desde')` (F-04: el día en que corre, hora argentina).
6. Lo mismo con `'primer_mes.activo'`, valor `'1'` (T-26: queda encendido al desplegar).

Drizzle:
- `el-templo-api/src/db/schema/member-profiles.ts`: `camino2EnteredAt: timestamp("camino2_entered_at")`,
  `camino2SplashOfferedAt: timestamp("camino2_splash_offered_at")`, `caminoGoal: varchar("camino_goal", { length: 20 })`.
- `el-templo-api/src/db/schema/camino-steps.ts` → `export const caminoSteps` (columnas camelCase de arriba).
- `el-templo-api/src/db/schema/camino-events.ts` → `export const caminoEvents`; el enum
  `mysqlEnum("event", [...])` (1er argumento = nombre de la columna, ver memoria `drizzle_enum_column`).
- `el-templo-api/src/db/schema/member-logins.ts`: `appVersion: varchar("app_version", { length: 20 })`,
  `platform: varchar("platform", { length: 10 })`.
- Exportar las dos tablas desde el índice de schema y clasificarlas como gym-owned en `el-templo-api/src/db/tenant-tables.ts`.

Conteos fijos de tenancy (plan 228-03):
| Dónde | Antes | Después |
|---|---|---|
| `test/db/tenant-tables.test.ts` `GYM_OWNED_TABLES.length` | 150 | 152 |
| `TENANT_EXEMPT_TABLES.length` | 5 | 5 |
| `schemaTables.size` | 155 | 157 |
| `test/migrations/0192-0195-tenant-columns.test.ts` | — | suma `camino_steps`, `camino_events` |
| `test/migrations/0196-tenant-unique-contracts.test.ts` | — | suma `uq_camino_steps_tenant_user_step` (UNIQUE empieza por `tenant_id`) |
| `test/migrations/0190-0191-tenants.test.ts` `KNOWN_KEY_PATTERNS` | … `"comienzo.%"` | + `"primer_mes.%"` |

Test de la migración: `el-templo-api/test/migrations/0392-primer-mes-camino.test.ts` (columnas, UNIQUE, índices,
ENUM «incluye», claves sembradas para el tenant 1 con fecha válida; nunca «termina en»).

#### Migración `0393_metodo_rutas_formatos.sql` (plan 228-25)

- `ALTER TABLE routes ADD COLUMN description VARCHAR(255) NULL` (la línea «qué trabaja», un solo texto para
  Entrenar y El método, T-25). Drizzle: `description: varchar("description", { length: 255 })` en `db/schema/routes.ts`.
- `UPDATE routes SET description = '…' WHERE tenant_id = 1 AND code = '…'` × 31 (líneas de Claude, F-03).
- `UPDATE routes SET display_name = '…' WHERE tenant_id = 1 AND code IN ('HT','NC','QC') AND display_name IS NULL` (uno por código).
- `UPDATE formats SET description = '…' WHERE tenant_id = 1 AND name = '…' AND description = '<texto viejo exacto>'`
  por cada formato corregido (tildes y voseo). El `AND description = viejo` hace que un texto ya editado por el
  staff no se pise. Sin `INSERT` de rutas ni formatos.
- Test: `el-templo-api/test/migrations/0393-metodo-rutas-formatos.test.ts` (columna existe; el archivo no tiene
  `;` en comentarios; cada `UPDATE` filtra por `tenant_id = 1`).
- **Precondición:** la lista real de códigos de ruta, `display_name`, `excluded_from_tree`, y nombre + descripción
  de los formatos usados en `session_blocks` sale de prod. El orquestador corre la consulta de solo lectura y deja
  el resultado en `228-DATOS-PROD.md` ANTES de lanzar el plan 228-25. El repo solo tiene una parte
  (`migrations/0144_route_display_names.sql`, `0287_route_display_names_d1.sql`, `src/db/seed-spom.ts`).

### 2. API

Módulo nuevo `el-templo-api/src/modules/camino/`: `rules.ts` (puras), `settings.ts`, `types.ts`, `service.ts`,
`aura.ts`, `events-service.ts`, `catalog-service.ts`, `routes.ts`, `schemas.ts`, `primer-mes-diaria.sql`.
Plugin `caminoMemberRoutes`, registrado en `app.ts` justo después de `comienzoMemberRoutes`, prefijo
`/api/members/camino`. Hook `onRequest`: `fastify.authenticate`, `if (reply.sent) return`, `attachCountryScope`.
`ctx = assertTenant(request.scope, "camino.member.<acción>")`. `viewer = { userId: request.user.userId, role:
request.user.role }` (NUNCA del cuerpo). Errores con `handleServiceError`. Mismo molde que `modules/comienzo/`.

#### `camino/rules.ts` (plan 228-04, puras, TDD)

```ts
export const CAMINO_STEP_COUNT = 7
export const PRIMER_MES_DESDE_KEY = "primer_mes.desde"
export const PRIMER_MES_ACTIVO_KEY = "primer_mes.activo"
export const CAMINO_GOALS = ["calistenia", "fuerza", "resistencia", "bajar_peso"] as const // orden de P-05
export type CaminoGoal = (typeof CAMINO_GOALS)[number]
export const CAMINO_PAIN_POINTS: readonly PainPoint[] // los 6 de onboarding, mismo orden; test: iguales al enum del schema
export interface PrimerMesConfig { desde: string | null; activo: boolean }
export function parsePrimerMesDesde(raw: string | null | undefined): string | null // delega en parseComienzoDesde
export function parsePrimerMesActivo(raw: string | null | undefined): boolean // true solo si trim === "1"
export function isPrimerMesOn(cfg: PrimerMesConfig): boolean // activo && desde !== null
export type CaminoMode = "nuevo" | "viejo"
export function decideCaminoMode(i: {
  role: string | null; onboardingCompletedAt: Date | null; caminoEnteredAt: Date | null; on: boolean
}): { mode: CaminoMode; stamp: boolean }
export type CaminoCardKind = "pingpong" | "viejo" | "none"
export function resolveCaminoCard(i: {
  mode: CaminoMode; role: string | null; firstStartDate: string | null; cfg: PrimerMesConfig; completedCount: number
}): CaminoCardKind
export type CaminoStepStatus = "completado" | "salteado" | "disponible" | "bloqueado"
export interface CaminoStepRow { step: number; offeredAt: Date | null; skippedAt: Date | null; completedAt: Date | null }
export interface CaminoStepView { step: number; status: CaminoStepStatus }
export function isCaminoStepEnabled(step: number, classesSinceStart: number): boolean
export function resolveCaminoSteps(i: { classesSinceStart: number; rows: readonly CaminoStepRow[] }): CaminoStepView[] // siempre 7
export type CaminoStepWrite =
  | { kind: "already" }   // complete sobre completado; skip sobre completado o salteado
  | { kind: "locked" }    // paso bloqueado
  | { kind: "invalid" }   // fuera de 1..7 o no entero
  | { kind: "apply"; completesAll: boolean }
export function decideCaminoStepWrite(steps: readonly CaminoStepView[], step: number, action: "complete" | "skip"): CaminoStepWrite
export function isSplashPending(i: { mode: CaminoMode; on: boolean; splashOfferedAt: Date | null; step1: CaminoStepStatus }): boolean
export function pickCaminoAutoStep(i: {
  on: boolean; card: CaminoCardKind; steps: readonly CaminoStepView[]
  offered: ReadonlySet<number>; lastOfferDay: string | null; today: string // YYYY-MM-DD en la tz de la sede
}): number | null
```

#### `camino/settings.ts` y `camino/types.ts` (plan 228-05)

```ts
export async function loadPrimerMesConfig(db, ctx, log?: FastifyBaseLogger): Promise<PrimerMesConfig>
//   dos claves de tenant_settings (tenantWhere). Falta o inválida → apagado (desde null / activo false) + log.warn
export interface CaminoViewer { userId: number; role: string }
export interface CaminoState {
  eligible: boolean              // card === "pingpong"
  mode: CaminoMode
  on: boolean
  card: CaminoCardKind
  steps: CaminoStepView[]        // 7 (todo "bloqueado" si no es elegible)
  completedCount: number         // 0..7
  completed: boolean
  goal: CaminoGoal | null
  aura: { firstStep: number | null; complete: number | null } // AURA_AMOUNTS.onboarding / .comienzo si hay templo-gamification
  auraAwarded: number            // lo que acreditó ESTE pedido (0 en GET)
}
export interface CaminoAuthInfo { mode: CaminoMode; splashPending: boolean; on: boolean }
export const CAMINO_FIRST_STEP_AURA_REFERENCE = "primer_paso" // reference_type del +5 (los dos caminos)
```

#### `camino/service.ts` (plan 228-05)

- `resolveCaminoAuthInfo(db, ctx, user: { id; role }, opts: { stamp: boolean }, log?): Promise<CaminoAuthInfo>`:
  lee config y marcas; si `decideCaminoMode` dice `stamp` y `opts.stamp`, estampa `camino2_entered_at`
  (upsert de la fila con `onDuplicateKeyUpdate`, `UPDATE … WHERE camino2_entered_at IS NULL`, relee). Nunca lanza:
  ante error devuelve `{ mode: "viejo", splashPending: false, on: false }` con `log.warn` (la API vieja seguía igual).
- `getCaminoState(db, ctx, viewer, log?)`.
- `completeCaminoStep(db, ctx, viewer, step, body: { goal?: CaminoGoal; painPoint?: PainPoint }, log?, now?)`:
  `goal` solo se guarda con step 1 (`camino_goal`), `painPoint` solo con step 3 (`pain_point`); en otro paso se
  ignoran. Transacción: upsert de la fila del paso + `completed_at` (al segundo), Aura (ver §3.5) en la misma
  transacción. 404 no elegible, 409 bloqueado, 200 idempotente si ya estaba.
- `skipCaminoStep(db, ctx, viewer, step, now?)`: marca `skipped_at` si no estaba completado. 404 / 409 igual.
- `markCaminoSplashShown(db, ctx, viewer, now?)`: estampa `camino2_splash_offered_at` si es NULL. Para `mode ≠ nuevo` → 404.
- Mensajes (log): `NotFoundError("Tu camino no está disponible para esta cuenta")`,
  `ConflictError("Ese paso todavía no está habilitado")`.

#### Rutas nuevas (`/api/members/camino`, plan 228-07, salvo `catalog` en 228-26)

| Ruta | Cuerpo | 200 | Errores | Tope |
|---|---|---|---|---|
| `GET /api/members/camino/state` | — | `CaminoState` | 401 | — |
| `POST /api/members/camino/steps/:step/complete` | `{ goal?: enum CAMINO_GOALS, painPoint?: enum PainPoint }`, `additionalProperties: false` | `CaminoState` | 400 `:step` fuera de 1..7 o valor fuera del enum; 404; 409 | `caminoWrite` 30/min + `caminoWritePerUser` 20/min |
| `POST /api/members/camino/steps/:step/skip` | `{}` (objeto) | `CaminoState` | 400; 404; 409 | ídem |
| `POST /api/members/camino/splash/shown` | `{}` | `CaminoState` | 404 | ídem |
| `POST /api/members/camino/events` | `{ events: CaminoEventInput[] }`, `minItems 1`, `maxItems 20` | 204 | 400 | `caminoEvents` 60/min + `caminoEventsPerUser` 30/min |
| `GET /api/members/camino/catalog` (228-26) | — | `{ routes: {code,name,description}[], formats: {id,name,description}[] }` | 401 | — |

`CaminoEventInput` (`additionalProperties: false`): `event` (enum de la tabla), `step` (integer 1..7, opcional),
`screen` (integer 1..7, opcional), `choice` (string ≤ 60), `correct` (boolean), `errorCode` (string ≤ 40,
`^[a-z0-9_.-]+$`), `appVersion` (string ≤ 20), `platform` (enum `ios|android|web`). El `user_id` y el
`tenant_id` salen del token y del `ctx`. Respuesta de todas las rutas con schema declarado, campos requeridos,
`additionalProperties: false`. Rate limits nuevos en `shared/rate-limits.ts`: `caminoWrite`, `caminoWritePerUser`,
`caminoEvents`, `caminoEventsPerUser`.

`catalog`: rutas del gimnasio con `display_name` no nulo (orden: primero las del árbol, después las de
`excluded_from_tree`, por `code`); `name = display_name`. Formatos: los que aparecen en `session_blocks` del
gimnasio (join con `tenantWhere` en las dos), distintos, orden por `name`. No depende del encendido.

`ENTRADAS_BASELINE` (`test/tenancy/iso-01-manifiesto.test.ts:568`) + `test/tenant-manifest.ts`
(`"<MÉTODO> <url>": { categoria: "tenant-scoped" }`): **663 → 668** en 228-07 (5 rutas), **668 → 669** en 228-26.
Total final: **669**. Se actualizan también el título del `it` y la línea de historia del comentario.

#### Capacidad `camino=2` en las rutas existentes (plan 228-08)

- `GET /auth/me` (sin schema hoy): query `camino` (`"2"`), `appVersion` (string, `^[0-9A-Za-z.+-]{1,20}$`, otra
  cosa → se ignora), `platform` (`ios|android|web`, otra cosa → null). Con `camino === "2"` la respuesta suma
  `camino: CaminoAuthInfo` (estampa la entrada, T-04). Sin `camino` la respuesta es byte a byte la de hoy (C).
  `appVersion` y `platform` viajan a `recordLogin(userId, { appVersion, platform })` → `member_logins` (con o sin `camino`).
- `POST /auth/login` (`loginSchema`, `additionalProperties: false` en `auth/schemas.ts`): suma la propiedad
  opcional `camino: { type: "string", enum: ["2"] }`. Con `camino === "2"`, la respuesta suma `camino`.
- `POST /campaigns/exchange` (`exchangeSchema` en `campaigns/schemas.ts`): ídem.
- Archivo de test nuevo: `el-templo-api/test/entrada/camino-capacidad.test.ts`. `contrato-app-vieja.test.ts` (C)
  y `puertas-de-entrada.test.ts` (A) se corren sin cambios: el plan solo puede AGREGARLES casos del camino nuevo
  (y es preferible no tocarlos).

#### Cola de avisos (plan 228-09)

- `promptQuerySchema` suma `camino: { type: "string", enum: ["2"] }`. Ruta: `request.query.camino === "2" &&
  role === "member"` → `opts.camino = true`.
- `kind` nuevo `"camino_step"` con campo `step: { type: "integer" }` (2..7), sin `aviso`. Se declara en el enum de
  `promptResponseSchema` y en la unión de `prompt-service.ts`.
- Orden en `prompt-service.ts`: plan por vencer → pieza de compartir → aviso del staff → valoración →
  **camino_step** → mejora.
- Al devolver `camino_step`, el servicio estampa `camino_steps.offered_at` (upsert, solo si es NULL): así salta una
  sola vez aunque la app no llegue a mostrarlo (queda en la tarjeta, R-01).
- Test: `el-templo-api/test/camino/camino-prompt.test.ts`.

#### Crons (plan 228-09, T-13)

`jobs/notification-cron.ts` `runMorningEnergyForTenantTz` (~262) y `runBatchSegmentRecalculationForTenant` (~745):
«ya entró» = `onboarding_completed_at IS NOT NULL OR camino2_entered_at IS NOT NULL`. Test nuevo
`el-templo-api/test/camino/camino-crons.test.ts`; los casos «Crons» de A siguen verdes.

#### Admin (API, plan 228-23)

- Ficha (`members/routes.ts` ~818, detalle del alumno): campo nuevo `caminoGoal: string | null`; si la ruta declara
  schema de respuesta, se declara.
- «Sin asistencia» (la ruta que alimenta la pestaña `inactivos`): campo nuevo por fila `painPoint: string | null`.

#### Consulta diaria (plan 228-22)

`el-templo-api/src/modules/camino/primer-mes-diaria.sql`: un solo `SELECT` de solo lectura, parámetro `@dia`
(YYYY-MM-DD, hora argentina). Lista a quien tiene `camino2_entered_at` en ese día (o antes, sin evento) y no tiene
ningún `camino_events.event = 'reached_home'` posterior: `user_id`, nombre, `camino2_entered_at`, última
`app_version` y `platform` de `member_logins`, último evento `error` de `camino_events`. Filtra `tenant_id`.
Test `el-templo-api/test/camino/primer-mes-diaria.test.ts` siembra 4 casos y corre el archivo tal cual.

### 3. Reglas de negocio (tablas de verdad)

#### 3.1 Modo de entrada: `decideCaminoMode` (F-01, T-04, T-05, T-06)

| `caminoEnteredAt` | `onboardingCompletedAt` | rol | encendido | → mode | stamp |
|---|---|---|---|---|---|
| no nulo | cualquiera | cualquiera | cualquiera | nuevo | no |
| nulo | no nulo | cualquiera | cualquiera | viejo | no |
| nulo | nulo | `member` | sí | nuevo | sí |
| nulo | nulo | `member` | no | viejo | no |
| nulo | nulo | otro | cualquiera | viejo | no |

«Encendido» = `isPrimerMesOn`: las dos claves válidas y `activo = "1"`. La fecha de alta NO cuenta (F-01). El
rol `member` es el mismo conjunto que hoy manda al cuestionario (confirmar en `APP/router/guards.ts`, regla del
cuestionario; si el freemium tiene otro rol y hoy va al cuestionario, también entra).

#### 3.2 Splash pendiente: `isSplashPending`

`mode === "nuevo" && on && splashOfferedAt === null && step1 ∉ {completado, salteado}`. Apagado → nunca (T-05).

#### 3.3 Tarjeta: `resolveCaminoCard` (T-07, T-05)

| Caso | → card |
|---|---|
| rol ≠ `member` | none |
| `completedCount === 7` | none (el +20 y el cierre ya se mostraron) |
| mode nuevo (encendido o apagado) | pingpong |
| mode viejo, encendido, `firstStartDate !== null && firstStartDate >= desde` | pingpong |
| resto | viejo (la app muestra `ComienzoCard` según `/comienzo/state`, como hoy) |

`/api/members/comienzo/*` NO cambia (la app vieja sigue viendo las láminas viejas, T-02).

#### 3.4 Pasos: `isCaminoStepEnabled` y `resolveCaminoSteps` (T-23, F-02)

- Paso 1: habilitado siempre. Paso N (2..7): habilitado si `classesSinceStart >= N − 1` (misma cuenta que El
  comienzo: `loadFirstStartDates` + `loadTrialBookingRows` + `countClassesSinceStart` de
  `accionables/member-start.ts`, sin tope de fecha). Sin inicio → 0 clases.
- Estado: `completed_at` → completado; si no, `skipped_at` → salteado; si no, habilitado → disponible; si no → bloqueado.
- Saltear no frena el siguiente (F-02). Varios disponibles/salteados a la vez es válido.

#### 3.5 Aura (P-09, T-08, T-09, T-22)

| Evento | Monto | Ledger (`sourceType`, `referenceType`, `referenceId`) | Candado |
|---|---|---|---|
| Completar ping pong I | `AURA_AMOUNTS.onboarding` (5) | `onboarding_completion`, `primer_paso`, `userId` | UNIQUE `unique_user_source_ref` + antes de otorgar, si el alumno ya tiene CUALQUIER fila `onboarding_completion` (las viejas, sin referencia) → no otorga |
| Cuestionario viejo (`completeOnboardingV2` y la otra llamada a `award` de `onboarding/service.ts`) | 5 | pasa a escribir `onboarding_completion`, `primer_paso`, `userId` | mismo UNIQUE; clave duplicada → 0 sin error; el contrato C («+5 la primera vez, 0 la segunda») sigue igual |
| Completar el 7.º paso (cualquier orden) | `AURA_AMOUNTS.comienzo` (20) | `comienzo`, `comienzo`, `userId` (el mismo que El comienzo viejo) | UNIQUE: una vez en la vida por cualquiera de los dos caminos |
| Pasos II a VI, El método | 0 | — | — |

Sin ENUM nuevo en `aura_transactions` / `aura_config`. Texto del movimiento (T-22): `movement-labels.ts` hoy mapea
solo por `sourceType`; se agrega una regla por referencia: `onboarding_completion` + `primer_paso` →
«Completaste tu primer paso» (las filas viejas, sin referencia, siguen «Completaste tu perfil»). Sin
`templo-gamification` no se otorga nada. Clave duplicada → `log.info` y sigue (como El comienzo).

#### 3.6 Salto solo: `pickCaminoAutoStep` (P-12, T-11, T-23)

Devuelve `null` si: apagado, `card !== "pingpong"`, o `lastOfferDay === today` (último `offered_at` de cualquier
paso o `camino2_splash_offered_at`, en la tz de la sede con `todayInTz`). Si no: el menor N de 2..7 con estado
`disponible` (no salteado, no completado) y N ∉ `offered`. Uno por día; uno por apertura (la cola del servidor ya
devuelve uno solo); el splash nunca entra a la cola. Si en la apertura gana un aviso anterior en el orden (§2),
el paso espera y NO se estampa.

#### 3.7 Crons: ver §2. Los pasos del camino nuevo no disparan pushes nuevos.

### 4. App (`el-templo-app/src/`)

#### Tipos — `types/camino.ts` (plan 228-15)

`CaminoStepNumber = 1|2|3|4|5|6|7`; `CaminoMode`, `CaminoCardKind`, `CaminoStepStatus`, `CaminoGoal`,
`CaminoStepView`, `CaminoState`, `CaminoAuthInfo`: espejo exacto de §2. `CaminoPainPoint` = las 6 claves.
`CaminoEventKind` = los 6 de la tabla. `CaminoEventInput` = espejo del cuerpo. El perfil del usuario suma
`camino?: CaminoAuthInfo` (opcional: ausente = API vieja o pedido sin capacidad).

#### Contenido — `modules/camino/camino-content.ts` (planes 228-10 y 228-11, ÚNICO archivo de textos, R-04)

```ts
export type CaminoScreenKind = 'apertura' | 'bienvenida' | 'lamina' | 'pregunta' | 'objetivo' | 'dolor' | 'cierre'
interface CaminoScreenBase {
  n: number                 // data-s del HTML
  kind: CaminoScreenKind
  kicker: string | null     // .frame-line
  title: string | null      // .q-title (láminas, preguntas) o .close-t (bienvenida, cierre), texto del DOM (no el text-transform)
  paragraphs: string[]      // .body
  skip: boolean             // tiene .skip («Saltear»)
  primary: string | null    // .btn
  secondary: string | null  // .ghost
  hint: string | null       // .hint
}
export type CaminoScreen =
  | (CaminoScreenBase & { kind: 'apertura'; phrases: string[][] })            // 063: 4 .ph con sus <p>
  | (CaminoScreenBase & { kind: 'bienvenida' | 'cierre'; romans: string[] })   // .romans i
  | (CaminoScreenBase & { kind: 'lamina'; steps: { n: string; text: string }[]; cards: { title: string; text: string }[]; image: { src: string; alt: string } | null })
  | (CaminoScreenBase & { kind: 'pregunta'; options: string[]; correct: string; ok: string; bad: string }) // data-correct es el TEXTO de la opción
  | (CaminoScreenBase & { kind: 'objetivo'; options: { key: CaminoGoal; label: string }[] })
  | (CaminoScreenBase & { kind: 'dolor'; lead: string; options: { key: CaminoPainPoint; label: string }[]; answer: string })
export interface CaminoChapter {
  step: CaminoStepNumber; roman: string; title: string  // nombres de P-10
  sketch: '063-splash-primer-login' | '064-ping-pong-2-clase' | '065-ping-pong-3-semana' | '066-ping-pong-4-ejercicios'
        | '067-ping-pong-5-formatos' | '068-ping-pong-6-musculos' | '069-ping-pong-7-aura'
  screens: readonly CaminoScreen[]                      // 7,6,7,7,7,6,7 = 47
}
export const CAMINO_CHAPTERS: readonly CaminoChapter[]
export const CAMINO_FEEDBACK: { ok: '¡Correcto!'; bad: 'Casi.' }
export function caminoChapter(step: number): CaminoChapter | null
export const CAMINO_CARD_COPY   // textos de la tarjeta de Mi Templo (sin sketch: [BORRADOR], Franco los ve en el UAT)
export const METODO_COPY        // portada de El método, títulos de las listas y textos de los links (P-14) [BORRADOR]
```

Imágenes de los sketches: copiadas a `el-templo-app/src/assets/camino/` con el mismo nombre de archivo;
`image.src` = nombre de archivo (el test compara el nombre). Las tipografías y tokens salen de lo que ya usa la
app (`OnboardingBackground.vue`, `src/css/brand`); sin CDN.

#### Test de contenido (R-04, T-18, F-05)

- `el-templo-app/test/camino/sketch-html.ts`: parser mínimo propio (sin dependencias: en `node_modules` NO hay
  `jsdom`, `happy-dom`, `parse5`, `htmlparser2` ni `cheerio`). Corta `section.screen[data-s]` con expresiones
  regulares sobre el HTML, quita `<script>`, `<style>` y el andamiaje (`.controls`, `.note`), decodifica entidades,
  colapsa espacios, y descarta los `.mi` (íconos: `check_circle`, `help_outline`) y el `.n` de `.step` del texto.
  Devuelve la misma forma `CaminoScreen` (sin `key` de opciones).
- `el-templo-app/test/camino/camino-content-vs-sketch.test.ts`: lee `../.planning/sketches/<sketch>/index.html`
  (ruta relativa desde `el-templo-app/`; los HTML están versionados) y compara pantalla por pantalla con
  `CAMINO_CHAPTERS`. Extrae «¡Correcto!» y «Casi.» del `<script>` y los compara con `CAMINO_FEEDBACK`.
  Primero un test del propio parser con un HTML chico de ejemplo.
- Diferencias de §«Los 7 HTML aprobados» del CONTEXT: manda el HTML.

#### Reproductor — `modules/camino/player.ts` (plan 228-12, puro)

```ts
export type CaminoPlayerMode = 'splash' | 'pingpong' | 'metodo' | 'dev'
export function caminoScreensFor(chapter: CaminoChapter, mode: CaminoPlayerMode): readonly CaminoScreen[]
//   metodo: sin 'pregunta', 'objetivo' ni 'dolor'; sin 'skip'; el cierre cambia su CTA por METODO_COPY (P-14)
export interface CaminoPlayerState { index: number; feedback: { correct: boolean; text: string } | null; answers: Record<number, string> }
export function startCaminoPlayer(): CaminoPlayerState
export function answerCaminoScreen(s: CaminoPlayerState, screen: CaminoScreen, choice: string): { state: CaminoPlayerState; correct: boolean | null }
//   pregunta: feedback = { correct, text: correct ? ok : bad } (P-11, sin reintento); objetivo/dolor: correct null
export function advanceCaminoPlayer(s: CaminoPlayerState, total: number): CaminoPlayerState | 'fin'
export function caminoCompleteBody(chapter: CaminoChapter, s: CaminoPlayerState): { goal?: CaminoGoal; painPoint?: CaminoPainPoint }
```

Componentes (plan 228-13): `modules/camino/pages/CaminoPlayerPage.vue` (prop/param `step`, modo según la ruta),
`modules/camino/components/CaminoScreenView.vue` (dibuja una pantalla por `kind`), `CaminoApertura.vue`
(tiempos CSS de 063: frases a 0,4 / 4,2 / 8,0 s, cierre 11,8 s, hint 14,3 s; un toque pasa a la siguiente;
«Saltear» desde el primer segundo). Sin animaciones fuera de las del sketch; sin medir layout desde JS.

#### Rutas del router (`modules/camino/routes.ts`, registradas en `boot/modules.ts` como `onboardingRoutes`)

| name | path | nivel | meta |
|---|---|---|---|
| `camino-splash` | `/bienvenida` | raíz, sin layout (como `onboarding`) | `requiresAuth: true` |
| `camino-ping-pong` | `/tu-camino/:step(\\d)` | raíz, sin layout | `requiresAuth: true` |
| `camino-dev` | `/dev/camino/:step(\\d)` | raíz | solo en desarrollo, mismo mecanismo que la ruta de demo de la fase 223 (`demo-piece`); nunca en el build de prod |
| `metodo-capitulo` | `/guia/metodo/:step(\\d)` | hija del layout (como `guia-inicio`) | `requiresAuth: true` (plan 228-27; si el path choca, usar el prefijo de `guia-inicio`) |
| `metodo-rutas` | `/guia/metodo/rutas` | hija del layout | ídem (228-28) |
| `metodo-formatos` | `/guia/metodo/formatos` | hija del layout | ídem (228-28) |

`CONSENT_WAIT_ROUTES` (`utils/community-consent-view.ts`) suma `'camino-splash'` y `'camino-ping-pong'` (228-17).

#### Decisión de entrada — `modules/camino/entry.ts` (plan 228-16, puro)

```ts
export type CaminoEntryMode = 'nuevo' | 'viejo' | 'desconocido'
export function resolveCaminoEntryMode(profile: { camino?: CaminoAuthInfo } | null | undefined): CaminoEntryMode
//   profile null/undefined o sin `camino` → 'desconocido'
export function shouldOfferCaminoSplash(i: {
  mode: CaminoEntryMode; splashPending: boolean; on: boolean; localShown: boolean; profileFresh: boolean
  targetName: string | null
}): boolean
//   true solo si mode 'nuevo' && splashPending && on && !localShown && profileFresh && targetName ∈ {'home','mi-templo'}
//   (un deep link o notificación NUNCA se desvía al splash: queda para la próxima entrada)
```

`router/guards.ts` `resolveGuardRedirect`: la entrada suma dos campos OPCIONALES `caminoMode?: CaminoEntryMode` y
`caminoSplash?: boolean`. Sin esos campos (todos los casos de P) el resultado es idéntico al de hoy. Con
`caminoMode === 'nuevo'` o `'desconocido'` NUNCA devuelve el cuestionario (REQ-01, REQ-06, REQ-08); con
`'viejo'`, la regla de hoy. `caminoSplash === true` → `{ name: 'camino-splash' }`. `router/index.ts` (adaptador)
pasa siempre los dos campos.

Quién manda la capacidad (plan 228-16): el pedido de perfil de `stores/useUserStore.ts` → `GET /auth/me?camino=2&appVersion=…&platform=…`
(`getAppVersion()` de `utils/app-version.ts`; plataforma de Capacitor, `web` si no es nativo);
`stores/useAuthStore.ts` login → cuerpo con `camino: '2'`; `composables/useMagicLink.ts` canje → `camino: '2'`.
`markOnboardingComplete()` y el cuestionario viejo no se tocan.

#### Store y llamadas — `stores/useCaminoStore.ts` y `modules/camino/camino-api.ts` (plan 228-15)

`defineStore('camino', () => {...})`: `state: Ref<CaminoState | null>`, `loaded`, `lastLoadOk: Ref<boolean | null>`,
`loading`; `load()` (`GET /members/camino/state`, pedido compartido con `generation`, falla → `state = null`,
`lastLoadOk = false`, `log.warn`); `completeStep(step, body): Promise<boolean>`; `skipStep(step): Promise<boolean>`;
`markSplashShown(): Promise<void>`; `reset()`; `cleanup()`. Toda llamada con `withTimeout` (`utils/with-timeout.ts`)
de **8 s** (estado y escrituras). Ninguna lanza: devuelven `false` y el estado queda.

Eventos — `modules/camino/camino-events.ts`: `trackCaminoEvent(input: Omit<CaminoEventInput,'appVersion'|'platform'>): void`
(nunca `await` del que llama). Cola en memoria (tope 50, descarta lo más viejo), envía en lotes de hasta 20 a los
2 s o al llegar a 10, `withTimeout` de **5 s**, falla → descarta y `log.warn`. Sin `localStorage`.
`flushCaminoEvents()` y `resetCaminoEvents()` (logout).

Almacenamiento local (única clave nueva): `camino.splashShown.<userId>` = ISO del momento en que el splash se montó
(T-10, segunda defensa si falla `splash/shown`). Se escribe al montar `camino-splash`, antes de la primera pantalla.

#### Puntos de «fallar abierto» (T-12) — cada uno con test

| # | Dónde | Falla | Comportamiento |
|---|---|---|---|
| F1 | guard | perfil null, stale o sin `camino` | nunca cuestionario; sigue a destino |
| F2 | `/auth/me?camino=2` | 5xx, red, 429, tope | como hoy (modo optimista); `splashPending` desconocido = no splash |
| F3 | `camino-splash` / `camino-ping-pong` al montar | capítulo inexistente, contenido inválido | `router.replace({ name: 'mi-templo' })` + evento `error` (`content_missing`) |
| F4 | cualquier pantalla | excepción de render o de handler (`onErrorCaptured` en `CaminoPlayerPage`) | `replace` a `mi-templo` + evento `error` (`render`) + `createLogger('Camino').error` (va a Sentry); devuelve `false` para cortar la propagación |
| F5 | `markSplashShown` | cualquier error | sigue; la clave local evita repetir |
| F6 | `completeStep` / `skipStep` | error o tope | avanza igual: cierre / Mi Templo; el paso queda en la tarjeta |
| F7 | `trackCaminoEvent` | error | descarta, nunca frena |
| F8 | `useCaminoStore.load` | error | sin tarjeta nueva (como El comienzo hoy); `ComienzoCard` NO se muestra a quien es `mode: 'nuevo'` |
| F9 | prompt `camino_step` | `step` sin capítulo o fuera de 2..7 | se ignora (como un `kind` desconocido) |
| F10 | navegación al splash | rechazada o falla | queda en Mi Templo |
| F11 | recarga o reinicio a mitad del splash | — | la próxima apertura entra a Mi Templo (servidor + clave local), paso I en la tarjeta |

#### Tarjeta — `utils/camino-card-view.ts` + `modules/camino/components/CaminoCard.vue` (plan 228-19)

`buildCaminoCardView(state: CaminoState | null): CaminoCardView | null` (null = no se dibuja), mismo esqueleto
visual que `ComienzoCard` (sketch 052 variante D: 7 columnas I..VII), estados `completado | salteado | disponible | bloqueado`.
Varios pasos `disponible`/`salteado` a la vez (F-02): el panel ofrece el de número más bajo y lista los demás.
Tocar un paso abre `camino-ping-pong` con ese `step`. `mi-templo-slots.ts` suma `camino` (misma forma que `comienzo`).
`MiTemplo.vue` dibuja `CaminoCard` si `state.card === 'pingpong'`, `ComienzoCard` si `'viejo'` (como hoy), nada si `'none'`.

#### Salto automático (plan 228-20)

`stores/useAvisosStore.ts` pide `/communications/me/prompt?pieces=1&camino=2`; `kind: 'camino_step'` →
`router.push({ name: 'camino-ping-pong', params: { step } })` desde `MainLayout.vue` con la compuerta
`gate === 'clear'`. `modules/guia/intro-auto-open.ts`: con `mode === 'nuevo'` la Guía no se abre sola (P-15, `'skip'`).

### 5. Registro y Sentry

Eventos (lista cerrada, T-15, T-20):
| event | Cuándo | Campos |
|---|---|---|
| `shown` | se dibuja una pantalla | step, screen |
| `skipped` | toca «Saltear» | step, screen |
| `answered` | elige en pregunta / objetivo / dolor | step, screen, choice, correct (solo pregunta) |
| `completed` | llega al final del cierre | step |
| `error` | F3, F4 (y cualquier catch del reproductor) | step, screen si se sabe, errorCode (`content_missing`, `render`, `handler`) |
| `reached_home` | `MiTemplo.vue` terminó de montar con perfil fresco y `mode === 'nuevo'`; una vez por apertura | — |

El modo `metodo` y `dev` NO registran eventos ni escriben en la API.

Sentry (plan 228-21, `boot/sentry.ts` + `utils/sentry-context.ts` puro con Sentry inyectado):
`applySentryUserContext(profile)`: `setUser({ id: String(userId) })` (solo id), `setTag('app_version', getAppVersion())`,
`setTag('camino', 'nuevo' | 'viejo')` (de `profile.camino?.mode`, `viejo` si falta), `setTag('primer_mes', 'si' | 'no')`
(`si` si `mode === 'nuevo'` o la tarjeta es `pingpong`). Logout → `setUser(null)` y tags en `no`/`viejo`. `release`
= versión de la app. Sin email, sin nombre.

### 6. Admin (`el-templo-admin/src/`, plan 228-24)

- `pages/AlumnoDetailPage.vue`: línea «Objetivo: <etiqueta>» (de `caminoGoal`; nada si es null). Avatar sigue igual
  (los nuevos «Sin avatar», P-08).
- `pages/ReportesPage.vue`, pestaña `inactivos` («Sin asistencia»): columna «¿Qué no te funcionó?» con la etiqueta de
  `painPoint` («—» si null).
- Etiquetas en `utils/primer-mes-labels.ts` (`CAMINO_GOAL_LABELS`, `PAIN_POINT_LABELS`), mismos textos que las
  opciones de 063 y 065. `types/member.ts` suma los campos. El admin no tiene `vue-tsc` local: control = tests de
  fuente + eslint + capturas.

### 7. El método (F-03, T-24, T-25)

- Lista real: rutas (`routes.code`, `display_name`, `excluded_from_tree`) y formatos usados en clase (`formats`
  join `session_blocks.format_id`). En el repo: `0144_route_display_names.sql`, `0287_route_display_names_d1.sql`,
  `seed-spom.ts`; lo completo, de prod → `228-DATOS-PROD.md` (precondición del 228-25).
- Textos: los escribe el plan 228-25 (31 líneas, 3 nombres, correcciones) en la migración 0393. Voseo, tildes,
  sin «ranking», sin umbrales.
- Entrega: `GET /api/members/camino/catalog` (228-26).
- App (228-27, 228-28): con `profile.camino?.on === true`, `GuiaHomePage.vue` muestra la portada nueva: los 7
  capítulos (títulos de P-10) → `metodo-capitulo` (reproductor en modo `metodo`), y dos entradas «Las rutas» y
  «Los formatos». Apagado o sin `camino` → El método de hoy, sin cambios. Las listas (`modules/camino/pages/MetodoRutasPage.vue`,
  `MetodoFormatosPage.vue`) usan los tokens de §11 del RESEARCH (`--charcoal`, `--terra`, `--cream*`, `--bronze`,
  `--glass`), tipografías Montserrat / Geologica / Cormorant, fondo y vidrio de `OnboardingBackground.vue`, filas
  sin cajas (regla de 065, 067, 069). Links a pantallas nombradas: `METODO_LINKS` en `camino-content.ts`
  (Reservas, Entrenar, Tus músculos, QR) → nombres de ruta existentes. Leer ahí no llama a la API de pasos.

### 8. Verificación local sin dependencias nuevas (F-05)

- Test de contenido: §4 «Test de contenido» (parser propio, corre en el CI con la suite de la app).
- Navegador: `google-chrome-stable` NO está instalado en WSL (comprobado el 15-12); sí está
  `/mnt/c/Program Files/Google/Chrome/Application/chrome.exe`. Motor A (preferido): `~/tools/playwright`
  (`playwright-core`) + `chromium.launch({ channel: 'chrome', chromiumSandbox: true })`, patrón de
  `/home/franco/projects/el-templo/.docs/app-store-assets/tools/browser.cjs` (solo lectura). Motor B: Chrome de
  Windows sin ventana con página auxiliar + iframe + `--dump-dom` / `--screenshot` (memoria
  `reference_playwright_setup_local`, entradas 12-12 y 12-14). El plan 228-02 detecta cuál anda y lo deja escrito.
  Si ninguno anda: scripts escritos y chequeados con `node --check`, «no corrido: falta Chrome» en el SUMMARY, y el
  orquestador le pide a Franco el OK para instalar el `.deb` (no se instala solo).
- Scripts en `.planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/`: `browser.cjs`, `servidor-app.cjs`
  (arranca `quasar dev` SPA como proceso hijo y lo apaga con `OK-apagado`, como 225-11), `api-simulada.cjs`
  (respuestas de la API por puerta con `page.route`, con las formas que fijan A y C), `puertas.cjs` (13 puertas de
  `228-PUERTAS.md`, viewport 390×844), `capturas.cjs` + `comparar.cjs` (diff de píxeles en un `<canvas>` dentro del
  navegador, sin dependencias; imprime % por pantalla y arma una lámina lado a lado), `README.md`.
- Salidas a `/home/franco/projects/et-primer-mes/.docs/capturas-228/` (nunca al repo).
- Se corren a mano antes de cada push de la fase. No van al CI.

---

## Parte 2 — Tabla de planes

Ejecución en cadena, de a uno (worktree compartido): `Wave` = orden. Cada plan deja verde: typecheck de lo que
toca (API `tsc`, app `vue-tsc` contra la base), sus tests, y los archivos de caracterización que le tocan
(API: A y C; app: P, R, D).

| Plan ID | Entrega | Objective | Wave | Depends On | Requirements | Archivos principales | Cómo se prueba solo |
|---|---|---|---|---|---|---|---|
| 228-01 | E0 | Arreglar `level-display.test.ts` (6 niveles) y sumar `pnpm test` de la app al job `app-check` del CI | 1 | — | REQ-21 | `el-templo-app/test/level-display.test.ts`, `.github/workflows/ci.yml` | Suite completa de la app verde sin `--exclude`; P, R, D verdes; diff de `ci.yml` de un paso |
| 228-02 | E0 | Recorridos de las 13 puertas de HOY con Playwright local y API simulada | 2 | 228-01 | REQ-20 | `.planning/phases/228-…/recorridos/*` | Correr `puertas.cjs` contra la app sin cambios: todas como `228-PUERTAS.md` (o «no corrido» documentado, §8) |
| 228-03 | E1 | Migración 0392, schema Drizzle, conteos de tenancy y clave `primer_mes.%` | 3 | 228-02 | REQ-07, REQ-17 | `migrations/0392_primer_mes_camino.sql`, `db/schema/{member-profiles,camino-steps,camino-events,member-logins}.ts`, `db/tenant-tables.ts`, 4 tests de migración/tenancy | `0392-primer-mes-camino.test.ts` + `tenant-tables.test.ts`; A y C verdes |
| 228-04 | E1 | Reglas puras del camino nuevo con tablas de verdad (TDD) | 4 | 228-03 | REQ-07, REQ-08, REQ-09, REQ-10, REQ-12 | `modules/camino/rules.ts`, `test/unit/camino-rules.test.ts` | Unit, una fila por caso de §3.1-3.6, con mutaciones |
| 228-05 | E1 | Config, estado, entrada, completar/saltear y splash en el servicio | 5 | 228-04 | REQ-03, REQ-07, REQ-08, REQ-09, REQ-10, REQ-13 | `camino/{settings,types,service}.ts`, `test/fixtures/primer-mes.ts`, `test/camino/camino-service.test.ts` | Integración del servicio: matriz encendido × marcas × fecha de inicio; los 40 casos tipo de El comienzo siguen en `viejo` |
| 228-06 | E1 | Candados del +5 y +20 cruzando los dos caminos | 6 | 228-05 | REQ-11 | `camino/aura.ts`, `onboarding/service.ts`, `aura/movement-labels.ts`, `test/camino/camino-aura.test.ts` | Concurrencia (dos pedidos a la vez), cuestionario viejo → ping pong I y al revés, 7.º paso con y sin El comienzo terminado; C verde |
| 228-07 | E1 | Rutas `/api/members/camino/*` (5), schemas, topes y manifiesto 663→668 | 7 | 228-06 | REQ-03, REQ-04, REQ-10, REQ-17 | `camino/{routes,schemas,events-service}.ts`, `app.ts`, `shared/rate-limits.ts`, `test/tenant-manifest.ts`, `iso-01-manifiesto.test.ts`, `test/camino/camino-routes.test.ts` | HTTP: 200/400/404/409, `userId` del cuerpo ignorado, lote > 20 → 400, aislamiento gimnasio 2; `lint:tenant` 0 |
| 228-08 | E1 | Capacidad `camino=2` en `/auth/me`, login y canje; versión en `member_logins` | 8 | 228-07 | REQ-05, REQ-07, REQ-08, REQ-03 | `auth/routes.ts`, `auth/schemas.ts`, `campaigns/{routes,schemas}.ts`, `segmentation/service.ts`, `test/entrada/camino-capacidad.test.ts` | Nuevo test + A y C sin cambios (REQ-05 antes y después) |
| 228-09 | E1 | `camino_step` en la cola de avisos y crons con la marca nueva | 9 | 228-08 | REQ-12, REQ-14 | `communications/{prompt-service,schemas,routes}.ts`, `jobs/notification-cron.ts`, `test/camino/camino-prompt.test.ts`, `test/camino/camino-crons.test.ts` | Una fila por combinación de avisos × clases × día; sin `camino=2` igual que hoy (C); casos «Crons» de A verdes |
| 228-10 | E2 | Tipos de contenido, parser propio de los HTML y test (063, 064, 065) | 10 | 228-09 | REQ-15 | `el-templo-app/src/modules/camino/camino-content.ts` (I-III), `src/types/camino.ts` (contenido), `test/camino/sketch-html.ts`, `test/camino/camino-content-vs-sketch.test.ts`, `src/assets/camino/*` | Test de contenido para 063-065 + test del parser |
| 228-11 | E2 | Contenido 066-069 y test de los 7 completos | 11 | 228-10 | REQ-15 | `camino-content.ts` (IV-VII), test de contenido, `src/assets/camino/*` | 47 pantallas iguales a los HTML; mutación de un texto → rojo |
| 228-12 | E3 | Máquina pura del reproductor (modos splash, ping pong, método, dev) | 12 | 228-11 | REQ-02, REQ-22 | `modules/camino/player.ts`, `modules/camino/__tests__/player.test.ts` | Unit: avanzar, saltear, «¡Correcto!»/«Casi.» sin reintento, método sin preguntas, cuerpo de completar |
| 228-13 | E3 | Pantallas Vue, `CaminoPlayerPage` y ruta `camino-dev` | 13 | 228-12 | REQ-16 | `modules/camino/{routes.ts,pages/CaminoPlayerPage.vue,components/*}`, `boot/modules.ts`, tests de fuente | Tests de fuente + chequeo SCSS + `vue-tsc` contra la base; ruta dev fuera del build de prod |
| 228-14 | E3 | Capturas de las 47 pantallas contra las aprobadas y ajustes | 14 | 228-13 | REQ-16 | `recorridos/capturas.cjs`, `recorridos/comparar.cjs`, componentes de `modules/camino/` (solo estilos) | Lámina lado a lado + % de diferencia por pantalla en `.docs/capturas-228/` |
| 228-15 | E4 | Tipos de API, `useCaminoStore`, `camino-api` y cola de eventos | 15 | 228-14 | REQ-04, REQ-06, REQ-17 | `src/types/camino.ts`, `stores/useCaminoStore.ts`, `modules/camino/{camino-api,camino-events}.ts`, tests | Unit con llamadas fallando (red, 500, 401, tope): nunca lanza, nunca frena |
| 228-16 | E4 | Decisión de entrada pura, guard y capacidad en perfil, login y canje | 16 | 228-15 | REQ-01, REQ-06, REQ-08 | `modules/camino/entry.ts`, `router/guards.ts`, `router/index.ts`, `stores/useUserStore.ts`, `stores/useAuthStore.ts`, `composables/useMagicLink.ts`, tests | Tabla por puerta con `caminoMode` nuevo/viejo/desconocido; P, R, D sin cambios |
| 228-17 | E4 | Splash en `/bienvenida`, fallar abierto F1-F11 y Guía apagada | 17 | 228-16 | REQ-02, REQ-03 | `modules/camino/routes.ts`, `CaminoPlayerPage.vue`, `utils/community-consent-view.ts`, `modules/guia/intro-auto-open.ts`, `layouts/MainLayout.vue`, tests | Unit por causa de falla; `main-layout-source.test.ts` + chequeo SCSS verdes |
| 228-18 | E4 | Recorridos de cada puerta después del cambio (encendido y apagado) | 18 | 228-17 | REQ-20, REQ-02, REQ-03 | `recorridos/puertas.cjs`, `recorridos/api-simulada.cjs` | Cada puerta antes/después; API cortada → Mi Templo; recarga a mitad del splash → Mi Templo sin splash |
| 228-19 | E5 | Tarjeta de Mi Templo con ping pongs y elección vieja/nueva | 19 | 228-18 | REQ-09, REQ-10 | `utils/camino-card-view.ts`, `modules/camino/components/CaminoCard.vue`, `modules/progression/utils/mi-templo-slots.ts`, `MiTemplo.vue`, tests | Unit de la vista (salteados juntos, varios disponibles), tests de fuente, captura |
| 228-20 | E5 | Ping pongs II-VII saltan solos desde la cola de avisos | 20 | 228-19 | REQ-12, REQ-20 | `stores/useAvisosStore.ts`, `layouts/MainLayout.vue`, `recorridos/puertas.cjs` (escenario clases), tests | Unit del store (kind nuevo, F9) + recorrido: clase → apertura → ping pong; mismo día no repite |
| 228-21 | E6 | Sentry con usuario, versión y etiquetas; evento `reached_home` | 21 | 228-20 | REQ-18, REQ-19 | `utils/sentry-context.ts`, `boot/sentry.ts`, `boot/auth.ts` o `stores/useUserStore.ts`, `MiTemplo.vue`, tests | Unit con Sentry inyectado; test de fuente de `reached_home` |
| 228-22 | E6 | Consulta diaria de quien entró y no llegó | 22 | 228-21 | REQ-18 | `modules/camino/primer-mes-diaria.sql`, `test/camino/primer-mes-diaria.test.ts` | Corre el `.sql` tal cual contra 4 casos sembrados |
| 228-23 | E7 | API del admin: objetivo en la ficha, dolor en Sin asistencia | 23 | 228-22 | REQ-13 | `members/routes.ts`, `members/service.ts`, el servicio de «Sin asistencia», tests de integración | HTTP: campos presentes, null sin dato, aislamiento por gimnasio |
| 228-24 | E7 | Admin: «Objetivo» en la ficha y «¿Qué no te funcionó?» | 24 | 228-23 | REQ-13 | `el-templo-admin/src/{pages/AlumnoDetailPage.vue,pages/ReportesPage.vue,utils/primer-mes-labels.ts,types/member.ts}`, tests | Unit de etiquetas + tests de fuente + captura |
| 228-25 | E8 | Migración 0393: líneas de rutas, 3 nombres y formatos corregidos | 25 | 228-24 | REQ-22 | `migrations/0393_metodo_rutas_formatos.sql`, `db/schema/routes.ts`, `test/migrations/0393-…test.ts` | Test de migración; textos revisados contra `228-DATOS-PROD.md` (precondición) |
| 228-26 | E8 | Ruta de catálogo de rutas y formatos (668→669) | 26 | 228-25 | REQ-22 | `camino/{catalog-service,routes,schemas}.ts`, manifiesto, `test/camino/camino-catalog.test.ts` | HTTP: solo formatos usados en clase, rutas ordenadas, gimnasio 2 aislado |
| 228-27 | E8 | El método: portada nueva y 7 capítulos sin preguntas | 27 | 228-26 | REQ-22 | `anatomy/pages/GuiaHomePage.vue`, `modules/camino/routes.ts` (`metodo-capitulo`), `CaminoPlayerPage.vue` (modo método), tests | Encendido / apagado / sin `camino`; modo método no llama a la API; `oraculo-home-source.test.ts` verde |
| 228-28 | E8 | Listas de rutas y formatos, links y capturas para Franco | 28 | 228-27 | REQ-22, REQ-16 | `modules/camino/pages/{MetodoRutasPage,MetodoFormatosPage}.vue`, `camino-content.ts` (`METODO_COPY`, `METODO_LINKS`), store/llamada del catálogo, tests | Unit + fuente + capturas en `.docs/capturas-228/metodo/` |
| 228-29 | Cierre | Correr todo R-07, `228-UAT.md` y tabla final decisión → requisito → test | 29 | 228-28 | REQ-01 … REQ-22 | `.planning/phases/228-…/228-UAT.md`, `228-29-SUMMARY.md` | A, C, P, R, D; suite de la app; `tsc`/`vue-tsc`; `lint:tenant`; recorridos de cada puerta; capturas vs aprobadas; consulta diaria contra datos de test |

Notas para los planificadores:
- Ningún plan hace push, bump de versión, `drizzle-kit`, `db:push`/`db:migrate`, ni instala nada. El cuestionario
  viejo (`modules/onboarding/` en la app, `/onboarding/*` en la API) solo se toca en 228-06 (candado del +5, T-09).
- La tabla final de 228-29 parte de la tabla «decisión → requisito → test» del CONTEXT y reemplaza cada «Test» por el
  archivo y el nombre del `it` real.
- Textos sin sketch (`CAMINO_CARD_COPY`, `METODO_COPY`, líneas de rutas): se marcan [BORRADOR] y van al UAT.

## OUTLINE COMPLETE
