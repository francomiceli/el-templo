---
phase: 224-la-llegada-del-invitado
plan: 02
subsystem: api
tags: [referrals, security, marketing, tests]
requires: ["224-01"]
provides:
  - "randomReferralSuffix con node:crypto (D-07)"
  - "classifyChannel: app + compartir = referido (SC-3)"
  - "Tests de la rama sin códigos con nombre y apellido (D-08)"
affects: [224-03]
key-files:
  created:
    - el-templo-api/src/modules/referrals/referral-suffix.ts
    - el-templo-api/test/unit/referral-suffix.test.ts
  modified:
    - el-templo-api/src/modules/referrals/service.ts
    - el-templo-api/src/modules/marketing/channel.ts
    - el-templo-api/test/unit/marketing-channel.test.ts
    - el-templo-api/test/unit/share-url.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-spec.test.ts
    - el-templo-app/src/modules/share/__tests__/build-invite-piece.test.ts
    - el-templo-app/src/modules/share/__tests__/send-image.test.ts
    - el-templo-app/src/modules/share/__tests__/share-copy.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-layout.test.ts
    - el-templo-app/src/modules/share/__tests__/share-api.test.ts
requirements-completed: [D-07, D-08, SC-3]
---

# Phase 224 Plan 02: Sufijo criptográfico, canal referido y ejemplos Summary

El sufijo del código `FRAN-7K2Q` sale de `crypto.randomInt`, las altas por el link de una pieza (`utm_source=app`, `utm_medium=compartir`) se clasifican como `referido`, y los tests de la rama dejaron de usar códigos con nombre y apellido.

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `5446ca097` | `feat(224-02): sufijo del código de invitación con crypto.randomInt (D-07)` |
| 2 | `968f95c7a` | `fix(224-02): las altas por una pieza compartida cuentan como referido` |
| 3 | `43eb279e8` | `test(224-02): códigos de ejemplo con la forma FRAN-7K2Q` (solo 7 archivos de test) |

## Qué se hizo

1. Hoja `referral-suffix.ts` (`SUFFIX_ALPHABET`, `SUFFIX_LENGTH`, `randomReferralSuffix(pick = randomInt)`). `service.ts` importa el generador, borra las constantes locales y `defaultSuffix`, y el default del constructor es `() => randomReferralSuffix()`. La firma `suffixFn` no cambió, así que los tests que la inyectan siguen igual.
2. `classifyChannel`: `if (source === "app" && medium === "compartir") return "referido";` justo antes del `return "otro"`. IA, click ids y el resto de las reglas quedan intactos (un `gclid` o un referrer de IA siguen ganando).
3. `FRANCO-MICELI` -> `FRAN-7K2Q`, `JUAN-PEREZ` -> `JUAN-4M8P`, `ANA-PEREZ` -> `ANA-2X9L` en 7 tests. `UN-CODIGO-LARGUISIMO` de `piece-layout.test.ts` no se tocó.

## Verificaciones

| Verificación | Resultado |
|---|---|
| `referral-suffix.test.ts` (API, unit) | 5 casos pasan |
| `marketing-channel.test.ts` (API, unit) | 58 pasan (52 previos + 6 nuevos) |
| `share-url.test.ts` (API, unit) | 4 pasan |
| 6 tests de `share/__tests__` (app) | 124 pasan |
| Suite unit completa de la API | 2092 tests pasan, 75 de 77 archivos; ver "Hallazgos" |
| `check.sh api` | `total 5 nuevos 0` |
| `check.sh app` | `total 21 nuevos 0` |
| `tsc -p tsconfig.test-check.json` (API, mis archivos) | 0 errores en los archivos tocados |
| eslint app (`share/__tests__/`) | sin errores |
| prettier API (archivos tocados) | limpio |
| `grep Math.random` en `service.ts` y `referral-suffix.ts` | 0 |
| `grep FRANCO-MICELI\|JUAN-PEREZ\|ANA-PEREZ` en app/src, api/src, api/test | vacío |
| `lint:tenant` | no aplica (sin rutas, jobs ni tablas nuevas) |

## Supuestos

- Los 6 casos nuevos de canal superan el mínimo de 4 del plan: agregué "con la campaña que arma share-url.ts", "compartir con otra fuente sigue siendo otro" y el caso de `gclid` / referrer de IA que siguen ganando.
- `randomReferralSuffix` recibe `pick` inyectable (como pedía el plan) y se testea que le pide `max = 36` cuatro veces.
- El comentario de cabecera de `referral-suffix.ts` no nombra `Math.random` para que el grep de verificación (0 ocurrencias) pase.

## Deviations from Plan

None - el plan se ejecutó tal cual.

## Hallazgos (ajenos, sin tocar)

- Dos archivos de la suite unit de la API fallan al cargar: `test/unit/olimpo-notice.test.ts` y `test/unit/profile-photo-reencode.test.ts` con `Cannot find package 'sharp'`. El worktree no tiene `sharp` en `node_modules`; no es de este plan y no se instala nada. En CI corren con sus dependencias.
- `ChannelInput` no tiene `utmContent`; el campo no participa de la clasificación. No hace falta tocarlo.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-224-05 (sufijo predecible) y T-224-06 (canal equivocado) quedan mitigados con test.
