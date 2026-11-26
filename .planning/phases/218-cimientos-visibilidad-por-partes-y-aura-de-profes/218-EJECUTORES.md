# Fase 218 — Reglas y lecciones para los ejecutores

Lectura obligatoria antes de ejecutar cualquier plan de la fase 218. Resume las reglas del milestone
Comunidad 2 y las lecciones de las fases 214 y 215 que siguen valiendo. Las decisiones que tomó el
planificador por su cuenta están en `218-DECISIONES-PLANIFICADOR.md`; las de Franco, en `218-CONTEXT.md`.

## Dónde se trabaja

- Solo en `/home/franco/projects/et-comunidad-2`, rama `feat/comunidad-2`. No se cambia de rama ni se
  hace `cd` a otro checkout. Los planes corren de a uno y en secuencia: comparten el worktree.
- De otros worktrees solo se usan los `node_modules` y los `.env` enlazados por symlink en el plan 01. Un
  symlink se crea solo si la ruta no existe (`test -e X || test -L X || ln -s DESTINO X`): un `ln -s` sobre un
  directorio o enlace existente crea el link DENTRO del worktree prestado. Nunca `ln -sf`.
  Nunca se edita ni se commitea en `/home/franco/projects/el-templo`, `et-comunidad`, `et-202-carga` ni
  en ningún otro.

## Reglas duras

- No instalar ni actualizar dependencias (`pnpm add`, `pnpm install`, `npm install`, ni `npx` de un
  paquete que no esté ya en `node_modules`). `vue-tsc` se invoca por ruta absoluta (ver abajo).
- Sin push, sin SSH, sin tocar producción. Sin bump de versión de la app.
- Sin `any`; `catch (err: unknown)` con `instanceof Error`. Logging: Pino en la API (`request.log`,
  `fastify.log`), `createLogger()` en app y admin. Nunca `console.*` en código de producto.
- `git add` siempre por ruta explícita, nunca `-A` ni `.`. Commits del ejecutor: solo código y docs
  DENTRO del directorio de la fase 218. No se commitean docs fuera de ese directorio.
- Si lint-staged falla: se arregla y se hace un commit NUEVO. Nunca `--amend`.
- Migraciones: escritas a mano, número re-verificado en el momento (`git fetch origin` + última
  migración de `origin/master` y `origin/staging` + worktrees `et-bot-sp` y `et-192-tren`), `.sql` en el
  mismo commit que el schema, sin `;` dentro de comentarios SQL, sin datos de prueba. Nunca
  `drizzle-kit push` ni `drizzle-kit migrate`.
- PROHIBIDO correr `pnpm db:migrate`, `pnpm db:push` o cualquier `drizzle-kit` contra la base de desarrollo
  (regla de Franco de la 215: tiene datos de pruebas en curso). Nada lo necesita: `test/setup.ts`
  (`provisionWorkerDB`) aplica todos los `src/db/migrations/*.sql` a las bases `eltemplo_test_*`, y el deploy
  usa el runner. El `.env` enlazado existe solo para que la API arranque en los tests.
- Tests SOLO en foreground y con timeout amplio. PROHIBIDO `run_in_background` y los loops de espera con
  `pgrep` o `sleep`. Nunca dos vitest a la vez.
- Si aparece una decisión de producto que el plan no resuelve: se toma la opción más conservadora, se
  sigue y se informa en la respuesta final. No se frena a preguntar.
- Toda salida de comandos que se redirija a un archivo va al scratchpad de la sesión, nunca al repo ni
  al home.
- Nombres que ve el alumno (D-04): "Olimpo" (nunca "ranking"), "Ágora", "encuentros". No se barren
  "clase" ni "sesión" en textos existentes. Las sedes se nombran por calle.

## Comandos de verificación

| Qué | Comando (desde la carpeta indicada) | Criterio |
| --- | --- | --- |
| API typecheck | `el-templo-api`: `npx tsc --noEmit` | 0 errores |
| API gate de tenancy | `el-templo-api`: `pnpm lint:tenant` | 0 discrepancias |
| API tests de tests | `el-templo-api`: `pnpm typecheck:tests 2>&1 \| grep -E '<archivos de test tocados>'` | sin líneas (la base total ya viene en rojo por deuda ajena) |
| API test unitario | `el-templo-api`: `timeout 300 npx vitest run --config vitest.config.unit.ts test/unit/<archivo>.test.ts` | verde (corre sin base, menos de 1 s) |
| API test de integración | `el-templo-api`: `timeout 600 npx vitest run <archivo>` UNA sola vez | si `test/setup.ts` se cuelga o deja todo "skipped", se informa "queda para CI" y se sigue; no se reintenta |
| App typecheck | `el-templo-app`: `/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json` | sin errores nuevos respecto de `218-TYPECHECK-BASELINE.md` |
| Admin typecheck | `el-templo-admin`: el mismo `vue-tsc` por ruta absoluta | sin errores nuevos respecto de la línea de base |
| App test puro | `el-templo-app`: `timeout 300 pnpm exec vitest run <archivo>` | verde |
| Lint app/admin | en la carpeta de la app: `node_modules/.bin/eslint <archivos tocados>` | 0 errores |
| Formato | `npx prettier --write <archivos tocados>` (solo las rutas tocadas, nunca una carpeta) | correrlo ANTES de `git add` |

El admin no tiene `vitest` instalado: sus tests se escriben pero no se corren (tampoco en CI).

## Lecciones heredadas (214 y 215) que aplican a esta fase

- Fastify corre Ajv con `removeAdditional`: `additionalProperties: false` NO devuelve 400, descarta el
  campo. Un campo de respuesta que no está declarado en el schema se pierde al serializar: todo campo
  nuevo de una respuesta se declara.
- `lint:tenant` exige `tenantWhere(tabla, ctx)` literal DENTRO de cada `.where(...)` y de cada `join`;
  una variable compartida no cuenta. Escrituras con `tenantValues(ctx, {...})`.
- `member_profiles` y `aura_gifts` son tablas strict: sin `tenantWhere`, el sentinel lanza en CI.
- Los tests de integración nunca corrieron en local en la 214/215 (`test/setup.ts` se cuelga). Escribirlos
  igual, con ids de `registerUser` / `seedMember` / `createStaffUser` (nunca ids fijos) y fechas
  relativas al día local de la sede (`todayInTz`, `addDays`), nunca fechas fijas.
- `tenant_settings` no se limpia con `cleanAllTestData`: cada test que escribe una clave la borra en su
  `afterEach`/`afterAll` (patrón `clearOwnKey` de `test/aura/gift-settings.test.ts`).
- `branches` no se limpia en `cleanAllTestData`: el test que crea una sede la borra en `afterAll`.
- Prettier parte textos largos del template en varias líneas: si un criterio de aceptación hace `grep`
  de un texto largo de UI, ese texto vive en una constante del script o de un util.
- `git mv` deja el renombrado en el índice y el siguiente commit lo arrastra: esta fase no renombra
  archivos.
- `app.scss` del admin está en CRLF: esta fase no lo toca.
- mysql2 usa FOUND_ROWS: `affectedRows` cuenta filas encontradas, no cambiadas. No decidir nada por
  `affectedRows` en los upserts.

## Respuesta final de cada ejecutor (máximo 12 líneas, en español)

1. Estado: COMPLETO / PARCIAL / BLOQUEADO.
2. Commits (hash corto y asunto).
3. Typecheck, lint y tests: resultado contra la línea de base (y qué tests quedaron "para CI").
4. Desvíos respecto del plan y por qué.
5. Decisiones que tomó por su cuenta.
6. Lecciones para los ejecutores siguientes (el orquestador las agrega abajo).

## Lecciones de la fase 218

(El orquestador agrega acá una línea por plan ejecutado.)

- (plan 01) `planCommunityUpdate` (en `community-visibility.ts`) devuelve SOLO las columnas a escribir y recibe las preferencias crudas (NULL = sin elegir). `attendees` es la columna `community_visible` que ya existía; `general` y `olimpo` son las columnas nuevas. `effectiveVisible` sigue exportado hasta el plan 05.
- (plan 01) Línea de base de `vue-tsc`: app 20 errores, admin 36 (`218-TYPECHECK-BASELINE.md`). Comparar por archivo y código de error, no por número de línea.
- (plan 01) La shell del worktree rechaza `cd` combinado con `git` y los heredocs: usar comandos simples con rutas (por ejemplo `el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.json`) y Write/Edit para crear archivos.
- (plan 01) La API no tiene ESLint: su "lint" es `pnpm lint:tenant` más Prettier sobre los archivos tocados.
- (plan 15) Admin: la marca de gerencia vive en `RegalosPorProfeCard.vue` y `src/utils/regalos-por-profe.ts`; la tarjeta "Aviso al profe" en `RegalosTab.vue`. `saveSettings` recibe un patch (`{ coachGiftAmount?, coachGiftWarnAfter? }`) y la respuesta trae siempre los dos valores. Correr Prettier ANTES de los greps de aceptación.
- (verificación final) `olimpoAccess` (`community-visibility.ts`) no tiene llamadores a propósito: la consume la fase 221. `pnpm typecheck:tests` no arranca en este entorno: usar `tsc -p tsconfig.test-check.json` directo y comparar contra la línea de base.
- (plan 14) Admin: el pop-up vive en `CoachGiftDialog.vue` (props nuevas `giftsInSession` y `warnAfter`; el evento `given` emite `giftsInSession`), con textos y regla en `src/utils/coach-gift-view.ts`. vue-tsc del admin sigue en 36 (línea de base). `prettier --write` sobre un test del admin reformatea el archivo entero (ruido de formato en el diff: esperado).
- (plan 14) La shell rechaza `git` encadenado con otros comandos en un mismo Bash: una llamada simple por comando.
- (plan 13) Contrato para el admin: el 201 de `POST /api/admin/aura/gifts` trae `{ amount, giftsInSession }` (conteo NUEVO, incluido el regalo recién dado). `GET /api/admin/attendance/slot/:scheduleId/:date` trae `coachGiftWarnAfter` y `coachGiftsInSession` (ambos `integer | null`; null para quien no regala como profe). El pop-up sale cuando `conteo >= umbral` ANTES de dar el regalo (con umbral 3: al intentar el cuarto). El servidor nunca rechaza por cantidad. Conteo en `countCoachGiftsInSession` (`aura/gift-service.ts`).
- (plan 12) D-06: `listEligibleClassmates` acepta `includeHidden` (default `false`); lo pasan en `true` SOLO las dos llamadas del profe en `gift-service.ts` (`giveCoachGift` y `coachGiftStatesForSlot`). Nadie más lo pasa. Staff, prueba y cuentas borradas siguen afuera.
- (plan 12) En tests de regalos: `setCommunityParts` (nueva en `test/aura/_gift-fixtures.ts`) siembra las tres partes por separado; `setCommunityVisible` solo toca "quiénes van". En `gifts-coach.test.ts` los casos (7) y (9) ya esperan que el oculto reciba, y el (14) usa a un staff.
- (plan 11) App: los tres interruptores del Perfil viven en `src/utils/community-switches.ts` (lógica pura y textos) y `ProfilePage.vue`; el estado sale de la respuesta del servidor (`useCommunityApi.ts`, `useUserStore.ts`). vue-tsc de la app sigue en 20 (línea de base).
- (plan 11) `vue-tsc` revisa también los tests del frontend: correrlo DESPUÉS de escribirlos. Un `filter` con type guard sobre `Object.values` de un módulo da TS2677: usar `flatMap`. Un grep global por un nombre común (por ejemplo `onVisibilityChange`) nunca queda vacío: acotar el grep al archivo.
- (plan 10) Los tres `toEqual` rotos por el plan 05 ya están arreglados. Para ocultar a un alumno en un test alcanza con sembrar `communityGeneral: false`. Helper local `guardarPartes` en `test/scheduling/attendees.test.ts` y `day-attendees.test.ts`.
- (plan 10) `test/setup.ts` agotó el hook de 120 s en 3 de 3 intentos de este plan (2 del ejecutor y 1 del orquestador): los tests de integración de visibilidad quedan para CI. Un intento como máximo por archivo.
- (plan 09) Inventario final de `auraSpend` en tests: solo 5 archivos, todos esperando el 400 o llamando al motor sin HTTP (`aura-spend-rejected`, `assign-proration-month-end`, `mod-02-pricing-module-off`, `discount-arbiter`, `discount-arbiter-paths`). App y admin no lo mandan. Nadie vuelve a agregarlo.
- (plan 09) Un Bash en foreground de más de 120 s pasa a segundo plano si no se le da `timeout` explícito EN LA HERRAMIENTA: para vitest pasar `timeout: 600000` en la llamada a Bash, además del `timeout 600` del comando.
- (plan 08) Tests de invitaciones ya sin `auraSpend`: solo quedan `discount-arbiter-paths` (el `it.each` 8b que espera el 400) y `discount-arbiter.test.ts` (llama al servicio, no se toca). Ojo con lo que dice el plan: un archivo que "no usaba `auraSpend` con valor" sí lo usaba (`discount-detail-previews`): hacer SIEMPRE el grep propio antes de dar un archivo por limpio.
- (plan 08) La base de una renovación sale de `pricePaid` más los montos de referido y partner, invirtiendo `auraDiscountPercent`; los puntos de `auraDiscount` no entran. Para sembrar un estado histórico de Aura: `pricePaid` y porcentaje coherentes, y campos de referido y partner vacíos.
- (plan 07) Tests de suscripciones ya sin `auraSpend` (salvo el caso que espera el 400). Para un estado histórico "ya tuvo descuento por Aura" se siembra directo en la base: ver el helper local `seedHistoricAuraDiscount` de `test/subscriptions/pricing-golden.test.ts` (usa el `id` que devuelve `assign` y `tenantWhere`). Sembrar `auraDiscount` no cambia el monto de la renovación: la renovación hereda la base.
- (plan 07) Un preview sin `auraSpend` sigue devolviendo `auraBalance` y `availableTiers` (el código de tramos quedó apagado, no borrado): solo cambian `discountType` ("none") y `finalPrice`.
- (plan 07) Cada archivo de integración tarda unos 2 minutos cuando `test/setup.ts` arranca (anduvo en 2 de 3).
- (plan 06) `GET /api/admin/aura/gifts/by-coach` trae `warnAfter` en la raíz y `overSessions: [{ sessionDate, startTime, gifts }]` en cada profe (solo sesiones con MÁS regalos vigentes que el umbral; un regalo sin `schedule_id` no entra). Todo `toEqual` sobre una fila de `coaches` lleva `overSessions`.
- (plan 06) `test/setup.ts` NO siempre se cuelga: en el plan 06 `gifts-by-coach.test.ts` corrió y pasó 17/17. Vale la pena intentar UNA vez cada archivo de integración tocado (foreground, `timeout 600`); si se cuelga, "queda para CI" y se sigue.
- (plan 05) `effectiveVisible` ya NO existe. Las lecturas de visibilidad usan `resolveCommunityVisibility` / `appearsInAttendees` (general Y quiénes van) de `scheduling/community-visibility.ts`; toda consulta que lee `communityVisible` lee también `communityGeneral` (5 lugares: `auth/routes.ts`, `community-service.ts` ×2, `gift-eligibility.ts`, `attendees-service.ts`). Quien agregue una lectura nueva sigue ese mismo patrón.
- (plan 05) `PUT /api/members/scheduling/attendees/visibility` responde SIEMPRE seis campos (`visible`, `noticeSeen`, `general`, `attendees`, `olimpo`, `olimpoAllowed`). `setCommunityVisibility` recibe un `CommunityChange` (de `parseCommunityChange`), no un booleano. Un body vacío o que mezcla contrato viejo y nuevo da 400.
- (plan 05) Quedan rotos A PROPÓSITO hasta el plan 10 tres `toEqual({ visible, noticeSeen })`: `test/scheduling/community-visibility.test.ts` L259 y L265, y `test/tenancy/iso-03-sched-escritura.test.ts` ~L1631.
- (plan 04) El rechazo de `auraSpend` es `rejectLegacyAuraSpend` en `subscriptions/routes.ts` (assign, change-plan y pricing-preview): cualquier valor definido da 400 con `LEGACY_AURA_SPEND_MESSAGE` ("El descuento por Aura ya no existe."), exportada desde ese archivo para importarla en los tests. El schema sigue declarando el campo a propósito. Test nuevo de referencia: `test/subscriptions/aura-spend-rejected.test.ts`.
- (plan 04) Ni la app ni el admin mandan ya `auraSpend` (grep vacío en `el-templo-app/src` y `el-templo-admin/src`). Quedan 14 tests que lo mandan por HTTP: son de los planes 07, 08 y 09.
- (plan 03) Umbral del aviso: clave `COACH_GIFT_WARN_SETTING_KEY`, lectura con `getCoachGiftWarnAfter(db, ctx)` (default 3, rango 1 a 50) en `aura/gift-settings.ts`. Reglas puras en `aura/gift-rules.ts`: `coachGiftNeedsWarning` (`>=`, para el pop-up del profe) y `coachSessionOverWarn` (`>`, para la marca de gerencia). No confundirlas.
- (plan 03) `GET` y `PUT /api/admin/aura/gift-settings` devuelven SIEMPRE `{ coachGiftAmount, coachGiftWarnAfter }`. Todo `toEqual` sobre ese cuerpo entero lleva los dos campos. Un PUT con body vacío da 400.
- (plan 03) Los tests que escriben ajustes en `tenant_settings` limpian AMBAS claves (`inArray(tenantSettings.settingKey, [...])`) en su `afterEach`/`afterAll`.
- (plan 02) La migración es la `0363_member_profiles_community_parts.sql`. `communityGeneral` y `communityOlimpo` ya están en `schema.memberProfiles`. Los que se habían ocultado quedan con las tres en 0 (`community_visible` conservado en 0). La próxima migración libre sería la 0364 (re-verificar siempre).
- (plan 02) `test/setup.ts` se colgó en local (hook de 120 s, todo "skipped"): los tests de integración quedan "para CI". Se escriben igual, se corren UNA vez como máximo y no se reintenta. Para comprobar el parseo de una migración sin base sirve `node_modules/.bin/tsx` con `splitSqlStatements`.
- (plan 02) Los tests que leen `member_profiles` usan `tenantWhere`, y el SQL crudo lleva el comentario `/* tenant-safe: ... */` (patrón del test de la 0359).
- (plan 01) `el-templo-admin/node_modules/node_modules` ya existía de antes (symlink a sí mismo del 7 de julio): no es de esta fase, no tocarlo.
