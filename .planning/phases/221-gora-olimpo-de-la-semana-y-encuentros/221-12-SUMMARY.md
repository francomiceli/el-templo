---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 12
subsystem: api
tags: [olimpo, aura, notifications, tick, privacy, integration-tests]
requires: ["221-11"]
provides:
  - "olimpo-push.ts: olimpoNoticeDue, olimpoNoticeSettingKey, olimpoNoticeRefId, runOlimpoWeeklyNotice"
  - "OLIMPO_NOTICE_COPY.weekly en notifications/types.ts"
  - "cuarto paso de runNotificationQueueTickForTenant (sin job nuevo)"
affects: [221-14, 221-15, 221-16]
key-files:
  created:
    - el-templo-api/src/modules/aura/olimpo-push.ts
    - el-templo-api/test/unit/olimpo-notice.test.ts
    - el-templo-api/test/aura/olimpo-push.test.ts
  modified:
    - el-templo-api/src/modules/notifications/types.ts
    - el-templo-api/src/jobs/notification-cron.ts
decisions: []
requirements: [COM-01, COM-03]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 12: Aviso del lunes del Olimpo Summary

Cada lunes entre las 10:00 y las 20:00 de la hora de cada país (una vez por país, zona y semana) quien terminó la semana entre los puestos 1 al 10 de "Aura de la semana" de todas las sedes de su país recibe su puesto y su Aura. Es un paso más del tick que ya corre cada 5 minutos: no hay archivo nuevo en `src/jobs/` ni rutas nuevas.

## Qué se hizo

- Comprobado al empezar: existen `olimpoCountryEntries`, `olimpoTopRanks`, `olimpoTable`, `olimpoWeekWindow` y `OlimpoMemberRow.branchTimezone`. HEAD de partida `a6e60d2ff`, árbol sin cambios míos.
- Tarea 1: `olimpoNoticeDue(tz, now)` (lunes y `[10:00, 20:00)` locales; `closedMonday` = lunes de la semana anterior con `giftWeekRange` + `addDays`), `olimpoNoticeSettingKey(país, zona)`, `olimpoNoticeRefId(lunes)` y `OLIMPO_NOTICE_COPY.weekly`.
- Tarea 2: `runOlimpoWeeklyNotice(db, ctx, log, now)`:
  1. Módulo `templo-gamification` apagado → `{ zones: 0, queued: 0 }`.
  2. Pares (país, zona) distintos de las sedes activas y presenciales (`tenantWhere`).
  3. Por par: `olimpoNoticeDue`; si toca, se lee la clave `olimpo.notified_week.<país>.<zona>` (una consulta barata): si ya vale `closedMonday`, se sigue.
  4. CALCULAR: `olimpoCountryEntries({ country, timezone, table: semana, week: "pasada", now })` y `olimpoTopRanks(entries, 10)`; quedan solo los alumnos cuya sede tiene esa zona. Si lanza, el error sube y la semana no queda reclamada.
  5. RECLAMAR: `INSERT` de la clave con valor vacío (`onDuplicateKeyUpdate` deja la clave como está) y `UPDATE settingValue = closedMonday WHERE tenant + clave + settingValue <> closedMonday`; gana solo si `readAffectedRows === 1`.
  6. ENCOLAR con `queueAdHocNotification` (cada uno con su `try/catch (err: unknown)` y `log.error`). Cuenta el que devuelve un id distinto de `-1`.
  7. Un `log.info` por par reclamado (país, zona, semana y números; nunca un nombre).
- `jobs/notification-cron.ts`: solo el import y el bloque nuevo (`try/catch` propio) entre el paso de encuentros y `initFirebase()`.

## Título y cuerpo EXACTOS del aviso y a dónde lleva

- Título: `Llegaste al Olimpo`
- Cuerpo: `Terminaste la semana en el puesto {rank} entre todas las sedes, con {aura} de Aura. Mirá cómo quedó.` (ejemplo del test: `... en el puesto 3 entre todas las sedes, con 45 de Aura. Mirá cómo quedó.`)
- Al tocarlo en la app nueva: `route = /agora?semana=pasada&sedes=todas` (`OLIMPO_NOTICE_ROUTE`). En la app vieja: destino `app_section` / sección `mi_templo` (abre Mi Templo).
- Datos que llegan a la app (verificado en las filas de `pending_notifications` del test y en `buildPushData` de `notifications/service.ts`): `route: "/agora?semana=pasada&sedes=todas"`, `destination: "app_section"`, `destinationSection: "mi_templo"`, `notificationId`. En la bandeja: `kind = "olimpo_semana"` y `refId = YYYYMMDD` del lunes de la semana cerrada (p. ej. `20261123`).
- Categoría `motivacion` (DP-16). Sin teléfono registrado queda solo en la bandeja. Con la categoría apagada no hay ni cola ni bandeja.

## Commits

- `1f1bf4cf4` feat(221-12): cuándo toca el aviso del lunes y qué dice
- `88fee290f` feat(221-12): aviso del lunes a quienes llegaron al Olimpo
- el commit de este SUMMARY: `docs(221-12): resumen del plan`

## Resultado exacto de cada comando

| Comando | Resultado |
| --- | --- |
| Unitario `test/unit/olimpo-notice.test.ts`, tras la tarea 1 | 17 de 18 verdes; el rojo era el caso de fuente del tick, a propósito hasta la tarea 2 |
| Unitario `olimpo-notice`, tras la tarea 2 | 18 de 18, menos de 1 s |
| `test/aura/olimpo-push.test.ts` | 1.ª corrida 18 de 19 (error del test: ver desviación 1); luego 20 de 20 en 55,2 s (tests 45,1 s) |
| `test/communications/novedades-push.test.ts` (corre el tick completo) | 30 de 30, 66,6 s |
| `test/tenancy/con-04-crons-per-tenant.test.ts` | 8 de 8, 33,5 s (el `Error` del log es el caso "explota solo para el segundo gimnasio", intencional) |
| `test/tenancy/con-06-lint.test.ts` | 36 de 36, 38,4 s |
| `tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores (tras cada tarea y al final) |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 accesos cubiertos por exenciones, igual que al empezar: no sumé ninguna) |
| `tsc --noEmit -p tsconfig.test-check.json` (8 GB, `timeout 500`) | 1.ª vez: 1 línea mía (`TS1470`, `import.meta` en el unitario, corregido con `__dirname` como los otros unitarios). 2.ª vez: salida 2, 639 líneas, 263 con `error TS` = línea de base; cero líneas de `olimpo-push`, `olimpo-notice` o `notification-cron` |
| `prettier --check` de los 4 archivos | todos con estilo Prettier |
| `ls src/jobs \| grep -ci olimpo` | 0 |
| `git diff --quiet HEAD -- test/tenancy/con-04-crons-per-tenant.test.ts` | sin cambios |
| `git diff` de `notification-cron.ts` | solo el import y el bloque nuevo (15 líneas agregadas) |
| `console.`, `any`, `NOW()`, `CONVERT_TZ`, la palabra prohibida en los archivos nuevos | 0 coincidencias |
| `git diff --diff-filter=D` del commit | sin borrados |

Las corridas de integración fueron de a una, en primer plano, ninguna pasó a segundo plano.

## Mutaciones (copia al scratchpad antes; restaurada con `cp` y `cmp` idéntico después de cada una)

Unitario (`olimpo-push.ts`):

| # | Mutación | Resultado |
| --- | --- | --- |
| (a) | quitar la condición de que sea lunes | mordió: fallan "martes 10:05" y "cada día de la semana menos el lunes" (más el de fuente, rojo hasta la tarea 2) |
| (a2) | quitar el tope de las 20:00 (dejar "desde las 10:00") | mordió: fallan "19:59 sí, 20:00 no", "23:59", "los instantes en UTC" y "Madrid 19:59 / 20:00" |

Integración (`olimpo-push.test.ts`, 20 casos). Las planeó el plan en UNA corrida; las hice cada una por separado para que cada una demuestre algo (una corrida con las cuatro juntas dio 17 rojos de 20, sin decir nada de cada una):

| # | Mutación | Resultado |
| --- | --- | --- |
| (b) | saltear el reclamo (`if (false as boolean) continue;`: se encola siempre y la clave nunca se escribe) | mordió, 5 rojos: "tres alumnos" (la clave no queda escrita), "segunda corrida", "dos procesos a la vez", "Madrid" y "dos zonas" |
| (b2) | extra: reclamo que queda pero sin la condición `settingValue <> closedMonday` en el `WHERE` | mordió, 1 rojo, 2 corridas de 2: "dos procesos a la vez". Es la que prueba que la condición va en el `WHERE` (las corridas en serie no la distinguen porque la lectura barata de la clave ya corta) |
| (c) | pedir la semana `"esta"` en vez de `"pasada"` | mordió, 17 rojos de 20: ningún puesto sale |
| (d) | no filtrar los destinatarios por la zona de la sede | mordió, 15 rojos de 20: con un país de dos zonas cada alumno recibe un aviso por cada par (país, zona) |
| (e) | en `olimpoCountryEntries` (`olimpo-service.ts`), armar `entries` sin descartar a quien no está en `members` | mordió, 5 rojos: oculto con 999, menor, sin plan, equipo y "Madrid". Fallan por el puesto del visible (`puesto 2` en vez de `puesto 1`), no por un nombre: ver "Para el orquestador", punto 3 |

## Cobertura de privacidad (obligatoria)

Un caso por cada motivo en `olimpo-push.test.ts`: oculto con 999 (el visible de más Aura lee "puesto 1" y el oculto no tiene ni cola ni bandeja), menor con 999, sin plan con 999, equipo con 999 y un visible sin Aura. Más: ningún cuerpo ni título contiene el nombre de pila de los otros alumnos sembrados; el puesto del aviso coincide con `OlimpoService.getBoard(..., { sede: "todas", semana: "pasada" }, now).board.me.rank` (con empate 1, 1, 3); otro gimnasio no cruza (con su propio contexto, su alumno de 999 lee "puesto 1" y el de El Templo también el suyo); sin el módulo de Aura el gimnasio 2 da `{ zones: 0, queued: 0 }` sin cola ni clave.

## DP-26: los cinco archivos que corren el proceso con la hora real (no se modificó ninguno)

| Archivo | ¿Corre el tick completo? | ¿Afirma una cantidad exacta de filas en `pending_notifications`? | ¿Siembra Aura de la semana anterior a visibles con teléfono? | Riesgo |
| --- | --- | --- | --- | --- |
| `test/notification-plan-renewal.test.ts` | No: llama `runPlanRenewalWarnings` | No (sin `toHaveLength` de cola) | No (sin `auraTransactions`, ni perfil de comunidad) | Ninguno |
| `test/notification-class-reminder.test.ts` | No: llama `runClassReminderForTenant` / `runMorningEnergyForTenantTz` | Sí, pero filtradas por usuario y plantilla (`classReminderRowsFor`) | No (sin `auraTransactions`; el único `memberProfiles` es de otro tema) | Ninguno |
| `test/notification-batch-push-time.test.ts` | No: solo `resolveBatchPushDeliveryAt` y helpers puros | No | No | Ninguno |
| `test/notifications/custom-rules-engine.test.ts` | No: llama `runPlanRenewalWarnings` | No | No (siembra `attendance` y `memberProfiles` para las reglas, no Aura) | Ninguno |
| `test/communications/novedades-push.test.ts` | Sí: `runNotificationQueueTick` (L702-L720) | Sí, pero filtra por el `socio` (`rows.filter(r => r.userId === socio)`) | No | Ninguno. Se corrió completo: 30 de 30 con el paso nuevo adentro |

Ninguno cumple las dos condiciones. El plan decía que "cinco archivos corren el tick completo": en verdad solo `novedades-push` lo hace; los otros cuatro llaman a funciones sueltas de `notification-cron.ts` que no incluyen el paso nuevo.

## Deviaciones del plan

1. **Test 09:55, `zones` distinto de 0 (corregido en el test, no en el código).** Mi primera versión afirmaba `{ zones: 0, queued: 0 }`. Fallaba porque el test crea una sede de España (Madrid) y las 09:55 de Buenos Aires son las 13:55 en Madrid: ese par SÍ está en franja y se reclama (`zones: 1`) sin alumnos que avisar. El comportamiento del código es el correcto (cada zona reclama su semana). El test ahora afirma `queued: 0`, cola vacía y la clave de Argentina sin escribir. Evidencia: `olimpo-push.test.ts`, caso "lunes 09:55".
2. **Casos agregados al test** (más de los del plan): "dos procesos a la vez" (`Promise.allSettled` de dos corridas con el mismo `now`; muerde la mutación b2), "un país con dos zonas" (sede de Córdoba con zona `America/Argentina/Cordoba`, misma hora que Buenos Aires; sin él la mutación (d) era equivalente porque ningún país del test tenía dos zonas) y la comprobación de que el módulo apagado del gimnasio 2 no deja ni cola ni clave.
3. **Mutaciones separadas**, no en una sola corrida (ver arriba). Más la (b2) agregada.
4. **Orden RED/GREEN de la tarea 2:** el test de integración se escribió después de la implementación, no antes. Compensado con las mutaciones (b), (b2), (c), (d) y (e), que mordieron. La tarea 1 sí fue RED primero (el unitario falló por módulo inexistente antes de crear `olimpo-push.ts`).
5. **Rama.** La rama es `feat/comunidad-2` (la que pide el orquestador), no `worktree-agent-*`: se verificó que HEAD no está en una rama protegida ni detached antes de cada commit.
6. **La plantilla de la tabla DP-26 del plan** hablaba de "cinco archivos que corren el tick completo": ver la tabla (solo uno lo corre).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-221-45 (privacidad), T-221-47 (duplicado), T-221-49 (un fallo frena la cola) y T-221-50 (el puesto del aviso difiere de la pantalla) mitigados y con mutación que muerde (e, b/b2, `try/catch` propio, caso contra `getBoard`). T-221-46: la plantilla recibe solo dos números y un caso busca los nombres sembrados en los cuerpos. T-221-48: la lectura de la clave corta el paso antes de calcular la lista. T-221-51: sin archivo en `src/jobs/`, `con-04-crons-per-tenant.test.ts` sin cambios y verde.

## Para el orquestador

1. **El paso reclama aunque no haya a quién avisar.** Si en un país nadie quedó en el Olimpo, la clave igual se escribe con la semana y `zones` cuenta ese par: así el tick no recalcula la lista cada 5 minutos el resto de la franja.
2. **Una zona = una clave.** Hoy Argentina tiene una sola zona; si algún día una sede tuviera otra, ese par (país, zona) tendría su propia clave y su propia lista de destinatarios (alumnos de sedes de esa zona). El puesto se calcula sobre todo el país, con la ventana semanal de ESA zona (el mismo criterio que DP-8 de la pantalla).
3. **Quien no figura (oculto, menor, sin plan, equipo, otro país, sin nombre de pila) no recibe el aviso**: es la misma intersección de `olimpoCountryEntries` que usa la pantalla. El filtro por zona de la sede también deja afuera a quien no esté en `members` (doble red). Por eso la mutación (e) se ve en los puestos, no en un aviso al oculto.
4. **Plan 14 / 16 (app):** el aviso lleva `route = /agora?semana=pasada&sedes=todas`. `isAgoraPushRoute` de `utils/agora-deep-link.ts` debe aceptar exactamente esa forma (y `/agora`); `parseAgoraDeepLink` devuelve `{ week: 'pasada', scope: 'todas' }`. La app vieja abre Mi Templo.
5. **Gate de tenancy:** `lint:tenant` sigue en `DISCREPANCIAS: 0` sin tocar la lista de exenciones. `ENTRADAS_BASELINE` sigue en 628 (el plan 11 lo lleva a 629). No hay rutas nuevas.
6. **Dato para Franco:** el paso se activa por sí solo en el primer lunes después del deploy a las 10:00 de cada país. Con los datos de producción de hoy nadie vio nunca el Olimpo: conviene avisar a los profes antes del primer lunes.
7. **Rojos previos sin tocar:** `gifts-push` (7), `gift-eligibility` (1) y `level-display` de la app (2). No se corrieron.
8. Archivos temporales (copias de mutación, `mutate.py`, salida del `tsc` de tipos de tests) quedaron en el scratchpad de la sesión.
9. No se tocaron `ROADMAP.md`, `STATE.md`, la versión de la app ni nada en `/home/franco/projects/el-templo`.

## Para el UAT

- Con `DRY_RUN` apagado y un alumno con teléfono registrado y Aura la semana pasada: el lunes entre las 10:00 y las 20:00 llega "Llegaste al Olimpo" con su puesto. Tocarlo en la app nueva abre Ágora en "Semana pasada" y "Todas las sedes" (cuando exista el plan de la app); en la app vieja abre Mi Templo.
- Un alumno oculto, menor, sin plan o del equipo con mucha Aura NO recibe el aviso.
- Quien apagó "Motivación" en Perfil no lo recibe ni lo ve en la bandeja.
- Reiniciar el servidor un lunes a las 11:00 no manda el aviso otra vez. Hacerlo a las 20:30 no lo manda ese día ni al siguiente (la semana se pierde a propósito).

## Self-Check: PASSED

- Existen `olimpo-push.ts`, `olimpo-notice.test.ts` y `olimpo-push.test.ts`, y `types.ts` y `notification-cron.ts` modificados.
- Existen en `feat/comunidad-2` los commits `1f1bf4cf4` y `88fee290f`.
- Las siete mutaciones (a, a2, b, b2, c, d, e) restauradas (`cmp` idéntico); `git status --short` sin cambios míos pendientes antes de este SUMMARY.
