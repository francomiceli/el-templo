---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 01
subsystem: api
tags: [share, tenant_settings, test-group, achievements, launch-date]
requires: []
provides:
  - "share/access.ts: parseShareAccess, readShareAccess, writeShareAccess, isShareEnabledFor, isTestGroupExempt"
  - "setAchievementsLaunchDate (escritura forzada del estreno)"
  - "isNew del podio exige fact.end >= launchDate (D-16)"
affects: [227-02, 227-03]
key-files:
  created:
    - el-templo-api/src/modules/share/access.ts
    - el-templo-api/test/unit/share-access.test.ts
    - el-templo-api/test/unit/share-launch-reset.test.ts
  modified:
    - el-templo-api/src/modules/share/achievement-launch.ts
    - el-templo-api/src/modules/share/achievement-rules.ts
    - el-templo-api/src/modules/share/achievement-summary.ts
    - el-templo-api/test/unit/share-achievement-rules.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
    - el-templo-api/test/unit/share-achievement-splash.test.ts
    - el-templo-api/test/unit/share-achievement-piece.test.ts
    - el-templo-api/test/share/achievements.test.ts
    - el-templo-api/test/share/achievement-splash.test.ts
requirements-completed: [SM-06]
completed: 2026-12-11
---

# Phase 227 Plan 01: grupo de prueba de compartir y D-16 Summary

El servidor sabe con una consulta quién puede compartir (dos claves `share.*` en `tenant_settings`, cerrado por defecto, la invitación exenta), y un podio ganado antes de la fecha de estreno ya no avisa; hay una escritura forzada de esa fecha para el día que se abre a todos. Ninguna ruta corta nada todavía.

## Qué se hizo

1. **`share/access.ts`** (liviano, en `LIGHT_ENTRIES`). `parseShareAccess` puro: `open` solo con el valor exacto `"1"`; `test_group` con JSON dentro de try, solo enteros seguros positivos, sin repetidos, ordenados, tope 200 (los menores). `readShareAccess` hace UNA consulta con `tenantWhere` y deja propagar un error de la base. `writeShareAccess` valida todo antes de escribir (más de 200 ids distintos lanza `Error` sin tocar la base), upsert con `tenantValues`. `isTestGroupExempt(null | "invite")` es la regla única de D-14.
2. **D-16 en las reglas.** `BuildAchievementMedalsInput.launchDate: string | null` (requerido); el podio es nuevo si `launched && launchDate !== null && start === último cerrado && end >= launchDate`. `achievement-summary.ts` pasa `launchDate: launch`. `setAchievementsLaunchDate` (valida con `isRealIsoDate`, PISA, devuelve la vigente); cabecera de `achievement-launch.ts` con dos escritores. `ensureAchievementsLaunchDate` intacta (no pisa).
3. **Tests de integración de la 226** (escritos, NO corridos local: corren en CI): helper `lastClosedEnd` en ambos archivos; `achievements` (8b) y `achievement-splash` (6) y (9) pasan a estrenar en `lastClosedEnd("week")` sin cambiar expectativas; casos nuevos (8g) y (13) con los dos lados del borde.

## Commits

| Commit | Mensaje |
|---|---|
| c9996fcec | test(227-01): reglas del grupo de prueba (rojo) |
| ce8099d0c | feat(227-01): grupo de prueba de compartir en tenant_settings |
| 3f22b7749 | test(227-01): podio anterior al estreno y estreno forzado (rojo) |
| 6d4ae7e76 | feat(227-01): el podio ganado antes de abrir compartir no avisa (D-16) |
| 7be052bb3 | test(227-01): los podios de la 226 estrenan el último día del período (D-16) |

## Verificaciones

- Tarea 1: `share-access.test.ts` 24 tests + gate de importaciones 13 = 37 verdes. Mutaciones: (a) `open` con "true" cae «open_to_all es true SOLO con el valor exacto «1»»; (b) `isTestGroupExempt` sin `null` cae «sin pieza y la pieza `invite` quedan exentas»; (c) sin tope cae «250 ids distintos se corta en 200». Restaurado el archivo tras cada una (diff vacío).
- Tarea 2: rules + launch-reset + summary-load + splash + imports = 160 verdes (5 archivos); con `share-access` y `share-achievement-piece` = 190 verdes (7 archivos). `olimpo-podium-close.test.ts` 20 verdes (no falló por `sharp`). Mutación: sacar `fact.end >= input.launchDate` hace caer 2 casos nuevos («un período que terminó ANTES…» y «el estreno solo mira los podios…»). Restaurado.
- Suite unit completa de la API: 2954 tests verdes, 95 archivos verdes; 2 archivos no cargan por `sharp` (`olimpo-notice.test.ts`, `profile-photo-reencode.test.ts`), falta conocida, no tocados.
- `check.sh api`: `api total 5 nuevos 0` (tras tarea 1 y tarea 2). `lint:tenant`: exit 0, `DISCREPANCIAS: 0`.
- `tsc -p tsconfig.test-check.json`: 667 líneas antes y después; 0 errores en mis archivos salvo TS2835 de `import()` dinámicos ya existentes en `share-achievement-splash.test.ts`. Prettier limpio en todos los archivos tocados.
- Integración (8b, 8g, splash 6, 9, 13): NO corridos local (MySQL); corren en CI.

## Casos de integración revisados que NO cambian

- `achievements.test.ts` (10): estreno `today() - 11`, anterior a cualquier domingo pasado (como mucho 7 días atrás) → el podio sigue nuevo. (13): solo afirma `podium.count`. (8a): sin estreno. (6), (7), (9), (14): sin estreno o sin afirmar `isNew` de podio.
- `achievement-splash.test.ts` (2), (3), (4), (5), (10), (11), (12): no siembran podio (o su aviso es de sesiones). (7): podios viejos, no avisan con ninguna regla. (8): menor, espera null: sigue siendo null, pero el podio ya no es «nuevo» 6 de cada 7 días y la prueba la sostienen las sesiones nuevas (la 100 sigue siendo nueva).
- `achievement-events.test.ts`: no depende del estreno (`isShareableAchievementRef` mira los podios guardados).
- `grep -n "seedPodium(" test/share/*.test.ts` revisado: ningún otro caso con podio + estreno de ayer esperando «nuevo».

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Dos tests unitarios ajenos al plan arman `buildAchievementMedals` sin `launchDate`**
- **Found during:** tarea 2 (GREEN): 3 casos de `share-achievement-splash.test.ts` cayeron (el podio dejaba de ser nuevo) y el campo requerido rompe el tipado.
- **Fix:** una línea en cada helper: `launchDate: launched ? LAUNCH : null` (splash, LAUNCH = 2026-11-01, anterior al fin de los podios del caso) y `launchDate: "2026-01-01"` (piece). No cambia ninguna expectativa.
- **Files modified:** `test/unit/share-achievement-splash.test.ts`, `test/unit/share-achievement-piece.test.ts`
- **Commit:** 6d4ae7e76

## Supuestos

- `launchDate` es requerido en `BuildAchievementMedalsInput` (como dice el contrato del plan), no opcional: así un llamador que lo olvide no compila en vez de degradar en silencio.
- Default del builder `input()` de `share-achievement-rules.test.ts`: `launchDate: "2026-01-01"` (anterior a todas las fechas del archivo; no cambia ningún caso previo).
- `writeShareAccess` cuenta el tope sobre ids ya limpios y distintos (repetidos o inválidos no suman); valida todo antes de escribir, así un pedido inválido no deja la primera clave escrita.
- `readShareAccess` no atrapa errores de la base: quien llama (plan 02) los trata como «sin acceso».

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (sin rutas nuevas; consultas con `tenantWhere`/`tenantValues`, `lint:tenant` 0).

## Self-Check: PASSED

Archivos creados presentes (`access.ts`, `share-access.test.ts`, `share-launch-reset.test.ts`); los 5 commits existen en `feat/compartir-logros`.
