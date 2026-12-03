# Fase 222: Accionables para el profe - Mapa de patrones

**Mapeado:** 2026-12-03
**Archivos analizados:** 17 (nuevos o modificados)
**Analogos encontrados:** 15 / 17 (2 sin analogo exacto, con mejor aproximacion)

Rutas relativas a `/home/franco/projects/et-222-accionables`. Migracion mas reciente en esta rama: `0373_debt_management_payment_method.sql`; en `origin/master` / `origin/staging` ya esta la `0374_encuentro_avisos_y_borradores.sql` (hotfix, revision 1), asi que la siguiente es **0375** (hacer `git fetch` y re-chequear antes de crear el archivo).

## Clasificacion de archivos

| Archivo nuevo o modificado | Rol | Flujo de datos | Analogo mas cercano | Calidad |
|---|---|---|---|---|
| `el-templo-api/src/modules/attendance/accionables.ts` (nuevo: calculo de grupos, una sola fuente para las dos vistas) | service (funcion pura + cargas en lote) | batch / transform | bloque de `prevRows`/`anniversaryLabel` de `attendance/service.ts:893-925` + `loadInvitationRosterTags` | role-match |
| `el-templo-api/src/modules/attendance/service.ts` (`getSlotAttendance`, modificar) | service | request-response + batch | si mismo | exacto |
| `el-templo-api/src/modules/scheduling/service.ts` (`getSlotDetail`, modificar) | service | request-response + batch | si mismo (batch `Promise.all` en 726-730) | exacto |
| `el-templo-api/src/modules/attendance/routes.ts` y `scheduling/routes.ts` (modificar: gate por rol) | route | request-response | `attendance/routes.ts:127-136` | exacto |
| primera membresia paga en lote (dentro de `accionables.ts`) | service (query) | batch | `analytics/ltv-service.ts:238` + `trial-funnel-service.ts:258-285` + `shared/membership.ts:45` | role-match |
| `el-templo-api/src/modules/attendance/accionables-settings.ts` (nuevo: textos editables por tenant, defaults en codigo) | service (config KV) | CRUD | `aura/gift-settings.ts` + `scheduling/label-descriptions.ts` + `conquer/settings.ts` | exacto |
| rutas admin GET/PUT/reset de textos (en `attendance/routes.ts` o archivo nuevo `accionables-routes.ts`) | route | CRUD | `aura/gift-admin-routes.ts:264-300` (GET/PUT `gift-settings`) | exacto |
| preferencia "Ocultar viñetas" por profe: migracion `0375_*.sql` + `db/schema/users.ts` + endpoint | migration + route | CRUD | `0366_users_can_give_aura.sql` + `/me/intro-stories` (`auth/routes.ts:1525`) | role-match |
| `el-templo-api/test/tenant-manifest.ts` + `iso-01-manifiesto.test.ts` (+N rutas) + `0190-0191-tenants.test.ts` (namespace nuevo) | test (gates) | n/a | entradas `gift-settings` (`tenant-manifest.ts:2204`) | exacto |
| tests de integracion API (`test/attendance/accionables.test.ts`, `test/scheduling/...`, `test/aura/gift-settings.test.ts`-like) | test | request-response | `test/check-ins/check-ins-roster.test.ts`, `test/attendance/attendance.test.ts:799-853`, `test/aura/gift-settings.test.ts` | exacto |
| `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue` (reestructurar lista) | component | request-response | si mismo (futura 251-511, hoy 514-648) | exacto |
| `el-templo-admin/src/components/scheduling/AccionableGroup.vue` (nuevo: bloque con banda de color) | component | presentacional | sketch 053 variante A (CSS `.A .grp/.gh`) + `RosterAura.vue` (scoped style) | role-match |
| `el-templo-admin/src/components/scheduling/MemberTags.vue` (modificar: sacar antiguedad, regla del segmento) | component | presentacional | si mismo (linea 40) | exacto |
| `el-templo-admin/src/types/attendance.ts`, `types/scheduling.ts` (campos nuevos) | model (tipos) | n/a | `SlotAttendanceItem` (`types/attendance.ts:48-80`) | exacto |
| pantalla de gerencia para editar textos (`components/settings/AccionablesTextsCard.vue`, en una pagina existente o ruta nueva) + `composables/useAccionablesApi.ts` | component + composable | CRUD | `components/settings/InvitationSettingsCard.vue` + `composables/useAuraGiftsApi.ts:146-156` | exacto |
| ruta/nav de esa pantalla (`router/routes.ts`, `config/templo-config.ts`) | config | n/a | entrada `configuracion/precios` (`routes.ts:394-399`, `templo-config.ts:517-523`) | exacto |
| tests admin (`utils/__tests__/*.test.ts` para la logica pura) | test | transform | `utils/__tests__/coach-gift-view.test.ts` | role-match |

Sin analogo exacto: la **preferencia por profe en el servidor** (no hay ninguna preferencia de UI de staff persistida en DB; solo `localStorage`) y **componente Vue montado con tests** (el admin solo tiene tests de utils y stores, ninguno monta componentes).

---

## Asignacion de patrones

### 1. `getSlotAttendance` / `getSlotDetail`: como se cargan los datos por alumno en lote

**Analogo:** `el-templo-api/src/modules/attendance/service.ts:667-1000` (vista de hoy) y `el-templo-api/src/modules/scheduling/service.ts:631-880` (vista futura).

**Docblock del tenant y deuda detectada** (`attendance/service.ts:660-666` y consultas 726-790): las dos consultas principales (`bookings` y `attendance`) NO llevan `tenantWhere(schema.bookings|attendance, ctx)`; dependen del `innerJoin` a `users` que si lo lleva. El contexto pide revisarlo: agregar `tenantWhere(schema.bookings, ctx)` y `tenantWhere(schema.attendance, ctx)` al `where`. Como referencia, `getSlotDetail` ya lo hace (`scheduling/service.ts:713-719`):

```typescript
.where(
  and(
    tenantWhere(schema.bookings, ctx),
    eq(schema.bookings.scheduleId, scheduleId),
    eq(schema.bookings.bookingDate, date),
  ),
)
```

**Asistencia anterior en lote** (`attendance/service.ts:893-905`), ya calculada para el aniversario y sin exponer. Hay que sacarla a un helper reutilizable (lo necesita tambien la vista futura) y exponer los dias desde la ultima asistencia para "Vuelve tras ausencia" (>= 14 dias, D-09):

```typescript
const prevRows = await this.db
  .select({
    memberId: schema.attendance.memberId,
    lastDate: sql<string>`MAX(${schema.attendance.sessionDate})`,
  })
  .from(schema.attendance)
  .where(
    and(
      tenantWhere(schema.attendance, ctx),
      inArray(schema.attendance.memberId, memberIds),
      lt(schema.attendance.sessionDate, date),
    ),
  )
  .groupBy(schema.attendance.memberId);
const prevByMember = new Map(prevRows.map((r) => [r.memberId, r.lastDate]));
```

Notas: (a) `getSlotDetail` hoy NO calcula nada de esto, ni cumpleanos, ni aniversarios (solo `seniority`, `invitation`, `aura`). Para D-03 (vista futura con los mismos grupos) hay que cargar `dateOfBirth` y `createdAt` (el `select` de `getSlotDetail` ya trae `createdAt: schema.users.createdAt`, falta `dateOfBirth`). (b) `dayOfWeek`/`date` en vista futura: `date` es la fecha de la clase futura, asi que `lt(sessionDate, date)` sigue valiendo.

**Aniversarios y cumpleanos** (`attendance/service.ts:906-925` y el uso de `birthdayLabelOn` en 780-790):

```typescript
const windowStart = prevByMember.get(memberId) ?? createdStr;
const milestone = milestoneInWindow(createdAt, windowStart, date);
if (milestone !== null) {
  entry.anniversaryLabel = `Cumple ${milestone.label} en El Templo`;
}
```

D-10 pide la misma regla. Para el dato "🎂 cumple 34 hoy" / "🎉 1 año en El Templo" reutilizar `ageOnBirthday` (`shared/birthdays.ts`, devuelve la edad solo si es el cumple) y `milestoneInWindow`/`formatMilestoneLabel` (`shared/tenure-milestones.ts`). En otros gimnasios "El Templo" debe salir del nombre del gimnasio (D-13): hoy esta hardcodeado en `service.ts:924`.

**Lotes ya existentes que se mantienen** (`attendance/service.ts:927-948`, `scheduling/service.ts:726-730`):

```typescript
const [invitationTags, aura] = await Promise.all([
  loadInvitationRosterTags(this.db, ctx, rosterMemberIds),
  shownAuraByUsers(this.db, ctx, rosterMemberIds),
]);
```

**Registro del dia, solo con permiso** (`attendance/service.ts:958-966`):

```typescript
if (opts.includeCheckIns && memberIds.length > 0) {
  const checkInService = new CheckInService(this.db);
  const checkIns = await checkInService.getRecentForUsers(memberIds, date);
  for (const [memberId, entry] of memberMap) {
    entry.checkIn = checkIns.get(memberId) ?? null;
  }
}
```

**Alerta para el planificador (D-07):** `CheckInService.getRecentForUsers` (`check-ins/service.ts:137-191`) devuelve solo el registro de la **fecha mas reciente** con algun dato en la ventana, y lee `energy`, `sleep`, `soreness` solo de ESE dia. D-07 pide "molestia moderada de los ultimos 7 dias, que sale si despues marca ninguna" y "negativo de hoy". Con el helper tal cual, una molestia moderada de hace 3 dias se pierde si hoy hay un registro de otra pregunta. Hay que decidir si se extiende (por ejemplo, devolver tambien la ultima `soreness` de la ventana) o se escribe una consulta aparte sobre `check_in_responses` (sin `tenant_id`, el helper filtra solo por `userId IN (...)`; los ids ya salen de un roster del tenant). La regla de "preocupa" ya existe en `check-ins/roster-service.ts:30-37` y **no esta exportada**:

```typescript
function concernScore(c: DayCheckIn): number {
  let s = 0;
  if (c.energy === "bajo") s += 2;
  if (c.sleep === "mal") s += 2;
  if (c.soreness === "moderada") s += 2;
  else if (c.soreness === "leve") s += 1;
  return s;
}
```

D-07 no usa el puntaje sino tres condiciones puntuales (`bajo`, `mal`, `moderada`); exportar el helper o definir en `accionables.ts` un predicado `isMolestiaOMalDia(c: DayCheckIn)` junto al tipo `DayCheckIn` (`check-ins/types.ts:112-121`).

**Cuestionario de la app para la Sesion de prueba (D-05):** los campos viven en `member_profiles` (`db/schema/member-profiles.ts:63-66`): `ageRange`, `trainingBackground`, `painPoint`, `trainingFrequency`. Las dos consultas de `getSlotAttendance` y la de `getSlotDetail` ya hacen `leftJoin(memberProfiles)` con `tenantWhere`; basta con sumar esas columnas al `select`. La edad sale de `users.dateOfBirth`. "2.ª prueba" requiere contar reservas `is_trial` previas del alumno (analogos de la condicion: `subscriptions/trial-bookings-on-assign.ts:117`, `campaigns/service.ts:626`; filtrar por `eq(schema.bookings.isTrial, true)` + `tenantWhere(schema.bookings, ctx)` + `inArray(memberId)` + `lt(bookingDate, date)` + estado distinto de `cancelado`, agrupado por `memberId`).

---

### 2. Gate por rol de los campos de salud (D-04)

**Analogo:** `el-templo-api/src/modules/attendance/routes.ts:127-136` y `shared/permissions.ts:568-573`.

```typescript
// El registro del dia es dato de salud: solo coach + admin/dueño lo ven.
const includeCheckIns = (
  CHECKIN_ROSTER_ROLES as readonly string[]
).includes(request.user.role);
const result = await attendanceService.getSlotAttendance(
  ctx, request.params.scheduleId, request.params.date, { includeCheckIns },
);
```

```typescript
export const CHECKIN_ROSTER_ROLES = [
  ...ADMIN_ROLES,
  "coach",
  "coach_actividad",
] as const;
```

Aplicar a las dos rutas: `GET /admin/attendance/slot/:scheduleId/:date` (ya tiene `includeCheckIns`) y `GET /schedules/:scheduleId/detail` (`scheduling/routes.ts:544-567`, hoy **no** mira el rol del actor: hay que pasarle `includeCheckIns` desde `request.user.role` igual que arriba). Regla: el grupo "Molestia o mal dia" **y el `checkIn` por alumno** solo se calculan/serializan cuando `includeCheckIns` es true; para el resto de los roles el grupo no existe y el alumno cae en los demas grupos o en "El resto". Hay un test que fija el valor del set (`test/.../rbac-sets.test.ts`, mencionado en `permissions.ts:561`): no cambiar `CHECKIN_ROSTER_ROLES`.

---

### 3. Primera membresia paga en lote ("Nuevo", D-06)

**Analogos:** `analytics/ltv-service.ts:238` (MIN start_date por usuario), `analytics/trial-funnel-service.ts:258-285` (predicado de "paga"), `shared/membership.ts:45-50` (`notTrialPlanSql`), `referrals/invitation-purchase.ts:30-39` (`paidSinceActivationSql`).

```typescript
// ltv-service.ts:238 (subquery correlacionada con tenant_id explicito)
`(SELECT MIN(s_life.start_date) FROM subscriptions s_life WHERE s_life.user_id = ... AND s_life.tenant_id = ${ctx.tenantId} ...)`

// trial-funnel-service.ts:260 (una "paga" real no es una de $0)
const paidSubPredicate = sql`s.price_paid > 0 AND s.price_type_applied <> 'zero'`;

// shared/membership.ts:45 (plan que no es de prueba)
export function notTrialPlanSql(alias: SubAlias): SQL {
  return sql`${sql.raw(alias)}.plan_id NOT IN (SELECT id FROM subscription_plans WHERE is_trial = 1)`;
}
```

Forma recomendada (en lote, sin N+1, mismo estilo que `prevRows`): un solo `select userId, MIN(start_date)` con `inArray(subscriptions.userId, memberIds)`, `groupBy(userId)`, `tenantWhere(schema.subscriptions, ctx)` y `membershipKind = 'paga'` (columna `subscriptions.membershipKind`, enum `paga|bonificada|staff`, `db/schema/subscriptions.ts:40,92`), `pricePaid > 0` (`int`, linea 71), plan no de prueba (join a `subscription_plans` con `tenantWhere` y `isTrial = false`, o `notTrialPlanSql("subscriptions")` si se arma con alias crudo). **Ignorar `users.membershipKindOverride`** (D-06). Decidir si se excluyen `price_type_applied = 'zero'` (el analogo del funnel lo hace; D-06 solo exige `price_paid > 0`, que ya lo cubre en la practica). `start_date` es `date` en modo `string` (`YYYY-MM-DD`): sirve directo para "dia N" (`date - firstStart + 1`) y para "N-esima clase" (contar `attendance` con `sessionDate >= firstStart`; la sesion de prueba no cuenta porque es anterior a la primera paga).

**Wellhub (sin suscripciones):** primera asistencia con `attendance.source IN ('wellhub','wellhub_manual')`. Usar `WELLHUB_ATTENDANCE_SOURCES` / `isWellhubAttendanceSource` de `shared/wellhub-sources.ts:26-52` (ahi se advierte que hay que cubrir los DOS valores). Un `MIN(sessionDate)` agrupado por `memberId` con `inArray(source, [...WELLHUB_ATTENDANCE_SOURCES])`. Prioridad entre ambas fuentes: la primera paga, y si no hay, la primera asistencia Wellhub (decision del planificador, el CONTEXT dice "en Wellhub, que no tiene suscripciones").

---

### 4. Textos editables por gimnasio (D-13, ACC-05): NO hace falta tabla nueva

**Analogo principal:** `tenant_settings` (KV por tenant, `db/schema/tenants.ts:73-85`, `uniqueIndex(tenantId, settingKey)`, `setting_value` es `text`, `setting_key` es `varchar(100)`). Hay tres modulos que ya lo usan igual:

- `el-templo-api/src/modules/scheduling/label-descriptions.ts` (textos editables, **un valor vacio borra la fila = "volver al original"**) es el mas parecido.
- `el-templo-api/src/modules/aura/gift-settings.ts` (lectura fail-closed al default, escritura con validacion previa).
- `el-templo-api/src/modules/conquer/settings.ts` (prefijo `conquer.`, defaults en codigo, parseo puro sin DB).

Recomendacion: **sin tabla nueva ni migracion** para los textos. Una key por grupo, por ejemplo `accionables.text.<grupo>` (grupo en `prueba|celebrar|nuevo|vuelve|molestia`), con un JSON `{ context, bullets: [{lead, body} x3] }`, defaults de D-11 en codigo y "Volver al texto original" = borrar la fila. Con esto no aplican los 5 conteos fijos de tabla gym-owned (solo aplicarian si se creara una tabla).

**Patron de lectura en lote y escritura** (`label-descriptions.ts:75-137`, copiar la estructura):

```typescript
const rows = await db
  .select({ settingKey: tenantSettings.settingKey, settingValue: tenantSettings.settingValue })
  .from(tenantSettings)
  .where(and(tenantWhere(tenantSettings, ctx), inArray(tenantSettings.settingKey, keys)));
// ...
await db
  .insert(tenantSettings)
  .values(tenantValues(ctx, { settingKey, settingValue: trimmed }))
  .onDuplicateKeyUpdate({ set: { settingValue: trimmed } });
// vacio = db.delete(tenantSettings).where(and(tenantWhere(tenantSettings, ctx), eq(tenantSettings.settingKey, settingKey)))
```

**Validacion en lectura y escritura, con default** (`gift-settings.ts:60-119`): lectura fail-closed (valor roto = default + `log?.warn({ settingKey }, ...)`), escritura lanza `BadRequestError` sin tocar la base. Para el JSON: validar largo maximo por campo y 3 viñetas exactas.

**Imports de referencia** (`label-descriptions.ts:39-50`):

```typescript
import { and, eq, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../db/schema";
import { tenantSettings } from "../../db/schema";
import { tenantWhere, tenantValues, type TenantContext } from "../shared/tenant";
```

**Nombre del gimnasio (D-13):** "El Templo" se reemplaza por el nombre del gimnasio en otros tenants. Buscar la fuente del nombre del tenant (`tenants.name`, ver `shared/tenant.ts`/`web-public/brand.ts`) y aplicar un placeholder (por ejemplo `{gimnasio}`) en los defaults, resolviendose al servir.

**Rutas admin GET/PUT** (analogo: `aura/gift-admin-routes.ts:264-300`; roles: leer = `ADMIN_ROLES` (+ lo que decida el planificador), escribir solo `ADMIN_ROLES` = owner y admin, D-13). Esqueleto:

```typescript
const SETTINGS_WRITE_ROLES: readonly string[] = ADMIN_ROLES;
fastify.get("/gift-settings", { schema: getGiftSettingsSchema }, async (request, reply) => {
  try {
    if (!SETTINGS_READ_ROLES.includes(request.user.role)) return denyGift(reply);
    const ctx = assertTenant(request.scope, "aura.admin.settings.get");
    // ...
  } catch (err: unknown) {
    handleServiceError(err, reply, request.log, "aura.admin.settings.get");
  }
});
```

El `schema` JSON del PUT (`putGiftSettingsSchema`, `aura/gift-schemas.ts:289-310`) usa `additionalProperties: false` y los limites exportados desde una sola fuente; copiar eso para los largos de texto.

**Dónde montar las rutas:** `/api/admin/attendance` NO esta entre los 8 prefijos de ISO-03 (a diferencia de `/api/auth`, `/api/admin/scheduling`, `/api/admin/analytics`...; ver `test/tenancy/iso-03-cobertura-analytics-resto.test.ts:165-175` y `iso-03-cobertura-subs-sched.test.ts:116`). Poner las rutas nuevas bajo `/api/admin/attendance/accionables/...` evita pedir casos ISO-03 + `CASOS_BASELINE`. Si se ponen bajo `/api/admin/scheduling` o `/api/auth` si hay que agregarlos (ver memoria `reference_gates_tenancy_ruta_job_nueva` punto 4).

#### Gates de tenancy para rutas nuevas (aplican igual con KV)

1. `test/tenant-manifest.ts`: una entrada `"<METODO> <url>": { categoria: "tenant-scoped" }` por ruta (ver `"GET /api/admin/attendance/slot/:scheduleId/:date": { categoria: "tenant-scoped" }`, linea 475). Si la ruta se registra dentro del modulo `templo-gamification`/otro modulo Templo, copiar la categoria `templo-module` de `gift-settings` (linea 2204). Subir `ENTRADAS_BASELINE` (hoy `629`, `test/tenancy/iso-01-manifiesto.test.ts:547`) y el titulo del `it`, y agregar la linea de historial en el comentario del archivo (patron en las lineas ~490-494).
2. `test/tenancy/con-06-lint.test.ts` / `pnpm lint:tenant`: toda query con `tenantWhere`/`tenantValues`; **no agregar al allowlist**. Fragmentos SQL sin tenant van con `/* tenant-safe: motivo */` (ver `invitation-conversion.ts:35` y `wellhub-sources.ts`).
3. `test/migrations/0190-0191-tenants.test.ts` (Test 3, lineas ~277-293): lista cerrada `KNOWN_KEY_PATTERNS` de namespaces de `tenant_settings`. **Agregar `"accionables.%"` con su comentario de fuente** o el test se cae con keys desconocidas.
4. No hay job nuevo (con-04 no aplica) ni tabla nueva si se usa KV (los 5 conteos de `GYM_OWNED_TABLES` no aplican). Si el planificador elige tabla nueva: `src/db/tenant-tables.ts`, `test/db/tenant-tables.test.ts` (conteos y `MODULOS_DECLARADOS`), `test/migrations/0192-0195-tenant-columns.test.ts` Test 2 (`gymOwnedChecked`), `0196-tenant-unique-contracts.test.ts` Test 10, y `TABLES_TO_CLEAN` en `test/helpers.ts`.

---

### 5. Preferencia "Ocultar viñetas" por profe (D-18), guardada en el servidor

**No existe un analogo exacto.** No hay ninguna preferencia de UI de staff persistida en DB; las que hay son de miembros (`notification_preferences`, `member_profiles.agora_seen_at`) o locales del navegador (`localStorage` en `GeneratePage.vue:492-545`, `TvControlPage.vue:605-699`, `PushRuleEditorDialog.vue:524-555`, ademas de los tokens del `useAuthStore`). Opciones, de mas a menos parecida a un patron existente:

**Opcion A (recomendada): columna booleana en `users`, como `can_give_aura`.**
- Migracion `0375_users_accionables_hide_bullets.sql`, escrita a mano. Plantilla exacta (`0366_users_can_give_aura.sql`) y reglas de `0370`/`0373`:

```sql
-- Preferencia del profe: ocultar las viñetas de los accionables (fase 222, D-18).
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.
ALTER TABLE `users` ADD COLUMN `accionables_hide_bullets` boolean NOT NULL DEFAULT false;
```

- Schema: sumar la columna en `db/schema/users.ts` junto a `canGiveAura: boolean("can_give_aura").notNull().default(false)` (linea 214). Commitear `.sql` y schema juntos.
- Lectura: `GET /auth/me` ya arma `canGiveCoachGift: canGiveCoachGift(user.role, user.canGiveAura)` (`auth/routes.ts:1309`) a partir de la fila de `users`; sumar el campo ahi y en `AdminUser` (`el-templo-admin/src/types/admin.ts:43`). El admin ya recarga `/auth/me` en `checkAuth()` (`stores/useAuthStore.ts:87`), asi que la preferencia sigue entre dispositivos al iniciar sesion.
- Escritura: endpoint PUT del propio usuario, `userId` siempre desde `request.user` (nunca del body). Patron: `POST /me/intro-stories` (`auth/routes.ts:1525-1560`): `onRequest: [fastify.authenticate]`, `schema` con `additionalProperties: false`, `await attachCountryScope(request, fastify.db); const ctx = assertTenant(request.scope, "...")`, y `update(users).set(...).where(and(tenantWhere(users, ctx), eq(users.id, userId)))`. Montarlo bajo `/api/admin/attendance/...` (sin ISO-03) o bajo `/api/auth/me/...` (con ISO-03, caso extra en `iso-03-auth.test.ts` y `CASOS_BASELINE`).
- No tocar `member_profiles` para staff: el upsert de `intro-stories` crea la fila de perfil si falta, y para un profe eso crearia un `member_profiles` espurio.

**Opcion B (sin migracion): `tenant_settings` con una key por usuario**, `accionables.hide_bullets.<userId>` (cabe en `varchar(100)`), con los helpers de la seccion 4. Evita DDL pero mezcla datos por usuario en el KV por gimnasio y ensucia el namespace del test 0190-0191.

**Opcion C (descartada por D-18): `localStorage`**, patron `GeneratePage.vue:522-545`: no sigue entre celular y compu.

---

### 6. `SlotDetailDialog.vue` (2.124 lineas, no leerlo entero)

**Estructura actual** (`el-templo-admin/src/components/scheduling/SlotDetailDialog.vue`):
- Encabezado con contadores: `summaryText` renderizado en la linea 139-141 (`<div class="text-caption text-grey-7 q-mt-xs">{{ summaryText }}</div>`), computed en 1215-1225. Ahi va el boton "Ocultar viñetas" / "Mostrar viñetas" (D-18). En el sketch el toggle es un `span.tgl` con icono `visibility_off` / `visibility` dentro de `.cnt`.
- Lista: un `<q-card-section style="max-height: 400px; overflow-y: auto"><q-list separator>` (lineas 243-246) con dos ramas `v-else-if="!isPastOrToday"` (reservas futuras, 251-511) y `v-else` (asistencia de hoy/pasada, 514-648).
- Vista futura: bloque "Se restauraran al reactivar" (260-308, **queda fuera de los grupos**, D-03), "Reservados" (`activeRegularBookings`, 323-382), "Sesiones de Prueba" (`activeTrialBookings`, 385-460+), lista de espera (`waitlistBookings`, mas abajo hasta 510).
- Vista de hoy: `attendanceRows` (computed 1204-1207: no-espera primero, `lista_espera` al final) renderiza cada fila (521-646) con `q-item`, ícono de asistencia (`how_to_reg`), nombre (`goToMember`), `PRUEBA` (`isTrialMember`, 537-543; `trialBookingIds` en 1142-1148), `InvitationTag`, `MemberTags`, `RosterAura`, línea de hora, líneas `birthdayLabel`/`anniversaryLabel` (577-582, **a sacar, D-14**), `CheckInChips` (583-585, **a sacar**, ya estan en "Molestia o mal dia") y botones laterales (`quickCheckIn`, `onRemoveBooking`, `AttendanceGiftAction`, `confirmRemoveCheckIn`).
- Carga: `loadSlotDetail` (1381-1393) y `loadAttendance` (1458-1472, llama `attendanceApi.getSlotAttendance`), `refreshAll` (1474-1483).

**Patron de la fila a reutilizar dentro de cada grupo** (hoy 521-533 + 548-575): `q-item` con `bg-green-1` si presente, nombre clickeable, `InvitationTag`, `MemberTags`, `RosterAura`. Con los grupos, una misma persona puede aparecer en dos grupos (D-01): la `:key` de cada `q-item` tiene que incluir el grupo (`${group.key}-${member.memberId}-...`). Los botones de asistencia deben seguir funcionando desde cualquier grupo (mismo handler `quickCheckIn(member)`).

**Dato por alumno en la linea de abajo** (D-19): reemplaza el `q-item-label caption` de cumple/aniversario (577-582) por el dato del grupo (`"día 9 · 3.ª clase"`, `"volvió después de 18 días"`, etc.), segun el grupo donde se renderiza la fila. La API deberia devolver, por grupo, la lista de alumnos con su `detail` ya armado (una sola fuente para las dos vistas, criterio de Claude recomendado en CONTEXT), por ejemplo `groups: Array<{ key, members: Array<{ memberId, detail }> }>` junto a la lista actual de miembros.

**Estilos de grupo** (sketch 053, variante A, `index.html:49-58`, copiar tal cual, paleta calida sin azul):

```css
.g-prueba { --g: #c98a1b; --gt: #fbf1dd; } .g-celebrar { --g: #b8901f; --gt: #faf4df; } .g-nuevo { --g: #96593a; --gt: #f6ece4; }
.g-vuelve { --g: #6b7f5a; --gt: #eef2ea; } .g-molestia { --g: #b34a4a; --gt: #fbeceb; } .g-resto { --g: #9e9e9e; --gt: #f5f5f5; }
.A .grp { margin: 10px 12px; border: 1px solid #ece6dd; border-left: 4px solid var(--g); border-radius: 6px; overflow: hidden; }
.A .gh { background: var(--gt); padding: 9px 12px 10px; }
.A .gh .t { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; color: var(--g); }
.A .gh .t i.n { margin-left: auto; min-width: 22px; height: 22px; border-radius: 11px; background: var(--g); color: #fff; font-size: 12px; display: grid; place-items: center; }
.A .gh .ctx { margin: 3px 0 4px; font-size: 13px; color: #3d3732; }
.A .gh ul { margin: 0; padding-left: 16px; font-size: 12.5px; line-height: 1.45; color: #3d3732; }
```

Estilo de componente con `<style scoped>` y clases propias: `RosterAura.vue:20-26`. El toggle del encabezado (`index.html:150`) usa icono `visibility_off`/`visibility`; ocultar viñetas deja solo `.ctx`.

---

### 7. `MemberTags.vue` y uso de la antiguedad (D-14, D-15, D-16)

**Archivo:** `el-templo-admin/src/components/scheduling/MemberTags.vue` (59 lineas).

Regla actual a cambiar (linea 40):

```typescript
// Un miembro "Nuevo" (< 1 mes) nunca muestra Asistencia: poco tiempo para evaluar.
const showSegment = computed(() => !!props.segment && props.seniority !== 'nuevo');
```

y el badge de antiguedad (linea 6: `<q-badge v-if="seniority" outline color="grey-7" :label="seniorityLabel" />`) mas `SENIORITY_LABELS` importado de `src/types/member`.

**Usos de `MemberTags` (inventario completo):** unicamente `SlotDetailDialog.vue` (import en 957; usos en 335, 397, 462 y 558). **No se usa en ninguna otra pantalla**, asi que D-16 es trivial: se puede sacar la antiguedad del componente sin afectar nada mas. Otros consumidores de `seniority`: solo los tipos `types/attendance.ts:61` y `types/scheduling.ts` (campo `seniority` en `BookingRecord`/`SlotAttendanceItem`) y la API (`computeSeniority` en `shared/date-utils.ts:254`, usado en `attendance/service.ts` y `scheduling/service.ts`).

Cambio propuesto: reemplazar el prop `seniority` por un booleano (por ejemplo `hideSegment` / `isNuevo`) que el diálogo calcule a partir de la pertenencia al grupo Nuevo, y quitar el `q-badge` de antiguedad. Retirar tambien `seniority` de la API y de los tipos solo si ningun otro consumidor (app de socios, tests) lo usa: verificar con `grep -rn "seniority" el-templo-api/src el-templo-api/test el-templo-app/src` antes de borrar el campo (hay un test de la fase 136).

**Otros componentes de etiquetas que quedan** (D-15): `RosterAura.vue` (`✦ {{ formatted }}`, `v-if="aura"`), `InvitationTag.vue` (`q-badge outline color="primary"`, `defineOptions({ inheritAttrs: false })`), badges Wellhub (`WELLHUB_COLOR`, `WELLHUB_LABEL`) y `Visita · Sede` (`isVisitorBooking`). **`CheckInChips.vue`** (`components/scheduling/CheckInChips.vue`, props `checkIn: DayCheckIn`, chips `Energia/Sueno/Molestia`) sale de la fila pero conviene **reutilizarlo en el grupo "Molestia o mal dia"** o reemplazarlo por el texto de D-07 ("molestia moderada en hombros (hace 2 días)" / "durmió mal (hoy)"); tambien lo usa `RegistrosDelDiaCard.vue`, no borrarlo.

---

### 8. Tests de la API (obligatorios, CLAUDE.md)

**Analogos:**
- `el-templo-api/test/check-ins/check-ins-roster.test.ts`: seed con `insertBranch/insertMember/insertSchedule/book/attend/seedCheckIn` (lineas 123-177), roles por token (`createStaffUser` + `getAuthToken`), y verificacion de gate por rol en `GET /slot` (linea 373-385: coach ve `checkIn`, gestion/recepcion `null`). Copiar esa estructura para "Molestia o mal dia visible solo para `CHECKIN_ROSTER_ROLES`".
- `el-templo-api/test/attendance/attendance.test.ts:799-853`: asserts de `birthdayLabel` en `GET /slot` con fecha fija (`2026-03-11`, `createBookingForNow`, `setupMemberWithSubscription`).
- `el-templo-api/test/scheduling/scheduling.test.ts:2628-2662`: `GET /schedules/:id/detail?date=` con admin y fecha futura (`getFutureSlot()`, `createActivity`, `createScheduleSlot`).
- `el-templo-api/test/aura/gift-settings.test.ts`: patron completo de tests de ajustes por tenant (default, round-trip, upsert sin duplicar, fuera de rango no pisa, valor roto fail-closed, aislamiento entre gimnasios con `TENANT_TEMPLO`, `seedSecondTenant`, `limpiarSegundoGimnasio`, limpieza de la propia key porque `cleanAllTestData` no limpia `tenant_settings`).
- `el-templo-api/test/scheduling-label-descriptions.test.ts` (rutas admin GET/PUT con string vacio = borra la fila).

Reglas de la casa para los tests:
- No hardcodear ids de `users` (memoria `feedback_test_user_id_nunca_hardcodeado`): usar los ids devueltos por los helpers.
- Las queries directas de un test a tablas con tenancy (`users`, `subscriptions`...) deben llevar `tenantWhere(tabla, TEMPLO_CTX)` (con `const TEMPLO_CTX = { tenantId: TENANT_TEMPLO }`), ver `attendance.test.ts:799-810`.
- Fechas fijas rompen con el tiempo (memorias `reference_test_arpu_dependiente_del_calendario`, `reference_test_shifts_utc_vs_tz_sede`): pasar la fecha de la clase por parametro y anclar todo a esa fecha.
- Los tests no se corren en local (CI); local solo typecheck (`feedback_tests_run_in_ci_not_local`).
- Casos minimos a cubrir: los cinco grupos y sus bordes (cumple y aniversario sin cambios de regla; Nuevo dia 30 vs 31, exalumno que vuelve no es nuevo, bonificada/$0/plan de prueba no cuentan, Wellhub desde su primera asistencia; Vuelve 13 vs 14 dias; Molestia con y sin "ninguna" posterior, ventana de 7 dias), persona en dos grupos, rol sin permiso (gestion/recepcion/admin_sede sin grupo Molestia ni `checkIn`), vista futura vs vista de hoy con el mismo resultado, y tenant ajeno.

**Tests del admin:** solo hay tests de logica pura y stores (`src/utils/__tests__/*.test.ts`, `src/stores/__tests__/useAuthStore.test.ts`, `src/boot/__tests__/axios-refresh-lock.test.ts`); **ninguno monta componentes Vue**. Analogo para extraer y testear la logica del dialogo como funciones puras: `src/utils/__tests__/coach-gift-view.test.ts` junto a `src/utils/coach-gift-view.ts` y `src/utils/__tests__/waitlist-attendance.test.ts`. Sugerencia: poner el armado de textos/orden de grupos del lado del cliente (si queda algo) en un util puro `src/utils/accionables.ts` con su test en `__tests__`.

---

### 9. Pantalla de gerencia para editar textos (D-13)

**Analogo:** `el-templo-admin/src/components/settings/InvitationSettingsCard.vue` (tarjeta `q-card flat bordered style="max-width: 640px"`, `q-banner` informativo, `q-form` con `q-input`, `canEdit` por rol, loading/error, guardado con notificacion) montada dentro de `pages/ConfiguracionPreciosPage.vue:60` (`<InvitationSettingsCard />`). Para los textos largos usar `q-input type="textarea" autogrow` y un `q-btn flat no-caps label="Volver al texto original"` por grupo.

**Imports y patron de script** (`InvitationSettingsCard.vue:117-136`):

```typescript
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import type { QForm } from 'quasar';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { useInvitationSettingsApi } from 'src/composables/useInvitationSettingsApi';
import { useAuthStore } from 'src/stores/useAuthStore';
const log = createLogger('InvitationSettingsCard');
const $q = useQuasar();
const authStore = useAuthStore();
const canEdit = computed(() => { const role = authStore.user?.role; return role === 'gestion' || role === 'admin' || role === 'owner'; });
```

Para este caso `canEdit` = `role === 'admin' || role === 'owner'` (espejo del rol de escritura de la API; el servidor es la autoridad). Composable API: `src/composables/useAuraGiftsApi.ts:146-156` (`getSettings` / `saveSettings` con `api.get/put<T>`), o `useInvitationSettingsApi.ts`.

**Donde ubicarla:** nueva entrada en la seccion "Configuracion" del nav (`src/config/templo-config.ts:514-540`, ej. `{ path: '/configuracion/accionables', label: 'Textos de la clase', icon: 'checklist', roles: ['admin','owner'] }` o la que decida el planificador) y ruta en `src/router/routes.ts` copiando `configuracion/precios` (394-399):

```typescript
{
  path: 'configuracion/precios',
  component: () => import('pages/ConfiguracionPreciosPage.vue'),
  meta: { allowedRoles: ['gestion', 'admin', 'owner'] as AdminRole[] },
},
```

(Alternativa: sumar la tarjeta a una pagina existente como `ComunicacionesPage.vue`, `DUENO_ROLES`.) Las pantallas del admin llevan `createLogger()`, nunca `console.*` (CLAUDE.md).

---

## Patrones compartidos

### Aislamiento por gimnasio (todas las consultas nuevas)
**Fuente:** `el-templo-api/src/modules/shared/tenant.ts` (`tenantWhere`, `tenantValues`, `assertTenant`).
**Aplicar a:** toda consulta nueva de la API (asistencia previa, primera paga, primera asistencia Wellhub, pruebas previas, textos, preferencia).

```typescript
const ctx = assertTenant(request.scope, "attendance.slotAttendance");
// lecturas
.where(and(tenantWhere(schema.attendance, ctx), inArray(schema.attendance.memberId, memberIds), ...))
// escrituras
.values(tenantValues(ctx, { settingKey, settingValue }))
```

Join con `tenantWhere` en el `ON` (`attendance/service.ts:704-710`):
```typescript
.innerJoin(schema.users, and(tenantWhere(schema.users, ctx), eq(schema.users.id, schema.bookings.memberId)))
```

### Manejo de errores en rutas
**Fuente:** `attendance/routes.ts` y `aura/gift-admin-routes.ts` (`handleServiceError` de `shared/error-handler`).
```typescript
} catch (err: unknown) {
  handleServiceError(err, reply, request.log, "slot attendance");
}
```
Siempre `catch (err: unknown)`, logging con `request.log` (nunca `console.log`), sin `any`.

### Autenticacion de rutas admin
**Fuente:** `aura/gift-admin-routes.ts:94-105` (hook `onRequest`: `fastify.authenticate` + chequeo de `ALL_STAFF_ROLES` + `attachCountryScope`) o el `preHandler: [requireScheduleBranchAccess]` de `scheduling/routes.ts:554`. Las rutas de `attendance` ya heredan el hook de su plugin; las de detalle de horario ya traen `requireScheduleBranchAccess` (un `admin_sede` no puede pedir una clase de otra sede).

### Lenguaje y textos
Interfaz en espanol; identificadores en ingles/como estan. Textos por defecto de D-11 tal cual (palabra por palabra), con "El Templo" reemplazable por el nombre del gimnasio. Sin `console.*` en el admin: `createLogger('Nombre')` de `src/utils/logger`.

### Migracion
**Fuente:** `0366_users_can_give_aura.sql`, `0370_member_profiles_agora_seen.sql`, `0373_debt_management_payment_method.sql`, skill `.claude/skills/el-templo-db-migrations/SKILL.md`. SQL escrito a mano al lado del schema, mismo commit que el `.ts`; **nunca `drizzle-kit migrate`**; runner propio (`pnpm db:migrate`); **sin `;` en comentarios SQL** (el runner parte por `;` antes de quitar comentarios); numerar con el siguiente libre tras `git fetch` (hoy 0375); no meter datos de prueba en migraciones; en prod los datos van por migracion. No hay `.env` nuevo en esta fase.

### Tipos del admin
**Fuente:** `el-templo-admin/src/types/attendance.ts:48-80` (cada campo nuevo del API con comentario de fase y decision). Sumar al mismo tiempo los campos de `BookingRecord` en `types/scheduling.ts` si la vista futura los usa. La CI **no** typechequea los frontends (`vue-tsc` solo local): correr `vue-tsc` en `el-templo-admin` antes de dar por terminado.

---

## Sin analogo exacto

| Archivo / necesidad | Rol | Flujo | Motivo | Recomendacion |
|---|---|---|---|---|
| Preferencia de UI por profe persistida en el servidor | config por usuario | CRUD | No existe ninguna para staff (solo `localStorage` o prefs de socios) | Opcion A de la seccion 5 (columna en `users` + `/auth/me` + PUT propio) |
| Test de montaje de componente Vue en el admin | test | n/a | Ningun test del admin monta componentes | Extraer logica a utils puros y testearlos como `coach-gift-view.test.ts`; verificacion visual contra `.planning/sketches/053-lista-por-accionables/capturas` |

## Metadatos

**Alcance de busqueda:** `el-templo-api/src/modules/{attendance,scheduling,check-ins,aura,conquer,referrals,analytics,subscriptions,shared,auth}`, `el-templo-api/src/db/{schema,migrations}`, `el-templo-api/test/{attendance,check-ins,scheduling,aura,tenancy,migrations}`, `el-templo-admin/src/{components/scheduling,components/settings,composables,pages,router,config,stores,types,utils}`, sketch 053.
**Archivos escaneados:** ~45
**Fecha de extraccion:** 2026-12-03
