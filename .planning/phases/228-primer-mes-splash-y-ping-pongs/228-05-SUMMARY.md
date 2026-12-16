---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 05
subsystem: api-service
tags: [servicio, camino, aura, tenancy]
requirements: [REQ-03, REQ-07, REQ-08, REQ-09, REQ-10, REQ-13]
key-files:
  created:
    - el-templo-api/src/modules/camino/settings.ts
    - el-templo-api/src/modules/camino/types.ts
    - el-templo-api/src/modules/camino/service.ts
    - el-templo-api/test/fixtures/primer-mes.ts
    - el-templo-api/test/camino/camino-service.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 05: servicio del camino nuevo

`loadPrimerMesConfig` (dos claves, falla cerrado con `log.warn`), `resolveCaminoAuthInfo` (estampa una sola vez, nunca lanza), `getCaminoState` (7 pasos, sin estampar), `completeCaminoStep`, `skipCaminoStep` y `markCaminoSplashShown`. El Aura +5 (paso 1) y +20 (7.º) nace en la misma transacción que la fila del paso, en la función interna `awardCaminoAuraInTx`.

## Commits

- `71c801de4` feat(228-05): configuración y tipos del camino nuevo (settings, types, fixture)
- `7eeb39a58` feat(228-05): servicio del camino nuevo, entrada, pasos, Aura y splash (service + test)

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .` (API): 0 errores.
- `test/camino/camino-service.test.ts`: 29 de 29 (casos a-x; el caso a son 6 `it`).
- `test/unit/camino-rules.test.ts`: 95 de 95. `test/comienzo/comienzo-service.test.ts`: 30 de 30.
- `test/entrada/puertas-de-entrada.test.ts`: 24 de 24. `test/entrada/contrato-app-vieja.test.ts`: 25 de 25.
- `lint-tenant.ts` (`pnpm lint:tenant`): `DISCREPANCIAS: 0`. `git diff` de `test/entrada/`, `modules/comienzo/`, `modules/onboarding/`: vacío.
- Criterios grep: `loadPrimerMesConfig` 1, `resolveCaminoAuthInfo`+`getCaminoState` 2, escritura 3, `onboardingCompletedAt` dentro de `.set(` 0, `sql\`` 0, `userId` en types.ts (sin comentarios) 1, `amount: 5|20` 0, `for("update")` 2, `isDuplicateKeyError` 2, mensajes de error presentes.

## Mutaciones (cada una sola, revertida con `git checkout` del archivo; árbol limpio al final)

1. Sacar `step === 1 &&` del `goal`: cae (l).
2. Sacar `.for("update")` (las dos relecturas): NO cae ningún caso (29 de 29). Es equivalente en estos tests: no hay concurrencia acá; el candado lo ejercita la concurrencia de 228-06.
3. `locked` tratado como `apply` en completar (sin el 409 temprano): cae (n).
4. Sacar el chequeo de `onboarding_completion` previo: cae (s).
5. Sacar `isNull(camino2SplashOfferedAt)`: cae (v).
6. Sacar `tenantWhere(caminoSteps)` de la relectura de completar: caen 6 casos (k, l, m, o, p, s). No es el caso (j): el sentinel de tenancy del cliente de test tira por consulta sin filtro de gimnasio.

## Desvíos y decisiones

- Un solo commit para `service.ts` y su test (partes 1 y 2 del plan): la tarea 2 se escribió junto con la 1 y no se separó el archivo después.
- Firmas: `skipCaminoStep(db, ctx, viewer, step, now?, log?)` y `markCaminoSplashShown(db, ctx, viewer, now?, log?)` llevan `log?` DESPUÉS de `now` (el plan lo dejaba a criterio; el log solo alimenta `loadPrimerMesConfig`). `completeCaminoStep` queda como el outline: `(…, step, body, log?, now?)`.
- La fila de `camino_steps` se inserta (fuera de la transacción) solo cuando la decisión es `apply`; con `already` la fila ya existe, así que no cambia nada.
- `getCaminoState` de un no elegible devuelve los 7 pasos todos `bloqueado` (también si completó los 7), con `completedCount` real.
- `awardCaminoAuraInTx` recibe `db` además de `tx` (para `new AuraService(db)`, igual que El comienzo). Si 228-06 lo mueve a `camino/aura.ts`, hay que sumar `camino/service.ts` a sus archivos.
- Test (g): se simula el error con `vi.spyOn(app.db, "select")` lanzando.
- El pie de los commits usa la atribución que dio el entorno (Claude Sonnet 5.5) y no la de `228-EJECUTORES.md` (Fable 5.2).
- El vitest de este worktree muestra rutas de sourcemap de `et-comunidad` (node_modules enlazados); no afecta.
- Un bucle de 3 mutaciones superó los 180 s y la herramienta lo pasó a segundo plano sin que yo lo pidiera; terminó solo y restauró el archivo. Las demás mutaciones se corrieron de a una.

## Textos [BORRADOR]

Ninguno de cara al alumno. Descripciones del libro de Aura (internas, las ve el alumno en su historial de movimientos; el texto final es de 228-06): «Completaste tu primer paso» y «Completaste Tu camino» [BORRADOR].

## Para Franco / el orquestador

- Nada pendiente de Franco. Sin rutas nuevas (`ENTRADAS_BASELINE` no cambia), sin migraciones.
- 228-06 tiene que cubrir la concurrencia (la mutación 2 muestra que acá no se prueba el `FOR UPDATE`) y el cruce con el cuestionario viejo.

## Self-Check: PASSED
