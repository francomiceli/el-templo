---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 05
subsystem: api
tags: [analytics, comunidad, vuelta, embudos, aura, lista]
requires: ["231-01", "231-02", "231-03", "231-04"]
provides:
  - comeback, giftFunnel y listFunnel en GET /api/admin/analytics/community/numbers
metrics:
  commits: ["a3f5c18d9", "834d27634"]
  completed: 2026-12-22
---

# Phase 231 Plan 05: vuelta por función y embudos de Aura y de la lista Summary

Tres bloques nuevos de la respuesta, sin consultas nuevas: la vuelta por función (B-4) y los dos embudos por asistencia (B-5). Ninguna ruta ni lista nueva.

## Commits

| Tarea | Commit      | Contenido                                                                                                      |
| ----- | ----------- | -------------------------------------------------------------------------------------------------------------- |
| 1     | `a3f5c18d9` | `community-comeback.ts`, `PeriodFichas`, dataset y fichas en `prepare()`, schema, `community-comeback.test.ts` |
| 2     | `834d27634` | `community-class-funnels.ts`, schema de embudos, `community-class-funnels.test.ts`                             |

## Firmas

```ts
// community-people.ts
interface PeriodFichas { current: Map<number, PersonInPeriod>; previous: Map<number, PersonInPeriod> } // SIN recorte de alcance
// community-comeback.ts (puro)
buildComeback(dataset, fichas: PeriodFichas, scope: Pick<Scope, "branchId" | "country">): ComebackBlock
// community-class-funnels.ts (puro)
buildGiftFunnel(dataset, fichas: PeriodFichas, scope): GiftFunnelBlock
buildListFunnel(dataset, fichas: PeriodFichas, scope): ListFunnelBlock
// community-numbers-service.ts: Prepared suma { dataset, fichas } (mismas consultas, sin repetir)
```

- Vuelta: `usedInWeek(feature, userId, week)` es el único lugar que decide si usó la función (lista: primera o última apertura en la semana; regalar: regalo vigente de alumno por `sessionDate`). Conjuntos por persona armados una vez.
- Embudos: `attendancesOf` filtra por sede y país de la PROPIA asistencia (D-15); `chainCounts` cuenta cada asistencia mientras pase las condiciones en orden; `stepValues` divide por el paso medido anterior; `lostBetween` y `worstStep` (el primero si empatan, ninguno si nadie se pierde).
- "Tiene la app" es `everOpenedApp` de la ficha de ESA quincena, buscada en el mapa completo. "Abrió la app" usa `dataset.appDays` sin recortar (margen de un día a cada lado).
- Las cuatro funciones sin medir y `gift_sheet` salen de `unmeasured(...)` (tabla `UNMEASURED`), con los valores en null.
- Schema: `nullableRatioSchema` y `nullableStepValueSchema` (`["object","null"]`) para lo que no se mide.

## Tests (contra el MySQL en memoria, DB_PORT=3307)

| Archivo                         | Resultado                                                      |
| ------------------------------- | -------------------------------------------------------------- |
| community-comeback.test.ts      | 10 de 10                                                       |
| community-class-funnels.test.ts | 37 de 37                                                       |
| community-access.test.ts        | 40 de 40                                                       |
| community-near.test.ts          | 15 de 15                                                       |
| community-comparisons.test.ts   | 26 de 26                                                       |
| community-groups.test.ts        | 38 de 41, **3 fallan por el plan 04, no por este** (ver abajo) |

Los seis corrieron juntos en una sola corrida. `tsc --noEmit` 0 errores y prettier limpio sobre mis archivos. NO corrí `lint:tenant` ni el chequeo de tipos de tests.

## Mutaciones (5, todas restauradas y comprobadas con `diff`)

| Mutación                                                          | Resultado                                 |
| ----------------------------------------------------------------- | ----------------------------------------- |
| lista: solo la primera apertura de la fila (sin `lastDay`)        | muere (2: domingo-lunes y columna actual) |
| regalar: por el día en que se dio (`givenDay`) en vez de la clase | muere (1: regalar columna actual)         |
| tiene la app con `hasApp` en vez de `everOpenedApp` (D-21)        | muere (12)                                |
| fichas recortadas por alcance en vez del mapa completo            | muere (2: D-15 y país)                    |
| `worst` con `>=` (el último si empatan)                           | muere (2)                                 |

No mutado por el tope: el filtro por la sede de la propia asistencia (D-15) en `attendancesOf`; lo protegen los casos de `guest` (ficha en una sede, asistencias en otra) y el de España, pero sin mutación comprobada.

## Desviaciones

1. **Firma `(dataset, fichas, scope)` en vez de `(dataset, periods, scope)`.** Las quincenas ya están en `dataset.periods`; hacen falta las fichas sin recorte para buscar a quien asistió en una sede distinta de la suya. `prepare()` devuelve `dataset` y `fichas` (los mapas que ya armaba), sin consultas ni cálculo repetidos.
2. **Los porcentajes de `traits`/`cuts` ya habían roto `community-groups.test.ts`** (plan 04): `assertPctHasBase(all)` espera 9 y da 128 (los cuts), y dos claves (`near.accepted`, `cut.plan.monthly`) que ese test espera como 400 ahora son listas válidas. NO es de este plan y no lo toqué; hay que actualizar esas tres aserciones al cerrar la fase (el conteo de pct depende de todos los bloques).
3. Para las pruebas, una sede por caso con UNA persona en los embudos (el conteo se lee a mano) y sedes aparte para los totales y las marcas. Sin `lint:tenant`: no hay rutas, tablas ni consultas nuevas.
4. Trailer `Co-Authored-By: Claude Opus 5.6` como pidieron las reglas del pedido.

## Known Stubs / Threat Flags

Ninguno. T-231-15: `attendancesOf` filtra por sede y país de la asistencia (tests con ficha en una sede y asistencias en otra, y con España). T-231-16: lo que no se mide viaja en null con razón de `UNMEASURED`, probado por fila y paso. T-231-17: sin consultas nuevas; conjuntos armados una vez.

## Lecciones para los planes siguientes

- `Prepared` ya trae `dataset` y `fichas` (mapas completos de las dos quincenas): un bloque que cuente asistencias o fechas sueltas los usa sin tocar la base.
- Un dueño con `branchId` necesita `country: "AR"` en `expectHttpMatchesService` (el HTTP responde con el país de la sede).
- Para contar a mano los embudos: una sede por caso con una persona, leída por `branchId`. Los totales, `worst` y las fuentes van en sedes con varias personas.
- `ratio(0, 0)` da `pct: null` y `ratio(0, n)` da 0: sirven para distinguir "nadie llega" de "no llegó ninguno".
- La quincena de España puede ser otra cerca del lunes 00:00 de Madrid: pasar `quincena: cur.start` en la consulta por país ES.
- `assertPctHasBase` cuenta TODA clave `pct*`: cada bloque que se suma cambia el total que espera `community-groups.test.ts` (ver desviación 2).
- Prettier por nombre de archivo; las mutaciones con `-t REQ-06` filtran por título.

## Dudas para Franco

Ninguna bloqueante. Menor: los embudos cuentan asistencias (no personas), como en la maqueta; la pantalla debería decirlo (el plan de la pantalla lo cubre).

## Self-Check: PASSED

Archivos creados (`community-comeback.ts`, `community-class-funnels.ts` y sus dos tests) y commits `a3f5c18d9` y `834d27634` presentes; worktree limpio salvo este SUMMARY.
