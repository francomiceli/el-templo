---
phase: 227-mi-semana-y-mi-mes-en-el-templo
verified: 2026-12-12
status: human_needed
base: 155752fcf
head: 8bafcfe4f
---

# Fase 227: Mi semana y Mi mes en El Templo — Verificación

`status: human_needed`. Lo que se puede comprobar sin base de datos y sin teléfono pasó. Quedan tres cosas con dueño: los tests de integración de la API (escritos, NUNCA corridos: su primer resultado es el CI del push), la prueba en un teléfono real y las respuestas de Franco en `227-UAT.md`.

Cada número sale de un `227-NN-SUMMARY.md` o de un archivo citable. Lo no comprobado está dicho como no comprobado. La fase no lleva migración (la próxima libre sigue siendo la 0388).

Alcance medido: 78 commits `(227-NN)` entre `155752fcf` y `8bafcfe4f`.

## 1. Alcance del CONTEXT (puntos 1 a 8)

| # | Punto | Estado | Evidencia |
|---|---|---|---|
| 1 | Piezas semana y mes con su Aura y la ruta de datos | Cumplido, CI pendiente | `period-piece.ts` (plan 05), `GET /api/members/share/period` (plan 06); `share-period-piece.test.ts` 22, unit de la ruta 17; integración `period-events.test.ts` (12) y `period-route.test.ts` (16), no corridas |
| 2 | Aviso al abrir la app | Cumplido, CI pendiente | `period-splash.ts` (plan 08); integración `period-splash.test.ts`, no corrida |
| 3 | Tanda de avisos | Cumplido, falta teléfono | `splash-order.ts` (07), `ShareSplashBatch.vue` (13), `SharePieceSplash.vue` (14, 14b); vuelta de compartir solo con tests de fuente |
| 4 | Tarjeta en Ágora | Cumplido, falta teléfono | `AgoraPeriodCard.vue`, sección TU RESUMEN en `AgoraPage.vue` (15, 16, 21); capturas `tarjeta-*` |
| 5 | Grupo de prueba con interruptor | Cumplido, CI pendiente | `access.ts` (01), `resolveSharingViewer` (02), rutas admin (03), `AjustesCompartir.vue` (18); integración `access.test.ts` y `admin-access.test.ts`, no corridas |
| 6 | Sacar «Tus sesiones» | Cumplido, falta mirar en staging | `WeekStrip.vue` borrado; `mi-templo-sin-semana-source.test.ts` (plan 17) |
| 7 | Sacar el push del sábado | Cumplido | `notification-cron.ts`, `notification-cron-source.test.ts` (plan 10, `53dac4eec`) |
| 8 | Estiramiento a 5 minutos | Cumplido, CI y teléfono pendientes | `STRETCH_AURA_MIN_SECONDS = 300` (servidor), `STRETCH_AURA_SECONDS = 300` (app); `stretch-complete.test.ts`, `stretch-today.test.ts` no corridas |

## 2. Decisiones D-01 a D-19

| D | Plan | Dónde vive | Evidencia |
|---|---|---|---|
| D-01 | 04, 08 | `lastClosedWeekRef` y `isLastClosedRef` en `period-rules.ts`; proveedor de la semana en `period-splash.ts` | `share-period-rules` (61 casos); `period-splash.test.ts` (CI) |
| D-02 | 04, 08 | `monthNoticeIsOpen` (del 1 al 10 con la fecha de la sede) | mismos tests; el día 10 corta solo el aviso, no la tarjeta |
| D-03 | 10 | envío borrado en `notification-cron.ts`; plantilla `weekly_summary` queda | `notification-cron-source.test.ts`; commit `53dac4eec` |
| D-04 | 04, 05 | `PERIOD_MIN_SESSIONS` (2 y 4); `validateRef` estricto | `share-period-piece.test.ts`; `period-events.test.ts` (CI) |
| D-05 | 07, 12, 13, 14 | `orderSplashBatch` sin tope; `ShareSplashBatch.vue` | `share-splash-order`, `share-splash-batch-source.test.ts` (19), `splash-slides-source.test.ts`; capturas `tanda-3-*`, `tanda-5-*` |
| D-06 | 07 | `orderSplashBatch` (año solo; hazañas, mes, semana) | unit de orden; `splash-prompt.test.ts` (CI) |
| D-07 | 14 | un `presented` por aviso al mostrarse; cerrar con «×», «Ahora no» o el botón atrás deja todo visto | `present-piece.ts`; tests de fuente de `SharePieceSplash` |
| D-08 | 11, 14b | `returnStep` en `splash-batch.ts`; `awaiting` y `wasShared` | tests de `splash-batch` y de fuente; **sin prueba en pantalla real** |
| D-09 | 04, 06, 15 | `GET /api/members/share/period` (última semana y último mes cerrados) | unit de la ruta 17; `period-route.test.ts` (CI) |
| D-10 | 04, 06 | `isLastClosedRef` no mira el día 10 | `share-period-rules`; `period-route.test.ts` (CI) |
| D-11 | 15, 16 | `periodTabs`, `periodCardView`; sin datos no se dibuja | tests de `agora-period-card` (22); captura `tarjeta-nada` |
| D-12 | 17 | gate de Mi Templo sin «Tus sesiones» | `mi-templo-sin-semana-source.test.ts`; captura 9 pendiente (staging) |
| D-13 | 02, 02b | `resolveSharingViewer` (edad, rol, grupo de prueba) | `share-sharing-viewer.test.ts` (14); `access.test.ts` (15, CI) |
| D-14 | 01, 02 | `isTestGroupExempt` deja pasar `null` e `invite` | `share-access.test.ts` (24); unit del viewer; `access.test.ts` casos 2 y 3 (CI) |
| D-15 | 03, 18 | `GET` y `PUT /api/admin/share/access`; `AjustesCompartir.vue` | `share-access-admin.test.ts` (12); `admin-access.test.ts` (16, CI); sin captura (staging) |
| D-16 | 01, 03 | `setAchievementsLaunchDate`; podio nuevo solo si `fact.end >= launchDate` | `share-launch-reset`, `share-achievement-rules`; `admin-access.test.ts` casos 7 a 9b (CI) |
| D-17 | 01, 03 | dos claves `share.*` en `tenant_settings`, sin tabla ni migración | `share-access.test.ts`; `git diff` de migraciones vacío |
| D-18 | 09 | `STRETCH_AURA_MIN_SECONDS = 300` y `STRETCH_AURA_SECONDS = 300`; `auraMonthlyCap` y `auraMonthlyCapReached` los informa el servidor | tests de `stretchSession`; `stretch-complete.test.ts`, `stretch-today.test.ts` (CI); falta teléfono |
| D-19 | 19, 20, 21 | `/resumen-demo` (solo desarrollo) y 26 capturas en `.docs/capturas-227/` | `227-20-SUMMARY.md`, `227-21-SUMMARY.md`; revisión parcial, ver sección 6 |

## 3. Requisitos SM-01 a SM-12

| ID | Plan | Evidencia |
|---|---|---|
| SM-01 | 04, 05 | piezas `week` y `month` reales; `share-period-piece.test.ts` 22; `period-events.test.ts` (CI) |
| SM-02 | 06 | ruta `/period`; schema probado con el validador y serializador de Fastify; `period-route.test.ts` (CI) |
| SM-03 | 08 | `period-splash.ts`; `period-splash.test.ts` (CI) |
| SM-04 | 07, 11 a 14b | contrato `pieces`, tanda, vuelta de compartir; falta teléfono |
| SM-05 | 15, 16, 21 | tarjeta de Ágora; capturas `tarjeta-*` |
| SM-06 | 01 a 03 | grupo de prueba en el servidor; `access.test.ts` y `admin-access.test.ts` (CI) |
| SM-07 | 03, 18 | bloque del admin; sin captura, se mira en staging |
| SM-08 | 17 | Mi Templo sin «Tus sesiones» |
| SM-09 | 10 | push del sábado fuera |
| SM-10 | 09 | estiramiento a 5 minutos y tope del mes |
| SM-11 | 19, 20, 21 | demo y capturas |
| SM-12 | 22 | este documento y `227-UAT.md` |

## 4. Decisiones del planificador y de los ejecutores (todas tienen pregunta en el UAT)

- La tanda no tiene tope (plan 07). Un `presented` por aviso al mostrarse, también los que no se deslizaron (plan 14).
- Un aviso que el servidor rechaza no se reintenta (salvo el 429). Un 400 al compartir da el mensaje «Esa semana ya cerró: se compartió sin sumar Aura.» (plan 14).
- Con el año pendiente, la tanda muestra solo el año (plan 07).
- El botón de la hazaña bajó de 58 a 50 px y perdió el ícono (plan 12). El pie común cuida el área segura.
- Textos nuevos sin «resumen semanal»: aviso de permisos, categoría de notificaciones y plantilla del admin «Ya no se envía» (plan 10).
- Si no se abrió la pantalla de compartir, la tanda se reabre en el mismo aviso (plan 14b).
- Un menor no recibe ni la invitación: D-14 exime del grupo de prueba, no de la edad (plan 02).
- Error leyendo el acceso: en `/achievements` y en la cola cuenta como cerrado; en las demás rutas da 500 (plan 02).
- Reabrir «a todos» vuelve a mover la fecha de estreno de hazañas; apagar no la restaura (plan 03, caso 9b).
- El estreno del servidor toma el «hoy» más temprano entre las sedes activas (plan 03).
- La tarjeta abre en la pestaña que todavía no compartiste, empezando por la semana (plan 15).
- A 320 px los ejercicios de la tarjeta ocupan 4 renglones; el punto separador queda al final del renglón (plan 21).
- En la demo, «Compartir» solo marca compartido (plan 19).

## 5. Lo que no se probó en local

1. **Integración de la API: escrita y NUNCA corrida** (necesita MySQL; corre en CI). Archivos nuevos o tocados en `test/share/` y `test/sessions/`:
   - Nuevos: `access.test.ts` (15 casos), `admin-access.test.ts` (16), `period-events.test.ts` (12), `period-route.test.ts` (16), `period-splash.test.ts`.
   - Tocados: `_helpers.ts`, `context.test.ts`, `events.test.ts`, `year.test.ts`, `year-events.test.ts`, `achievements.test.ts`, `achievement-events.test.ts`, `achievement-splash.test.ts`, `splash-prompt.test.ts`.
   - `test/sessions/stretch-complete.test.ts` y `stretch-today.test.ts` (tocados).
   - Fuera de esas carpetas: `test/tenancy/iso-01-manifiesto.test.ts` (`ENTRADAS_BASELINE` 661).
   - Si alguno cae: mirar primero el filtro por gimnasio, el borde del día de estreno y el orden de las claves de acceso.
2. La tanda y la tarjeta en un teléfono real: deslizar, la pista de deslizar (no se ve en una captura estática), la vuelta de compartir, iPhone y Android.
3. El admin, Mi Templo y el estiramiento con datos reales (sin captura: no tienen pantalla de prueba).
4. Todo el recorrido real de «cerrado, grupo de prueba, abierto a todos» con alumnos de verdad.

## 6. Resultado local final y deuda anotada

| Verificación | Resultado |
|---|---|
| API unit | 3177 tests verdes; 2 archivos rojos admitidos por `sharp` (`olimpo-notice`, `profile-photo-reencode`) |
| App completo | 5792 tests verdes; 2 rojos admitidos de `test/level-display.test.ts` |
| Tipos | api 5, app 8, admin 44, los tres con `nuevos 0` |
| `lint:tenant` | código 0, `DISCREPANCIAS: 0` |
| `ENTRADAS_BASELINE` | 661 (3 rutas nuevas sobre 658) |
| Migraciones | ninguna; próxima libre 0388 |

Deuda anotada:
- La plantilla `weekly_summary` y `GET /progression/weekly-summary` quedan sin uso (A8 y A9).
- `PushPermissionDialog` puede coincidir con la tanda en el primer arranque.
- La vuelta de compartir en la tanda solo está cubierta por tests de fuente (no hay `@vue/test-utils`).
- `tarjeta-ambas-semana-320` original no servía; se reemplazó por capturas a 320 y 360 (plan 21).
- La captura de la pista de deslizar no muestra el amague.
- El admin no tiene vitest: `AjustesCompartir.vue` se verifica con tipos, eslint y greps.
- La invitación difiere 45 píxeles de la captura de la 226 pero coincide con la de la 225.1 (plan 20).
- La «×» queda a ras de la esquina de la pieza en los avisos de semana y mes (plan 20).
- Un archivo de tests tocó una línea más de lo previsto por plan en `hazana-splash-source.test.ts` y en `agora-portada-source.test.ts`, anotado en los SUMMARY 12 y 16.

Revisión visual de capturas: se miraron todas. El orquestador miró 4, el plan 21 otras 5 (`tarjeta-ambas`, `tarjeta-compartida-semana`, `tarjeta-ambas-mes-320`, `tanda-3-mes-320`, `tanda-3-hazana-320`) y un revisor aparte las 22 restantes.
- Defecto encontrado y arreglado (plan 21b, commit `d82fd3074`): en pantallas angostas y altas (360 px) el marco de la pieza del aviso de semana y mes perdía la proporción 9:16 (banda oscura arriba y abajo) y quedaba debajo de la «×». Ahora el marco es siempre 9:16 (unidades de contenedor, con respaldo) y empieza 6 px por debajo de la «×». Recapturados 390, 360 y 320 (tanda de 1, 3 y 5): sin bandas ni choques; la hazaña no cambió.
- `tarjeta-ambas-320.png` era una captura vieja del plan 20 (la demo todavía no se achicaba): se borró; valen `tarjeta-ambas-semana-320` y `tarjeta-ambas-mes-320`.
- Las capturas «vuelta» y «compartido» muestran el estado ya marcado armado por parámetros de la demo; la reaparición real al volver de compartir se prueba en el teléfono.
- Preguntas de gusto para Franco (en el UAT): a 320 px el renglón de ejercicios de la tarjeta ocupa 3 renglones (el diseño pedía hasta 2); con el relieve «la barra», el rótulo «MI SEMANA» de la tarjeta cae sobre una zona oscura y se lee con menos contraste.
- Base de tipos del admin: 44 (no 43).
