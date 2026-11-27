# Fase 219 — Reglas, contrato y lecciones para los ejecutores

Lectura obligatoria antes de ejecutar cualquier plan de la fase 219.

1. **Las reglas de `218-EJECUTORES.md` valen tal cual** (dónde se trabaja, reglas duras, comandos de
   verificación, lecciones heredadas y lecciones de la 218). Leerlo entero. Donde dice "fase 218" o
   "directorio de la fase 218", leer "219" y `.planning/phases/219-encuentros/`.
2. Este documento suma: el **contrato** que comparten API, app y admin (una sola fuente de verdad: si un
   plan y este contrato difieren, manda el contrato y se informa el desvío), las reglas propias de la fase y
   la sección de lecciones que completa el orquestador.
3. Decisiones de Franco: `219-CONTEXT.md` (D-01 a D-29; D-29 reemplaza a D-04 y D-26). Diseño:
   `219-UI-SPEC.md`. Mapa de código: `219-PATTERNS.md`. Decisiones que tomó el planificador:
   `219-DECISIONES-PLANIFICADOR.md` (numeradas, citadas en los planes como "DP-n").

## Reglas propias de la fase

- Migraciones de la fase: `0364_encuentros.sql` (plan 01) y `0365_aura_source_encuentro.sql` (plan 03).
  Re-verificar el número en el momento (`git fetch origin`, última migración de `origin/master`,
  `origin/staging`, `/home/franco/projects/et-bot-sp` y `/home/franco/projects/et-192-tren`). Si el número
  está tomado, usar el libre siguiente y reemplazarlo en el nombre, en el test y en el SUMMARY.
- PROHIBIDO `pnpm db:migrate`, `pnpm db:push` y cualquier `drizzle-kit`. Las migraciones las aplica
  `test/setup.ts` en las bases de test.
- No se instala nada. El selector de fechas del admin es `q-date multiple` (Quasar, ya instalado). El
  calendario del mes es una grilla CSS propia.
- Textos que ve el alumno: nunca "evento" ni "ranking"; siempre "encuentro". Paleta cálida, sin azul;
  dorado solo para Aura. Todos los textos de la app en `el-templo-app/src/constants/encuentros-copy.ts`,
  los del admin en `el-templo-admin/src/constants/encuentros-copy.ts` y los de los avisos en
  `el-templo-api/src/modules/notifications/types.ts` (`ENCUENTRO_NOTICE_COPY`) (D-25).
- Aspecto separado de la lógica (D-23): los componentes reciben un modelo de vista armado por funciones
  puras (`el-templo-app/src/utils/encuentro-view.ts`).
- El admin no tiene vitest: sus tests en `src/utils/__tests__/` se escriben pero no se corren, y **cada
  archivo de test nuevo del admin suma un `TS2307` esperado** en `vue-tsc` (no encuentra `vitest`), igual
  que los 9 que ya están en la línea de base. Ese `TS2307` en un test nuevo NO cuenta como error nuevo.
- Tests de integración: un alumno de `registerUser` NO queda `users.status = 'activo'`. Todo caso "feliz" usa
  `seedActiveMember` (o `seedMemberWithPlan` si además tiene que ver la lista con nombres) de
  `test/encuentros/_fixtures.ts` (plan 04); el alumno no activo se arma con `setUserStatus(..., 'inactivo')`.
- Paso a paso del admin (planes 15 y 16): cada paso es un componente en
  `el-templo-admin/src/components/comunidad/wizard/` que recibe `form` y `editing`, emite `patch` y nunca muta
  la prop; `EncuentroWizard.vue` aplica los parches con `Object.assign(form, patch)`.
- La barra fija de la página del encuentro va en `q-page-sticky` (plan 12): nunca `position: fixed` propio,
  para no tapar la barra de abajo de la app.
- Commits: `feat(219-NN): ...`, `test(219-NN): ...`, `docs(219-NN): ...`. `git add` por ruta explícita.
  Prettier sobre los archivos tocados ANTES de `git add` y antes de los greps de aceptación.

## Contrato de datos (migración 0364, módulo `encuentros`, tablas strict)

| Tabla | Para qué | Columnas |
|---|---|---|
| `encuentro_grupos` | Lo que se fija al publicar y no se edita después (DP-1) | `id`, `tenant_id`, `signup_mode` ENUM('asisto','reservable') default 'asisto', `schedule_id` NULL FK `schedules` ON DELETE SET NULL, `aura_amount` TINYINT NOT NULL default 1 (0 a 5), `who_can_join` ENUM('activos','todos') default 'activos', `notify_on_publish` TINYINT(1) NOT NULL default 1, `publish_push_queued_at` TIMESTAMP NULL, `created_by` NULL FK `users` ON DELETE SET NULL, `created_at`, `updated_at` |
| `encuentros` | Cada fecha es un encuentro (D-29). `/encuentros/:id` usa este id | `id`, `tenant_id`, `group_id` FK `encuentro_grupos` ON DELETE CASCADE, `title` VARCHAR(80), `description` VARCHAR(600), `what_to_bring` VARCHAR(200) NULL, `cover_kind` ENUM('dibujo','foto') default 'dibujo', `cover_key` VARCHAR(20) NULL, `cover_url` VARCHAR(500) NULL, `encuentro_date` DATE, `start_time` VARCHAR(5) ("HH:MM"), `arrival_time` VARCHAR(5) NULL, `branch_id` NULL FK `branches` (sin cascada), `place_name` VARCHAR(80) NULL, `place_address` VARCHAR(120) NULL, `capacity` INT NULL, `scope_branch_ids` JSON NOT NULL, `timezone` VARCHAR(50) NOT NULL, `status` ENUM('activo','cancelado') default 'activo', `cancelled_at` TIMESTAMP NULL, `changed_fields` JSON NULL, `changed_at` TIMESTAMP NULL, `previous_place` VARCHAR(200) NULL, `reminder_queued_at` TIMESTAMP NULL, `last_call_queued_at` TIMESTAMP NULL, `created_by` NULL FK `users` SET NULL, `created_at`, `updated_at` |
| `encuentro_inscripciones` | Una fila por cada vez que alguien se anota (DP-2) | `id`, `tenant_id`, `encuentro_id` FK `encuentros` CASCADE, `user_id` FK `users` CASCADE, `status` ENUM('asiste','espera','baja'), `waitlist_position` INT NULL, `signed_at` TIMESTAMP default now, `promoted_at` NULL, `left_at` NULL, `live_slot` TINYINT GENERATED (1 si `status` IN ('asiste','espera'), si no NULL) VIRTUAL, UNIQUE `uq_encuentro_inscripciones_tenant_live` (`tenant_id`,`encuentro_id`,`user_id`,`live_slot`) |

Drizzle: `schema.encuentroGrupos`, `schema.encuentros`, `schema.encuentroInscripciones` en
`el-templo-api/src/db/schema/encuentros.ts`.

## Contrato de Aura

- Fuente nueva `encuentro` (migración 0365), fuera del tope diario y fuera de la celebración (DP-7, DP-8, DP-9).
- Referencias (`el-templo-api/src/modules/encuentros/rules.ts`): `ENCUENTRO_AURA_REFERENCE = { asisto: "encuentro_asisto", baja: "encuentro_baja" }`. `reference_id` = id de la fila de `encuentro_inscripciones`.
- Al anotarse (o al salir de la espera): `awardInTransaction` con `amount = aura_amount` (si > 0 y el módulo `templo-gamification` está prendido). Al darse de baja: `awardInTransaction` con `amount = -(monto de la fila encuentro_asisto de ESA inscripción)`; si esa fila no existe, no se escribe nada (DP-10).
- Textos del detalle de Aura: "Pusiste "Asisto": {título}" y "Te diste de baja: {título}"; sin título (fila borrada): "Encuentro".

## Contrato de la API del alumno (`/api/members/encuentros`, plantilla de tipos para app y servidor)

Errores con código (`el-templo-api/src/modules/encuentros/errors.ts`), cuerpo `{ error, message, code }`:

| code | HTTP | cuándo |
|---|---|---|
| `ENCUENTRO_NO_ENCONTRADO` | 404 | no existe, otro gimnasio, no convocado a la sede de quien mira (y sin inscripción viva), o cancelado sin inscripción viva |
| `ENCUENTRO_NO_HABILITADO` | 403 | `who_can_join = 'activos'` y quien mira no tiene `users.status = 'activo'` |
| `ENCUENTRO_EMPEZADO` | 409 | anotarse o darse de baja después de la hora de inicio |
| `ENCUENTRO_LLENO` | 409 | tocó "Asisto" (`waitlist` falso) y el cupo está lleno (DP-13) |
| `ENCUENTRO_CANCELADO` | 409 | anotarse o darse de baja de una fecha cancelada |
| `ENCUENTRO_RESERVABLE` | 409 | anotarse por esta vía a un reservable (va por Reservas) |

Rutas:

- `GET /next` → `{ encuentro: MemberEncuentro | null }`
- `GET /:id` → `MemberEncuentro`
- `GET /:id/attendees` → `EncuentroAttendeesView` (solo modo asisto; un reservable da 404)
- `POST /:id/attend`, body `{ waitlist?: boolean }` → `AttendResult` (200; idempotente: si ya está anotado o en espera devuelve su estado)
- `DELETE /:id/attend` → `LeaveResult` (200; idempotente: sin inscripción viva devuelve `auraRemoved: 0`)

```ts
type EncuentroMode = 'asisto' | 'reservable'
type ChangedField = 'fecha' | 'hora' | 'lugar'
interface MemberEncuentroFace { firstName: string; lastInitial: string | null; photoUrl: string | null; photoId: number | null; isMe: boolean }
interface MemberEncuentro {
  id: number; groupId: number; groupSize: number            // groupSize = fechas activas del grupo
  title: string; description: string; whatToBring: string | null
  cover: { kind: 'dibujo' | 'foto'; key: string | null; url: string | null }
  date: string; startTime: string; arrivalTime: string | null; timezone: string   // "YYYY-MM-DD", "HH:MM"
  place: { branchId: number | null; name: string; address: string | null; previousName: string | null }
  mode: EncuentroMode; scheduleId: number | null
  auraAmount: number                                        // 0 en reservable
  whoCanJoin: 'activos' | 'todos'
  capacity: number | null; goingCount: number; waitlistCount: number
  status: 'activo' | 'cancelado'; started: boolean
  change: { fields: ChangedField[]; at: string } | null    // solo si quien mira tiene inscripción viva y no empezó
  viewer: {
    state: 'none' | 'asiste' | 'espera' | 'reservado'       // en reservable: reservado o espera salen de bookings (DP-21)
    waitlistPosition: number | null
    eligible: boolean                                       // D-10
    auraEarned: number                                      // Aura vigente de su inscripción viva
    visible: boolean                                        // aparece en quiénes van
    canSeeList: boolean; listReason: 'ok' | 'sin_plan' | 'oculto'
  }
  faces: MemberEncuentroFace[]                              // hasta 6, vacío si no puede ver la lista
  listAvailable: boolean                                    // reservable a más de 31 días: false (DP-22)
  otherDates: Array<{ id: number; date: string; startTime: string; status: 'activo' | 'cancelado'; viewerState: 'none' | 'asiste' | 'espera'; full: boolean }>
}
interface EncuentroAttendeesView {                          // espejo de SlotAttendeesView + 4 campos
  total: number; canSeeList: boolean; reason: 'ok' | 'sin_plan' | 'oculto'
  attendees: Array<{ firstName: string; lastInitial: string | null; photoUrl: string | null; photoId: number | null; aura: number | null; isMe: boolean }>
  hiddenCount: number; viewer: { visible: boolean; noticeSeen: boolean }
  capacity: number | null; waitlistCount: number; title: string; date: string
}
interface AttendResult { state: 'asiste' | 'espera'; waitlistPosition: number | null; auraAwarded: number; goingCount: number; waitlistCount: number }
interface LeaveResult { auraRemoved: number; goingCount: number; waitlistCount: number }
```

## Contrato de la API del admin (`/api/admin/encuentros`)

Lectura: `owner`, `admin`, `admin_sede` (solo encuentros que convocan alguna de sus sedes, DP-34).
Escritura: solo `owner` y `admin` (D-19). Errores: `handleServiceError` (400/403/404 con mensaje en español).

- `GET /?from=YYYY-MM-DD&to=YYYY-MM-DD` (hasta 62 días) → `{ encuentros: AdminEncuentroSummary[] }`. En un reservable, `goingCount`/`waitlistCount`/`capacity` salen de las reservas de su horario en esa fecha (DP-45); en "Asisto", de `encuentro_inscripciones`. Igual en `GET /:id` y `PATCH /:id`.
- `GET /schedules` → `{ schedules: Array<{ id; activityName; branchId; branchName; dayOfWeek /*1..6*/; startTime; capacity }> }`
- `GET /:id` → `AdminEncuentroDetail`
- `POST /` body `CreateEncuentroBody` → 201 `{ groupId: number; encuentroIds: number[] }`
- `PATCH /:id` body `UpdateEncuentroBody` → 200 `AdminEncuentroDetail`
- `POST /:id/cancel` → 200 `{ id: number; status: 'cancelado'; notified: number }`
- `POST /:id/dates` body `{ dates: string[] }` → 201 `{ encuentroIds: number[] }`
- `GET /:id/attendees` → `{ going: Array<{ userId; firstName; lastName; branchName; signedAt; hidden }>; waitlist: Array<{ userId; firstName; lastName; branchName; position }> }` (reservable: 400, el admin usa `GET /api/admin/scheduling/schedules/:scheduleId/detail?date=`)
- `POST /cover-upload-url` body `{ filename }` → `{ uploadUrl; publicUrl }` (503 sin R2), prefijo `encuentros/portadas`

```ts
interface AdminEncuentroSummary { id: number; groupId: number; groupSize: number; title: string; date: string; startTime: string; mode: EncuentroMode; status: 'activo' | 'cancelado'; capacity: number | null; goingCount: number; waitlistCount: number; placeLabel: string; scheduleId: number | null }
interface CreateEncuentroBody {
  title: string; description: string; whatToBring?: string | null
  mode: EncuentroMode; scheduleId?: number | null
  capacity?: number | null; auraAmount: number; whoCanJoin: 'activos' | 'todos'
  dates: string[]; startTime: string; arrivalTime?: string | null
  placeBranchId?: number | null; placeName?: string | null; placeAddress?: string | null
  scopeBranchIds: number[]
  coverKind: 'dibujo' | 'foto'; coverKey?: string | null; coverUrl?: string | null
  notifyOnPublish: boolean
}
type UpdateEncuentroBody = Partial<Pick<CreateEncuentroBody, 'title' | 'description' | 'whatToBring' | 'startTime' | 'arrivalTime' | 'placeBranchId' | 'placeName' | 'placeAddress' | 'capacity' | 'scopeBranchIds' | 'coverKind' | 'coverKey' | 'coverUrl'>> & { date?: string }
interface AdminEncuentroDetail extends AdminEncuentroSummary {
  description: string; whatToBring: string | null
  coverKind: 'dibujo' | 'foto'; coverKey: string | null; coverUrl: string | null
  arrivalTime: string | null; placeBranchId: number | null; placeName: string | null; placeAddress: string | null
  scopeBranchIds: number[]; auraAmount: number; whoCanJoin: 'activos' | 'todos'; notifyOnPublish: boolean
  timezone: string; groupDates: Array<{ id: number; date: string; status: 'activo' | 'cancelado' }>
  scheduleDayOfWeek: number | null                          // 1..6 del horario en reservables, null en "Asisto" (DP-46)
}
```

## Contrato de avisos (D-21)

| Aviso | `inbox_kind` | categoría | `inbox_ref_id` | vía | a quién |
|---|---|---|---|---|---|
| Al publicar (uno por grupo) | `encuentro_publicado` | `anuncios` | id del grupo | lote en el tick | activos de las sedes convocadas con token (DP-24) |
| Recordatorio (día anterior 10:00) | `encuentro_recordatorio` | `entrenamiento` | id del encuentro | lote en el tick | inscripciones `asiste` (solo modo asisto) |
| Último llamado (3 días antes 10:00) | `encuentro_ultimo_llamado` | `anuncios` | id del encuentro | lote en el tick | activos convocados sin inscripción viva (solo modo asisto, DP-26) |
| Cambio de fecha, hora o lugar | `encuentro_cambio` | `entrenamiento` | sin ref (Hallazgo 7) | `queueAdHocNotification` | inscripciones vivas |
| Cancelación | `encuentro_cancelado` | `entrenamiento` | id del encuentro | `queueAdHocNotification` | inscripciones vivas |
| Conseguiste lugar | `encuentro_lugar` | `entrenamiento` | id de la inscripción | `queueAdHocNotification` | la promovida |

Todos con `destination = { type: 'app_section', section: 'mi_templo', whatsappText: null }` y
`route = '/encuentros/<id del encuentro>'` (`routeOverride` en `QueueAdHocInput`, plan 02). La app vieja
abre Mi Templo; la nueva abre la página (Hallazgo 1). Textos: `ENCUENTRO_NOTICE_COPY` en
`notifications/types.ts`.

## Lecciones de la fase 219

(El orquestador agrega acá una línea por plan ejecutado.)

- (plan 01) Schema en `el-templo-api/src/db/schema/encuentros.ts`: `encuentroGrupos`, `encuentros`, `encuentroInscripciones` (tipos `EncuentroGrupoRow`, `EncuentroRow`, `EncuentroInscripcionRow`). `encuentroInscripciones.liveSlot` es columna generada: nunca se escribe. Inscripción viva duplicada (`asiste`/`espera`) da `ER_DUP_ENTRY`; las bajas quedan como historial y volver a anotarse es fila nueva. Migración 0364 tomada; la 0365 es del plan 03.
- (plan 01) SQL crudo en tests sobre tablas strict: `tenant_id = ?` en CADA `WHERE` de SELECT/UPDATE/DELETE (el sentinel lanza con `WHERE id = ?` solo). Para sembrar alumnos en tests de migraciones sirve `createTestMember` (modelo 0349).
- (plan 01) `encuentros.branchId` no tiene cascada: un test que crea una sede con encuentros borra los encuentros antes que la sede en `afterAll`.
- (plan 01) Conteos fijos de tenancy ahora 142/147/142; `tenant-tables`, `0192-0195` y `0196` quedaron "para CI" (setup colgado). Un vitest largo puede pasar a segundo plano a los ~180 s aunque se pase `timeout: 600000`: esperar la notificación, no relanzar.
- (plan 02) Reglas puras en `el-templo-api/src/modules/encuentros/rules.ts`: `decideAttend({capacity, going, wantsWaitlist})` → `"asiste" | "espera" | "lleno"`; `slotsToPromote`, `shouldSendLastCall`; `reminderSendAt(date, tz)` / `lastCallSendAt(date, tz)` → `Date`; `hasStarted(now, date, startTime, tz)`; `validateEncuentroDates({dates, today, mode, scheduleDayOfWeek})` → `string | null` (`today` = `todayInTz` del llamador); `diffChangedFields` / `mergeChangedFields`; `isOwnCoverUrl(url, base)`; formatos `longDateEs`, `shortDateEs`, `weekdayDayEs`, `displayTime`, `placeLabel` (placeName > branchName > ""), `canJoin`. `validateTimes`: la llegada tiene que ser ANTERIOR al inicio.
- (plan 02) Errores: `new EncuentroError("ENCUENTRO_LLENO")` y `sendEncuentroError(err, reply, request.log, "accion")` (`encuentros/errors.ts`); lo demás cae en `handleServiceError`.
- (plan 02) Avisos: `ENCUENTRO_NOTICE_COPY` recibe strings YA formateados (`longDateEs`, `weekdayDayEs`, `displayTime`). Para abrir la página: `queueAdHocNotification({... destination: mi_templo, routeOverride: "/encuentros/<id>"})`. Unit tests de la API: `--config vitest.config.unit.ts`.
- (plan 03) Ledger de Aura: `sourceType: "encuentro"`, `referenceType` = `ENCUENTRO_AURA_REFERENCE.asisto` o `.baja`, `referenceId` = id de la INSCRIPCIÓN (alta y baja comparten `reference_id`, se distinguen por `reference_type`). `awardInTransaction` ya acepta `"encuentro"`; el monto se pasa explícito (`aura_config` es solo espejo). `encuentro` está fuera de `DAY_CAP_APP_SOURCES` y de la celebración; la baja (negativa) resta del total mostrado.
- (plan 03) Sembrar encuentros en integración: `tenantValues({tenantId}, {})` para el grupo; cada fecha necesita `scopeBranchIds: []` y `timezone`. `cleanAllTestData` ya limpia las tres tablas. `test/setup.ts` a veces arranca (~130 s): vale el intento único.
- (plan 04) `tsc -p tsconfig.test-check.json` se queda sin memoria y el grep sale vacío (falso verde): correrlo con `NODE_OPTIONS=--max-old-space-size=8192` y `timeout 500`.
- (plan 04) Servicio admin: `EncuentrosAdminService.buildDetail(ctx, {encuentro, group})` → `AdminEncuentroDetail` sin otra consulta; `adminDetailResponseSchema` (en `encuentros/schemas.ts`) sirve para el PATCH; `loadEncuentroWithGroup(db, ctx, id, {forUpdate})` acepta transacción. Conteos: `liveCountsByEncuentro` (asisto) y `reservableSlotCounts` (reservable, clave `slotKey(scheduleId, date)`), cuentas borradas fuera. Exportados: `touchesBranches(row, enforcedBranchIds(scope))` (filtro admin_sede) e `isRealDate` (se valida fecha real, el patrón deja pasar 02-31).
- (plan 04) Con sede como lugar, `placeName`/`placeAddress` quedan NULL. En reservable se fuerzan hora, lugar, llegada NULL, cupo NULL y Aura 0; las sedes convocadas salen del body. Reservable con horario borrado → conteos 0, capacity null.
- (plan 04) Fixtures `test/encuentros/_fixtures.ts`: `seedActiveMember`, `seedMemberWithPlan` (acepta `planId`), `setUserStatus`, `seedSchedule`, `seedBooking`, `seedEncuentro`, `seedInscripcion`, `validCreateBody(branchId, overrides, tz)`, `ownerToken`, `firstBranch`, `ENC_CTX`. `admin@test.com` es owner. Sede B propia: crear en `beforeAll`, borrar en `afterAll` DESPUÉS de `cleanAllTestData`. Lecturas de tablas strict con `tenantWhere`, también las de TENANT_DOS. Baseline ISO-01 ahora 613. Helper `post()` de tests: `payload: object`.
- (plan 05) BLOQUEO PRIMERO: en toda transacción que lea cupos, `loadEncuentroWithGroup(tx, ctx, id, {forUpdate: true})` va ANTES de cualquier SELECT común (si no, la foto REPEATABLE READ queda fijada antes del lock y hay sobrecupo con pedidos simultáneos; pasó en el caso 7 del 05). El plan 07 lo necesita al subir el cupo o editar.
- (plan 05) Promoción: `promoteEncuentroWaitlist(tx, ctx, aura, {encuentro, group, auraOn, now})` → `[{inscripcionId, userId}]`; aviso DESPUÉS del commit con `notifyPromoted(fastify, ctx, {userId, inscripcionId, encuentroId, title, date})`. `ENCUENTRO_DESTINATION` y `encuentroRoute(id)` en `encuentros/notices.ts`. Aura: `awardAsisto` / `reverseAsisto`; `auraRemoved` es positivo.
- (plan 05) `new AuraService(fastify.db)` (sin logger: pide `Logger` de pino). El POST de Asisto exige body objeto: la app manda `{}`. Sin device token el aviso cae a `member_notifications` (kind `encuentro_*`, route `/encuentros/<id>`, `destination_section` `mi_templo`).
- (plan 05) DELETE sin inscripción viva → 200 con ceros. Orden de rechazos de `attend`: viva existente (idempotente), 404 no convocado, 409 reservable, 409 cancelado, 409 empezado, 403 no habilitado, 409 lleno. Tests: "no convocado" = `scopeBranchIds: [branchA + 100000]`; TENANT_DOS con `tenantValues({tenantId: TENANT_DOS}, ...)` + `seedSecondTenant` después de `cleanAllTestData`. Baseline ISO-01 ahora 615.
- (plan 06) Tipos para la app exportados desde `encuentros/schemas.ts`: `MemberEncuentro`, `MemberEncuentroFace`, `EncuentroAttendeesView` (schemas con helper `strictObject`). `buildEncuentroAttendees(fastify, ctx, userId, {encuentroId, todayLocal, limit?, state?})` pone a quien mira primero y calcula `hiddenCount` sobre la lista completa. La ruta `/next` va antes de `/:id`; el 404 de visibilidad sale de `loadVisible`.
- (plan 06) Contrato de la página: `place.previousName` solo viaja con `change` (anotado y antes del inicio); en reservable `waitlistCount` es 0 y el estado 'espera' de quien mira sale de su reserva en `lista_espera`; reservable sin horario → `goingCount` 0, `capacity` null, `listAvailable` false; `otherDates` incluye una fecha cancelada solo si quien mira tiene inscripción viva en ella; cancelado que ya empezó → 404. `viewer.auraEarned` = `auraAwardedForReference(db, ctx, userId, "encuentro", ENCUENTRO_AURA_REFERENCE.asisto, inscripcionId)`.
- (plan 06) Tests: caras con `seedMemberWithPlan`; ocultar con `guardarPartes`; `createTestMember` sin plan da `listReason: 'sin_plan'`. Baseline ISO-01 ahora 618 (`iso-01-manifiesto` queda para CI).
- (plan 07) Gestión admin: `updateEncuentro(ctx, id, body, now?)`, `cancelEncuentro`, `addDates(ctx, id, dates, userId, now?)`, `listAdminAttendees(ctx, scope, id, now?)` (apellido completo por consulta propia). Avisos: `notifyEncuentroChange(fastify, ctx, {encuentroId, title, fields, placeLabel, startTime, date}, userIds)` y `notifyEncuentroCancelled` (devuelven cuántos se encolaron). Validaciones compartidas en `admin-service.ts`: `cleanTitle`, `cleanDescription`, `cleanWhatToBring`, `cleanCapacity`, `resolveCover` (+ privados `assertScope`, `resolvePlace`): reusarlas.
- (plan 07) Contrato del PATCH para el admin UI: mandar SOLO los campos que cambian; `placeBranchId` no nulo = sede, `placeName` sin sede = lugar escrito; modo, horario, Aura y `whoCanJoin` no se editan (Ajv los descarta; si son lo único → 400 "No hay nada para cambiar."). Reservable: cualquier campo de hora/lugar/cupo → 400; con reservas en la fecha no se mueve; sin avisos propios (`notified` 0). Mover a un día donde el grupo ya tiene otra fecha activa → 400.
- (plan 07) `admin-edit.test.ts` (18) e `iso-01-manifiesto` (baseline 622) quedaron para CI.
- (plan 08) API terminada. Avisos programados: `queueDueEncuentroPushes(db, ctx, log, now)` → `{published, reminders, lastCalls, queued, skipped, failed}`, enganchado en el tick de `notification-cron.ts` (sin cron nuevo, CON-04 igual). Reservables: solo aviso de publicación. Una inscripción `baja` cuenta como sin inscripción viva (recibe último llamado). `seedEncuentro` acepta `createdAt` pero no `arrivalTime` (UPDATE posterior).
- (plan 09) App: `otherDates` del servidor NO incluye la fecha actual → usar `allDateChips(e)` (suma la actual, ordena, `[]` sin grupo). `relativeFutureLabel(date, now, e.timezone)`. Store: `attend(id, { waitlist })` manda `{}`; los errores de `loadDetail`/`attend`/`leave` se propagan → leerlos con `errorCodeOf` / `errorStatusOf` (exportados del store) + `errorMessageForCode(code, 'attend' | 'leave')`. `attend`/`leave` ya refrescan la tarjeta con `refreshNext()`.
- (plan 09) Vista (`src/utils/encuentro-view.ts`): `changeNotice(e)` → `{ kind, icon, title, detail }` (tarjeta usa `title`, página `title` + `detail`); `cardFaceCount(e, encuentroCtaState(e))`; `dateBadge`, `pageKicker`, `attendeesSubtitle`, `mapsUrlFor`, `longDateEs`; confirmaciones `leaveConfirm(auraEarned)` y `ENCUENTROS_COPY.leaveWaitlistConfirm`. `auraPill` solo antes de anotarse o anotado con `auraEarned > 0`. `displayTime` exportado desde `attendees-view.ts`. vue-tsc app sigue en 20.
- (plan 10) `useEncuentroActions()` → `{ busyId, attend(e, waitlist), leave(e), goToReservas(e), openEncuentro(id), cleanup() }`; la página llama `cleanup()` en su propio `onUnmounted`. `attend` → `'ok' | 'lleno' | 'error'` (ante `ENCUENTRO_LLENO` ya recarga `store.load()`; la página además recarga su detalle); `leave` → `'ok' | 'cancelled' | 'error'`; con `busyId !== null` devuelven `'error'` sin avisar.
- (plan 10) PENDIENTES para planes siguientes: `openEncuentro` hace `router.push({ name: 'encuentro', params: { id } })` y esa ruta la registra el plan 12; `goToReservas` manda `?fecha=&horario=` y Reservas los lee recién en el plan 13.
- (plan 10) `EncuentroCard` es presentacional (props `encuentro`, `kicker`, `now`, `busy`; emite `open`, `attend(waitlist)`, `reserve`) y la reusa la 221. `EncuentroCover` recibe `cover: MemberEncuentro['cover']`; `ENCUENTRO_COVERS` entre marcas `espejo:inicio`/`espejo:fin` se copia idéntico al admin (plan 14/15). Mi Templo: clave `'encuentro'` en `CardKey`/`MI_TEMPLO_CARD_KEYS`; `resolveMiTemploSlots` exige `encuentro: { loaded, ok, count }`. En plantillas, handlers como funciones del script (las flechas inline pierden el narrowing de TS). La constante de carga es `ENCUENTROS_COPY.loadingCard`.
- (plan 11) Hoja: `<AttendeesSheet :source="{ kind: 'encuentro', encuentroId, title, date, capacity, ctaState: encuentroCtaState(e) }" @attend="(waitlist) => …" @reserve="…" />`; se cierra sola después de emitir. En la página (plan 12): `@attend` → `useEncuentroActions().attend(e, waitlist)`, `@reserve` → `goToReservas(e)`. Para un RESERVABLE no se usa `kind: 'encuentro'` (404): se pasa el `kind: 'slot'` del horario. Helpers nuevos en `utils/attendees-view.ts`: `encuentroSheetFooter(ctaState)`, `encuentroHiddenNotice({reason,total})`, `encuentroSheetSubtitle` (delega en `attendeesSubtitle`; hay import circular inocuo entre `attendees-view` y `encuentro-view`: no evaluar nada al cargar módulo). `lastInitial` llega `null` en encuentros (la hoja normaliza con `?? ''`).
- (plan 12) Ruta `encuentro` registrada (`/encuentros/:id`, `EncuentroPage.vue`); `resolveTapRoute` acepta solo `/^\/encuentros\/\d+$/` antes del destino de sección. La página recarga con `load(true)` (silencioso) tras toda acción: 404 → "no disponible", error de red conserva lo visible. Reservable: hoja con `kind: 'slot'` + `scheduleId` (sin `scheduleId` o `listAvailable` falso, no hay hoja). Para el plan 13: "Reservar" y "Ver en Reservas" ya mandan `?fecha=&horario=` vía `goToReservas`. UAT pendiente en dispositivo: safe-area de la ficha de fecha y barra sobre el `q-footer`.
- (plan 13) App terminada. Salto a Reservas: `parseReservasDeepLink(route.query)` / `deepLinkWeekAndDay(date)` en `src/utils/reservas-deep-link.ts` (domingo → `null`); `goToReservas` manda `fecha`, `horario` y `sede` (de `e.place.branchId`, se omite si null); `deepLinkWeekPinned` evita que el cambio de zona de sede vuelva a "hoy"; el resalte corre al final de `loadGrid` con `nextTick`. UAT: alumno multisede con fecha de otra semana y Reservas sin query igual que antes.
- (plan 14) Base admin (`el-templo-admin/src`): form con `emptyWizardForm(date?)` / `formFromDetail(detail)`; al elegir horario parchear `scheduleId`, `scheduleDayOfWeek`, `startTime` y llamar `reconcileDatesWithSchedule(dates, dow)` → `{ kept, removed }` (nota con `COPY.removedDateNote(longDateEs(iso), weekdayLongEs(iso))`). `q-date` usa "YYYY/MM/DD" y el form ISO (`qdateToIso`, `isoToQdate`); `options` = `(d) => isDateSelectable(d, { today, mode, scheduleDayOfWeek, selected: form.dates, single: editing })` con `today` = día local de la sede. `stepErrors(form, step, ctx)` (pasos 1-7, `ctx` = `{ editing, goingCount, branches, schedules }`), `missingForPublish` (pasos 1-6). `toUpdateBody` puede dar `{}` → NO llamar al PATCH. `summaryPhrase` → partes con `step`/`missing` (oración = `parts.map(p => p.text).join('')`); `autoNotices` → `{ key, text, on }`. Calendario: `monthRange` → rango para `list(from, to)`; `slotDetail` → `SlotDetailView`. `EncuentroCardPreview` con `variant: 'card' | 'cover'`.
- (plan 14) vue-tsc admin ahora 38 = 36 + 2 TS2307 de tests nuevos. Los tests del admin SE PUEDEN correr con el vitest de la app usando la config temporal `/tmp/claude-1000/-home-franco-projects-el-templo/53b0a0d0-5f3c-49b5-afd0-b69e746becf2/scratchpad/vitest.admin-check.config.mjs` (sin instalar nada); hacerlo una vez por plan con tests nuevos.
- (plan 15) CORRIGE al plan 14: la nota de fechas quitadas es `COPY.removedDateNote(longDateEs(iso), scheduleWeekdayName(dow))` (día del HORARIO, no `weekdayLongEs(iso)`).
- (plan 15) Para sumar pasos 4-7 en `EncuentroWizard.vue`: `v-else-if="step === 3..6"` en `.enc-step-area`; botón Publicar/Guardar en `.enc-foot` (`Siguiente` tiene `v-if="step < WIZARD_STEPS.length - 1"`); emitir `published` / `saved`; para el PATCH guardar `formFromDetail(detail)` como `initial` de `toUpdateBody`. `ctx` ya trae `editing`, `goingCount`, `branches`, `schedules` (los horarios también se cargan al editar un reservable). Estilos: cada paso hace `@import 'src/css/encuentros';` y usa los mixins `.enc-*` de `src/css/_encuentros.scss`. `q-popup-proxy` con `no-parent-event` y `v-model`. Cambiar de modo borra `scheduleId`/`scheduleDayOfWeek`/`startTime`; elegir horario vacía `arrivalTime`. Grep trampa: `props.form.x =` coincide con `===` (usar `computed` local) y `repeat(` de CSS coincide con "repeat".
- (plan 16) Paso a paso completo pero SIN montar: `EncuentroWizard.vue` emite `published({ firstDate, count })` (primera fecha ordenada, sirve para saltar de mes), `saved(detail)` y `exit` (también cuando "Guardar" no tenía cambios). La pestaña (planes 17-18) los escucha. Vista previa: `previewInputs(form, ctx)` y `placeLabelOf(form, ctx)` de `utils/encuentro-wizard.ts` con `v-bind` a `EncuentroCardPreview`. Errores del servidor: `serverMessage(err)` local del wizard usa `response.data.message` (`extractError` devuelve "Request failed with status code…" ante `AxiosError`). En edición, las sedes convocadas solo se suman. vue-tsc admin sigue 38.
- (plan 17) `EncuentroPanel` (props `selected`, `upcomingItems` = `upcoming(list, today, 30, 5)`, `canWrite`, `today`; emite `select(e)`, `edit(detail)`, `changed()`) trae su propio `EncuentroAnotadosDialog`; mide 368 y debajo de 1024 px pasa a ancho completo. `canWrite` = rol en `COMUNIDAD_ENCUENTROS_WRITE_ROLES`. En `ComunidadPage` falta la `q-tab`/`q-tab-panel` de `COMUNIDAD_TABS.encuentros` con `canSeeEncuentros` (`COMUNIDAD_ENCUENTROS_ROLES`) y sumarla a `visibleTabs`. Tras `changed`, volver a pedir el mes con `monthRange` y reemplazar `selected` por el del mismo `id` en la lista nueva (o null). `serverMessage` está duplicado en panel y wizard (aceptado).
- (plan 18) Código completo. Pestaña Encuentros montada en `ComunidadPage` (calendario + panel + wizard). "Hoy" del calendario = día local de la primera sede real con zona (fallback Buenos Aires). Solo un día sin barras abre el alta. Para el UAT del plan 19: alta tocando un día, salto de mes al publicar/guardar, panel a ancho completo bajo 1024 px, `admin_sede` sin "Nuevo encuentro" ni botones de día vacío; cada recarga muestra el skeleton un instante.
