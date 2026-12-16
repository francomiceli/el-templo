---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 04
subsystem: api-rules
tags: [reglas-puras, tdd, camino]
requirements: [REQ-07, REQ-08, REQ-09, REQ-10, REQ-12]
key-files:
  created:
    - el-templo-api/src/modules/camino/rules.ts
    - el-templo-api/test/unit/camino-rules.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 04: reglas puras del camino nuevo

`camino/rules.ts` exporta las 15 piezas del contrato del outline (constantes, `parsePrimerMesDesde` que delega en `parseComienzoDesde`, `parsePrimerMesActivo`, `isPrimerMesOn`, `decideCaminoMode`, `resolveCaminoCard`, `isCaminoStepEnabled`, `resolveCaminoSteps`, `decideCaminoStepWrite`, `isSplashPending`, `pickCaminoAutoStep`, más los tipos). Sin base, sin reloj, sin Fastify.

## Commits (TDD: RED antes que GREEN en cada tarea)

- `3347c8fd7` test(228-04): tablas de verdad de modo, splash y tarjeta (RED)
- `15ebfb6e6` feat(228-04): reglas de modo, splash y tarjeta del camino nuevo (GREEN)
- `83dec89dc` test(228-04): tablas de verdad de pasos y salto solo (RED)
- `8dbf5f78b` feat(228-04): pasos, escritura y salto solo del camino nuevo (GREEN)

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .` (API): 0 errores.
- `test/unit/camino-rules.test.ts`: 95 de 95 (RED confirmado antes: módulo inexistente y luego `is not a function`).
- `test/entrada/puertas-de-entrada.test.ts`: 24 de 24. `test/entrada/contrato-app-vieja.test.ts`: 25 de 25. `git diff` de `test/entrada/` vacío.
- Criterios: `parseComienzoDesde(` = 1, `\d{4}` en rules = 0, imports de fastify/drizzle o reloj = 0.

## Mutaciones (cada una sola, roja, revertida; `git diff` final vacío)

1. `decideCaminoMode`, orden de las dos primeras comprobaciones invertido: cae «fila 1» (1 caso).
2. `decideCaminoMode`, sin `&& on`: cae «fila 4» (1 caso).
3. `resolveCaminoCard`, `>=` a `>`: cae el borde de «fila 4» (1 caso).
4. `resolveCaminoCard`, sin la rama `completedCount`: cae «fila 2» (1 caso).
5. `isCaminoStepEnabled`, `step - 1` a `step`: caen 9 casos (las filas N−1 y las de `resolveCaminoSteps`/`pickCaminoAutoStep` que dependen de ellas).
6. `resolveCaminoSteps`, `skippedAt` antes que `completedAt`: cae «completed manda sobre skipped».
7. `decideCaminoStepWrite`, complete sobre salteado como already: cae «complete sobre salteado -> apply (P-03)».
8. `pickCaminoAutoStep`, empezar en 1: caen 7 casos, entre ellos «el paso 1 nunca salta solo».
9. `pickCaminoAutoStep`, sin el chequeo de `lastOfferDay`: cae «ya ofreció hoy».
10. `parsePrimerMesActivo`, `=== "1"` a `!== "0"`: caen 5 casos ("true", "", null, undefined, "11").

## Desvíos y decisiones

- Contradicción outline vs CONTEXT: ninguna encontrada. Las tablas §3.1-§3.6 coinciden con F-01, F-02, T-04 a T-07 y T-23.
- `decideCaminoStepWrite` (detalle no fijado por el plan): el chequeo `already` por skip sobre salteado se evalúa después de `locked`; `complete` sobre salteado aplica (P-03). `completesAll` exige que haya 7 vistas.
- `resolveCaminoSteps` con filas duplicadas: se combinan (completado si alguna lo está, salteado si alguna lo está), equivalente a «tomar el primer no nulo».
- `resolveCaminoCard` además exige `cfg.desde !== null` explícito en la rama de la fecha (equivale a `isPrimerMesOn`; evita la comparación contra null).
- Prettier reformateó el test y las reglas en el flujo de trabajo; sin cambio de comportamiento.
- Las mutaciones 1 a 5 corrieron en un bucle que la herramienta pasó a segundo plano sin que yo lo pidiera (superó los 120 s); terminó solo y restauró el archivo. Los nombres de caso de esas 5 se infieren del conteo de fallas; las 6 a 10 se registraron con nombre.

## Textos [BORRADOR]

Ninguno.

## Para Franco / el orquestador

- Nada pendiente de Franco. El plan 228-05 puede importar estas reglas tal cual.

## Self-Check: PASSED
