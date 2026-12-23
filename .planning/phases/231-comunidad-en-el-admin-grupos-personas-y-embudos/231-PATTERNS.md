# Fase 231: Comunidad en el admin — grupos, personas y embudos - Mapa de patrones

**Mapeado:** 2026-12-22
**Checkout:** `/home/franco/projects/et-comunidad-analiticas` (todas las rutas de abajo son relativas a ese checkout, salvo las de `.docs/` que viven en `/home/franco/projects/el-templo/`)
**Archivos a crear o modificar:** 31 (API 17, admin 9, scripts T-03 5)
**Análogos encontrados:** 29 / 31 (los 2 sin análogo están en "Sin análogo")

Todo lo que sigue sale de leer el código. Donde 231-CONTEXT.md afirma algo que el código no confirma, está en "Diferencias con el contexto": **leerla antes de planificar**, porque dos de esas diferencias cambian el alcance de un plan.

---

## Diferencias con el contexto

| #   | El contexto dice                                                                                   | El código dice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Qué hay que hacer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | D-09: "Lista abierta: por el día en que se abrió, en la zona de la sede"                           | `community_list_opens.session_date` es la **fecha de la clase**, no el día de apertura (`db/schema/community-list-opens.ts:39`, comentario "Fecha local de la clase"). El día de apertura solo existe en `first_opened_at` y `last_opened_at` (TIMESTAMP en UTC). La UNIQUE es `(tenant, user, schedule, session_date)`: una fila por clase, con solo la primera y la última apertura.                                                                                                                                                                             | La quincena de una lista abierta se calcula con `first_opened_at`/`last_opened_at` convertidos al día de la sede (ver sección "Zona horaria"). Una fila abierta en dos días distintos cuenta en los dos extremos y se pierden los días del medio. El planificador tiene que fijar cuál de los dos timestamps vale para "abrió en la quincena" (el análisis usó los dos: `d1`/`d2` en `consultas/base.py:LISTA`). **Nunca** `rangeConditions` sobre el timestamp: compara contra `YYYY-MM-DD` en UTC.         |
| 2   | D-02: "alumnos (no staff, no cuentas borradas)"                                                    | El análisis que dio los números de referencia (949 / 914) usa `users.role='member'` + `deleted_at IS NULL` (`consultas/x_alumnos.sql`, `base.py:AL`). Las cuentas de entrenamiento del equipo son `role='member'` con `membership_kind='staff'` (o el override del usuario): quedan **adentro** de esos 949, y B-6 tiene la fila de plan "bonificada/staff" (`grupos.py:plan`).                                                                                                                                                                                    | Decidir una definición de "staff" y escribirla en el módulo de definiciones. Si es `role<>'member'` los números cuadran con la referencia. Si además se excluye `membership_kind='staff'` (predicado existente: `excludeInternalSubs` en `analytics/especial-exclusion.ts:68-77`, etiqueta efectiva = `COALESCE(users.membership_kind_override, subscriptions.membership_kind)`), los números bajan y el contexto debe actualizarse.                                                                         |
| 3   | Q-02 / sección 7: "su componente 'Cómo se está usando' en `components/comunidad/`"                 | No hay componente propio: es un bloque `<q-card data-test="regalos-usage">` **dentro** de `el-templo-admin/src/components/comunidad/RegalosTab.vue:159-190`, más la ref `weeks` (línea 561), el `import ... GiftWeek` (392), el `weekLabel` (400, sigue usándolo `RegalosPorProfeCard.vue:147`) y `weeks.value = response.weeks` (636).                                                                                                                                                                                                                            | Plan de retiro = editar `RegalosTab.vue`, `useAuraGiftsApi.ts` (`GiftWeek`, `AdminGiftsResponse.weeks`, líneas 33-47) y el schema de respuesta del API. No hay archivo que borrar.                                                                                                                                                                                                                                                                                                                           |
| 4   | "`weeklyGiftUsage` ... su ruta"                                                                    | No tiene ruta propia: `weeks` viaja dentro de `GET /api/admin/aura/gifts` (`aura/gift-admin-routes.ts:186-215`, `Promise.all` con `listAdminGifts`) y es campo `required` del schema de respuesta (`aura/gift-schemas.ts:415-490`). Esa ruta es `templo-module` (templo-gamification), **no** entra en los gates ISO-03 ni en el conteo de analytics.                                                                                                                                                                                                              | Retirar `weeks` del schema (`required: [...]` y `properties`) y del handler. Sacar `weeklyGiftUsage`, `WeeklyGiftUsage`, `GIFT_USAGE_WEEKS` (`gift-admin-queries.ts:63,88-95,250-346`). Quedan huérfanos: `weekStartSql` (`:241`, hoy lo importa también `analytics/community-service.ts:48`, que se retira), `giversPct` en `aura/gift-rules.ts:143` (+ su test `test/unit/aura-gift-rules.test.ts`) y los imports `lte/gte/notInArray/ALL_STAFF_ROLES` si nadie más los usa. Verificar con `tsc --noEmit`. |
| 5   | T-05: "Los componentes de gráfico que usaba la pestaña se sacan si nadie más los usa"              | No hay componentes de gráfico propios: `ComunidadTab.vue` importa `Bar` de `vue-chartjs`, `chart.js` y `COLORS` de `utils/chart-colors` directo (líneas 113-127). Esos tres los usan otros 9 archivos (`AsistenciaTab`, `ConversionTab`, `FinanzasTab`, `FrecuenciaTab`, `MiembrosTab`, `RetencionTab`, `RetencionGestionTab`, `FinanzasAvanzadasTab`, `CampaignFunnel`, `ClassRatingsPanel`).                                                                                                                                                                     | No hay nada que sacar más allá de reescribir `ComunidadTab.vue`. REQ-15 se comprueba con `grep -n "Bar\|chart" ComunidadTab.vue`.                                                                                                                                                                                                                                                                                                                                                                            |
| 6   | L-03: "dueño y admin ven todo"                                                                     | `requireAdminAnalytics` deja pasar `ANALYTICS_ADMIN_ROLES = ["admin","owner","admin_sede"]` (`shared/permissions.ts:157`). El **admin** queda acotado a su país (`request.scope.country` sale de `users.country`); solo el **owner** ve ambos países (y elige con `?country=`). `admin_sede` sin `branchId` y con más de una sede recibe **400 BRANCH_REQUIRED**; con una sola, el preHandler le inyecta su sede en `request.query.branchId` (`shared/branch-access.ts:356-425`). Gestión pasa el onRequest del plugin pero recibe 403 en `requireAdminAnalytics`. | Los tests por rol de REQ-14 tienen que cubrir: owner con/sin `country`, admin (su país), admin_sede (su sede 200, otra sede 403 `BRANCH_OUT_OF_SCOPE`, multi-sede sin sede 400), gestión 403, recepción 403, coach 403, alumno 403, sin token 401.                                                                                                                                                                                                                                                           |
| 7   | D-10: sede de la persona = "donde más asistió en esa quincena" + L-03 "admin_sede ve solo su sede" | El servicio actual acota por `users.branch_id` (`community-service.ts:188-192`). `applyScope` recibe una columna: ahí hay que decidir contra qué se filtra `branchId`. Con D-10 la sede es **derivada** (moda de `attendance.branch_id` en la quincena), no una columna.                                                                                                                                                                                                                                                                                           | El filtro de sede (`filters.branchId`, `country`) se aplica **después** de calcular la sede de cada persona en la quincena, no en el `WHERE` de `users`. Hay que decidir el desempate de la moda (empate de sedes) y escribirlo en el módulo de definiciones; el análisis usó `Counter.most_common(1)` (primera en orden de aparición), que no es reproducible en SQL. Proponer: más asistencias, y a igualdad la de menor `branch_id`.                                                                      |
| 8   | D-11: plataforma por el último arranque con dato; la del token si tiene una sola                   | `member_logins.platform` es `varchar(10)` con `android`/`ios`/`web` o NULL (`db/schema/member-logins.ts:30-32`). El token usa otro enum: `device_tokens.platform` = `android`/`ios` (`db/schema/notifications.ts:38-41`), sin `web`. El `GET /auth/me` solo escribe `member_logins` para `role='member'` (`auth/routes.ts:1110-1125`).                                                                                                                                                                                                                             | La fila "Web" existe en el primer origen y no en el segundo. El análisis ya la nombra (`grupos.py:plataforma` → `Android`/`iPhone`/`Web`/`sin dato`).                                                                                                                                                                                                                                                                                                                                                        |
| 9   | B-5 Aura: "partido por cómo se tomó la asistencia (QR, a mano, Wellhub)"                           | `attendance.attendance_source` tiene **cuatro** valores: `qr`, `manual`, `wellhub`, `wellhub_manual` (`db/schema/attendance.ts:25-30`).                                                                                                                                                                                                                                                                                                                                                                                                                            | Wellhub = `wellhub` + `wellhub_manual`, usar `shared/wellhub-sources.ts` (`isWellhubAttendanceSql`, `notWellhubAttendanceSql`, `WELLHUB_ATTENDANCE_SOURCES`, líneas 29-35 y 67-81): es "la ÚNICA definición", no escribir otra. "A mano" = `manual`.                                                                                                                                                                                                                                                         |
| 10  | B-5 Encuentros: "leyeron algún aviso"                                                              | `member_notifications.ref_id` **no significa lo mismo en todos los avisos**: `encuentro_publicado` guarda el id del **grupo** (`encuentros/push.ts:338-339`, `inboxRefId: groupId`), `encuentro_recordatorio` y `encuentro_ultimo_llamado` guardan el id del **encuentro** (`push.ts:490-491`, `619-620`). La retención es de 90 días (`db/schema/member-notifications.ts`, comentario del `index ... shown`).                                                                                                                                                     | Para unir aviso con encuentro: `kind='encuentro_publicado'` ↔ `encuentros.group_id`; los otros dos ↔ `encuentros.id`. "Leído" = `read_at IS NOT NULL`. Coincide con la regla "más de 90 días = sin medir".                                                                                                                                                                                                                                                                                                   |
| 11  | D-12 / D-08 / P-10: umbrales                                                                       | No existe hoy ninguna constante parecida; las reglas de `scheduling/community-visibility.ts` y `aura/gift-rules.ts` (`GIFT_WEEKLY_CAP`, `COACH_GIFT_WARN_AFTER`) son el estilo a copiar (constantes exportadas con nombre + helper puro con bordes).                                                                                                                                                                                                                                                                                                               | Ver "Módulo de definiciones".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 12  | B-6 "plan"                                                                                         | El contexto no define las franjas de plan. El análisis usa: `mensual` (duración ≤ 31 días), `3-4 meses` (≤ 120), `6 meses o más`, `Wellhub` (usuario con `status='wellhub'` sin plan vigente), `prueba` (`is_trial`), `bonificada/staff` (`membership_kind <> 'paga'`), `sin plan vigente` (`grupos.py:plan`, `m1_maqueta.py:99`). Evaluado a `quincena_fin + 7 días`.                                                                                                                                                                                             | Decisión pendiente del planificador/Franco: copiar esas franjas al módulo de definiciones y declarar la fecha de evaluación. Plan vigente = `shared/membership.ts:66-72 membershipInEffectSql` evalúa contra `CURDATE()`, **no** contra una fecha pasada: para una quincena pasada hay que parametrizar la fecha (no reusar el helper tal cual).                                                                                                                                                             |

---

## Clasificación de archivos

> Los nombres de archivo nuevos son propuesta (el contexto no los fija). Convención del módulo: un servicio de dominio por bloque de métrica, instanciado en `routes.ts` (`routes.ts:129-156`), y CLAUDE.md pide "Facade pattern para servicios complejos" → un `community-service.ts` fachada delgada sobre servicios de dominio.

### API (`el-templo-api/`)

| Archivo nuevo / modificado                                                                                                                                            | Rol                    | Flujo de datos                       | Análogo más cercano                                                                                                            | Calidad               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| `src/modules/analytics/community-definitions.ts` (nuevo, T-02/T-01 entrega 1)                                                                                         | utility (reglas puras) | transform                            | `src/modules/aura/gift-rules.ts` + `src/modules/community-usage/events.ts` + `src/modules/analytics/metric-shape.ts`           | exacto (rol y estilo) |
| `src/modules/analytics/community-groups-service.ts` (nuevo; grupos, movimiento, listas)                                                                               | service                | batch (lectura agregada por persona) | `src/modules/analytics/community-service.ts` (`memberCounts`, 177-282) + `member-flows-service.ts:getChurnedMembers` (428-551) | rol-match             |
| `src/modules/analytics/community-near-service.ts` (A un paso, B-3)                                                                                                    | service                | batch                                | igual que el anterior                                                                                                          | rol-match             |
| `src/modules/analytics/community-return-service.ts` (vuelta por función, B-4)                                                                                         | service                | batch                                | `retention-service.ts` / `frequency-service.ts` (cohortes semana a semana)                                                     | rol-match             |
| `src/modules/analytics/community-funnel-service.ts` (embudos, B-5)                                                                                                    | service                | batch                                | `funnel-service.ts` / `trial-funnel-service.ts` (pasos "x de y")                                                               | rol-match             |
| `src/modules/analytics/community-cuts-service.ts` (cortes, B-6)                                                                                                       | service                | batch                                | `breakdowns.ts` (cortes por dimensión)                                                                                         | rol-match             |
| `src/modules/analytics/community-service.ts` (reescrito como fachada, o borrado)                                                                                      | service (facade)       | request-response                     | `edit-service.ts` → servicios de dominio (CLAUDE.md)                                                                           | rol-match             |
| `src/modules/analytics/routes.ts` (modificar: retirar `GET /community`, agregar `/community/...`)                                                                     | route                  | request-response                     | la propia `GET /community` (1096-1133) y `GET /churned-members` (603-643)                                                      | exacto                |
| `src/modules/analytics/schemas.ts` (modificar: sacar `communitySchema`, agregar los nuevos)                                                                           | config (JSON schema)   | request-response                     | `communitySchema` (1358+), `churnedMembersSchema` (748-786)                                                                    | exacto                |
| `src/modules/analytics/types.ts` (si hace falta tipar filtros nuevos)                                                                                                 | model                  | —                                    | `AnalyticsFilters` (`types.ts:1090`)                                                                                           | exacto                |
| `src/modules/aura/gift-admin-queries.ts`, `gift-admin-routes.ts`, `gift-schemas.ts`, `gift-rules.ts` (modificar: retiro de `weeks`)                                   | service/route          | request-response                     | — (es un retiro)                                                                                                               | n/a                   |
| `test/analytics/community.test.ts` (retirar y reemplazar)                                                                                                             | test                   | request-response                     | él mismo (572 líneas)                                                                                                          | exacto                |
| `test/analytics/community-*.test.ts` nuevos (definiciones, grupos, listas, embudos, cortes)                                                                           | test                   | request-response + unit              | `test/analytics/community.test.ts`, `test/community-usage/control-query.test.ts`                                               | exacto                |
| `test/tenant-manifest.ts`, `test/tenancy/iso-01-manifiesto.test.ts`, `test/tenancy/iso-03-analytics.test.ts`, `test/tenancy/iso-03-cobertura-analytics-resto.test.ts` | test (gates)           | —                                    | sus propias entradas de `/community`                                                                                           | exacto                |
| `test/aura/gifts-admin-list.test.ts`, `test/unit/aura-gift-rules.test.ts` (modificar: retiro de `weeks`/`giversPct`)                                                  | test                   | —                                    | —                                                                                                                              | n/a                   |

### Admin (`el-templo-admin/`)

| Archivo                                                                                                           | Rol                  | Flujo de datos   | Análogo                                                                                           | Calidad   |
| ----------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------- | ------------------------------------------------------------------------------------------------- | --------- |
| `src/components/analytics/ComunidadTab.vue` (reescribir)                                                          | component            | request-response | él mismo + `BajasDelMesCard.vue`                                                                  | rol-match |
| `src/components/analytics/ComunidadPersonasPanel.vue` (nuevo: panel lateral con lista, buscador y enlace a ficha) | component            | request-response | `BajasDelMesCard.vue` (tabla + `goToMember`) + `comunidad/EncuentroAnotadosDialog.vue` (q-dialog) | rol-match |
| `src/components/analytics/` otros bloques (B-1..B-6, si el planificador los parte)                                | component            | —                | `RetencionGestionTab.vue`, `FrecuenciaTab.vue` (tablas sin gráfico)                               | parcial   |
| `src/constants/community-sin-medir.ts` (T-06, tabla única "sin medir")                                            | config               | —                | `src/constants/encuentros-copy.ts` (`ENCUENTROS_ADMIN_COPY`)                                      | rol-match |
| `src/pages/AnaliticasPage.vue` (modificar)                                                                        | page                 | request-response | su propio patrón `fetchComunidad` + `showTurnoFilter`                                             | exacto    |
| `src/composables/useAnalyticsApi.ts` (modificar)                                                                  | composable           | request-response | `getCommunity` (377-392), `exportChurnedMembers` (295-311)                                        | exacto    |
| `src/types/analytics.ts` (modificar: reemplazar 885-940)                                                          | model                | —                | bloque `CommunityAnalytics` actual                                                                | exacto    |
| `src/components/comunidad/RegalosTab.vue`, `src/composables/useAuraGiftsApi.ts` (retiro de "Cómo se está usando") | component/composable | —                | —                                                                                                 | n/a       |

### T-03 (verificación independiente)

| Archivo                                                                            | Rol           | Flujo    | Análogo                                                                                                             | Calidad   |
| ---------------------------------------------------------------------------------- | ------------- | -------- | ------------------------------------------------------------------------------------------------------------------- | --------- |
| `el-templo-api/src/db/scripts/community_verification/*.sql` (un SELECT por número) | script SQL RO | batch    | `src/db/scripts/community_usage_control.sql`                                                                        | exacto    |
| Test que corre esos `.sql` contra el MySQL de test y los compara con la API        | test          | batch    | `test/community-usage/control-query.test.ts`                                                                        | exacto    |
| Script comparador (corre `roq.sh` por cada `.sql`, baja el JSON, compara)          | script CLI    | batch    | `.docs/comunidad-2026-12-21/consultas/roq.sh` + `src/db/scripts/verify-tenant-uniques.ts` (códigos de salida 0/1/2) | parcial   |
| Botón "Descargar números"                                                          | component     | file-I/O | `BajasDelMesCard.vue:onExportChurned` + `utils/download-blob.ts`                                                    | rol-match |

---

## 1. API: cómo registra una ruta de Analíticas

### Plugin y hook (aplica a toda ruta nueva bajo `/api/admin/analytics`)

**Fuente:** `el-templo-api/src/modules/analytics/routes.ts`

```typescript
// 69-73 — imports de tenancy y alcance (assertTenant es el ÚNICO puente scope -> TenantContext)
import { assertTenant } from "../shared/tenant";
import {
  enforceBranchScope,
  requireBranchAccess,
} from "../shared/branch-access";

// 85-97 — el guard de rol. Gestión pasa el onRequest del plugin y rebota acá.
const requireAdminAnalytics = async (request: FastifyRequest, reply: FastifyReply) => {
  if (!(ANALYTICS_ADMIN_ROLES as readonly string[]).includes(request.user.role)) {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "Acceso de administrador requerido",
    });
  }
};

// 128-156 — cada servicio se instancia UNA vez por plugin
export const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  const communityService = new CommunityAnalyticsService(fastify.db, fastify.log);
  // ...

// 163-176 — hook del plugin: authenticate + roles operativos + attachCountryScope
fastify.addHook("onRequest", async (request, reply) => {
  await fastify.authenticate(request, reply);
  if (!(ANALYTICS_OPERATIONAL_ROLES as readonly string[]).includes(request.user.role)) {
    return reply.code(403).send({ error: "Acceso denegado", message: "Acceso de administrador requerido" });
  }
  await attachCountryScope(request, fastify.db);
});
```

### La ruta que se retira / el molde de las nuevas

**Fuente:** `routes.ts:1096-1133`

```typescript
fastify.get<{
  Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
}>(
  "/community",
  {
    schema: communitySchema,
    preHandler: [
      requireAdminAnalytics, // 1º rol
      requireBranchAccess({ from: "query.branchId", optional: true }), // 2º 403 si la sede no es suya
      enforceBranchScope({ from: "query.branchId" }), // 3º admin_sede: fuerza su sede
    ],
  },
  async (request, reply) => {
    try {
      const filters: AnalyticsFilters = {
        branchId: request.query.branchId,
        country: request.scope.country ?? undefined, // país SIEMPRE del scope, nunca del query
        dateFrom: request.query.dateFrom,
        dateTo: request.query.dateTo,
      };
      return await communityService.getCommunity(
        assertTenant(request.scope, "analytics.community"), // string = "dónde" para el error
        filters,
      );
    } catch (err: unknown) {
      handleServiceError(err, reply, request.log, "get community");
    }
  },
);
```

Las rutas nuevas copian ese esqueleto tal cual. Cambia: el query (quincena en lugar de `dateFrom/dateTo`), el nombre del `assertTenant`, y el `handleServiceError`. **El orden de los tres preHandlers no se toca** (`enforceBranchScope` depende de `requireBranchAccess`, `branch-access.ts:343-355`).

**Para las listas de personas** el antecedente es `GET /churned-members` (`routes.ts:603-643`): devuelve `{ members }`, con una fila por persona y `userId` para el enlace a la ficha. Diferencia a respetar: `churned-members` usa `requireChurnedMembersRole` (incluye gestión); las listas de la 231 usan `requireAdminAnalytics` (L-03). El export XLSX (`:645-732`) usa `sendExcelReply`; "Descargar números" de la 231 es el JSON, no hace falta Excel.

**Sugerencia de forma (decisión del planificador):** pasar el grupo/celda/fila como query (`?group=da&quincena=2026-12-07`) y no como `:param`, así la clave del manifiesto es una sola por ruta (ver sección 4) en vez de una por valor.

### Query y response schema

**Fuente:** `analytics/schemas.ts`

```typescript
// 23-30 — querystring base
const analyticsQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
  },
} as const;

// 772-786 — response con 200 y los errores declarados
export const churnedMembersSchema = {
  querystring: memberFlowsQuerystring,
  response: {
    200: {
      type: "object",
      properties: { members: { type: "array", items: churnedMemberRowSchema } },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;
```

**Trampa (schemas.ts:119-121, `metric-shape.ts:20-23`):** la respuesta pasa por fast-json-stringify, que **descarta todo campo no declarado**. Cada campo de cada bloque nuevo tiene que estar declarado, sobre todo `numerador`/`denominador` (REQ-13) y la razón del "sin medir" (REQ-07). Un `"sin medir"` es un objeto, no un `null`: `{ medible: false, razon: string, desde: string | null }`. Un campo `{ type: ["integer","null"] }` ya tiene precedente (`capacity`, `schemas.ts:1418`).

**`country` no está declarado en el querystring y funciona igual**: `attachScope` lo lee crudo para el owner (`shared/country-scope.ts:270-280`). No hace falta declararlo.

### Numerador/denominador (P-04, REQ-13)

**Fuente:** `analytics/metric-shape.ts:52-58`

```typescript
export function metricShape(nominal: number, total: number): MetricShape {
  return {
    nominal,
    percentage: total > 0 ? Math.round((nominal / total) * 100) : 0, // nunca NaN
    n: total,
  };
}
```

Es el sobre `{ nominal, percentage, n }` que ya usan los 6 bloques. Reusarlo para toda cifra "x de y". **Ojo**: con denominador 0 devuelve `percentage: 0`, y P-03 dice que lo no medido no es cero. Para "sin medir" no usar `metricShape`: usar el objeto "sin medir" de T-06. Con denominador 0 _medido_ (nadie asistió) mostrar "0 de 0" sin porcentaje: el porcentaje de `metricShape` en ese caso sí es engañoso, conviene `percentage: null` en la forma nueva.

### Alcance por sede y país

**Fuente:** `analytics/scope.ts:55-71` (`applyScope`) y `community-service.ts:188-192`

```typescript
const { conditions: scope } = applyScope({
  branchId: filters.branchId,
  country: filters.country,
  branchColumn: schema.users.branchId,   // <- acá cambia por D-10 (ver Diferencia 7)
});
// ...
.leftJoin(schema.branches, and(tenantWhere(schema.branches, ctx), eq(schema.branches.id, schema.users.branchId)))
.where(and(tenantWhere(schema.users, ctx), eq(schema.users.role, "member"), isNull(schema.users.deletedAt), ...scope))
```

`applyScope` agrega `eq(branchColumn, branchId)` y `eq(schema.branches.country, country)`: el caller **tiene que** haber hecho el `join` a `branches`.

---

## 2. Servicios: patrón de lectura por persona con zona de la sede

**Analog:** `analytics/community-service.ts` (`memberCounts`, 177-282). Es el único servicio de analytics que resuelve el día local **por fila** y por sede.

**Imports (33-57):** path directo a tenant, **nunca por el barrel** (comentario de la línea 40):

```typescript
import { MySql2Database } from "drizzle-orm/mysql2";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { applyScope } from "./scope";
import { rangeConditions } from "./cohorts";
import type { AnalyticsFilters } from "./types";
// Path directo, NUNCA por el barrel `shared/index.ts` (fase 169).
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { activeMemberExists } from "../shared/active-member";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../shared/date-utils";
```

**Constructor y firma (142-151):** `constructor(private db: MySql2Database<typeof schema>, private log: FastifyBaseLogger)`; todo método recibe `ctx: TenantContext` **primero** y filtros después.

**Resolución del día local por fila (243-247):**

```typescript
const todayLocal = todayInTz(
  row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE,
  now,
);
```

**Regla de tenancy en cada tabla del statement (194-229):** `tenantWhere(schema.X, ctx)` en el `WHERE` de la tabla base y en el `ON` de **cada** `leftJoin`/`innerJoin`. El sentinel (CON-05) y el lint (`pnpm lint:tenant`) rechazan un acceso a tabla gym-owned sin eso.

**Trampa de columnas en SQL crudo (community-service.ts:405-408):**

```typescript
// Columna LITERAL (no `${schema.auraGrants...}`): esta constante es un
// statement aparte y una referencia a la tabla acá se leería como un acceso
// sin `tenantWhere`; el acceso real es el `.from()` de abajo.
const grantWeek = sql<string>`DATE_FORMAT(DATE_SUB(DATE(aura_grants.created_at), INTERVAL WEEKDAY(aura_grants.created_at) DAY), '%Y-%m-%d')`;
```

Y el gotcha de Drizzle des-calificando columnas dentro de subqueries correlacionadas (`especial-exclusion.ts:30-34`, `member-flows-service.ts:439-445`): en un `sql` crudo con subquery usar el prefijo literal `subscriptions.` / alias, y filtrar `tenant_id` explícito en la subquery (ver `membershipsPaidExpr`, `member-flows-service.ts:446-452`: `AND s_paid.tenant_id = ${ctx.tenantId}`).

**Volumen (T-04):** ~4.000 asistencias y ~6.000 filas de lista por quincena. El precedente `memberCounts` trae las filas y cuenta en JS; con ese volumen es viable traer asistencias/regalos/aperturas/logins de las dos quincenas con `SELECT` por tabla (una consulta por métrica, sin N+1, como `weeklyGiftUsage`) y armar los grupos en memoria en el módulo de definiciones.

### Lista de personas (antecedente `getChurnedMembers`)

**Fuente:** `member-flows-service.ts:428-551` — `ctx` primero, `innerJoin` a `users` con `tenantWhere` en el `ON`, `innerJoin` a `branches`, `orderBy`, y un `rows.map(...)` final que normaliza (`firstName ?? ""`, fechas a `string`). Devuelve la fila con `userId`, `firstName`, `lastName`, `branchName`. **Para la 231** la sede se muestra por calle: `branches.name` ya es la calle en prod (mig. `0230_alem_renombre_juan_b_justo.sql`; la dirección completa está en `branches.address`). No inventar un mapeo: usar `branches.name`.

**Regla de oro (L-02/REQ-03):** la lista y el número salen de la **misma función**. Estructura recomendada: `computeGroups(ctx, filters, quincena)` devuelve `Map<userId, PersonRow>`; el número = `groups.da.length`, la lista = las mismas filas. Nunca dos consultas.

---

## 3. Zona horaria: dónde se guarda cada fecha de verdad

### Helpers existentes

**Fuente:** `shared/date-utils.ts`

```typescript
// 15-19 — suma días a "YYYY-MM-DD" (mediodía UTC, sin deriva de DST)
export function addDays(dateStr: string, days: number): string;
// 26
export const DEFAULT_TENANT_TIMEZONE = "America/Argentina/Buenos_Aires";
// 155-158 — fecha local de la sede, funciona con CUALQUIER instante, no solo "ahora"
export function todayInTz(tz: string, now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: tz });
}
// 144-150 — wall-clock de la sede -> instante UTC (DST-aware). Sirve para sembrar tests.
export function buildClassDateTime(
  bookingDate: string,
  timeStr: string,
  tz: string,
): Date;
// 60-88 — OJO: getWeekRange es lunes-SÁBADO. No sirve para quincena (lunes-domingo).
```

**Convertir un timestamp a la fecha local de la sede:** `todayInTz(branch.timezone ?? DEFAULT_TENANT_TIMEZONE, timestampDate)`. El segundo argumento es un `Date` cualquiera, no solo "ahora". Es lo que hace `recordCommunityUse` para escribir `local_date` (`community-usage/record-use.ts:106+`, `localDate: todayInTz(member.timezone, now)`). **No existe `CONVERT_TZ` en el repo** (solo se lo nombra como no disponible en `referrals/invitation-lead-list.ts:19-24`: no hay garantía de tablas de zonas cargadas en MySQL). El patrón del repo es convertir en JS por sede, o armar un `CASE branches.timezone` con constantes.

**Lunes de una fecha (Mon-Dom):** `aura/gift-rules.ts:65` `giftWeekRange(date) -> {start, end}` (usa `isoWeekStart`, `ratings/roster-attribution.ts:36`, que ya trata el domingo como cierre de la semana). `analytics/community-service.ts:137` `mondayOf` hace lo mismo pero vive en el archivo que se retira y lo importa `test/analytics/community.test.ts:27`; el módulo de definiciones debe tener su propia versión (o reusar `giftWeekRange`).

**"Hoy" de la sede para decidir la última quincena cerrada:** `aura/gift-admin-routes.ts:113-132 resolveTodayLocal(ctx, branchIds)`: zona de la sede única filtrada, si no la del gimnasio por defecto. Copiarlo (o extraerlo).

### En qué zona se guarda cada fecha (según el código)

| Tabla.columna                                              | Tipo Drizzle                            | Qué guarda                                                                                                                                                                                                                                           | Quién la escribe                 |
| ---------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `attendance.session_date`                                  | `date("session_date", {mode:"string"})` | **Fecha local de la clase** (string `YYYY-MM-DD`, ya en la zona de la sede). D-09 correcto.                                                                                                                                                          | check-in                         |
| `attendance.checked_in_at`                                 | `timestamp`                             | Instante UTC. **No usar** para quincena.                                                                                                                                                                                                             | `defaultNow()`                   |
| `aura_gifts.session_date`                                  | `date(..., {mode:"string"})`            | Fecha local de la clase (`aura-gifts.ts:68`, "Fecha local de la clase"). D-09 correcto.                                                                                                                                                              | `gift-service.ts`                |
| `aura_gifts.created_at`                                    | `timestamp`                             | Instante UTC del regalo. Distinto de `session_date` (un regalo es el mismo día o el siguiente a la clase, `gift-rules.ts:55-62`): **es la razón por la que el análisis (que fechó por `created_at`) difiere de la pantalla**, como dice el contexto. | `defaultNow()`                   |
| `community_list_opens.session_date`                        | `date`                                  | Fecha local de la **clase**, no de la apertura (ver Diferencia 1).                                                                                                                                                                                   | `scheduling/list-opens.ts`       |
| `community_list_opens.first_opened_at` / `last_opened_at`  | `timestamp`                             | **Instante UTC** de la primera/última apertura (comentario `community-list-opens.ts:30-31`).                                                                                                                                                         | `new Date()` en `recordListOpen` |
| `member_logins.logged_in_at`                               | `timestamp`                             | **Instante UTC** del `GET /auth/me` (`segmentation/service.ts:262-270`, `loggedInAt: new Date()`). Solo `role='member'`.                                                                                                                             | `recordLogin`                    |
| `community_usage_days.local_date`                          | `date`                                  | **Día local de la sede del alumno** (`todayInTz(branch.timezone)`), calculado al escribir (fase 230). Es la única que ya viene resuelta. Tabla nueva: puede estar vacía para las quincenas pasadas.                                                  | `recordCommunityUse`             |
| `member_notifications.created_at` / `read_at` / `shown_at` | `timestamp`                             | UTC.                                                                                                                                                                                                                                                 | bandeja                          |
| `encuentro_inscripciones.signed_at` / `left_at`            | `timestamp`                             | UTC.                                                                                                                                                                                                                                                 | alta/baja                        |
| `share_pieces.first_*_at` / `last_*_at`                    | `timestamp`                             | UTC.                                                                                                                                                                                                                                                 | `share/service.ts`               |

**Cómo se leen los `timestamp`:** el pool `mysql2` no fija `timezone` (`plugins/database.ts:24-35`), así que los `Date` salen en la zona del proceso Node. En prod Node y MySQL corren en UTC (la nota de `community_usage_control.sql:34-35`, "ultimo_registro_utc es la hora UTC que escribió la API, tal cual"). Resultado: un `Date` leído de una columna `timestamp` ES el instante correcto, y `todayInTz(tz, date)` lo lleva al día de la sede. Para el script SQL de T-03 (que no tiene JS) el análisis usó `DATE_SUB(ts, INTERVAL 3 HOUR)` (`x_logins.sql`), correcto **solo para sedes de Argentina**: `branches.timezone` admite otras zonas (hay sedes ES, `date-utils.ts` ya menciona `Europe/Madrid`). Si la verificación incluye España, el SQL debe traer `branches.timezone` y comparar con una tabla de offsets explícita, o limitarse a un `tenant`/país AR y decirlo.

**Zona a usar para una persona (D-09 "zona de la sede"):** hay dos candidatos. (a) sede de ficha (`users.branch_id`), que es lo que usa `loadUseContext` (`community-usage/record-use.ts:46-88`) para escribir `local_date`; (b) sede de la persona en la quincena (D-10). Para la lista abierta y el login conviene (a) para que coincida con `community_usage_days`; el planificador debe elegir y escribirlo en el módulo de definiciones.

### Plataforma por último arranque (D-11)

**Fuente:** `community-usage/record-use.ts:46-88` — el mismo problema ya resuelto para una persona; para el lote copiar la regla:

```typescript
.leftJoin(schema.memberLogins, and(
    eq(schema.memberLogins.userId, schema.users.id),
    isNotNull(schema.memberLogins.platform),         // "el último arranque QUE LA TRAE"
    tenantWhere(schema.memberLogins, ctx)))
.orderBy(desc(schema.memberLogins.loggedInAt), desc(schema.memberLogins.id))
```

(allá con `.limit(1)` por persona; en lote hay que tomar el máximo `logged_in_at` por `user_id` entre filas con `platform IS NOT NULL`). Si no hay: `device_tokens` con una sola `platform` distinta por `user_id` (tabla con `tenant_id`, `device-tokens` columnas `user_id`, `token`, `platform` enum `android|ios`). Si no: `"sin dato"`. El valor de `platform` nulo es `NO_PLATFORM = "sin_dato"` en `community-usage/events.ts`.

---

## 4. Módulo de definiciones (T-02)

**Analogs de estilo (los tres juntos):**

- `aura/gift-rules.ts` — constantes con nombre + helpers puros con bordes documentados (D-xx en el comentario): `GIFT_WEEKLY_CAP = 2`, `COACH_GIFT_WARN_AFTER = { default, min, max } as const`, `giftWeekRange`, `isWithinGiftWindow`, `giversPct`.
- `community-usage/events.ts` — lista cerrada `as const` + tipos derivados + función de validación; "Módulo puro: sin base" en la cabecera.
- `analytics/metric-shape.ts` — "No DB access, no logging, no `any`": un módulo puro del que cuelga todo.

**Contenido que tiene que exportar (de 231-CONTEXT.md):** `SUSTAINED_MIN_POINTS = 10` (D-08), `SUSTAINED_MIN_POINTS_CUTS = 8` (P-10), `MIN_GROUP_SIZE = 30` (D-12), `NEAR_MIN_ATTENDANCES = 3` (D-04), `WATCHER_MIN_ATTENDANCES = 5` (D-05), franjas de asistencia `[1-2, 3-4, 5-6, 7+]` y de antigüedad `[<1 mes, 1-3, 3-12, >12]` (D-06), `quincenaOf(date)` / `lastClosedQuincena(todayLocal)` / `previousQuincena(q)` (D-01), `groupOf(person)` (D-02), `isSustained(diffQ1, diffQ2, threshold)` y `compareGroups(...)` con los bordes 7,9 / 8 / 9,9 / 10 y 29 / 30 (REQ-11), `adjust(...)` con franjas excluidas (D-07, REQ-10).

**Test unitario del módulo** (REQ-11): archivo `test/unit/community-definitions.test.ts` (puro, no toca MySQL). Modelo: `test/unit/aura-gift-rules.test.ts`. Hay dos configs de vitest: `vitest.config.ts` (`include: test/**/*.test.ts`, con `globalSetup` y `setupFiles: test/setup.ts`, que aprovisiona MySQL: es la que corre CI) y `vitest.config.unit.ts` (solo `test/unit/**`, sin DB, `pnpm vitest run --config vitest.config.unit.ts`). Un archivo en `test/unit/` corre en CI con la primera y se puede correr local sin DB con la segunda.

**Fechas fijas prohibidas** (REQ-12, memoria `reference_test_arpu_dependiente_del_calendario`): las quincenas del test se calculan relativas a `todayInTz(TZ)` con `giftWeekRange` y `addDays`. Un test de bordes de zona: sembrar `first_opened_at = buildClassDateTime(domingo, "23:30", TZ)` y comprobar que cae en esa quincena, y a las 00:30 del lunes en la siguiente (modelo: `instante(dia, hhmm)` en `control-query.test.ts:57-60`).

---

## 5. Tablas y columnas Drizzle que se leen

Todas llevan `tenantId: tenantIdColumn()` (gym-owned, strict): **`tenantWhere(schema.X, ctx)` en cada acceso**. Import: `import * as schema from "../../db/schema"` y `schema.<nombre>`.

| Nombre Drizzle           | Archivo (`src/db/schema/`) | Columnas clave (nombre TS: tipo)                                                                                                                                                                                                                                                               | Notas                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attendance`             | `attendance.ts`            | `memberId: int`, `branchId: int`, `scheduleId: int\|null`, `sessionDate: date(string)`, `checkedInAt: timestamp`, `status: enum('confirmado')`, `source: enum qr\|manual\|wellhub\|wellhub_manual` (columna física `attendance_source`)                                                        | Una fila por asistencia. `memberId` (no `userId`).                                                                                                                                                                                                                                                                                                                                                       |
| `auraGifts`              | `aura-gifts.ts`            | `giverUserId`, `receiverUserId`, `giverKind: varchar 'alumno'\|'profe'`, `branchId`, `scheduleId`, `sessionDate: date(string)`, `giverAttendanceId`/`receiverAttendanceId`, `status: enum('vigente','anulado')` (col. física `aura_gift_status`), `createdAt: timestamp`                       | "Da" = `giverKind='alumno'` y `status='vigente'`. "Recibió de profe" = `giverKind='profe'` (el `giverUserId` es el profe). Un regalo anulado por deshacer asistencia tiene `voidCause='asistencia'`.                                                                                                                                                                                                     |
| `communityListOpens`     | `community-list-opens.ts`  | `userId`, `scheduleId`, `sessionDate: date(string)` (de la CLASE), `openCount`, `firstOpenedAt`, `lastOpenedAt: timestamp`                                                                                                                                                                     | Ver Diferencia 1.                                                                                                                                                                                                                                                                                                                                                                                        |
| `memberLogins`           | `member-logins.ts`         | `userId`, `loggedInAt: timestamp`, `appVersion: varchar(20)\|null`, `platform: varchar(10)\|null`                                                                                                                                                                                              | Sin `tenantId` en el índice `(user_id, logged_in_at)` pero la columna existe: usar `tenantWhere`.                                                                                                                                                                                                                                                                                                        |
| `memberPhotos`           | `member-photos.ts`         | `userId`, `status: enum pendiente\|aprobada\|rechazada\|quitada\|reemplazada\|fallida` (col. física `member_photo_status`), `origin: varchar 'alumno'\|'ficha'` (col. `photo_origin`), `uploadedAt`                                                                                            | "Tiene foto aprobada" = alguna fila `aprobada` (de cualquier origen, la que se muestra es la de `alumno` y si no la de `ficha`). Precedente: `community-service.ts:288-331`. No hay fecha de aprobación, solo `reviewedAt`: la foto "al momento de la quincena" no es recuperable.                                                                                                                       |
| `memberProfiles`         | `member-profiles.ts`       | `userId`, `communityConsent: enum 'acepto'\|'no_acepto'\|NULL`, `communityConsentVersion: varchar`, `communityConsentAt: timestamp`, `communityGeneral/communityVisible/communityOlimpo: boolean\|NULL`, `communityPriorShown`, `communityNoticeSeenAt`, `agoraSeenAt`                         | "Cartel": `acepto` = lo aceptó, `no_acepto` = dijo que no, `NULL` = no respondió. `communityConsentAt` permite saber si respondió **antes** del fin de la quincena (el estado actual no es el de la quincena). Visibilidad real: `scheduling/community-visibility.ts` (`resolveCommunityVisibility`), no reescribirla.                                                                                   |
| `subscriptions`          | `subscriptions.ts`         | `userId`, `planId`, `branchId`, `status` (col. física `subscription_status`: active/paused/cancelled/expired/completed/changed/scheduled), `startDate`/`endDate: date(string)`, `cancelledAt: timestamp`, `membershipKind: enum paga\|bonificada\|staff` (col. `membership_kind`), `createdAt` | Vigencia: `shared/membership.ts:66-72 membershipInEffectSql` (pero evalúa `CURDATE()`, ver Diferencia 12). Cancelada antes de empezar: la regla del análisis (`x_subs.sql`) descarta `cancelled` con `DATE(cancelled_at) <= start_date`.                                                                                                                                                                 |
| `subscriptionPlans`      | `subscription-plans.ts`    | `name`, `planCategory`, `durationDays: int`, `isTrial: boolean`, `country`, `multiBranch`                                                                                                                                                                                                      | Antigüedad: "primera suscripción que **no** sea de prueba" = `is_trial = 0`.                                                                                                                                                                                                                                                                                                                             |
| `deviceTokens`           | `notifications.ts:98-114`  | `userId`, `token: varchar(500) unique global`, `platform: enum 'android'\|'ios'` (col. física `device_platform`)                                                                                                                                                                               | Varias filas por persona. `token` es tenant-global a propósito (M8).                                                                                                                                                                                                                                                                                                                                     |
| `sharePieces`            | `share-pieces.ts`          | `userId`, `pieceKind: varchar 'invite'\|'week'\|'month'\|'year'\|'achievement'` (`share/types.ts:7-13`), `pieceRef: int`, `firstPresentedAt`/`firstOpenedAt`/`firstSharedAt`/`lastSharedAt: timestamp\|null`, `shareCount`, `lastMedia`, `lastBackground`                                      | Los tres pasos "la vieron / la abrieron / la compartieron" = `first_presented_at`/`first_opened_at`/`first_shared_at`. `pieceRef` por tipo: `week` = lunes `YYYYMMDD`; `month` = `YYYYMM`; `year` = `año*10+n`; `achievement` = id del logro; `invite` = 0. **Fecha del hecho en UTC**, convertir a día de la sede.                                                                                      |
| `encuentros`             | `encuentros.ts`            | `groupId`, `title`, `encuentroDate: date(string)`, `status: enum activo\|cancelado`, `country`, `timezone`, `capacity`, `branchId`                                                                                                                                                             | `country` separa (no `scope_branch_ids`, que "no tiene lectores desde la 221").                                                                                                                                                                                                                                                                                                                          |
| `encuentroInscripciones` | `encuentros.ts`            | `encuentroId`, `userId`, `status: enum asiste\|espera\|baja`, `signedAt`, `leftAt: timestamp`, `liveSlot` (generada)                                                                                                                                                                           | "Se anotó" = existe fila; "sigue en lista" = `status='asiste'`. Las bajas quedan como historial.                                                                                                                                                                                                                                                                                                         |
| `memberNotifications`    | `member-notifications.ts`  | `userId`, `kind: varchar(32)`, `refId: int\|null`, `shownAt`, `readAt: timestamp\|null`, `createdAt`                                                                                                                                                                                           | Ver Diferencia 10 para el `refId`. Retención 90 días. `kind` de comunidad: `aura_gift`, `encuentro_publicado`, `encuentro_recordatorio`, `encuentro_ultimo_llamado`, `olimpo_semana` (`x_notifs.sql`).                                                                                                                                                                                                   |
| `communityUsageDays`     | `community-usage-days.ts`  | `userId`, `localDate: date(string)` (día de la sede del alumno), `event: varchar(30)`, `refId: int`, `platform: varchar(10)`, `useCount`, `appVersion`                                                                                                                                         | Fase 230: `COMMUNITY_USE` (`community-usage/events.ts:9-22`) lista los 12 eventos (`agora_open`, `list_open`, `gift_given`, `gift_sheet_open`, `encuentro_*`, `share_*`, `olimpo_*`). Los "sin medir" de B-4/B-5 desaparecen cuando esta tabla acumule días: el contexto lo declara pendiente. Para esta fase la tabla se lee **solo** si el planificador decide mostrar "desde cuándo hay dato" (T-06). |
| `branches`               | `branches.ts`              | `id`, `name` (la calle), `address`, `timezone: varchar(50)` (default BA), `country: 'AR'\|'ES'`, `isVirtual`, `isActive`                                                                                                                                                                       | `branches.name` ES la calle (mig. 0230). Hay sede virtual (`isVirtual`): `canAccessBranch` la trata distinto para `admin_sede` (`branch-access.ts:Regla 1`).                                                                                                                                                                                                                                             |
| `users`                  | `users.ts`                 | `id`, `tenantId`, `firstName`/`lastName: varchar\|null`, `role: roleEnum`, `branchId`, `country`, `status`, `deletedAt: timestamp\|null`, `membershipKindOverride`, `dateOfBirth`                                                                                                              | Nombre sale de `firstName` + `lastName` (nullables: usar `?? ""`).                                                                                                                                                                                                                                                                                                                                       |

**Plan vigente / activo:** `shared/active-member.ts` (`activeMemberExists`, `activePayingNonEspecialMemberExists`, `activeSubOfKindExists`...): todos evalúan "hoy" vía `membershipInEffectSql`. Sirven para filtrar "alumno hoy", no para "alumno al fin de una quincena pasada".

---

## 6. Gates al sumar o retirar una ruta bajo `/api/admin/analytics`

Hay **cuatro** ratchets que se rompen a la vez (memoria `reference_gates_tenancy_ruta_job_nueva`). Hoy: manifiesto 671, casos ISO-03 68, rutas de analytics 23. **No hay jobs nuevos** (la 231 calcula al pedir): el gate de crons (`con-04`) no se toca.

| Gate                             | Archivo                                                                  | Qué hay que tocar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ISO-01 manifiesto                | `test/tenant-manifest.ts:438-467`                                        | Reemplazar la clave `"GET /api/admin/analytics/community": { categoria: "tenant-scoped" }` (línea 454) por las claves nuevas (`"GET /api/admin/analytics/community/<x>": { categoria: "tenant-scoped" }`). Una por ruta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ISO-01 conteo                    | `test/tenancy/iso-01-manifiesto.test.ts:572`                             | `const ENTRADAS_BASELINE = 671;` → 671 − 1 + N. Sumar la línea de historial arriba (formato: `// 2026-12-22: 671 -> X por ... (assertTenant + tenantWhere en analytics/community-*.ts)`, líneas 556-571). Actualizar también el título del `it` que lleva el número (grep `671`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ISO-03 casos                     | `test/tenancy/iso-03-analytics.test.ts`                                  | (a) quitar el `describe("comunidad — GET /api/admin/analytics/community", ...)` (líneas 1606-1697) y escribir uno por ruta nueva con la clave exacta `"GET /api/admin/analytics/community/<x>"` en el nombre, **dos `it`**: aislamiento (gimnasio 2 ve solo lo suyo, `getComoGimnasioDosSinBranch`) y control positivo (`getComoTemploSinBranch`). Las plantillas de mensaje: `porQueImportaLaMetrica` (203-213) y `porQueImportaElControl` (216-224). (b) en "precondiciones" (≈ 215-271) actualizar la lista `RUTAS_MANIFIESTO` (línea 254 la clave vieja) y los dos `toBe(23)`, y el título "las 23 rutas". Sembrar datos del gimnasio 2: `test/fixtures/subs-sched-gimnasio-dos.ts` (`sembrarDatosAnalyticsGimnasioDos`) o la función local `sembrarComunidad` (1621-1660, que ya inserta encuentro + entrega de Aura por gimnasio). |
| ISO-03 cobertura                 | `test/tenancy/iso-03-cobertura-analytics-resto.test.ts:274`              | `const CASOS_BASELINE = 68;` → 68 − 1 + N, con línea de historial (formato 265-273). Tocar los textos que hardcodean los números por archivo (`22 + 10 + 8 + 3 + 4 + 4`, línea 458) y el comentario `plan 175.1-02 — 22 rutas (+1 Comunidad...)` (línea 278). El gate exige la clave exacta en un `describe` (regex de `clavesDeLosDescribe`, 318-330): `describe.skip` no cuenta.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Lint de tenancy                  | `pnpm --dir el-templo-api lint:tenant` (`src/db/scripts/lint-tenant.ts`) | Todo acceso a tabla gym-owned en `src/**/*.ts` debe nombrar el gimnasio (`tenantWhere`/`tenantValues` o `WHERE tenant_id = ...` en SQL crudo) o llevar `/* tenant-safe: motivo */`. **No** agregar entradas a `tenant-lint-allowlist.json`. Incluye los scripts nuevos bajo `src/db/scripts/` y `scripts/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Sentinel (en runtime y en tests) | `src/db/sentinel/`                                                       | Las queries directas de un test a tablas strict también necesitan `tenantWhere(tabla, TEMPLO_CTX)`; los INSERT sin `tenantValues` no fallan. El SQL de un archivo `.sql` que se corre por el pool (como `control-query.test.ts`) necesita `tenant_id = 1` literal en cada tabla.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Retirar `GET /community`** exige además: borrar `communitySchema` (`schemas.ts:1358-1436`), el import (`routes.ts:49`), el `new CommunityAnalyticsService` (`routes.ts:147-150`), el handler (`routes.ts:1096-1133`), `test/analytics/community.test.ts` completo, y los comentarios de historial no se tocan. Y la entrada de manifiesto + el `describe` ISO-03 (arriba). Un `GET` retirado sin tocar el manifiesto rompe el gate "fantasmas".

**Gestión de las rutas con parámetro de path:** la clave del manifiesto lleva el `:param` tal cual (`"GET /api/admin/analytics/community/people/:group"`), y el regex del gate acepta `[^\s"]+`. Pero cada valor del parámetro **no** es otra ruta. Aun así, usar query evita preguntas.

---

## 7. Tests de integración

### Molde principal: `test/analytics/community.test.ts` (572 líneas)

**Cabecera y fixtures (1-60):**

```typescript
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestPlan,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  ENC_CTX,
  localToday,
  ownerToken,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
  seedSchedule,
} from "../encuentros/_fixtures";
import { seedGift } from "../aura/_gift-fixtures";
```

**Sembrado (86-190):** dos sedes propias con `app.db.insert(schema.branches)` (`name`, `code`, `country`, `timezone`, `isVirtual: false`); `createStaffUser(app, {..., role: "admin_sede", branchId: branchA})` + `getAuthToken`; alumnos con `seedMemberWithPlan` (`encuentros/_fixtures.ts`); consentimiento con `perfil()` (upsert `memberProfiles` + `onDuplicateKeyUpdate`); regalos con `seedGift`; aperturas con `app.db.insert(schema.communityListOpens)`. Fechas **siempre** `addDays(today, n)` (nunca fijas) y ningún id de usuario hardcodeado (memoria `feedback_test_user_id_nunca_hardcodeado`).

**Permisos y sede (402-426):** cobertura de 401, alumno 403, owner 200, `admin_sede` 200 en su sede y 403 con `code: "BRANCH_OUT_OF_SCOPE"` en otra:

```typescript
const ajena = await get(adminSedeTok, { branchId: String(branchB) });
expect(ajena.status).toBe(403);
expect(JSON.parse(ajena.raw).code).toBe("BRANCH_OUT_OF_SCOPE");
```

**Privacidad (548-571):** el test actual afirma que la respuesta NO trae `userId`/`firstName`/`lastName`. **Las listas de la 231 sí traen nombres**: invertir esa afirmación solo para las rutas de listas, y mantenerla para las de números (REQ-03 vs REQ-13 de forma). Es un test que hay que reescribir con intención, no borrar.

### Helpers de sembrado disponibles

| Helper                                                                                                                              | Archivo                            | Para qué                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seedAttendance(app, {memberId, branchId, scheduleId, sessionDate, source?, checkedInAt?})`                                         | `test/aura/_gift-fixtures.ts:257`  | **Inserta `attendance` con `tenant_id` explícito vía `app.dbPool.query`** (la tabla es strict). `source` = `qr`/`manual`/`wellhub`/`wellhub_manual`. Devuelve el id (se usa como `giverAttendanceId`).                                                                                                                                                                                                                 |
| `seedGift(app, {...})`                                                                                                              | `test/aura/_gift-fixtures.ts`      | Regalo en `aura_gifts`; `giverKind: "profe"` setea `coachGiftDate`; `status: "anulado"`.                                                                                                                                                                                                                                                                                                                               |
| `seedGiftClass`, `seedMember`, `seedMemberWithPlan`, `setCommunityParts`                                                            | `test/aura/_gift-fixtures.ts`      | Clase + sede con zona propia (`tz`), alumno, preferencias.                                                                                                                                                                                                                                                                                                                                                             |
| `seedMemberWithPlan`, `seedActiveMember`, `seedSchedule`, `seedEncuentro`, `seedInscripcion`, `ownerToken`, `ENC_CTX`, `localToday` | `test/encuentros/_fixtures.ts`     | Alumnos activos, horarios, encuentros e inscripciones.                                                                                                                                                                                                                                                                                                                                                                 |
| `createTestMember`, `createStaffUser`, `createTestPlan`, `getAuthToken`, `cleanAllTestData`, `todayStr`, `dateOffsetStr`            | `test/helpers.ts`                  | `createTestMember` fija `branchId: 1` por defecto. `cleanAllTestData` borra todo (`TABLES_TO_CLEAN` ya incluye `memberLogins`, `deviceTokens`, `sharePieces`; verificar `communityListOpens`, `communityUsageDays`, `auraGifts`, `memberNotifications`, `encuentro*`).                                                                                                                                                 |
| `arrancarApp`, `usosDe`, `USO_CTX`                                                                                                  | `test/community-usage/_helpers.ts` | `arrancarApp(app, token, {platform, appVersion})` pega `GET /api/auth/me` y deja `member_logins.platform`/`app_version` reales. Para **fechar** un login (el `logged_in_at` real es "ahora") no hay helper: insertar `schema.memberLogins` a mano con `tenantValues(ctx, {userId, loggedInAt: buildClassDateTime(dia, "23:30", TZ), platform, appVersion})`. No hay precedente de test que lo haga; es un hueco menor. |
| `seedSecondTenant`, `limpiarSegundoGimnasio`, `TENANT_TEMPLO`, `TENANT_DOS`                                                         | `test/fixtures/second-tenant.ts`   | El segundo gimnasio para los casos de aislamiento.                                                                                                                                                                                                                                                                                                                                                                     |

**Un test con roles, sede y fechas relativas parecido:** `test/analytics/member-flows.test.ts:715-790` (gestión 200 / recepción 403 en `churned-members`, "TZ note: toda fecha se deriva con SQL de `CURDATE()`") y `community.test.ts` (el de arriba). Para la matriz de roles de L-03 copiar el bloque de `member-flows.test.ts:715-790` y cambiar los esperados (gestión **403**).

**Test de forma (REQ-13):** recorrer el JSON y, para toda clave `percentage` o `pct`, exigir `numerator` y `denominator` hermanas. Modelo conceptual: el test de privacidad (`community.test.ts:548-571`) que recorre `raw`.

**Reglas del repo para tests:** no correr tests locales (CI); sí `tsc` (memoria `feedback_tests_run_in_ci_not_local`). Comando de tipos de la API: `cd el-templo-api && pnpm exec tsc --noEmit`. Tipos de los tests: `pnpm typecheck:tests` (`tsx src/db/scripts/test-check.ts`).

---

## 8. Admin

### `components/analytics/ComunidadTab.vue` (255 líneas) — qué es hoy y qué se queda

Props `{ data: CommunityAnalytics | null; loading: boolean; error?: boolean }`; tres estados (`loading` skeleton, `error`, `!data`) y luego `<template v-else>` con 4 secciones que **se van todas** (Q-01): participación (cards), Aura por semana (`<Bar>`), tabla de encuentros (`q-table`), Ágora (cards). **Lo reaprovechable:** el esqueleto de estados (líneas 1-14) y el estilo de sección: `text-subtitle1 text-weight-medium q-mb-xs` + `text-caption text-grey-7 q-mb-sm` + `q-card flat bordered`. Cero `chart.js`/`vue-chartjs`/`COLORS` en la versión nueva (REQ-15).

### `pages/AnaliticasPage.vue` (947 líneas)

| Lugar                                                   | Líneas                   | Qué es                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Filtros globales (país owner, sede, plan, turno, rango) | 12-111                   | Un solo bloque de `q-select`/`q-btn-dropdown`.                                                                                                                                                                                                                                       |
| `showTurnoFilter`                                       | 58 (uso) / 480-482 (def) | **Precedente para ocultar un filtro por pestaña**: `computed(() => activeTab.value === 'conversion' \|\| ... 'frecuencia')`. Para Comunidad: ocultar **Plan**, **Turno** y el **rango de fechas** (los reemplaza el selector de quincena) con el mismo patrón (`v-if` + `computed`). |
| KPIs (3 cards)                                          | 114-218                  | `fetchKpis` se llama en cada `onFilterChange` (906-908) y usa el rango de fechas: los KPIs de arriba **siguen mostrando el mes** aunque la pestaña use quincenas. Decidir si se ocultan en Comunidad.                                                                                |
| `<q-tab name="comunidad">`                              | 256                      | Etiqueta "Comunidad", ícono `diversity_3`.                                                                                                                                                                                                                                           |
| `<q-tab-panel name="comunidad">`                        | 330-333                  | `<ComunidadTab :data="communityData" :loading="loadingComunidad" :error="errorComunidad" />`.                                                                                                                                                                                        |
| `communityData`, `loadingComunidad`, `errorComunidad`   | 621-623                  | refs de la pestaña.                                                                                                                                                                                                                                                                  |
| `fetchComunidad`                                        | 825-838                  | molde con `try/catch (err: unknown)`, `log.error(..., { error: message })`, `errorComunidad`.                                                                                                                                                                                        |
| `fetchTabData`                                          | 880-904                  | `case 'comunidad': await fetchComunidad();` (900-901). Para el patrón de "dos fetch en una pestaña" ver `case 'frecuencia'` con `Promise.all`.                                                                                                                                       |
| `currentFilters`                                        | 574-583                  | `{ branchId, country (solo owner), dateFrom, dateTo, planId }`.                                                                                                                                                                                                                      |
| `branchScoped`                                          | 591                      | `isBranchScopedRole(...)`: `admin_sede` no tiene "Todas las sedes", se le preselecciona la primera (`fetchBranches`, 405-423). Las llamadas siempre llevan `branchId`.                                                                                                               |

**Qué filtros aplican a Comunidad:** `country` (owner) y `branchId` sí. **No aplican** `planId` (el API actual ya lo ignora silenciosamente: no está en `analyticsQuerystring`), `turno`, ni `dateFrom/dateTo`. La quincena se elige en la propia pestaña, no con el rango global (D-01: "nunca una en curso").

### `composables/useAnalyticsApi.ts`

**Molde del pedido (377-392):**

```typescript
async function getCommunity(
  filters: AnalyticsFilters = {},
): Promise<CommunityAnalytics> {
  loading.value = true;
  error.value = null;
  try {
    const { data } = await api.get<CommunityAnalytics>(
      "/admin/analytics/community",
      {
        params: buildParams(filters),
      },
    );
    return data;
  } catch (err: unknown) {
    error.value = extractError(err, "Error cargando comunidad");
    throw err;
  } finally {
    loading.value = false;
  }
}
```

`buildParams` (36-47) copia solo las claves conocidas de `AnalyticsFilters` (`types/analytics.ts:776`): para `quincena`/`group` hay que **sumar los campos al tipo y a `buildParams`**, si no se descartan en silencio. El composable expone `cleanup()` (CLAUDE.md: "no `onUnmounted` adentro") y la página lo llama en `onUnmounted` (941-944).

### Lista de personas: panel con búsqueda y enlace a la ficha

No hay en el repo un diálogo/panel con **buscador + tabla + enlace a ficha** juntos. Piezas disponibles:

- **Tabla con enlace a la ficha (el análogo directo):** `components/analytics/BajasDelMesCard.vue`
  ```vue
  <a
    class="text-primary cursor-pointer"
    @click="goToMember(slotProps.row.userId)"
  >
    {{ [slotProps.row.firstName, slotProps.row.lastName].filter(Boolean).join(' ') }}
  </a>
  ```
  ```typescript
  const router = useRouter();
  function goToMember(userId: number) {
    void router.push(`/alumnos/${userId}`);
  } // :251-253
  ```
  Ruta de la ficha: `router/routes.ts:166` `alumnos/:userId`.
- **Diálogo con lista de personas y estados de carga/error:** `components/comunidad/EncuentroAnotadosDialog.vue` — `q-dialog :model-value` + `@update:model-value`, `loadState: 'idle'|'loading'|'ready'|'error'`, skeleton, `q-banner` con botón de reintento, `q-markup-table`, "un contador descarta las respuestas viejas si se abre otra con una en vuelo" (cabecera, líneas 1-7). Copiar ese contador anti-carrera.
- **Búsqueda por nombre:** el repo **no usa** el prop `filter` de `q-table` en ninguna parte (grep vacío). El patrón vigente es un `ref('')` + `computed` que filtra las filas (`components/caja/MovEgresosTab.vue:421` `filteredRows`, `components/renovaciones/RenovacionesTab.vue:204`). Para 949 filas sin paginar en el servidor, filtrar en cliente con `computed` sobre `nombre` normalizado (minúsculas, sin tildes). La maqueta (`231-MAQUETA-sin-datos.html:62`) define el panel: `<aside role="dialog">` con `input#busca` "Buscar por nombre", y columnas **Alumno · Sede · Vino · Por qué está acá**. Hay que mapear eso a `q-dialog position="right"` o `q-drawer`.
- **Teléfono con copia:** `components/seguimiento/CopyPhoneButton.vue` (en `BajasDelMesCard`). No lo pide la 231.

### Descargar números (T-03)

**Molde:** `BajasDelMesCard.vue:179-198 onExportChurned` + `utils/download-blob.ts:8-17`:

```typescript
const blob = await analyticsApi.exportChurnedMembers({ ... });   // responseType: 'blob'
downloadBlob(blob, `bajas-${churnedMonth.value}.xlsx`);
```

Para el JSON: **no hace falta un endpoint nuevo**; el mismo JSON que ya tiene la pantalla se baja con `downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'comunidad-<quincena>.json')`. Mostrar un error con `$q.notify({ type: 'negative', message })` (patrón de `BajasDelMesCard.vue:194-198`). Si las listas son rutas aparte, "Descargar números" tiene que incluir las listas o dejar claro qué contiene (T-03 compara "los números que devuelve el endpoint").

### Tipos (`types/analytics.ts:885-940`)

El bloque entero (`CommunityParticipation`, `CommunityAuraWeek`, `CommunityAuraTotals`, `CommunityEncuentroRow`, `CommunityAnalytics`) se reemplaza. Nadie más lo importa (`grep`: solo `ComunidadTab.vue` y `useAnalyticsApi.ts`).

### Tests del admin y tipos

- **El admin no tiene runner de tests.** `el-templo-admin/package.json` no declara `vitest` ni script `test`; los `__tests__/*.test.ts` existentes (p. ej. `src/utils/__tests__/regalos-por-profe.test.ts`) llevan `// @ts-expect-error TS2307 vitest no está instalado en el admin` y **CI no los corre**. Instalar vitest está prohibido sin preguntar (memoria `feedback_no_auto_install_deps`). Consecuencia: **la lógica con riesgo (franjas, umbrales, "se sostiene") vive en el API** (módulo de definiciones + tests de integración); el admin solo renderiza lo que el API ya decidió, y REQ-17 se valida en pantalla contra la maqueta.
- **Typecheck del admin:** CI no lo corre (`.github/workflows/ci.yml` `admin-check`: lint con `continue-on-error`, audit, build). Comando a mano: `cd el-templo-admin && npx vue-tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` (hay ~21 errores preexistentes: comparar antes y después, no exigir 0). **En este worktree `el-templo-admin/node_modules` no existe**: enlazarlo antes de cualquier `npx` (memoria `feedback_worktree_enlazar_node_modules_antes_de_npx`; candidato `/home/franco/projects/el-templo/el-templo-admin/node_modules`).
- Lint: `cd el-templo-admin && pnpm run lint`. Build: `pnpm run build` (esbuild, no chequea tipos).
- Reglas de CLAUDE.md para el admin: `createLogger()` de `src/utils/logger.ts` (nunca `console.*`), sin `any`, `catch (err: unknown)`.

### Tabla única de "sin medir" (T-06)

Sin análogo exacto; el estilo es `constants/encuentros-copy.ts` (`ENCUENTROS_ADMIN_COPY`: un objeto exportado de textos del admin que los componentes importan como `COPY`). La tabla `{ función, paso, razón, desde }` puede vivir en el **API** (para que "Descargar números" y los tests la vean) y viajar en la respuesta; el admin solo la muestra. Así, cuando la 230 tenga datos, el cambio es en un solo lugar y sin tocar el admin.

---

## 9. Lo que se retira, con todos sus usos

### Dentro de la API (`aura`)

| Qué                                                                                                            | Dónde                                    | Línea(s)                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `weeklyGiftUsage` (función)                                                                                    | `src/modules/aura/gift-admin-queries.ts` | 250-346                                                                                                 |
| `WeeklyGiftUsage` (interface), `GIFT_USAGE_WEEKS`                                                              | idem                                     | 88-95, 63                                                                                               |
| `weekStartSql`                                                                                                 | idem                                     | 241-243 (lo importa también `analytics/community-service.ts:48`)                                        |
| import `weeklyGiftUsage` y llamada en `Promise.all`                                                            | `src/modules/aura/gift-admin-routes.ts`  | 52, 206-215 (`return { items, truncated, weeks }` → sin `weeks`)                                        |
| `weeks` en el schema de respuesta (`required` + `properties`) y la mención "medición de las últimas 4 semanas" | `src/modules/aura/gift-schemas.ts`       | 415-420 (docblock), 429, 470-486                                                                        |
| `giversPct` (queda sin usar)                                                                                   | `src/modules/aura/gift-rules.ts`         | 143-146                                                                                                 |
| Tests de la medición ("6 y 7") y `weeks` en el cuerpo                                                          | `test/aura/gifts-admin-list.test.ts`     | 70-90 (tipos), 467-475, 480-575 (`describe "medición de las últimas 4 semanas (D-21)"`: casos 6, 7, 7b) |
| Test de `giversPct`                                                                                            | `test/unit/aura-gift-rules.test.ts`      | import en línea 30 y su `describe`                                                                      |
| Comentarios de cabecera ("Dos lecturas... `weeklyGiftUsage`: la medición", regla D-21)                         | `gift-admin-queries.ts`                  | 1-31                                                                                                    |

Los demás consumidores de `/gifts` (la lista `items`) no cambian. Ningún test ISO-03 toca `/api/admin/aura/gifts` (la ruta es `templo-module`, ver `iso-01-manifiesto.test.ts:491-502`).

### Dentro del admin

| Qué                                                                                    | Dónde                                     | Línea(s)                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bloque "Cómo se está usando" (`<q-card data-test="regalos-usage">`)                    | `src/components/comunidad/RegalosTab.vue` | 159-190                                                                                                                                                    |
| `const weeks = ref<GiftWeek[]>([])` y `weeks.value = response.weeks`                   | idem                                      | 561, 636                                                                                                                                                   |
| import `type GiftWeek`                                                                 | idem                                      | ≈392                                                                                                                                                       |
| `weekLabel` en el import `{ pad2, parseYmd, weekLabel }`                               | idem                                      | 400 (**no** borrar `weekLabel` de `utils/ymd.ts`: lo usa `RegalosPorProfeCard.vue:25,147`; solo sacarlo del import de `RegalosTab` si ya nadie lo usa ahí) |
| `GiftWeek` y `weeks: GiftWeek[]` en `AdminGiftsResponse`                               | `src/composables/useAuraGiftsApi.ts`      | 33-47                                                                                                                                                      |
| Skeleton de carga compartido con "usage" (`loadState === 'loading'` dentro del bloque) | `RegalosTab.vue`                          | 164-168 (propio del bloque; los otros skeletons se quedan)                                                                                                 |

**No se tocan** (P-12/Q-03): `RegalosPorProfeCard.vue`, `DarAuraCard.vue`, `FotosTab.vue`, `EncuentrosTab.vue`, `EncuentroPanel.vue`, `EncuentroWizard.vue`, `EncuentroAnotadosDialog.vue`, `AuraGrantsHistory.vue`, y `RegalosTab.vue` salvo el bloque y las 3 líneas de arriba.

### Comunidad de Analíticas (Q-01)

| Qué                                                                                                                                                                                                                                                                 | Dónde                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /community`, `communitySchema`, `CommunityAnalyticsService` (clase `community-service.ts`), tipos exportados `CommunityParticipation`, `CommunityAuraWeek`, `CommunityAuraTotals`, `CommunityEncuentroRow`, `CommunityAgora`, `CommunityAnalytics`, `mondayOf` | `analytics/routes.ts`, `schemas.ts:1358-1436`, `analytics/community-service.ts` |
| `test/analytics/community.test.ts`                                                                                                                                                                                                                                  | (usa `mondayOf`)                                                                |
| Entrada de manifiesto + `describe` ISO-03 + conteos                                                                                                                                                                                                                 | sección 6                                                                       |
| `ComunidadTab.vue` sección por sección, `getCommunity`, bloque de tipos                                                                                                                                                                                             | admin                                                                           |

`AgoraSeenAt`/`memberProfiles.agora_seen_at` y `encuentrosInRange` desaparecen del módulo analytics (la tabla de encuentros ya no se muestra); las lecturas de `scheduling/community-consent` y `community-visibility` **no** se tocan porque las usan el Olimpo y las listas de anotados.

---

## 10. T-03: verificación independiente contra prod

### El script de solo lectura (`roq.sh`)

**Fuente:** `/home/franco/projects/el-templo/.docs/comunidad-2026-12-21/consultas/roq.sh` (fuera del repo; **no ejecutarlo desde un plan sin OK del usuario**, memoria `always_ask_before_ssh`/`ssh_solo_lectura_ok`)

```bash
f="$1"; shift
{ echo "SET SESSION TRANSACTION READ ONLY; SET SESSION max_execution_time=30000;"; cat "$f"; } | \
ssh -i ~/.ssh/eltemplo-key.pem -o ConnectTimeout=20 -o BatchMode=yes ubuntu@54.21.0.171 '
E=/var/www/api/.env.production
g(){ grep -E "^$1=" "$E" | head -1 | cut -d= -f2- | sed -e ... ; }
H=$(g DB_HOST); P=$(g DB_PORT); U=$(g DB_USER); export MYSQL_PWD=$(g DB_PASSWORD)
mysql -h "$H" -P "${P:-3306}" -u "$U" --default-character-set=utf8mb4 '"${*:---table}"' eltemplo'
```

Propiedades a respetar al escribir los `.sql`: (a) recibe **un archivo**, antepone dos `SET` y lo pasa por stdin; (b) opciones de `mysql` al final (`--batch --skip-column-names` para comparar por máquina; el default es `--table`); (c) la sesión es READ ONLY con tope de 30 s por consulta (con las ~4.000 asistencias y 6.000 aperturas hay margen, pero **un `SELECT` por número**); (d) base `eltemplo`, `tenant_id = 1` literal en los SQL (los de `consultas/x_*.sql` ya lo hacen); (e) las credenciales no se imprimen.

**Parámetros de la quincena:** el archivo puede usar variables de sesión (`SET @desde='2026-12-07'; SET @hasta='2026-12-20';` al principio) porque `roq.sh` las pasa en el mismo stream. **Pero** el pool de test (`app.dbPool.query`) no tiene `multipleStatements`: un archivo con varios `;` falla en el test de integración. Para que **el mismo archivo corra en test y en prod**, escribirlo como **un solo `SELECT`** con `{{desde}}`/`{{hasta}}` sustituidos por quien lo corre (o un solo `SELECT` con subconsulta que calcule las fechas de `CURRENT_DATE`). El precedente que corre el archivo tal cual en el test es `control-query.test.ts:90-105` (`readFileSync(SQL_FILE)` + `app.dbPool.query`).

### El antecedente `community_usage_control.sql`

**Fuente:** `el-templo-api/src/db/scripts/community_usage_control.sql` (60 líneas)

- Cabecera de comentarios `--` que explica **qué mide, cómo leerlo y qué NO es** ("personas no se suma entre días ni entre plataformas"); un único `SELECT` al final; `WHERE tenant_id = 1`; fechas devueltas como texto con `DATE_FORMAT(..., '%Y-%m-%d')` "para que ningún cliente les corra la hora"; vive en `src/db/scripts/` "a propósito: el runner de migraciones solo lee `migrations/`, así que nunca se aplica solo".
- Su test (`control-query.test.ts`) siembra con las funciones reales del API (`recordCommunityUse`, `arrancarApp`), corre el **archivo** y compara con `toEqual`; también verifica que el archivo sea de solo lectura separando código de comentarios con `partes()` (62-76): replicarlo para exigir que ningún `.sql` de verificación contenga `INSERT/UPDATE/DELETE/ALTER/DROP/CREATE/TRUNCATE`.
- Gotcha: nunca tocar `time_zone` de la sesión antes de correrla.

**Reglas para los SQL de T-03 (derivan de P-07 y T-03):** escribirlos **desde las definiciones del contexto, no desde el código del servicio** (si copian la lógica del servicio, la verificación no es independiente): partir de `consultas/x_*.sql` + `consultas/grupos.py` (que ya implementa los grupos en Python como segunda implementación) y adaptar a D-09 (fechas por `session_date` para regalos, no por `created_at`). Un `.sql` por número (grupos por quincena, movimiento, a un paso x2, vuelta por función, cada paso de cada embudo, cada corte).

**Ubicación sugerida:** `el-templo-api/src/db/scripts/community_verification/` (los `.sql` no los escanea ningún lint; los `.ts` bajo `src/**` y `scripts/**` sí entran al lint de tenancy, así que el comparador, si es `.ts`, no debe tocar la base: solo ejecuta `roq.sh` y lee JSON). Convención de salida del repo para CLI de verificación: **0** OK, **1** hay diferencias, **2** error de uso o de conexión (`verify-tenant-uniques.ts`, `require-tenant.ts:30-33`). El criterio de cierre (REQ-16): cero diferencias, guardado en el cierre de la fase.

---

## Patrones compartidos

### Autorización de cada ruta nueva

**Fuente:** `analytics/routes.ts:1111-1115`. **Aplica a:** todas las rutas de la 231.

```typescript
preHandler: [
  requireAdminAnalytics,
  requireBranchAccess({ from: "query.branchId", optional: true }),
  enforceBranchScope({ from: "query.branchId" }),
],
```

### Tenant en cada acceso

**Fuente:** `community-service.ts:194-229`. **Aplica a:** todo servicio y toda subconsulta.

```typescript
and(
  tenantWhere(schema.users, ctx),
  eq(schema.users.role, "member"),
  isNull(schema.users.deletedAt),
  ...scope,
);
// y en cada join:  and(tenantWhere(schema.branches, ctx), eq(schema.branches.id, schema.users.branchId))
```

`ctx` solo sale de `assertTenant(request.scope, "<dónde>")` (nunca de query, body ni JWT).

### Manejo de errores en la ruta

**Fuente:** `routes.ts:1129-1131`. **Aplica a:** todos los handlers.

```typescript
} catch (err: unknown) {
  handleServiceError(err, reply, request.log, "get community");
}
```

`assertTenant` lanza `AppError(403, TENANT_UNRESOLVED)`, que ese mismo handler mapea: no hace falta try/catch extra.

### Logging

Pino: `this.log.debug({ ... }, "analytics community computed")` (`community-service.ts:160-163`) y `request.log`. Nunca `console.*` (CLAUDE.md).

### Fechas sin UTC

`todayInTz(tz, date)` sobre cada instante; `attendance.session_date`/`aura_gifts.session_date` ya son locales; sumar días con `addDays`; semana Mon-Dom con `giftWeekRange`. Prohibido `rangeConditions` sobre columnas `timestamp` (compara contra `YYYY-MM-DD` en UTC) y `getWeekRange` (Mon-Sáb).

### Forma de respuesta

Todo campo declarado en el schema (fast-json-stringify descarta lo no declarado); todo porcentaje con numerador y denominador; "sin medir" como objeto con razón, nunca `0` ni `null` mudo.

---

## Sin análogo

| Archivo / parte                                                                            | Rol                           | Flujo            | Motivo                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------ | ----------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Comparación "ajustada" por franjas (D-07) y marca "se sostiene" entre dos quincenas (D-08) | service (cálculo estadístico) | transform        | No hay en `analytics/` ninguna estandarización por mezcla de franjas. Lo más cercano en espíritu es `kaplan-meier.ts` (puro, bien probado) y `breakdowns.ts`. El planificador debe tomar la definición del contexto y el análisis (`consultas/b7_cortes.py`, `b1_tabla.py`) como especificación. |
| Panel de personas con buscador                                                             | component                     | request-response | Ver sección 8: hay piezas (tabla + `goToMember` + diálogo con estados) pero ningún componente que las junte con búsqueda.                                                                                                                                                                        |

## Metadatos

**Alcance de la búsqueda de análogos:** `el-templo-api/src/modules/{analytics,aura,community-usage,scheduling,share,shared,encuentros,notifications,segmentation,conquer,referrals,auth}`, `el-templo-api/src/db/{schema,scripts}`, `el-templo-api/test/{analytics,aura,encuentros,community-usage,tenancy,fixtures,helpers.ts,tenant-manifest.ts}`, `el-templo-admin/src/{pages,components/analytics,components/comunidad,composables,types,utils,constants,router}`, `.github/workflows/ci.yml`, y de solo lectura `/home/franco/projects/el-templo/.docs/comunidad-2026-12-21/consultas/`.
**Archivos leídos:** ~60.
**Fecha de extracción:** 2026-12-22.
**No se ejecutó nada** contra prod ni contra la base de test; no se modificó código fuente ni se hicieron commits (solo este archivo).
