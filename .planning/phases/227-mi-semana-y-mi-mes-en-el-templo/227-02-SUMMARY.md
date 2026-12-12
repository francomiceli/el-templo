---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 02
subsystem: api
tags: [share, test-group, tenant_settings, fixtures]
requires: ["227-01"]
provides:
  - "share/service.ts: resolveSharingViewer (adulto + grupo de prueba, invitación exenta)"
  - "test/fixtures/share-access.ts: openShareAccess / closeShareAccess / setShareAccessRows / readShareAccessRows"
affects: [227-02b, 227-03]
key-files:
  created:
    - el-templo-api/test/fixtures/share-access.ts
    - el-templo-api/test/unit/share-sharing-viewer.test.ts
  modified:
    - el-templo-api/src/modules/share/service.ts
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/src/modules/share/splash-providers.ts
    - el-templo-api/test/share/context.test.ts
    - el-templo-api/test/share/events.test.ts
    - el-templo-api/test/share/year.test.ts
    - el-templo-api/test/share/year-events.test.ts
    - el-templo-api/test/share/achievements.test.ts
    - el-templo-api/test/share/achievement-events.test.ts
    - el-templo-api/test/share/achievement-splash.test.ts
    - el-templo-api/test/share/splash-prompt.test.ts
requirements-completed: [SM-06]
completed: 2026-12-11
---

# Phase 227 Plan 02: cortes del grupo de prueba en el servidor Summary

Mientras dura la prueba, quien no está en la lista (ni el gimnasio abrió compartir a todos) no puede compartir nada en el servidor salvo la invitación, y los 8 tests de integración de 223 a 226 abren el acceso con una fixture para seguir probando lo mismo.

## Qué se hizo

1. **Fixture `test/fixtures/share-access.ts`** (modelo `comienzo-desde.ts`): `readShareAccessRows` (valores crudos), `setShareAccessRows` (`undefined` no toca, `null` borra, texto se escribe tal cual), `openShareAccess` y `closeShareAccess` (guardan lo crudo y devuelven la función que restaura). Las claves salen de `share/access.ts`.
2. **Apertura de los 8 archivos viejos** (commit ANTES del corte): `let restoreShareAccess`, `openShareAccess(app)` en `beforeAll` tras `createTestApp`, `restoreShareAccess()` en `afterAll` antes de `app.close()`, con el comentario «Fase 227: el grupo de prueba está cerrado por defecto». El diff de los 8 archivos tiene 0 líneas borradas: ningún `it(` cambia.
3. **`resolveSharingViewer(db, ctx, requester, pieceKind)`** en `service.ts`: `resolveEligibleViewer` primero (rol y menor); `isTestGroupExempt(pieceKind)` devuelve el viewer sin leer el acceso; si no, `isShareEnabledFor(await readShareAccess(...))`. `getShareContext` lo usa con `piece?.kind ?? null` y `recordShareEvent` con `input.kind`.
4. **`routes.ts`**: `/year` usa `resolveSharingViewer(fastify.db, ctx, requester, "year")`. `/achievements` lee el acceso solo si no es menor; `canShare = !minor && isShareEnabledFor(...)` y `medals: canShare ? medals : withoutSharing(medals)` (quien no es de prueba ve sus monedas, sin `shareRef`).
5. **`splash-providers.ts`**: `resolveSplashPiece` corta después del menor y antes de los proveedores; un error leyendo el acceso se registra con `log.warn` y devuelve null.
6. **Unit nuevo `share-sharing-viewer.test.ts`** (14 casos): afirma D-14 (la invitación y el pedido sin pieza pasan con el acceso cerrado y sin leer el acceso), D-13 (cerrado por defecto, solo «1» exacto abre, JSON roto no abre), D-15, el menor corta primero y un error de la base se propaga sin abrir.

## Commits

| Commit | Mensaje |
|---|---|
| 03717eee7 | test(227-02): los tests de compartir abren el grupo de prueba |
| c4b8d4f59 | feat(227-02): el grupo de prueba corta compartir en el servidor (D-13, D-14) |

## Verificaciones

- Tarea 1 `<automated>`: OK (los 8 archivos con apertura y restauración, fixture exportando `openShareAccess` y `closeShareAccess`, prettier limpio, `tsc -p tsconfig.test-check.json` con 0 errores en mis archivos; el total del tsc sigue en 667 líneas, las mismas de la 227-01).
- Tarea 2 `<automated>`: unit del share pedidos + el nuevo = 8 archivos, 120 tests verdes; los 7 pedidos solos = 106 verdes. Gate de importaciones (13) verde: `access.ts` no arrastra nada. Greps del plan OK (la llamada de `/year` comprobada sin espacios ni saltos de línea). `lint:tenant` exit 0, `DISCREPANCIAS: 0`. `check.sh api`: `api total 5 nuevos 0`. Prettier limpio.
- Mutaciones sobre `resolveSharingViewer` (tras commitear, restaurado el archivo: diff vacío contra copia): (M1) sin la exención `isTestGroupExempt` caen 4 casos de invitación/sin pieza; (M2) un error de lectura que abre cae «un error de la base … nunca abre»; (M3) siempre habilitar cae 4 casos de cierre (acceso cerrado, otro alumno, valor «true»/«0», JSON roto).
- Integración: NO corrida local (MySQL); queda para CI. La integración de los cortes (`test/share/access.test.ts`) es del plan 02b.

## Archivos del grep de inventario

`grep -rln "members/share/\|pieces=1" el-templo-api/test` devolvió exactamente los 8 archivos del plan más `tenant-manifest.ts` y `tenancy/iso-01-manifiesto.test.ts` (manifiesto, no se tocan). No hubo otros archivos de comportamiento que abrir. Revisados además `test/share/period.test.ts` (llama a `loadPeriodFacts` directo, sin HTTP) y `test/communications/prompt-endpoint.test.ts` (no ejercita piezas de compartir): no necesitan apertura.

## Supuestos

- **Segundo gimnasio:** `seedSecondTenant` arranca por `limpiarSegundoGimnasio`, que borra los `tenant_settings` del gimnasio 2. Por eso se abre en el `beforeEach` DESPUÉS de sembrar (en `beforeAll` la fila de `tenants` aún no existe y la FK fallaría) y no hace falta restaurar: `limpiarSegundoGimnasio` del `afterAll` lo borra. Se abrió solo donde un alumno del gimnasio 2 espera compartir: `year` (9), `achievement-events` (15) y `achievement-splash` (10, para que su aserción siga siendo significativa). `context` (12) y `events` (12) usan solo la invitación (exenta): no se abrió.
- **`resolveSharingViewer` no atrapa errores de la base:** se propagan y la ruta responde 500 (nunca abre). Los dos lugares donde un 500 sería peor que degradar (`/achievements`, que debe seguir mostrando monedas, y la cola de avisos, que no puede tumbar los demás pop-ups) atrapan y toman el acceso como cerrado, con `log.warn`.
- El gate de la regla «menor corta primero» queda también para el caso de la invitación: un menor no recibe ni la invitación (D-14 exime del grupo de prueba, no de la edad; 223 D-20 sigue vigente).
- Los textos de los comentarios nuevos no incluyen palabras vedadas por los tests de fuente (`routes.ts`, `splash-providers.ts`); sus tests de fuente vecinos y el gate de importaciones siguen verdes.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Test unitario de D-14**
- **Found during:** tarea 2.
- **Issue:** el plan deja la prueba de la invitación en `access.test.ts` (02b, integración, solo CI). Las reglas de la 227 exigen que quien toca un corte deje un test que afirme D-14.
- **Fix:** `test/unit/share-sharing-viewer.test.ts` (14 casos, corre local; `fakeDb` copiado, sin importar nada ajeno). No reemplaza a la integración del 02b.
- **Commit:** c4b8d4f59

**2. [Rule 2 - Missing critical] `/achievements` y la cola atrapan el error de lectura del acceso**
- Ver Supuestos. El plan lo pedía solo para la cola (T-227-08); `/achievements` se agregó por la misma razón (las monedas no se pierden por un fallo del acceso).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (sin rutas nuevas; las consultas nuevas pasan por `readShareAccess`, que lleva `tenantWhere`; `lint:tenant` 0).

## Self-Check: PASSED

Archivos creados presentes (`share-access.ts`, `share-sharing-viewer.test.ts`); commits `03717eee7` y `c4b8d4f59` en `feat/compartir-logros`.
