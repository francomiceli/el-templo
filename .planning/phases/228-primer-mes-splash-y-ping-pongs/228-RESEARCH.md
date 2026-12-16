# Phase 228 — Research (barrido del 2026-12-15)

Condensado de tres barridos de solo lectura (API, app + admin, los 7 HTML) sobre `feat/primer-mes`, más consultas de solo lectura a prod y los tests de caracterización. Las líneas son aproximadas (±5): **leer el archivo antes de tocar**. Rutas relativas a la raíz del repo.

Abreviaturas: `API` = `el-templo-api/src`, `APP` = `el-templo-app/src`, `ADM` = `el-templo-admin/src`.

## 1. La marca vieja (`member_profiles.onboarding_completed_at`)

- Schema: `API/db/schema/member-profiles.ts:68`. Nullable. La fila de `member_profiles` NO existe hasta que algo la crea (intro-stories `auth/routes.ts:1600`, `comienzo/service.ts:213`, `aura/celebration-service.ts:170,290`, `agora-seen.ts:56`, `scheduling/community-service.ts:522,583,630`, `profile-photo-service.ts:1237`). **Fila sin marca es un estado normal.**
- Única escritura viva: `API/modules/onboarding/service.ts:99-224` (`completeOnboardingV2`). Claim atómico `UPDATE … WHERE onboarding_completed_at IS NULL` (`:139-149`); si no gana, `isRepeat` y no da Aura (`:174`). El +5 (`AURA_AMOUNTS.onboarding`, `aura/amounts.ts:26`, `sourceType: "onboarding_completion"`) NO tiene referencia ni UNIQUE en el ledger: la única defensa es el claim.
- Lecturas: login `auth/routes.ts:805-819` (devuelve en `:861`), `/auth/me` `:1117-1144` (devuelve `:1266`), magic link `campaigns/magic-link-service.ts:213-224` (devuelve `:276`), ficha admin `members/routes.ts:818-847`, crons `jobs/notification-cron.ts:262` (`runMorningEnergyForTenantTz`, `:240`) y `:745` (`runBatchSegmentRecalculationForTenant`, `:721`). `POST /auth/register` NO devuelve `onboardingCompleted`.
- `/onboarding/complete` (`onboarding/routes.ts:47-109,146`): 5 campos requeridos con `enum` cerrado → 400 si falta uno. `additionalProperties:false` = descarte silencioso (Ajv default `removeAdditional`), no 400. `goal` no se persiste. `/onboarding/analytics` (`:223`): `eventType` ENUM de 5, `questionIndex` máx. 4, escribe siempre `tenant_id` default.
- Módulo `templo-onboarding` detrás de flag (`modules-boot.ts:118-123`, `shared/modules.ts:39`).

## 2. El comienzo (fase 222.1) — base de Tu camino

- `API/modules/comienzo/` (registrado en `app.ts:337`): `GET /api/members/comienzo/state` (`routes.ts:48`), `POST …/sections/:section/read` (`:67`), `POST …/close` (`:103`). Response schema estricto de 7 campos (`schemas.ts:487-513`): Fastify recorta lo no declarado.
- Estado en 4 columnas de `member_profiles` (`member-profiles.ts:127-134`, migración `0377_comienzo.sql`): `comienzo_read_count`, `comienzo_classes_at_last_read`, `comienzo_completed_at`, `comienzo_closed_at`.
- Elegibilidad: `service.ts:237-306`, `rules.ts:50-61`. Rol `member` + existe `comienzo.desde` + inicio ≥ fecha. Inicio = menor entre primera membresía paga (sin planes de prueba; importadas a $0 cuentan) y primera asistencia Wellhub (`accionables/member-start.ts`, `loadFirstStartDates`).
- Config: `comienzo/settings.ts:145-169` lee `tenant_settings` (`db/schema/tenants.ts:73-86`, UNIQUE `(tenant_id, setting_key)`). Sin fila o inválida → nadie (fail-closed + warn). Sembrada por la 0377 solo para tenant 1.
- Progreso: `rules.ts:82-129`. Clases = `countClassesSinceStart` (asistencias desde el inicio, sin las de reserva de prueba, sin tope de fecha).
- +20: `service.ts:420-438`, `awardInTransaction` con `referenceType:"comienzo"`, `referenceId = userId` → UNIQUE del ledger, una vez en la vida; clave duplicada se absorbe. Sin `templo-gamification` no se otorga.
- El profe ve «Tu camino N/7»: `accionables/rules.ts:323-324`, desde `comienzo/progress.ts:238`.
- Decisiones de la 222.1 que siguen vigentes para el camino VIEJO: D-04, D-05, D-06, D-10, D-12, DP-2 a DP-17 (`.planning/phases/222.1-el-comienzo/222.1-CONTEXT.md` y `222.1-DECISIONES-PLANIFICADOR.md`). Para el camino NUEVO, F-02 reemplaza D-04 y DP-2. D-06 (desde cuándo se cuentan las clases) sigue igual.
- Tests: `test/comienzo/comienzo-routes.test.ts`, `comienzo-service.test.ts`, fixture `test/fixtures/comienzo-desde.ts` (DP-15: `tenant_settings` no se limpia en `cleanAllTestData`: fijar y restaurar).

## 3. Cola de avisos del servidor

- `GET /api/communications/me/prompt` (`communications/routes.ts:402-427`): un solo `kind` por apertura. Orden fijo en `communications/prompt-service.ts:150-181`: plan por vencer → pieza de compartir (solo con `?pieces=1`) → aviso del staff → valoración → mejora.
- Response schema con enum de `kind` (`communications/schemas.ts:355-397`): un `kind` nuevo hay que declararlo. Precedente de capacidad: `?pieces=1` («una app vieja se rompería»).
- La app: `APP/stores/useAvisosStore.ts:138-166` (`evaluate`), llamado desde `APP/layouts/MainLayout.vue:395-407` con la compuerta `gate==='clear'`. Un `kind` desconocido se ignora (`:54-65`).
- Valoración: última asistencia `confirmado` con clase dentro de 48 h (`ratings/service.ts:55,359`).

## 4. La app: entrada

- Guard: `APP/router/guards.ts:68-128` (`resolveGuardRedirect`, pura), adaptador `APP/router/index.ts:27-53`. Regla del cuestionario: `:104-112`. `onboardingCompleted` = `profile?.onboardingCompleted ?? false` (`APP/stores/useUserStore.ts:329`). `markOnboardingComplete()` es local (`:505-509`).
- Boot: orden en `el-templo-app/quasar.config.js:28-39` (`sentry, axios, auth, attribution, modules, notify, push-notifications, deep-links, share-resume, staging-marker`). `APP/boot/auth.ts:117-233` (`runAuthBoot`): topes de 8 s (`APP/utils/with-timeout.ts`), modo optimista con `markProfileStale`. `router/index.ts:36-38` reintenta el perfil en cada navegación.
- Login: `APP/pages/LoginPage.vue:205-226`; registro `RegisterPage.vue:427`; store `APP/stores/useAuthStore.ts:49-81`.
- Magic link: `APP/composables/useMagicLink.ts:123-200` (bypass en memoria `:76`, `:181`), `APP/boot/deep-links.ts:76-143`, `APP/utils/deep-link-route.ts:31-57`, web `MagicLinkPage.vue:245-267`. `pendingRoute` se consume en `APP/modules/progression/pages/MiTemplo.vue:842-846`.
- 401: `APP/boot/axios.ts:441-506` (`createAuthErrorHandler`), `onRedirect` `:530-541`. La instancia de axios solo manda `Content-Type` (`:266-272`): no hay header de versión.
- Cuestionario: `APP/modules/onboarding/` (`pages/OnboardingPage.vue`, `composables/useOnboardingApi.ts:39-76`, `components/OnboardingBackground.vue`, `types.ts`). Ruta de nivel raíz sin layout (`modules/onboarding/routes.ts:3-10`, registrada en `APP/boot/modules.ts:43`).
- Versión: `APP/utils/app-version.ts` (`getAppVersion()`), hoy usada solo por el consentimiento.

## 5. La app: lo que salta solo (todo en `APP/layouts/MainLayout.vue`)

- Compuerta: `APP/stores/useCommunityConsentStore.ts:43-53` + `APP/utils/community-consent-view.ts:21-28` (rutas donde espera: `onboarding`, `check-in`, players, etc.). **Una ruta nueva a pantalla completa hay que sumarla a esa lista.**
- Guía: `APP/modules/guia/intro-auto-open.ts:63-79` + `MainLayout.vue:521-541`. Con `comienzo==='card'` hace `skip`.
- Permiso de push (`components/PushPermissionDialog.vue:119-126`), dirección (`AddressPromptDialog.vue:40-131`), reseña de tienda (`MainLayout.vue:496-501`), globo del QR (`:604-619`): cada uno por su cuenta, sin cola.
- No hay gate de versión mínima ni aviso de actualización.

## 6. La app: Tu camino hoy

- Tarjeta: `APP/modules/progression/components/ComienzoCard.vue`; store `APP/stores/useComienzoStore.ts:38-124`; tipo `APP/types/comienzo.ts:10-24`; vista `APP/utils/comienzo-view.ts:81-83`; slot en `MiTemplo.vue:56-70` + `modules/progression/utils/mi-templo-slots.ts`. Se carga en `MainLayout.vue:406,481` y `MiTemplo.vue:824`. Falla → no aparece (fail-open).
- Contenido viejo: `APP/modules/guia/comienzo-sections.ts:47-140`, `comienzo-content.ts`, `empeza-aca-content.ts`. Visor: `APP/modules/training/pages/GuiaPage.vue:320-375`. Rutas `guia` y `guia-inicio`: `APP/modules/training/routes.ts:101,112`.
- El método: `APP/modules/anatomy/pages/GuiaHomePage.vue:10-45,186-203`.
- Flag `ANATOMIA_ALUMNOS_ENABLED` (`APP/config/featureFlags.ts:55`), hoy `true`.

## 7. Sentry y logger (app)

- `APP/boot/sentry.ts:54-73`: sin `setUser`, sin tags, sin `release`. `APP/utils/logger.ts:28-45`: solo `error()` va a Sentry.

## 8. Admin

- Avatar: `ADM/pages/AlumnosPage.vue:196-206,300-309,700-707`, `ADM/pages/AlumnoDetailPage.vue:91-97`, `ADM/types/member.ts:139-163`. API: `members/service.ts:387-404,495-496,2606-2622`, `members/routes.ts:813,857`.
- «Sin asistencia»: pestaña `inactivos` de `ADM/pages/ReportesPage.vue:65,533-624`.
- Accionables del profe leen `age_range`, `training_background`, `pain_point`, `training_frequency` (`API/modules/accionables/rules.ts:218-242`, `scheduling/service.ts:772`, `attendance/service.ts:853`).

## 9. Rutas y formatos (El método)

- No hay endpoint de catálogo para la app. `formats`: `API/modules/sessions/routes.ts:58-71` carga nombre y descripción en un `Map` al arrancar; viaja dentro de cada bloque (`sessions/session-response.ts:50`). 50 formatos en prod, 39 usados en `session_blocks`; hay descripciones sin tilde y en tú («Completa…», «maximo»).
- `routes.display_name` (`API/db/schema/routes.ts:15`, nullable): 31 rutas en prod (24 de fuerza + 7 fuera del árbol). HT, NC y QC sin `display_name`. La app las recibe solo dentro de `GET /api/tree-progress/me` (`tree-progress/service.ts:293-309`).
- Los textos de las rutas y los nombres que faltan los escribe Claude (F-03). **El ejecutor necesita la lista real de códigos y nombres: sale de la base (seed / migraciones del repo), no hay que inventarla.** Si un dato solo está en prod, el plan lo pide al orquestador (consulta de solo lectura).

## 10. Gates que rompen el CI si se olvidan

- Ruta nueva: `ENTRADAS_BASELINE = 663` en `test/tenancy/iso-01-manifiesto.test.ts:568` + alta en `test/tenant-manifest.ts` (ejemplo `:1299-1304`). `assertTenant` / `tenantWhere`; `con-05-sentinel.test.ts`, `con-06-lint.test.ts`, `pnpm lint:tenant`, `tenant-lint-allowlist.json`.
- Tabla nueva: `test/db/tenant-tables.test.ts` (`GYM_OWNED_TABLES.length` 150 `:164`, exentas 5 `:165`, total 155 `:169`), `test/migrations/0192-0195-tenant-columns.test.ts:209`, `test/migrations/0196-tenant-unique-contracts.test.ts:616,668,673`, y clasificar en `API/db/tenant-tables.ts`.
- ENUM de MySQL nuevo o ampliado: los tests que afirman «termina en X» rompen (`aura_transactions.source_type`, `aura_config`). El nombre físico de la columna del enum cambia por tabla.
- Migraciones: escritas a mano, numeradas después de la `0391`, registradas por `src/db/run-migrations.ts`. Sin `;` dentro de comentarios SQL. Nunca `drizzle-kit migrate` ni `db:push`. Cero datos de prueba (staging y prod comparten servidor). SQL junto al schema en el mismo commit.
- Fastify: los `required` y `enum` dan 400; los campos de más se descartan si el schema los prohíbe y pasan si no.
- Tests de la app: entorno `node`, sin jsdom ni `@vue/test-utils`. Componentes = funciones puras + tests de «source» (leer el `.vue` como texto). Los `tsconfig` solo incluyen `src/`.
- CI (`.github/workflows/ci.yml`): `app-check` (`:147-182`) hace lint y build, NO `pnpm test`. `api-test` corre 4 shards (`:132`). CI no typechequea app ni admin: `./node_modules/.bin/vue-tsc` local (el admin no lo tiene instalado).
- Deploy: `paths-filter` usa `event.before`; un fix solo de tests no despliega (ver skill `el-templo-change-control`).

## 11. Los 7 HTML (`.planning/sketches/06[3-9]-*/index.html`)

- Estructura común: `section.screen[data-s="N"]` en orden. Selectores: bienvenida `.close-wrap.welcome`; cierre `section.screen:has(.close-cta)`; apertura `section.cine` (solo 063, 8 `<p>` en 4 `.ph`); objetivo `section.goal` (063); dolor `section.pain` (065); pregunta `section.quiz[data-correct][data-ok][data-bad]`; kicker `.frame-line`; título `.q-title` (láminas, preguntas) o `.close-t` (bienvenida, cierre); párrafos `.body`; opciones `.opt`; pasos `.step`; imágenes `.shot img[alt]`; romanos `.romans i`; botones `.btn`, `.ghost`, `.skip`, `.hint`.
- Trampas al extraer: los `.mi` de las opciones de pregunta llegan vacíos, pero en 063 y 065 traen el literal `check_circle`; en `.step` el `.n` mete el dígito y en 064 el `.mi` mete `help_outline`; «¡Correcto!» y «Casi.» son literales del `<script>`; mayúsculas por CSS (`.close-t`, `.hint`, apertura) → comparar contra el DOM. Ignorar el andamiaje: `.controls`, `.note`, hash `p`, `r`, `f`, `cap`.
- Sin jsdom en el repo y sin dependencias nuevas (F-05): el test de contenido parsea el HTML con expresiones regulares o un parser mínimo propio, o corre en el entorno `node` con lo que ya haya instalado. **Verificar qué hay en `el-templo-app/node_modules` antes de elegir** (no instalar nada).
- Apertura de 063, tiempos en CSS: frases a 0,4 / 4,2 / 8,0 s, cierre «Tu cuerpo / es tu templo.» a 11,8 s, hint a 14,3 s, Ken Burns de 15 s.
- Tokens (`:root`, idénticos en los 7): `--charcoal #2e2a26`, `--terra #96593a`, `--btn-a #a35f3c`, `--btn-b #7e4529`, `--cream #f0e6d6`, `--cream-2 #e3c9a8`, `--cream-3 #c9bba6`, `--bronze #d4b896`, `--glass rgba(44,35,24,.78)`, `--sage #8fc79a`, `--neg #ff9b94`, `--gold-bright #f0d58f`. Tipos: Montserrat 700/800, Geologica 300/400/500, Cormorant Garamond 500 italic, Material Icons. Diferencia accidental: `.welcome .body` 290 px (064, 065) vs 320 px (066-069).
- Assets por sketch en `assets/` (fondos `bars-open.webp`, `bar-train2.webp`, `barra.webp`; capturas de la app `*-corta.webp`, `registro-del-dia.webp`, `entrenar-cuerpo.webp`, `oraculo-musculos.webp`). Capturas de referencia: `capturas/*.png` a 390×844, sacadas con el modo `#cap`.
- Capturas de la app construida: Playwright local en `~/tools/playwright` + Chrome del sistema (`browser.cjs`); ver memoria `reference_playwright_setup_local` y los planes `225-11-PLAN.md`, `197-22-PLAN.md`.

## 12. Tests de caracterización ya escritos (no cambiar sus afirmaciones)

Ver `228-PUERTAS.md`. API: `el-templo-api/test/entrada/puertas-de-entrada.test.ts` (24), `contrato-app-vieja.test.ts` (25). App: `el-templo-app/test/puertas-de-entrada.test.ts` (44), `puertas-de-entrada-arranque.test.ts` (23), `puertas-de-entrada-deep-link.test.ts` (15). Falla previa ajena: `el-templo-app/test/level-display.test.ts` (2 tests esperan 5 niveles y hay 6).

## 13. Propuesta de forma técnica (el outline fija los nombres finales)

- **Marcas en `member_profiles`** (columnas, sin tocar las viejas): `camino2_entered_at`, `camino2_splash_offered_at`, `camino_goal`. `pain_point` se reusa.
- **Avance del camino nuevo:** tabla nueva por alumno y paso (1 a 7): ofrecido, salteado, completado. UNIQUE `(tenant_id, user_id, paso)`.
- **Eventos:** tabla nueva (T-15), solo inserciones, con `app_version` y `platform`.
- **`member_logins.app_version`** nullable (T-16).
- **Config:** `primer_mes.desde` y `primer_mes.activo` en `tenant_settings`, leídas con el mismo patrón que `comienzo/settings.ts`.
- **API:** capacidad `camino=2` en `GET /auth/me` (query), `POST /auth/login` y `POST /campaigns/exchange` (cuerpo; declarar el campo donde el schema prohíbe extras). Campo nuevo aditivo en esas respuestas con el modo de entrada. Módulo nuevo con: estado del camino, completar paso (guarda objetivo o dolor según el paso, otorga Aura en la misma transacción), saltear paso, registrar eventos en lote, catálogo de rutas y formatos. `kind` nuevo en `/me/prompt` detrás de un parámetro de capacidad propio.
- **App:** módulo nuevo `modules/camino/` con `camino-content.ts` (único contenido), el reproductor a pantalla completa en ruta de nivel raíz (como `onboarding`), store, y la decisión de entrada como función pura testeable (igual que `resolveGuardRedirect`). La tarjeta de Mi Templo elige vista vieja o nueva según el estado del servidor. El método reusa las pantallas del reproductor en modo lectura.
- **Fallar abierto:** `errorCaptured` / try-catch alrededor del reproductor → navega a Mi Templo; topes de tiempo con `with-timeout.ts`; eventos y guardados sin `await` que bloquee.

## 14. Reglas para ejecutores (aprendidas en fases anteriores)

- Tests solo en primer plano, con timeout amplio. Prohibido `run_in_background` y bucles de espera con `pgrep`. Nunca dos vitest a la vez. API: correr solo el archivo nuevo, nunca la suite entera.
- Binarios locales (`./node_modules/.bin/…`), nunca `npx`. No instalar ni actualizar dependencias.
- `git add` por ruta explícita. Sin push. Sin bump de versión dentro de los planes. No commitear docs en el checkout principal.
- Sin `any`, sin `console.*`, sin ids de `users` fijos, sin fechas fijas, `todayInTz(sede)` y no UTC.
- Textos para el alumno: sin mostrar mínimos ni reglas internas; sedes por calle; vocabulario de la narrativa de El Templo.
