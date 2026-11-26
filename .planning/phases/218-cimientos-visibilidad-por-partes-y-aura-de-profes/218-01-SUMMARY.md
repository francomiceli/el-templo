---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 01
subsystem: api
tags: [visibilidad, comunidad, olimpo, reglas-puras, typecheck-baseline]
requires: []
provides:
  - "resolveCommunityVisibility, appearsInAttendees, olimpoAccess, parseCommunityChange, planCommunityUpdate (reglas puras)"
  - "218-TYPECHECK-BASELINE.md (línea de base de app y admin)"
affects: [218-02, 218-03, 218-04, 218-05, fase-221]
key-files:
  created:
    - .planning/phases/218-cimientos-visibilidad-por-partes-y-aura-de-profes/218-TYPECHECK-BASELINE.md
  modified:
    - el-templo-api/src/modules/scheduling/community-visibility.ts
    - el-templo-api/test/unit/community-visibility.test.ts
decisions:
  - "Sin decisiones de producto propias: se implementó exactamente lo que fija el plan."
metrics:
  tasks: 2
  completed: 2026-11-26
requirements: [VIS-01, VIS-02, VIS-04]
---

# Phase 218 Plan 01: Reglas puras de visibilidad por partes Summary

Worktree verificable sin instalar nada (symlinks) y reglas puras del interruptor general, "quiénes van" y Olimpo, con la reciprocidad del Olimpo y el plan de qué columnas guardar al tocar un interruptor.

## Commits

- `b53bb36d0` docs(218-01): línea de base de typecheck del worktree
- `d6e11918f` feat(218-01): reglas puras de visibilidad por partes (general, quiénes van, Olimpo)

## Qué se hizo

**Tarea 1.** Lockfiles verificados por md5 (api `b783a93688`, app `063bf7a8e6`, admin `8cd26e21a3`, package.json raíz `def354cc8e`: iguales a los de los proveedores). Symlinks creados con la forma protegida `test -e || test -L || ln -s`:
- `el-templo-api/node_modules` -> `et-comunidad/el-templo-api/node_modules`
- `el-templo-app/node_modules` -> `et-202-carga/el-templo-app/node_modules`
- `el-templo-admin/node_modules` -> `el-templo/el-templo-admin/node_modules`
- `node_modules` (raíz) ya era symlink a `el-templo/node_modules`: no se tocó.
- `el-templo-api/.env` y `.env.development` -> `el-templo/el-templo-api/` (su `DB_HOST` es `localhost`).
Todos ignorados por git (`git status --short` limpio). Línea de base: API `tsc` 0 errores y `lint:tenant` 0 discrepancias; app 20 errores y admin 36 de `vue-tsc` (lista completa en `218-TYPECHECK-BASELINE.md`).

**Tarea 2 (TDD).** RED: 40 tests nuevos fallando (18 viejos pasaban). GREEN: 58/58. Se agregaron al final de `community-visibility.ts`, sin imports y sin tocar `isMinor`, `defaultVisible`, `effectiveVisible` ni `listAccess`: `CommunityPreferences`, `CommunityVisibility`, `resolveCommunityVisibility`, `appearsInAttendees`, `OlimpoAccessReason`, `olimpoAccess`, `CommunityChange`, `parseCommunityChange`, `CommunityColumnSet`, `planCommunityUpdate`.

## Verificación

| Criterio | Evidencia |
| --- | --- |
| 5 funciones exportadas | `grep -c` = 5 |
| `effectiveVisible` sigue | `grep -c` = 1 |
| Sin imports en el módulo | `grep -n "^import"` vacío |
| Tests nuevos >= 30 | 40 nuevos (`it(` de 18 a 58) |
| Unit test | `vitest run --config vitest.config.unit.ts`: 58 passed |
| API typecheck | `npx tsc --noEmit` = 0 |
| Gate de tenancy | `pnpm lint:tenant` = `DISCREPANCIAS: 0` |
| typecheck:tests | sin líneas para `community-visibility` |
| Prettier | corrido sobre los 2 archivos |
| Test de integración | ninguno en este plan |

La API no tiene script de ESLint (`eslint` sin config en `el-templo-api`); el lint de la API es `lint:tenant`.

## Deviations from Plan

**1. [Rule 3 - criterio no cumplible] `node_modules/node_modules` del admin ya existía**
- El criterio `test ! -e .../el-templo-admin/node_modules/node_modules` da falso: ese symlink (a sí mismo, fecha 7 de julio) YA existía en `/home/franco/projects/el-templo/el-templo-admin/node_modules/` antes de esta ejecución. No lo creé yo (los míos son de hoy 16:49 y ninguno quedó dentro de un proveedor). Los otros tres proveedores no tienen `node_modules/node_modules`. No se tocó nada del checkout principal.
- Acción: ninguna; informado.

Fuera de eso, el plan se ejecutó tal cual. Un detalle de entorno: la herramienta de shell rechazó comandos con `cd` + `git` o heredocs combinados; se dividieron en comandos simples.

## Decisiones propias

Ninguna de producto. Menor detalle: el `describe` de `planCommunityUpdate` agrega dos casos más que `<behavior>` (general + olimpo enviados juntos, y menor con general + olimpo true rechazado), que fijan que lo enviado no se pisa y que el rechazo del menor vale también junto con el general.

## Known Stubs

Ninguno. Las funciones nuevas todavía no las consume el servidor (lo hacen los planes siguientes).

## Lecciones para los ejecutores siguientes

- `effectiveVisible` sigue exportado y usado por 6 archivos; lo reemplaza el plan 05.
- `planCommunityUpdate` recibe `current` con `general`, `attendees`, `olimpo` crudos (NULL = sin elegir) más `dateOfBirth`, `branchCountry`, `todayLocal`; devuelve solo las columnas a escribir (no materializa defaults). Mapeo a columnas: `attendees` = `community_visible` existente; `general` y `olimpo` son las columnas nuevas.
- Legacy `visible:false` escribe las tres en false (incluye `attendees`/`community_visible = false`).
- Para ejecutar en este worktree: tsc de la API tarda poco; `vue-tsc` de app y admin tarda un par de minutos. Comparar por archivo y código contra `218-TYPECHECK-BASELINE.md`, no por número de línea.
- Herramienta de shell: no combinar `cd` con `git`, ni usar heredocs; usar la herramienta Write/Edit para archivos y `cd` dentro de un subshell solo para comandos no-git.

## Self-Check: PASSED

- `218-TYPECHECK-BASELINE.md`, `community-visibility.ts` y su test existen.
- Commits `b53bb36d0` y `d6e11918f` presentes en el historial.
