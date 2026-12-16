---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 06
subsystem: api-aura
tags: [aura, camino, onboarding, concurrencia]
requirements: [REQ-11]
key-files:
  created:
    - el-templo-api/src/modules/camino/aura.ts
    - el-templo-api/test/camino/camino-aura.test.ts
  modified:
    - el-templo-api/src/modules/camino/service.ts
    - el-templo-api/src/modules/onboarding/service.ts
    - el-templo-api/src/modules/aura/movement-labels.ts
    - el-templo-api/test/unit/aura-movement-labels.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 06: candados del Aura del camino nuevo

`camino/aura.ts` con `awardPrimerPasoInTransaction`, `awardCaminoCompleteInTransaction` y `awardCaminoStepAura`. El +5 se acredita una vez entre cuestionario viejo y ping pong I (búsqueda de cualquier `onboarding_completion` previo + UNIQUE con `primer_paso`/userId). El +20 usa la referencia de El comienzo viejo. `awardCaminoAuraInTx` se borró de `camino/service.ts` y `completeCaminoStep` llama a `awardCaminoStepAura`. El cuestionario viejo cambió solo en las dos llamadas de Aura. Etiqueta nueva «Completaste tu primer paso».

## Commits

- feat(228-06): candados del +5 y +20 del camino nuevo
- feat(228-06): +5 una sola vez entre el cuestionario viejo y el ping pong I
- test(228-06): candados del Aura cruzando los dos caminos

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .`: 0 errores. `lint-tenant`: `DISCREPANCIAS: 0`.
- `test/camino/camino-aura.test.ts`: 13 de 13 (casos a-m).
- `test/camino/camino-service.test.ts`: 29 de 29 (sin cambiar afirmaciones).
- `test/unit/aura-movement-labels.test.ts`: 25 de 25. `test/onboarding/onboarding.test.ts`: 24 de 24.
- `test/entrada/contrato-app-vieja.test.ts`: 25 de 25. `test/entrada/puertas-de-entrada.test.ts`: 24 de 24. `git diff` de `test/entrada/`: vacío.

## Mutaciones (de a una, revertidas con `git checkout`)

1. Sacar la búsqueda de filas previas: cae solo (d).
2. `referenceId: Date.now()` en el +5: caen 12 de 13.
3. Duplicado del +5 relanzado: NO cae ningún caso (13 de 13). HALLAZGO: las carreras (e) y (f) no llegan a provocar la clave duplicada en este MySQL local (el bloqueo de filas de `camino_steps` y el orden de los pedidos las serializan); el camino queda cubierto por lectura, no por test.
4. `completesAll` ignorado: caen (g) e (i).
5. Cuestionario viejo vuelve a `auraService.award` sin referencia: caen (c) y (f).
6. Sacar el primer `.for("update")` de `completeCaminoStep` (la mutación pendiente de 228-05): NO cae ningún caso. HALLAZGO: aunque ahora hay carreras (e, i), el UNIQUE del ledger y la relectura sin bloqueo igual terminan en una sola fila; el bloqueo no se puede probar de forma determinista con carreras de `Promise.allSettled`. Pendiente: un test con dos conexiones y una pausa controlada si Franco quiere esa garantía.

## Desvíos y decisiones

- Las mutaciones 3 y 6 no cayeron: se anotan como hallazgo, no se forzó un test inestable.
- `camino/service.ts` se tocó solo en el bloque de Aura (y los imports que quedaron sin uso).
- Los mensajes de log del camino no llevan montos (el criterio de grep de montos fijos); usan texto.
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.

## Textos [BORRADOR]

- «Completaste Tu camino» (descripción interna del ledger; la etiqueta al alumno sale de `movement-labels.ts`). «Completaste tu primer paso» viene de T-22 (decisión).

## Para Franco / el orquestador

- Nada pendiente de Franco. Filas nuevas del cuestionario viejo nacen con referencia `primer_paso` y `tenant_id` del gimnasio (efecto aceptado por el plan).

## Self-Check: PASSED
