---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
verified: 2026-11-26T22:20:00Z
status: human_needed
score: 15/15 verdades verificadas
overrides_applied: 0
gaps: []
human_verification:
  - test: "CI: correr los tests de integración que nunca corrieron en local (lista en la sección «Tests que quedan para CI»)"
    expected: "Todos verdes. Los más sensibles: migración 0363, contrato del interruptor, D-06 (regalo del profe a un oculto) y rechazo de auraSpend"
    why_human: "El arranque de la base de tests (`test/setup.ts`) agota su hook de 120 s en este entorno; solo CI la levanta"
  - test: "UAT Perfil (app, contra la API de esta rama): sección «Ágora» con los tres interruptores"
    expected: "General apagado deja las dos partes apagadas y deshabilitadas, con aviso «Listo, ya no aparecés en ninguna lista.»; al prenderlo vuelven como el servidor las devuelve; menor ve el Olimpo apagado y deshabilitado con «El Olimpo es para mayores de 18.»; sin red el interruptor vuelve atrás; «Ocultarme» desde la lista de la clase baja a Ágora y resalta «Aparecer en quiénes van» (o el general si está apagado)"
    why_human: "Comportamiento visual y de interacción en el dispositivo"
  - test: "UAT pop-up del profe (admin, como profe de una sede con Aura prendido, clase de hoy con 5 o más asistentes)"
    expected: "Regalos 1 a 3 sin pop-up; al intentar el cuarto sale «Muchos regalos en esta sesión» con «Ya regalaste Aura a 3 alumnos en esta sesión. ¿Regalar igual?»; Cancelar no regala y deja el diálogo abierto; «Regalar igual» regala; el quinto vuelve a avisar con «4 alumnos»; gerente o recepción no ven pop-up"
    why_human: "Flujo de diálogos de Quasar y estado visual del botón"
  - test: "UAT gerencia (admin → Gerencia → Comunidad → Regalos de Aura)"
    expected: "Tarjeta «Aviso al profe» con 3 por defecto (el dueño edita, 0 / 51 / 2,5 no dejan guardar, el valor del regalo no cambia; admin de sede ve solo lectura «Lo cambia el dueño.»); en «Regalos por profe» la fila del profe con más de 3 en una sesión sale resaltada con «Más de 3 en N sesión(es)» y «lun 23/11 18:00 · 5 regalos»; sin marcas no aparece la leyenda"
    why_human: "Aspecto visual de la marca y permisos por rol en pantalla"
  - test: "Validar con Franco y Matías los textos de los interruptores y del pop-up (decisión 12 y 17 del planificador)"
    expected: "Textos aprobados o ajustados"
    why_human: "Criterio de producto"
---

# Fase 218: Cimientos, visibilidad por partes y Aura de profes — Informe de verificación

**Objetivo de la fase:** Cada alumno decide en qué registros de comunidad aparece sin dejar de sumar Aura, y gerencia ve cuándo un profe regala mucha Aura.
**Verificado:** 2026-11-26
**Estado:** human_needed (cero brechas en el código; quedan tests de integración para CI y el UAT de Franco)
**Re-verificación:** No, verificación inicial.
**Alcance leído:** rango `29dad2f94..HEAD` (60 commits, 85 archivos). Las afirmaciones de los SUMMARY no se tomaron como evidencia: todo lo de abajo sale de leer el código y de correr los comandos indicados.

## Logro del objetivo

### Verdades observables

| # | Verdad | Estado | Evidencia |
|---|--------|--------|-----------|
| 1 | SC1: desde el Perfil el alumno se oculta de todo con un interruptor, o solo de quiénes van, o solo del Olimpo | VERIFICADO | `el-templo-app/src/pages/ProfilePage.vue:148-165` (v-for sobre `switchRows`, `@update:model-value` → `onSwitchChange`); `ProfilePage.vue:516-542` llama `community.setVisibility({ [key]: next })` y vuelca la respuesta del servidor; `useCommunityApi.ts` PUT a `/members/scheduling/attendees/visibility` con un solo campo; `community-switches.ts:44-77` arma las tres filas; servidor `scheduling/routes.ts` ruta PUT + `community-visibility.ts:217-250` (`planCommunityUpdate`) + `community-service.ts:221-255` (upsert solo de las claves presentes) |
| 2 | Con el general apagado las dos partes se muestran apagadas y deshabilitadas (D-02) | VERIFICADO | `community-switches.ts:66-67` y `73-74`: `value: general && ...`, `disabled: !general`; el estado de cada parte se guarda aparte (`community-visibility.ts:240-241` apagar el general no pisa las partes) |
| 3 | SC2: el alumno oculto sigue sumando Aura y la ve en su detalle (D-05) | VERIFICADO | Ni `aura/service.ts` ni el flujo de asistencia importan `community-visibility` ni `community-service` (grep de `community-*` en `src/`: solo auth, aura de regalos, notifications, scheduling). Tests que lo cubren: `test/attendance/attendance.test.ts` («D-05 de la 218: con el general apagado suma igual por asistir») y `test/aura/member-aura-movements.test.ts` («quien tiene el general apagado ve su detalle y earned es igual a auraEarned de /me») |
| 4 | SC3: España y menores de 18 siguen ocultos por defecto (también del Olimpo) y los adultos de Argentina visibles | VERIFICADO | `community-visibility.ts:117-134`: `attendees = input.attendees ?? defaultVisible(input)`, `olimpo = olimpoAllowed && (input.olimpo ?? defaultVisible(input))`; unit `test/unit/community-visibility.test.ts` 58/58 verde (corrido) |
| 5 | SC3: la migración no cambia el estado visible de nadie ni borra `community_visible` | VERIFICADO | `0363_member_profiles_community_parts.sql:27-31`: solo `ADD COLUMN` nulables sin default + un `UPDATE ... SET community_general = 0, community_olimpo = 0 WHERE community_visible = 0 AND community_general IS NULL`. No toca `community_visible`; los 6 que se ocultaron quedan ocultos (general en 0 y `community_visible` sigue en 0, para el código anterior y el rollback); quien se mostró y quien nunca eligió quedan en NULL (regla por defecto). Sin `;` en comentarios (grep: solo 2 `;`, ambos fin de sentencia). Número 0363 libre en `origin/master`, `origin/staging`, `et-bot-sp` y `et-192-tren` (última migración vecina 0362) |
| 6 | Cada camino de lectura de visibilidad pasa por las reglas y considera el general | VERIFICADO | Las 5 lecturas de `communityVisible` en `src/` (`auth/routes.ts:1115`, `community-service.ts:79` y `:174`, `attendees-service.ts:162`, `gift-eligibility.ts:318`) leen también `communityGeneral` y resuelven con `resolveCommunityVisibility` / `appearsInAttendees`. `effectiveVisible` ya no existe (grep vacío). Cubre: lista de anotados y caras del día (`attendees-service.ts:209` en `visibleBookers`, usado en `:304` y `:410`), estado propio (`community-service.ts:131`), ids ocultos (`community-service.ts:195`), elegibilidad de regalos (`gift-eligibility.ts:410`), `/auth/me` (`auth/routes.ts:1142`). `viewerAccess` y `giverAccess` usan `state.visible` = `inAttendees` |
| 7 | El contrato viejo de la app 1.9 (`{visible}`) sigue funcionando | VERIFICADO | `community-visibility.ts:177-199` (`parseCommunityChange`, rama `legacy`) y `:223-229`: `visible:false` → general, quiénes van y Olimpo en false; `visible:true` → general y quiénes van en true, Olimpo intacto. La respuesta del PUT sigue trayendo `visible` y `noticeSeen` (`scheduling/routes.ts`, `schemas.ts` con los seis campos declarados) y `/auth/me` conserva `communityVisible` (`auth/routes.ts:1150,1222`). Mezclar contratos o body vacío da 400 |
| 8 | Un menor no puede prender el Olimpo; la ruta actúa solo sobre el usuario autenticado | VERIFICADO | `community-visibility.ts:232-235` devuelve `olimpo_menor` → `community-service.ts:232` lanza `BadRequestError` antes de escribir; el `userId` sale de `request.user.userId` (`scheduling/routes.ts`), el schema no acepta `userId` (Ajv lo descarta) y hay test de aislamiento («PUT con el userId de otro alumno en el body cambia solo al dueño del token») |
| 9 | SC4 (servidor): ningún rechazo ni tope por cantidad en el regalo del profe (D-11) | VERIFICADO | `gift-service.ts:giveCoachGift` (~`:536-650`): las únicas barreras son permiso, ventana de fecha, elegibilidad, una vez por persona y día y el UNIQUE. `getCoachGiftWarnAfter` solo se lee en `coachGiftStatesForSlot` (`:716`) y en `giftsByCoach` para informar; `GIFT_ERROR_CODES` no tiene código por cantidad. Test (18): el cuarto y quinto regalo responden 201 y suman |
| 10 | SC4 (profe): el pop-up sale al intentar el regalo cuando el conteo ya llegó al umbral, con «Regalar igual», y el conteo viene del servidor (D-12) | VERIFICADO | `CoachGiftDialog.vue:119` (`coachGiftNeedsWarning(props.giftsInSession, props.warnAfter)` ANTES de llamar a `giveAsCoach`), `:99-110` (diálogo Cancelar / «Regalar igual», `persistent`), `coach-gift-view.ts:65-66` (`>=`: con umbral 3 avisa al cuarto). Conteo: `gift-service.ts:98-117` (`countCoachGiftsInSession`, vigentes, mismo profe + horario + día), devuelto en `GET /admin/attendance/slot` (`attendance/routes.ts:200-209`, declarado en `schemas.ts:213-215`) y en el 201 del POST (`gift-admin-routes.ts:152-154`); `SlotDetailDialog.vue` lo recarga y lo actualiza con el conteo nuevo |
| 11 | SC4 (gerencia): la marca está cableada de punta a punta y usa «más que el umbral» | VERIFICADO | `gift-rules.ts:117-123` (`coachSessionOverWarn`, `>`), `gift-admin-queries.ts` (`giftsByCoach`: segunda agregación por profe + horario + día, `HAVING COUNT(*) > warnAfter`, solo vigentes, `isNotNull(scheduleId)`), `gift-admin-routes.ts:251-257` pasa el umbral vigente, schema `gift-schemas.ts` declara `warnAfter` y `overSessions`; admin `useAuraGiftsApi.ts` tipa `overSessions`/`warnAfter`, `RegalosPorProfeCard.vue:86-107` pinta fila resaltada + `q-badge` + lista de sesiones, `regalos-por-profe.ts` da los textos. Test servidor `gifts-by-coach.test.ts` corrió 17/17 local (plan 06); unit admin 9/9 (corrido por el verificador) |
| 12 | El ajuste del umbral respeta permisos | VERIFICADO | `gift-admin-routes.ts:199-300`: GET con `SETTINGS_READ_ROLES` (dueño, admin y admin_sede), PUT con `SETTINGS_WRITE_ROLES = ADMIN_ROLES`; rango 1..50 en schema (`gift-schemas.ts`) y en `isValidCoachGiftWarnAfter`; body vacío 400. Tests (11c)-(11e) de `gifts-coach.test.ts` cubren admin_sede 403 al escribir y profe/recepción 403 |
| 13 | D-06 / D-07: `includeHidden` solo lo pasan las dos llamadas del profe; el regalo entre compañeros no cambió | VERIFICADO | `gift-service.ts:569` (`giveCoachGift`) y `:770` (`coachGiftStatesForSlot`) son los únicos `includeHidden: true`; los llamadores entre compañeros (`:313`, `:376`, `:449`) no lo pasan (default `false`, `gift-eligibility.ts:304`). Staff, prueba y borrados siguen afuera. Estar fuera solo del Olimpo no afecta (`gift-eligibility.ts` solo mira quiénes van; tests «incluye a quien está fuera solo del Olimpo» y «fuera solo del Olimpo puede regalar») |
| 14 | SC5: `auraSpend` da 400 real en asignar, cambiar plan y vista previa, con el módulo de Aura prendido o apagado, y nada más lo acepta | VERIFICADO | `subscriptions/routes.ts:92-94` (`rejectLegacyAuraSpend`: cualquier valor definido, incluido 0, lanza `BadRequestError`), llamado en `:398` (assign), `:457` (change-plan) y `:746` (pricing-preview) ANTES de `assertTenant` y del servicio, por lo que no depende del flag del módulo. `pricingModuleInput` ya no copia `auraSpend`. Las demás llamadas a `assignPlan` (`auth/routes.ts:502`, `coach-load-routes.ts:989`, `especial-trial-service.ts:350`, `partner-week-service.ts:307`, `members/routes.ts:938`) no arman `moduleInput` con él (grep de `auraSpend` en `src/`: solo schemas, rechazo, handler apagado y comentarios). App y admin: grep vacío en `src/` (`AssignPlanDialog.vue`, `useSubscriptionsApi.ts` y `types/subscription.ts` lo perdieron). Resto del repo (`el-templo-web`, `tools`, `workers`): sin ocurrencias |
| 15 | Regresiones: sin errores nuevos de tipos, tenancy ni tests unitarios | VERIFICADO | `tsc --noEmit -p el-templo-api/tsconfig.json`: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0. Unit corridos: `test/unit/community-visibility.test.ts` 58/58, `test/unit/aura-gift-rules.test.ts` 40/40, app `community-switches.test.ts` 13/13, admin `coach-gift-view.test.ts` 17/17 y `regalos-por-profe.test.ts` 9/9 (con el vitest de la app; el admin no tiene el suyo). Typecheck de tests con `tsconfig.test-check.json` (el script `pnpm typecheck:tests` no arranca aquí): 260 errores, 0 en `src/`, 0 TS2554, y los de archivos tocados (`referrals/change-plan-charge`: 8) coinciden con `test-check-baseline.json` |

**Puntaje:** 15/15 verdades verificadas.

### Artefactos requeridos

| Artefacto | Esperado | Estado | Detalle |
|-----------|----------|--------|---------|
| `el-templo-api/src/db/migrations/0363_member_profiles_community_parts.sql` | Dos columnas + backfill D-08 sin borrar datos | VERIFICADO | 31 líneas, ver verdad 5 |
| `el-templo-api/src/db/schema/member-profiles.ts` | `communityGeneral`, `communityOlimpo` | VERIFICADO | Líneas 98-99, nulables |
| `scheduling/community-visibility.ts` | Reglas puras del general y partes | VERIFICADO | 251 líneas, usadas por 5 módulos |
| `scheduling/community-service.ts` | Estado, upsert y ocultos | VERIFICADO | Cableado a ruta y a elegibilidad |
| `aura/gift-settings.ts`, `gift-rules.ts` | Umbral con default 3, rango 1..50 | VERIFICADO | Clave `aura.gift_coach_warn_after` |
| `aura/gift-service.ts` | Conteo por sesión y `includeHidden` del profe | VERIFICADO | Verdades 9, 10, 13 |
| `aura/gift-admin-queries.ts` / `gift-admin-routes.ts` | `overSessions` y `warnAfter` | VERIFICADO | Verdad 11 |
| `subscriptions/routes.ts` | Rechazo de `auraSpend` | VERIFICADO | Verdad 14 |
| `el-templo-app/src/utils/community-switches.ts` + `ProfilePage.vue` | Tres interruptores | VERIFICADO | Verdad 1 |
| `el-templo-admin/.../CoachGiftDialog.vue`, `RegalosTab.vue`, `RegalosPorProfeCard.vue` | Pop-up, ajuste y marca | VERIFICADO | Verdades 10 a 12 |

### Verificación de enlaces clave

| Desde | Hasta | Vía | Estado |
|-------|-------|-----|--------|
| `ProfilePage.vue` | `PUT /members/scheduling/attendees/visibility` | `useCommunityApi.setVisibility` → `userStore.setCommunitySwitches(view)` | CABLEADO (la respuesta completa del servidor vuelca el estado; falla → revierte) |
| `/auth/me` | store de la app | `communityGeneral/Attendees/Olimpo/OlimpoAllowed` → `UserProfile` | CABLEADO (`setProfile(response.data)`) |
| `SlotDetailDialog` | `CoachGiftDialog` | props `giftsInSession` / `warnAfter` ← `GET /admin/attendance/slot` | CABLEADO |
| `CoachGiftDialog` | `POST /admin/aura/gifts` | `giveAsCoach` → evento `given` con el conteo nuevo | CABLEADO |
| `RegalosPorProfeCard` | `GET /admin/aura/gifts/by-coach` | `overSessions` + `warnAfter` | CABLEADO |
| `RegalosTab` | `PUT /admin/aura/gift-settings` | `saveSettings({ coachGiftWarnAfter })` | CABLEADO |

### Trazado de datos (nivel 4)

| Artefacto | Variable | Fuente | Datos reales | Estado |
|-----------|----------|--------|--------------|--------|
| Pop-up del profe | `giftsInSession` | `COUNT(*)` sobre `aura_gifts` (vigentes, profe + horario + día) | Sí | FLUYE |
| Marca de gerencia | `overSessions` | agregación SQL con `HAVING COUNT(*) > warnAfter` | Sí | FLUYE |
| Interruptores del Perfil | `communityGeneral/Attendees/Olimpo` | `resolveCommunityVisibility` sobre columnas de `member_profiles` | Sí | FLUYE |
| Umbral | `warnAfter` | `tenant_settings` o default 3 | Sí | FLUYE |

### Verificaciones de comportamiento

| Comportamiento | Comando | Resultado | Estado |
|----------------|---------|-----------|--------|
| Typecheck de la API | `tsc --noEmit -p el-templo-api/tsconfig.json` | exit 0 | PASA |
| Gate de tenancy | `pnpm lint:tenant` | DISCREPANCIAS: 0 | PASA |
| Reglas de visibilidad | vitest unitario `community-visibility.test.ts` | 58/58 | PASA |
| Reglas del umbral | vitest unitario `aura-gift-rules.test.ts` | 40/40 | PASA |
| Lógica de interruptores (app) | vitest `community-switches.test.ts` | 13/13 | PASA |
| Textos y reglas del admin | vitest (binario de la app) sobre los dos tests del admin | 26/26 | PASA |

Paso 7c (probes): OMITIDO, la fase no declara probes. `vue-tsc` no se corrió (lo hizo el orquestador: app 20 y admin 36, línea de base).

### Cobertura de requisitos (`.planning/comunidad-2/REQUISITOS.md`)

| Requisito | Descripción | Estado | Evidencia |
|-----------|-------------|--------|-----------|
| VIS-01 | Un solo interruptor desde el Perfil | SATISFECHO | Verdades 1, 2; el general de un alumno que no aparece en nada se ve apagado y un toque lo prende con las dos partes (`planCommunityUpdate:241-247`) |
| VIS-02 | Ocultarse por separado en cada registro | SATISFECHO | Verdades 1, 6; interruptores `attendees` y `olimpo` guardados en columnas distintas |
| VIS-03 | Oculto sigue sumando Aura y viéndola | SATISFECHO | Verdad 3 (más 2 tests) |
| VIS-04 | Defaults conservados (España y menores ocultos) | SATISFECHO | Verdades 4, 5 |
| PROF-01 | Sin tope ni bloqueo; aviso al cuarto regalo, puede seguir | SATISFECHO | Verdades 9, 10 |
| PROF-02 | Gerencia ve qué profes pasaron de 3 en una sesión | SATISFECHO | Verdad 11 |
| PROF-03 | El servidor rechaza el descuento por Aura viejo | SATISFECHO | Verdad 14 |

Requisitos huérfanos: ninguno (VIS-01..04 y PROF-01..03 son los 7 que la trazabilidad asigna a la 218, y todos aparecen en los planes).

### Cobertura de las decisiones D-01 a D-14

| Decisión | Estado | Dónde |
|----------|--------|-------|
| D-01 interruptor general + «quiénes van» + «Olimpo» (un solo interruptor para sesiones y encuentros) | CUMPLIDA | `community-switches.ts:54-76` |
| D-02 el general manda y las partes se guardan aparte | CUMPLIDA | `community-visibility.ts:240-249`, `community-service.ts:234-253` |
| D-03 reciprocidad en el Olimpo (regla lista para la 221) | CUMPLIDA (solo la regla) | `olimpoAccess` (`:154-166`), con unit tests; sin llamadores hasta la fase 221, a propósito |
| D-04 nombres («Olimpo», nunca «ranking») | CUMPLIDA | grep de «ranking» en código de producto: 0 (solo aparece en tests que lo prohíben) |
| D-05 oculto sigue sumando Aura | CUMPLIDA | Verdad 3 |
| D-06 el profe puede regalar a un oculto | CUMPLIDA | Verdad 13; tests (7b), (7c), (9) |
| D-07 entre compañeros, oculto de quiénes van ni regala ni recibe; solo del Olimpo no afecta | CUMPLIDA | Verdad 13 |
| D-08 migración sin cambiar a nadie | CUMPLIDA | Verdad 5 |
| D-09 defaults por país y edad, también en el Olimpo | CUMPLIDA | Verdad 4 |
| D-10 Barcelona: mostrarse en listas no vale para el Olimpo | CUMPLIDA | Backfill deja `community_olimpo` NULL y la regla por defecto lo da en false para ES; test «D-10» en `community-visibility.test.ts` |
| D-11 sin tope ni bloqueo | CUMPLIDA | Verdad 9 |
| D-12 aviso al profe en el cuarto regalo, con «regalar igual» | CUMPLIDA | Verdad 10 |
| D-13 gerencia lo ve en Gerencia → Comunidad → Regalos de Aura | CUMPLIDA | Verdad 11 |
| D-14 el servidor rechaza `auraSpend` | CUMPLIDA | Verdad 14 |

### Tests que quedan para CI (escritos o modificados por la fase y nunca corridos en local)

Según los SUMMARY (el hook de 120 s de `test/setup.ts` se agota) y confirmado por lectura del código. Se leyeron por completo o en parte las aserciones sensibles (ver siguiente sección).

- `test/migrations/0363-member-profiles-community-parts.test.ts` (nuevo, 6 casos)
- `test/scheduling/community-visibility.test.ts`, `attendees.test.ts`, `day-attendees.test.ts`
- `test/tenancy/iso-03-sched-escritura.test.ts`
- `test/attendance/attendance.test.ts`, `test/aura/member-aura-movements.test.ts`
- `test/aura/gift-settings.test.ts`, `gifts-coach.test.ts`, `gift-eligibility.test.ts`
- `test/subscriptions/aura-spend-rejected.test.ts` (nuevo), `lifecycle.test.ts`, `test/tenancy/mod-02-pricing-module-off.test.ts`
- `test/invitations/conversion-link.test.ts`, `discount-detail-previews.test.ts`
- `test/referrals/{discount-charge,preview-parity,change-plan-charge}.test.ts` y `test/referral-partners/{preview-parity,change-plan-charge}.test.ts`

Corrieron en local y pasaron (según los SUMMARY): `gifts-by-coach.test.ts` 17/17, `pricing-golden` 23/23, `assign-proration-month-end` 7/7, `discount-characterization` 17/17, `discount-arbiter-paths` 60/60, `referral-partners/discount-charge` 8/8. Estos no se re-corrieron aquí.

Revisión por lectura de las aserciones más sensibles contra el código (ninguna debería fallar en CI):

- **Migración 0363**: la prueba extrae el `UPDATE` real con `splitSqlStatements` (exportado, `run-migrations.ts:47`; el módulo solo ejecuta el runner bajo `require.main === module`, `:164`). Los casos coinciden con la sentencia: se ocultó → `{general:false, attendees:false, olimpo:false}`; mostró y sin elección → sin cambios; idempotente; el caso «no pisa» deja `general:true` y no entra en el `WHERE`. `app.dbPool` existe (`plugins/database.ts:60`).
- **Contrato del interruptor**: recorrí a mano cada caso contra `planCommunityUpdate` y `getViewerCommunityState` (legacy `false`/`true`, `{olimpo:false}`, `{general:false}` → `{general:true}`, ES que prende el general, ES con `communityVisible:true` sin Olimpo, menor con `{olimpo:true}` → 400 y sin fila, mezcla y vacío → 400, `userId` ajeno descartado por Ajv). Todos coinciden con el código.
- **D-06**: `gift-eligibility.test.ts` («con includeHidden entran el oculto, el de general apagado y el menor sin preferencia; staff y prueba siguen afuera») coincide con `:417` (`if (!visible && !includeHidden) continue`) y con los filtros previos de staff y prueba.
- **Rechazo de `auraSpend`**: los cuatro casos de `aura-spend-rejected.test.ts` coinciden con `rejectLegacyAuraSpend` (se ejecuta antes del servicio, así que no crea suscripción ni mueve saldo); el caso con el módulo apagado también, porque el rechazo no depende del flag.
- `iso-03-sched-escritura.test.ts` y `gifts-coach.test.ts`: los `toEqual` de `gift-settings` (`{coachGiftAmount, coachGiftWarnAfter}`) y de `POST /gifts` (`{amount, giftsInSession}`) coinciden con los schemas; los tests no modificados que llaman a esas rutas (`gifts-void`, `gifts-push`) solo miran el status.

## Anti-patrones encontrados

| Archivo | Línea | Patrón | Severidad | Impacto |
|---------|-------|--------|-----------|---------|
| (ninguno) | - | `TBD/FIXME/XXX`, `console.*` o `any` nuevos en código de producto (grep sobre el diff de `src/` de API, app y admin) | - | Sin hallazgos |

## Hallazgos

Ningún BLOCKER. Ningún truth FAILED. Observaciones menores (WARNING = a decidir o confirmar, INFO = anotación):

| # | Severidad | Archivo:línea | Hallazgo |
|---|-----------|---------------|----------|
| 1 | WARNING | los tests de la lista «para CI» | 18 archivos de integración (entre ellos los sensibles: 0363, contrato del interruptor, D-06 y `aura-spend-rejected`) no corrieron en local. La lectura no encontró aserciones rotas, pero no es lo mismo que verlas verdes: CI tiene que confirmarlo antes de darlo por cerrado |
| 2 | WARNING | `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue` (`onGiftAlreadyGiven`) | El conteo del pop-up se carga al abrir el panel y se actualiza con cada regalo propio. Un regalo dado desde otro dispositivo no se refleja hasta recargar el panel: a lo sumo falta un aviso, nunca se bloquea nada (D-11). Lo documentó el ejecutor del plan 14 y la decisión 16 lo acepta |
| 3 | INFO | `community-visibility.ts:154` (`olimpoAccess`) | Exportada y con tests unitarios pero sin llamadores: queda lista para la fase 221 (decisión 10 del planificador). No es código muerto accidental |
| 4 | INFO | `pricing-benefits.ts:101-230` | La rama de tramos del descuento por Aura queda apagada y sin alimentar (decisión 22). Ninguna ruta HTTP la puede llenar; los tests del motor sin HTTP la siguen cubriendo |
| 5 | INFO | `community-service.ts:221-255` | `setCommunityVisibility` lee el estado y luego escribe sin transacción. Solo importa con dos toques simultáneos del mismo alumno (la app deshabilita el interruptor mientras guarda): sin impacto práctico |
| 6 | INFO | entorno | `pnpm typecheck:tests` no arranca en este entorno (tsc no inicia); se corrió `tsc -p tsconfig.test-check.json` directo y coincide con la línea de base |
| 7 | INFO | riesgo aceptado (decisión 8) | Con la app nueva publicada, quien solo apague el general conserva su elección de quiénes van: si el servidor volviera a una versión anterior a la 218 aparecería en las listas. Solo ocurre con un rollback de varias fases |

## Higiene

- La fase no tocó `STATE.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `package.json`, lockfiles ni versiones de la app. Los únicos cambios en `.planning/` están dentro de `phases/218-.../` (SUMMARY, EJECUTORES, TYPECHECK-BASELINE). Sin archivos fuera de alcance en `git diff --stat 29dad2f94..HEAD` (85 archivos: API, app, admin, tests y docs de la fase).
- Sin `console.*` ni `any` nuevos en producto; `catch (err: unknown)` con `instanceof Error` en lo nuevo (`ProfilePage.vue`, `CoachGiftDialog.vue`, `RegalosTab.vue`). Sin variables de entorno nuevas.
- Textos para el alumno: «Olimpo», «Ágora», «encuentros»; no aparece «ranking».
- Tenancy: sin tablas ni rutas nuevas (solo columnas y campos), `lint:tenant` en 0.

## Brechas

Ninguna.

---

_Verificado: 2026-11-26_
_Verificador: Claude (gsd-verifier)_
