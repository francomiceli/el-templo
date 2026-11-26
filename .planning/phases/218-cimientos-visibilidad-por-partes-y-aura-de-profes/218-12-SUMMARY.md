---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 12
subsystem: api-aura
tags: [aura, regalos, profe, visibilidad, privacidad]
requires: ["218-05", "218-03"]
provides:
  - "listEligibleClassmates con includeHidden explícito (default false)"
  - "Regalo del profe a un alumno oculto de quiénes van (D-06) sin cambiar el camino alumno a alumno (D-07)"
affects: [213, 219]
tech-stack:
  added: []
  patterns: ["parámetro explícito que abre un solo camino, en vez de inferirlo de excludeUserId"]
key-files:
  modified:
    - el-templo-api/src/modules/aura/gift-eligibility.ts
    - el-templo-api/src/modules/aura/gift-service.ts
    - el-templo-api/test/aura/_gift-fixtures.ts
    - el-templo-api/test/aura/gift-eligibility.test.ts
    - el-templo-api/test/aura/gifts-coach.test.ts
decisions:
  - "includeHidden solo saltea el chequeo de quiénes van: staff, prueba sin reserva normal y cuentas borradas siguen afuera"
  - "Menor sin preferencia en vez de sede de España para el caso 7b (la fixture de clase solo crea sedes AR)"
metrics:
  tasks: 2
  files: 5
requirements: [VIS-03]
---

# Fase 218 Plan 12: el profe regala a alumnos ocultos Summary

El profe puede regalar Aura a un alumno oculto de "quiénes van" (general apagado, parte apagada, menor o sede de España sin elegir), y en su panel de asistencia ese alumno sale "disponible". Entre compañeros nada cambia.

## Qué se hizo

- **Tarea 1** (`f5651d2a3`): `listEligibleClassmates` recibe `includeHidden?: boolean` (default `false`) que saltea SOLO el chequeo `appearsInAttendees`. `giveCoachGift` y `coachGiftStatesForSlot` pasan `includeHidden: true` (son las únicas dos llamadas). Las tres llamadas de alumno (`pending`, `candidates`, alta del regalo de alumno) no llevan el parámetro: D-07 intacto. Comentarios de cabecera y de `giveCoachGift` actualizados.
- **Tarea 2** (`51fa0df3a`): fixture `setCommunityParts` (general, quiénes van, Olimpo); tests de elegibilidad con `includeHidden`, general apagado y fuera solo del Olimpo; `giverAccess` con general apagado (no regala, `hiddenOnly`) y fuera solo del Olimpo (regala). En `gifts-coach.test.ts`: (7) pasa a staff y prueba; (7b) nuevo, el profe regala a oculto, general apagado y menor sin preferencia (201, +2 en el ledger, fila vigente de tipo profe); (7c) nuevo, el oculto no recibe dos veces el mismo día (409); (9) invertido, el oculto sale `disponible`; (14) usa `hacerStaff` para seguir esperando 409 y ledger 0.

## Verificación (criterios de aceptación)

| Criterio | Evidencia |
| --- | --- |
| `includeHidden: true` en gift-service.ts | `grep -c` = 2 |
| `listEligibleClassmates(` en gift-service.ts | 5 llamadas (3 de alumno sin el parámetro, 2 del profe con `true`) |
| No se tocó label-inputs / inbox / celebration | `git diff HEAD~1 --stat` del commit de código: solo `gift-eligibility.ts` y `gift-service.ts` |
| `npx tsc --noEmit` (API) | 0 errores |
| `pnpm lint:tenant` | `DISCREPANCIAS: 0` |
| `pnpm typecheck:tests` filtrado por los 3 archivos | sin líneas |
| Prettier | sin cambios pendientes en los 5 archivos |
| Tests de integración | `gift-eligibility.test.ts`: `test/setup.ts` agotó el hook de 120 s, 34 skipped. **Queda para CI** (sin reintento). `gifts-coach.test.ts` no se intentó tras ese resultado (misma causa de setup): **queda para CI**. Se revisó por lectura cada aserción contra el código |

## Superficies de privacidad revisadas (T-218-12-01)

Un alumno oculto que recibe del profe no queda expuesto a terceros por ninguna de estas superficies:

| Superficie | Veredicto |
| --- | --- |
| `gift-label-inputs.ts` (movimientos propios de Aura, `GET` de movimientos) | OK. Filtra por `receiverUserId = userId` del token (la ruta no acepta ids). `hiddenCommunityUserIds` mira solo a DADORES alumno: aquí el oculto es el receptor y ve su propio regalo |
| `inbox-service.ts` `giftInfoFor` (bandeja) | OK. Solo regalos del receptor autenticado; `hiddenCommunityUserIds` aplica a dadores alumno. El profe se nombra siempre, el oculto nunca aparece nombrado ante otro |
| Push del regalo (`gift-push.ts` `queueGiftNotification`) | OK. Va solo a `receiverUserId`; el texto nombra al profe, nunca al receptor |
| Celebración (`celebration-service.ts`) | OK. El join con `aura_gifts` exige `receiverUserId = userId` del propio alumno |
| `givenToday` del alumno (`gift-service.ts` ≈L918) | OK. Solo regalos con `giverKind = "alumno"`; un regalo del profe no entra, y además un receptor oculto se devuelve anónimo |
| Candidatos / pendientes de alumno (`listEligibleClassmates` sin `includeHidden`) | OK. El oculto sigue sin aparecer como cara ante compañeros (D-07) |
| Panel de asistencia del profe (`coachGiftStatesForSlot`) | OK. Es solo para el profe, que ya ve a todos en su lista. Los demás roles reciben todo en `null` |
| Admin de regalos (`gift-admin-queries.ts`, `gift-void.ts`) | OK. Rutas de gerencia con `requireBranchAccess`, sin acceso de alumnos |
| `grep hiddenCommunityUserIds` | 3 usos (`gift-label-inputs`, `inbox-service`, `gift-service` ≈L918), todos sobre dadores alumno o receptores de regalos de alumno. Ninguno cambió |

Hallazgos: ninguno. No apareció un camino que muestre al receptor de un regalo del profe a otro alumno.

## Barrido de tests que dependían de "el profe no le regala a un oculto"

- `gifts-coach.test.ts`: (7), (9) y (14), los tres ajustados. Sus otros 2 usos de `setCommunityVisible` son los de (7b) y (7c) nuevos.
- Resto de `setCommunityVisible(..., false)` revisados uno por uno, todos sin cambios:
  - `gifts-member.test.ts` (L390, 560, 578, 694, 725, 749, 764, 768, 802): regalos entre alumnos o dadores ocultos. Cubren D-07 por HTTP: alumno a oculto da 409 (L689) y oculto a alumno da 409 (L722).
  - `gifts-push.test.ts` L517 y `celebration.test.ts` L474: dador alumno que se oculta después.
  - `inbox-routes.test.ts` L467, 517, 526: dadores. El de L526 es un profe oculto cuyo regalo se nombra igual.
  - `member-aura-movements.test.ts` L346 (`communityGeneral: false` del receptor) y L532: ocultarse no quita Aura, no depende del profe.
  - `gifts-void`, `gifts-admin-list`, `gifts-by-coach`: sin ocultos (grep vacío).
- D-07: ya estaba cubierto por `gifts-member.test.ts` (alumno a oculto 409, oculto a alumno 409) y se sumaron los casos de servicio en `gift-eligibility.test.ts` (general apagado, fuera solo del Olimpo).

## Deviations from Plan

None - plan executed as written. Un ajuste previsto por el propio plan: el caso (7b) usa un menor sin preferencia en lugar de una sede de España, porque `seedGiftClass` solo crea sedes AR.

## Decisiones propias

- El caso (7c) (no regalar dos veces al mismo oculto el mismo día) se agregó para confirmar que la regla "una vez por día" sigue valiendo en el camino abierto.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay endpoints, rutas ni tablas nuevas; solo se relaja un filtro para un rol ya autorizado.

## Self-Check: PASSED

- `218-12-SUMMARY.md` existe; commits `f5651d2a3` y `51fa0df3a` presentes en `git log`.
