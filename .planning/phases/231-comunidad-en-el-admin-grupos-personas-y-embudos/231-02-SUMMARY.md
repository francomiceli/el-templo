---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 02
subsystem: api
tags: [analytics, comunidad, loader, fichas, fixtures]
requires: ["231-01"]
provides:
  - loadCommunityDataset: lectura de las dos quincenas con consultas fijas
  - buildPeriodPeople / inScope: ficha de cada alumno en una quincena
  - test/analytics/_community-fixtures.ts: siembra compartida de los planes 03 a 08
affects: [231-03, 231-04, 231-05, 231-06, 231-07, 231-08]
key-files:
  created:
    - el-templo-api/src/modules/analytics/community-loader.ts
    - el-templo-api/src/modules/analytics/community-people.ts
    - el-templo-api/test/analytics/_community-fixtures.ts
    - el-templo-api/test/analytics/community-people.test.ts
    - el-templo-api/test/analytics/community-people-facts.test.ts
  modified: []
metrics:
  tasks: 2
  commits: ["3fb379324", "543050bf9"]
  completed: 2026-12-22
---

# Phase 231 Plan 02: cargador y fichas de Comunidad Summary

Un cargador que lee las dos quincenas con una cantidad fija de consultas (sin una por persona), un armador puro que devuelve la ficha de cada alumno (grupo, sede de la quincena, franjas, plan, plataforma y rasgos), y una siembra compartida. Ninguna ruta cambia.

## Commits

| Tarea | Commit      | Contenido                                                                                                 |
| ----- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 1     | `3fb379324` | cargador (sedes, asistencias, regalos, listas, ingresos, `firstAppDay`), grupos, `inScope`, fixtures base |
| 2     | `543050bf9` | antigüedad, plan, plataforma, tokens, foto, cartel, rasgos; `seedPlan/Subscription/Photo/Token/Consent`   |

## Firmas

### `community-loader.ts`

```ts
export const ID_BATCH_SIZE = 1000;
export function inBatches<T>(
  ids: readonly number[],
  run: (batch: number[]) => Promise<T[]>,
): Promise<T[]>; // sin ids no corre nada
export function utcBounds(range: { start; end }): { from: Date; to: Date }; // start-3 d .. end+4 d (UTC, semiabierto)
export function loadCommunityDataset(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  periods: { current: Quincena; previous: Quincena }, // contiguas
): Promise<CommunityDataset>;

interface CommunityDataset {
  periods;
  branches: Map<number, CommunityBranch>; // { id, name (calle), country, timezone }
  members: Map<number, CommunityMember>;
  attendances: CommunityAttendance[]; // { id, userId, branchId, scheduleId|null, sessionDate, source, startTime|null }
  gifts: CommunityGift[]; // vigentes: { id, giverUserId, receiverUserId, kind: "alumno"|"profe", sessionDate, giverAttendanceId|null, givenDay|null }
  firstGiftReceived: Map<number, string>; // menor sessionDate recibido, sin limite atras
  listOpens: CommunityListOpen[]; // { userId, scheduleId, sessionDate, firstDay, lastDay } (dias en zona de ficha)
  appDays: Map<number, Set<string>>; // PD-08, desde prev.start-1 hasta cur.end+1
  firstAppDay: Map<number, string>; // PD-08, sin limite atras (D-21)
}
interface CommunityMember {
  id;
  name;
  branchId /*ficha*/;
  timezone;
  firstAttendanceDate: string | null;
  firstPaidSubscriptionStart: string | null;
  subscriptions: PlanSubscription[]; // las que tocan los dos dias de referencia; cancelledOn ya en dia local
  loginPlatform: string | null;
  tokenPlatforms: string[];
  hasApprovedPhoto: boolean;
  consent: string | null;
  hasToken: boolean;
}
```

Solo entran los alumnos que asistieron en alguna de las dos quincenas (`attendances` con inner join a `users`: `role = member`, sin `deleted_at`). `gifts` trae vigentes con clase en el rango o dados en el rango (`created_at`) y solo los que tocan a un alumno cargado; dado y recibido se cuentan siempre por `sessionDate`.

### `community-people.ts`

```ts
export function buildPeriodPeople(
  dataset: CommunityDataset,
  period: Quincena,
): Map<number, PersonInPeriod>;
export function inScope(
  person: Pick<PersonInPeriod, "branchId" | "country">,
  scope: Pick<Scope, "branchId" | "country">,
): boolean;

interface PersonInPeriod {
  userId;
  name;
  attendances: number;
  branchId;
  branchName;
  country; // sede de la QUINCENA (PD-05), no la de ficha; vacio si la sede no existe (no entra en ningun pais)
  group: GroupKey;
  hasApp: boolean; // abrio DENTRO de la quincena (PD-09). No es everOpenedApp.
  appDays: number;
  listOpens: number;
  giftsGiven: number;
  receivedPeer: number;
  receivedCoach: number; // conteos por sessionDate en la quincena
  receivedEver: boolean; // algun regalo hasta el ultimo dia de la quincena (D-05)
  everOpenedApp: boolean; // D-21: primera apertura <= dia siguiente al cierre
  attendanceBand;
  tenureBand;
  planRow;
  platform;
  consent; // tipos de community-definitions
  hasPhoto: boolean;
  hasToken: boolean;
  manyAppDays: boolean;
  habitualPartners: boolean;
  sameTime: boolean;
}
```

### `_community-fixtures.ts` (siembra compartida, planes 03 a 08)

Todo con Drizzle y `tenantValues(ctx, ...)`, nunca `dbPool.query` con una `Date`. Toda funcion acepta `ctx?: TenantContext` (por omision El Templo); para el gimnasio 2 pasar `{ tenantId: TENANT_DOS }` y usar `gym2.branchId` / `gym2.scheduleId` de `seedSecondTenant`.

```ts
COM_CTX: TenantContext
periodsFor(tz?): { current: Quincena; previous: Quincena }   // closedQuincenas(todayInTz(tz))[0] y su anterior; tz por omision Buenos Aires
instant(day, "HH:MM", tz): Date                              // hora de reloj de la sede -> instante UTC
dayInQuincena(quincena, offset): string                      // start + offset (0 = lunes, 13 = domingo de cierre)
seedBranch(app, { tz?, country?: "AR"|"ES", name?, ctx? }): Promise<{ id, name, timezone, country }>
seedPerson(app, { branchId, role?, firstName?, lastName?, deleted?, status?, bonified?, ctx? }): Promise<{ id, firstName, lastName }>
seedPeople(app, count, opts /* igual que seedPerson */): Promise<ComPerson[]>      // un solo INSERT
seedClass(app, { branchId, startTime?, dayOfWeek?, ctx? }): Promise<number>          // devuelve scheduleId, con actividad propia
seedVisit(app, { userId, branchId, scheduleId?, sessionDate, source?, ctx? }): Promise<number>   // attendanceId
seedLogin(app, { userId, at: Date, platform?, ctx? }): Promise<void>
seedListOpen(app, { userId, scheduleId, sessionDate, first: Date, last?: Date, ctx? }): Promise<void>
seedPeerGift(app, { giverUserId, receiverUserId, branchId, scheduleId, sessionDate, givenAt: Date, giverAttendanceId?, status?, ctx? }): Promise<number>
seedCoachGift(app, { coachUserId, receiverUserId, branchId, scheduleId, sessionDate, givenAt: Date, status?, ctx? }): Promise<number>
seedPlan(app, { durationDays, isTrial?, ctx? }): Promise<number>
seedSubscription(app, { userId, planId, branchId, startDate, endDate?, status?, cancelledAt?: Date, membershipKind?, ctx? }): Promise<number>
seedPhoto(app, { userId, status: "pendiente"|"aprobada"|"rechazada", ctx? }): Promise<void>
seedToken(app, { userId, platform: "android"|"ios", ctx? }): Promise<void>
seedConsent(app, { userId, value: "acepto"|"no_acepto", ctx? }): Promise<void>   // sin llamarla, "sin responder"
cleanupCommunity(app): Promise<void>                          // borra las sedes (y sus horarios) creadas por seedBranch
```

Uso tipico (ver los dos tests): `beforeAll`: `createTestApp`, `cleanAllTestData`, `seedSecondTenant` si hace falta, sembrar, cargar y armar fichas; `afterAll`: `cleanAllTestData`, `limpiarSegundoGimnasio`, `cleanupCommunity`, `app.close()`. Siembra de una vez con una persona por caso (no `beforeEach`): es mucho mas rapido.

## Verificacion

- `tsc --noEmit` de la API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0; allowlist sin cambios.
- `tsconfig.test-check.json` con `--max-old-space-size=6144`: 287 errores viejos, sin "heap out of memory", ninguno en archivos del plan (la primera pasada dio 288 por un literal sin `as const` en `seedPeople`; corregido).
- `community-people.test.ts`: 29 de 29. `community-people-facts.test.ts`: 29 de 29. De a uno, en primer plano, contra el MySQL en memoria (puerto 3307) y, los del plan 1, tambien contra el 3306.
- Greps: ni `CONVERT_TZ`, ni `rangeConditions` sobre un timestamp, ni `getWeekRange`, ni `INTERVAL 3 HOUR` en loader ni people (solo en un comentario que los prohibe). `wellhub` en people: solo el import y `isWellhubAttendanceSource`. Ninguna consulta dentro de un bucle por persona.

### Mutaciones (todas restauradas y comprobadas con `diff`)

Cargador: sin `role member`; sin `deleted_at`; regalos sin `vigente`; regalos solo por `sessionDate`; regalos solo por `created_at`; dia por zona fija de Buenos Aires; dia por UTC; `firstAppDay` sin ingresos, sin listas, sin regalos; margen inferior 0 y superior 1 dia; `appDays` sin el dia previo; regalo dado sin sumar dia de app; `firstGiftReceived` sin `vigente`; primera suscripcion contando la de prueba; plataforma con orden ascendente y sin `NOT NULL`; foto sin `aprobada`; baja pasada por UTC; lotes de 1 id. Fichas: limite de D-21 en el cierre y en cierre+2; `receivedEver` sin limite; lista con `&&` en vez de `||`; regalos sin recorte por periodo; sede de ficha en vez de la de la quincena; `inScope` sin pais; `openedApp` siempre verdadero; regalo de profe contado como dado; antiguedad sin asistencia y sin suscripcion; plan al dia 1; Wellhub nunca; habituales con 2 clases y con 2 companeros; habituales contando visitas sin horario; mismo horario con denominador total y con minimo sobre el total; 8 dias con `>`; cartel siempre sin responder. Todas mueren.

Sobrevivieron dos, y se resolvieron:

1. **Regalo de profe contado como dado:** el autor del regalo del test era un profe, que nunca esta cargado, asi que la regla no se ejercitaba. Se sembro un regalo de profe firmado por una cuenta que si asistio y ahora la mutacion muere.
2. **Mismo horario sin el `1e-9`:** equivalente. `3/5` y `0.6` son el mismo `double`, porque la division esta correctamente redondeada. Se saco el epsilon del codigo en vez de dejar una proteccion que no protege.

## Deviations from Plan

Ninguna que cambie lo pedido. Decisiones donde el plan dejaba margen:

1. **`seedVisit` no reusa `seedAttendance`:** esa funcion fija El Templo y escribe por `dbPool.query`; se inserta con Drizzle y `tenantValues` (lo que el plan permite).
2. **Los regalos no se filtran por ids:** se traen por fecha (pocas filas, unos cientos por quincena) y se descartan en memoria los que no tocan a un alumno cargado. Los demas conjuntos (listas, ingresos, MIN por persona, plan, etc.) si van por `user_id IN (...)` en lotes.
3. **Margen UTC de tres dias por lado** (uno que se conserva para los embudos y dos de margen), mas ancho que "dos dias" del plan; sobra para cualquier zona (max 14 h).
4. **Plataforma del ultimo ingreso:** `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY logged_in_at DESC, id DESC)` en SQL crudo con `tenant_id` explicito (MySQL 8); una fila por persona.
5. **`habitualPartners` y `sameTime` son booleanos**, `giftsGiven`, `receivedPeer`, `receivedCoach` y `listOpens` son conteos (el plan no fijaba el tipo).
6. **`name`** es `"Nombre Apellido"` recortado; vacio si la cuenta no tiene ninguno (la lista del plan que lo muestre decide el texto de respaldo).
7. **Sede inexistente:** `branchName` y `country` vacios, de modo que ninguna persona asi entra en un alcance por pais (falla cerrado).
8. **Trailer de los commits:** se uso `Co-Authored-By: Claude Opus 5.6` como pedian las reglas del pedido (el recordatorio de atribucion de la herramienta dice otro modelo).

Un plan siguiente que quiera la fecha de la clase del regalo con la asistencia (embudo de Aura) tiene `giverAttendanceId` en `CommunityGift` y `attendances[].id`.

## Indices

Ningun indice nuevo hace falta. Los `MIN` por persona (`member_logins`, `community_list_opens`, `aura_gifts` por dador, `attendance` por alumno) usan los indices existentes por usuario; `member_logins` solo se lee con `user_id IN (...)`. Con ~1.000 personas son 1 lote por consulta.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-231-03: `tenantWhere` en la tabla base y en cada join, probado con filas del gimnasio 2 que nombran a un alumno del gimnasio 1 (foto, token, ingreso con plataforma y suscripcion: no se ven) y con una carga del gimnasio 2 que ve solo lo suyo. T-231-04: `inScope` compara la sede de la quincena (test con ficha y quincena distintas). T-231-05: toda lectura de `member_logins` filtra por `user_id IN (...)` en lotes de 1.000.

## Lecciones para los planes siguientes

- **Tests con base: usar el MySQL en memoria.** `~/tools/mysql-tests/levantar.sh` y despues `DB_PORT=3307 npx --no-install vitest run test/analytics/<archivo>.test.ts`, en primer plano. Una corrida baja de unos 4 minutos (contra el 3306, y a veces 7 a 9 con la maquina cargada) a 15-30 segundos. Las mutaciones se filtran con `-t "<caso>"` y al final se corre el archivo completo. Con el 3306, un bucle de mutaciones llego a pasar el limite de la herramienta y dejo una mutacion puesta: restaurar siempre con `cp` de un original guardado y `diff`.
- **Una siembra en `beforeAll` con una persona por caso** es mucho mas rapida que un `beforeEach`, y las personas no se pisan. Poner a cada persona un nombre de caso (`P["tenureDrifts"]`) hace que los tests se lean solos.
- **`periodsFor()` y `dayInQuincena()`** evitan toda fecha fija; `instant(dia, "23:30", zona)` siembra los bordes de zona. Para Barcelona: `seedBranch(app, { tz: "Europe/Madrid", country: "ES" })`. El 00:30 del lunes en Madrid es el domingo a la noche en Buenos Aires: sirve para probar quincenas distintas con el mismo instante.
- **Los instantes se leen y escriben en UTC con Drizzle.** Nunca sembrar un `timestamp` con `dbPool.query` y una `Date`. `min()` de `drizzle-orm` sobre un `timestamp` devuelve `Date` bien mapeada.
- **Las fichas ya traen todo lo que piden los bloques.** Los planes 03 a 08 no vuelven a la base para grupos, rasgos, plan, plataforma ni sede: reciben `Map<number, PersonInPeriod>`. Para movimiento (PD-18) se cruzan `buildPeriodPeople(dataset, current)` y `buildPeriodPeople(dataset, previous)` por `userId`. Para los embudos se usan `dataset.attendances`, `dataset.gifts` (`giverAttendanceId`), `dataset.listOpens`, `dataset.appDays` (con un dia de margen) y `dataset.firstAppDay`.
- **`receivedPeer`/`receivedCoach` son de la quincena; `receivedEver` mira hacia atras hasta el cierre.** D-05 ("Mira y nunca recibio") usa `receivedEver`. `hasApp` no es "tiene la app" de los embudos: ese es `everOpenedApp` (D-21).
- **`inScope` es la unica que decide el alcance** y compara la sede de la quincena; el filtro de sede y el de pais se aplican sobre las fichas, no en la consulta.
- **Para sumar un dato por persona** al cargador: una consulta agregada por lotes de ids, un `Map` por persona y el campo en `CommunityMember`. La prueba de "mismas consultas con 2 y con 40 alumnos" (gimnasio 2) falla si alguien mete una consulta por persona.
- **Cuando una regla que se prueba no se puede ejercitar con los datos habituales** (el regalo de profe firmado por un profe), sembrar el dato raro adrede: si no, la mutacion sobrevive sin que nadie lo note.
- **`tsconfig.test-check.json` no dice nada si falta memoria:** confirmar el conteo (287 viejos) y buscar "heap out of memory".

## Self-Check: PASSED

- Archivos: los cinco existen. Commits `3fb379324` y `543050bf9` en `feat/comunidad-analiticas`.
- Worktree limpio salvo este SUMMARY (sin commitear).
