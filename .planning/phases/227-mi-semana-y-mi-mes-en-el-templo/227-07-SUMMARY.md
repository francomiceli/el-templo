---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 07
subsystem: api/share
tags: [share, avisos, tanda, cola, contrato, tdd]
requires: ["227-06"]
provides:
  - "splash-order.ts: orderSplashBatch, splashPieceKey (hoja pura, en LIGHT_ENTRIES)"
  - "splash-providers.ts: resolveSplashPieces, replaceSplashProviderForTests, SplashProvider devuelve pieza | lista | null"
  - "prompt: { kind: 'share_piece', piece, pieces[] } con piece === pieces[0]"
affects: ["227-08", "227-11", "227-12", "227-13"]
tech-stack:
  added: []
  patterns: ["regla pura de orden aparte de la orquestación", "fakeDb por cola copiado para probar la orquestación sin MySQL"]
key-files:
  created:
    - el-templo-api/src/modules/share/splash-order.ts
    - el-templo-api/test/unit/share-splash-order.test.ts
  modified:
    - el-templo-api/src/modules/share/splash-providers.ts
    - el-templo-api/src/modules/share/achievement-splash.ts
    - el-templo-api/src/modules/share/year-splash.ts
    - el-templo-api/src/modules/share/types.ts
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/src/modules/communications/schemas.ts
    - el-templo-api/test/unit/share-splash-providers.test.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
    - el-templo-api/test/unit/share-achievement-splash.test.ts
    - el-templo-api/test/unit/share-piece-content-schema.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
    - el-templo-api/test/unit/share-period-piece.test.ts
    - el-templo-api/test/unit/share-year-splash.test.ts
    - el-templo-api/test/share/splash-prompt.test.ts
key-decisions:
  - "El orden y el recorte son una función pura; la orquestación (cortes de menor y de acceso, proveedor que falla, presentados) se prueba igual en unit con un fakeDb por cola"
  - "PIECE_PERIOD_RANK se borró: nadie lo usaba en src/ una vez que pickSplashCandidate se fue"
requirements-completed: [SM-03, SM-04]
duration: ~45 min
completed: 2026-12-11
---

# Phase 227 Plan 07: la tanda de avisos en la cola del servidor

La cola de pop-ups pasa de «un aviso por apertura» a «la tanda de avisos pendientes»: `GET /communications/me/prompt?pieces=1` devuelve `{ kind: "share_piece", piece, pieces }` con `piece === pieces[0]` (las apps viejas siguen leyendo `piece`). La tanda va ordenada hazañas → Mi mes → Mi semana, sin tope; el año va solo.

## Qué se hizo

**Tarea 1 (TDD).** `splash-order.ts`: `splashPieceKey` y `orderSplashBatch` (descarta presentados y repetidos, deja el año solo —el de `ref` más alto si hubiera dos—, si no hazañas en su orden de llegada, después el mes y la semana de `ref` más alto, descarta `invite`, no muta la entrada). Hoja sin imports de valor, sumada a `LIGHT_ENTRIES`. 21 casos.

**Tarea 2.** `SplashProvider` devuelve pieza, lista o null. `resolveSplashPieces` reemplaza a `resolveSplashPiece` con los mismos cortes (sin proveedores, viewer, menor, acceso cerrado o con error de lectura = sin acceso), aplana, lee los presentados (misma consulta) y devuelve `orderSplashBatch`. `achievement-splash.ts` aporta todas las pendientes (`pending.map`). `replaceSplashProviderForTests` nace en `splash-providers.ts`. `prompt-service.ts` y `schemas.ts` (`SPLASH_PIECE_SCHEMA` para `piece` y para `pieces.items`; `promptQuerySchema` intacto). Se borraron `pickSplashCandidate`, `resolveSplashPiece` y `PIECE_PERIOD_RANK`.

## Commits

| Hash | Mensaje |
|------|---------|
| 553d781d9 | test(227-07): orden de la tanda de avisos (rojo) |
| 947bb0496 | feat(227-07): orden y tope de la tanda de avisos (D-05, D-06) |
| c8a3cfddd | feat(227-07): la cola de avisos entrega la tanda completa (D-05, D-06) |

## Verificaciones

- Tarea 1 `<automated>`: `share-splash-order` (21) + `share-achievement-imports` (19, ahora con `splash-order.ts`) = 40 tests verdes; hoja sin `import` de valor; prettier ok; `check.sh api` = `api total 5 nuevos 0`.
- Tarea 2 `<automated>`: 8 archivos unit del share, 147 tests verdes; sin usos de `pickSplashCandidate` ni `resolveSplashPiece(`; `ForTests(` solo en `piece-kinds.ts` y `splash-providers.ts`; ningún archivo de `share/` importa `olimpo-push`, `olimpo-service`, `notifications/` ni `prompt-service`; `lint:tenant` código 0 y `DISCREPANCIAS: 0`; prettier ok; `tsc -p tsconfig.test-check.json` (8 GB): 0 errores en `splash-prompt.test.ts` y en los `share-*` (salvo TS2835 permitido); `check.sh api` = `nuevos 0`.
- Suite unit completa de la API: 104 archivos, 102 verdes, 3154 tests verdes; los 2 rojos son los admitidos (`olimpo-notice`, `profile-photo-reencode`: falta `sharp`).
- Integración `test/share/splash-prompt.test.ts` (casos 2, 5, 7, 9b, 13 y 14 actualizados; 18 a 22 nuevos): **no corrida local, corre en CI**.

### Mutaciones (hechas después de commitear, deshechas con checkout)

1. Semana antes que mes en `orderSplashBatch`: 4 tests rojos.
2. Sin el `return [year]` (año solo): 3 tests rojos.
3. `resolveSplashPieces` ignorando los presentados: rojo «un aviso presentado no entra en la tanda».
4. `resolveSplashPieces` sin el corte `isShareEnabledFor`: rojo «con el acceso cerrado no recibe nada».

## Supuestos

- Una hazaña repetida (misma clave) entra una sola vez y queda la primera; con `week`/`month` de distinto `ref` queda el de `ref` más alto (como pide el plan).
- El caso (5) de integración se reescribió porque ahora semana y mes llegan juntos (`pieces = [month, week]`); sigue afirmando que `piece` es el mes y que, presentado el mes, queda la semana.
- El caso (21) cierra el acceso con `closeShareAccess` dentro de `try/finally` y lo reabre para afirmar que la misma tanda vuelve.

## Desvíos

- **Orquestación probada en unit (mejor que lo previsto).** Había molde en el repo (`fakeDb` por cola de `share-sharing-viewer.test.ts`): se COPIÓ y no hizo falta mockear `./service` ni `./access` (se usan los reales; el viewer, el acceso y los presentados salen de la cola de `select`). Por eso `share-splash-providers.test.ts` prueba `resolveSplashPieces` completo (13 casos de orquestación), no solo la función pura. El `fakeDb` no evalúa el `where`: que los presentados se filtren por alumno y gimnasio sigue siendo de la integración (CI).
- **«Rechaza un elemento sin `content`» (plan, tarea 2):** el schema de respuesta de `piece` nunca tuvo `required` y agregarlo haría que un proveedor roto devolviera 500 en toda la cola. No se agregó. El test rechaza `pieces` vacío y un elemento con `content` que no es un objeto, y el serializador real de Fastify conserva `piece` y las 8 `pieces` y borra lo no declarado.
- **Archivo no listado:** `test/unit/share-year-splash.test.ts` se tocó solo para tipar el helper `provider()` (el tipo `SplashProvider` ahora admite lista y rompía el `tsc` de tests); sus aserciones no cambian. También se tocó `year-splash.ts` solo en un comentario (`resolveSplashPiece` → `resolveSplashPieces`).
- Un test de fuente extra en `share-period-piece.test.ts`: ningún archivo de `src/` salvo `splash-providers.ts` nombra `replaceSplashProviderForTests` (además de ampliar el de `ForTests(`).

## Bugs o sorpresas

- Ninguno de producción. Recordatorio para el plan 08: cuando registre los proveedores REALES de `week` y `month`, el `provide()` de `splash-prompt.test.ts` (que usa `registerSplashProvider`) lanzará «ya registrado»; esos casos tendrán que pasar a `replaceProvider(...)` (helper ya agregado en el test).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (sin rutas, tablas ni consultas nuevas; la consulta de presentados es la misma, con `tenantWhere`).

## Self-Check: PASSED

Archivos creados y commits `553d781d9`, `947bb0496` y `c8a3cfddd` verificados en el log.
