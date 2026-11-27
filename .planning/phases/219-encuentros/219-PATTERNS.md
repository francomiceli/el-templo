# Fase 219: Encuentros - Mapa de patrones

**Mapeado:** 2026-11-27
**Base del código:** worktree `et-comunidad-2`, rama `feat/comunidad-2` (incluye la 218 ejecutada, migración 0363)
**Archivos analizados:** 52 (24 API, 14 app de alumnos, 10 admin, 4 grupos de tests y gates)
**Análogos encontrados:** 50 / 52 (sin análogo: la grilla de mes del admin y el dibujo SVG de portada)

Rutas relativas a la raíz del worktree. "L" = línea. Este mapa reusa el `218-PATTERNS.md` para lo que ya está ahí (visibilidad, `tenantWhere`, manejo de errores, tests de visibilidad) y no lo repite: cuando una sección dice "ver 218", el excerpt está en ese archivo.

## Hallazgos que condicionan el plan (leer primero)

1. **Una push con ruta nueva en la app 1.9.x vieja cae en el 404 si se arma mal.** `resolveTapRoute` (`el-templo-app/src/boot/push-notifications.ts:24-42`) decide en este orden: WhatsApp → `destination === 'app_section'` con `destinationSection` conocida → `data.route` → `/mi-templo`. Si el aviso del encuentro viaja con `destinationSection` vacía y `route: '/encuentros/42'`, la app vieja navega a `/encuentros/42`, que no existe y cae en el catch-all `ErrorNotFound.vue` (`router/routes.ts:142-146`, pantalla azul "404"). **Receta sin pedir versión mínima:** encolar con `destination = { type: 'app_section', section: 'mi_templo' }` **y** `route: '/encuentros/<id>'` (columna `route` de `pending_notifications`, varchar 200). La app vieja gana por el paso 2 y abre Mi Templo. En la app nueva se agrega a `resolveTapRoute`, antes del paso 2, "si `data.route` matchea `^/encuentros/\d+$`, usar `data.route`". La bandeja usa la misma función (`NotificationsPage.vue:282`, `resolveTapRoute(tapData(item))`), así que queda igual. Esto resuelve la "Decisión de Claude 16" del UI-SPEC. `buildPushData` (`notifications/service.ts:83-104`) ya manda `route` siempre. `queueAdHocNotification` deriva `route` de `destination` (`service.ts:571-573`): para mandar las dos cosas hay que usar el INSERT propio en lote (patrón de `novedades-push.ts:245-262`, que escribe `route` y `destinationSection` por separado) o sumar un `routeOverride` al `QueueAdHocInput`.
2. **El "Asisto" → baja → "Asisto" choca con el UNIQUE del ledger.** `aura_transactions` tiene `unique_user_source_ref (user_id, source_type, reference_type, reference_id)` (`db/schema/aura-transactions.ts:53-58`). Una sola fila de inscripción por persona y fecha haría fallar la segunda acreditación. El patrón que ya resuelve esto es el de la 0360 (`bookings.active_slot`, columna generada VIRTUAL, `0360_bookings_unique_solo_reservas_vivas.sql:22-30`, `schema/bookings.ts:61-69`): **una fila por inscripción** (las bajas quedan como historial) y el único "una inscripción viva por persona y fecha" usa una columna generada que vale NULL cuando la fila no está viva. Cada vuelta tiene su propio `id`. El Aura se acredita con `reference_id = id de la inscripción` y la quita con otro `reference_type` y el mismo id (patrón de la anulación del regalo, `gift-void.ts:128-135`, `amount: -n` con `awardInTransaction`). No usar `spend` para quitar: lanza `InsufficientBalanceError` si el saldo no alcanza (`aura/service.ts:17-24`).
3. **Fuente de Aura: `social` está tomada por los regalos.** `auraMovementLabel` trata todo `social` como regalo (`movement-labels.ts:54-58`). Para el texto "Pusiste "Asisto": {título}" hace falta una fuente nueva (por ejemplo `encuentro`), que obliga a un `ALTER ... ENUM` en DOS tablas (`aura_transactions.source_type` y `aura_config.aura_config_source_type`, modelo `0345_aura_source_profile_photo.sql`) y a revisar los tests que afirman "el enum termina en X" (`grep -rn "termina en\|values.length - 1" el-templo-api/test/migrations/`). El tope del día (`day-cap.ts:26-29`) solo mira `attendance`, `training_completion` y `goal_plan_completion`: una fuente nueva queda **fuera del tope sola**, que es lo recomendado en el CONTEXT. Ojo: la celebración de Aura de Mi Templo muestra toda fuente que no esté en `CELEBRATION_EXCLUDED_SOURCES` (`celebration-service.ts:56-60`). Decidir si "encuentro" se excluye (ya hay `notify` al anotarse) y si los movimientos negativos se celebran. "Aura ganada" (`earned.ts`) suma neto todo el ledger, así que +n −n se cancela sin tocar nada.
4. **`MainLayout` dibuja siempre el encabezado en el celular.** `layouts/MainLayout.vue:7-8`: `<q-header v-if="!isDesktop || isMiTemplo">`. La página del encuentro "sin encabezado de la app, portada hasta arriba" (UI-SPEC Pantalla 2) exige sumar una condición por nombre de ruta (`route.name === 'encuentro'`), con el mismo estilo de `isMiTemplo` (L455). Ninguna página interna tiene hoy ese modo.
5. **`ReservasPage.vue` (3487 líneas) no lee la query.** No hay `useRoute` en el archivo. El estado que hay que mover está en `weekStart` (L1207), `selectedDay` (L1208, `DayOfWeek`) y `selectedBranchId` (L1212); `watch(selectedBranchId, () => loadGrid())` (L2498) ya pide la grilla, y `needsExplicitGridLoad` (`utils/reservas-initial-load.ts`) evita pedirla dos veces. Las tarjetas de horario tienen `:key="slot.id"` y `class="slot-card"` en TRES plantillas (L206, L431, L664: modo normal, prueba y beneficio) y **ningún `id` en el DOM**: el scroll al horario necesita un atributo nuevo (`:data-schedule-id="slot.id"`) en las tres. La lectura de `?fecha=&horario=` conviene armarla como función pura en `utils/` (como `reservas-initial-load.ts`) con su test.
6. **"Alumno activo" tiene dos definiciones en el código.** Las audiencias de Novedades usan `users.status = 'activo'`, `role = 'member'`, `deleted_at IS NULL` (`novedades-push.ts:161-172`), que es lo que pide el CONTEXT para D-10. "Quiénes van" usa otra: `hasPlanInEffect` = `activeMemberExists` (`community-service.ts:105-118`, con el docblock de `shared/active-member.ts:1-14` que explica por qué `users.status` deriva). Usar la de Novedades para "quién puede anotarse" y la de siempre (`listAccess`) para "quién ve la lista con nombres", y dejarlo escrito en el plan.
7. **La deduplicación de la bandeja puede comerse un segundo aviso de cambio.** `inboxDedupeKey` con `inboxRefId` arma `a:<kind>:<refId>` (`notifications/inbox-rules.ts:117-118`). Si el aviso "Cambió el lugar" usa `inboxRefId = encuentroId`, un segundo cambio del mismo encuentro no entra en la bandeja de quien no tiene push. Para cambios: `inboxRefId` de una fila de cambio, o sin `inboxRefId` (cae a día + huella del texto, L119-120). `inbox_kind` corta en 32 caracteres (L21).
8. **Migración: la próxima libre es la 0364** (última en el worktree: `0363_member_profiles_community_parts.sql`). Re-verificar contra `origin/master`, `origin/staging`, `et-bot-sp` y `et-192-tren` en el momento (regla de `218-EJECUTORES.md`).
9. **El admin no tiene grilla de mes.** No hay `repeat(7, …)` en `el-templo-admin/src`. El calendario de la pestaña es nuevo (lo dice el UI-SPEC). Lo más cercano en lógica de fechas es la app (`WeekStrip.vue`) y el `q-date` con `:options` (`RescheduleTrialDialog.vue:40-45, 162-165`).

## Clasificación de archivos

### API (`el-templo-api/`)

| Archivo nuevo/modificado | Rol | Flujo de datos | Análogo más cercano | Calidad |
|---|---|---|---|---|
| `src/db/migrations/0364_encuentros.sql` (nuevo) | migración | DDL | `0354_community_list_opens.sql` (tabla strict con FKs), `0349_aura_gifts.sql`, `0360_bookings_unique_solo_reservas_vivas.sql` (columna generada en UNIQUE) | exacto |
| `src/db/migrations/0365_aura_source_encuentro.sql` (nuevo, si se elige fuente propia) | migración | DDL (enum) | `0345_aura_source_profile_photo.sql` | exacto |
| `src/db/schema/encuentros.ts` (nuevo) + `schema/index.ts` | modelo | CRUD | `schema/community-list-opens.ts`, `schema/communications.ts:237-284` (`novedades`, JSON de sedes), `schema/bookings.ts:61-69` | exacto |
| `src/db/schema/aura-transactions.ts` + `aura-config` + `aura/types.ts` (mod.) | modelo | — | el bloque `profile_photo` de la 0345 | exacto |
| `src/db/tenant-tables.ts` (mod.) | config | — | entradas de `community_list_opens` (L104-106, L705-711) | exacto |
| `src/modules/encuentros/service.ts` (nuevo) | servicio | CRUD + transacción | `aura/gift-service.ts:440-500` (transacción con Aura), `scheduling/booking-service.ts:466-505` (cupo y lista de espera) | rol |
| `src/modules/encuentros/waitlist.ts` o dentro del servicio (nuevo) | servicio | CRUD (transacción) | `booking-service.ts:2335-2440` `promoteWaitlist` | exacto |
| `src/modules/encuentros/attendees.ts` (nuevo) | servicio | request-response | `scheduling/attendees-service.ts:147-330` | exacto |
| `src/modules/encuentros/rules.ts` (nuevo, puro) | utilidad | transform | `aura/gift-rules.ts`, `scheduling/community-visibility.ts` | rol |
| `src/modules/encuentros/errors.ts` (nuevo) | utilidad | — | `aura/gift-errors.ts:18-80` | exacto |
| `src/modules/encuentros/schemas.ts` (nuevo) | validación | request-response | `scheduling/schemas.ts:1136-1200` (`slotAttendeesSchema`), `communications/schemas.ts` (novedades) | exacto |
| `src/modules/encuentros/member-routes.ts` (nuevo) | ruta | request-response | `aura/gift-member-routes.ts`, `communications/novedades-routes.ts:187-208` | exacto |
| `src/modules/encuentros/admin-routes.ts` (nuevo) | ruta | CRUD | `aura/gift-admin-routes.ts:85-106, 216-250`, `communications/novedades-routes.ts:40-113`, `sponsors/admin-routes.ts:135-163` | exacto |
| `src/modules/encuentros/push.ts` (nuevo: publicar, recordatorio, último llamado) | servicio | event-driven (paso del tick) | `communications/novedades-push.ts`, `jobs/notification-cron.ts:368-436` | exacto |
| `src/jobs/notification-cron.ts` (mod.: un paso más dentro del tick) | job | batch | el paso de Novedades y de estiramiento (L657-684) | exacto |
| `src/modules/notifications/types.ts` (mod.: plantillas o textos) | config | — | `TEMPLATE_SEEDS` `waitlist_promoted` (L247-256), `QueueAdHocInput` (L60-96) | exacto |
| `src/modules/aura/movement-labels.ts` + `member-routes.ts` (mod.) | utilidad / ruta | transform | `giftLabelInputs` (`gift-label-inputs.ts`), `member-routes.ts:83-100` | exacto |
| `src/modules/aura/celebration-service.ts` (verificar L56-60) | servicio | — | sí mismo | exacto |
| `src/app.ts` (mod.: registrar las rutas) | config | — | `app.ts:313-325` (sponsors y scheduling) | exacto |

### App de alumnos (`el-templo-app/src/`)

| Archivo | Rol | Flujo | Análogo | Calidad |
|---|---|---|---|---|
| `constants/encuentros-copy.ts` (nuevo) | config (textos) | — | `constants/gift-reasons.ts`, `utils/waitlist-view.ts` (textos con parámetros) | rol |
| `utils/encuentro-view.ts` (nuevo, puro) + `utils/__tests__/encuentro-view.test.ts` | utilidad | transform | `modules/progression/utils/today-card.ts` (`resolveTodayCard`), `utils/attendees-view.ts`, `utils/waitlist-view.ts` | exacto |
| `stores/useEncuentrosStore.ts` (nuevo) | store | request-response | `stores/useNovedadesStore.ts:66-101` | exacto |
| `modules/progression/components/EncuentroCard.vue` (nuevo) | componente | — | `NovedadesCard.vue` (marco), `TodayCard.vue` (modelo resuelto) | exacto |
| `components/EncuentroCover.vue` (nuevo) | componente | — | ninguno (SVG nuevo) | sin análogo |
| `pages/EncuentroPage.vue` (nuevo) | componente (página) | request-response | `pages/NotificationsPage.vue` (volver, estados), `AttendeesSheet.vue` (carga con `requestSeq`) | rol |
| `router/routes.ts` (mod.) | ruta | — | `notificaciones` (L94-99), `training/guia/cuerpo/:slug` (`modules/training/routes.ts:123-127`) | exacto |
| `layouts/MainLayout.vue` (mod. L7-8, L455) | layout | — | `isMiTemplo` | exacto |
| `modules/progression/pages/MiTemplo.vue` (mod.) | página | — | bloque de Novedades (L25-34, L227, L585-591, L648-650) | exacto |
| `modules/progression/utils/mi-templo-slots.ts` + `composables/useCardHadContentStorage.ts` (mod.) | utilidad | transform | slot `novedades` (L24-30, L81-87, L131) y `CardKey` (L23-32) | exacto |
| `components/AttendeesSheet.vue` + `utils/attendees-view.ts` + `composables/useCommunityApi.ts` (mod.: prop `source`) | componente | request-response | sí mismos | exacto |
| `pages/ReservasPage.vue` (mod.: `?fecha=&horario=`) | página | — | ver Hallazgo 5 | parcial |
| `boot/push-notifications.ts` (mod. `resolveTapRoute`) + `boot/__tests__/push-tap.test.ts` | boot | event-driven | sí mismo | exacto |
| `utils/notifications-view.ts` (mod. `KIND_ICONS` L66-73) | utilidad | — | sí mismo | exacto |

### Admin (`el-templo-admin/src/`)

| Archivo | Rol | Flujo | Análogo | Calidad |
|---|---|---|---|---|
| `pages/ComunidadPage.vue` + `constants/comunidad.ts` + `config/templo-config.ts` (mod.) | página / config | — | pestaña Regalos (L24-29, L38-40, L69-80) | exacto |
| `components/comunidad/EncuentrosTab.vue` (nuevo) | componente | CRUD | `components/comunidad/RegalosTab.vue` (estados y `q-banner`), `RegalosPorProfeCard.vue` (navegación y `loadSeq`) | rol |
| `components/comunidad/EncuentroWizard.vue` (nuevo) | componente (formulario) | CRUD | `components/comunicaciones/NovedadEditorDialog.vue` | rol |
| `components/comunidad/EncuentroAnotadosDialog.vue` (nuevo) | componente | request-response | `q-dialog` + `q-markup-table` de `RegalosPorProfeCard.vue:70-96` | rol |
| `components/comunidad/EncuentroCardPreview.vue` (nuevo) | componente | — | `components/comunicaciones/NovedadPreview.vue` | exacto |
| `components/comunidad/encuentro-covers.ts` (nuevo) + test de espejo en la API | utilidad | — | `test/communications/destinations-sync.test.ts` (espejo entre apps) | exacto |
| `constants/encuentros-copy.ts` (nuevo) | config (textos) | — | `utils/coach-gift-view.ts` (fase 218) | rol |
| `composables/useEncuentrosApi.ts` (nuevo) + `types/encuentros.ts` | composable | request-response | `composables/useAuraGiftsApi.ts`, `composables/useSponsorsApi.ts:209-217` | exacto |
| Subida de portada | composable | file-I/O | `composables/useImageUpload.ts:18-46` + `SponsorEditorDialog.vue:148-175, 457-481` | exacto |
| Selector de fechas | componente | — | `RescheduleTrialDialog.vue:40-45, 162-165`, `HorariosPage.vue:35-49` | exacto |

### Tests y gates (`el-templo-api/test/`)

| Archivo | Rol | Análogo |
|---|---|---|
| `test/migrations/0364-encuentros.test.ts` (nuevo) | test de migración | `test/migrations/0349-aura-gifts.test.ts` (INFORMATION_SCHEMA + candados con filas reales) |
| `test/migrations/0365-*.test.ts` (si hay enum nuevo) | test de migración | `test/migrations/0345-0346-profile-photo.test.ts:75-93` ("incluye", nunca "termina en") |
| `test/encuentros/*.test.ts` (nuevos: alta, asisto/baja/espera, Aura, quiénes van, avisos) | test integración | `test/scheduling/attendees.test.ts`, `test/aura/gifts-member.test.ts`, `test/communications/novedades-push.test.ts` |
| `test/db/tenant-tables.test.ts`, `test/migrations/0192-0195-tenant-columns.test.ts`, `test/migrations/0196-tenant-unique-contracts.test.ts`, `test/helpers.ts`, `test/fixtures/second-tenant.ts` (mod.) | gate (5 conteos) | entradas de `community_list_opens` |
| `test/tenant-manifest.ts` + `test/tenancy/iso-01-manifiesto.test.ts` (mod.) | gate ISO-01 | entradas de `/api/admin/aura/*` (`tenant-manifest.ts:2131-2178`) |

---

## Asignación de patrones

## Frente 1. Datos: tablas nuevas y migración 0364

### `src/db/migrations/0364_encuentros.sql` (migración, DDL)

**Análogo principal:** `0354_community_list_opens.sql` (completo, L1-48). Encabezado con fase y decisiones, por qué cada FK lleva o no cascada, "Cero datos", "Hand-written" y la advertencia del separador. Cuerpo:
```sql
CREATE TABLE `community_list_opens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `schedule_id` int NOT NULL,
  `session_date` date NOT NULL,
  `open_count` int NOT NULL DEFAULT 1,
  `first_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_community_list_opens_tenant_user_slot` (`tenant_id`, `user_id`, `schedule_id`, `session_date`),
  KEY `idx_community_list_opens_tenant_date` (`tenant_id`, `session_date`),
  CONSTRAINT `fk_community_list_opens_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_community_list_opens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_community_list_opens_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `schedules` (`id`) ON DELETE CASCADE
);
```

**Inscripciones con historial (Hallazgo 2):** columna generada del UNIQUE, de `0360_bookings_unique_solo_reservas_vivas.sql:22-30`:
```sql
ALTER TABLE `bookings`
  ADD COLUMN `active_slot` tinyint GENERATED ALWAYS AS (
    CASE WHEN `booking_status` IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera') THEN 1 ELSE NULL END
  ) VIRTUAL;

CREATE UNIQUE INDEX `idx_bookings_member_schedule_date_active`
  ON `bookings` (`member_id`, `schedule_id`, `booking_date`, `active_slot`);
```
En la tabla nueva va dentro del `CREATE TABLE` (no hace falta `ALTER`). El UNIQUE empieza por `tenant_id` (gate 0196, uniques compuestas con tenant).

**Forma sugerida (decisión del planificador):** tres tablas gym-owned que nacen strict en un módulo nuevo `encuentros`:
- grupo (título, "de qué se trata", "qué llevar", modo `asisto`/`reservable`, `schedule_id` nullable, cupo nullable, Aura 0 a 5, "quién puede anotarse", sedes convocadas, portada, "avisar al publicar" y su `push_queued_at`, `created_by`);
- fecha (una fila por fecha del grupo, D-29: fecha, hora de inicio, hora de llegada, lugar `branch_id` nullable o texto + dirección, cupo, estado y `cancelled_at`, datos del cambio para el aviso "Cambió el lugar", `reminder_queued_at`, `last_call_queued_at`);
- inscripción (fecha, alumno, estado `asiste`/`espera`/`baja`, `waitlist_position`, `signed_at`, `left_at`, columna generada del UNIQUE).

Las sedes convocadas pueden ir como JSON, igual que `novedades.scope_branch_ids` (`schema/communications.ts:244`, `json("scope_branch_ids").$type<number[]>()`, filtrado con `JSON_CONTAINS` en `novedades-service.ts:187-197`). Diferencia con Novedades: D-11 exige al menos una sede, así que `[]` NO significa "todas". Una tabla puente es la alternativa si el planificador prefiere SQL sin JSON (suma una tabla más a los 5 conteos).

**FKs:** `user_id` con `ON DELETE CASCADE` (como 0354 y `aura_gifts`); `schedule_id` del reservable con `ON DELETE SET NULL` o `CASCADE` (un horario borrado no puede romper el borrado con un 500: motivo escrito en 0354 L12-16); `branch_id` del lugar sin cascada (las sedes no se borran) o `SET NULL`; `created_by` `SET NULL` (como `novedades.created_by`, `communications.ts:258-260`).

**Reglas del archivo** (ver 218 y el skill): sin `;` dentro de comentarios `--`, sin datos, `--> statement-breakpoint` entre sentencias si hay más de una, nombres físicos idénticos al primer argumento de Drizzle.

### `src/db/schema/encuentros.ts` (modelo)

**Análogo:** `schema/community-list-opens.ts` (completo, L1-67):
```typescript
import { mysqlTable, int, date, timestamp, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { users } from "./users";
import { schedules } from "./schedules";
import { tenantIdColumn } from "./tenant-column";

export const communityListOpens = mysqlTable(
  "community_list_opens",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    scheduleId: int("schedule_id").references(() => schedules.id, { onDelete: "cascade" }).notNull(),
    sessionDate: date("session_date", { mode: "string" }).notNull(),
    ...
  },
  (table) => [
    uniqueIndex("uq_community_list_opens_tenant_user_slot").on(table.tenantId, table.userId, table.scheduleId, table.sessionDate),
    index("idx_community_list_opens_tenant_date").on(table.tenantId, table.sessionDate),
  ],
);
export type CommunityListOpenRow = typeof communityListOpens.$inferSelect;
```
Columna generada en Drizzle (`schema/bookings.ts:66-69`):
```typescript
    activeSlot: tinyint("active_slot").generatedAlwaysAs(
      sql`CASE WHEN booking_status IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera') THEN 1 ELSE NULL END`,
      { mode: "virtual" },
    ),
```
JSON de sedes: `scopeBranchIds: json("scope_branch_ids").$type<number[]>()`. Enums con `mysqlEnum("nombre_fisico", [...])` (regla 6 del skill: el primer argumento es la columna). Fechas: `date(..., { mode: "string" })` = fecha local de la sede, como `bookings` y `attendance`. Horas: `schedules` usa `time` en texto `"HH:MM:SS"`; copiar ese tipo para "Empieza" y "Llegá a las". Exportar desde `schema/index.ts`.

### Registro de tenancy (los 5 conteos fijos)

Copiar exactamente lo que hizo la 0354 con `community_list_opens`:

1. `src/db/tenant-tables.ts`: `GYM_OWNED_TABLES` en orden alfabético (L104-106, con comentario "nace con tenant_id y strict, ver TENANT_STRICT_MODULES.<módulo>") y `TENANT_STRICT_MODULES` (L705-716, por ejemplo `encuentros: [...]`, con comentario de fecha y migración).
2. `test/db/tenant-tables.test.ts:156` `GYM_OWNED_TABLES.length` (hoy 139) y L161 `schemaTables.size` (hoy 144): +N cada uno, con la línea de comentario de L153-155.
3. `test/db/tenant-tables.test.ts:448-488` `MODULOS_DECLARADOS`: el módulo nuevo byte a byte igual que en `tenant-tables.ts`.
4. `test/migrations/0192-0195-tenant-columns.test.ts:198-201` `report.gymOwnedChecked` (hoy 139) con su comentario.
5. `test/migrations/0196-tenant-unique-contracts.test.ts:655-663`: el conteo (hoy 139) y el texto largo del mensaje, que enumera cada tabla sumada.

Además (memoria `reference_gates_tenancy_ruta_job_nueva`, punto 5): `test/helpers.ts` `TABLES_TO_CLEAN` (L197 y L253-257, antes de `users`, `schedules` y `branches`, hijas antes que padres) y `test/fixtures/second-tenant.ts:494-503` (`sql\`DELETE FROM <tabla> WHERE tenant_id = ${TENANT_DOS}\``, también hijas primero). Verificación: `grep -rn "gymOwnedChecked\|MODULOS_DECLARADOS\|GYM_OWNED_TABLES.length" el-templo-api/test`.

### `0365_aura_source_encuentro.sql` (si se elige fuente propia, Hallazgo 3)

**Análogo:** `0345_aura_source_profile_photo.sql` (L25-81): dos `ALTER TABLE ... MODIFY COLUMN ... ENUM(...) NOT NULL` con la lista completa más el valor nuevo AL FINAL, separados por `--> statement-breakpoint`, y la fila de `aura_config` con `INSERT IGNORE` (la fila es espejo; el monto real lo fija cada encuentro). Espejos a tocar en el mismo commit: `schema/aura-transactions.ts:14-34`, el enum de `aura_config`, `aura/types.ts:3-22`, `movement-labels.ts:22-32`, y `test/unit/aura-movement-labels.test.ts`.

---

## Frente 2. Inscripción, cupo, lista de espera y Aura (EVT-02, EVT-05)

### Servicio de inscripción (servicio, transacción)

**Análogo de cupo y espera:** `booking-service.ts:466-505` (dentro de la transacción):
```typescript
    const bookingId = await this.db.transaction(async (tx) => {
      const activeCount = await this.countActiveBookings(scheduleId, date, tx, ctx);
      const maxCapacity = await this.getEffectiveCapacity(scheduleRow.branchId, scheduleRow.activityId);

      let status: "reservado" | "lista_espera" = "reservado";
      let waitlistPosition: number | null = null;

      if (activeCount >= maxCapacity) {
        status = "lista_espera";
        const [maxPos] = await tx
          .select({ maxPos: sql<number>`COALESCE(MAX(${schema.bookings.waitlistPosition}), 0)` })
          .from(schema.bookings)
          .where(and(
              tenantWhere(schema.bookings, ctx),
              eq(schema.bookings.scheduleId, scheduleId),
              eq(schema.bookings.bookingDate, date),
              eq(schema.bookings.status, "lista_espera"),
          ));
        waitlistPosition = (Number(maxPos?.maxPos) ?? 0) + 1;
      }

      const result = await tx.insert(schema.bookings).values(
        tenantValues(ctx, { memberId, scheduleId, bookingDate: date, status, waitlistPosition }),
      );
      return Number(result[0].insertId);
    });
```
Reservas no bloquea la fila y puede pasarse del cupo con dos pedidos simultáneos. Para el encuentro conviene tomar el candado de la fecha primero: `.limit(1).for("update")` (patrón de `finance/expense-payment-service.ts:170-180`):
```typescript
        const [record] = await tx
          .select()
          .from(schema.expenseRecords)
          .where(and(tenantWhere(schema.expenseRecords, ctx), eq(schema.expenseRecords.id, recordId)))
          .limit(1)
          .for("update");
```
Sin cupo (`NULL`, D-06) no hay lista de espera.

**Análogo de "entra el primero de la lista":** `booking-service.ts:2335-2440` `promoteWaitlist`: toma la primera por `waitlistPosition`, la pasa a confirmada, renumera las que quedan (cada `.where` con su `tenantWhere` literal, comentario L2346-2350) y encola el aviso FUERA de la transacción para que un fallo del aviso no deshaga la promoción:
```typescript
    // Notify the promoted member outside the transaction so a notification
    // failure never rolls back the promotion itself.
    if (promoted) {
      try {
        await this.notificationService.queueNotification({ userId: promoted.memberId, templateKey: "waitlist_promoted" });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.log.error({ err: message, ...promoted, scheduleId, bookingDate }, "Failed to queue waitlist promotion notification");
      }
    }
```
En el encuentro, la promoción va en la MISMA transacción que la baja (una sola fecha bloqueada) y la promovida recibe el Aura de D-16 en ese momento (Claude's Discretion: "quien está en lista de espera recibe el Aura recién cuando consigue lugar").

**Análogo de "fila + Aura en la misma transacción":** `aura/gift-service.ts:470-487`:
```typescript
      // (e) El regalo. El UNIQUE por asistencia del dador es la última barrera.
      const giftId = await this.insertGift(tx, ctx, { userId, receiver, cls, reason });

      // (f) La Aura del receptor, con el regalo como referencia.
      await this.aura.awardInTransaction(tx, ctx, {
        userId: receiver.userId,
        sourceType: "social",
        referenceType: GIFT_REFERENCE.gift,
        referenceId: giftId,
        amount: AURA_AMOUNTS.giftMember,
        description: "Regalo de Aura #" + giftId,
      });
```
`awardInTransaction` (`aura/service.ts:131-177`) no abre transacción, exige `amount`, acepta negativos y estampa `tenant_id` en el ledger y en `aura_balances`. Las referencias van en una constante, como `GIFT_REFERENCE` (`gift-rules.ts:122-125`):
```typescript
export const GIFT_REFERENCE = { gift: "aura_gift", void: "aura_gift_void" } as const;
```
(por ejemplo `ENCUENTRO_REFERENCE = { asisto: "encuentro_asisto", baja: "encuentro_baja" }`, `reference_type` es varchar 50).

**Análogo de "quitar el Aura":** `aura/gift-void.ts:107-135`: primero el cambio de estado con condición (CAS: `WHERE id = ? AND status = 'vigente'`; con `readAffectedRows === 0` se rechaza) y después:
```typescript
    const newBalance = await aura.awardInTransaction(tx, ctx, {
      userId: gift.receiverUserId,
      sourceType: "social",
      referenceType: GIFT_REFERENCE.void,
      referenceId: giftId,
      amount: -gift.amount,
      description: `Regalo anulado #${giftId}`,
    });
```
y el `log.warn` si el saldo queda negativo (L144-150). Ojo con mysql2 y FOUND_ROWS (218-EJECUTORES): el CAS funciona porque el `WHERE` incluye el estado viejo (encontrada = cambiada). El monto a quitar sale de la fila del ledger de esa inscripción, no del Aura actual del encuentro: así nunca se quita lo que no se dio (con Aura 0 no hay fila).

Aura solo con el módulo prendido: `isModuleEnabled(ctx.tenantId, "templo-gamification", db)` (`shared/module-flags.ts:121-128`, usado en `gift-service.ts:699` y `earned.ts:127`).

**Duplicados:** `isDuplicateKeyError(err).isDuplicate` (`shared/sql-errors.ts:6-27`) para traducir el UNIQUE de "una inscripción viva" a una respuesta idempotente ("ya estás anotado") en vez de un 500.

**"Alumno activo" (D-10, Hallazgo 6):** la condición de Novedades, `novedades-push.ts:161-172`:
```typescript
  const members = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.role, "member"),
        eq(schema.users.status, "activo"),
        isNull(schema.users.deletedAt),
        scope.length > 0 ? inArray(schema.users.branchId, scope) : undefined,
    ));
```
**Hora de inicio en la zona de la sede:** `buildClassDateTime(date, startTime, tz)` y `todayInTz(tz)` (`shared/date-utils.ts:144, 155`; uso en `booking-service.ts:2316-2326` `isBeforeCutoff`). Con lugar escrito, la zona es la de la primera sede convocada o la del alumno (UI-SPEC, Accesibilidad).

### Errores con código (utilidad)

**Análogo:** `aura/gift-errors.ts:18-80`. Lista `as const` de códigos, tabla código → `{ statusCode, label, message }`, clase que extiende `AppError` y `sendXError` que conserva el `code` (porque `handleServiceError` lo descarta, comentario L3-6):
```typescript
export const GIFT_ERROR_CODES = ["REGALO_TOPE_SEMANAL", "REGALO_YA_DADO", ...] as const;
export type GiftErrorCode = (typeof GIFT_ERROR_CODES)[number];
const GIFT_ERROR_TABLE: Record<GiftErrorCode, { statusCode: number; label: string; message: string }> = {
  REGALO_NO_DISPONIBLE: { statusCode: 409, label: "Conflicto", message: "No se puede dar este regalo ahora." },
  REGALO_NO_ENCONTRADO: { statusCode: 404, label: "No encontrado", message: "No encontramos esa clase." },
  ...
};
export class GiftError extends AppError { declare readonly code: GiftErrorCode; ... }
```
Códigos que pide el UI-SPEC (Copywriting → Errores): no habilitado ("solo alumnos activos"), ya empezó (baja fuera de hora), no existe o no tiene acceso (404 indistinguible), se llenó justo (si el cliente pidió "Asisto" sin cupo y el servidor decide espera, mejor responder 200 con estado `espera` y no un error).

### Rutas del alumno (ruta, request-response)

**Análogo:** `aura/gift-member-routes.ts:36-113`. Hook de plugin con autenticación y alcance de país, `userId` siempre del token, topes por IP y por usuario, `201` en el alta:
```typescript
export const auraGiftMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });
  ...
  fastify.post<{ Body: GiveGiftBody }>(
    "/gifts",
    {
      schema: giveGiftSchema,
      config: { rateLimit: RATE_LIMITS.giftGive },
      preHandler: perUserRateLimit(fastify, RATE_LIMITS.giftGivePerUser, "gift-give"),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "aura.gifts.give");
        const result = await service.giveMemberGift(ctx, request.user.userId, request.body);
        return reply.code(201).send({ ... });
      } catch (err: unknown) {
        sendGiftError(err, reply, request.log, "aura.gifts.give");
      }
    },
  );
};
```
Topes nuevos en `shared/rate-limits.ts` (L31 y L36 son los de anotados: `attendees: { max: 120, timeWindow: "1 minute" }`, `attendeesPerUser: { max: 40, ... }`).

**Prefijo recomendado:** `/api/members/encuentros` y `/api/admin/encuentros`, registrados en `app.ts` (como `sponsorsAdminRoutes` / `sponsorsMemberRoutes`, L313-314). Bajo `/api/members/scheduling/...` o `/api/admin/scheduling/...` cada ruta entraría además en el gate ISO-03 de `iso-03-cobertura-subs-sched.test.ts:114-118` (DOS `it` por ruta y `CASOS_BASELINE`). Ningún prefijo de ISO-03 cubre `/api/members/encuentros` ni `/api/admin/encuentros` (lista completa en `iso-03-cobertura-analytics-resto.test.ts:157-165`, `iso-03-cobertura.test.ts:118`, `iso-03-cobertura-members.test.ts:117-120`). Encuentros es del núcleo (no depende de `templo-gamification`; el Aura se salta con el módulo apagado), así que las rutas van como `tenant-scoped` en el manifiesto, igual que Novedades (`tenant-manifest.ts:1200-1209`).

### Rutas del admin (ruta, CRUD)

**Análogo de guard:** `aura/gift-admin-routes.ts:85-106`: un hook de plugin que exige staff y adjunta el alcance, y cada ruta chequea su lista de roles:
```typescript
const SETTINGS_READ_ROLES: readonly string[] = [...ADMIN_ROLES, ADMIN_SEDE_ROLE];
const SETTINGS_WRITE_ROLES: readonly string[] = ADMIN_ROLES;

export const auraGiftAdminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    if (!(ALL_STAFF_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({ error: "Acceso denegado", message: "Acceso de personal requerido" });
    }
    await attachCountryScope(request, fastify.db);
  });
```
D-19: lectura `owner`, `admin`, `admin_sede`; escritura solo `ADMIN_ROLES` (`["admin", "owner"]`, `shared/permissions.ts:31`). El admin de sede ve solo sus sedes: `enforcedBranchIds(request.scope)` y `requireBranchAccess` (`gift-admin-routes.ts:225-247`).

**Validación de sedes:** `communications/branch-scope.ts:14-33` `assertBranchesBelongToTenant` (400 con sede ajena, nunca se guarda). Reusar tal cual.

**Alta con `201`:** `novedades-routes.ts:75-113` (body tipado, `createdBy: request.user.userId`, `reply.code(201)`).

**Horarios para el selector "Horario de Reservas":** hoy el admin solo los pide por sede y semana (`useSchedulingApi.ts:117-140`, `GET /admin/scheduling/schedules/weekly?branchId&weekStart`). Una ruta propia de encuentros que devuelva los horarios activos de todas las sedes del alcance (actividad, sede, `dayOfWeek` 1 a 6, hora, cupo) evita N pedidos. `schedules.dayOfWeek` es `1=lunes..6=sábado` (`schema/schedules.ts:31`): domingo no existe (Deferred).

**Anotados de un reservable (Pantalla 6):** ya existe `GET /api/admin/scheduling/schedules/:scheduleId/detail?date=` con `requireScheduleBranchAccess` (`scheduling/routes.ts:544-563`). El diálogo del admin puede llamarla directo en lugar de duplicar la lista.

### Subida de portada (file-I/O)

**API, análogo:** `sponsors/admin-routes.ts:135-163` (URL prefirmada de R2 con prefijo propio, 503 sin R2 configurado) y su schema `sponsors/schemas.ts:158-174` (`filename` con patrón de extensión; el comentario explica que `(?i)` no está soportado). El servidor solo acepta URLs propias al guardar: `sponsors/service.ts:549-562` `assertOwnLogoUrl`:
```typescript
  private assertOwnLogoUrl(logoUrl: string | null | undefined): void {
    if (logoUrl === null || logoUrl === undefined) return;
    const base = getR2PublicBase();
    if (base === "") throw new BadRequestError("No hay almacenamiento de imágenes configurado: no se puede asignar un logo");
    if (!logoUrl.startsWith(`${base}/${SPONSOR_LOGO_PREFIX}/`)) {
      throw new BadRequestError("El logo tiene que subirse desde el editor (almacenamiento de El Templo)");
    }
  }
```
`BlogImageService.generateUploadUrl(filename, prefix)` (`blog/image-service.ts:42-65`) arma `${prefix}/${Date.now()}-${sanitized}` y devuelve `{ uploadUrl, publicUrl }`. El bucket es el público de R2 (`fastify.r2Bucket`): la portada la ve cualquiera con la URL, igual que los logos. El tope de 5 MB es del cliente: el PUT prefirmado no limita tamaño.

**Admin, análogo:** `composables/useImageUpload.ts:18-46` (POST `{ filename }` → PUT directo a R2 → `publicUrl`) y la UI de `components/sponsors/SponsorEditorDialog.vue:148-175` (`q-btn outline icon="upload"` con `:loading`, `<input type="file" style="display: none">`, "Quitar") con el manejo de L457-481 (descartar el resultado si el editor cambió, 503 → texto propio, `log.error` + `$q.notify negative`).

---

## Frente 3. "Quiénes van" (EVT-03)

### Lista de un encuentro propio (servicio)

**Análogo:** `scheduling/attendees-service.ts`. Copiar la forma, cambiando la fuente de filas:
- `loadSlotBookers` (L147-202): `select` con nombre de pila, `LEFT(last_name, 1)`, fecha de nacimiento, país de la sede, `communityVisible` y `communityGeneral`; `innerJoin` a `users` y `branches` y `leftJoin` a `memberProfiles`, cada uno con `and(tenantWhere(tabla, ctx), eq(...))`; filtro `deletedAt IS NULL`; orden por hora de inscripción y `id`. Para el encuentro: inscripciones vivas en estado `asiste` (la espera no cuenta en "van").
- `visibleBookers` (L207-218) con `appearsInAttendees({ general, attendees, dateOfBirth, branchCountry, todayLocal })`: tal cual.
- `viewerAccess` (L133-139) → `listAccess({ isStaff, hasPlanInEffect, viewerVisible })`: tal cual.
- `getSlotAttendees` (L250-330): `getViewerCommunityState`, el total, la rama "no ve la lista" (devuelve `attendees: []`, `hiddenCount: 0`), `resolveCommunityPhotos` + `shownAuraByUsers` en paralelo, `hiddenCount = total - attendees.length`.
La regla del 404 cambia: en lugar de `assertSlotScope` (mismo país y ventana de 31 días, L117-131), el encuentro tiene que estar convocado a la sede de quien mira (o ser staff). Un id ajeno o no convocado da 404 indistinguible.

**Schema de respuesta:** copiar `slotAttendeesSchema` (`scheduling/schemas.ts:1136-1200`) con `additionalProperties: false` en cada nivel. El 218-EJECUTORES lo exige: Ajv corre con `removeAdditional`, un campo no declarado se pierde. Si la hoja necesita el cupo o la espera para el subtítulo ("30 de 30 lugares · 4 en lista de espera"), declararlos.

**Reservable:** la lista es la del horario y la fecha (`GET /api/members/scheduling/slots/:scheduleId/:date/attendees`, `scheduling/routes.ts:1518-1553`). El contador de "cuántos van" de un reservable sale de `countSlotBookings(db, ctx, scheduleId, date)` (`scheduling/service.ts:141`). Esa ruta acepta fechas hasta hoy+31 (`MAX_DAYS_AHEAD`, `attendees-service.ts:66`): un reservable a más de un mes devuelve 400 en la hoja. Decidir si se acepta o si la tarjeta no ofrece la lista hasta entonces.

**Métrica de aperturas:** `scheduling/list-opens.ts:28-60` `recordListOpen` (nunca lanza). Si se quiere medir la lista de encuentros, haría falta una tabla más (otro conteo); no lo pide la fase.

### App: hoja generalizada (componente)

**Análogo:** el mismo `components/AttendeesSheet.vue`. Hoy recibe `schedule: AttendeesSheetSlot | null` (L227-230) y carga con:
```typescript
async function load(): Promise<void> {
  const sched = props.schedule
  if (!sched) return
  const mine = ++requestSeq
  status.value = 'loading'
  data.value = null
  noticeClosed.value = false
  try {
    const result = await community.getSlotAttendees(sched.scheduleId, sched.date)
    if (mine !== requestSeq) return
    data.value = result
    status.value = 'ready'
  } catch (err: unknown) {
    if (mine !== requestSeq) return
    if (isNotFound(err)) { status.value = 'notfound'; return }
    log.error('No se pudo cargar quiénes van', { error: err instanceof Error ? err.message : String(err) })
    status.value = 'error'
  }
}
```
(L312-335). Lo que cambia según `source.kind` está listado en el UI-SPEC (endpoint, título, subtítulo, texto del oculto, pie). Los textos del oculto viven hoy en `hiddenNoticeText` (L287-292); pasan a `encuentros-copy.ts` para el caso encuentro. `AttendeesSheetSlot` y `sheetFooterAction` están en `utils/attendees-view.ts:62-86`: el tipo nuevo `source` va en ese archivo. `ReservasPage.vue` es el único que monta la hoja hoy: actualizarlo a `source: { kind: 'slot', ... }` en el mismo plan. El cliente nuevo va en `composables/useCommunityApi.ts` (L14-20, que conserva `cleanup()`, L55-57).

---

## Frente 4. Avisos (D-21) y paso del tick

### Paso del tick (event-driven)

**Análogo:** `communications/novedades-push.ts` completo. Tres piezas a copiar:
- Reclamo idempotente en una transacción (L226-239): `UPDATE ... SET push_queued_at = now WHERE id = ? AND push_queued_at IS NULL AND ...`, y solo si `affectedRows === 1` se insertan las filas. Sirve para "al publicar" (una vez por grupo, D-21 y Claude's Discretion), "recordatorio del día anterior" y "último llamado" (una columna `*_queued_at` por aviso en la fila de la fecha). El `WHERE` incluye `IS NULL`, así que con FOUND_ROWS encontrada = cambiada.
- Audiencia sin N+1 (L151-207): una consulta de socios, una de opt-outs de la categoría, una de dueños de token, y el cruce en memoria. Inserción en tandas de `INSERT_CHUNK_SIZE = 500` (L243-262):
```typescript
      await tx.insert(schema.pendingNotifications).values(
        chunk.map((userId) =>
          tenantValues(ctx, {
            userId,
            templateId: null,
            title,
            body: row.text,
            route,
            destinationType: destination.type,
            destinationSection: destination.section,
            whatsappText: destination.whatsappText,
            inboxKind: "anuncios",
            status: "pending" as const,
            scheduledAt: now,
          }),
        ),
      );
```
Para el encuentro, `route: '/encuentros/<id>'` con `destinationSection: 'mi_templo'` (Hallazgo 1) e `inboxKind` propio.
- El bucle por fila que no frena a las demás y loguea con ids (L312-341).

**Dónde se engancha:** `jobs/notification-cron.ts:657-684`, en `runNotificationQueueTickForTenant`, ANTES de `processQueue` y cada paso en su propio `try/catch`:
```typescript
  try {
    const novedadPushes = await queueDueNovedadPushes(db, ctx, log);
    if (novedadPushes.novedades > 0 || novedadPushes.failed > 0) {
      log.info({ tenantId, ...novedadPushes }, "Novedad pushes queued");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Novedad push step failed");
  }
```
Así no hay `cron.schedule` nuevo ni archivo nuevo en `src/jobs/`: el gate CON-04 (`con-04-crons-per-tenant.test.ts:295`, `JOBS_ESPERADOS`) no cambia, y el `ctx` ya viene de `forEachActiveTenant` (L710). Mismo criterio que el estiramiento (`sessions/stretch-push.ts` docblock, "D-14: no hay `cron.schedule` nuevo; el paso corre dentro del tick existente").

**Ventanas de envío:** `runClassReminderForTenant` (`notification-cron.ts:368-436`) calcula la hora con `buildClassDateTime(fecha, hora, tz)` y encola si cae entre ahora y `ahora - LOOKBACK` (L384-399). El recordatorio "el día anterior" y el "último llamado" ("unos días antes") necesitan una hora local fija (por ejemplo 10:00, como `BATCH_PUSH_LOCAL_TIME`, L102-122 `batchPushDeliveryAt(tz, now)`), calculada con la zona de la sede. El último llamado solo va a convocados SIN inscripción viva y solo "si la fecha tiene pocos anotados" (Claude's Discretion): el umbral es decisión del plan y conviene una constante con nombre.

**Avisos individuales** (cambio, cancelación, "Conseguiste lugar"): `NotificationService.queueAdHocNotification(input, ctx)` (`notifications/service.ts:548-622`). Respeta la categoría, guarda en la bandeja a quien no tiene push (`recordAdHocInbox`, L628-656) y acepta `inboxKind` / `inboxRefId` (`types.ts:60-96`). Se encola DESPUÉS del commit, como `promoteWaitlist` y el regalo (`gift-service.ts:514`, "Push al receptor DESPUÉS del commit: su error solo se loguea"). Para mandar `route` propio con destino `mi_templo` hay que sumar un campo al input (Hallazgo 1). La deduplicación de la bandeja por `inboxRefId` está en el Hallazgo 7.

**Categoría de preferencias:** hay siete (`notifications/types.ts:6-27`). Usar `anuncios` ("Novedades" en el Perfil) no pide migración. Una categoría propia (`encuentros`) sí pide un `ALTER` de dos enums (modelo `0352_notification_category_regalos_aura.sql`), el espejo de la app (`utils/notification-categories.ts`) y no aparece en el Perfil de la app vieja. La plantilla de "Conseguiste lugar" en Reservas es `waitlist_promoted` con categoría `entrenamiento` (`types.ts:247-256`).

**Ícono en la bandeja:** `utils/notifications-view.ts:66-73` `KIND_ICONS` (por ejemplo `['encuentro', 'celebration']`). La app vieja cae en `'notifications'` (L85), sin romper.

**Plantillas y textos:** el UI-SPEC pone los textos de los avisos en `notifications/types.ts`. Con `queueAdHocNotification` no hay plantilla editable: los textos son constantes o funciones puras en el módulo (testeables sin base). Si se prefiere plantilla editable en Comunicaciones, el modelo es `TEMPLATE_SEEDS` (`types.ts:143+`) con `titleFemale` / `bodyFemale` iguales (UI-SPEC: textos neutros).

---

## Frente 5. Aura en el detalle (texto del movimiento)

**Análogo:** `aura/member-routes.ts:83-100` junta los ids de regalo de la página y llama a `giftLabelInputs` UNA vez (`gift-label-inputs.ts:22-40`); `auraMovementLabel(sourceType, referenceType, referenceId, gift)` (`movement-labels.ts:48-81`) elige el texto. Para "Pusiste "Asisto": {título}" y "Te diste de baja: {título}" hace falta una lectura por página de los títulos de las fechas referidas (mismo patrón: una consulta con `inArray`, mapa id → título) y una rama más en `auraMovementLabel`, con texto genérico si la fila ya no existe. Los textos negativos ya tienen estilo en la app (UI-SPEC).

---

## Frente 6. App: tarjeta de Mi Templo, página, Reservas

### `utils/encuentro-view.ts` + `constants/encuentros-copy.ts` (puro)

**Análogo:** `modules/progression/utils/today-card.ts` (`resolveTodayCard`, docblock L1-60: "PURA: sin stores, sin axios, sin reloj. Todo entra por `input`") y `utils/waitlist-view.ts:30-33`:
```typescript
/** Cartel de la tarjeta del horario: "Lista de espera · #2" (sin puesto si no vino). */
export function waitlistChipLabel(position: number | null): string {
  return position !== null && position > 0 ? `Lista de espera · #${position}` : 'Lista de espera'
}
```
`relativeFutureLabel(date, now)` es hermana de `utils/relative-days.ts:14-29` (`now` inyectado, días de calendario con `startOfLocalDay`, `round` por el horario de verano). Hora sin cero inicial: `displayTime` de `utils/attendees-view.ts:32-35` (exportarla o copiarla); día de la semana con `parseDateParts` (L37-42). Tests en `src/utils/__tests__/` (ahí viven `attendees-view.test.ts`, `waitlist-view.test.ts`, `relative-days.test.ts`), corridos con `pnpm exec vitest run <archivo>`.

### `stores/useEncuentrosStore.ts` (store)

**Análogo:** `stores/useNovedadesStore.ts:66-101`: Pinia con `setup`, `loaded` y `lastLoadOk` para el slot de Mi Templo, `generation` que descarta respuestas viejas, carga fail-open:
```typescript
  async function load(): Promise<void> {
    const mine = ++generation
    loading.value = true
    try {
      const { data } = await api.get<NovedadesResponse>('/communications/me/novedades')
      if (mine !== generation) return
      novedades.value = Array.isArray(data?.novedades) ? data.novedades.map(normalize) : []
      lastLoadOk.value = true
    } catch (err: unknown) {
      if (mine !== generation) return
      novedades.value = []
      lastLoadOk.value = false
      log.warn('Failed to load novedades', { error: err instanceof Error ? err.message : String(err) })
    } finally {
      if (mine === generation) { loading.value = false; loaded.value = true }
    }
  }
```
El UI-SPEC pide `cleanup()`; Novedades expone `reset()` al desloguear (lo llama `MainLayout`): sumar el reset al mismo lugar.

### `MiTemplo.vue` + `mi-templo-slots.ts` (página)

Copiar el bloque de Novedades:
- plantilla (L28-34): `CardSkeleton v-if="slots.encuentro === 'skeleton'"` con `:height="ENCUENTRO_SKELETON_PX"` (194 según el UI-SPEC), `:radius="16"` y `label`; `EncuentroCard v-else-if="slots.encuentro === 'content'"`. Va inmediatamente después de `NovedadesCard`.
- constante del alto (L227, con su comentario de cómo se mide);
- input del slot (L587-591) y carga en `onMounted` sin `await` (L648-650).
- `mi-templo-slots.ts`: sumar `'encuentro'` a `MI_TEMPLO_CARD_KEYS` (L24-30), el `resolveSlot({ reserve: 'if-had-content', ... })` (L81-87), el `records` (L131) y el campo en `MiTemploSlots`. `CardKey` vive en `composables/useCardHadContentStorage.ts:23` y su lista `CARD_KEYS` (L27): agregar ahí también o el valor se descarta al leer (L36-44). Test existente a ampliar: `modules/progression/utils/__tests__/`.

### `EncuentroPage.vue` y ruta

**Ruta:** dentro de los hijos de `MainLayout` (`router/routes.ts:47-140`), como `notificaciones` (L94-99): `{ path: 'encuentros/:id', name: 'encuentro', component: () => import('pages/EncuentroPage.vue') }`. El param es la fecha (D-29). Encabezado: Hallazgo 4.

**Volver sin historia** (`pages/NotificationsPage.vue:200-211`):
```typescript
function goBack(): void {
  const state: unknown = window.history.state
  const hasHistory =
    typeof state === 'object' && state !== null && 'back' in state &&
    typeof (state as { back: unknown }).back === 'string'
  if (hasHistory) router.back()
  else void router.push('/mi-templo')
}
```
**Confirmaciones destructivas:** `utils/confirm-dialog.ts:18-20` `confirmDialog($q, { title, message, okLabel, cancelLabel, destructive: true, persistent: true }).onOk(...)`.

**"Cómo llegar":** la app abre links externos con `window.open(url, '_blank')` (`ContactoVentasPage.vue:67`, `VolverPage.vue:50`); en Reservas hay `openBranchMaps(mapsUrlForBranch(...))` (`ReservasPage.vue:527-535`) para la sede.

**Push que llega sin sesión:** `MiTemplo.vue:669-672` consume `notificationStore.consumePendingRoute()` y hace `router.push`. Con la receta del Hallazgo 1 la ruta guardada es `/encuentros/<id>` en la app nueva.

### `ReservasPage.vue` (salto desde un reservable)

Ver Hallazgo 5. La card resaltada usa el anillo de 2px y `prefersReducedMotion()` (`utils/reduced-motion.ts`, ya usado en `AttendeesSheet.vue`).

---

## Frente 7. Admin: pestaña Encuentros, paso a paso y anotados

### `ComunidadPage.vue` + constantes (página)

**Análogo:** la pestaña Regalos. Constantes (`constants/comunidad.ts:10-24`):
```typescript
export const COMUNIDAD_TABS = { fotos: 'fotos', regalos: 'regalos' } as const;
export const COMUNIDAD_TAB_NAMES: readonly ComunidadTab[] = [COMUNIDAD_TABS.fotos, COMUNIDAD_TABS.regalos];
```
Roles (`config/templo-config.ts:232-237`):
```typescript
export const COMUNIDAD_FOTOS_ROLES: AdminRole[] = PHOTO_REVIEW_ROLES;
export const COMUNIDAD_REGALOS_ROLES: AdminRole[] = ['owner', 'admin', 'admin_sede'];
export const COMUNIDAD_ROLES: AdminRole[] = ALL_STAFF_ROLES.filter(
  (role) => COMUNIDAD_FOTOS_ROLES.includes(role) || COMUNIDAD_REGALOS_ROLES.includes(role)
);
```
Sumar `COMUNIDAD_ENCUENTROS_ROLES` al filtro de `COMUNIDAD_ROLES` (lo usa la ruta, `router/routes.ts:161-163`). En la página: `q-tab` (L24-29), `q-tab-panel` (L38-40), `canSeeX` (L69-72) y `visibleTabs` (L75-80). `?tab=` ya se valida contra `COMUNIDAD_TAB_NAMES` (L83-93).

### `EncuentrosTab.vue` (componente)

**Análogos:** estados de carga y error de `RegalosTab.vue` (`q-banner` con "Reintentar", L13-32) y la navegación con contador que descarta respuestas viejas de `RegalosPorProfeCard.vue` (`loadSeq`, `weeksBack`, estados `loading`/`ready`/`error`). La grilla de mes no tiene análogo (Hallazgo 9). El "solo lectura" del admin de sede sigue el patrón `canEditValue` de `RegalosTab.vue` (L54, L112).

### `EncuentroWizard.vue` (formulario)

**Análogo:** `components/comunicaciones/NovedadEditorDialog.vue`. Piezas:
- Sedes (L70-74): `<NovedadSedesSelector v-model="form.selectedBranchIds" :branches="props.branches" :allow-global="isOwner" />`. Con `allowGlobal` el selector ofrece "Todas las sedes", que en Novedades se guarda como `null` (`NovedadSedesSelector.vue:4-7, 61-66`). Para encuentros pasar `:allow-global="false"` o convertir "todas" a la lista explícita de ids: D-11 necesita sedes concretas. El selector ya muestra "Elegí al menos una sede." (L50-52). Las sedes salen de `membersApi.getBranches()` (`ComunicacionesPage.vue:183, 250`).
- Interruptor "Avisar al publicar" (L86-91): `q-toggle v-model="form.push.enabled" color="primary"`.
- Formulario `reactive` y `resetForm` al abrir (L254-300). En edición solo se mandan los campos que cambiaron (comentario L276-279, `initialSelection`).

**Selector de fechas múltiple** (`RescheduleTrialDialog.vue:40-45, 162-165`):
```vue
<q-date :model-value="selectedDate" @update:model-value="onDatePicked" :options="isSelectableDate" minimal first-day-of-week="1" />
```
```typescript
function isSelectableDate(dateStr: string): boolean {
  // q-date passes "YYYY/MM/DD".
  return dateStr.replaceAll('/', '-') >= todayISO();
}
```
Sumar `multiple`; en un reservable, la opción también exige el día de la semana del horario (ojo: `q-date` usa domingo = 0 y `schedules.dayOfWeek` usa 1 a 6); con 6 fechas, solo las ya elegidas. El botón con `q-popup-proxy` es el de `HorariosPage.vue:35-49`. Las reglas puras (tope, día, frase resumen, validaciones) van a un util con test en `src/utils/__tests__/` (el admin no corre vitest: se escriben igual, como dice el 218-EJECUTORES).

### `EncuentroCardPreview.vue`

**Análogo:** `components/comunicaciones/NovedadPreview.vue` (242 líneas), réplica de la tarjeta de la app usada en el editor (`NovedadEditorDialog.vue:66`).

### `encuentro-covers.ts` (espejo de dibujos)

**Análogo:** `test/communications/destinations-sync.test.ts:1-45`: un test de la API lee los archivos espejo de app y admin con `readFileSync`, falla con la ruta si no existe (L24-34) y compara. El UI-SPEC cita además `test/anatomy/sync-front.test.ts`. Los dos corren en CI con la API.

### `useEncuentrosApi.ts` (composable)

**Análogo:** `composables/useAuraGiftsApi.ts` (docblock "Mirrors el-templo-api/src/modules/aura/gift-schemas.ts", tipos exportados, errores propagados con `code`). Logging con `createLogger`, nunca `console.*`.

---

## Patrones compartidos

### Aislamiento por gimnasio
Ver 218, "Patrones compartidos". Las tablas nuevas nacen strict: sin `tenantWhere(tabla, ctx)` literal dentro de cada `.where` y de cada `join`, el sentinel lanza en CI. Escrituras con `tenantValues(ctx, {...})`. Rutas: `const ctx = assertTenant(request.scope, "encuentros.<accion>")` después de `attachCountryScope`. Jobs: el `ctx` del tick. Local: `pnpm --dir el-templo-api lint:tenant`.

### Errores
Rutas del alumno: `sendXError` propio que conserva el `code` (patrón `gift-errors.ts`). Rutas del admin sin códigos especiales: `handleServiceError(err, reply, request.log, "<accion>")`. Siempre `catch (err: unknown)` con `instanceof Error`.

### Avisos después del commit
Promoción de espera, cancelación, cambio y regalo: la transacción hace el cambio, el aviso se encola después y su error solo se loguea (`booking-service.ts:2428-2442`, `gift-service.ts:514`).

### Textos en un solo lugar
App y admin: `constants/encuentros-copy.ts`. Prettier parte textos largos del template (218-EJECUTORES): todo texto que un criterio de aceptación busque con `grep` vive en la constante.

### Visibilidad
Toda lectura nueva de la visibilidad lee `communityVisible` **y** `communityGeneral` y decide con `appearsInAttendees` (lección del plan 05 de la 218).

---

## Gates y convenciones que dispara esta fase

| Gate | Por qué se dispara | Qué tocar |
|---|---|---|
| 5 conteos de tabla gym-owned | Tablas nuevas con `tenant_id` | Frente 1, "Registro de tenancy" |
| ISO-01 (`test/tenancy/iso-01-manifiesto.test.ts`) | Rutas nuevas | Una entrada `"<MÉTODO> <url>"` por ruta en `TENANT_MANIFEST` (`test/tenant-manifest.ts`, categoría `tenant-scoped`), `ENTRADAS_BASELINE` (L514, hoy 608) + N y el título del `it` de L657 |
| ISO-03 | Solo si las rutas caen bajo un prefijo cubierto | Con `/api/members/encuentros` y `/api/admin/encuentros` no aplica |
| CON-04 | Solo con archivo nuevo en `src/jobs/` | Con el paso dentro del tick no aplica |
| CON-06 (`pnpm lint:tenant`) | Toda consulta nueva | `tenantWhere` / `tenantValues` literales |
| Enum con valor nuevo | Fuente de Aura propia o categoría propia | `grep -rn "termina en\|values.length - 1" el-templo-api/test/migrations/` y pasar a "incluye" |
| `typecheck:tests` | Tests nuevos | `tsc -p tsconfig.test-check.json` contra la línea de base (218-EJECUTORES, verificación final) |
| vue-tsc app y admin | Archivos nuevos | Línea de base: app 20, admin 36 (`218-TYPECHECK-BASELINE.md`) |

Tests de integración: ids de `registerUser` / `createStaffUser` / `seedMember` (nunca fijos), fechas relativas a `todayInTz` de la sede con `addDays`, `tenantWhere(schema.tabla, CTX)` en las consultas directas, una sola corrida local por archivo con `timeout: 600000` en la herramienta. Moldes: `test/scheduling/attendees.test.ts` (oculto, reciprocidad, 404 de otra sede), `test/aura/gifts-member.test.ts` (Aura en transacción, ledger), `test/aura/gifts-void.test.ts` (quitar Aura), `test/communications/novedades-push.test.ts` (paso del tick: audiencia, idempotencia con dos ticks, segundo gimnasio, `DRY_RUN=true`, `queueDueNovedadPushes(app.db, ctx, app.log, now)` con `now` inyectado en L181). Segundo gimnasio con `TENANT_DOS` de `test/fixtures/second-tenant.ts`.

Casos que la fase tiene que cubrir sí o sí: Asisto → baja → Asisto deja el saldo en +n y tres filas en el ledger; dos "Asisto" simultáneos con 1 lugar dejan uno anotado y uno en espera; la baja promueve al primero de la espera, le da el Aura y encola "Conseguiste lugar"; Aura 0 no escribe ledger; módulo de Aura apagado no escribe ledger; ex alumno en "solo activos" recibe el código de no habilitado; baja después del inicio rechazada; oculto ve el número y no la lista; un encuentro de una sede no convocada da 404; un id de otro gimnasio da 404; "al publicar" sale una sola vez por grupo aunque corran dos ticks; el último llamado no le llega a quien ya se anotó; cancelar una fecha no quita el Aura (Decisión de Claude 7 del UI-SPEC).

---

## Sin análogo

| Archivo | Rol | Flujo | Motivo |
|---|---|---|---|
| Grilla de mes de `EncuentrosTab.vue` | componente | — | El admin no tiene ningún calendario de mes (Hallazgo 9). Grilla CSS propia, según el UI-SPEC |
| `EncuentroCover.vue` y `encuentro-covers.ts` (dibujos SVG) | componente | — | No hay ilustraciones SVG en línea en la app. El espejo sí tiene modelo (`destinations-sync.test.ts`) |

## Metadatos

**Alcance de búsqueda:** `el-templo-api/src` (módulos `aura`, `scheduling`, `communications`, `notifications`, `sponsors`, `blog`, `finance`, `shared`, `jobs`, `db/schema`, `db/migrations`, `db/tenant-tables.ts`, `app.ts`), `el-templo-api/test` (`tenancy`, `db`, `migrations`, `communications`, `scheduling`, `aura`, `helpers.ts`, `fixtures`), `el-templo-app/src` (`router`, `boot`, `layouts`, `pages`, `stores`, `utils`, `composables`, `modules/progression`), `el-templo-admin/src` (`pages`, `components/comunidad`, `components/comunicaciones`, `components/sponsors`, `components/scheduling`, `composables`, `config`, `constants`), skills `el-templo-db-migrations`, `218-PATTERNS.md`, `218-EJECUTORES.md` y las memorias de tenancy.
**Archivos leídos:** unos 60, con lecturas dirigidas por línea y sin releer el mismo rango.
**Fecha de extracción:** 2026-11-27.
**Sin cambios de código:** este documento es el único archivo escrito.
