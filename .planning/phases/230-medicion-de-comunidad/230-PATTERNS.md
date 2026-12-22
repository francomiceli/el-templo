# Phase 230: Medición de comunidad, uso por día desde la API - Mapa de patrones

**Mapeado:** 2026-12-21
**Raíz:** `/home/franco/projects/et-comunidad-analiticas` (todas las rutas de abajo son relativas a `el-templo-api/`, salvo las que empiezan con `el-templo-app/` o `.planning/`)
**Alcance:** solo `el-templo-api/`. `el-templo-app/` se leyó únicamente para confirmar los dos puntos marcados en T-05.

## Alertas para el planificador (leer antes de planificar)

1. **Abrir Olimpo no se puede medir desde el servidor. REQ-02 no se cumple como está escrito.**
   - `el-templo-app/src/modules/agora/pages/AgoraPage.vue:354-358`: cada entrada a Ágora hace `resetOlimpo()` y `loadOlimpo(COVER_REQUEST)`, o sea `GET /members/aura/olimpo?tabla=mes&periodo=esta`.
   - Al abrir Olimpo desde la portada, `AgoraOlimpoPage` y `OlimpoPanel.vue:404` llaman a `loadOlimpo` con esa misma selección ya guardada. `useAgoraStore.ts` (dentro de `loadOlimpo`, `if (cached?.status === 'ok') return`) **no manda ningún pedido**.
   - Pedidos que solo salen desde dentro de Olimpo: `GET /olimpo/desglose` (tocar una fila), `GET /olimpo` con `sede` o con `tabla` distinta de `mes` (cambiar tabla o sede, o llegar por un aviso) y `periodo=pasada` (`OlimpoPanel.vue:248-258`). Miden interacción, no apertura.
   - Según T-05, Olimpo queda "sin medir" hasta el próximo build. Si se quiere registrar la interacción, necesita otro nombre de evento y decisión explícita.
   - No verifiqué qué mandan los builds instalados anteriores a la portada (`agora-cover.ts`, 2026-12-02).
2. **`GET /members/encuentros/:id` no se pide por adelantado, pero sí sin abrir el detalle.** `useAgoraStore.ts:175-193` (`refreshEncuentro`) lo pide después de una acción sobre una tarjeta de Ágora (`modules/agora/composables/useAgoraEncuentroActions.ts:27`). Misma URL que la página, el servidor no los distingue. Quien se anota desde la tarjeta dejaría un `encuentro_open` sin haber abierto. Decidir: aceptarlo y anotarlo, o descontarlo en la 231. REQ-03 (ver la lista no deja fila) sí se cumple: la lista usa `/upcoming`.
3. **`recordListOpen` NO calcula el día local.** `sessionDate` le llega de la URL. Para T-04 el patrón es `resolveMemberTimezone` + `todayInTz` (ver "Día local").
4. **El helper traga los errores, incluido el throw del sentinel de tenancy.** Una consulta sin `tenantWhere` dentro del `try` no rompe ningún test de ruta: solo deja de guardar. Cada evento necesita un test que afirme que la fila existe.
5. **REQ-09 no se puede copiar tal cual.** El test de `list-opens` hace `vi.spyOn(app.db, "insert")` que lanza siempre. En `POST /seen` y en `POST /share/events` la propia función usa `app.db.insert`, así que ese stub daría 500. El stub tiene que lanzar solo para `schema.communityUsageDays`.
6. **`attend` y `leave` son idempotentes.** Enganchar en la ruta registraría `encuentro_leave` aunque no hubiera inscripción viva. Ver "Inscripción y baja".
7. **`ref_id` sin definir en T-01/T-06** para `list_open`, `gift_given` y `share_*`. En compartir, `ref` solo es ambiguo sin `kind` (la tabla no guarda `kind`). Hay que fijarlo en el plan.
8. **Migración: `0395`.** Máximo en `origin/master` es 0393; `feat/compartir-video` tiene `0394_share_pieces_last_media.sql`. Ningún ref local o remoto pasa de 0394. No revisé archivos sin commitear en otros worktrees.

## Clasificación de archivos

Los nombres marcados con (p) son propuesta mía; CONTEXT.md solo fija el nombre de la tabla y del helper.

| Archivo                                                                                                                                       | Nuevo/Mod                             | Rol       | Flujo                | Análogo más cercano                                                                                                                      | Calidad |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `src/db/schema/community-usage-days.ts`                                                                                                       | nuevo                                 | model     | CRUD (upsert)        | `src/db/schema/invitation-link-opens.ts`, `community-list-opens.ts`                                                                      | exacta  |
| `src/db/schema/index.ts`                                                                                                                      | mod                                   | config    | -                    | línea 113 en adelante (un `export *` por tabla)                                                                                          | exacta  |
| `src/db/migrations/0395_community_usage_days.sql`                                                                                             | nuevo                                 | migration | batch                | `0385_invitation_link_opens_and_fallbacks.sql`, `0354_community_list_opens.sql`                                                          | exacta  |
| `src/modules/community-usage/record-use.ts` (p)                                                                                               | nuevo                                 | service   | event-driven         | `src/modules/scheduling/list-opens.ts`                                                                                                   | exacta  |
| lectura de plataforma (mismo módulo) (p)                                                                                                      | nuevo                                 | utility   | CRUD (lectura)       | `src/modules/wellhub/member-wellhub-service.ts:187-199`                                                                                  | parcial |
| `src/modules/encuentros/member-routes.ts`                                                                                                     | mod                                   | route     | request-response     | `scheduling/routes.ts:1596-1610`                                                                                                         | exacta  |
| `src/modules/aura/gift-member-routes.ts`                                                                                                      | mod                                   | route     | request-response     | ídem                                                                                                                                     | exacta  |
| `src/modules/aura/olimpo-routes.ts`                                                                                                           | mod (solo si se registra interacción) | route     | request-response     | ídem                                                                                                                                     | exacta  |
| `src/modules/scheduling/routes.ts`                                                                                                            | mod                                   | route     | request-response     | es el propio análogo                                                                                                                     | exacta  |
| `src/modules/share/routes.ts`                                                                                                                 | mod                                   | route     | request-response     | ídem                                                                                                                                     | exacta  |
| `src/modules/encuentros/signup-service.ts`                                                                                                    | mod                                   | service   | CRUD                 | efectos post-commit en `leave` (líneas 558-573)                                                                                          | rol     |
| `src/db/tenant-tables.ts`                                                                                                                     | mod                                   | config    | -                    | entradas de `community_list_opens`                                                                                                       | exacta  |
| `test/community-usage/*.test.ts` (p)                                                                                                          | nuevo                                 | test      | request-response     | `test/scheduling/community-list-opens.test.ts`                                                                                           | exacta  |
| `test/migrations/0395-community-usage-days.test.ts` (p)                                                                                       | nuevo                                 | test      | -                    | `test/migrations/0385-invitation-link-opens-and-fallbacks.test.ts`                                                                       | exacta  |
| `test/helpers.ts`, `test/fixtures/second-tenant.ts`, `test/db/tenant-tables.test.ts`, `test/migrations/0192-0195-*.test.ts`, `0196-*.test.ts` | mod                                   | test/gate | -                    | ver "Gates"                                                                                                                              | exacta  |
| `src/db/scripts/230_community_usage_control.sql` (p)                                                                                          | nuevo                                 | utility   | batch (solo lectura) | `src/db/scripts/0183_backfill_lost_leads_dryrun.sql`, `.planning/phases/213-estiramiento-post-clase/consultas/20_medicion_4_semanas.sql` | rol     |

No hay rutas nuevas: `test/tenant-manifest.ts` no cambia.

---

## Patrones por archivo

### Helper `recordCommunityUse`

**Análogo:** `src/modules/scheduling/list-opens.ts` (completo).

Imports y tipo mínimo de base (líneas 10-17):

```ts
import { sql } from "drizzle-orm";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import { tenantValues, type TenantContext } from "../shared/tenant";

/** Lo unico que el registro necesita de la base (permite un stub en los tests). */
export type ListOpensDb = Pick<FastifyInstance["db"], "insert">;
```

El helper nuevo también lee (rol ya viene del request; zona y plataforma salen de la base), así que su `Pick` necesita `"insert" | "select"`.

Upsert y manejo de errores (líneas 28-69):

```ts
export async function recordListOpen(
  db: ListOpensDb,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  userId: number,
  scheduleId: number,
  sessionDate: string,
): Promise<void> {
  try {
    const now = new Date();
    await db
      .insert(schema.communityListOpens)
      .values(
        tenantValues(ctx, {
          userId,
          scheduleId,
          sessionDate,
          openCount: 1,
          firstOpenedAt: now,
          lastOpenedAt: now,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          openCount: sql`${schema.communityListOpens.openCount} + 1`,
          lastOpenedAt: now,
        },
      });
  } catch (err: unknown) {
    log.warn(
      {
        err: err instanceof Error ? err.message : String(err),
        tenantId: ctx.tenantId,
        userId,
        scheduleId,
        sessionDate,
      },
      "community list open: no se pudo registrar la apertura",
    );
  }
}
```

Adaptaciones: todo (zona, plataforma, upsert) dentro del mismo `try`; `first_at` no se toca en el update; para `app_version` usar `COALESCE(nuevo, app_version)` si la intención de T-01 es "la última conocida ese día". `tenantWhere` no aparece en este análogo porque solo inserta: las dos lecturas nuevas sí lo llevan.

### Día local (T-04)

**Análogo principal:** `src/modules/conquer/timezone.ts:19-37`, recibe solo `userId`.

```ts
export async function resolveMemberTimezone(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<string> {
  const [row] = await db
    .select({ timezone: schema.branches.timezone })
    .from(schema.users)
    .innerJoin(
      schema.branches,
      and(
        eq(schema.branches.id, schema.users.branchId),
        tenantWhere(schema.branches, ctx),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
    .limit(1);
  return row?.timezone || DEFAULT_TENANT_TIMEZONE;
}
```

Más `todayInTz(tz, now)` (`src/modules/shared/date-utils.ts:155-158`). `branchToday(db, ctx, userId)` (`src/modules/share/year-summary.ts:64-79`) ya compone las dos cosas. Usar uno de estos; no escribir una tercera consulta.

Upsert con día local calculado en el servidor: `src/modules/referrals/public-invitation.ts:162-184` (`const openedOn = todayInTz(inviter.timezone);` y `onDuplicateKeyUpdate` con `open_count + 1`).

### Plataforma y versión (T-07)

**Cómo se escriben hoy:**

- `src/modules/auth/routes.ts:1036`: `const cap = readCaminoCapability(request.query);`
- `src/modules/auth/routes.ts:1112-1131`, solo alumnos (patrón de T-09):

```ts
if (user.role === "member") {
  try {
    await Promise.all([
      segmentationService.recordLogin(userId, {
        appVersion: cap.appVersion,
        platform: cap.platform,
      }),
      segmentationService.calculateAndUpdate(userId),
    ]);
  } catch (err: unknown) { request.log.error(/* ... */); }
```

- `src/modules/segmentation/service.ts:243-271`: `recordLogin`, único escritor de `member_logins` (inserta `appVersion ?? null`, `platform ?? null`). `GET /auth/me` es su único llamador.
- `src/modules/camino/capability.ts:14-55`: valores posibles de `platform` = `"ios" | "android" | "web"` o `NULL`; `appVersion` cumple `^[0-9A-Za-z.+-]{1,20}$` o `NULL`.

**Schema:** `src/db/schema/member-logins.ts:18-36` (`appVersion` varchar(20), `platform` varchar(10), índice `idx_member_logins_user_date` en `(user_id, logged_in_at)`). Columnas agregadas en `0392_primer_mes_camino.sql`, sección 4:

```sql
ALTER TABLE `member_logins`
  ADD COLUMN `app_version` VARCHAR(20) NULL,
  ADD COLUMN `platform` VARCHAR(10) NULL;
```

**Lectura a escribir** (no hay análogo que tome "el último con plataforma"). Base: `member-wellhub-service.ts:187-199` (select sobre `member_logins` con `tenantWhere` + `userId`), sumando `isNotNull(schema.memberLogins.platform)`, `orderBy(desc(loggedInAt), desc(id))`, `limit(1)`. Sin fila: `platform = "sin_dato"`, `appVersion = null`. `member_logins` es tabla strict.

### Schema `community-usage-days.ts`

**Análogo:** `src/db/schema/invitation-link-opens.ts:28-60` (varchar validado en código, `ref` NOT NULL DEFAULT 0 por la clave única).

```ts
export const invitationLinkOpens = mysqlTable(
  "invitation_link_opens",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    inviterId: int("inviter_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    pieceKind: varchar("piece_kind", { length: 20 }).notNull(),
    pieceRef: int("piece_ref").notNull().default(0),
    openedOn: date("opened_on", { mode: "string" }).notNull(),
    openCount: int("open_count").notNull().default(1),
    firstOpenedAt: timestamp("first_opened_at").defaultNow().notNull(),
    lastOpenedAt: timestamp("last_opened_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_invitation_link_opens_tenant_inviter_piece_day").on(
      table.tenantId,
      table.inviterId,
      table.pieceKind,
      table.pieceRef,
      table.openedOn,
    ),
    index("idx_invitation_link_opens_tenant_day").on(
      table.tenantId,
      table.openedOn,
    ),
  ],
);
export type InvitationLinkOpenRow = typeof invitationLinkOpens.$inferSelect;
export type NewInvitationLinkOpenRow = typeof invitationLinkOpens.$inferInsert;
```

Docblock: mismo formato que `community-list-opens.ts:17-32`. Exportar en `src/db/schema/index.ts` (`export * from "./community-usage-days";`).

### Migración `0395_community_usage_days.sql`

**Análogo:** `0385_invitation_link_opens_and_fallbacks.sql:25-40`.

```sql
CREATE TABLE `invitation_link_opens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `inviter_id` int NOT NULL,
  `piece_kind` varchar(20) NOT NULL,
  `piece_ref` int NOT NULL DEFAULT 0,
  `opened_on` date NOT NULL,
  `open_count` int NOT NULL DEFAULT 1,
  `first_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invitation_link_opens_tenant_inviter_piece_day` (`tenant_id`, `inviter_id`, `piece_kind`, `piece_ref`, `opened_on`),
  KEY `idx_invitation_link_opens_tenant_day` (`tenant_id`, `opened_on`),
  CONSTRAINT `fk_invitation_link_opens_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_invitation_link_opens_inviter` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
```

Reglas: escrita a mano; cabecera con fase y requisitos; **ningún `;` en comentarios**; sin datos; FK `user_id` con `ON DELETE CASCADE`. Clave única sugerida por T-01: `(tenant_id, user_id, local_date, event, ref_id, platform)`, con `platform` NOT NULL. Índice de reportes: `(tenant_id, local_date)`. No tocar `migrations/meta/`.

---

## Puntos de enganche

Patrón común (`src/modules/scheduling/routes.ts:1596-1610`): llamar **después** de que el servicio respondió bien, antes del `return`, sin cambiar la respuesta.

```ts
const view = await attendeesService.getSlotAttendees(
  ctx,
  request.user.userId /* ... */,
);
// Registro de aperturas: solo tras un 200, nunca rompe la lista
await recordListOpen(
  fastify.db,
  ctx,
  request.log,
  request.user.userId /* ... */,
);
return view;
```

En todas estas rutas: `userId = request.user.userId`, rol = `request.user.role`, `ctx = assertTenant(request.scope, "...")` (`shared/tenant.ts:192`). La zona no está a mano en ninguna ruta: la resuelve el helper desde `userId`.

| Evento                                              | Ruta (archivo:línea)                                                                                    | Servicio                                                                                                          | Staff: ¿llega al éxito?                                                    | Test actual de la ruta                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `agora_open`                                        | `encuentros/member-routes.ts:99-129`, dentro del `if (viewer)` junto a `markAgoraSeen` (línea 119)      | `encuentros/agora-seen.ts` `markAgoraSeen`; `queries.ts` `loadMemberViewer`                                       | Sí (204), pero `viewer` es `null`: queda excluido                          | `test/encuentros/agora-seen.test.ts`, `agora-upcoming.test.ts`                    |
| `olimpo_open` (ver alerta 1)                        | `aura/olimpo-routes.ts:40-59` (`getBoard` en 54); desglose 61-89 (75)                                   | `aura/olimpo-service.ts` `getBoard` :397, `getBreakdown` :544                                                     | **Sí, filtrar por rol**. Sin acceso responde 200 con `access.canSee=false` | `test/aura/olimpo-route.test.ts`                                                  |
| `encuentro_open` (`ref_id` = `params.id`)           | `encuentros/member-routes.ts:175-192` (`getDetail` en 182, hoy `return await` directo: asignar primero) | `member-read-service.ts:404-417`                                                                                  | **Filtrar por rol**                                                        | `test/encuentros/member-read.test.ts`, `signup.test.ts`                           |
| `gift_sheet_open`                                   | `aura/gift-member-routes.ts:60-84` (`listCandidates` en 74)                                             | `aura/gift-service.ts:370-420`                                                                                    | No (`assertGiveable` rechaza)                                              | `test/aura/gifts-member.test.ts`, `test/scheduling/consent-exposure.test.ts`      |
| `gift_given`                                        | `aura/gift-member-routes.ts:86-113` (`giveMemberGift` en 100, antes del `reply.code(201)`)              | `gift-service.ts:427-556` (`result.giftId` disponible)                                                            | No. `giveCoachGift` (:575) no cuenta                                       | `test/aura/gifts-member.test.ts`, `gifts-push.test.ts`, `gifts-void.test.ts`      |
| `list_open`                                         | `scheduling/routes.ts:1602-1609`, junto a `recordListOpen`                                              | `list-opens.ts`                                                                                                   | **Sí, filtrar por rol** (`recordListOpen` cuenta a todos)                  | `test/scheduling/community-list-opens.test.ts`, `attendees.test.ts`               |
| `share_presented` / `share_opened` / `share_shared` | `share/routes.ts:231-261` (`recordShareEvent` en 250: asignar, registrar, devolver)                     | `share/service.ts:277-417` (`presented` :307, `opened` :324, `shared_result` :343 **no se copia**, `shared` :353) | No (403). Menores tampoco                                                  | `test/share/events.test.ts`, `year-events`, `period-events`, `achievement-events` |
| `encuentro_signup` / `encuentro_leave`              | `encuentros/member-routes.ts:225-251` / `:253-272`                                                      | `signup-service.ts` `attend` :310, `leave` :453                                                                   | No (`loadViewer` lanza 404)                                                | `test/encuentros/signup.test.ts`, `admin-edit.test.ts`                            |

Nota: `POST /seen` sale desde la portada de Ágora y desde la lista de encuentros (`useAgoraSeen.ts`), y solo si la lista de próximos cargó bien.

### Inscripción y baja

Los no-ops devuelven la misma forma que el cambio real:

- `attend`, `signup-service.ts:336-350`: `if (existing) return { state: existing.status, ..., auraAwarded: 0 }`.
- `leave`, `signup-service.ts:475-487`: `if (!live) return { auraRemoved: 0, ... }`; y otra salida igual si el CAS no afecta filas (~:513).

Para registrar solo transiciones reales hay que marcarlo dentro del servicio y llamar después del commit, como los avisos (`signup-service.ts:558-573`, "Avisos DESPUÉS del commit"). `attend` hoy hace `return await this.fastify.db.transaction(...)`: hay que asignar el resultado primero. No registrar dentro de la transacción (T-08). El servicio usa `this.fastify.log`. El tipo de respuesta (`AttendResult`, `LeaveResult`) no debe sumar campos (REQ-10).

La promoción desde la lista de espera (`promoteEncuentroWaitlist`) no es una acción del alumno: no registrar.

---

## Gates que dispara la tabla nueva

| Archivo                                                         | Qué hacer                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `src/db/tenant-tables.ts:69` `GYM_OWNED_TABLES`                 | agregar `"community_usage_days"` (orden alfabético, junto a la línea 118) con su comentario |
| `src/db/tenant-tables.ts:703` `TENANT_STRICT_MODULES`           | agregar `"community-usage": ["community_usage_days"]`                                       |
| `test/db/tenant-tables.test.ts:165`                             | `GYM_OWNED_TABLES.length` 152 -> 153, con línea de historial (149-164)                      |
| `test/db/tenant-tables.test.ts:170`                             | `schemaTables.size` 157 -> 158 (`TENANT_EXEMPT_TABLES` queda en 5)                          |
| `test/db/tenant-tables.test.ts` `MODULOS_DECLARADOS` (~438-615) | agregar el mismo módulo (segunda copia a propósito)                                         |
| `test/migrations/0196-tenant-unique-contracts.test.ts:640-674`  | `toBe(152)` -> 153, texto del mensaje ("152 tablas") y comentario                           |
| `test/migrations/0192-0195-tenant-columns.test.ts:210`          | `gymOwnedChecked` 152 -> 153                                                                |
| `test/helpers.ts:197` `TABLES_TO_CLEAN`                         | agregar `schema.communityUsageDays` antes de users (junto a :276-278)                       |
| `test/fixtures/second-tenant.ts` (junto a :541)                 | `DELETE FROM community_usage_days WHERE tenant_id = ${TENANT_DOS}`                          |

La clave única empieza con `tenant_id`: no hace falta entrada en `TENANT_UNIQUE_ALLOWLIST` ni en `TENANT_GLOBAL_UNIQUES`. No agregar nada a `tenant-lint-allowlist.json`.

---

## Patrones de test

### Helpers

| Qué                | Dónde                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| app                | `test/helpers.ts:73` `createTestApp()`                                                                      |
| token              | `test/helpers.ts:112` `getAuthToken(app, email, password)`; admin: `"admin@test.com"` / `"adminpass123"`    |
| alumno             | `test/helpers.ts:645` `createTestMember(app, overrides)` devuelve `{ id, token, email }`                    |
| staff              | `test/helpers.ts:936` `createStaffUser(app, {..., role, branchId})` devuelve `id`; token con `getAuthToken` |
| sede activa y zona | `test/encuentros/_fixtures.ts:49` `firstBranch(app)`; `:92` `seedActiveMember(app, { branchId })`           |
| sede con otra zona | insert en `schema.branches` con `tenantValues` y `timezone` (`test/encuentros/signup.test.ts:195-228`)      |
| otro gimnasio      | `seedSecondTenant` / `limpiarSegundoGimnasio` (`test/fixtures/second-tenant.ts`)                            |
| acceso a compartir | `openShareAccess` (`test/fixtures/share-access`), como `test/share/events.test.ts`                          |
| limpieza           | `cleanAllTestData(app)` en `beforeEach`                                                                     |

No hardcodear ids de `users`.

### Lectura de filas y falla de la base

`test/scheduling/community-list-opens.test.ts:187-201` (`aperturasDe`, select con `tenantWhere`) y :342-353:

```ts
vi.spyOn(app.db, "insert").mockImplementation(() => {
  throw new Error("boom: base caida");
});
const res = await abrirLista(yo.token);
vi.restoreAllMocks();
expect(res.statusCode, res.body).toBe(200);
expect(await aperturasDe(yo.id)).toHaveLength(0);
```

(ver alerta 5: acá el stub debe ser selectivo por tabla). Tests unitarios del helper con base falsa que lanza y que rechaza: :355-393. Base real, dos llamadas, `count = 2`, sin warn: :395-405.

### Login con plataforma (REQ-06 y REQ-07)

`test/entrada/camino-capacidad.test.ts:414-424`: `pedirPerfil(a.token, "?appVersion=1.11.0&platform=android")` sobre `GET /api/auth/me`. Es la forma de sembrar la plataforma sin insertar a mano.

### Reloj relativo (REQ-01, REQ-11)

- Solo `Date`, fijado antes de loguear: `test/sessions/free-blocks-list.test.ts:135-139` (`vi.useFakeTimers({ toFake: ["Date"] })`).
- Salto relativo: `test/sessions/stretch-complete.test.ts:118` `vi.setSystemTime(new Date(Date.now() + ms));`
- Hora local sin fecha fija: `test/sessions/_stretch-fixtures.ts:502` `localClock` = `buildClassDateTime(date, hhmm, tz)` (`shared/date-utils.ts:144`).

Composición para REQ-11:

```ts
const hoy = todayInTz(AR_TZ);
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(buildClassDateTime(hoy, "23:30", AR_TZ)); // en UTC ya es el día siguiente
// loguear DESPUÉS de fijar el reloj, pedir, y esperar localDate === hoy
```

`vi.useRealTimers()` al terminar (vitest corre con `isolate: false`).

### Test de migración

`test/migrations/0385-invitation-link-opens-and-fallbacks.test.ts`: columnas, índices y FKs contra `INFORMATION_SCHEMA`, más guards estáticos (sin `;` en comentarios, sin `INSERT/UPDATE/DELETE`).

---

## Consulta de control diaria (REQ-14)

No hay un directorio dedicado a consultas de monitoreo. Hay dos convenciones:

- `el-templo-api/src/db/scripts/*.sql`: el runner no las aplica (solo lee `migrations/`). Cabecera que dice qué hace y cómo se corre.
- `.planning/phases/<fase>/consultas/*.sql` (fases 213 y 214): cabecera "SOLO LECTURA ... Se corre en produccion con el usuario de solo lectura".

Para una consulta permanente propongo la primera. De la cabecera de la 213: en producción no hay conversión de zona horaria en SQL (devuelve NULL), así que agrupar por `local_date`, sin `CONVERT_TZ`. Forma: `GROUP BY local_date, tenant_id, event, platform` con `COUNT(DISTINCT user_id)`, filas y `SUM(use_count)`.

## Patrones compartidos

- **Logging:** `request.log` en rutas, `this.fastify.log` en servicios. Solo ids en el `warn`.
- **Errores:** `catch (err: unknown)` + `err instanceof Error ? err.message : String(err)`. Sin `any`.
- **Tenancy:** `tenantValues(ctx, {...})` en inserts, `tenantWhere(tabla, ctx)` en cada `where` y `join`.
- **Solo alumnos:** `role === "member"` (`auth/routes.ts:1113`). Conviene chequearlo en un solo lugar (el helper recibe el rol) y no en cada ruta.
- **Eventos:** unión de strings `as const` validada en código, como `SHARE_EVENTS` (`share/service.ts:72-79`).

## Sin análogo

| Pieza                                 | Motivo                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| "Último arranque que trae plataforma" | Nadie lee hoy `platform` de `member_logins`; solo existe el chequeo de existencia de Wellhub |
| Stub de `insert` selectivo por tabla  | El test existente stubbea todo `insert`                                                      |

## Metadata

**Alcance de búsqueda:** `el-templo-api/src/{modules,db}`, `el-templo-api/test`, `.planning/phases/213*` y `214*` (consultas), `el-templo-app/src` (solo para confirmar T-05). No se corrió ningún test ni typecheck (el worktree no tiene `node_modules`).
