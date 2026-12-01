# Fase 221: Ágora — Olimpo de la semana y encuentros - Mapa de patrones

**Mapeado:** 2026-12-01
**Base del código:** worktree `et-comunidad-2`, rama `feat/comunidad-2` (218, 219, 219.1 y 220 ejecutadas; **220.1 NO está ejecutada**, solo tiene CONTEXT y UI-SPEC)
**Archivos analizados:** ~52 entre nuevos y modificados (API ~22, app ~24, admin ~6). Cifra aproximada: varios archivos nuevos se agrupan en una sola fila.
**Análogos encontrados:** todos los archivos tienen análogo salvo las 7 piezas de "No Analog Found" (ranking con empates, caché por combinación, tooltip accesible, controles con flechas, "visto" que se renueva, test con `mount`, reclamo semanal sin entidad).

Rutas relativas a la raíz del worktree. "L" = línea. Solo se leyó código, no se tocó nada.

**Marcas:** **[V]** = verificado leyendo el archivo citado. **[I]** = inferido (lectura indirecta, comparación o criterio mío): el planificador lo confirma antes de depender de eso.

## Hallazgos que condicionan el plan (leer primero)

1. **D-03 y D-04 se contradicen en el libro de Aura. [V]** D-03 manda una lista cerrada (`attendance`, `training_completion`, `extra_block`, `stretch`, `encuentro`, `social`) y D-04 manda que los movimientos en contra restan en la semana en que ocurren. Pero la reversa de una asistencia anulada NO es `attendance`: `AuraService.spend` la escribe como `source_type = 'manual_adjustment'`, `reference_type = 'attendance_reversal'`, monto negativo (`el-templo-api/src/modules/attendance/service.ts:1440-1448`, `modules/aura/service.ts:202-208`). Con la lista cerrada tal cual, las asistencias anuladas **no restarían nunca** y alguien podría figurar con Aura de una clase que ya no existe. La lista tiene que incluir ese par `(manual_adjustment, attendance_reversal)`. Los canjes son `manual_adjustment` con `reference_type = 'subscription'` y quedan afuera.
2. **`goal_plan_completion` (plan a medida, 3 de Aura) queda afuera por omisión, no por decisión. [V]** `day-cap.ts:27-30` (`DAY_CAP_APP_SOURCES`) lo trata igual que `training_completion`: comparten el tope del día. D-01 dice "entrenamientos" y D-03 no lo nombra. Hay que dejarlo marcado para Franco junto con `program_week_completion` (8 de Aura por semana de programa, `amounts.ts` `programWeekDefault: 8`, más que una clase de 5: por eso D-03 lo duda).
3. **Hoy los regalos de profe y de alumno comparten `source_type = 'social'` y `reference_type = 'aura_gift'`. [V]** (`gift-service.ts:483-485` y `623-626`, anulación `gift-void.ts:130-131` con `aura_gift_void`). Cuando exista la 220.1, el punto de quien regala tiene que tener un `reference_type` propio (es `varchar(50)`, no ENUM, sin migración), o "Aura recibida" no puede separarlo (220.1 D-08). El índice único `unique_user_source_ref (user_id, source_type, reference_type, reference_id)` (`schema/aura-transactions.ts:55-60`) no choca porque quien regala es otro `user_id`. Como la 220.1 no está en el código, **el filtro de "recibida" se escribe contra una constante que la 220.1 va a definir**: coordinar el nombre con su plan.
4. **`aura_transactions` no tiene ningún índice que empiece por fecha. [V]** Solo PK, `unique_user_source_ref` (empieza por `user_id`) y la FK. La suma semanal puede apoyarse en `user_id IN (...)` (los candidatos elegibles, unos cientos) sin índice nuevo, pero recorre todo el historial de cada uno. Precedente de índice de fecha medido en prod y su migración: `el-templo-api/src/db/migrations/0361_bookings_tenant_date_index.sql` y `schema/bookings.ts:93-97`. **[I]** Candidato: `idx_aura_transactions_tenant_created (tenant_id, created_at)`. Se decide midiendo, como hizo la 0361.
5. **No hay columna de país en `encuentros` ni de "visto" en ningún lado de Ágora. [V]** `encuentros` solo tiene `branch_id` (lugar, nullable), `place_name` y `scope_branch_ids` (`json NOT NULL`, `schema/encuentros.ts:98`). Con "En otro lugar" no hay sede de donde sacar el país (UI-SPEC Propuesta 22). Y `test/migrations/0364-encuentros.test.ts:165` afirma que `scope_branch_ids` es obligatoria: si una migración la relaja, ese test cambia.
6. **Migraciones: hay un hueco y un choque posible. [V]** En esta rama la última es `0367`; en `origin/master` hay una `0366_users_can_give_aura.sql` que esta rama no tiene. La 220.1 puede pedir otra. Antes de numerar: `git fetch`, mirar `origin/master` y la 220.1 (regla de la memoria y del skill `.claude/skills/el-templo-db-migrations/SKILL.md`).
7. **El push del lunes tiene un precedente que evita un job nuevo. [V]** Tres pasos del tick de 5 minutos (`jobs/notification-cron.ts:662` novedades, `:675` estiramiento, `:688` encuentros) viven DENTRO de `runNotificationQueueTickForTenant`, sin `cron.schedule` propio: "CON-04 no cambia". Un job nuevo en `src/jobs/` obliga a tocar `con-04-crons-per-tenant.test.ts` (`JOBS_ESPERADOS`, hoy 14). Un cuarto paso del tick no toca ese gate. Contra: la hora local se decide dentro del paso (el tick corre cada 5 min), no con un cron por zona.
8. **`resolveTapRoute` hoy rechaza `/agora?...`. [V]** `boot/push-notifications.ts:15` solo deja pasar `^/encuentros/\d+$` antes del destino de sección. La app vieja ignora la ruta y cae a `mi_templo` (L47-50), así que el patrón de la 219 sirve tal cual (destino `mi_templo` + `routeOverride`). La bandeja (`pages/NotificationsPage.vue:282`) usa la misma función.
9. **`buildView` hace ~8-10 consultas por encuentro. [V]** (`member-read-service.ts:379-582`: `activeDatesByGroup`, `getViewerCommunityState`, `branchInfo`, `slotNumbers`, inscripciones, `auraAwardedForReference`, `loadFaces` con fotos). Listar 5-15 encuentros con eso es un N+1 de 50-150 consultas. Hay que cargar por lote lo que se repite (estado de comunidad del que mira, sedes, números) y pasarlo como parámetro.
10. **Los esquemas de respuesta son estrictos. [V]** `strictObject` pone `required: Object.keys(properties)` y `additionalProperties: false` (`encuentros/schemas.ts:666-673`). `memberEncuentroResponse` lo comparten `/next`, `/:id` y la lista: un campo nuevo (`isNew`) se declara en un objeto aparte que envuelve al encuentro, no dentro de `memberEncuentroProperties`.
11. **No hay keep-alive. [V]** (`grep keep-alive` en `MainLayout.vue` y `App.vue`: vacío). Volver de `/encuentros/:id` a Ágora vuelve a montar la página y vuelve a pedir. El refresco "al anotarse" es solo para lo que pasa DENTRO de Ágora.
12. **Un choque de nombres de rutas con los gates: `/api/notifications/*` está bajo ISO-03. [V]** No poner rutas de Ágora ahí (ver sección 1).

---

## File Classification

| Archivo nuevo / modificado | Rol | Flujo | Análogo más cercano | Calidad |
|---|---|---|---|---|
| `el-templo-api/src/modules/aura/olimpo-tables.ts` (nuevo: registro de tablas, claves, textos, filtro de Aura) | config / utilidad | transform | `modules/aura/movement-labels.ts` (`FIXED_LABELS`) + `modules/aura/day-cap.ts` (`DAY_CAP_APP_SOURCES` `as const`) + `gift-rules.ts:34` (`GIFT_REASONS`) | rol |
| `el-templo-api/src/modules/aura/olimpo-rank.ts` (nuevo: puestos con empates, corte en 10, "y N más") | utilidad pura | transform | `modules/sessions/free-blocks-ranking.ts` (solo la forma: funciones puras + test) | parcial |
| `el-templo-api/src/modules/aura/olimpo-week.ts` o dentro del servicio (límites de semana por zona) | utilidad pura | transform | `modules/aura/gift-rules.ts:64` `giftWeekRange` + `shared/date-utils.ts:144` `buildClassDateTime` | exacto |
| `el-templo-api/src/modules/aura/olimpo-service.ts` (nuevo: lectura del Olimpo) | servicio | request-response (lectura) | `modules/encuentros/member-read-service.ts` + `encuentros/attendees.ts` | rol |
| `el-templo-api/src/modules/aura/olimpo-routes.ts` (nuevo: `GET .../olimpo`) | ruta | request-response | `modules/aura/member-routes.ts` + `encuentros/member-routes.ts` | exacto |
| `el-templo-api/src/modules/aura/olimpo-schemas.ts` (nuevo) | esquema | n/a | `modules/encuentros/schemas.ts:666-773` (`strictObject`) | exacto |
| `el-templo-api/src/modules/scheduling/community-service.ts` (mod.: helper por lotes `olimpoMemberRows`) | servicio | lectura por lote | `hiddenCommunityUserIds` (L217-268) | exacto |
| `el-templo-api/src/modules/aura/module.ts` (mod.: registrar la ruta) | config | n/a | sus propias entradas L46-48 | exacto |
| `el-templo-api/src/modules/encuentros/member-routes.ts` (mod.: `/upcoming`, `/past`, `/seen`) | ruta | request-response | `/next` L48-55 | exacto |
| `el-templo-api/src/modules/encuentros/member-read-service.ts` (mod.: país en vez de `scope_branch_ids`; lista; pasados) | servicio | lectura | `getNext` L198-292, `loadVisible` L342-376 | exacto |
| `el-templo-api/src/modules/encuentros/signup-service.ts` (mod.: L355-359, L483-488) | servicio | escritura | sí mismo | exacto |
| `el-templo-api/src/modules/encuentros/push.ts` (mod.: audiencia por país, L280 y L557) | job (paso del tick) | batch | sí mismo | exacto |
| `el-templo-api/src/modules/encuentros/admin-service.ts` (mod.: `assertScope`, `touchesBranches`, zona) | servicio | CRUD | sí mismo | exacto |
| `el-templo-api/src/modules/encuentros/schemas.ts` (mod.: sin `scopeBranchIds` en alta/edición/detalle; lista y pasados) | esquema | n/a | sí mismo | exacto |
| `el-templo-api/src/modules/encuentros/queries.ts` (mod.: `resolveEncuentroTimezone`, país) | utilidad | lectura | sí mismo | exacto |
| `el-templo-api/src/db/schema/encuentros.ts` + migración nueva (país y/o índice) | schema / migración | n/a | `0361_bookings_tenant_date_index.sql`; `0363_member_profiles_community_parts.sql` | rol |
| `el-templo-api/src/db/schema/member-profiles.ts` + migración (marca "visto" de Ágora) | schema / migración | n/a | `community_notice_seen_at` (`0347_member_profiles_community.sql`) | exacto |
| `el-templo-api/src/modules/aura/olimpo-push.ts` (nuevo: paso del tick del lunes) | job (paso del tick) | batch | `modules/encuentros/push.ts` + `jobs/notification-cron.ts:488` (resumen semanal) | rol |
| `el-templo-api/src/jobs/notification-cron.ts` (mod.: sumar el paso) | job | batch | L662-704 | exacto |
| `el-templo-api/src/modules/notifications/types.ts` (mod.: texto del aviso) | config | n/a | `ENCUENTRO_NOTICE_COPY` (L376+) | exacto |
| `el-templo-api/test/tenant-manifest.ts` + `test/tenancy/iso-01-manifiesto.test.ts` (mod.) | test / gate | n/a | entradas de encuentros L1232-1245 y de aura L2160-2222 | exacto |
| `el-templo-api/test/aura/olimpo-*.test.ts`, `test/encuentros/agora-*.test.ts`, `test/jobs/olimpo-push.test.ts` (nuevos) | test | n/a | `test/aura/earned-aura.test.ts`, `test/encuentros/{member-read,push,consent-country}.test.ts`, `test/scheduling/consent-exposure.test.ts` | exacto |
| `el-templo-app/src/modules/agora/pages/AgoraPage.vue` (reescribir) | página | request-response | `modules/anatomy/pages/GuiaHomePage.vue` + `pages/PlanesPage.vue` | rol |
| `el-templo-app/src/modules/agora/components/*.vue` (rail, pasados, 6 del Olimpo) | componente | presentacional | `modules/plan/components/OraculoPlanCard.vue`, `components/AttendeesSheet.vue` | rol |
| `el-templo-app/src/stores/useAgoraStore.ts` (nuevo) | store | lectura + caché | `stores/usePlanSummaryStore.ts` + `stores/useEncuentrosStore.ts` | rol |
| `el-templo-app/src/utils/olimpo-view.ts` (+ test) | utilidad pura | transform | `utils/encuentro-view.ts`, `utils/attendees-view.ts` | exacto |
| `el-templo-app/src/constants/agora-copy.ts` (+ test) | datos / textos | n/a | `constants/oraculo-copy.ts` + `constants/__tests__/oraculo-copy.test.ts` | exacto |
| `el-templo-app/src/utils/agora-deep-link.ts` (+ test) | utilidad pura | transform | `utils/reservas-deep-link.ts` | exacto |
| `el-templo-app/src/modules/progression/components/EncuentroCard.vue` (mod.) | componente | presentacional | sí mismo | exacto |
| `el-templo-app/src/composables/useEncuentroActions.ts` (mod. L56) | composable | evento | sí mismo | exacto |
| `el-templo-app/src/stores/useEncuentrosStore.ts` (mod.) | store | CRUD | sí mismo | exacto |
| `el-templo-app/src/utils/nav-tabs.ts` + `layouts/MainLayout.vue` (mod.) | utilidad / layout | transform | sí mismos | exacto |
| `el-templo-app/src/boot/push-notifications.ts` (mod.: `resolveTapRoute`) | boot | evento | `ENCUENTRO_ROUTE_RE` L15, L39-41 | exacto |
| `el-templo-app/src/types/encuentros.ts` (mod.) | tipos | n/a | espejo de `encuentros/schemas.ts` | exacto |
| `el-templo-app/src/constants/oraculo-copy.ts`, `modules/agora/{index,routes}.ts`, tests (mod.) | datos / registro | n/a | sí mismos | exacto |
| `el-templo-admin/src/components/comunidad/wizard/WizardStepQuienes.vue`, `utils/encuentro-wizard.ts`, `constants/encuentros-copy.ts`, `types/encuentros.ts`, `EncuentroWizard.vue` (mod.) | componente / utilidad | CRUD | sí mismos | exacto |

---

## Pattern Assignments

### 1. API: módulo del Olimpo (rutas de alumno + servicio de lectura)

**Analogs:** `el-templo-api/src/modules/encuentros/member-routes.ts` (plugin y hook), `modules/aura/member-routes.ts` + `modules/aura/module.ts` (registro dentro de un módulo con flag), `encuentros/attendees.ts` (lista de personas con visibilidad).

**Dónde vive. [I]** El Olimpo se calcula sobre Aura, así que es del módulo `templo-gamification`: registrarlo en `modules/aura/module.ts` junto a `auraMemberRoutes` (L46-48), que lo pone bajo `moduleScope` (el gimnasio sin el módulo recibe el 404 del guard). Los encuentros son core: sus rutas nuevas (`/upcoming`, `/past`, `/seen`) van en `encuentrosMemberRoutes` (registrado en `app.ts:323-325`), sin módulo.

Registro (de `modules/aura/module.ts`, L45-49):
```ts
routes: [
  { plugin: auraMemberRoutes, prefix: "/api/members/aura" },
  { plugin: auraCelebrationRoutes, prefix: "/api/members/aura" },
  { plugin: auraGiftMemberRoutes, prefix: "/api/members/aura" },
```
Sumar `{ plugin: auraOlimpoRoutes, prefix: "/api/members/aura" }` con ruta `GET /olimpo`. **Trampa de nombres:** `/api/members/aura/olimpo` no cae en ningún prefijo de ISO-03 (verificado, ver tabla de gates). Evitar `/api/notifications/...` y `/api/members/referrals/...`.

Plugin y autenticación (de `encuentros/member-routes.ts` L37-41, igual que `aura/member-routes.ts`):
```ts
export const encuentrosMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });
```

Ruta con `assertTenant`, schema y error (L48-55). `userId` SIEMPRE de `request.user.userId`, nunca del cuerpo ni de la URL (T-219-18). Para Olimpo, la query solo lleva claves cerradas (`tabla`, `sede`, `semana`), validadas por JSON schema con `enum`; nunca un id de usuario:
```ts
fastify.get("/next", { schema: memberNextSchema }, async (request, reply) => {
  try {
    const ctx = assertTenant(request.scope, "encuentros.member.next");
    return await reader.getNext(ctx, request.user.userId);
  } catch (err: unknown) {
    sendEncuentroError(err, reply, request.log, "encuentros.member.next");
  }
});
```
Para el Olimpo usar `handleServiceError` de `shared/error-handler` (lo usa `aura/member-routes.ts`), no `sendEncuentroError` (es de encuentros).

**Tope por alumno. [I]** El Olimpo devuelve nombres y fotos de varias personas: copiar el tope doble de "quiénes van" (`encuentros/member-routes.ts:77-87`) con una pareja nueva en `modules/shared/rate-limits.ts` (modelo: `dayAttendees` / `dayAttendeesPerUser`, L50-51):
```ts
config: { rateLimit: RATE_LIMITS.attendees },
preHandler: perUserRateLimit(fastify, RATE_LIMITS.attendeesPerUser, "encuentro-attendees"),
```

**Respuesta (privacidad):** solo `firstName`, `lastInitial` (`LEFT(last_name,1)` en SQL, como `attendees.ts:82`), foto firmada (`resolveCommunityPhotos`, `profile-photo-service.ts:732`), Aura de la tabla y `isMe`. Nunca `userId`, `lastName`, `phone`, `email`. La lista de claves prohibidas ya está en `test/scheduling/consent-exposure.test.ts` (`FORBIDDEN_KEYS`, ~L60): copiarla al test del Olimpo.

**Registro de tablas (D-10).** Forma, no contenido, a copiar de `FIXED_LABELS` (`aura/movement-labels.ts:27-37`) y `DAY_CAP_APP_SOURCES` (`day-cap.ts:27-30`, `as const`): un arreglo `OLIMPO_TABLES` con `{ key: 'semana' | 'recibida', name, blurb, rule, filter }`. La respuesta lista las tablas y la app las recorre (D-10, Propuesta 18); sumar una tabla es una entrada. **Test de vocabulario:** la palabra "ranking" no puede salir en `name`/`blurb`/`rule` (milestone D-15): copiar el recorrido de textos de `constants/__tests__/oraculo-copy.test.ts` pero sobre el registro.

**Gates de tenancy que dispara una ruta HTTP nueva (verificados leyendo los tests):**

| Gate | Archivo | Qué hay que tocar |
|---|---|---|
| ISO-01 manifiesto | `test/tenant-manifest.ts` + `test/tenancy/iso-01-manifiesto.test.ts` | Una entrada por ruta con la clave `"<MÉTODO> <url>"`. El Olimpo: `{ categoria: "templo-module", modulo: "templo-gamification" }` (formato en L2168-2171 y L2214-2220). Las rutas de `/api/members/encuentros/*`: `{ categoria: "tenant-scoped" }` (L1241-1245). Subir `ENTRADAS_BASELINE` (hoy **624**, L534), el título del `it` (L677 "…exactamente las 624 entradas…") y agregar una línea de historia al comentario de arriba. **Va a chocar con cualquier otra rama que también sume rutas** (220.1 no suma rutas; revisar `origin/master`). |
| ISO-01, guard de módulo | `iso-01-manifiesto.test.ts:777` | "toda ruta templo-module lleva requireModule de SU módulo": se cumple solo si la ruta se registra por `temploGamificationModule` y no con `app.register` suelto. |
| ISO-03 cobertura | `test/tenancy/iso-03-cobertura-*.test.ts` | **No aplica:** los prefijos cubiertos son `/api/admin/finance/`, `/api/admin/{members,users,leads}`, `/api/admin/subscriptions`, `/api/members/subscription`, `/api/admin/scheduling`, `/api/members/scheduling`, `/api/admin/analytics`, `/api/campaigns`, `/api/notifications`, `/api/admin/referrals`, `/api/members/referrals`, `/api/*/improvement-proposals`, `/api/auth`. `/api/members/aura/*` y `/api/members/encuentros/*` no están. Verificado leyendo las constantes `PREFIJO_*`. Es el mismo motivo por el que la 219 no sumó casos ISO-03 para encuentros. |
| CON-06 lint | `test/tenancy/con-06-lint.test.ts` | Todo acceso a tablas con `tenant_id` lleva `tenantWhere(tabla, ctx)` en el `where` Y en cada `join ... on`. NO tocar `tenant-lint-allowlist.json`. Local: `pnpm --dir el-templo-api lint:tenant`. |
| CON-04 crons | `test/tenancy/con-04-crons-per-tenant.test.ts` | **Solo si se crea un archivo en `src/jobs/`** (`JOBS_ESPERADOS`, L295-310; hoy 14 jobs, el `it` de L349 dice "exactamente los 14"). Con el paso dentro del tick (hallazgo 7) no se toca. |
| Tablas gym-owned | `src/db/tenant-tables.ts` + 5 conteos | **Solo si se crea una TABLA nueva con `tenant_id`** (memoria `reference_tabla_gym_owned_nueva_cinco_conteos.md`: `test/db/tenant-tables.test.ts` ×2, `0192-0195-tenant-columns.test.ts`, `0196-tenant-unique-contracts.test.ts`, `tenant-manifest`). Una columna nueva en `member_profiles` o `encuentros` NO lo dispara. |
| Sentinel en tests | `test/fixtures/second-tenant` (`TENANT_TEMPLO`) | Las lecturas directas de un test a tablas migradas llevan `tenantWhere(tabla, ENC_CTX)` (memoria `reference_gates_tenancy_ruta_job_nueva.md`, "Sentinel en TESTS"). |

---

### 2. API: suma semanal sobre `aura_transactions`

**Analogs:** `el-templo-api/src/modules/aura/earned.ts` (`earnedAuraByUsers` L46-75, `earnedRowsFilter` L37-43), `aura/gift-rules.ts:64` (`giftWeekRange`), `aura/day-cap.ts` (suma por día local sin `CONVERT_TZ`).

Patrón de suma por lote a imitar (de `earned.ts:46-75`):
```ts
const rows = await db
  .select({
    userId: schema.auraTransactions.userId,
    earned: sql<number>`COALESCE(SUM(${schema.auraTransactions.amount}), 0)`,
  })
  .from(schema.auraTransactions)
  .where(and(
    tenantWhere(schema.auraTransactions, ctx),
    inArray(schema.auraTransactions.userId, ids),
    earnedRowsFilter(),
  ))
  .groupBy(schema.auraTransactions.userId);
```
y `toAmount(raw)` (L21-24): `SUM` vuelve como string/DECIMAL, normalizar con `Number`. Agregar al `where`: `gte(createdAt, start)` y `lt(createdAt, end)` con **`Date` de JS** (mismo estilo que `gift-service.ts:979` `gte(schema.auraGifts.createdAt, since)`).

**Filtro de fuentes.** `earnedRowsFilter()` es una lista de exclusiones; el Olimpo necesita la inversa (lista cerrada). Forma a copiar, con `<=>` para NULL (L37-43):
```ts
sql`NOT (${schema.auraTransactions.sourceType} = 'subscription_discount' OR (${schema.auraTransactions.sourceType} = 'manual_adjustment' AND ${schema.auraTransactions.referenceType} <=> 'subscription'))`
```
El filtro de "Aura de la semana" debe ser: `source_type IN ('attendance','training_completion','extra_block','stretch','encuentro','social')` **O** `(source_type = 'manual_adjustment' AND reference_type = 'attendance_reversal')` (hallazgo 1), y decidir con Franco `goal_plan_completion` y `program_week_completion` (hallazgo 2). "Aura recibida": `source_type = 'social' AND reference_type IN ('aura_gift', 'aura_gift_void')` (y, según la 220.1, SIN el punto de quien regala). Como lleva un fragmento `sql` con columnas Drizzle que va en `.where()`, se califica solo; **no meterlo en un `.select()`** (trampa de columnas sin calificar, sección Trampas).

**Opción alternativa para "recibida" [I]:** `aura_gifts` (`schema/aura-gifts.ts`) ya trae `receiver_user_id`, `giver_kind`, `amount`, `status`, `created_at`, con índice `idx_aura_gifts_tenant_receiver_created (tenant_id, receiver_user_id, created_at)`. Pro: no depende del `reference_type` de la 220.1 y el índice ya existe. Contra: una anulación posterior borra el regalo de su semana original (D-04 pide restar en la semana en que ocurre) y hay dos fuentes de verdad. Recomendación mía: libro de Aura, por coherencia con D-04.

**Límites de la semana SIN `CONVERT_TZ`.** Hoy no hay una función que dé el instante UTC del lunes 00:00 local; se arma con dos que sí existen:
- `giftWeekRange(date)` → `{ start, end }` lunes a domingo (`gift-rules.ts:64-67`, usa `isoWeekStart` de `ratings/roster-attribution.ts:36`, que es aritmética de fechas a mediodía UTC, sin zona).
- `buildClassDateTime("YYYY-MM-DD", "HH:MM", tz)` → `Date` UTC de esa pared de reloj en la zona (`shared/date-utils.ts:144-150`, usa `Intl`, con horario de verano).
```ts
const today = todayInTz(tz, now);              // date-utils.ts:155
const monday = giftWeekRange(today).start;     // semana en curso
const from = buildClassDateTime(monday, "00:00", tz);
const to = buildClassDateTime(addDays(monday, 7), "00:00", tz);   // exclusivo
// semana pasada: monday = addDays(monday, -7)
```
`gte(createdAt, from)` + `lt(createdAt, to)`. **Una sola zona por consulta:** la del que mira (`ViewerCommunityState.defaultInput.todayLocal` ya sale de la zona de su sede, `community-service.ts:163`). Argentina y España no se mezclan (D-11), así que cada país usa la zona de sus sedes. Para el push del lunes ver sección 6.

**Trampa:** `created_at` es `timestamp` de MySQL con precisión de segundos y mysql2 no fija zona en el pool (`db/index.ts`, sin `timezone`): pasar `Date` en ambos lados (lectura y escritura) es simétrico y es lo que hace todo el repo. No mezclar con `NOW()` de MySQL (`novedades-push.ts:24` ya lo advierte).

**Índices existentes y cuál haría falta:** ver hallazgo 4. La migración de índice se copia de `0361_bookings_tenant_date_index.sql` (comentario con la medición, "Escrita a mano", "Sin punto y coma en los comentarios", solo `CREATE INDEX`) y se refleja en `schema/aura-transactions.ts` con `index("idx_...").on(table.tenantId, table.createdAt)` (importar `index` de `drizzle-orm/mysql-core`; hoy el archivo solo importa `uniqueIndex`, L2-9).

---

### 3. API: visibilidad por lotes ("quiénes están en el Olimpo")

**Analog:** `el-templo-api/src/modules/scheduling/community-service.ts` `hiddenCommunityUserIds` (L217-268) — una sola consulta con los joins a `branches` y `member_profiles`, el corte de consentimiento leído UNA vez, y la regla pura aplicada fila por fila.

```ts
const rows = await db
  .select({
    id: schema.users.id,
    dateOfBirth: schema.users.dateOfBirth,
    branchCountry: schema.branches.country,
    branchTimezone: schema.branches.timezone,
    preference: schema.memberProfiles.communityVisible,
    general: schema.memberProfiles.communityGeneral,
    ...consentColumns,
  })
  .from(schema.users)
  .leftJoin(schema.branches, and(tenantWhere(schema.branches, ctx), eq(schema.branches.id, schema.users.branchId)))
  .leftJoin(schema.memberProfiles, and(tenantWhere(schema.memberProfiles, ctx), eq(schema.memberProfiles.userId, schema.users.id)))
  .where(and(tenantWhere(schema.users, ctx), inArray(schema.users.id, ids)));
const consentCutoff = await getConsentCutoff(db, ctx);
```

**Qué falta (verificado):** `hiddenCommunityUserIds` llama a `appearsInAttendees`, que **fija `olimpo: null` y solo devuelve `inAttendees`** (`community-visibility.ts:221-231`), y su `select` no trae `memberProfiles.communityOlimpo`. No sirve para el Olimpo. Hay que escribir un helper hermano (nombre sugerido `olimpoMemberRows`) que:
1. Parta de todos los `users` del gimnasio con `role = 'member'`, `deleted_at IS NULL` y `branches.country = <país del que mira>` (en SQL, no en JS), más `activeMemberExists(schema.users.id, ctx)` **en el `.where()`** (hallazgo del propio `community-service.ts:9-11`: dentro de un `.select()` resuelve columnas sin calificar y da siempre falso; ahí se resolvió con una consulta aparte. Misma regla para el EXISTS por lotes: va en `.where()`).
2. Traiga además `communityOlimpo`, `users.branchId`, `firstName`, `LEFT(lastName,1)` y `dateOfBirth`.
3. Aplique `resolveCommunityVisibility({ general, attendees: preference, olimpo, ...defaultInput, ...consentFacts(row, cutoff) }).inOlimpo` (`community-visibility.ts:186-215`). `inOlimpo = generalOn && olimpo`, un menor da `false` siempre.

**El que mira:** `olimpoAccess({ isStaff, hasPlanInEffect, viewerIsMinor, viewerInOlimpo })` (`community-visibility.ts:278-290`, hoy sin llamadores). Todos los datos están en `getViewerCommunityState` (L106-207): `isStaff`, `hasPlanInEffect`, `visibility.inOlimpo`, y `defaultInput.dateOfBirth` + `.todayLocal` para `isMinor(dob, today)` (L46). Devuelve `reason: 'ok' | 'sin_plan' | 'menor' | 'oculto'`, que son los tres carteles del UI-SPEC.

**Trampas de esta regla (verificadas):**
- `defaultVisible` exige `branchCountry === 'AR'` (`community-visibility.ts:64-69`): un alumno de España solo está en el Olimpo si respondió "Acepto" (que prende las tres partes, `planConsentAnswer`) o prendió la parte a mano. El Olimpo de España va a estar casi vacío: los estados vacíos importan.
- El corte de consentimiento (`hiddenByCutoff`) también oculta del Olimpo (`generalOn` lo incluye).
- Reciprocidad: quien no está en el Olimpo NO ve la tabla (`olimpoAccess`), pero **sigue sumando** (milestone D-03): no filtrar en la suma, filtrar al armar la lista.
- Mismo `hasPlanInEffect` que el resto: `activeMemberExists` excluye planes `is_trial` (`shared/membership.ts`, fase 194 D-03). Un invitado o prueba de Yoga no entra al Olimpo. Es la regla ya existente que pide el CONTEXT; dejarlo escrito.

---

### 4. API: sede y país de un alumno

**Analogs:** `encuentros/attendees.ts:98-104,201-205` (join de `branches` y separación AR/ES), `scheduling/community-service.ts:275-301` (`branchCountriesOf`), `jobs/reassign-multibranch.ts:146-160` (plan multisede).

- Sede del alumno = `users.branch_id`. País y zona = `branches.country` / `branches.timezone` (`schema/branches.ts:55-58`, `country` default "AR"). En una ruta de alumno el país ya está en `request.scope.country` (poblado por `attachCountryScope`, `country-scope.ts`, campos `country` y `userBranchId`), pero los servicios reciben `ctx` (solo `tenantId`), así que se pasa como parámetro o se saca de `getViewerCommunityState(...).branchCountry` (L101) / `branchCountriesOf`.
- Cómo separa `attendees.ts` Argentina de España (L199-205), para copiar tal cual en cualquier lista de personas:
```ts
const shownAll = rows.filter(
  (row) =>
    (row.branchCountry ?? "AR") === state.branchCountry &&
    isGoerShown(row, input.todayLocal, state.consentInput.consentCutoff),
);
```
- Sedes a ofrecer como pestañas (D-11/D-12): `branches` del país con `is_active = 1` y `is_virtual = 0` (`schema/branches.ts:61-62`; el fixture `test/encuentros/_fixtures.ts:48-65` `firstBranch` usa justo ese filtro). Las virtuales o inactivas no tienen lista propia.
- Plan de todas las sedes: `subscription_plans.multi_branch` (`schema/subscription-plans.ts:62`) unido por `subscriptions.plan_id` con `status = 'active'`; el join con `tenantWhere` en el `where` y en el `ON` está en `jobs/reassign-multibranch.ts:146-160`. **Ojo [V]:** `reassign-multibranch.ts` usa `status = 'active'` sin la vigencia por fechas; para "tiene plan multisede hoy" conviene `membershipInEffectSql` (`shared/membership.ts`).
- "Todas las sedes en el código es todas las del mismo país" (confirmado en `reassign-multibranch.ts:19-20`: "Mismo país OBLIGATORIO").
- **Nombre de sede para mostrar [I, a decidir]:** la app vieja trae un regex que antepone "Sede" a "El Templo X" y por eso las respuestas viejas pasan por `appBranchName` (`shared/app-branch-name.ts`, "deuda temporal"). Los encuentros de la 219 NO lo usan (`member-read-service.ts:543-548` manda `placeLabel` del nombre crudo). Para las sedes del Olimpo, mandar el nombre crudo (la calle) es lo que pide el UI-SPEC; la pantalla nueva no tiene ese regex.
- Alumno sin `branch_id` (nulo): `branchCountry ?? "AR"` es la convención (`attendees.ts:202`, `community-service.ts:162`).

---

### 5. API: encuentros — lista de próximos, pasados y fin de `scope_branch_ids`

**Analog principal:** `encuentros/member-read-service.ts` `getNext` (L198-292) para armar la lista (misma consulta de candidatos con `ORDER BY encuentroDate, startTime, id`, mismo `hasStarted`, mismo `canJoin`, misma regla del cancelado). Hoy:

```ts
const convenedHere = viewer.branchId === null ? undefined
  : sql`JSON_CONTAINS(scope_branch_ids, ${JSON.stringify(viewer.branchId)})`;   // L231-234
const reach = liveIds.length > 0 ? or(convenedHere, inArray(schema.encuentros.id, liveIds)) : convenedHere;   // L235-238
```
Cambia a "mismo país" (D-21). Lo que sigue valiendo: **quien ya tiene inscripción viva ve el encuentro aunque no coincida** (`or(..., inArray(id, liveIds))`).

**Todo lo que lee `scope_branch_ids` / "sedes convocadas" en encuentros (inventario completo, verificado con grep):**

| Dónde | Líneas | Qué hace hoy | Qué cambia |
|---|---|---|---|
| API `encuentros/member-read-service.ts` | 231-239 (`/next`), 359-362 (`loadVisible`), comentarios L9, L22, L196, L339 | Filtro de visibilidad por sede | País. `loadVisible` debe dar el mismo 404 `ENCUENTRO_NO_ENCONTRADO` a quien es de otro país (D-21: "lo único que no ven es lo de otro país") |
| API `encuentros/signup-service.ts` | 355-359 (`attend`), 483-488 (`leave`, solo si no hay inscripción viva) | `!encuentro.scopeBranchIds.includes(viewer.branchId)` → 404 | País del alumno = país del encuentro (D-22: "cualquiera puede anotarse a cualquier encuentro de su país") |
| API `encuentros/push.ts` | 18, 34, 280 (`scope` del grupo al publicar), 303, 557 (`activeMembersInBranches(tx, ctx, e.scopeBranchIds)` en el último llamado), función `activeMembersInBranches` L150-169 | Audiencia de los avisos | Audiencia = alumnos activos del país (`users.branch_id` → `branches.country`). Misma forma que la función actual, cambiando `inArray(users.branchId, branchIds)` por el país. `reachable` y `loadPushFilters` (L124, L171) se conservan |
| API `encuentros/admin-service.ts` | 11, 175-182 (`touchesBranches`), 221-222 (`assertScope`), 269-278 y 607-609 (zona de la fecha), 382-393 (`assertScope`), 535-547 (edición: "solo se suman"), 901, 927, 1083, 1104, 1155 (devuelven `scopeBranchIds`), 925/1081/1102 (usos de `touchesBranches`) | Alta, edición, alcance de `admin_sede` | `touchesBranches` es el recorte de `admin_sede` ("solo de las sedes convocadas, lo recorta el API", `el-templo-admin/src/config/templo-config.ts:233-237`): cambia a "encuentros cuyo lugar es de sus sedes **o** cuyo país es el suyo" (a decidir). Sacar `assertScope` y el "Elegí al menos una sede." |
| API `encuentros/queries.ts` | 12, 219-241 `resolveEncuentroTimezone(placeBranchId, scopeBranchIds, info)` | Zona de la fecha: sede del lugar, si no la menor de las convocadas | Sin convocadas: zona de la sede del lugar o, si es "otro lugar", la zona de las sedes del país elegido |
| API `encuentros/schemas.ts` | 47, 67, 112, 290, 402, 426, 467 | `scopeBranchIds` en alta (obligatorio), edición, detalle | Sacar del cuerpo de alta/edición; decidir si el detalle admin lo sigue devolviendo |
| API `db/schema/encuentros.ts:97-98` y `0364_encuentros.sql:76` | `json NOT NULL` | | Ver opciones abajo |
| API tests | `test/encuentros/admin-create.test.ts` (377, 390, 412, 420, 646, 651, 690, 931, 1115), `admin-edit.test.ts` (88, 632-654, 670, 701, 1000, 1050-1054, 1114), `member-read.test.ts` (190, 629, 648), `signup.test.ts` (508, 531), `push.test.ts` (300, 305, 682), `consent-country.test.ts` (181, 269), `_fixtures.ts` (231, 279, 336), `test/aura/member-aura-movements.test.ts:808` (inserta `scopeBranchIds: []`), `test/migrations/0364-encuentros.test.ts` (93, 165) | | Reescribir los que prueban "otra sede no ve" como "otro país no ve"; `_fixtures.ts` `seedEncuentro` tiene `scopeBranchIds` por defecto `[branch.id]` |
| Admin | `components/comunidad/wizard/WizardStepQuienes.vue` (L10-14, 64-86), `components/comunidad/EncuentroWizard.vue` (264, 434), `utils/encuentro-wizard.ts` (76, 112, 145, 437, 518, 573-574, 701-705), `types/encuentros.ts` (46, 73, 96), `constants/encuentros-copy.ts` (85, 174, 198, 206, 212, 240, 260), `utils/__tests__/encuentro-wizard.test.ts` (58, 87, 203) | | Ver sección 16 |
| App | **nada** (UI-SPEC lo verificó y lo confirmo con grep de "convocad" en `el-templo-app/src`: vacío) | | — |

**No tocar (otro concepto con el mismo nombre de columna):** `scope_branch_ids` de `novedades`, `avisos`, `avisos de TV`, reglas de notificación y `communications/*` (`communications/service.ts`, `novedades-*.ts`, `tv-avisos-*.ts`, `notifications/rules.ts`, `tv/service.ts`, migraciones 0216/0217/0219/0232/0275). Son otras tablas con su propio alcance.

**De dónde sale el país de un encuentro sin ese campo [I, tres opciones para el planificador]:**
- **A (recomendada):** columna nueva `encuentros.country char(2) NOT NULL` + backfill en la misma migración: `COALESCE(country del lugar, country de la primera sede de scope_branch_ids, 'AR')`. El alta lo fija desde la sede del lugar, el horario (reservable) o la pregunta "¿En qué país?" (Propuesta 22; o el país de quien crea, `request.scope.country`). Filtra con `WHERE country = ?` y se indexa con `idx_encuentros_tenant_date` (ya existe, `schema/encuentros.ts:131`). Es el análogo directo de cómo `branches.country` se usa en todo el repo. Cuesta una migración chica y tocar el 0364 test solo si se relaja `scope_branch_ids`.
- **B:** derivarlo en lectura por JOIN a `branches` por `branch_id` y, para "otro lugar", leer `scope_branch_ids->>'$[0]'`. No migra, pero deja vivo el dato que D-22 manda eliminar y no se puede indexar.
- **C:** seguir escribiendo `scope_branch_ids` en el servidor (todas las sedes activas del país al crear) y no cambiar lecturas. Mínimo cambio, pero deja datos que envejecen cuando abre una sede nueva. No lo recomiendo.

**El dato ya guardado:** los encuentros existentes (hay al menos el de la masterclass) conservan `scope_branch_ids`; con A se backfillea el país y el campo queda sin lectores.

**Lista de próximos** (`GET /members/encuentros/upcoming`, nombre a decidir): respuesta `{ items: [{ encuentro: MemberEncuentro, isNew: boolean }] }`. **Pasados** (`GET .../past`): ítems chicos (`id`, `title`, `date`, `cover`, `count`, `countKind: 'anotados' | 'fueron'`), no `MemberEncuentro` completo. Cuenta de "fueron" en un reservable con asistencia tomada: tabla `attendance` por `(schedule_id, session_date)`, índice existente `idx_attendance_schedule_session_date` (`schema/attendance.ts:62-65`). Cuenta de "anotados": `liveCountsByEncuentro` (`queries.ts:94-135`) cuenta los vivos de HOY, no los del momento en que empezó; para un pasado, "anotados al empezar" = `asiste` actual (las bajas posteriores a la fecha no existen porque `leave` se bloquea al empezar **[I, verificar `signup-service.ts` L470+]**). Sin cancelados, ventana de 30 días, hasta 5 (UI-SPEC).

**Reservables a más de 31 días no traen caras** (`MEMBER_LIST_MAX_DAYS_AHEAD`, `rules.ts`, `member-read-service.ts:688-694`): ya está resuelto adentro de `loadFaces`; si la lista hace un `buildView` por lote, conservar esa rama.

---

### 6. API: tarea del lunes + notificación push

**Analogs, de más a menos cercano:**
1. `el-templo-api/src/modules/encuentros/push.ts` — paso del tick con reclamo idempotente, lote de audiencia, `loadPushFilters` (opt-outs por categoría y dueños de token en 2 consultas, L124-148), `reachable` (L171), `insertRows` por tandas de 500 (L178-200).
2. `el-templo-api/src/jobs/notification-cron.ts:488-540` `runWeeklySummaryForTenantTz` + `:1079-1118` (un cron por zona distinta de sede: `getDistinctBranchTimezones` L187) + `:103-117` `BATCH_PUSH_LOCAL_TIME = "10:00"` y `batchPushDeliveryAt(tz, now)` (la hora de envío "10:00 de la sede").
3. `el-templo-api/src/modules/aura/gift-push.ts` — `queueAdHocNotification` con `category`, `route`, `inboxKind`, `inboxRefId` y `keepInInboxWhenMuted`.

**Cómo se registra:** el paso va en `runNotificationQueueTickForTenant` (`notification-cron.ts:662-704`), con el mismo bloque `try/catch` que contiene el error para no frenar la cola:
```ts
try {
  const encuentroPushes = await queueDueEncuentroPushes(db, ctx, log);
  ...
} catch (err: unknown) {
  const message = err instanceof Error ? err.message : "Unknown error";
  log.error({ tenantId, err: message }, "Encuentro push step failed");
}
```
Nada que registrar en `index.ts` (el tick ya está). Si el planificador prefiere un `cron.schedule` propio, el molde es `jobs/weekly-board-close.ts` (barrido con `forEachActiveTenant(db, log, "nombre", async (ctx) => ...)`, `runX(db, now)` exportado para tests, `startXJob(db)` en `index.ts:61-73`), y se dispara CON-04 (hallazgo 7).

**Cómo resuelve la hora por país/zona:** en el tick, cada alumno tiene la zona de SU sede (`branches.timezone`). La condición "es lunes ≥ 10:00 local y todavía no se avisó esta semana" se evalúa por zona distinta: `todayInTz(tz, now)`, `dowInTz(tz, now)` (`date-utils.ts:163`), y `buildClassDateTime(todayLocal, "10:00", tz)` para el instante (mismo cálculo que `batchPushDeliveryAt`). Agrupar candidatos por zona (como `getDistinctBranchTimezones`, `notification-cron.ts:187-199`, que ya filtra sedes activas y no virtuales) evita evaluar la zona por fila.

**Cómo evita duplicados (hay tres caminos, el planificador elige):**
- **(a) Marca por alumno y semana sin tabla nueva [I]:** antes de encolar, buscar en `pending_notifications` y en `member_notifications` si ya existe una fila del `inbox_kind` del aviso con `inbox_ref_id = <YYYYMMDD del lunes de la semana cerrada>`. La clave de bandeja ya es por referencia: `a:<inboxKind>:<inboxRefId>` y hay unique `(tenant_id, user_id, dedupe_key)` (`schema/member-notifications.ts:71-75`, `inbox-rules.ts:117-119`). Funciona si `inboxRefId` es un entero (el lunes como `20261123`, mismo estilo que `reference_id = YYYYMMDD` de `day-cap.ts:23-24`). Límite: la bandeja solo se escribe al ENVIAR o si el alumno no tiene token; entre el encolado y el envío hay una ventana de segundos donde el tick siguiente (5 min) todavía no la ve. `pending_notifications` cubre esa ventana (tiene `inbox_ref_id`).
- **(b) Reclamo con UPDATE condicional** (el de `encuentros/push.ts:6-24` y `novedades-push.ts:15-25`): exige una fila donde marcar. No hay entidad "semana cerrada". Requeriría tabla nueva (→ los 5 conteos de tablas gym-owned).
- **(c) Columna en `member_profiles`** (`olimpo_notified_week`): barato, pero es estado de una feature en una tabla de perfil.
- **Trampa de `affectedRows` (mysql2 FOUND_ROWS) en (b) y (c):** con el flag por defecto, `affectedRows` cuenta filas ENCONTRADAS. El `UPDATE ... WHERE marca IS NULL` de `push.ts` es correcto justamente porque la condición va en el WHERE (`stretch-push.ts:25-28` lo explica). Un `INSERT ... ON DUPLICATE KEY UPDATE` sin cambios devuelve 1 (`shared/affected-rows.ts`).

**Plantillas y a dónde lleva:**
- Texto: sumar un objeto `OLIMPO_NOTICE_COPY` junto a `ENCUENTRO_NOTICE_COPY` (`notifications/types.ts:376+`, función que recibe strings ya formateados y devuelve `{ title, body }`). Los textos son [BORRADOR] del UI-SPEC; sin nombres de otros alumnos, sin "ranking". Género: el mismo texto en `title/titleFemale` y `body/bodyFemale` (UI-SPEC Pantalla 6). Los envíos ad-hoc no usan plantilla de la tabla (`templateKey`): llevan `title/body` directos, así que `titleFemale` no se aplica solo; pasar el mismo texto.
- Envío: `NotificationService.queueAdHocNotification({ userId, title, body, category, destination, routeOverride, inboxKind, inboxRefId }, ctx)` (`notifications/service.ts:~540-640`; el ejemplo vivo es `encuentros/notices.ts:48-70`).
- Destino para que la app vieja no caiga a un 404 (hallazgo 8), copiado de `encuentros/notices.ts:25-29`:
```ts
export const ENCUENTRO_DESTINATION: Destination = {
  type: "app_section", section: "mi_templo", whatsappText: null,
};
// + routeOverride: "/agora?semana=pasada&sedes=todas"
```
- **Categoría:** "entre las que ya existen" (UI-SPEC). Las siete son `entrenamiento`, `programas`, `motivacion`, `anuncios`, `planes`, `referidos`, `regalos_aura` (`notifications/types.ts:6-14`). **No sumar una categoría: es un ENUM de MySQL y `test/migrations/0352-notification-category-regalos-aura.test.ts:70` afirma que el último valor es `regalos_aura`.** `regalos_aura` (con `keepInInboxWhenMuted`) tiene su propio interruptor en Perfil, `motivacion` es la más cercana en sentido. Decisión del planificador.
- Cómo se abre al tocar: `boot/push-notifications.ts` `resolveTapRoute` (sección 15).

**Gates de un job nuevo:** CON-04 (`con-04-crons-per-tenant.test.ts`, `JOBS_ESPERADOS` y los textos "N jobs") **solo** si es un archivo en `src/jobs/`; el cuerpo debe envolverse en `forEachActiveTenant` (de `modules/shared/tenant`) o ir a `JOBS_EXENTOS` con motivo. CON-06 lint en cualquier caso (tenantWhere en cada consulta). Un paso dentro del tick no dispara CON-04 pero sí CON-06.

**Quién recibe:** `role = 'member'`, que aparezca en el Olimpo (el helper de la sección 3: nunca ocultos ni menores), puesto 1-10 de "Aura de la semana" de la lista general del país de la semana que terminó (calcular "semana pasada" con el mismo servicio que usa la pantalla, para que aviso y pantalla no discrepen), tiene token (`reachable`) y no apagó la categoría.

---

### 7. API: punto de aviso de Ágora ("visto")

**Analogs (tres, de más a menos cercano):**
1. `member_profiles.community_notice_seen_at` + `markCommunityNoticeSeen` (`scheduling/community-service.ts:505-520`) — upsert por usuario sobre `member_profiles` (un socio freemium puede no tener fila).
2. `subscriptions.member_seen_at` + `POST /me/plan-summary/seen` (`subscriptions/member-routes.ts:293-306`, `subscriptions/service.ts:1820-1836`) — el patrón "entrar a la pantalla apaga la pelotita".
3. `inbox-routes.ts` `GET unread-count` — contador liviano que el layout pide al iniciar sesión.

El 1 es el más parecido: columna nueva `member_profiles.agora_seen_at TIMESTAMP NULL`, modelo de la migración en `0347_member_profiles_community.sql:19` (`ADD COLUMN community_notice_seen_at TIMESTAMP NULL`). Diferencia clave: la marca de "aviso visto" no se pisa (`COALESCE`); la de Ágora **se renueva en cada entrada**. Forma:
```ts
await db.insert(schema.memberProfiles)
  .values(tenantValues(ctx, { userId, agoraSeenAt: now }))
  .onDuplicateKeyUpdate({ set: { agoraSeenAt: now } });
```
Redondear `now` al segundo como en `markCommunityNoticeSeen` (`Math.round(Date.now()/1000)*1000`, TIMESTAMP no guarda fracción y MySQL redondea): si no, comparar `created_at > agora_seen_at` falla por un segundo.

**"Nuevo" = publicado después de `agora_seen_at`**: el momento de publicación de un grupo es `encuentro_grupos.created_at` (los avisos de publicación se reclaman por `publish_push_queued_at`, `schema/encuentros.ts:42`). **[I]** Usar `encuentro_grupos.created_at`, no `encuentros.created_at` (una fecha sumada después a un grupo creado antes, `POST /:id/dates`, es "una fecha más" y no necesariamente un encuentro nuevo; decisión del planificador). Excluir cancelados, empezados y aquellos donde el alumno ya tiene inscripción viva o reserva (UI-SPEC Pantalla 5; las reglas ya están en `getNext`).

**Una sola fuente (UI-SPEC):** el punto del botón y los "Nuevo" de las tarjetas salen del mismo dato: que la lista de próximos devuelva `isNew` por ítem y `unseenCount` (para el botón, que se consulta sin cargar toda la lista: `GET .../unseen-count`, modelo `inbox-routes.ts`). Marcar visto: `POST /members/encuentros/seen` (sin cuerpo; `userId` del token), modelo `plan-summary/seen`. Las tres rutas se suman al manifiesto (hallazgo/gate de la sección 1).

---

### 8. API: tests de integración análogos

Todos viven en `el-templo-api/test/`. Corren contra MySQL real; en local **no se corren** (memoria `feedback_tests_run_in_ci_not_local`): typecheck sí.

| Qué probar | Archivo a copiar | Qué tomar |
|---|---|---|
| Ruta del alumno de encuentros, 404 indistinguible, otro gimnasio | `test/encuentros/member-read.test.ts` (L190, 629-648 usan `scopeBranchIds`: se reescriben a país) | `createTestApp`, `get(token, path)`, `seedEncuentro`, segundo gimnasio con `seedSecondTenant` / `limpiarSegundoGimnasio` |
| Alumnos de dos países | `test/encuentros/consent-country.test.ts:24-140` | Sede ES creada en el `beforeAll` (`code: "T2191-04-ES"`, `country: "ES"`), borrada en `afterAll`; `acceptedMember(branchId)` guarda las tres partes + `communityConsent: "acepto"` + `communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION` |
| Paso del tick con "ahora" inyectado | `test/encuentros/push.test.ts:1-80` | `process.env.DRY_RUN = "true"` arriba, `at(date, time) = buildClassDateTime(date, time, tz)`, `tick(now, ctx)`, `giveToken` y dos ticks no duplican. Modelo del test del lunes |
| Barrido de job y aislamiento por gimnasio | `test/jobs/weekly-board-close.test.ts:1-60` | "Sin fake timers: cada `now` sale de `instantAtAr(fecha, 'HH:MM')`"; simular un lunes futuro es válido |
| Sembrar Aura y sumar | `test/aura/earned-aura.test.ts:1-60`, `test/aura/_gift-fixtures.ts` | `auraTransactions` con `tenantValues`, `AuraService`, `AURA_AMOUNTS` |
| Un alumno oculto no aparece en NINGUNA lista | `test/scheduling/consent-exposure.test.ts:1-70` | Cinco personas por fábrica (acepto, noAcepto, sinRespuesta, previa, menor); `FORBIDDEN_KEYS`; caso (f) España. **Sumar el Olimpo y la lista de encuentros a este archivo o crear su hermano** |
| Reglas puras con tabla de casos | `test/aura/gift-eligibility.test.ts`, `test/notifications/stretch-push-timing.test.ts` | Para el ranking con empates ("como en el deporte") y el corte en 10 |
| Migración de columna/índice | `test/migrations/0365-aura-source-encuentro.test.ts`, `0363-member-profiles-community-parts.test.ts` | Consulta a `INFORMATION_SCHEMA`; afirmar "incluye", nunca "termina en" |
| Manifiesto / gates | `test/tenancy/iso-01-manifiesto.test.ts` | Ver sección 1 |

**Sin hardcodear ids ni fechas (reglas del repo, verificadas en `_fixtures.ts:1-9` y la memoria):**
- Alumnos por fábrica (`seedActiveMember`, `seedMemberWithPlan`, `createTestMember`); un alumno de `registerUser` NO queda `activo` (L9-12).
- Fechas siempre relativas al día local de la sede: `todayInTz(tz)` / `localToday(tz)` (`_fixtures.ts:67-70`), nunca `new Date().toISOString().split("T")[0]` (trampa UTC vs hora de sede, memoria `reference_test_shifts_utc_vs_tz_sede.md`; rompe solo entre 21:00 y 24:00 AR).
- El Olimpo depende de "hoy": una semana hay que armarla con `giftWeekRange(todayInTz(tz)).start` y `addDays`, y los `created_at` del ledger se escriben con un `Date` armado con `buildClassDateTime(dia, "12:00", tz)`. Sin fechas fijas (`reference_test_arpu_dependiente_del_calendario.md`). Un test que afirma "lunes con la semana vacía" no puede depender de qué día corre el CI: inyectar `now`.
- Un alumno de test no tiene `communityOlimpo` ni consentimiento: sin respuesta y de Argentina queda visible por defecto; en España queda oculto (L555 de `consent-exposure.test.ts`).

---

### 9. App: `modules/agora/`, registro y archivo de textos

**Analogs:** `el-templo-app/src/modules/agora/{index,routes}.ts` (ya existen y quedan), `modules/plan/{routes,index}.ts` (mismo registro), `constants/oraculo-copy.ts` + `constants/__tests__/oraculo-copy.test.ts`.

Registro actual (`modules/agora/routes.ts`, completo): ruta `agora` con `path: 'agora'` **sin barra inicial** (cuelga del layout `/`), `meta: { requiresAuth: true }`; `index.ts` exporta `manifest` y `registerModule(router)` con `router.addRoute('layout', route)`; `boot/modules.ts` lo llama (`registerAgora(router)`, lo afirma `agora-module.test.ts`). **No cambian.** Lo que cambia:
- `AgoraPage.vue` se reescribe (hoy es la provisoria, sin lógica). El comentario de `modules/agora/index.ts:7` ("módulo provisorio") se actualiza.
- **Borrar `AGORA_PLACEHOLDER_COPY` de `constants/oraculo-copy.ts` (L36-39)** y reescribir el bloque "pantalla provisoria" de `modules/agora/__tests__/agora-module.test.ts` (L65-100: prohíbe `<button`, `@click`, `NoveltyDot`, `Store`, `fetch` en la página, y importa `AGORA_PLACEHOLDER_COPY` en L3). Los tests de ruta (L36-62) y de registro (L103-109) siguen válidos. `AGORA_TAB_LABEL` se queda en `oraculo-copy.ts` (la usan la barra y sus tests, UI-SPEC L101).
- Rutas internas con parámetros (`?semana=&sedes=`): ver sección 15.

**Archivo de textos nuevo `constants/agora-copy.ts`.** Copiar la forma de `oraculo-copy.ts`: constantes `as const` agrupadas por objeto (`PLAN_CARD_COPY`, `ORACULO_DOT_LABELS`), encabezado que lista los [BORRADOR], funciones para los textos con número (`upcomingCount(n)`, `moreTied(n, aura)`, `pastCount(kind, n)`).

**Test que exige que cada constante se use** (`constants/__tests__/oraculo-copy.test.ts:46-80`): lee todo `src/` (excepto tests y el propio archivo), arma un texto grande y, para cada export:
```ts
for (const [name, value] of Object.entries(copy)) {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      it(`${name}.${key} se usa en la app`, () => {
        expect(usage.includes(`${name}.${key}`), `${name}.${key} sin uso`).toBe(true)
```
Consecuencias para `agora-copy.ts` **[V]**: (1) una clave de objeto se considera usada solo si aparece literalmente como `NOMBRE.clave` en un `.vue` o `.ts` de `src/`: cada sub-objeto con `gate.oculto.title` cuenta como usado por `gate.oculto`? No: se recorre solo el PRIMER nivel (`Object.keys(value)`), así que `GATE_COPY.oculto` debe aparecer como `GATE_COPY.oculto` en el código; (2) un export de función (`upcomingCount`) se evalúa por `usage.includes(name)`; (3) un texto que nadie dibuja se borra, no se deja de adorno. Copiar el test (recorrido de textos + vocabulario `/ranking/i` + "nada sin usar") con `agora-copy` y agregar a la lista de prohibidos lo que dice el UI-SPEC ("ranking").

Textos que no se duplican: la tarjeta sigue en `encuentros-copy.ts` (`ENCUENTROS_COPY.retry` L67 = "Reintentar"; `kicker` L11 = "Próximo encuentro" que en Ágora se reemplaza por la distancia).

---

### 10. App: tarjeta, vistas y acciones de encuentros

**Archivos y qué hay que extender (todos leídos):**

- **`modules/progression/components/EncuentroCard.vue`** — presentacional, props `encuentro`, `kicker`, `now`, `busy`; eventos `open`, `attend(waitlist)`, `reserve`. Cabecera hoy (L21-28): rótulo `kicker` a la izquierda y a la derecha `datesCountLabel(groupSize)` si `groupSize >= 2` o la distancia. Sumar dos props opcionales con valor por defecto (`context: 'mi-templo' | 'agora' = 'mi-templo'`, `isNew = false`): con `agora`, el rótulo ES la distancia (`relativeFutureLabel(date, now, timezone)` pasada por la página en `kicker`), no se dibuja la parte derecha (ni "N fechas" ni la distancia) y `isNew` suma `<NoveltyDot />` + la palabra "Nuevo" con `aria-hidden`. **Ajuste del orquestador (UI-SPEC L17): no se implementa la etiqueta "+N ✦"**; el Aura de fondo la pone la 220.1 en la zona del botón y la tarjeta la hereda. Por eso **esta fase no puede dejar el CSS de la tarjeta "listo" antes de que la 220.1 toque el mismo archivo: es conflicto seguro**. Coordinar el orden de ejecución (la 220.1 va antes) y rebasar.
  - `align-items: stretch` y raíz `display: flex; flex-direction: column` (UI-SPEC L378): hoy `.enc-card` no es flex; agregar sin cambiar nada a la vista en Mi Templo.
  - Tarjetas de Ágora y Mi Templo: el esqueleto de Mi Templo reserva `ENCUENTRO_SKELETON_PX` (L253 de `MiTemplo.vue`: borde 2 + 28 + 100 + 64). Reusar la constante, no recalcular.
- **`utils/encuentro-view.ts`** (todas puras): `encuentroCtaState` (L52-64), `goingCounter`, `cardFaceCount`, `relativeFutureLabel(date, now, tz)` (L211-218; "hoy", "mañana", "en N días", desde 14 días "en N semanas"), `auraPill` (L286-293), `longDateEs`. La lista de pasados usa `longDateEs`. Test en `utils/__tests__/encuentro-view.test.ts` (tabla de casos con `encuentro()` fábrica).
- **`composables/useEncuentroActions.ts`** — `attend`, `leave`, `goToReservas`, `openEncuentro`, `busyId`, `cleanup()`. **Problema [V]:** en el caso `ENCUENTRO_LLENO` hace `await store.load()` (L56) que recarga solo `next` de Mi Templo. En Ágora el cupo lleno tiene que refrescar la lista (UI-SPEC hallazgo 8). No cambiar el comportamiento de Mi Templo: que el store exponga una operación `refreshAfterAction(id)` y que el composable la llame.
- **`stores/useEncuentrosStore.ts`** — hoy guarda `next` + `loading/loaded/lastLoadOk`, con `generation`, `load()`, `refreshNext()`, `attend()`, `leave()`, `reset()`, `cleanup()`. `attend`/`leave` (L100-110) refrescan solo si `next.value?.id === id`. Para la lista: guardar `upcoming: Ref<UpcomingItem[]>` y, tras `attend`/`leave`, pedir `loadDetail(id)` (`GET /members/encuentros/:id`, L88-91, ya existe) y **reemplazar ESE ítem en su lugar** conservando su `isNew` (UI-SPEC L394: "la fila no se reordena ni vuelve al principio"). No recargar toda la lista. Dónde poner `upcoming`/`past`: decisión del plan: el UI-SPEC pide "Store de Ágora (Pinia con setup)", que además guarda las tablas del Olimpo; **recomiendo** `useAgoraStore` con `upcoming/past/olimpo` y que `useEncuentrosStore` solo exponga `patchUpcoming(item)` o que `attend/leave` emitan al otro store, para no duplicar `errorCodeOf`/`errorStatusOf` (L16-37, ya exportados).
- **`pages/EncuentroPage.vue`** (ruta `encuentros/:id`, `router/routes.ts:102`) — usa `store.loadDetail`, `store.getAttendees`, `actions.attend/leave/goToReservas`, `actions.cleanup()` (L578). **No se toca** (UI-SPEC "Qué NO cambia"); su "Volver" es `router.back()` y vuelve a Ágora sola.
- **`types/encuentros.ts`** — espejo de `encuentros/schemas.ts`: sumar `UpcomingEncuentroItem` (`encuentro` + `isNew`), `PastEncuentro`, y los tipos del Olimpo. Los tipos tienen que coincidir con los `strictObject` del API.

**Fila deslizable (scroll-snap) y "Nuevo":** CSS puro, sin medir layout (regla de medidas, UI-SPEC L36; trampa de WebKit en "Trampas"). El "Nuevo" persiste mientras se está en Ágora: la página guarda `isNew` del primer `load` y no lo vuelve a leer del servidor tras marcar visto.

---

### 11. App: lista de personas (foto, nombre, inicial)

**Analogs:** `components/MemberAvatar.vue` (props `size: 28|32|40|52|56|64|120|160`, `url`, `firstName`, `lastInitial`, `ring`, `badge`; imagen `alt=""`, iniciales sobre degradé), `utils/attendees-view.ts` (`attendeeName`, `attendeeAriaLabel`), `components/AttendeesSheet.vue:124-176` (lista con `role="list"` y un `aria-label` por celda).

- Nombre (de `attendees-view.ts:22-27`, **copiar la función, no reescribirla**): `isMe` → "Vos"; con inicial "Sofía M."; sin inicial solo el nombre. UI-SPEC: se reutiliza tal cual.
- Etiqueta para lector (L29-32): `attendeeAriaLabel` da "Sofía M., 320 de Aura". La fila del Olimpo necesita otra ("Puesto 2, compartido: Sofía R., 40 de Aura"): armarla en `olimpo-view.ts` pasando por `attendeeName` para el nombre.
- Tamaño 40 existe (UI-SPEC lo confirma; el 36 del sketch no). `formatAura` en `utils/aura-format.ts:47`.
- Hoja "Quiénes van" (`AttendeesSheet.vue`) **no se toca**; Tocar a alguien en el Olimpo no hace nada en esta fase (CONTEXT, Discretion).
- Rol de lista: `<ul role="list">` con `<li>` (no `<ol>`, porque los puestos se repiten y saltan, UI-SPEC L805) y `aria-hidden` en lo visible con `aria-label` en el `<li>`, igual que `ash__grid`.

---

### 12. App: barra de abajo, `nav-tabs.ts`, `NoveltyDot`, `MainLayout`

**Analogs:** `utils/nav-tabs.ts` completo (leído), `components/NoveltyDot.vue`, `layouts/MainLayout.vue:565-600`, `layouts/__tests__/main-layout-source.test.ts` (red de seguridad del layout).

`navTabDot` hoy (el caso a cambiar):
```ts
case 'agora':
case 'entrenar':
case 'reservas':
  return null
```
Cambios **[V sobre el código; diseño [I]]**:
1. `NavTabsInput` (L~125) suma el dato de Ágora (por ejemplo `agoraUnseen: number`). **El tipo es requerido: rompe el `baseInput()` de `nav-tabs.test.ts` y toda llamada a `buildNavTabs`** (solo `MainLayout.vue:585` y los tests): actualizar los dos en el mismo commit o `vue-tsc` marca error nuevo.
2. `case 'agora'`: `{ label: agoraDotLabel(n) }` si `n > 0` **y** el alumno no está dentro de Ágora (`!pathIsUnder(input.path, AGORA_PATH)`, mismo patrón que `plan && !pathIsUnder(input.path, PLANES_PATH)` en el caso `oraculo`). Sacar `'agora'` del `case` que devuelve `null`.
3. Los tests que afirman "Ágora nunca lleva punto" cambian: `utils/__tests__/nav-tabs.test.ts:270` (`it.each(['agora','entrenar','reservas'])('%s nunca lleva punto (D-16)')`) y el comentario de cabecera D-16 de `nav-tabs.ts:12` ("Ágora, Entrenar y Reservas nunca llevan punto" → 220 D-16 cambia con 221 D-24).
4. La página `/encuentros/:id` marca Ágora (Propuesta 15): `match: [AGORA_PATH]` → `match: [AGORA_PATH, '/encuentros']` en la entrada `agora` de `NAV_TABS` (L~66-72). `isNavTabActive` compara por segmento (`pathIsUnder`, `/encuentrosXYZ` no cuelga). Tests en `nav-tabs.test.ts:126-127` (tabla `['/agora','agora']`, `['/agora/olimpo','agora']`): sumar `['/encuentros/5','agora']`. **Ojo con la regla del punto "estando en Ágora no se dibuja"**: decidir si `/encuentros/5` también lo apaga.
5. Texto accesible del punto: constante nueva (`dotLabel(n)` del UI-SPEC) en `agora-copy.ts` o junto a `ORACULO_DOT_LABELS`; `NoveltyDot` ya incluye la palabra "Novedad" para lector (`ORACULO_DOT_LABELS.card`).

**Cómo arma `MainLayout` los avisos** (L573-591): `oraculoNoticesNow = computed(() => oraculoNotices({... hasUnseenPlanUpdate: userStore.planStatus?.hasUnseenPlanUpdate ...}))` y `navTabs = computed(() => buildNavTabs({ notices, path: route.path, evaluationEligible }))`. Sumar `agoraUnseen: agoraStore.unseenCount`. El conteo se pide al iniciar sesión en el mismo `watch` de `isAuthenticated` (L314-352), como `void inboxStore.refreshCount()` (L330, "fail-open: nunca lanza"; molde de `useNotificationsInboxStore.refreshCount()`: conserva el último número si falla y descarta respuestas viejas con `generation`), y se limpia en la rama `else` con `agoraStore.reset()` junto a `encuentrosStore.reset()` (L341) y `planSummaryStore.reset()`.

**Espera al consentimiento:** el pedido del conteo es "una acción automática" de la app: copiar `watch(() => consentStore.gate, ...)` (L367) y esperar `gate === 'clear'` antes de pedir el conteo o de marcar visto (220 D-04). Marcar "visto" también espera a que la lista haya cargado bien (UI-SPEC Pantalla 5: "Si la carga falla, no se marca nada").

**`main-layout-source.test.ts`** exige, entre otras cosas, que los `<span v-if="tab.dot">` lleven `:aria-label="tab.dot.label"` y `tab-dot` (L30, 68-69) y que `.tab-dot` use el mixin (L224-228): cualquier edición al layout tiene que seguir pasándolo. SCSS: `220-scss-check.cjs` (sección Trampas).

---

### 13. App: store compartido, esqueletos y errores con reintento

**Analog principal:** `stores/usePlanSummaryStore.ts` (220), copiado entero como forma:
```ts
const result = await store.load()   // 'ok' | 'error' | 'stale'
```
- `load()` devuelve un resultado discriminado (`PlanSummaryLoadResult`), **comparte el pedido en vuelo** (`inFlight`; un segundo `load()` mientras corre el primero recibe la misma promesa) y, una vez terminado, el siguiente pide de nuevo.
- `generation` se incrementa en `reset()`; `finally` compara `mine === generation` (lección del plan 01 de la 220: "el `finally` que limpia estado tiene que comparar `generation` o la identidad de la promesa").
- Falla con dato previo: lo conserva y deja `lastLoadOk = false`.
- NO loguea (cada pantalla decide) y no marca "visto" desde el store.
- `reset()` desde el `watch` de `isAuthenticated` del layout.

**Lo que NO tiene análogo:** caché por combinación `(tabla, sede, semana)`. La app no debe cachear de forma que muestre datos de otra combinación; recomiendo `Map<string, entry>` con clave `${tabla}|${sede}|${semana}`, cada entrada con su `loading/ok/data` y su propio `inFlight`; al cambiar de control se pide si no hay dato fresco. No hay animación de transición (UI-SPEC). Cada cambio de control anuncia con `role="status"` solo para lector.

**Esqueletos sin animación:** `components/CardSkeleton.vue` ya fija `animation="none"` en el `q-skeleton` (verificado, L~14) y tiene `inline` + `width` para riel horizontal; props `height`, `radius`, `label`, `dark`. Úsese para la fila de encuentros (`:inline="true" :width=...`). Para la lista del Olimpo, mismo componente en su alto final (el alto fijo evita saltos).

**Error con "Reintentar":** patrón de `PlanesPage.vue:17-24` y `modules/plan/utils/planes-view.ts` (`resolvePlanesView`, pura: unifica cargando/ok/error/reintentando). `ENCUENTROS_COPY.retry` ya existe. `role="alert"` para el error, `role="status"` + `aria-busy="true"` en el esqueleto (UI-SPEC L810-811). Copiar de `OraculoPlanCard.vue:20-36` la forma "tarjeta de error con kicker + título + texto + botón".

**Reloj:** la página necesita un `now` reactivo para `relativeFutureLabel`; Mi Templo usa `todayBookingStore.now` (`MiTemplo.vue:49`) y el layout ya llama `todayBookingStore.startClock()` (`MainLayout.vue:~329`). Reusarlo, no crear otro `setInterval`.

**Composables:** exponen `cleanup()` y NO usan `onUnmounted` adentro (CLAUDE.md). La página llama `cleanup()` en su `onBeforeUnmount`, como `EncuentroPage.vue:578`.

---

### 14. App: tests

**Patrones y dónde viven** (todos verificados; vitest en `node`, sin `@vue/test-utils`, sin plugin de Vue: **un `.vue` no se importa desde un test**):

| Tipo | Análogo | Dónde va el nuevo |
|---|---|---|
| Test de fuente de un `.vue` (lee el archivo como texto, parte `<template>`/`<script>`/`<style>`, colapsa espacios, quita comentarios) | `modules/plan/components/__tests__/oraculo-plan-card-source.test.ts:1-60` (helpers `read`, `stripHtmlComments`, `stripCodeComments`, `split`, `openingTag`, `buttonAfter`); `modules/anatomy/pages/__tests__/oraculo-home-source.test.ts`; `layouts/__tests__/main-layout-source.test.ts` | `modules/agora/components/__tests__/*-source.test.ts` y `modules/agora/__tests__/agora-page-source.test.ts` |
| Lógica pura con tabla de casos | `utils/__tests__/encuentro-view.test.ts` (fábrica `encuentro()`, `it.each`) y `utils/__tests__/nav-tabs.test.ts` (`baseInput(over)`) | `utils/__tests__/olimpo-view.test.ts` |
| Store con `api` mockeada | `stores/__tests__/encuentros-store.test.ts:1-70` y `plan-summary-store.test.ts:1-50` | `stores/__tests__/agora-store.test.ts` |
| Textos | `constants/__tests__/oraculo-copy.test.ts` | `constants/__tests__/agora-copy.test.ts` |
| Deep link con query | `utils/__tests__/reservas-deep-link.test.ts` | `utils/__tests__/agora-deep-link.test.ts` |
| `resolveTapRoute` | `boot/__tests__/push-destination.test.ts` (L50-100) y `push-tap.test.ts:24` | los mismos, con casos de `/agora?...` |

**Mocks** (de `encuentros-store.test.ts:5-13` y `plan-summary-store.test.ts:4-7`):
```ts
const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))
vi.mock('src/utils/logger', () => ({ createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }) }))
vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
```
`setActivePinia(createPinia())` en `beforeEach`; `deferred<T>()` para respuestas en vuelo (carreras de `generation`); router falso `{ push: vi.fn() } as unknown as Router`.

**Mutación honesta:** las lecciones de la 220 piden revertir restaurando desde una copia guardada ANTES de mutar (no `git checkout`) y mutar con una edición mínima por texto (`.planning/phases/220-barra-de-abajo-oraculo/220-EJECUTORES.md`, "Lecciones", planes 02, 03, 05).

**Typecheck y lint (comandos exactos de `220-EJECUTORES.md:76-100`):**
- App `vue-tsc`: `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 | grep -E "error TS[0-9]+" | sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' | sort | uniq -c`. Compara contra `.planning/phases/220-barra-de-abajo-oraculo/220-TYPECHECK-BASELINE.md` (por archivo + código, no por línea). La CI NO typechequea la app ni el admin.
- SCSS: `NODE_PATH=$PWD/node_modules node ../.planning/phases/220-barra-de-abajo-oraculo/220-scss-check.cjs <archivos .vue>` desde `el-templo-app/`. Obligatorio en cada `.vue` con estilos: nadie más compila el SCSS.

---

### 15. App: deep link desde una notificación hacia una pantalla con parámetros

**Analogs:** `boot/push-notifications.ts:15,31-56` (`resolveTapRoute`), `utils/reservas-deep-link.ts` (`parseReservasDeepLink`) y su uso en `pages/ReservasPage.vue:2560-2564`.

`resolveTapRoute` hoy (L15 y L39-41): un regex fijo antes del destino de sección.
```ts
const ENCUENTRO_ROUTE_RE = /^\/encuentros\/\d+$/
...
if (typeof data.route === 'string' && ENCUENTRO_ROUTE_RE.test(data.route)) {
  return data.route
}
```
Sumar un segundo regex **exacto** para Ágora (T-219-45: "sin `..`, sin query, sin barra final" en el caso de encuentros; para Ágora hay query): por ejemplo `^/agora(\?semana=(pasada|esta)&sedes=todas)?$` o validar con una función pura que no deje pasar nada fuera de las claves y valores conocidos. Va **antes** del destino de sección, porque el servidor manda `mi_templo` (la app vieja abre Mi Templo y la nueva abre Ágora). `NotificationsPage.vue:282` usa la misma función para los toques en la bandeja.

**Parseo y limpieza al llegar** (UI-SPEC Pantalla 6): copiar `parseReservasDeepLink(query)` (función pura que valida cada campo y devuelve `null` ante cualquier cosa rara; ejemplo del test `reservas-deep-link.test.ts`) y el patrón de ReservasPage:
```ts
const deepLink = parseReservasDeepLink(route.query)
if (Object.keys(route.query).length > 0) void router.replace({ name: 'reservas', query: {} })
```
Para Ágora: `parseAgoraDeepLink(query)` → `{ week: 'pasada' | 'esta', scope: 'todas' | ... } | null`; dejar elegidas "Semana pasada", la tabla `semana` y "Todas las sedes"; `router.replace({ name: AGORA_ROUTE_NAME, query: {} })`; `scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })` con `prefersReducedMotion()` de `utils/reduced-motion.ts` (UI-SPEC L86). Foco al `<h2>` del Olimpo, que necesita `tabindex="-1"`.

**Sin sesión:** `decideTapNavigation` (L~58-66) guarda la ruta pendiente hasta loguearse; la ruta con query se conserva entera. Probar que el regex no la deje pasar rota.

**Apps viejas:** el destino `mi_templo` + `routeOverride` (sección 6) hace que 1.9.x abra Mi Templo; el test `push-destination.test.ts:~62-68` ("un build viejo que no conoce estirar cae al route") es el modelo del caso "app vieja ignora la sección".

---

### 16. Admin: alta de encuentros ("Para quiénes")

**Analog:** el propio paso (`el-templo-admin/src/components/comunidad/wizard/WizardStepQuienes.vue`, leído completo) y `utils/encuentro-wizard.ts`.

**Qué hay hoy [V]:** el paso 5 tiene dos bloques separados por `<hr>`: `NovedadSedesSelector` (con `:allow-global="false"`, L10-14) + el aviso "solo se pueden sumar" en edición (L15-17, `removalBlocked`, `onScopeChange` L74-86), y "Quién puede anotarse" (`q-btn-toggle`, `activos`/`todos`, deshabilitado en edición). Con D-22 queda solo el segundo bloque.

**Tocar, con sus textos (`el-templo-admin/src/constants/encuentros-copy.ts`):**

| Línea | Texto hoy | Va |
|---|---|---|
| 85 | `help: 'Lo ven y se anotan los alumnos de las sedes que marques.'` (y el `question: '¿A quiénes convocás?'` anterior) | "Lo ven los alumnos de todas las sedes de {país}." **[BORRADOR]** |
| 174 | `scopeOnlyAdd` | se borra |
| 198 | `notifyOnPublishHelp: 'Notificación a los alumnos de las sedes convocadas.'` | "…de todas las sedes de {país}." |
| 206 | `onPublish: 'Al publicar, a los alumnos de las sedes convocadas'` | "…de todas las sedes de {país}" |
| 212 | `lastCall: '… a los convocados que no se anotaron'` | "…a quienes no se anotaron" |
| 240 | `summary.missingSedes: 'faltan las sedes'` | se borra |
| 260 | `errors.scope: 'Elegí al menos una sede.'` | se borra |

**Código:** `utils/encuentro-wizard.ts` (`scopeBranchIds` en `WizardForm` L76, `emptyForm` L112, desde el detalle L145, validación del paso 5 L437, cuerpo de alta L518, diff de edición L573-574, `scopeSummary` L698-706 y la frase resumen que usa `joinSpanish(names)`); `EncuentroWizard.vue` (L264 `initialScope`, L434 nombres para el resumen); `types/encuentros.ts` (L46, 73, 96); y el test `utils/__tests__/encuentro-wizard.test.ts` (L58, 87, 203: `stepErrors(filled({ scopeBranchIds: [] }), 5, CTX)`). Con "En otro lugar" suma la pregunta "¿En qué país?" solo si gerencia maneja los dos (Propuesta 22): el paso 4 ("Dónde") ya distingue `placeKind === 'sede' | 'otro'` (L430-433). **El país del que crea** viene de `request.scope.country` en el API (`attachCountryScope`; los owners pueden mandar `?country=AR|ES`, `country-scope.ts` doc de `attachScope`).

**No borrar `NovedadSedesSelector.vue`**: lo siguen usando Novedades y avisos. Rol: `COMUNIDAD_ENCUENTROS_ROLES` (`config/templo-config.ts:237`): `admin_sede` ve la pestaña; el recorte "solo de sus sedes" lo hace `touchesBranches` en el API (sección 5).

---

## Shared Patterns

### Autenticación y alcance (todas las rutas del alumno)
**Fuente:** `el-templo-api/src/modules/encuentros/member-routes.ts:37-41`; `modules/aura/member-routes.ts`. **Aplicar a:** todas las rutas nuevas.
`fastify.authenticate` + `attachCountryScope` en `onRequest`; `assertTenant(request.scope, "<motivo>")` por ruta; `userId` solo de `request.user.userId`.

### Tenancy en cada consulta
**Fuente:** `modules/shared/tenant.ts` (`tenantWhere`, `tenantValues`, `assertTenant`, `forEachActiveTenant`). **Aplicar a:** servicios, helper de visibilidad, paso del tick. `tenantWhere` en el `where` Y en cada `join ... on` (los `leftJoin` de `community-service.ts:126-139` son el molde).

### Visibilidad de personas
**Fuente:** `scheduling/community-visibility.ts` (reglas puras) + `community-consent.ts` (`consentColumns`, `consentFacts`, `getConsentCutoff`). **Aplicar a:** el Olimpo, las caras de la lista de encuentros, la audiencia del push. DP-34: toda lectura de visibilidad esparce `consentColumns` en su `select` y arma la regla con `consentFacts`; el corte se lee UNA vez por lectura (DP-7).

### Respuestas estrictas y sin PII
**Fuente:** `encuentros/schemas.ts:666-773`. **Aplicar a:** todas las respuestas nuevas. `additionalProperties: false`; nada que no esté declarado sale del servidor (T-219-26).

### Errores y logs
API: `request.log` / `app.log` (Pino), nunca `console.*`; jobs con `pino({ name })` (`jobs/weekly-board-close.ts:30`). App: `createLogger('Nombre')` de `src/utils/logger`; `catch (err: unknown)` con `err instanceof Error ? err.message : String(err)`; sin `any` (CLAUDE.md).

### Espera al consentimiento
**Fuente:** `layouts/MainLayout.vue:367-370` (`watch(() => consentStore.gate, ...)`, `gate === 'clear'`). **Aplicar a:** pedir el conteo del punto, marcar "visto", cualquier acción automática de Ágora.

### Un store por dominio con `reset()` al desloguear
**Fuente:** `MainLayout.vue:334-352` (rama `else`). **Aplicar a:** `useAgoraStore`.

### Reglas puras con entrada plana
**Fuente:** `utils/nav-tabs.ts`, `utils/encuentro-view.ts`. **Aplicar a:** `olimpo-view.ts`, `agora-deep-link.ts`. "Regla de una sola regla" (UI-SPEC): la app no calcula puestos, no ordena, no decide el corte ni cuándo empieza la semana; solo dibuja lo que manda el servidor (el número repetido en gris para empatados se decide con un campo que manda el servidor, p. ej. `tied: boolean`, no comparando Auras en la app).

### Paleta y dorado
Cálida sin azul; el dorado es solo para Aura (219 UI-SPEC). Estilos: `@import 'src/css/premium-card';` (y `brand` si usa `$brand-*`). Sedes por su calle.

---

## No Analog Found

| Archivo / pieza | Rol | Flujo | Motivo |
|---|---|---|---|
| Ranking "como en el deporte" (empates, saltos, corte en 10, "y N más") | utilidad pura | transform | No existe ningún ranking con empates en el repo (`grep -i ranking` solo da `sessions/free-blocks-ranking.ts`, que ordena bloques, no personas). Se escribe con tabla de casos; el UI-SPEC trae el ejemplo de empates que lo pone a prueba. El criterio de quién entra de un empate al cortar (D-14b: "quien llegó antes a ese Aura") pide el instante del último movimiento que le dio ese total, o el `MIN(created_at)` del Aura de la semana: **[I]** decidirlo explícitamente (es un dato que hoy ninguna consulta trae) |
| Caché por combinación tabla/sede/semana | store | lectura | Ningún store de la app guarda por clave; la forma es la de `usePlanSummaryStore` repetida por entrada |
| Tooltip alcanzable con teclado y lector (`aria-expanded`, `aria-controls`, `role="status"`) | componente | n/a | No hay un tooltip así en la app. El UI-SPEC lo define (L803-804). Hay que probarlo con test de fuente |
| `tablist` con flechas, `radiogroup` con flechas | componente | n/a | Ningún control del repo maneja flechas de teclado propias; hay `q-btn-toggle` en el admin pero no en la app de alumnos |
| Punto de aviso persistido por usuario con marca de tiempo que se renueva en cada entrada | API + app | CRUD | Hay "visto" de una sola vez (`community_notice_seen_at`) y por fila (`member_seen_at`), no uno que se pisa |
| Test de componente con `mount` | test | n/a | No hay `@vue/test-utils` ni entorno DOM (`vitest.config.ts`: `environment: 'node'`); instalar pide permiso de Franco (memoria `feedback_no_auto_install_deps`) |
| Paso del tick para "una vez por semana por país" sin entidad donde reclamar | job | batch | Los pasos existentes reclaman sobre una fila propia (`publish_push_queued_at`, `push_queued_at`, `push_decision`); no hay fila "semana cerrada" |

---

## Cierre

### (a) Archivos nuevos sugeridos con su análogo

| Archivo | Análogo |
|---|---|
| `el-templo-api/src/modules/aura/olimpo-tables.ts` | `aura/movement-labels.ts`, `aura/day-cap.ts` |
| `el-templo-api/src/modules/aura/olimpo-rank.ts` | `sessions/free-blocks-ranking.ts` (forma) |
| `el-templo-api/src/modules/aura/olimpo-service.ts` | `encuentros/member-read-service.ts` + `encuentros/attendees.ts` |
| `el-templo-api/src/modules/aura/olimpo-routes.ts` | `aura/member-routes.ts` |
| `el-templo-api/src/modules/aura/olimpo-schemas.ts` | `encuentros/schemas.ts:666+` |
| `el-templo-api/src/modules/aura/olimpo-push.ts` | `encuentros/push.ts` + `aura/gift-push.ts` |
| `el-templo-api/src/db/migrations/03xx_*` (país del encuentro; marca "visto" en `member_profiles`; índice de `aura_transactions` si se mide) | `0363_member_profiles_community_parts.sql`, `0347_member_profiles_community.sql`, `0361_bookings_tenant_date_index.sql` |
| `el-templo-api/test/aura/olimpo.test.ts`, `olimpo-rank.test.ts`; `test/encuentros/agora-list.test.ts`, `agora-seen.test.ts`; `test/jobs/olimpo-push.test.ts`; `test/migrations/03xx-*.test.ts` | ver sección 8 |
| `el-templo-app/src/stores/useAgoraStore.ts` (+ `__tests__/agora-store.test.ts`) | `usePlanSummaryStore.ts`, `useEncuentrosStore.ts` |
| `el-templo-app/src/utils/olimpo-view.ts` (+ test) | `utils/encuentro-view.ts` |
| `el-templo-app/src/utils/agora-deep-link.ts` (+ test) | `utils/reservas-deep-link.ts` |
| `el-templo-app/src/constants/agora-copy.ts` (+ test) | `constants/oraculo-copy.ts` |
| `el-templo-app/src/modules/agora/components/AgoraEncuentrosRail.vue`, `AgoraPastEncuentros.vue`, `OlimpoPanel.vue`, `OlimpoPeriodBar.vue`, `OlimpoTables.vue`, `OlimpoScopes.vue`, `OlimpoRuleTip.vue`, `OlimpoBoard.vue`, `OlimpoGate.vue` (+ tests de fuente) | `modules/plan/components/OraculoPlanCard.vue`, `components/AttendeesSheet.vue`, `components/CardSkeleton.vue` |

### (b) Archivos existentes que se modifican

**API:** `modules/aura/module.ts`; `modules/aura/earned.ts` (solo si se reutiliza `toAmount`); `modules/scheduling/community-service.ts` (helper por lotes); `modules/shared/rate-limits.ts`; `modules/encuentros/{member-routes,member-read-service,signup-service,push,admin-service,schemas,queries,errors}.ts` (comentarios de `errors.ts:8`); `db/schema/{encuentros,member-profiles,aura-transactions}.ts`; `jobs/notification-cron.ts` (paso del tick); `modules/notifications/types.ts`; `test/tenant-manifest.ts`; `test/tenancy/iso-01-manifiesto.test.ts` (baseline 624 y título); tests de encuentros que usan `scopeBranchIds` (lista completa en la sección 5), `test/encuentros/_fixtures.ts`, `test/aura/member-aura-movements.test.ts:808`, `test/migrations/0364-encuentros.test.ts` (si se relaja la columna).
**App:** `modules/agora/pages/AgoraPage.vue` (reescritura), `modules/agora/index.ts` (comentario), `modules/agora/__tests__/agora-module.test.ts` (bloque provisorio), `constants/oraculo-copy.ts` (borrar `AGORA_PLACEHOLDER_COPY`), `utils/nav-tabs.ts` (`NavTabsInput`, `navTabDot`, `match` de `agora`, comentario D-16), `utils/__tests__/nav-tabs.test.ts` (L270 y `baseInput`), `layouts/MainLayout.vue` (conteo, reset, `agoraUnseen`) + `layouts/__tests__/main-layout-source.test.ts` si cambia la plantilla, `boot/push-notifications.ts` (regex) + `boot/__tests__/push-destination.test.ts` y `push-tap.test.ts`, `modules/progression/components/EncuentroCard.vue` (dos props y flex), `composables/useEncuentroActions.ts` (L56), `stores/useEncuentrosStore.ts` (lista/refresco por ítem) + `stores/__tests__/encuentros-store.test.ts`, `types/encuentros.ts`, `modules/guia/empeza-aca-content.ts` (Propuesta 21: punto "Ágora" en "Todo en tu bolsillo"; su test de contenido si lo hay).
**Admin:** `components/comunidad/wizard/WizardStepQuienes.vue`, `components/comunidad/EncuentroWizard.vue`, `utils/encuentro-wizard.ts` + `utils/__tests__/encuentro-wizard.test.ts`, `constants/encuentros-copy.ts`, `types/encuentros.ts`, `config/templo-config.ts:233-237` (comentario).

### (c) Trampas del repo que aplican

| Trampa | Cómo toca a esta fase | Dónde está documentada |
|---|---|---|
| **ENUM de MySQL y tests que afirman su último valor** | Si la 220.1 o esta fase agregan un valor a `aura_transactions.source_type` (se evita usando `reference_type`, que es varchar) o a la categoría de notificación. `test/migrations/0352-notification-category-regalos-aura.test.ts:70` afirma que la categoría termina en `regalos_aura`; `0300-wellhub-usuarios.test.ts:61` hace lo mismo con otro enum. `0365-aura-source-encuentro.test.ts` ya usa "incluye". En tests nuevos: "incluye" y orden relativo, nunca "último" | memoria `reference_tests_enum_termina_en.md`; `grep -rn "termina en\|values.length - 1" el-templo-api/test/migrations/` |
| **`mysqlEnum` primer argumento = nombre físico de la columna** | Cualquier enum nuevo en schema | memoria `reference_drizzle_enum_column_name.md` (el schema de `encuentros.ts:34-35` lo comenta) |
| **Columnas Drizzle sin calificar en `.select()` / subqueries correlacionadas** | `activeMemberExists(...)` es un `EXISTS` correlacionado: va en `.where()`, nunca dentro de un `.select()` (lo advierte `community-service.ts:9-11` y `shared/active-member.ts`). `earnedRowsFilter()` también: en `.where()`. `reservableSlotCounts` (`queries.ts`) ya usa un `SUM(CASE WHEN ${vigentSlotBookingCondition()}...)` dentro de un `select` con un solo `FROM`: no replicarlo con JOINs. Con alias de tabla en subquery: literales (`sql.raw("a.col")`) | memoria `reference_drizzle_select_unqualified_columns.md`; diagnóstico: `query.toSQL().sql` |
| **`mysql2` + `affectedRows` (FOUND_ROWS)** | Si el aviso del lunes se reclama con UPDATE: poner la condición en el WHERE; `INSERT ... ON DUPLICATE KEY UPDATE` sin cambios da 1. Helper: `shared/affected-rows.ts` | memoria `reference_mysql2_found_rows.md`; `sessions/stretch-push.ts:25-28` |
| **Tests con fecha fija** | El Olimpo y los pasados dependen de "hoy": ningún `"2026-12-..."` literal, ni meses futuros cercanos con ventanas relativas en el mismo test | memoria `reference_test_arpu_dependiente_del_calendario.md`; `reference_fake_timers_salto_relativo.md` (saltos relativos a `Date.now()`) |
| **UTC contra hora de sede en tests** | Fechas del test con `todayInTz(tz)` de la sede, no `toISOString()`: un test del lunes rompe de noche (21:00-24:00 AR). El push "lunes 10:00" y los límites de semana son justo esa zona de peligro | memoria `reference_test_shifts_utc_vs_tz_sede.md` |
| **WebKit: componentes que miden layout y escriben estado** | Fila deslizable, control de tablas que crece, tooltip, `scrollIntoView` del deep link: nada de `ResizeObserver`/`getBoundingClientRect` que decida estado. Todo CSS (UI-SPEC L36). Si se necesita medir: estado canónico y re-medir solo si cambió la entrada | memoria `reference_webkit_layout_measure_loops.md` |
| **Migraciones: sin `;` en comentarios SQL, a mano, numeración** | La 0361 es el molde. `db:generate` está roto por drift. Numerar tras `git fetch` (hallazgo 6). Datos de prod por migración | `.claude/skills/el-templo-db-migrations/SKILL.md`; memorias `feedback_no_semicolon_in_sql_comments.md`, `feedback_prod_data_via_migrations.md` |
| **Gates de tenancy** | Sección 1 | memoria `reference_gates_tenancy_ruta_job_nueva.md` y `reference_tabla_gym_owned_nueva_cinco_conteos.md` |
| **CI no typechequea app ni admin; nadie compila el SCSS** | `vue-tsc` local contra `220-TYPECHECK-BASELINE.md` y `220-scss-check.cjs` en cada `.vue` con estilos | `220-EJECUTORES.md`; memoria `reference_ci_no_typecheck_frontends.md` |
| **Staging y prod comparten host y MySQL** | Una migración con datos corre contra los dos | memoria `reference_staging_db_same_host.md` |
| **Consultas de solo lectura contra prod** | Si el planificador mide la suma semanal en prod para decidir el índice: `CONVERT_TZ` da nulo y el ancla de semana engaña | memoria `reference_consultas_prod_solo_lectura.md` (requiere OK de Franco para SSH) |
| **Copy: "ranking" prohibido y exports sin uso** | En `agora-copy.ts`, en la respuesta del API (nombres, bajadas y reglas de tablas) y en la notificación | `constants/__tests__/oraculo-copy.test.ts` |
| **Timestamps con precisión de segundos** | `agora_seen_at` y `publicado`: redondear al segundo antes de comparar con `>` | `community-service.ts:511-512` |
| **Rutas bajo prefijos ISO-03** | No usar `/api/notifications/*` ni `/api/members/referrals/*` | sección 1 |
| **Conflicto con la 220.1** | `EncuentroCard.vue`, `useEncuentroActions`/aura del libro y el `reference_type` del punto de quien regala los toca también la 220.1 (va antes) | `220.1-CONTEXT.md` (Integration Points) |

---

## Metadata

**Alcance de búsqueda de análogos:** `el-templo-api/src/{modules/aura,encuentros,scheduling,notifications,shared,sessions,communications,attendance,subscriptions,members},jobs,db/schema,db/migrations`, `el-templo-api/test/{encuentros,aura,scheduling,jobs,notifications,tenancy,migrations,communications}`, `el-templo-app/src/{modules/agora,modules/plan,modules/progression,modules/anatomy,stores,utils,components,composables,constants,boot,layouts,pages,router,types}`, `el-templo-admin/src/{components/comunidad,utils,constants,types,config}`.
**Archivos leídos (completos o por rango):** ~70. Tests de la app contados en el análisis de la 220: 127 + 17.
**Marcado:** lo verificado leyendo está citado con ruta y línea; las decisiones de diseño marcadas **[I]** son propuestas mías.
**Fecha de extracción de patrones:** 2026-12-01.
