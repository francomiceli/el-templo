---
phase: 225-el-resumen-del-a-o
plan: 06
subsystem: app/share
tags: [share, year-summary, copy, types]
requires: [225-01, 225-02, 225-05]
provides:
  - fetchYearSummary, YearSummaryResponse y espejo de los tipos de la API
  - yearCardSpec, yearCardSpecs, welcomeCardSpec, formatYearHour, YEAR_SCREEN_COPY
affects: [225-07, 225-08, 225-09, 225-10, 225-11]
key-files:
  created:
    - el-templo-app/src/modules/share/year-types.ts
    - el-templo-app/src/modules/share/year-api.ts
    - el-templo-app/src/modules/share/year-copy.ts
    - el-templo-app/src/modules/share/__tests__/year-api.test.ts
    - el-templo-app/src/modules/share/__tests__/year-copy.test.ts
metrics:
  tasks: 2
  files: 5
  tests: 53
---

# Phase 225 Plan 06: tipos, pedido y textos del resumen del año (app) Summary

La app ya sabe pedir `GET /members/share/year`, tiene los tipos en espejo de lo que devuelve la API y convierte cada tarjeta en textos listos para dibujar (`YearCardSpec`), más los textos fijos de presentación, cierre, bienvenida y pantalla (`YEAR_SCREEN_COPY`).

## Qué se hizo

- `year-types.ts`: espejo de `YearCard`, `YearBand`, `TenureUnit`, `EarlyLate` y `YearSummaryFacts` de `year-summary-rules.ts` (incluye `atHeroCount` en la tarjeta 2 y `tenure` con `{months, weeks}` en la raíz, `{months, unit, value}` en la 3 y `{unit, value}` en la 5). Suma `YearFact`, `YearHero`, `YearCardSpec`, `YearSummaryResponse`, `yearRef`, `YEAR_ENTRY_REF`, `YEAR_CARD_AURA = 2` y los cortes `YEAR_EARLY_BEFORE = '08:00'` / `YEAR_LATE_FROM = '20:00'` (espejo de `YEAR_SUMMARY_RULES`, solo para escribir «antes de las 8» y «desde las 20»).
- `year-api.ts`: `fetchYearSummary()` con el mismo cliente `api` que `share-api.ts`; no atrapa errores.
- `year-copy.ts`: funciones puras.
- Verificado: la comparación entre los bloques de tipos de la API y de la app (normalizando comillas y punto y coma) dio IDÉNTICO, línea por línea.

## Textos finales por tarjeta (para la UAT)

Sobretítulo de las tarjetas 1-4 y de la bienvenida: «MI 2026 EN EL TEMPLO». La general (5) no lleva sobretítulo.

| Tarjeta | Título | Número grande | Datos chicos (en orden) |
|---|---|---|---|
| 1 | Mi entrenamiento | `36` «sesiones» | `23` «semanas entrenando» · `4` «en mi semana más fuerte» (si hay récord) |
| 2 (hora) | Mi momento | `7:00` «mi hora de entrenar» | `14` «sesiones a las 7» · `Miércoles` «mi día» (ancho) · `22` «sesiones antes de las 8» o «sesiones desde las 20» |
| 2 (franja) | Mi momento | línea `MAÑANA` / `TARDE` / `NOCHE` «mi momento de entrenar» | `12` «sesiones a la mañana / a la tarde / a la noche» · día · madrugador/nocturno |
| 3 | Mi camino | línea `7 MESES` / `3 AÑOS` «en El Templo» | `Mayo 2026` «cuando empecé» (ancho) · `2` «sedes: Moreno y Juan B. Justo» (si hay sedes) |
| 4 | Más que entrenar | `✦ 229` «de Aura» | `3` «actividades con Aura» · `14` «registros del día» · `12` «de Aura que di» (aura) · `18` «de Aura que recibí» (aura); solo los que vienen |
| 5 | Mi 2026 en El Templo | `36` «sesiones» | `23` «semanas entrenando» · `7:00` «mi hora» · `7` «meses en El Templo» / «años en El Templo» · `229` «de Aura» (aura); máximo 4 |
| Bienvenida | Mi camino recién empieza | (sin número grande) | `3` «semanas en El Templo», o «meses en El Templo» desde 2 meses; sin dato si es 0 |

Singulares: «1 semana entrenando», «1 sesión a las 19», «1 sesión a la noche», «1 sesión antes de las 8», «1 actividad con Aura», «1 registro del día», «1 año en El Templo», «1 AÑO», «1 tarjeta», «1 semana en El Templo». Meses de 5 letras o menos completos (Enero, Marzo, Abril, Mayo, Junio, Julio); el resto en 3 sin punto (Feb, Ago, Sep, Oct, Nov, Dic).

## Las dos frases de la bienvenida

La TARJETA que publica el alumno dice «Mi camino recién empieza» (primera persona, como la ronda 4 del sketch). La ENTRADA de Mi Templo (plan 10) le habla de vos: «Tu camino en El Templo recién empieza». Difieren a propósito (D-13 vs. sketch 057 ronda 4); ambas están en `YEAR_SCREEN_COPY.welcome` como `cardTitle` y `entryTitle`, y un test las fija.

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run year-api.test.ts` | 5 de 5 en verde |
| `vitest run year-copy.test.ts` | 48 de 48 en verde (RED confirmado antes: falla por import inexistente) |
| Los dos juntos tras el ajuste final | 2 archivos, 53 tests |
| `eslint` de los 5 archivos | limpio |
| `check.sh app` | `app total 21 nuevos 0` (tras la tarea 1 y tras la tarea 2) |
| `grep -c` de los cinco títulos en `year-copy.ts` | 10 (mínimo 5) |
| Textos D-27 (cierre y título de presentación) en `year-copy.ts` | presentes, comparados carácter a carácter en el test |
| `any` / `console.*` | ninguno (los hits del grep son «many») |
| API / lint:tenant | no tocados |

## Commits

- `735b19ee6` feat(225-06): tipos y pedido del resumen del año en la app
- `2693f0237` test(225-06): textos del resumen del año (rojo)
- `6bcff6e24` feat(225-06): textos del resumen del año (incluye el test reformateado por Prettier)

## Supuestos

1. **Franja y «sesiones desde las 20»**: con franja el primer dato es «sesiones a la mañana / a la tarde / a la noche» (singular «sesión a la noche»); el nocturno es «sesiones desde las 20» y el madrugador «sesiones antes de las 8», con las horas tomadas de `YEAR_EARLY_BEFORE` y `YEAR_LATE_FROM`. El sketch decía «después de las 19» para el alumno antiguo: se siguió el plan («desde las 20»).
2. **Etiquetas del mapa ALIAS del sketch**: aplicadas en los datos chicos («sesiones en mi semana más fuerte» → «en mi semana más fuerte»; «mi hora de entrenar» → «mi hora» en la tarjeta 5). El texto largo «mi hora de entrenar» se conserva como unidad del número grande de la tarjeta 2.
3. **Sedes**: la API ya manda `branches: null` con una sola sede; la app muestra el renglón siempre que venga, aunque `count` sea 1 (no re-decide umbrales).
4. **Aura sin ganar en la tarjeta 4** (no debería pasar): el número grande pasa a la primera de actividades o registros que haya, y se quita de los datos; sin ninguno de los dos no hay tarjeta.
5. **Números sin separador de miles** (como el sketch): 1234 se dibuja «1234».
6. **Pie del Aura**: `auraFooter({ total, shared, currentShared, justShared })` replica las tres frases de `appScreen()`; recién compartida (`justShared`) vuelve a la frase general con lo acumulado, igual que el sketch.

## Desvíos del plan

1. **`yearCardSpec` devuelve `YearCardSpec | null`** (la interfaz decía `YearCardSpec`): el plan exige que un `n` desconocido no genere tarjeta (T-225-16) y la tarjeta 2 sin hora ni franja, o la 4 sin ningún dato, no se puede dibujar. Se agregó `yearCardSpecs(cards)` que filtra los null; los planes 09-11 deberían usar esa.
2. **`YearCardSpec.hero` es `YearHero | null`**: la bienvenida no tiene número grande (en el sketch es un solo dato chico). Solo la spec de bienvenida (`n: 0`, `welcome: true`, `ref` 20260) lleva `hero: null`. El plan 07 (dibujo) tiene que ramificar por `spec.welcome`.
3. Se agregaron `YearHero`, `YEAR_CARD_AURA`, `YEAR_EARLY_BEFORE`, `YEAR_LATE_FROM`, `YearSummaryResponse` y `formatYearHour` (exportada) a los tipos y textos; no estaban en la lista de la interfaz.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay superficie nueva (un GET ya existente del plan 02 y funciones puras). T-225-15: `YearCardSpec` no tiene campo de nombre (test). T-225-16: `n` desconocido da `null` (test).

## Self-Check: PASSED

- `year-types.ts`, `year-api.ts`, `year-copy.ts`, `year-api.test.ts`, `year-copy.test.ts`: existen
- commits `735b19ee6`, `2693f0237`, `6bcff6e24` presentes en `feat/compartir-logros`
