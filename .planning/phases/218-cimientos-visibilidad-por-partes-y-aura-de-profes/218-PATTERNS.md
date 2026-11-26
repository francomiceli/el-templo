# Fase 218: Cimientos — visibilidad por partes y Aura de profes - Mapa de patrones

**Mapeado:** 2026-11-26
**Base del código:** worktree `et-comunidad-2`, rama `feat/comunidad-2` (HEAD `226ea54dd`, mismo código que `origin/master` `1261aab33` más docs)
**Archivos analizados:** 41 (21 API, 7 app de alumnos, 8 admin, 5 grupos de tests)
**Análogos encontrados:** 41 / 41 (ninguno sin análogo; la fase extiende código de las fases 214 y 215)

Rutas relativas a la raíz del worktree. "L" = línea.

> **Nota del orquestador (2026-11-26):** este mapa es anterior a la revisión de los planes. Donde difiera, mandan los `218-NN-PLAN.md` y `218-DECISIONES-PLANIFICADOR.md`. En particular, el backfill de la migración 0363 NO vacía `community_visible`: lo deja en 0 y apaga además el general y el Olimpo.

## Hallazgos que condicionan el plan (leer primero)

1. **La app de los profes es el ADMIN, no la app de alumnos.** El profe regala Aura desde el detalle de la clase en Horarios: `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue` abre `el-templo-admin/src/components/CoachGiftDialog.vue` (POST `/api/admin/aura/gifts`). `el-templo-app` solo tiene el regalo de alumno (`GiveAuraSheet.vue`). El pop-up del cuarto regalo va en el admin.
2. **`listEligibleClassmates` (`gift-eligibility.ts:281`) es compartida por el regalo de alumno y el del profe.** Hoy filtra por `effectiveVisible` en L395 para los dos. D-06 abre solo el camino profe → alumno oculto, D-07 deja el de alumno como está. Hace falta un parámetro (por ejemplo `includeHidden`) y los puntos de llamada del profe son `gift-service.ts:526` (`giveCoachGift`) y `gift-service.ts:691` (`coachGiftStatesForSlot`). Los de alumno (`:276`, `:339`, `:412`) no cambian.
3. **Ajv corre con `removeAdditional`.** Sacar `auraSpend` de los JSON schemas de assign/change-plan NO lo rechaza: lo descarta en silencio (comentario en `subscriptions/schemas.ts:566-568`). El rechazo (PROF-03) tiene que ser explícito. Además `pricing-benefits.ts` solo corre con el módulo `templo-gamification` prendido (hoy `test/tenancy/mod-02-pricing-module-off.test.ts:120` afirma "auraSpend ignorado, no error"), así que rechazar dentro del handler no alcanza: el lugar que cubre todos los casos es `pricingModuleInput` en `subscriptions/routes.ts:90-97` (o el schema).
4. **Dónde vive el estado de visibilidad es decisión de Claude's Discretion; hay un diseño de mínimo impacto.** Ver "Diseño de mínimo impacto sugerido" en la sección 1. Cualquiera sea la elección, hay que cuidar la compatibilidad con la app 1.9.x ya publicada en tiendas, que manda `PUT {visible}` y lee `communityVisible` de `/auth/me`.
5. **La regla por defecto se calcula, no se guarda.** Para Barcelona, un NULL en la parte nueva del Olimpo ya da "oculto" por la regla por defecto (D-10 sale gratis si la migración no copia nada al Olimpo).
6. **Último número de migración en `origin/master`, `origin/staging` y este worktree: `0362_user_sepa_details_stop_from.sql`. La próxima es `0363`** (re-verificar con `ls el-templo-api/src/db/migrations | sort | tail -3` antes de crear el archivo; el milestone arranca desde la 0363).

## Clasificación de archivos

### API (`el-templo-api/`)

| Archivo nuevo/modificado | Rol | Flujo de datos | Análogo más cercano | Calidad |
|---|---|---|---|---|
| `src/db/migrations/0363_member_profiles_community_parts.sql` (nuevo) | migración | batch (DDL + backfill) | `0326_activity_booking_cutoffs.sql` (ALTER + UPDATE) y `0347_member_profiles_community.sql` (misma tabla) | exacto |
| `src/db/schema/member-profiles.ts` (mod. L85-92) | modelo | CRUD | el mismo bloque de `communityVisible` | exacto |
| `src/modules/scheduling/community-visibility.ts` (mod.) | utilidad (reglas puras) | transform | el mismo archivo (`effectiveVisible`, `listAccess`) | exacto |
| `src/modules/scheduling/community-service.ts` (mod.) | servicio | CRUD | el mismo archivo (`setCommunityVisibility` L171-184) | exacto |
| `src/modules/scheduling/attendees-service.ts` (mod.) | servicio | request-response | el mismo archivo | exacto |
| `src/modules/scheduling/routes.ts` (mod. L1435-1462) | ruta | request-response | `PUT /attendees/visibility` actual | exacto |
| `src/modules/scheduling/schemas.ts` (mod. L1085-1105) | validación | request-response | `communityVisibilitySchema` actual | exacto |
| `src/modules/auth/routes.ts` (mod. L32, L1115, L1139-1145, L1216-1217) | ruta | request-response | el mismo bloque de `GET /auth/me` | exacto |
| `src/modules/aura/gift-eligibility.ts` (mod. L254-270, L281-409) | servicio | CRUD (lectura) | el mismo archivo | exacto |
| `src/modules/aura/gift-service.ts` (mod. L526, L691; verificar L915) | servicio | CRUD (transacción) | `giveCoachGift` / `coachGiftStatesForSlot` | exacto |
| `src/modules/aura/gift-label-inputs.ts` (verificar L59) | servicio | transform | sí mismo | exacto |
| `src/modules/notifications/inbox-service.ts` (verificar L379) | servicio | transform | sí mismo | exacto |
| `src/modules/aura/gift-settings.ts` (mod.: ajuste nuevo del umbral) | servicio | CRUD (`tenant_settings`) | el mismo archivo (`aura.gift_coach_amount`) | exacto |
| `src/modules/aura/gift-rules.ts` (mod.: constante del umbral) | utilidad | transform | `COACH_GIFT_AMOUNT` L73 | exacto |
| `src/modules/aura/gift-schemas.ts` (mod.) | validación | request-response | `putGiftSettingsSchema` L275-292, `adminGiftsByCoachSchema` L324+ | exacto |
| `src/modules/aura/gift-admin-routes.ts` (mod. según diseño) | ruta | request-response | `GET/PUT /gift-settings` L251-293, `GET /gifts/by-coach` L216-249 | exacto |
| `src/modules/aura/gift-admin-queries.ts` (mod. `giftsByCoach` L371-431) | servicio | CRUD (agregación) | `giftsByCoach` | exacto |
| `src/modules/attendance/routes.ts` + `schemas.ts` (mod. L140-209 / L195-215) | ruta | request-response | `GET /attendance/slot/...` con `coachGiftAmount` | exacto |
| `src/modules/subscriptions/routes.ts` (mod. L70-97, L389, L447, L725-741) | ruta | request-response | `pricingModuleInput` | exacto |
| `src/modules/subscriptions/schemas.ts` (mod. L598, L653, L1064) | validación | request-response | los mismos | exacto |
| `src/modules/aura/pricing-benefits.ts` y `subscriptions/types.ts` L186-191 (mod. opcional) | utilidad | transform | sí mismos | exacto |

### App de alumnos (`el-templo-app/src/`)

| Archivo | Rol | Flujo | Análogo | Calidad |
|---|---|---|---|---|
| `pages/ProfilePage.vue` (mod. L119-168, L445-449, L492-515) | componente (página) | request-response | el interruptor actual `onVisibilityChange` | exacto |
| `stores/useUserStore.ts` (mod. L82-83, L439-449, L1098-1099) | store | CRUD (caché del `/auth/me`) | `setCommunityVisible` | exacto |
| `composables/useCommunityApi.ts` (mod. L30-37) | composable | request-response | `setVisibility` | exacto |
| `types/community.ts` (mod. L35 si cambia `viewer`) | tipos | — | sí mismo | exacto |
| `components/AttendeesSheet.vue` (verificar L109-126, L356-363) | componente | — | enlaces a `#comunidad` | exacto |
| `modules/progression/components/TodayCard.vue` (verificar L186-188) | componente | — | `goToCommunitySwitch` | exacto |

### Admin (`el-templo-admin/src/`)

| Archivo | Rol | Flujo | Análogo | Calidad |
|---|---|---|---|---|
| `components/CoachGiftDialog.vue` (mod.: pop-up del 4.º regalo) | componente (diálogo) | request-response | sí mismo + `$q.dialog` de `pages/PlanesPage.vue:628-645` | exacto |
| `components/scheduling/SlotDetailDialog.vue` (mod. L840-850, L1390-1450) | componente | request-response | sí mismo (`markGiftGiven` L1417-1427) | exacto |
| `types/attendance.ts` (mod. L82-88) | tipos | — | `SlotAttendanceGift` | exacto |
| `composables/useAuraGiftsApi.ts` (mod. L87-137) | composable | request-response | `getSettings` / `saveSettings` | exacto |
| `components/comunidad/RegalosTab.vue` (mod. L35-90, L340-415) | componente | CRUD | bloque "Valor del regalo del profe" | exacto |
| `components/comunidad/RegalosPorProfeCard.vue` (mod.) | componente | request-response | sí mismo (tabla por profe y semana) | exacto |
| `components/AssignPlanDialog.vue` (limpieza opcional L391-396, L1301, L1984, L2018, L2048, L2213, L2267-2269, L2364) | componente | request-response | ya manda `auraSpend` en null | exacto |
| `composables/useSubscriptionsApi.ts` L286-302 (`getPricingPreview`) | composable | request-response | sí mismo | exacto |

### Tests (`el-templo-api/test/`)

| Archivo | Rol | Análogo |
|---|---|---|
| `scheduling/community-visibility.test.ts` (ampliar) | test integración | sí mismo (384 líneas) |
| `scheduling/attendees.test.ts`, `scheduling/day-attendees.test.ts` (ampliar) | test integración | L539-606 de `attendees.test.ts` (oculto, reciprocidad) |
| `aura/gifts-coach.test.ts` (cambia el caso 7 y el 9) + `aura/gift-eligibility.test.ts` + `aura/_gift-fixtures.ts` | test integración | casos (7) L399-418 y (9) L433-475 |
| `aura/gifts-by-coach.test.ts`, `aura/gift-settings.test.ts` (ampliar) | test integración | sí mismos |
| `migrations/0363-*.test.ts` (nuevo) | test de migración | `migrations/0353-member-profiles-aura-celebrated.test.ts` y `migrations/0359-aura-retro-especiales.test.ts` |
| `tenancy/iso-03-sched-escritura.test.ts` L1578-1625 (revisar), `test/tenant-manifest.ts` (solo si hay ruta nueva) | gate | L1316 y L2145-2170 |
| 14 archivos con `auraSpend` (ver sección 3) | test integración | `tenancy/mod-02-pricing-module-off.test.ts` |

---

## Asignación de patrones

## Frente 1. Visibilidad por partes

### Inventario completo de puntos que leen la visibilidad (el planificador necesita tocar o verificar TODOS)

`member_profiles.community_visible` se lee en 5 caminos de código (más 3 consumidores indirectos y 3 fuentes de datos de test). Búsqueda hecha con `grep -rn "effectiveVisible\|listAccess\|hiddenCommunityUserIds\|communityVisible\|community_visible" el-templo-api/src`.

| # | Archivo:línea | Qué hace hoy | Impacto de la fase |
|---|---|---|---|
| 1 | `scheduling/community-visibility.ts:58` `effectiveVisible` | preferencia ?? regla por defecto | única regla; sumar las partes acá (puro, sin DB) |
| 2 | `scheduling/community-visibility.ts:70` `listAccess` | reciprocidad: oculto ve solo el número | `viewerVisible` pasa a ser "aparezco en quiénes van" (general Y parte) |
| 3 | `scheduling/attendees-service.ts:160` | `loadSlotBookers` selecciona `preference: memberProfiles.communityVisible` | sumar las columnas nuevas al select |
| 4 | `scheduling/attendees-service.ts:131-137` `viewerAccess` → `listAccess` (L132) | arma el acceso a partir de `state.visible` | sin cambio si `state.visible` ya es "quiénes van" |
| 5 | `scheduling/attendees-service.ts:204-212` `visibleBookers` → `effectiveVisible` (L206) | ocultos no generan fila | pasar las partes nuevas |
| 6 | `scheduling/attendees-service.ts:284-285`, `:300` (`getSlotAttendees`) | `viewerAccess(state)`, `viewer = {visible, noticeSeen}`, `visibleBookers` | verificar el objeto `viewer` (L285) |
| 7 | `scheduling/attendees-service.ts:388`, `:406` (`getDayAttendees`) | idem para las caras del día | idem |
| 8 | `scheduling/community-service.ts:60` + `:102` `getViewerCommunityState` | estado propio: `visible`, `preference` | exponer también el estado de cada parte |
| 9 | `scheduling/community-service.ts:139` + `:159` `hiddenCommunityUserIds` | quiénes están ocultos HOY | debe significar "oculto de quiénes van" (no del Olimpo): lo usan los textos de regalos |
| 10 | `scheduling/community-service.ts:171-184` `setCommunityVisibility` | upsert de la preferencia | extender a las partes (ver patrón abajo) |
| 11 | `aura/gift-eligibility.ts:254-270` `giverAccess` → `listAccess` (L260); `hiddenOnly` L268 | quien da: ve la lista (plan vigente y visible) | D-07: sin cambio de regla; verificar con las partes |
| 12 | `aura/gift-eligibility.ts:304` + `:395-401` `listEligibleClassmates` | receptor visible o no | D-06: parámetro nuevo para el profe |
| 13 | `auth/routes.ts:32` import, `:1115` select, `:1139-1144` `effectiveVisible`, `:1216` `communityVisible` | `GET /auth/me` | seguir mandando `communityVisible` (lectura de la app vieja) y sumar los campos nuevos |
| 14 | `aura/gift-label-inputs.ts:59` | giver oculto no se nombra (solo `giverKind === "alumno"`) | verificar: solo debe mirar "quiénes van" |
| 15 | `notifications/inbox-service.ts:379` | idem para la bandeja | idem |
| 16 | `aura/gift-service.ts:915` | receptor oculto en "regalos dados hoy" (solo alumno) | idem |
| 17 | `db/schema/member-profiles.ts:85-92` | columnas `communityVisible`, `communityNoticeSeenAt` | columnas nuevas |
| 18 | Tests que siembran la columna: `test/aura/_gift-fixtures.ts:315-324` (`setCommunityVisible`, usada en 25 sitios de `test/aura/`), `test/scheduling/attendees.test.ts:366`, `test/scheduling/day-attendees.test.ts:319` | upsert directo de `communityVisible` | siguen valiendo si `community_visible` conserva su significado |

No hay lecturas por SQL crudo fuera de esos archivos (búsqueda de `community_visible` en `src` sin migraciones: solo schema).

### `src/db/migrations/0363_member_profiles_community_parts.sql` (migración, batch)

**Análogos:** `0347_member_profiles_community.sql` (la misma tabla, columnas nullable), `0353_member_profiles_aura_celebrated.sql` (una columna nullable, encabezado modelo), `0326_activity_booking_cutoffs.sql` (ALTER nullable + UPDATE de datos en el mismo archivo).

**Modelo de columnas nullable en la misma tabla** (`0347_member_profiles_community.sql`, completo):
```sql
-- 0347_member_profiles_community.sql
-- Fase 214 Comunidad de anotados (D-05, D-06, D-11, D-47).
--
-- member_profiles suma 2 columnas para la visibilidad del alumno en la lista
-- de anotados de una clase:
--   community_visible          preferencia explicita del alumno. NULL significa
--                              que rige la regla por defecto (adulto y sede
--                              argentina), asi al cumplir 18 pasa a visible sin
--                              guardar nada
--   community_notice_seen_at   primera vez que vio el aviso de visibilidad. La
--                              API no la pisa en las marcas siguientes
-- ...
ALTER TABLE member_profiles
  ADD COLUMN community_visible TINYINT(1) NULL,
  ADD COLUMN community_notice_seen_at TIMESTAMP NULL;
```

**Modelo de ALTER + backfill condicionado** (`0326_activity_booking_cutoffs.sql`, L1-29):
```sql
ALTER TABLE activities ADD COLUMN booking_close_minutes INT NULL AFTER wellhub_enabled;

ALTER TABLE activities ADD COLUMN cancel_close_minutes INT NULL AFTER booking_close_minutes;

UPDATE activities
  SET booking_close_minutes = 30
  WHERE tenant_id = 1 AND is_special = 1 AND special_line = 'Yoga'
    AND booking_close_minutes IS NULL;
```
Encabezado de 0326: explica el dato de prod, que el UPDATE es no-op en una DB sin esos datos y que está "Escrita a mano (db:generate sigue roto por el drift de goal_plan_type)".

**Reglas del archivo:** sin `;` dentro de comentarios `--` (el runner corta por `;` antes de quitar comentarios; los tests de provisión usan el mismo parser). Backfill idempotente (`WHERE ... IS NULL`). Estructura recomendada: encabezado con fase, decisiones (D-02, D-08, D-10) y cifras de prod (6 ocultos, 10 de España que eligieron mostrarse, al 2026-11-26); `ALTER`; `UPDATE` condicionado. Los datos de prod van en migración (regla 4 del skill); los de prueba nunca.

**Diseño de mínimo impacto sugerido (la decisión es del planificador, Claude's Discretion):**

- Mantener `community_visible` con su significado actual = "quiénes van" (las 5 lecturas y los 25 sitios de test siguen correctos sin tocarlos; D-08 se cumple solo para quienes eligieron mostrarse y para quienes eligieron ocultarse).
- Agregar dos columnas nullable: un interruptor general (NULL = encendido, así el general no congela valores por defecto) y la parte del Olimpo (NULL = regla por defecto: España y menores ocultos, adultos de Argentina visibles). D-10 se cumple sin copiar nada: los 10 de España que eligieron mostrarse quedan con Olimpo NULL, que por regla por defecto es oculto.
- Backfill único: `general = 0` donde `community_visible = 0` (los 6 que eligieron ocultarse quedan con el general apagado, D-08). Los que eligieron mostrarse no necesitan UPDATE.
- Efectivo por parte: `general && (parte ?? porDefecto)`. Para el Olimpo además `!isMinor` siempre (COM-05).
- Alternativa (reutilizar `community_visible` como general y dos columnas nuevas para las partes) obliga a backfill `lists = community_visible`, rompe la semántica de los 25 sitios de test y de la app vieja. Es más trabajo y más riesgo.
- Trampa a resolver en el plan: un alumno de España (default oculto) que prende el general sin tocar nada ve las dos partes en "apagado" porque su regla por defecto es oculto. La pantalla del Perfil debe mostrar el estado EFECTIVO de cada parte, y el servidor decidir si al prender el general guarda las partes explícitas.
- Compatibilidad con la app 1.9.x publicada: sigue mandando `PUT {visible}` y leyendo `communityVisible`. `communityVisible` de `/auth/me` debe seguir significando "aparezco en quiénes van" (general Y parte).

**Test de migración:** copiar el esqueleto de `test/migrations/0353-member-profiles-aura-celebrated.test.ts` (INFORMATION_SCHEMA: tipo, `IS_NULLABLE = 'YES'`, sin default; guard estático sin `;` en comentarios) y, para el backfill, el esqueleto de `test/migrations/0359-aura-retro-especiales.test.ts` (extrae los `UPDATE` reales con `splitSqlStatements` del runner y los corre contra filas sembradas; los ids salen de `registerUser`, nunca fijos):
```typescript
import { splitSqlStatements } from "../../src/db/run-migrations";
const RETRO_STATEMENTS = splitSqlStatements(
  readFileSync(MIGRATION, "utf8"),
).filter((s) => s.trimStart().toUpperCase().startsWith("UPDATE MEMBER_PROFILES"));
```
(el filtro de `0359` es `startsWith("UPDATE AURA_TRANSACTIONS")`; adaptarlo). Nota: el guard de `0353` exige "no inserta datos"; si la migración hace UPDATE, ese guard no se copia tal cual.

### `src/db/schema/member-profiles.ts` (modelo, CRUD)

**Análogo:** el bloque propio de L85-92. Patrón (L85-91):
```typescript
    // Fase 214 (comunidad de anotados), migración 0347: `communityVisible` es la
    // preferencia explícita del alumno para aparecer en la lista de anotados
    // (NULL = rige la regla por defecto: adulto y sede argentina, ver
    // scheduling/community-visibility.ts). `communityNoticeSeenAt` guarda la
    // primera vez que vio el aviso de visibilidad y no se pisa.
    communityVisible: boolean("community_visible"),
    communityNoticeSeenAt: timestamp("community_notice_seen_at"),
```
Agregar las columnas nuevas con el mismo estilo (`boolean("snake_case_name")` sin `.notNull()` ni default, comentario con fase 218, migración 0363 y significado del NULL). Nombre físico en el primer argumento, idéntico byte a byte al SQL (regla 6 del skill). No usar `mysqlEnum` acá.

### `src/modules/scheduling/community-visibility.ts` (utilidad pura, transform)

**Análogo:** el mismo archivo. Mantener las reglas puras, sin DB ni reloj; la fecha local entra por parámetro (L1-19).

**Patrón de entrada y regla** (L44-66):
```typescript
export interface DefaultVisibilityInput {
  dateOfBirth: string | null;
  branchCountry: string;
  todayLocal: string;
}

/** Regla por defecto (D-11, D-47): adulto y sede argentina. */
export function defaultVisible(input: DefaultVisibilityInput): boolean {
  return (
    !isMinor(input.dateOfBirth, input.todayLocal) &&
    input.branchCountry === DEFAULT_COUNTRY
  );
}

/** La preferencia explicita del alumno le gana a la regla por defecto (D-05). */
export function effectiveVisible(
  input: { preference: boolean | null } & DefaultVisibilityInput,
): boolean {
  return input.preference ?? defaultVisible(input);
}
```

**Patrón de reciprocidad** (L68-79), a espejar para el Olimpo (D-03, lo consume la fase 221):
```typescript
export type ListAccessReason = "ok" | "sin_plan" | "oculto";

export function listAccess(input: {
  isStaff: boolean;
  hasPlanInEffect: boolean;
  viewerVisible: boolean;
}): { canSeeList: boolean; reason: ListAccessReason } {
  if (input.isStaff) return { canSeeList: true, reason: "ok" };
  if (!input.hasPlanInEffect) return { canSeeList: false, reason: "sin_plan" };
  if (!input.viewerVisible) return { canSeeList: false, reason: "oculto" };
  return { canSeeList: true, reason: "ok" };
}
```
Agregar, en este mismo archivo: las funciones del efectivo de cada parte y del general (puras, testeables con bordes exactos como el 29 de febrero de `isMinor`), y una función de acceso al Olimpo con la misma forma que `listAccess`. Sin carpeta ni archivo nuevo.

### `src/modules/scheduling/community-service.ts` (servicio, CRUD)

**Análogo:** el mismo archivo.

**Imports y contexto de tenant** (L17-29):
```typescript
import { and, eq, inArray, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { NotFoundError } from "../shared/errors";
import { ALL_STAFF_ROLES } from "../shared/permissions";
import { activeMemberExists } from "../shared/active-member";
import { tenantValues, tenantWhere, type TenantContext } from "../shared/tenant";
import { effectiveVisible } from "./community-visibility";
```

**Lectura con joins que llevan `tenantWhere` literal** (L53-79): `select` de `users` con `leftJoin` a `branches` y `memberProfiles`, ambos con `and(tenantWhere(tabla, ctx), eq(...))`. Sumar las columnas nuevas al `select` y a `ViewerCommunityState` (L33-44).

**Upsert del interruptor** (L170-184), a extender:
```typescript
export async function setCommunityVisibility(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  visible: boolean,
): Promise<ViewerCommunityState> {
  // Upsert sin mirar `affectedRows` (mysql2 usa FOUND_ROWS): un socio freemium
  // puede no tener fila de `member_profiles`.
  await db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx, { userId, communityVisible: visible }))
    .onDuplicateKeyUpdate({ set: { communityVisible: visible } });
  return getViewerCommunityState(db, ctx, userId);
}
```
Para el cambio de una o varias partes en una llamada, construir el `set` solo con las claves enviadas (no pisar las otras: D-02, "el estado de cada parte se guarda aparte"). El `userId` sale siempre del JWT (L15).

**`hiddenCommunityUserIds`** (L123-168): mismo select con `inArray(schema.users.id, ids)`; el criterio debe seguir siendo "oculto de quiénes van" (el general apagado también oculta).

### `src/modules/scheduling/attendees-service.ts` (servicio, request-response)

Ver el inventario (filas 3 a 7). Patrón del filtro a ajustar (L204-212):
```typescript
function visibleBookers(rows: SlotBooker[], today: string): SlotBooker[] {
  return rows.filter((row) =>
    effectiveVisible({
      preference: row.preference ?? null,
      dateOfBirth: row.dateOfBirth,
      branchCountry: row.branchCountry,
      todayLocal: today,
    }),
  );
}
```
Cada fila ya trae `preference`, `dateOfBirth` y `branchCountry`: sumar el general al `select` de `loadSlotBookers` (L160) y pasarlo a la función pura.

### `PUT /api/members/scheduling/attendees/visibility` (ruta + validación)

**Ruta actual** (`scheduling/routes.ts:1435-1462`):
```typescript
  fastify.put<{ Body: { visible: boolean } }>(
    "/attendees/visibility",
    { schema: communityVisibilitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.community.visibility");
        const state = await setCommunityVisibility(
          fastify.db, ctx, request.user.userId, request.body.visible,
        );
        return { visible: state.visible, noticeSeen: state.noticeSeen };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member community visibility");
      }
    },
  );
```
**Schema actual** (`scheduling/schemas.ts:1085-1105`): body `type: "object"`, `required: ["visible"]`, `additionalProperties: false`, respuesta 200 con `required: ["visible", "noticeSeen"]`. Para aceptar los campos nuevos: hacer opcionales las propiedades (agregar `minProperties: 1` o validar en el servicio), conservar `visible` para la app vieja y ampliar la respuesta con el estado de cada parte. El id de usuario nunca va en el body (el test `PUT visibility ignora un userId en el body` lo exige).

**Gate de tenancy:** extender esta ruta NO crea una entrada nueva en `test/tenant-manifest.ts` (L1316 ya existe, categoría `tenant-scoped`). Si se crea una ruta nueva, ver "Gates y convenciones".

### `GET /api/auth/me` (`auth/routes.ts`)

**Patrón** (L1111-1148 y L1216-1217): se suman columnas a la MISMA lectura de `member_profiles` (sin consulta extra) y se calcula el efectivo con la regla pura:
```typescript
      const communityVisible = effectiveVisible({
        preference: profileRows[0]?.communityVisible ?? null,
        dateOfBirth: user.dateOfBirth,
        branchCountry,
        todayLocal: todayInTz(branchTimezone),
      });
```
y en la respuesta `communityVisible,` `communityNoticeSeen,`. No hay schema de respuesta estricto para estos campos (solo aparecen en `routes.ts`). Agregar los campos nuevos de forma aditiva y mantener `communityVisible`.

### App de alumnos: Perfil, store y composable

**Sección `#comunidad`** (`el-templo-app/src/pages/ProfilePage.vue:119-168`): `<section v-if="showCommunity" id="comunidad" ref="communityRef">` con un `<label class="profile-row">` y un `q-toggle`:
```vue
          <label
            v-if="userStore.profile?.communityVisible !== undefined"
            ref="visibilityRowRef"
            class="profile-row"
            :class="{ 'profile-row--flash': visibilityFlash }"
          >
            <div class="profile-row__text profile-row__value--grow">
              <span class="profile-row__value profile-row__value--regular"
                >Aparecer en las listas de la clase</span
              >
              <span class="profile-row__caption">{{ VISIBILITY_CAPTION }}</span>
            </div>
            <q-toggle
              :model-value="userStore.profile?.communityVisible"
              color="primary"
              @update:model-value="onVisibilityChange"
            />
          </label>
```
Replicar la fila (mismas clases `profile-row`, `profile-row__text`, `profile-row__caption`) para el general y las dos partes; las partes con `:disable` cuando el general está apagado (D-02). El `v-if="... !== undefined"` es el patrón de compatibilidad con API vieja (L445-449, `showCommunity`). Mantener `id="comunidad"`, el `ref`/`visibilityFlash` (resalte al llegar desde "Ocultarme", L519-548, L861-866) y los textos con el vocabulario de D-04 (Olimpo, nunca "ranking").

**Guardado optimista con reversión** (L492-515), patrón a replicar por interruptor:
```typescript
async function onVisibilityChange(next: boolean): Promise<void> {
  const previous = userStore.profile?.communityVisible
  if (visibilitySaving.value || previous === undefined || previous === next) return
  visibilitySaving.value = true
  userStore.setCommunityVisible(next)
  try {
    await community.setVisibility(next)
    $q.notify({ type: 'positive', message: next ? '...' : '...' })
  } catch (err: unknown) {
    userStore.setCommunityVisible(previous)
    log.error('No se pudo guardar la visibilidad en las listas', {
      error: err instanceof Error ? err.message : String(err),
    })
    $q.notify({ type: 'negative', message: 'No pudimos guardar el cambio. Probá de nuevo.' })
  } finally {
    visibilitySaving.value = false
  }
}
```
Estilo de la app: sin punto y coma, comillas simples, `createLogger('ProfilePage')` (L371, L391). Prohibido `console.*`.

**Store** (`stores/useUserStore.ts:439-449`): `setCommunityVisible(visible)` hace `profile.value = { ...profile.value, communityVisible: visible }`; tipo en L82-83 (`communityVisible?: boolean` opcional = API vieja). Los campos nuevos van opcionales con el mismo comentario y un setter nuevo, exportado en el `return` (L1098-1099). Pinia composition API (`defineStore` con `setup`).

**Composable** (`composables/useCommunityApi.ts:30-37`): `setVisibility(visible)` hace `api.put('/members/scheduling/attendees/visibility', { visible })`; ampliar firma y tipo de respuesta. Debe seguir exponiendo `cleanup()` (convención del repo: sin `onUnmounted` dentro del composable).

**Textos a revisar sin cambio de comportamiento:** `AttendeesSheet.vue:109-126` ("Ocultarme" → `/profile#comunidad`, L356 y L362) y `TodayCard.vue:186-188` (`goToCommunitySwitch`, comentario "Aparecer en las listas"). El ancla `#comunidad` no cambia.

Tests de la app: el repo solo tiene tests unitarios chicos en `el-templo-app/test/` (no hay test de `ProfilePage`). Si se agrega lógica pura, un archivo `*.test.ts` junto a los existentes (por ejemplo `test/level-display.test.ts`). CI no typechequea la app: correr `vue-tsc` local.

---

## Frente 2. Aviso del cuarto regalo de Aura del profe

### Dónde y cómo regala el profe (confirmado)

- API: `POST /api/admin/aura/gifts` (`gift-admin-routes.ts:127-149`) → `AuraGiftService.giveCoachGift` (`gift-service.ts:497-621`). Solo `isCoachLikeRole`; la sede sale de `request.scope`.
- Pantalla: **admin**, detalle de la clase en Horarios. `SlotDetailDialog.vue` lista a los asistentes (`AttendanceGiftAction` en L620-626, botón `volunteer_activism`) y abre `CoachGiftDialog` (L840-850). El estado de cada fila (`gift.state`: `disponible`, `dado`, `anulado`, `no_participa`) viene de `GET /api/admin/attendance/slot/:scheduleId/:date` (`attendance/routes.ts:140-209`, `coachGiftStatesForSlot`).
- Los profes no ven la página Comunidad del admin; solo ven el botón en la clase (inventario §5).

### `aura_gifts` (tabla, ya alcanza; sin tabla nueva)

**Analogo:** `src/db/schema/aura-gifts.ts:49-122`. Columnas relevantes para "sesión": `giverUserId`, `giverKind` (`'profe'`), `branchId`, `scheduleId`, `sessionDate`, `status` (`vigente`/`anulado`), `createdAt`. Índice útil: `idx_aura_gifts_tenant_giver_date (tenant_id, giver_user_id, session_date)`. Único del profe: `uq_aura_gifts_tenant_coach_day (tenant, giver, receiver, coach_gift_date)`. Una "sesión" = `(scheduleId, sessionDate)`; falta decidir si se cuenta por profe (`giverUserId`) o por clase en total. Recomendado por profe (el aviso es para quien está regalando; en una clase puede haber dos profes). Falta decidir si los regalos anulados cuentan (hoy `giftsByCoach` cuenta solo `vigente`, mientras `coachGiftStatesForSlot` trata el anulado como ocupando el lugar del día).

### `gift-eligibility.ts` — D-06 y D-07 (servicio, CRUD lectura)

**Análogo:** el mismo archivo. Imports y reglas (L38-60). Las dos líneas del inventario, hoy:

`giverAccess` (L254-270), D-07: sin cambio de regla.
```typescript
  const state = await getViewerCommunityState(db, ctx, userId);
  const access = listAccess({
    isStaff: state.isStaff,
    hasPlanInEffect: state.hasPlanInEffect,
    viewerVisible: state.visible,
  });
  const canGive = access.canSeeList && !state.isStaff;
  const hiddenOnly = !state.isStaff && access.reason === "oculto";
```
`listEligibleClassmates` (L281-409), D-06: el filtro del receptor (L395-402):
```typescript
    const visible = effectiveVisible({
      preference: row.preference ?? null,
      dateOfBirth: row.dateOfBirth,
      branchCountry: row.branchCountry,
      todayLocal,
    });
    if (!visible) continue;
```
La firma ya distingue al profe con `excludeUserId: number | null` ("`null` cuando regala el profe", L274-275), aunque `giveCoachGift` pasa `coach.userId` (no `null`); no usar eso como señal. Agregar un campo explícito en el objeto `input` (por ejemplo `includeHidden?: boolean`, por defecto `false`) y que solo el profe lo pase en `true`. Mismos `tenantWhere` literales en `where` y `join` ("`aura_gifts` es strict", L36-37).

Llamadas del profe a cambiar (`gift-service.ts`):
```typescript
      // L526, dentro de giveCoachGift (transacción)
      const classmates = await listEligibleClassmates(tx, ctx, {
        scheduleId: cls.scheduleId,
        sessionDate: cls.sessionDate,
        excludeUserId: coach.userId,
        todayLocal: today,
      });
      const receiver = classmates.find((mate) => mate.userId === cls.memberId);
      if (!receiver) throw new GiftError("REGALO_NO_DISPONIBLE");
```
```typescript
      // L691, dentro de coachGiftStatesForSlot (una llamada por panel)
      const classmates = await listEligibleClassmates(this.db, ctx, {
        scheduleId: input.scheduleId, sessionDate: input.date,
        excludeUserId: viewer.userId, todayLocal: today,
      });
      for (const mate of classmates) eligible.add(mate.userId);
```
Los de alumno que NO cambian: `gift-service.ts:276`, `:339`, `:412`.

### `gift-label-inputs.ts` e `inbox-service.ts` (verificar, probablemente sin cambio de código)

Los dos llaman a `hiddenCommunityUserIds` solo para dadores de tipo alumno (`.filter((row) => row.giverKind === "alumno")`, `gift-label-inputs.ts:59-63` y `inbox-service.ts:379-385`), y el nombre del profe nunca se oculta (`giverLastInitial: row.giverKind === "profe" ? null : ...`). Con D-06, un receptor oculto que recibe de un profe sigue viendo "tu profe X te regaló…". Lo único a verificar es que `hiddenCommunityUserIds` siga significando "oculto de quiénes van" y que los tests de `celebration.test.ts`, `gifts-admin-list.test.ts` y `member-aura-movements.test.ts` (los que usan `oculto`) sigan en verde. `gift-service.ts:915` (regalos dados hoy, solo alumno → receptor oculto sin nombre) tampoco cambia (D-07).

### Test existente que D-06 invierte

`test/aura/gifts-coach.test.ts`:
- Caso (7), L399-418: afirma que un alumno oculto da 409 `REGALO_NO_DISPONIBLE` junto con staff y de prueba. Con D-06 el oculto debe salir de ese arreglo (`for (const objetivo of [oculto, staff, deprueba])`) y pasar a un caso propio que espera 201, ledger de +monto y fila en `aura_gifts`.
- Caso (9), L433-475: afirma `fila(oculto.id)?.gift?.state` = `"no_participa"` (L471). Con D-06 pasa a `"disponible"`.
- La siembra es `setCommunityVisible(app, oculto.id, false)` de `_gift-fixtures.ts:315-324`.

### Pop-up "¿Regalar igual?" (admin, componente)

No hay un componente de confirmación genérico en `el-templo-admin/src/components/` (no existe `ConfirmDialog` en el admin; el de la app de alumnos es `el-templo-app/src/components/ConfirmDialog.vue`). Hay dos patrones usados en el admin; ambos válidos:

**Patrón A, `$q.dialog` imperativo** (`el-templo-admin/src/pages/PlanesPage.vue:628-645`; hay más en `PlanesPage.vue:678`, `AlumnosPage.vue:1017`, `ProgramasPage.vue:218`):
```typescript
function confirmDeactivate(plan: PlanListItem) {
  $q.dialog({
    title: 'Desactivar plan',
    message: `Desactivar "${plan.name}"? No podra ser asignado a nuevos miembros.`,
    cancel: { flat: true, label: 'Cancelar' },
    ok: { color: 'negative', label: 'Desactivar' },
  }).onOk(async () => {
    try {
      await subscriptionsApi.deactivatePlan(plan.id);
      $q.notify({ type: 'positive', message: 'Plan desactivado' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error deactivating plan', { error: message });
      $q.notify({ type: 'negative', message: 'Error desactivando plan' });
    }
  });
}
```
`CoachGiftDialog.vue` ya hace `const $q = useQuasar()` (L38-39). Para "regalar igual" usar `ok: { color: 'primary', label: 'Regalar igual' }` (no `negative`: no es una acción destructiva) y `cancel` con "Cancelar"; un `Promise` que resuelva booleano evita anidar `onOk`.

**Patrón B, `q-dialog` anidado** (`SlotDetailDialog.vue:884-939`, "Cancel-class dialog"): `<q-dialog v-model="..." persistent>` con `q-card`, `q-card-section`, `q-card-actions align="right"` y botones `flat` / `unelevated`.

**Lugar exacto para el chequeo:** `CoachGiftDialog.vue:onGive` (L77-107), antes de `giftsApi.giveAsCoach(...)`:
```typescript
async function onGive() {
  const chosen = reason.value;
  if (chosen === null || giving.value) return;

  giving.value = true;
  try {
    const result = await giftsApi.giveAsCoach(props.attendanceId, chosen);
    close();
    emit('given', { amount: result.amount, reason: chosen });
    $q.notify({ type: 'positive', message: `Le diste ${result.amount} de Aura a ${props.firstName}.` });
  } catch (err: unknown) {
    const code = giftErrorCode(err);
    if (code === 'REGALO_YA_DADO') { /* ... */ }
    else if (code === 'REGALO_VENCIDO' || code === 'REGALO_NO_DISPONIBLE') { /* ... */ }
    else {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error dando Aura como profe', { error: message, code });
      $q.notify({ type: 'negative', message: 'No pudimos dar el Aura. Probá de nuevo.' });
    }
  } finally {
    giving.value = false;
  }
}
```
**De dónde sale el conteo de la sesión:** `SlotDetailDialog.vue` ya tiene `attendanceList` con `member.gift.state` y actualiza la fila al instante con `markGiftGiven` (L1417-1427), de modo que contar `gift?.state === 'dado'` en esa lista da el número vivo sin pedir nada. `CoachGiftDialog` hoy recibe `amount` (el `coachGiftAmount` del panel, L56-57); el patrón para sumar el dato es una prop más (ejemplo `giftsInSession` y `warnAfter`) pasada en el `<CoachGiftDialog ... />` de `SlotDetailDialog.vue:840-850`. El umbral (por defecto 3) viaja igual que `coachGiftAmount`: `attendance/schemas.ts:212` declara `coachGiftAmount: { type: ["integer", "null"] }` en el response de `GET /slot/:scheduleId/:date`; sumar ahí el umbral y llenar el valor en `attendance/routes.ts:195-203` (el schema de respuesta NO declara `additionalProperties:false` en ese nivel, pero Fastify serializa solo lo declarado: hay que declarar el campo nuevo). `loadAttendance` (L1443-1449) ya hace `coachGiftAmount.value = result.coachGiftAmount ?? null`.

Dato a decidir: el cuarto regalo exige que el aviso salga cuando ya hay 3 en la sesión (`dados >= umbral`). Con el conteo del cliente, otro profe o el mismo en otro dispositivo no se refleja hasta recargar; es aceptable porque nunca bloquea (D-11). El admin no tiene vitest instalado ni corre sus tests en CI (`utils/__tests__/coach-gift-view.test.ts` L1-3 lo explica); si se agrega lógica pura, ponerla en `utils/coach-gift-view.ts` con imports relativos (regla del archivo, L10) y su test en `utils/__tests__/`.

### Admin: ajuste del umbral 3 (modelo `aura.gift_coach_amount`)

**Servicio, `src/modules/aura/gift-settings.ts`** (modelo completo, L1-103). Clave y lectura fail-closed:
```typescript
export const COACH_GIFT_SETTING_KEY = "aura.gift_coach_amount";
const INTEGER_TEXT = /^[0-9]{1,4}$/;

export async function getCoachGiftAmount(db: DbInstance, ctx: TenantContext, log?: FastifyBaseLogger): Promise<number> {
  const [row] = await db
    .select({ settingValue: tenantSettings.settingValue })
    .from(tenantSettings)
    .where(and(tenantWhere(tenantSettings, ctx), eq(tenantSettings.settingKey, COACH_GIFT_SETTING_KEY)))
    .limit(1);
  if (!row) return COACH_GIFT_AMOUNT.default;
  const text = row.settingValue.trim();
  const parsed = INTEGER_TEXT.test(text) ? Number(text) : Number.NaN;
  if (!isValidCoachGiftAmount(parsed)) {
    log?.warn({ settingKey: COACH_GIFT_SETTING_KEY }, "Valor del regalo del profe inválido en la base: se usa el default");
    return COACH_GIFT_AMOUNT.default;
  }
  return parsed;
}
```
Escritura (L83-103): valida con `isValidCoachGiftAmount`, lanza `BadRequestError` sin escribir, `db.insert(tenantSettings).values(tenantValues(ctx, { settingKey, settingValue })).onDuplicateKeyUpdate({ set: { settingValue } })`. Copiar el patrón para una clave nueva (por ejemplo `aura.gift_coach_warn_after`) con `getCoachGiftWarnAfter` y `setCoachGiftWarnAfter`; declarar la clave como constante exportada y no repetir el literal en otro archivo (comentario L30).

**Reglas, `gift-rules.ts:73-81`:** `COACH_GIFT_AMOUNT = { default: 2, min: 1, max: 10 } as const` y `isValidCoachGiftAmount`. Agregar un par análogo para el umbral (`default: 3`, rango a decidir).

**Rutas, `gift-admin-routes.ts:251-293`:** `GET /gift-settings` (roles `SETTINGS_READ_ROLES`: dueño, admin, admin_sede) y `PUT /gift-settings` (`SETTINGS_WRITE_ROLES`: dueño y admin). Estructura de cada una:
```typescript
        if (!SETTINGS_WRITE_ROLES.includes(request.user.role)) { return denyGift(reply); }
        const ctx = assertTenant(request.scope, "aura.admin.settings.put");
        const coachGiftAmount = await setCoachGiftAmount(fastify.db, ctx, request.body.coachGiftAmount);
        return { coachGiftAmount };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "aura.admin.settings.put");
```
**Schemas, `gift-schemas.ts:257-292`:** respuesta `coachGiftAmountResponseSchema` con `required: ["coachGiftAmount"]` y `additionalProperties: false`; el body de `PUT` es `required: ["coachGiftAmount"]`. Si se extiende la misma ruta, hay que ampliar respuesta y body (y volver opcionales los campos del body, para que quien edite solo uno no mande ambos). Si se crea una ruta nueva (`/gift-settings/...`), se dispara el gate ISO-01 (ver "Gates"): `test/tenant-manifest.ts:2149-2157` tiene las dos de `/gift-settings` con `categoria: "templo-module", modulo: "templo-gamification"`.

**Cliente admin:** `composables/useAuraGiftsApi.ts:125-135` (`getSettings`, `saveSettings(coachGiftAmount)`); UI en `components/comunidad/RegalosTab.vue:35-90` (tarjeta "Valor del regalo del profe": `q-input type=number`, regla `amountRule`, botón "Guardar valor", `canEditValue` solo dueño y admin) y lógica L340-415 (`loadSettings`, `saveAmount`, `$q.notify` positivo y negativo, `log.error` con `createLogger`). El texto debe quedar en lenguaje de El Templo y sin jerga.

### Admin: marca para gerencia (D-13, Claude's Discretion; recomendado: resaltar en la tabla existente)

**Consulta existente, `gift-admin-queries.ts:371-431` `giftsByCoach`:** agrupa por profe y semana (lunes a domingo en hora de la sede):
```typescript
  const rows = await db
    .select({
      userId: schema.auraGifts.giverUserId,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      gifts: sql<number>`COUNT(*)`,
    })
    .from(schema.auraGifts)
    .innerJoin(schema.users, and(tenantWhere(schema.users, ctx), eq(schema.users.id, schema.auraGifts.giverUserId)))
    .where(and(
        tenantWhere(schema.auraGifts, ctx),
        eq(schema.auraGifts.giverKind, "profe"),
        eq(schema.auraGifts.status, "vigente"),
        gte(schema.auraGifts.sessionDate, weekStart),
        lte(schema.auraGifts.sessionDate, weekEnd),
        ...giftBranch,
    ))
    .groupBy(schema.auraGifts.giverUserId, schema.users.firstName, schema.users.lastName);
```
Para "qué profes pasaron de 3 en una sesión" hace falta una segunda agregación `GROUP BY giverUserId, scheduleId, sessionDate HAVING COUNT(*) > umbral` (o `>=` según la redacción final) en la misma función o en una auxiliar del mismo archivo, con el mismo `tenantWhere` literal y el filtro opcional por sede (`giftBranch`), y devolver por profe cuántas sesiones se pasaron y cuándo. `branchIds` sale de `enforcedBranchIds(request.scope)` y `requireBranchAccess` (el admin_sede solo ve sus sedes; ruta `GET /gifts/by-coach`, `gift-admin-routes.ts:216-249`).

**Schema de respuesta, `gift-schemas.ts:324-370`:** `adminGiftsByCoachSchema` tiene `additionalProperties: false` en cada nivel y `required` fijo; todo campo nuevo (por ejemplo `overLimitSessions` por profe) hay que declararlo o Fastify lo descarta al serializar. Tipo del cliente: `GiftsByCoach` en `composables/useAuraGiftsApi.ts`.

**UI, `components/comunidad/RegalosPorProfeCard.vue`:** tabla `q-markup-table` (L70-96) con columnas Profe y Regalos; patrones disponibles en el mismo archivo: estados `loading`/`ready`/`error`/`unavailable` (L100-134), navegación de semanas con `weeksBack`, contador `loadSeq` que descarta respuestas viejas. Agregar la marca (por ejemplo un `q-badge` o texto "pasó de 3 en N sesiones") dentro de la fila; sin push ni mail. `data-test` en cada elemento nuevo como el resto del archivo.

Si no se agrega ninguna ruta, no se dispara ningún gate de tenancy en esta parte.

---

## Frente 3. Cierre del descuento por Aura viejo (PROF-03, D-14)

### `subscriptions/routes.ts` (ruta, request-response)

**Punto único que arma el `moduleInput`** (L70-97):
```typescript
type AssignPlanRequestBody = AssignPlanInput & {
  auraSpend?: number;
  boardingPass?: boolean;
};

function pricingModuleInput(body: AssignPlanRequestBody): Record<string, unknown> {
  const moduleInput: Record<string, unknown> = {};
  if (body.auraSpend !== undefined) moduleInput.auraSpend = body.auraSpend;
  if (body.boardingPass !== undefined) {
    moduleInput.boardingPass = body.boardingPass;
  }
  return moduleInput;
}
```
Lo usan dos rutas: `POST /members/:userId/subscription/assign` (L389) y la de change-plan (L447). El rechazo explícito va acá, antes de armar el sobre: `throw new BadRequestError("...")` (clase de `modules/shared/errors.ts`, status 400; `handleServiceError` ya mapea `AppError`). No depender del handler `pricing.adjust`, que no corre con el módulo `templo-gamification` apagado.

**Preview con `auraSpend`** (`GET /members/:userId/subscription/pricing-preview`, L725-741): el preview acepta `auraSpend` en la query y lo reenvía. PROF-03 habla de "asignar", pero un preview que siga calculando descuentos que luego se rechazan es incoherente: decidir si el preview también rechaza o ignora (el `AssignPlanDialog.vue` llama `getPricingPreview(..., assignForm.value.auraSpend ?? undefined)`, L1980-1984, siempre con `undefined` hoy).

### `subscriptions/schemas.ts`

`auraSpend: { type: "integer", minimum: 0 }` en tres lugares: assign (L598), change-plan (L653) y query del preview (L1064). El body usa `additionalProperties: false` y Ajv `removeAdditional` ("descarta en silencio las claves que no están declaradas", comentario L566-568 y L629-631). Por eso borrar la propiedad NO produce 400: lo ignora. Opciones: (a) dejar la propiedad declarada y rechazar en `pricingModuleInput`; (b) declarar `auraSpend: { not: {} }` para que Ajv responda 400 de validación. Elegir una y testearla.

### `aura/pricing-benefits.ts` y `subscriptions/types.ts` (código de tramos)

Handler `pricingAdjustHandler` (L72-243): lee `moduleInput.auraSpend` con `typeof` (nunca `as`, T-176-16), tramos `AURA_DISCOUNT_TIERS` (`subscriptions/types.ts:186-191`: 500/1.000/2.000/5.000 = 5/10/20/30 %), gasta con `auraService.spend` (L215-220) y excluye planes paquete (L187-194). Es discreción del plan si se borra o se deja apagado; si se borra, hay que limpiar `index.ts:20` (`export { AURA_DISCOUNT_TIERS }`), `availableTiers` del preview (L126-128) y `el-templo-admin/src/types/subscription.ts:69,588`. El bloque del preview (`auraBalance`, `boardingPassEligible`) no es del descuento y no debe romperse.

### Admin `AssignPlanDialog.vue`

Ya apagado en la UI (comentario L391-396: "fase 214 D-22 ... assignForm.auraSpend queda siempre en null"). Lugares que aún mandan el campo: L1301 (`auraSpend: null as number | null`), L1980-1984 (preview), L2267-2269 (`auraSpend: !isKeepMode... ? (assignForm.value.auraSpend ?? undefined) : undefined`). Con el servidor rechazando, el valor `undefined` no se serializa y no rompe; la limpieza del cliente es opcional (`vue-tsc` local, CI no typechequea el admin). Actualizar el comentario L391-396 que dice "El soporte sigue en la API".

### Tests existentes que usan `auraSpend` (hay que triarlos, no solo agregar uno)

Conteo de apariciones (`grep -rn auraSpend el-templo-api/test`): `subscriptions/pricing-golden.test.ts` 17, `invitations/discount-arbiter-paths.test.ts` 10, `invitations/discount-characterization.test.ts` 10, `referral-partners/preview-parity.test.ts` 7, `tenancy/mod-02-pricing-module-off.test.ts` 6, `referrals/preview-parity.test.ts` 4, `subscriptions/lifecycle.test.ts` 3, `invitations/conversion-link.test.ts` 3, `referral-partners/change-plan-charge.test.ts` 3, `referral-partners/discount-charge.test.ts` 3, `referrals/discount-charge.test.ts` 3, `invitations/discount-arbiter.test.ts` 2, `invitations/discount-detail-previews.test.ts` 2, `referrals/change-plan-charge.test.ts` 1, `subscriptions/assign-proration-month-end.test.ts` 1.

Dos familias:
- **Por HTTP** (`assignPlan(app, adminToken, member.id, { planId, auraSpend })`, ejemplo `pricing-golden.test.ts:200-211`, `discount-arbiter-paths.test.ts:301-302`): con el rechazo devuelven 400 y hay que reescribirlas (usar el descuento por otro camino o borrarlas si su único objeto es el tramo de Aura).
- **A nivel servicio** (`moduleInput: { auraSpend: ... }`, ejemplo `invitations/discount-arbiter.test.ts:793` y `:871`): no pasan por la ruta; siguen funcionando mientras el handler exista.

Caso modelo para el comportamiento nuevo: `tenancy/mod-02-pricing-module-off.test.ts:120-140` (hoy "auraSpend ignorado, no error"), que hay que invertir a 400 y duplicar con el módulo prendido. Fixtures usadas: `createPlan`, `createMember`, `assignPlan`, `seedAuraBalance` (este último en `test/helpers.ts:820`).

---

## Patrones compartidos

### Aislamiento por gimnasio (todas las lecturas y escrituras de API)
**Fuente:** `el-templo-api/src/modules/shared/tenant.ts`
**Aplica a:** todo `select`, `update`, `insert` y `join` nuevo.
```typescript
import { tenantValues, tenantWhere, assertTenant, type TenantContext } from "../shared/tenant";
// lectura: .where(and(tenantWhere(schema.tabla, ctx), ...))   (también en cada join)
// escritura: .values(tenantValues(ctx, { ... }))
// ruta: const ctx = assertTenant(request.scope, "modulo.accion");
```
`aura_gifts` y `member_profiles` son strict: sin `tenantWhere` literal, el sentinel lanza `TenantSentinelError` en CI. Los accesos sin `tenant_id` no se agregan al `tenant-lint-allowlist.json` (solo se achica): usar `tenantWhere` o `/* tenant-safe: motivo */`.

### Manejo de errores en rutas
**Fuente:** `src/modules/shared/error-handler.ts` (`handleServiceError`) y `src/modules/shared/errors.ts` (`BadRequestError` 400, `NotFoundError` 404, `ValidationError` 400). Los rechazos del regalo salen por `sendGiftError` (`gift-errors.ts`, conserva el `code`).
```typescript
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member community visibility");
      }
```

### Logging y tipos
API: `request.log` / `fastify.log` (Pino); `catch (err: unknown)` con `instanceof Error`. Frontends: `createLogger('Nombre')` de `src/utils/logger.ts`, nunca `console.*`. Sin `any`.

### Guard de rol en rutas de staff
**Fuente:** `gift-admin-routes.ts:79-98` — `onRequest` con `fastify.authenticate`, chequeo de `ALL_STAFF_ROLES` y `attachCountryScope`; cada ruta con su propio chequeo (`SETTINGS_READ_ROLES`, `SETTINGS_WRITE_ROLES`, `isCoachLikeRole`) y `denyGift(reply)`. Las rutas de alumno toman `request.user.userId` del JWT y nunca del body.

---

## Gates y convenciones (de los skills `el-templo-db-migrations` y `el-templo-change-control`)

**Migraciones**
- Escritas a mano; `pnpm db:generate` está roto por el drift de `goal_plan_type`. Nunca `drizzle-kit migrate` ni `db:push` en trabajo comprometido. No tocar `src/db/migrations/meta/`.
- Numeración: máximo existente + 1. Hoy `0362` en `origin/master`, `origin/staging` y este worktree, así que `0363` (el runner aplica por orden lexicográfico y guarda cada nombre en `_migrations`). Re-verificar con `ls el-templo-api/src/db/migrations | sort | tail -3`.
- Sin `;` dentro de un comentario `--` (el runner y `test/setup.ts` cortan por `;` antes de quitar comentarios; ya rompió todo CI una vez, migración 0119).
- Archivo `.sql` en el MISMO commit que el cambio de schema.
- Datos de prod (el backfill) van en la migración; datos de prueba nunca. Staging y prod comparten host MySQL: una migración mergeada a master corre en prod. El backfill debe ser idempotente.
- Encabezado: fase, decisiones, por qué a mano, invariantes.
- Si el ALTER/UPDATE falla a medias, el runner lo reintenta desde arriba (ignora errores "Duplicate column"). Mantener la migración chica y de propósito único.
- Nombre físico de columna idéntico al primer argumento de `boolean("...")` (regla 6; `tsc` no lo detecta, solo CI).
- Variable de entorno nueva: no aplica en esta fase.

**Tests**
- Toda ruta nueva o modificada lleva test de integración en `el-templo-api/test/` contra MySQL real (`eltemplo_test`). No se corren localmente (CI los corre); typecheck sí (`npx tsc --noEmit` en la API, `vue-tsc` en app y admin: CI no typechequea los frontends).
- No hardcodear ids de `users`: salen de `registerUser` / `createStaffUser` / `seedMember`. Fechas relativas al día local de la sede (`todayInTz`, `addDays`), nunca fijas. Importar `TENANT_TEMPLO` de `test/fixtures/second-tenant.ts` y usar `tenantWhere(schema.tabla, CTX)` en las consultas directas de un test (el sentinel falla sin eso).
- Limpiar `tenant_settings`: `cleanAllTestData` NO la limpia (ejemplo `gifts-coach.test.ts:borrarValorDelProfe` y `gift-settings.test.ts:clearOwnKey`); borrar solo la clave propia en `afterEach`/`afterAll`.
- Cuidar los tests que afirman estados hoy válidos y que esta fase invierte (D-06, PROF-03): ver arriba.

**Gates de tenancy (rutas o jobs nuevos)**
- **ISO-01** (`test/tenancy/iso-01-manifiesto.test.ts`): ruta HTTP nueva → entrada `"<MÉTODO> <url>"` en `TENANT_MANIFEST` de `test/tenant-manifest.ts` (categoría `tenant-scoped`, o `templo-module` con `modulo: "templo-gamification"` para rutas de Aura del admin) y `ENTRADAS_BASELINE` +1 (hoy 608, L514 del test) con el título del `it`. Extender rutas existentes (`PUT /attendees/visibility`, `/gift-settings`, `/gifts/by-coach`, `/attendance/slot`) NO requiere esto.
- **CON-04** (`con-04-crons-per-tenant.test.ts`): solo si se agrega un job en `src/jobs/` (esta fase no lo necesita).
- **CON-06** (`con-06-lint.test.ts`): accesos a DB sin `tenant_id`; usar `tenantWhere` / `tenantValues`. Local: `pnpm --dir el-templo-api lint:tenant`.
- **ISO-03** (`iso-03-cobertura-*.test.ts`): una ruta nueva bajo los prefijos `/api/members/...` de scheduling o `/api/admin/...` listados necesita su caso con DOS `it` (aislamiento y control positivo) y bump de `CASOS_BASELINE`. `PUT /attendees/visibility` ya tiene el suyo (`iso-03-sched-escritura.test.ts:1578-1625`): revisar que siga válido con el cuerpo nuevo.
- Tabla nueva con `tenant_id`: no hay en esta fase (los 5 conteos fijos no se tocan).

**Git y flujo**
- `git add` SIEMPRE con rutas explícitas; nunca `-A` ni `.`. El árbol tiene archivos peligrosos sin trackear (llaves, credenciales, exportes de socios).
- Staging-first estricto, sin push sin OK, sin bump de versión (fase GSD, regla del milestone), sin instalar ni actualizar dependencias. Husky/lint-staged reescribe archivos al commitear; si falla, nuevo commit (no amend).
- Si un push posterior toca solo tests, agregar la marca `// deploy:` en cada componente del push (regla del repo para el filtro de rutas del deploy).
- Etiquetado visible al alumno: "Olimpo" y no "ranking"; "Ágora" para la pestaña; "encuentros" para eventos; no barrer "clase" ni "sesión" de textos existentes (D-04). Las sedes se nombran por calle, nunca por zona.

**Patrón de test de integración de visibilidad (modelo a copiar)**
Fuente: `test/scheduling/community-visibility.test.ts` (L1-120). Esqueleto:
```typescript
const MEMBER_URL = "/api/members/scheduling";
const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

  async function crearSocio(campos: {...} = {}): Promise<{ id: number; token: string }> {
    seq += 1;
    const email = `comunidad-${seq}-${Date.now()}@test.com`;
    const registered = await registerUser(app, { email, password: "pass123456", branchId: testBranchId });
    const id = (registered.user as { id: number }).id;
    // update de users con tenantWhere(schema.users, CTX), luego:
    const token = await getAuthToken(app, email, "pass123456");
    return { id, token };
  }

  function put(token: string, payload: unknown) {
    return app.inject({
      method: "PUT",
      url: `${MEMBER_URL}/attendees/visibility`,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as Record<string, unknown>,
    });
  }
```
Casos ya cubiertos que sirven de molde y deben mantenerse: PUT false/true con `/me` (L205-221), menor con preferencia explícita (L223-232), cumple 18 hoy (L234-241), sede `ES` por defecto oculta (L249-268, sede creada con `app.db.insert(schema.branches)` y borrada en `afterAll`), body inválido 400 (L316-322), `userId` en el body ignorado (L324-335), sin token 401 (L337-352). Para el aviso/regalo del profe: `aura/gifts-coach.test.ts` (clase de ayer con `seedGiftClass`, `seedMember`, `seedAttendance`, token del profe con `createStaffUser`, panel con `getPanel`) y `aura/_gift-fixtures.ts` (`seedGift` con `giverKind: "profe"` para sembrar regalos previos sin tocar el ledger). Para el conteo por profe: `aura/gifts-by-coach.test.ts`. Tests nuevos a escribir:
- Efectivo por parte: general apagado → nada; general prendido + parte apagada → solo la otra; los estados se guardan aparte y vuelven al prender (D-02).
- Defaults (D-09): España y menores ocultos también del Olimpo; adulto de Argentina visible; menor nunca en el Olimpo aunque lo active (COM-05).
- Migración (D-08, D-10): ocultos → general apagado; los de España que habían elegido mostrarse → quiénes van prendido y Olimpo oculto; quien nunca eligió, sin filas nuevas.
- Aura (D-05, VIS-03): un oculto sigue sumando por asistencia y ve su Aura en el detalle.
- D-06/D-07: el profe regala a un oculto (201) y alumno oculto no regala ni recibe de otro alumno (409 `REGALO_NO_DISPONIBLE`).
- Aviso (D-12): 3 regalos no avisan, el cuarto sí, y el servidor nunca bloquea (el POST del cuarto devuelve 201).
- Gerencia (D-13): la marca aparece para quien pasó de 3 en una misma sesión y no para quien repartió 3 en tres sesiones; aislamiento por gimnasio y por sede (admin_sede).
- PROF-03: `auraSpend` en assign y en change-plan → 400 con el módulo de Aura prendido y apagado; el saldo no se mueve.

---

## Sin análogo

Ninguno. Hay un solo elemento sin ejemplo exacto: **el aviso "¿Regalar igual?" dentro de `CoachGiftDialog`** no existe como segundo paso de un diálogo en el admin. Se arma con el patrón A (`$q.dialog`, `PlanesPage.vue:628`) o B (`q-dialog` anidado, `SlotDetailDialog.vue:884`), ambos citados arriba.

## Metadatos

**Alcance de búsqueda:** `el-templo-api/src` (módulos `scheduling`, `aura`, `auth`, `attendance`, `notifications`, `subscriptions`, `db/schema`, `db/migrations`), `el-templo-api/test` (aura, scheduling, tenancy, migrations, subscriptions, invitations, referrals, referral-partners), `el-templo-app/src` (pages, stores, composables, components, types), `el-templo-admin/src` (components, composables, pages, utils, types), skills de `.claude/skills/`.
**Archivos leídos:** unos 45 (lecturas dirigidas por línea; ninguno releído en el mismo rango).
**Fecha de extracción:** 2026-11-26.
**Sin cambios de código:** este documento es el único archivo escrito.
