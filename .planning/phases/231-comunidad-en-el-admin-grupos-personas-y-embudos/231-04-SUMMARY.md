---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 04
subsystem: api
tags: [analytics, comunidad, a-un-paso, rasgos, cortes, listas]
requires: ["231-01", "231-02", "231-03"]
provides:
  - near, traits y cuts en GET /api/admin/analytics/community/numbers
  - listas near.* y cut.* en /community/people
metrics:
  commits: ["4dd341cc2", "c2c10c878"]
  completed: 2026-12-22
---

# Phase 231 Plan 04: a un paso, rasgos y cortes de Comunidad Summary

Tres bloques puros que salen de las mismas fichas del plan 02: a un paso (B-3), rasgos de quienes dan contra quienes miran (B-1) y cortes por sede, antigüedad, plan y teléfono (B-6). El número de cada fila es el largo de la misma selección que arma su lista.

## Commits

| Tarea | Commit      | Contenido                                                                                                 |
| ----- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 1     | `4dd341cc2` | `community-near.ts`, `near.*` en listas, servicio y schema, `community-near.test.ts`                      |
| 2     | `c2c10c878` | `community-traits.ts`, `community-cuts.ts`, `cut.*` en listas, schema, tests de comparaciones y de acceso |

## Firmas

```ts
// community-near.ts (puro)
type NearKey = "accepted" | "unanswered" | "watchers" | "declined"
NEAR_ROWS; nearListKey(key); isNearKey(raw)
membersOfNear(people, key): PersonInPeriod[]
buildNear(current, previous): NearBlock                // siempre 4 filas, `declined` con aside

// community-traits.ts (puro)
TRAITS: { key, label, has }[]                          // 8, en el orden de la maqueta
bandByAttendanceAndTenure(person) / bandByAttendance(person)
buildTraits(current, previous): TraitsBlock

// community-cuts.ts (puro)
type CutDimension = "branch" | "tenure" | "plan" | "platform"
cutListKey(dim, value) / isCutDimension(raw) / isCutValue(dim, value)
membersOfCut(people, dim, value): PersonInPeriod[]     // solo con app
buildCuts(current, previous, scope: Pick<Scope, "branchId">): CutsBlock
```

`ListKey` suma `{ kind: "near"; row }` y `{ kind: "cut"; dimension; value }`. Claves: `near.<fila>` y `cut.<dimensión>.<valor>` (sede: `cut.branch.<id>`, id entero sin ceros a la izquierda). `CommunityNumbers` suma `traits`, `near` y `cuts`; el schema declara todos los campos (`comparison` de un corte es `["object","null"]`).

## Tests (contra el MySQL en memoria, DB_PORT=3307, de a uno)

| Archivo                       | Resultado |
| ----------------------------- | --------- |
| community-near.test.ts        | 15 de 15  |
| community-comparisons.test.ts | 26 de 26  |
| community-access.test.ts      | 40 de 40  |

`tsc --noEmit` 0 errores y prettier limpio sobre mis archivos. NO corrí `lint:tenant` ni el chequeo de tipos de tests (los corre el orquestador). Ninguna ruta ni gate nuevo: no sumé rutas, solo campos de la respuesta.

## Mutaciones (5 en total, todas restauradas y comprobadas con `diff`)

| Mutación                                                                       | Resultado                              |
| ------------------------------------------------------------------------------ | -------------------------------------- |
| `watchers` con `receivedPeer + receivedCoach === 0` en vez de `!receivedEver`  | muere (2: REQ-05 lo saca y la fila)    |
| cortes con `minPoints: 10` en vez de `SUSTAINED_MIN_POINTS_CUTS`               | muere (P-10, 8,3 puntos)               |
| corte por antigüedad ajustado por asistencia Y antigüedad                      | muere (D-13)                           |
| rasgos con una sola franja para todos (`"todos"`)                              | muere (REQ-10: `excluded` y las tasas) |
| `buildCuts` con la quincena anterior SIN recorte de alcance (`previousByUser`) | muere (P-10: el total anterior)        |

## Decisiones y desviaciones

1. **`buildCuts(current, previous, scope)`, sin el parámetro `branches`.** Los nombres de las sedes salen de la ficha (`branchName`) y solo hacen falta las sedes con gente hoy: no hay nada que cargar ni filtrar aparte, y una sede ajena no tiene cómo aparecer. El contrato del plan 01 (`cut.branch.<id>`) se respetó tal cual (el brief decía `branch_<id>`: se usó el punto del contrato).
2. **El plan ajusta por asistencia Y antigüedad** (como en la maqueta: `both`), y solo la antigüedad ajusta por asistencia. Consecuencia que el test deja asentada: si todos los del plan Mensual tienen más de un año y todos los demás menos de un mes, esa fila es "Son muy pocos" (sin franja en común), aunque la antigüedad sí compare con los mismos datos.
3. **Filas de plan en el orden de `PLAN_ROWS`** (Mensual, 3 a 4 meses, 6 meses o más, De prueba, Bonificado, Wellhub, Sin plan vigente), no en el de la maqueta (Wellhub antes de Prueba). El orden de la maqueta solo se pidió para los rasgos.
4. **Rasgos con una fila por rasgo siempre que haya franja en común**: la comparación no depende del rasgo, así que si no hay franja comparable en una quincena no sale ninguna (`rows: []`) y los tamaños `gives`/`watches` siguen viajando.
5. **Textos de rasgos con constantes**: "Abrió la app 8 días o más" y "Tiene 3 o más compañeros habituales" salen de `APP_DAYS_TRAIT` y `HABITUAL_PARTNERS`; la definición de "a un paso" de `NEAR_MIN_ATTENDANCES` y `WATCHER_MIN_ATTENDANCES`.
6. **`isCutValue` de sede no mira el alcance**: valida solo la forma del id. Una sede ajena da lista vacía porque `membersOfCut` trabaja sobre personas ya filtradas; el título de una lista de sede sale de las personas de la selección (vacía: "Sede"), nunca de buscar el nombre por id, así no se revela cuál es.
7. Para commitear por tarea, las cuatro piezas compartidas (lists, service, schema, types) se commitearon primero sin traits/cuts y después completas; ambos commits compilan y pasan sus tests.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-231-11: `cut.branch.<id>` con una sede ajena da lista vacía y no nombra la sede (tests con admin_sede y con admin de Argentina). T-231-12: el resto sale del mismo alcance; test con España (3 personas, no suman a Argentina). T-231-13: la marca sale de la API, con los bordes 8,3 / 10,0 / 29 / 30 en integración.

## Lecciones para los planes siguientes

- **`sede` en `expectHttpMatchesService` para un dueño**: pasar `country: "AR"` en los filtros, si no el HTTP responde con el país AR y el servicio con null.
- **Plataforma de un alumno**: un `seedToken` con una sola plataforma ya fija el teléfono si no hay ingreso con plataforma. Al sembrar tokens para otro rasgo, el corte por teléfono los cuenta (en el test, android = 30 + 31).
- **`seedInGroup(app_only)` deja un ingreso sin plataforma**: para probar teléfono hay que sumar un `seedLogin` con `platform` posterior.
- **Sembrar con `seedPeople` + `seedInGroup` en un helper `squad`**: 400 personas en dos quincenas siembran en unos 3 s y toda la corrida del archivo tarda 15 s.
- **Un escenario por sede + `branchId`** deja los porcentajes contables a mano; una sola prueba sin sede (`country: "AR"`) cuadra totales (390) y órdenes.
- **Para que `compareAdjusted` dé un número exacto**, usar tamaños con cuenta redonda: 10 de 30 contra 10 de 40 da 8,3 (entre 8 y 10); 15 de 30 contra 16 de 40 da 10,0 justo.
- **Cada bloque nuevo debe entrar en `everyoneSeenBy` de `community-access.test.ts`** (ya entran `near` y `cuts`): así las listas nuevas se recorren con cada rol y sede.
- El schema de `comparison` de un corte es `["object","null"]` y funciona con fast-json-stringify; `assertPctHasBase` revisa también `pctExact`.

## Dudas para Franco

Ninguna bloqueante. Menor: el orden de las filas del corte por plan (Prueba y Bonificado antes que Wellhub, como las definiciones) difiere de la maqueta; se cambia en `PLAN_ROWS` si lo quiere igual.

## Self-Check: PASSED

Archivos creados (`community-near.ts`, `community-traits.ts`, `community-cuts.ts`, `community-near.test.ts`, `community-comparisons.test.ts`) y commits `4dd341cc2` y `c2c10c878` presentes; worktree limpio salvo este SUMMARY.
