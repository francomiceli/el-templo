---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 01
subsystem: api
tags: [share, achievements, pure-rules, tdd]
requires: []
provides:
  - "achievement-rules.ts: hoja sin imports con familias, refs, escalones, medallitas, compartible y lista ordenada de avisos"
  - "tenure-milestones.ts: completedMonths, tenureStepMonths, nextTenureStepMonths"
affects: [226-02, 226-05, 226-06, 226-07, 226-08]
tech-stack:
  added: []
  patterns: ["hoja pura sin imports (como year-exercise-lines.ts)"]
key-files:
  created:
    - el-templo-api/src/modules/share/achievement-rules.ts
    - el-templo-api/test/unit/share-achievement-rules.test.ts
  modified:
    - el-templo-api/src/modules/shared/tenure-milestones.ts
    - el-templo-api/test/unit/tenure-milestones.test.ts
key-decisions:
  - "completedMonths valida ambas fechas con ida y vuelta por Date.UTC (2026-02-30 da 0) y se apoya en addMonthsClamped"
  - "parseAchievementRef acepta antigüedad con cualquier dato entero >= 3 (la restricción al escalón actual la hace isShareableAchievementRef)"
metrics:
  tasks: 2
  commits: 5
---

# Phase 226 Plan 01: Reglas puras de las hazañas Summary

Reglas puras de «Mis hazañas» del lado del servidor: refs enteros `familia × 1.000.000 + dato`, escalones, medallitas armadas, «nueva» después del estreno, compartible solo el escalón actual o un podio propio y lista ordenada de avisos pendientes. Sin base, sin «hoy», sin textos.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `4fe6b1ac2` | test(226-01): meses completos y escalón de antigüedad (rojo) |
| `f8529568e` | feat(226-01): escalón de antigüedad sobre los hitos existentes |
| `39df39a09` | test(226-01): reglas puras de las hazañas (rojo) |
| `1db10e2c3` | feat(226-01): reglas de las hazañas |

Más el commit de este resumen.

## Qué se hizo

- `tenure-milestones.ts`: `completedMonths` (sobre `addMonthsClamped`), `tenureStepMonths`, `nextTenureStepMonths`; comentario de que «La Histórica» usa la misma definición de hito que el aviso de aniversario (D-04). Nada de lo existente se tocó; los casos viejos del test tampoco (`git diff 2a40e1954 -- tenure-milestones.test.ts | grep -c '^-[^-]'` da 0).
- `achievement-rules.ts`: hoja con todo el contrato de `<interfaces>` (`ACHIEVEMENT_FAMILY`, `MEDAL_ORDER`, `SESSION_STEPS`, `SPECIAL_STEPS`, `achievementRef`, `podiumRefOf`, `parseAchievementRef`, `podiumPeriodOfRef`, `currentStep`, `nextStep`, `isNewStep`, `buildAchievementMedals`, `podiumRefs`, `isShareableAchievementRef`, `withoutSharing`, `pendingAchievementNotices` y los tipos). Se exporta además el tipo `BuildAchievementMedalsInput` para los tests y el cargador del plan 05.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `share-achievement-rules.test.ts` | 93 tests en verde (122 `expect(`) |
| `tenure-milestones.test.ts` | 64 tests en verde (30 nuevos, los 34 viejos intactos) |
| Total unit | 157 tests, 2 archivos |
| `check.sh api` | `api total 5 nuevos 0` |
| Prettier (4 archivos del plan) | limpio |
| `grep -c '^import' achievement-rules.ts` | 0 (y un test lo fija, más «sin la palabra clase») |
| Exports pedidos (6 funciones) | 6 |

RED verificado en ambas tareas: el test de antigüedad falló 30 de 64 antes de implementar, y el de las reglas ni cargaba (módulo inexistente).

## Mutaciones (no commiteadas, deshechas copiando el original; el árbol quedó limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) aceptar cualquier escalón <= actual | «con 200 sesiones solo el ref de 200 es compartible, el de 25 no (D-16)» y «antigüedad y especiales: solo el escalón actual» |
| (b) `isNew` sin mirar `launched` | «sin fecha de estreno nada es nuevo (D-21)» y «nada nuevo → lista vacía» |
| (c) `SESSION_STEPS` con 75 en vez de 100 | 7 tests (constantes, bordes de `currentStep`/`nextStep`, caso del plan, `shared`, `withoutSharing`) |
| (d) aceptar martes en `parseAchievementRef` | «ref 4261208 es null (martes)» y «podiumPeriodOfRef: refs rotos dan null» |
| (e) sesiones antes que podios | 4 tests de `pendingAchievementNotices` (orden, presentado, compartido, no nuevo) |
| (f) no excluir lo compartido | «lo ya compartido también sale, aunque no esté presentado» |

## Supuestos

- `parseAchievementRef` para antigüedad solo exige `dato >= 3` (como dice el plan); que sea un hito válido y el actual lo decide `isShareableAchievementRef` y el `validateRef` del plan 07.
- `podiumRefOf` acepta 2000-01-03 (lunes) y 2000-01-01 (mes) como mínimos; el dato de mes `YYMM` de enero de 2000 es 1, que es válido (dato >= 1).
- `buildAchievementMedals` descarta los podios con período inválido DESPUÉS de cortar a los primeros 10 (así lo dice el plan); `count` cuenta todos los hechos recibidos aunque alguno se descarte.
- En `pendingAchievementNotices`, un podio nuevo y compartido se excluye igual que una medallita compartida; el orden entre podios es por `start` descendente y a igual `start`, mes antes que semana.

## Deviations from Plan

None - plan executed exactly as written. Único detalle de proceso: la implementación de la tarea 2 se escribió antes del test, así que se apartó el archivo fuera del repo para mostrar el RED real, se commiteó el test y después se restauró para el GREEN.

## Bugs o sorpresas

Ninguno. No se tocaron rutas, jobs ni tablas (no corresponde `lint:tenant`); no hay migración.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Archivos y commits verificados (`4fe6b1ac2`, `f8529568e`, `39df39a09`, `1db10e2c3`).
