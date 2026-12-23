---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 11
subsystem: admin, api
tags: [admin, aura, regalos, comunidad, retiro]
requires: ["231-10"]
provides:
  - bloque "Cómo se está usando" retirado de la pestaña Aura de Comunidad y de GET /admin/aura/gifts (tarea 1)
metrics:
  commits: ["d8fe399f9"]
  completed: 2026-12-22
---

# Phase 231 Plan 11: retirar "Cómo se está usando" y cierre

**Estado: completo.** La tarea 1 la hizo el ejecutor. La tarea 2 (cierre, `231-HUMAN-UAT.md` y tabla de requisitos) la hizo el orquestador. Resultado de las pruebas con base y de los controles finales: sección "Cierre".

## Tarea 1 (`d8fe399f9`)

Admin:

- `RegalosTab.vue`: se borra la tarjeta `regalos-usage` entera (tabla, skeleton y nota), `weeks`, su asignación en `load()`, el tipo `GiftWeek` y `weekLabel` del import de `utils/ymd` (ya no se usa ahí). Se ajustaron el comentario de cabecera y el rótulo de sección. `weekLabel` sigue en `utils/ymd.ts`.
- `useAuraGiftsApi.ts`: se borran `GiftWeek` y `weeks` de `AdminGiftsResponse`.
- Ningún otro archivo de `components/comunidad/` se tocó.

API (`modules/aura`):

- `gift-admin-queries.ts`: se borran `weeklyGiftUsage`, `WeeklyGiftUsage`, `GIFT_USAGE_WEEKS` y `weekStartSql`, y con ellos quedaron sin uso `STAFF_ROLES`, los imports `ALL_STAFF_ROLES`, `notInArray`, `AnyMySqlColumn` y `giversPct`. Se ajustaron cabecera y docs (`giftsByCoach` decía "igual que la medición de `weeklyGiftUsage`").
- `gift-admin-routes.ts`: `GET /gifts` ya no arma `weeks`; la respuesta es `{ items, truncated }` (sin `Promise.all`, una sola lectura).
- `gift-schemas.ts`: sale `weeks` de `properties` y de `required`.
- `gift-rules.ts`: se borra `giversPct` (solo la usaba la medición) y la línea D-21 de la cabecera.

Tests:

- `gifts-admin-list.test.ts`: se borra el `describe` "medición de las últimas 4 semanas" (casos 6, 7 y 7b), `WeekUsage` y `weeks` de `ListBody`, y los imports que quedaron sin uso (`giftWeekRange`, `todayInTz`, `DEFAULT_TENANT_TIMEZONE`). Del caso 8 se sacó solo el bloque que miraba `weeks`: sigue sembrando un regalo en el gimnasio 1, listando como admin del gimnasio 2 con `includeVoided` y afirmando `items` vacío (aislamiento de la lista). Título: "no ve los regalos del gimnasio 1" (antes "ni asistencias", que solo se medían en `weeks`). Quedan los casos 1, 2, 3, 3b, 4, 5 y 8 (7 casos; había 10).
- `aura-gift-rules.test.ts`: se borra el `describe` de `giversPct` (2 tests); 42 → 40 tests, y el unitario pasa.

## Controles (resultados reales)

| Control                                                                   | Resultado                                                            |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------- | ------------------ | --------------------------- | -------------- |
| `vitest --config vitest.config.unit.ts test/unit/aura-gift-rules.test.ts` | 40 tests pasan                                                       |
| `tsc --noEmit` de la API (caché propia)                                   | 0 errores                                                            |
| `vue-tsc` del admin con caché propia                                      | 53 errores, igual que la base; 0 en `RegalosTab` y `useAuraGiftsApi` |
| eslint sobre `RegalosTab.vue` y `useAuraGiftsApi.ts`                      | 0 avisos                                                             |
| prettier sobre los 8 archivos tocados                                     | sin cambios pendientes                                               |
| `grep weeklyGiftUsage\\                                                   | WeeklyGiftUsage\\                                                    | giversPct\\    | GIFT_USAGE_WEEKS\\ | weekStartSql`en`src`y`test` | sin resultados |
| `grep regalos-usage\\                                                     | GiftWeek`en`el-templo-admin/src`                                     | sin resultados |
| Tests con base (`gifts-admin-list`)                                       | corridos por el orquestador, ver "Cierre"                            |
| `pnpm run build` del admin, `lint:tenant`, tipos de tests completos       | corridos por el orquestador, ver "Cierre"                            |

No hay mutaciones: es código que se va.

## Desviaciones

1. Se borró también `giversPct` de `gift-rules.ts` y su test unitario: el plan lo pedía en la acción y en `<files>`, pero no lo nombra la verificación del caso; quedó sin ningún uso.
2. Se sacó "ni asistencias" del título del caso 8 y la cabecera del test dejó de nombrar D-21 y la medición.
3. Cada commit lleva dos trailers `Co-Authored-By` (Opus 5.6 por las reglas, Sonnet 5.5 por el sistema).

## Archivos de test con base a correr

- `test/aura/gifts-admin-list.test.ts` (esperado: 7 casos pasan).
- Los tres de la tarea 2 del plan 10: `test/tenancy/iso-01-manifiesto.test.ts`, `test/tenancy/iso-03-analytics.test.ts`, `test/tenancy/iso-03-cobertura-analytics-resto.test.ts`.

## Known Stubs / Threat Flags

Ninguno. T-231-35: el aislamiento de `items` entre gimnasios se conserva (caso 8).

## Lecciones para los planes siguientes

- Un `tsc -p tsconfig.test-check.json` completo aborta por memoria en este entorno: lo corre el orquestador.
- Al recortar un `describe` de test, contar imports que solo él usaba (`randomUUID`, `giftWeekRange`...): no hay `noUnusedLocals` ni eslint en la API que los marque.
- Pendiente de la tarea 2 (plan 11): comprobar que `git diff --name-only origin/master...HEAD` no incluya `el-templo-admin/src/components/comunidad` salvo `RegalosTab.vue`; en esta rama hay también los archivos nuevos de `components/analytics/comunidad` de los planes 09 y 10, que no son de esa carpeta.

## Requisitos

Los archivos `community-*` sin carpeta están en `el-templo-api/test/analytics/`.

| Req    | Lo cubre                                                                                                                                                        |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-01 | `community-people` ("cada alumno cae en un grupo y la suma de los cuatro es el total") y `community-groups` ("los cuatro grupos suman lo que asistió")          |
| REQ-02 | `community-groups` ("el movimiento cuadra con los grupos")                                                                                                      |
| REQ-03 | `community-groups` ("cada número abre exactamente a sus personas"), `community-near`, `community-comparisons` ("cada fila y su lista tienen la misma cantidad") |
| REQ-04 | `community-near` ("3 asistencias entran y 2 no, partidos por el cartel", "quien dijo que no al cartel nunca está")                                              |
| REQ-05 | `community-near` (cuatro casos: 5 y 4 asistencias, recibido hasta el cierre, recibido después o anulado)                                                        |
| REQ-06 | `community-comeback` (siete casos)                                                                                                                              |
| REQ-07 | `community-comeback`, `community-class-funnels`, `community-share-funnel`, `community-encuentros-funnel` ("sin medir, con su razón")                            |
| REQ-08 | `community-class-funnels` ("cada paso es un subconjunto del anterior") y `community-share-funnel`                                                               |
| REQ-09 | `community-class-funnels` ("QR, a mano y Wellhub suman todas")                                                                                                  |
| REQ-10 | `test/unit/community-comparison` y `community-comparisons` ("quedan afuera y no entran en la tasa")                                                             |
| REQ-11 | `test/unit/community-comparison` (bordes 7,9 / 8 / 9,9 / 10 y 29 / 30) y `community-comparisons`                                                                |
| REQ-12 | `community-people` y `community-groups` (domingo 23:30, lunes 00:30, Madrid y Buenos Aires)                                                                     |
| REQ-13 | `community-comparisons`, `community-class-funnels`, `community-comeback` (forma de la respuesta) y `test/unit/community-comparison` ("ratio")                   |
| REQ-14 | `community-access` y `test/tenancy/iso-03-analytics` (casos de `/community/numbers` y `/community/people`)                                                      |
| REQ-15 | Búsqueda en el código (sección "Cierre") y paso humano 3                                                                                                        |
| REQ-16 | `community-verification` (cero diferencias sobre la base de tests) y paso humano 2 (producción)                                                                 |
| REQ-17 | Prueba en Chrome con datos inventados (15 comprobaciones) y paso humano 3                                                                                       |

Índices: ningún plan de la fase pidió uno nuevo.

## Cierre (orquestador, 2026-12-22)

Sobre la rama con todos los planes unidos:

| Control                                                                                                                                            | Resultado                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Integración, 15 archivos: todos los `community-*`, `iso-01-manifiesto`, `iso-03-analytics`, `iso-03-cobertura-analytics-resto`, `gifts-admin-list` | 399 pasan, 1 salteada                                                     |
| Unitarios: comparación, definiciones, comparador, reglas de regalos                                                                                | 189 pasan                                                                 |
| `tsc` de la API, `lint:tenant`                                                                                                                     | 0 errores, DISCREPANCIAS 0                                                |
| Tipos de tests completos                                                                                                                           | 287 errores, los mismos que antes de la fase, ninguno en archivos tocados |
| Build del admin                                                                                                                                    | compila                                                                   |
| Diff contra `origin/master` (`590a8f415`) en migraciones, `db/schema`, app, web, `package.json` y lockfiles                                        | vacío                                                                     |
| Búsqueda del desafío de la barra en los archivos nuevos                                                                                            | vacía                                                                     |
| `components/comunidad`                                                                                                                             | solo cambió `RegalosTab.vue`                                              |

La salteada es "la quincena anterior como elegida": los datos de prueba ofrecen una sola quincena y corre sola cuando haya dos.

Ensayo de las diez consultas contra producción, en solo lectura, Argentina, quincena del 7 al 20 de diciembre (todavía sin comparar con la pantalla, que no está subida): todas terminan bien, entre 1,3 y 14,7 segundos con un tope de 30, y los controles dan 0. Asistieron 814: dan 147, miran 415, con app sin comunidad 163, sin app 89. Se sostienen la foto y haber recibido Aura de un compañero, y en los cortes solo Jujuy (9,4 y 11,6 puntos), igual que en la maqueta. No sale una fila de Wellhub en el corte por plan porque ninguno de sus 19 alumnos abrió la app.
