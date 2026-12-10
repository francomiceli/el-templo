---
phase: 224-la-llegada-del-invitado
plan: 01
subsystem: api
tags: [referrals, revert, docs]
requires: []
provides:
  - "Código de invitación PREFIJO-XXXX restaurado (D-07)"
  - "Hojas de la 223 coherentes con FRAN-7K2Q"
affects: [224-02]
key-files:
  deleted:
    - el-templo-api/src/db/migrations/0382_referral_code_names.sql
    - el-templo-api/test/migrations/0382-referral-code-names.test.ts
    - el-templo-api/src/modules/referrals/name-code.ts
    - el-templo-api/test/unit/referral-name-code.test.ts
    - el-templo-api/test/referrals/code-names.test.ts
  modified:
    - el-templo-api/src/db/schema/users.ts
    - el-templo-api/src/modules/referrals/service.ts
    - el-templo-api/src/modules/referral-partners/code-resolver.ts
    - el-templo-api/src/modules/referral-partners/service.ts
    - el-templo-api/test/referral-partners/code-resolver.test.ts
    - el-templo-api/test/referrals/code-generation.test.ts
    - el-templo-api/test/auth/register.test.ts
    - el-templo-api/test/referrals/anti-fraud.test.ts
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-UAT.md
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-VERIFICATION.md
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-VALIDATION.md
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md
    - .planning/compartir-logros/MILESTONE.md
requirements-completed: [D-07, D-08, D-09]
---

# Phase 224 Plan 01: Deshacer NOMBRE-APELLIDO Summary

El código de invitación vuelve a ser `PREFIJO-XXXX` con un solo `git revert --no-commit` de los 5 commits de la 223 (sin conflictos), y las hojas de la 223 quedan coherentes con `FRAN-7K2Q`.

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `7c10d3efb` | `revert(224-01): vuelve el código FRAN-7K2Q (D-07)`, 13 archivos de `el-templo-api/` |
| 2 | `09075aaac` | `docs(224-01): hojas de la 223 coherentes con el código FRAN-7K2Q`, 5 documentos |

## `git diff --cached --name-status` antes del commit del revert

```
D  el-templo-api/src/db/migrations/0382_referral_code_names.sql
M  el-templo-api/src/db/schema/users.ts
M  el-templo-api/src/modules/referral-partners/code-resolver.ts
M  el-templo-api/src/modules/referral-partners/service.ts
D  el-templo-api/src/modules/referrals/name-code.ts
M  el-templo-api/src/modules/referrals/service.ts
M  el-templo-api/test/auth/register.test.ts
D  el-templo-api/test/migrations/0382-referral-code-names.test.ts
M  el-templo-api/test/referral-partners/code-resolver.test.ts
M  el-templo-api/test/referrals/anti-fraud.test.ts
M  el-templo-api/test/referrals/code-generation.test.ts
D  el-templo-api/test/referrals/code-names.test.ts
D  el-templo-api/test/unit/referral-name-code.test.ts
```

13 archivos exactos, 5 `D` y 8 `M`, sin `.planning/STATE.md`.

## Verificaciones

- Chequeo previo: `git diff --stat b66f64086 HEAD` sobre los archivos del inventario, vacío (revert limpio). Sin nada en el índice al empezar.
- Revert: sin conflictos, `EXIT 0`.
- `git diff 7371b1a45` sobre los 8 archivos modificados: los 8 idénticos (`same`).
- Los 5 archivos creados por la 223 ya no existen. `grep -rln 'referralCodeLegacy\|referral_code_legacy\|name-code\|0382_referral' el-templo-api/src el-templo-api/test`: vacío.
- `ls el-templo-api/src/db/migrations/*.sql | sort | tail -3`: 0381, 0383, 0384.
- `check.sh api`: `api total 5 nuevos 0`.
- `pnpm lint:tenant`: salida 0, "Accesos cubiertos por alguna exencion: 321 (NO suman a DISCREPANCIAS)".
- tsconfig acotado (scratchpad, 4 tests del plan, `tsc --noEmit`): sale 2 con 14 renglones de error, todos previos y ajenos (ver Desvíos).
- Tests unitarios: ninguno tocado ni nuevo, no se corrió ninguno. Los de integración quedan para CI.
- Docs (Task 2): el verify automático dio OK. `223-UAT.md` tiene 0 apariciones de `FRANCO-MICELI`, `NOMBRE-APELLIDO`, `JUANPEREZ`, `code-names`; `0382` aparece solo en líneas con "D-07 de la 224"; `223-VERIFICATION.md` tiene 0 de `code-names` y 0 de `name-code.ts`.

## Cambios en los documentos de la 223

- `223-UAT.md`: sección B reescrita (paso 6 con FRAN-7K2Q; pasos 7, 8 y 9 quedan como "(paso eliminado por D-07 de la 224)" para no romper las referencias cruzadas entre pasos, que usan numeración corrida); paso 28 sin "no su nombre y apellido"; J2, J3, J4 y J9 "ya no aplica" sin casillas; hueco del partner `JUANPEREZ` borrado; migraciones, líneas 19-20 y 38-40 ajustadas.
- `223-VERIFICATION.md`: criterio 2, D-26, D-28 y hueco 1 como indica el plan; lista de tests sin correr sin `code-names`, `0382` ni `referral-name-code`.
- `223-VALIDATION.md`: las 5 filas 223-01-xx y 223-02-xx dicen "deshecho (D-07 de la 224)".
- `223-CONTEXT.md`: nota bajo D-26, D-27 y D-28. El texto original no se tocó.
- `MILESTONE.md`: frase agregada al final de la línea del código.

## Supuestos

- Pasos 7, 8 y 9 del UAT quedan como "paso eliminado" en vez de renumerar (el propio plan lo prevé si renumerar rompe referencias: la hoja usa numeración corrida y otros pasos citan "paso 10", "paso 15", etc.).
- Además de lo que pedía el plan, ajusté en `223-UAT.md` y `223-VERIFICATION.md` los conteos y menciones que quedaban falsos tras el revert: unitarios de la API 6 archivos/105 tests pasan a 5 archivos/71 tests (se fue `referral-name-code`, 34 tests), "las tres migraciones" pasa a "las dos", y se sacan `code-generation`, `code-resolver`, `register` y `anti-fraud` de los "ajustes" (esos archivos volvieron al estado previo a la 223). El número 71 sale de restar 34 a 105, no se volvió a correr.
- En `223-CONTEXT.md` la nota va en una línea sangrada pegada a cada decisión (sin renglón vacío) para no partir la lista. D-27 no se deshace en sustancia (las invitaciones se atan por `inviter_id`); la nota está porque el plan la pide.

## Desvíos

Ninguno de reglas 1 a 4. Una nota sobre el criterio del tsconfig acotado ("todo error está en `base-api.txt` o en `test/helpers.ts`"): salieron además tres errores fuera de esa lista, todos previos y no causados por el revert.

- `test/referrals/anti-fraud.test.ts(61,4)` TS1064 (tipo de retorno `ReturnType<FastifyInstance["inject"]>`). El archivo quedó byte a byte igual a `7371b1a45`, o sea que es previo a la 223. La propia 223-UAT ya lo registraba como error que no viene de la fase.
- `test/subscriptions/_helpers.ts(67,12)` TS2783 (mismo tipo que `test/helpers.ts(688,5)`): helper que no toqué.
- `src/modules/campaigns/templates.ts(18,23)` y `(253,43)`: falta `@types/mjml` en el entorno. No lo cubre `check.sh api` porque su base mide solo `src/` con otra configuración. Nada de esto se arregla (fuera de alcance).

## Bugs o sorpresas

- `git diff --name-only 7371b1a45 b66f64086` también lista `223-01-SUMMARY.md` (14 entradas, no 13). No era parte de los 5 commits de código, así que el revert no lo tocó. El `git diff --stat` previo lo incluía y salió vacío igual.
- Con el revert, `users.ts` y los tests vuelven a `7371b1a45`, y `defaultSuffix()` en `referrals/service.ts` sigue con `Math.random` (lo cambia el 224-02).
- Hueco en la numeración de migraciones: 0381, 0383, 0384 (0382 no existe). Admitido por el runner; no se renumeró.

## Known Stubs

Ninguno.

## Self-Check: PASSED

- `7c10d3efb` y `09075aaac` existen en `feat/compartir-logros`.
- Los 5 archivos borrados no existen; los 8 modificados coinciden con `7371b1a45`.
- `.planning/STATE.md` sigue modificado y sin stagear (no es de este plan).
