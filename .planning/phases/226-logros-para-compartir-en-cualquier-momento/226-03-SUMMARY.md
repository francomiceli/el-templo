---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 03
subsystem: api
tags: [olimpo, podiums, tick, tenancy, import-gate, tdd]
requires: ["226-01", "226-02"]
provides:
  - "olimpo-podium-rules.ts: buildPodiumRows, isPeriodSavable, launchDateOf, podiumMarkKey, needsClose (puras)"
  - "olimpo-podium-store.ts: PodiumKind, PODIUM_KINDS, periodEndOf, readUserPodiums (liviano)"
  - "achievement-launch.ts: ACHIEVEMENTS_LAUNCH_SETTING_KEY, readAchievementsLaunchDate, ensureAchievementsLaunchDate"
  - "olimpo-podiums.ts: runOlimpoPodiumClose + defaultPodiumCloseDeps() (paso del tick, dependencias perezosas)"
  - "gate test/unit/share-achievement-imports.test.ts (importaciones transitivas, corre local)"
affects: [226-04, 226-05, 226-07, 226-08]
key-files:
  created:
    - el-templo-api/src/modules/aura/olimpo-podium-rules.ts
    - el-templo-api/src/modules/aura/olimpo-podium-store.ts
    - el-templo-api/src/modules/aura/olimpo-podiums.ts
    - el-templo-api/src/modules/share/achievement-launch.ts
    - el-templo-api/test/unit/olimpo-podium-rules.test.ts
    - el-templo-api/test/unit/olimpo-podium-close.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
  modified:
    - el-templo-api/src/modules/aura/olimpo-push.ts
    - el-templo-api/src/jobs/notification-cron.ts
key-decisions:
  - "Dentro de un mismo período, un error en una zona o en un tipo (semana/mes) se registra con log.error y sigue con el siguiente; el error de zones/ensureLaunch/moduleEnabled sube al try/catch del cron"
  - "El insert del podio usa onDuplicateKeyUpdate sobre su propia columna: repetir el cierre conserva la fila ya guardada (la primera cuenta, la más cercana al cierre)"
metrics:
  tasks: 2
  commits: 5
---

# Phase 226 Plan 03: Cierre de podios del Olimpo Summary

Un paso más del tick de 5 minutos (`runOlimpoPodiumClose`, justo después del aviso del lunes y sin archivo nuevo en `src/jobs/`) que fija la fecha de estreno de las hazañas y guarda en `olimpo_podiums` a los 3 primeros de cada sede de cada semana y mes cerrados, con el mismo cálculo de la pantalla del Olimpo, insertando ANTES de marcar el período.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `8de781da8` | test(226-03): reglas del cierre de podios (rojo) |
| `a276a7714` | feat(226-03): reglas del cierre de podios |
| `c6be17320` | test(226-03): paso del cierre de podios (rojo) |
| `3802c278d` | feat(226-03): cierre de podios del Olimpo en el tick |

Más el commit de este resumen.

## Qué se hizo

- `olimpo-podium-rules.ts` (puro, importa solo `olimpoTopRanks` y tipos): `buildPodiumRows` filtra por zona (`members.get(userId)?.branchTimezone`) y por `branchId !== null`, agrupa por sede y pide los puestos a `olimpoTopRanks` (empates 1, 1, 3). El único `sort` propio es sede, puesto, alumno; no ordena por Aura. `isPeriodSavable` (`closedEnd >= launch`, con los tres bordes comentados), `launchDateOf`, `podiumMarkKey`, `needsClose`.
- `olimpo-podium-store.ts` (liviano: schema, tenant y date-utils): `PodiumKind`, `PODIUM_KINDS`, `periodEndOf` (formato manual, sin `toISOString`), `readUserPodiums` con `tenantWhere`, orden `period_start` desc y a igual fecha mes antes que semana, descarta un tipo desconocido. Cabecera con el motivo del ciclo.
- `achievement-launch.ts`: lee solo una fecha `YYYY-MM-DD` real (ida y vuelta por UTC; 2026-02-30 da null); `ensureAchievementsLaunchDate` inserta con `tenantValues` + `onDuplicateKeyUpdate` sobre la clave (no pisa una fecha existente). Cabecera: un solo escritor.
- `olimpo-podiums.ts`: orden (1) zonas, (2) `ensureLaunch` con la menor fecha de «hoy» de las zonas (`todayInTz`, sin día UTC), (3) corte por gamificación apagada (y `log.warn` si el estreno guardado no es una fecha válida), (4) por zona y tipo: período `pasada`, `isPeriodSavable`, `needsClose`, `countryEntries` (período `pasada`, mismo `now`), `buildPodiumRows`, `insertRows` y RECIÉN DESPUÉS `advanceMark`. La marca avanza también sin filas. `defaultPodiumCloseDeps()` perezosa, siete flechas, sin objeto a nivel de módulo. `advanceMark` usa `lt(settingValue, periodStart)` en el WHERE: solo avanza.
- `olimpo-push.ts`: una línea (`export` en `branchCountryZones`). `notification-cron.ts`: import y un bloque `try/catch` después del aviso del lunes (el fallo se registra y el tick sigue).
- Gate `share-achievement-imports.test.ts`: recorre importaciones de valor transitivas (ignora `import type`, `export type` y los `{ type X }` puros; sigue `export … from`, `import "x"` e `import("x")`; resuelve `x.ts` y `x/index.ts`). Cubre `olimpo-podium-store`, `olimpo-podium-rules`, `achievement-launch` y `achievement-rules`; `SHARE_ENTRIES` vacía para los planes 07 y 08. Incluye caso de control (el cierre de `olimpo-podiums.ts` llega a `olimpo-push`, `olimpo-service` y `notifications/`), una prueba del propio recorrido sobre un árbol sintético en un directorio temporal (directa, re-exportación, transitiva, por índice, multilínea, efecto, dinámica; y que `import type` y comentarios no disparan) y la fuente (solo `jobs/notification-cron.ts` importa `olimpo-podiums`).

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `olimpo-podium-rules.test.ts` | 28 tests en verde |
| `olimpo-podium-close.test.ts` | 20 tests en verde |
| `share-achievement-imports.test.ts` | 9 tests en verde |
| `olimpo-rank.test.ts` (sin tocar) | 22 en verde |
| Total de lo nuevo | 57 tests en 3 archivos |
| `check.sh api` | `api total 5 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0`, allowlist sin tocar |
| Prettier (archivos del plan) | limpio |
| Greps del `<automated>` (1 llamada en el cron, único importador, sin `DEFAULT_PODIUM_CLOSE_DEPS`, `src/jobs` sin archivos nuevos ni otros cambios, `olimpo-push.ts` una línea) | OK |
| Integración contra MySQL | NO corrida (CI); la escribe el plan 04 |

RED verificado: reglas (módulos inexistentes) y paso del tick (el control del gate y la fuente caían; el resto no cargaba).

## Mutaciones (después de commitear, deshechas con `git checkout -- <archivo>`; árbol limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) marcar antes de insertar | 4 tests: orden insertar/marcar, «si insertRows lanza no marca», «falla a mitad y otra repara», «falla entre guardar y marcar» |
| (b) `ensureLaunch` después del corte por módulo | 3 tests de «orden y estreno» (incluido el de gamificación apagada) |
| (c) `period: "esta"` en el pedido de la lista | «pide la lista de la semana/mes PASADA con el mismo now» |
| (c2) ventana `esta` en `olimpoPeriodWindow` | 7 tests (inicio del período, marcas, estreno, marca igual) |
| (d) `olimpo-podium-store.ts` re-exporta de `olimpo-podiums.ts` | gate del store y fuente «solo cron importa olimpo-podiums» |
| (d2) `achievement-launch.ts` re-exporta de `olimpo-push.ts` (importación indirecta) | gate de `achievement-launch` |

## Supuestos

- `readMark`, `insertRows` y `advanceMark` del `PodiumCloseDeps` reciben `(db, ctx, …)`; `insertRows` recibe `{ kind, timezone, periodStart, rows }` y `countryEntries` `{ country, timezone, kind, period: "pasada", now }` (la tabla del Olimpo se resuelve en el default con `PODIUM_TABLE_KEY`). El plan no fijaba estas firmas.
- Un solo `INSERT` multifila por período (atómico en InnoDB). Si no hay filas el default no consulta (drizzle no admite `values([])`) y la marca avanza igual.
- `onDuplicateKeyUpdate` conserva la fila ya guardada (no la actualiza con el recálculo): el podio refleja el primer cierre. Si más adelante se quisiera reflejar Aura tardía dentro del período, habría que cambiar el `set`.
- Los tests de integración de lo que hace el default (ventanas reales, privacidad, tenancy, comparación con `getBoard`) quedan para el plan 04; el `fakeDb`/dependencias falsas no evalúan el `where`.
- `LIGHT_ENTRIES` incluye además `olimpo-podium-rules.ts` y `achievement-rules.ts` (las reglas del ejecutor las nombran como módulos livianos).
- El gate sigue también las importaciones dinámicas `import("x")` (más estricto que lo pedido).

## Deviations from Plan

None - plan executed exactly as written. Detalles menores: el test de dependencias perezosas y el de «fuente» viven en `olimpo-podium-close.test.ts` (el plan los repartía entre ese archivo y el gate); el del gate pide solo el único importador. El `set` del `onDuplicateKeyUpdate` del insert usa ``sql`${userId}` `` y no `{ userId }` porque Drizzle exige una columna/expresión, no el valor.

## Bugs o sorpresas

- `test/unit/olimpo-notice.test.ts` falla en este worktree con `Cannot find package 'sharp'` (importa `olimpo-push` → … → `members/photo-reencode.ts`). Es el faltante de `sharp` conocido (se instala en CI) y no lo causa este plan: el plan solo agregó `export` a una función de `olimpo-push.ts`, sin importaciones nuevas. No se corrigió.
- Un cierre con `launch === null` (fila con valor no fecha) no guarda nada; queda un `log.warn` por tick. Hoy solo escribe una fecha válida este mismo paso.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin rutas ni tablas nuevas; las consultas del plan llevan `tenantWhere`/`tenantValues`.

## Self-Check: PASSED

Archivos y commits verificados (`8de781da8`, `a276a7714`, `c6be17320`, `3802c278d`).
