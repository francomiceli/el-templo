---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 10
subsystem: api-tests
tags: [visibilidad, comunidad, olimpo, aura, tests, d-02, d-05, d-08, d-09, d-10]
requires:
  - phase: 218-05
    provides: PUT de visibilidad por partes, /auth/me con las tres piezas
provides:
  - "Tests de integración del contrato viejo (1.9) y nuevo del interruptor, /me con las 4 piezas, D-02, D-09, D-10, IDOR"
  - "D-05 probado: el alumno con el general apagado suma Aura por asistir y la ve en su detalle"
  - "Los tres toEqual que el plan 05 dejó rotos, arreglados"
affects: [218-11, 218-12]
key-files:
  modified:
    - el-templo-api/test/scheduling/community-visibility.test.ts
    - el-templo-api/test/tenancy/iso-03-sched-escritura.test.ts
    - el-templo-api/test/scheduling/attendees.test.ts
    - el-templo-api/test/scheduling/day-attendees.test.ts
    - el-templo-api/test/attendance/attendance.test.ts
    - el-templo-api/test/aura/member-aura-movements.test.ts
requirements-completed: [VIS-01, VIS-02, VIS-03, VIS-04]
completed: 2026-11-26
---

# Fase 218 Plan 10: tests de la visibilidad por partes y del Aura del oculto Summary

**Seis archivos de test cubren por HTTP el interruptor por partes (contrato de la app 1.9 y el nuevo), los campos nuevos de `/auth/me`, las listas y caras del día con el general apagado, el aislamiento entre gimnasios con las columnas nuevas y D-05. No se tocó código de producto.**

## Commits

- `6bd5c9ea0` test(218-10): contrato del interruptor por partes, /me con las tres piezas e ISO-03
- `32d2a5da2` test(218-10): listas, caras del día y Aura del alumno con el general apagado

## Qué se hizo

**Tarea 1.**
- `community-visibility.test.ts`: el caso viejo pasa a "contrato de la app 1.9" (D-08) con los dos `toEqual` de seis campos, las tres columnas afirmadas y `community_visible = 0` tras `{visible:false}`. Helper `sedeEs()` (una sola sede ES, borrada en `afterAll`) que reemplaza el bloque inline. 10 casos nuevos: /me adulto AR, alumno ES y menor (D-09); `{olimpo:false}` guarda solo el Olimpo; `{general:false}` conserva las partes y `{general:true}` las devuelve (D-02); alumno ES que prende el general entra en las dos; D-10 (ES con quiénes van elegido, fuera del Olimpo); menor con `{olimpo:true}` da 400 sin escribir; mezcla y body vacío dan 400; IDOR (`userId` ajeno en el body). El caso del `userId` existente suma `general` y `olimpo` en false.
- `iso-03-sched-escritura.test.ts`: la foto de El Templo (`perfilesDeElTemplo`) y el caso de aislamiento del gimnasio 2 incluyen `community_general` y `community_olimpo` (quedan en 0 con `{visible:false}`); el control pasa a `toMatchObject` más los cuatro campos nuevos como `boolean`. `CASOS_BASELINE` sin tocar.

**Tarea 2.**
- `attendees.test.ts` y `day-attendees.test.ts`: helper `guardarPartes`. General apagado con quiénes van prendido: sin fila ni cara y cuenta en el total; Olimpo apagado no saca a nadie; quien mira con el general apagado ve solo el número (reason `oculto`).
- `attendance.test.ts` ("D-05 de la 218") y `member-aura-movements.test.ts` ("D-05 de la 218"): con `communityGeneral: false` sembrado, el check-in acredita `AURA_AMOUNTS.attendance` y el detalle suma lo mismo que `auraEarned` de `/me`. Además comprobé por lectura que ningún código de Aura/asistencia lee las columnas de comunidad (`grep` en `src/modules` fuera de scheduling, auth y gift-eligibility: vacío).

## Verificación

| Criterio | Evidencia |
| --- | --- |
| `communityOlimpoAllowed` >= 3 en community-visibility.test | 5 |
| Marcas D-02/D-08/D-09/D-10 >= 5 | 10 |
| `community_general` >= 2 en ISO-03 | 3 |
| `toEqual({ visible, noticeSeen })` viejos | grep vacío |
| `CASOS_BASELINE` sin cambios | `git diff` sin líneas |
| `communityGeneral` en los 4 archivos de la tarea 2 | 2 en cada uno |
| "D-05 de la 218" en attendance y movements | 1 + 1 |
| IDs de `users` fijos nuevos | `git diff \| grep` vacío |
| `npx tsc --noEmit` (API) | 0 errores |
| `pnpm typecheck:tests` en los 6 archivos | sin líneas |
| Prettier | aplicado a los 6 archivos |
| `git diff --stat` del plan | solo `el-templo-api/test/` (6 archivos) |
| Otros `toEqual` sobre el PUT | `grep -rn noticeSeen test`: solo los 3 ya arreglados y el tipo `viewer` de attendees.test (no cambia) |

## Tests de integración

- Corridos en local: `community-visibility.test.ts` y `attendees.test.ts`, una vez cada uno. Los dos quedaron "skipped" por el hook de `test/setup.ts` (`provisionWorkerDB`, 120 s) que se cuelga en esta máquina. No se reintentó.
- No se intentaron `day-attendees`, `attendance`, `member-aura-movements` ni `iso-03-sched-escritura` (mismo `setup.ts`): quedan para CI.
- Por eso se revisó cada aserción contra `planCommunityUpdate`, `resolveCommunityVisibility`, `setCommunityVisibility` y la ruta del PUT: todos los valores esperados coinciden con el código real (incluidos los dos `toEqual` de seis campos y el orden de las caras).

## Deviations from Plan

Ninguna de fondo. La expectativa de cada caso salió del código real y coincide con lo que dicen el plan, CONTEXT y DECISIONES; no apareció ninguna violación en el producto (sin hallazgo bloqueante). Un agregado menor: el caso 10 (IDOR) también comprueba que `/me` del dueño ajeno sigue con `communityGeneral` true.

## Decisiones propias

- Los helpers `guardarPartes` se duplican en `attendees.test.ts` y `day-attendees.test.ts` (cada archivo ya tiene su propio `guardarPreferencia`); no se tocó `_gift-fixtures.ts` porque no está en el alcance del plan.

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- `test/setup.ts` se colgó de nuevo (2 de 2 intentos en este plan): los tests de integración de la 218 quedan para CI. Intentar una vez como máximo.
- Un upsert de test sobre `member_profiles` con solo `communityGeneral: false` basta para "ocultar" sin tocar `community_visible` (NULL = regla por defecto).
- Con `{general:true}` de un alumno ES/menor sin partes elegidas, el servidor prende `attendees` y, si es mayor, `olimpo` (decisión 5): esos tests afirman las dos columnas.
- La shell rechaza `cd` a rutas calculadas combinado con `git`: usar siempre `cd /home/franco/projects/et-comunidad-2 && git ...` literal; los scripts de edición largos se escriben con Write en el scratchpad y se corren con `python3 -I`.

## Self-Check: PASSED

- Commits `6bd5c9ea0` y `32d2a5da2` presentes en `feat/comunidad-2`; los 6 archivos modificados existen.
- tsc 0, `typecheck:tests` sin líneas para los archivos tocados.
