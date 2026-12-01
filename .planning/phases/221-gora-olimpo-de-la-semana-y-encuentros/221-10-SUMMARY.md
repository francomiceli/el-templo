---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 10
subsystem: api
tags: [encuentros, refactor, batch]
requires: ["221-09"]
provides:
  - "member-read-service.ts: loadViewContext (leer una vez), assembleView (armar sin consultar), upcomingPairs"
  - "attendees.ts: shownGoers, loadEncuentroGoersByIds, loadEncuentroFacesBatch"
  - "aura/earned.ts: auraAwardedForReferences"
key-files:
  modified:
    - el-templo-api/src/modules/aura/earned.ts
    - el-templo-api/src/modules/encuentros/attendees.ts
    - el-templo-api/src/modules/encuentros/member-read-service.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 10: un encuentro se arma con datos leídos una sola vez Summary

Refactor puro, sin rutas nuevas ni cambios de respuesta: `buildView` se parte en "leer todo una vez" para uno o varios encuentros y "armar sin consultar", para que el plan 11 liste encima sin N+1.

## Commits

- `51fc30187` refactor(221-10): un encuentro se arma con datos leídos una sola vez
- (este documento) docs(221-10): resumen del plan

## Firmas

```ts
// aura/earned.ts
export async function auraAwardedForReferences(
  db, ctx, userId: number, sourceType: AuraSourceType, referenceType: string, referenceIds: readonly number[],
): Promise<Map<number, number>>; // UNA consulta agrupada por referenceId; [] devuelve Map vacío sin consultar

// encuentros/attendees.ts
export function shownGoers(
  rows: readonly EncuentroGoerRow[],
  input: { viewerUserId: number; viewerCountry: string; todayLocal: string; consentCutoff: string | null; limit?: number },
): { shown: EncuentroGoerRow[]; shownAllCount: number };
export async function loadEncuentroGoersByIds(db, ctx, encuentroIds: readonly number[]): Promise<Map<number, EncuentroGoerRow[]>>;
export async function loadEncuentroFacesBatch(
  fastify, ctx, viewerUserId: number,
  items: ReadonlyArray<{ encuentroId: number; todayLocal: string }>,
  input: { limit: number; state: ViewerCommunityState },
): Promise<Map<number, EncuentroAttendee[]>>;

// encuentros/member-read-service.ts (privados de EncuentrosMemberReadService)
private async upcomingPairs(ctx, viewer: ViewerRow, now: Date, limit: number): Promise<ViewPair[]>;
private async loadViewContext(ctx, viewer: ViewerRow, pairs: readonly ViewPair[], now: Date): Promise<ViewContext>;
private assembleView(viewer: ViewerRow, pair: ViewPair, vc: ViewContext, now: Date): MemberEncuentro; // sin ningún await
private async buildView(ctx, viewer, pair: ViewPair, now): Promise<MemberEncuentro>; // loadViewContext([pair]) + assembleView
// ViewPair = { encuentro: EncuentroRow; group: EncuentroGrupoRow }
```

## Qué se hizo

- `shownGoers` es la única regla de visibilidad de las caras (mismo país que quien mira, `isGoerShown`, quien mira primero, recorte con `limit`). `buildEncuentroAttendees` la usa; `hiddenCount` sale de `shownAllCount` (antes de recortar), igual que antes. `loadEncuentroGoers` queda como envoltorio de `loadEncuentroGoersByIds` con un solo id (lo sigue usando `admin-service.ts`, sin cambios).
- `loadEncuentroFacesBatch`: `listAccess` de quien mira una vez (si no puede ver, todas las fechas van con `[]` y no se lee a nadie), una lectura de anotados, `shownGoers` por fecha y una sola lectura de fotos con la unión de los que se muestran. No pide Aura (`aura: null`; la tarjeta no la lleva).
- `loadViewContext` lee, en tres tandas: (1) estado de comunidad, fechas de todos los grupos y sedes; (2) números de las fechas (`dateNumbers`: cupos y conteos de los "Asisto" y `reservableSlotCounts` de los reservables, cada uno en una pasada), inscripciones vivas de quien mira (todos los "Asisto"), reservas de quien mira (una lectura por horario reservable distinto) y caras (`loadEncuentroFacesBatch` para los "Asisto" y `getSlotAttendees` de a uno, con su `try/catch`, para los reservables); (3) el Aura de las inscripciones `asiste` con `auraAwardedForReferences`.
- `slotNumbers` pasó a `dateNumbers` (recibe todas las fechas de todos los grupos) y `loadFaces` se reescribió para varios pares (con `reservableFaces` aparte para la lista de Reservas). No queda código sin uso.
- `upcomingPairs` es el recorrido de `getNext` (inscripciones vivas, candidatos del país, filtros de empezado, cancelado sin inscripción y no elegible) devolviendo hasta `limit` pares. El tope de candidatos es `max(40, limit * 2)`: con `limit` 1 sigue siendo 40 como antes, y con 30 (plan 11) pide 60.
- `getNext` = `upcomingPairs(..., 1)` + `buildView`. `getDetail` = `loadVisible` + `buildView`. `getAttendees` no cambia.

## Resultados exactos

Corridos de a uno, en primer plano, `--hookTimeout=480000`, ANTES (con el código del plan 09) y DESPUÉS del cambio. Los archivos de test no se tocaron.

| Archivo | Antes | Después |
|---|---|---|
| `test/encuentros/member-read.test.ts` | 18 de 18, 47 s | 18 de 18, 46 s |
| `test/encuentros/signup.test.ts` | 21 de 21, 49 s | 21 de 21, 52 s |
| `test/encuentros/consent-country.test.ts` | 5 de 5, 39 s | 5 de 5, 40 s |
| `test/encuentros/admin-edit.test.ts` (extra: usa `loadEncuentroGoers`) | no corrido antes | 23 de 23, 60 s |

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| prettier `--check` de los tres archivos | limpio |
| cuerpo de `assembleView`, búsqueda de `await` | 0 apariciones |
| `git diff HEAD~1 -- schemas.ts` y de los tests | vacío |
| `ENTRADAS_BASELINE` | sin cambios, 628 (el plan 10 no suma rutas) |

Tipos de los tests (`tsconfig.test-check.json`): no se corrió, porque ningún archivo de test se tocó.

## Mutaciones

El plan 10 no pide ninguna (su red son los tests existentes, que quedaron iguales). La mutación sobre `shownGoers` está en el plan 11.

## Desviaciones

Ninguna de fondo. Notas:

1. El tope de candidatos de `upcomingPairs` es `max(40, limit * 2)` (el plan 11 pide "el doble del límite" para la lista, y `getNext` conserva sus 40).
2. Las lecturas independientes de `loadViewContext` corren con `Promise.all` (el original corría varias en serie); el resultado es el mismo. Los reservables siguen pidiendo sus caras de a uno.
3. No se midió la cantidad de consultas de `buildView` antes y después: el plan 11 la prueba con un espía (2 contra 6 encuentros).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-221-40 (una sola función de visibilidad para las dos lecturas) y T-221-43 (tests de la 219 sin modificar y con el mismo resultado, `assembleView` sin `await`, `schemas.ts` sin cambios) mitigados.

## Para el orquestador

- Para el plan 11: `loadViewContext`, `assembleView`, `upcomingPairs(ctx, viewer, now, limit)` y `shownGoers` ya existen; `ViewPair`/`ViewContext` son privados del archivo.
- `git diff --stat` del plan: solo `earned.ts`, `attendees.ts` y `member-read-service.ts`.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Commit `51fc30187` presente en el log de la rama; `shownGoers`, `loadEncuentroFacesBatch` y `auraAwardedForReferences` existen.
