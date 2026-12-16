---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 01
requirements: [REQ-21]
completed: 2026-12-15
---

# Phase 228 Plan 01: Suite de la app en verde y CI que la corre

La suite completa de la app pasa entera (276/276 archivos), `app-check` del CI corre `pnpm test` antes del build, y queda fija la base única del typecheck de la app. Cero cambios en `src/`, API y admin.

## Qué se hizo

1. `el-templo-app/test/level-display.test.ts` alineado con los 6 niveles reales (kairos): arreglo esperado, `toHaveLength(6)`, glifo `☉`, kairos distinto de alfa, nombre `Kairos`, y entradas inválidas `Kairos` / `KAIROS`. Prettier aplicado.
2. `.github/workflows/ci.yml`: paso `Unit tests` (`run: pnpm test`) en `app-check`, entre Security audit y Build, sin `continue-on-error`, sin `env`. Comentario de cabecera actualizado. El job no se renombró.
3. `typecheck-app.sh` commiteado (existía sin seguimiento) y base `228-TYPECHECK-BASE-app.txt` generada una vez: **9 errores previos**, 0 con línea/columna.

## Commits

- `18da23b93` feat(228-01): level-display con los 6 niveles (kairos)
- `d25f3932f` feat(228-01): el CI corre los tests de la app en app-check
- `5b5637cd3` feat(228-01): base del typecheck de la app para la fase 228

## Tests (resultados reales)

- `vitest run test/level-display.test.ts`: 1 archivo, 19 tests pasados, 0 fallados.
- `vitest run` (suite completa de la app, hora local): 276 archivos pasados, 6094 tests pasados, 0 fallados.
- `TZ=UTC vitest run` (suite completa): 276 archivos pasados, 6094 tests pasados, 0 fallados. Sin dependencias de zona horaria detectadas.
- `vitest run` de P, R y D (`puertas-de-entrada`, `-arranque`, `-deep-link`): 3 archivos, 82 tests pasados (44 + 23 + 15), sin cambios en esos archivos.
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base`, sale 0.
- `git diff --name-only f046505dd -- el-templo-app/src el-templo-api el-templo-admin`: vacío.
- YAML de `ci.yml` validado con `python3 yaml.safe_load`: OK. En `app-check` `pnpm test` queda antes de `pnpm run build`; `continue-on-error` aparece 1 vez (el del Lint, previo).
- API: no corrida (este plan no la toca).

## Desvíos del plan

- El diff de `ci.yml` agrega 4 líneas (el paso, `name`, `run` y una línea en blanco separadora) y quita 1, en vez del máximo de 3 agregadas indicado. La línea extra es solo el espacio entre pasos, igual que los pasos vecinos.
- El HEAD de la rama al empezar era `807bfb81b` (no `f046505dd`); las referencias de línea del plan coincidieron igual.

## Decisiones tomadas

Ninguna que se apartara del plan.

## Textos para el alumno

Ninguno ([BORRADOR]: ninguno).

## Queda para Franco

- El push que estrena el paso `Unit tests` en el CI (el CI no se miró; sin push).
- Deuda menor: el comentario de `el-templo-app/src/modules/training/level-display.ts:50` dice «5 exact lowercase strings» y quedó viejo (son 6). No se tocó por ser `src/`.
