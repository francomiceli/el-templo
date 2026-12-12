---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 02b
subsystem: api
tags: [share, test-group, integration-test]
requires: ["227-02"]
provides:
  - "test/share/access.test.ts: integración de los cortes del grupo de prueba (corre en CI)"
affects: [227-03]
key-files:
  created:
    - el-templo-api/test/share/access.test.ts
requirements-completed: [SM-06]
completed: 2026-12-11
---

# Phase 227 Plan 02b: integración de los cortes del grupo de prueba Summary

Test de integración que recorre todas las rutas de compartir (`/context`, `/events`, `/year`, `/achievements` y la cola de avisos) como alumno cerrado, alumno de la lista, alumno con el gimnasio abierto, menor y alumno de otro gimnasio. NO corrido local (necesita MySQL): corre en CI.

## Qué se hizo

`el-templo-api/test/share/access.test.ts` (584 líneas, 15 `it`). Estado de fábrica cerrado: `closeShareAccess` en el `beforeAll` (guarda lo que había y se restaura en el `afterAll`) y `setShareAccessRows(null, null)` en cada `beforeEach`; el segundo gimnasio se siembra con `seedSecondTenant` y queda cerrado.

| Caso | Qué afirma | Corte que lo hace caer |
|---|---|---|
| (1) | cerrado: `/context?kind=year&ref=20260` da `eligible: false`, sin código ni link | `resolveSharingViewer` en `getShareContext` |
| (2) | cerrado: `/context` sin pieza y con invite/0 dan `eligible: true` con el mismo código (D-14) | exención `isTestGroupExempt` |
| (3) | cerrado: `POST /events` invite/0 `shared` da 200 y deja la fila con `shareCount` 1 (D-14) | exención en `recordShareEvent` |
| (4) | cerrado: `POST /events` year/20260 `presented` da 403 y 0 filas | corte en `recordShareEvent` |
| (5) | cerrado: `/year` da exactamente `{"eligible":false}` | corte en `/year` |
| (6) | cerrado: `/achievements` da `eligible: true`, `canShare: false`, moneda de 25 sesiones ganada y los 3 `shareRef` en null | `canShare`/`withoutSharing` |
| (7) | cerrado, 30 sesiones de 2026: la cola con `?pieces=1` no trae la pieza del año | corte en `resolveSplashPiece` |
| (8) | A en la lista: (1), (2), (4), (5), (6), (7) cambian para A (todo abierto, 200, pieza del año en la cola, `canShare`, `shareRef` no nulo) y NO para B | `isShareEnabledFor` con la lista |
| (9) | `open_to_all` = "1": A y B comparten | apertura general |
| (10) | JSON roto + `open` "0": ni el que estaba en la lista ni B comparten | cerrado ante la duda |
| (10b) | `open` = `true`, `01`, vacío o ` 1`: no abre | solo el "1" exacto abre |
| (10c) | lista `{}`, texto, `[]`, `null` con `open` "0": nadie pasa | lista que no se entiende = vacía |
| (11) | menor en la lista: ni contexto (con o sin pieza), ni `/year`, ni evento (year e invite dan 403), ni cola; sus monedas siguen y `shareRef` null | el menor corta antes que la lista |
| (12) | abierto en El Templo: el alumno del segundo gimnasio sigue cerrado (también si El Templo lo nombra en su lista), pero la invitación le sigue andando | `tenantWhere` en `readShareAccess` |
| (12b) | abierto el segundo gimnasio: su alumno comparte y el de El Templo sigue cerrado | idem, a la inversa |

Estructura: dos helpers (`probe` recorre las 5 rutas más el evento, dejando el evento ÚLTIMO porque `presented` saca el aviso de la cola; `expectOpen` / `expectClosed` concentran las aserciones) para no repetir el recorrido en (8) a (12b); los casos (1) a (7) pegan a cada ruta de forma directa y aislada.

Sin fechas relativas a «hoy»: las 30 sesiones caen en días fijos de 2026 (`2026-02-01` + 2·i, los mismos de `splash-prompt.test.ts`); sin ids de `users` escritos a mano (alumnos desde `createTestMember`/`gym2.socios`; la lista de prueba se arma con `JSON.stringify([id])`).

## Commits

| Commit | Mensaje |
|---|---|
| 66d5ad9b8 | test(227-02b): integración del grupo de prueba (corre en CI) |

## Verificaciones

- `<automated>`: OK. 15 `it(` (mínimo 3; el plan pide al menos 12), `closeShareAccess(`, `setShareAccessRows(`, `kind: "invite"` presentes, sin ids de `users` fijos, prettier limpio.
- `tsc -p tsconfig.test-check.json` (heap 8192): 291 errores en total, 0 en `test/share/access.test.ts` (ni siquiera TS2835). El tsc sí mira `test/` (hay errores de `test/helpers.ts` y `test/share/*` ajenos listados, 0 `TS6059`), así que el 0 no es falso.
- `check.sh api`: `api total 5 nuevos 0`.
- `test/unit/share-achievement-imports.test.ts` (gate de importaciones): 13 verdes. El archivo nuevo solo es de `test/`, no cambia imports de `src/`.
- `lint:tenant`: no corrido (no se tocó `src/`; el plan solo crea un test).
- Integración: NO corrida local, queda para CI. Mutaciones de los cortes: no se pudieron hacer (necesitan MySQL); el plan 02 ya mutó `resolveSharingViewer` contra su unit. Por diseño cada caso cae si se quita su corte: (1)(4)(5)(7) aseveran el valor cerrado, (2)(3) aseveran que la invitación NO se corta, (6) aseveran que la moneda está ganada (count 30, step 25) y aun así `shareRef` null, (8) a (10c) aseveran el contraste.

## Supuestos

- `closeShareAccess` se llama una sola vez (en `beforeAll`) para capturar lo que había y restaurarlo al final; el `beforeEach` reabre el estado cerrado con `setShareAccessRows(..., null, null)`, porque llamar `closeShareAccess` en cada `beforeEach` guardaría un estado ya cerrado y perdería lo original.
- La cola de avisos del segundo gimnasio no se afirma como «abierta» en (12b) (`expectOpen(..., { prompt: false })`): no hay prueba existente del aviso del año para ese gimnasio y no se quiso atar este plan a algo ajeno; lo cerrado sí se afirma en (12).
- `/achievements` cerrado se afirma con `canShare: false` y los tres `shareRef` de las medallas escalonadas en null; la medalla de podio no se mira (necesita estreno y podios guardados, es otro plan).

## Deviations from Plan

Casos extra sobre los 12 pedidos, dentro de lo que el plan enumera: (10b) valores de `open` distintos de "1", (10c) listas que no se entienden, y (12b) el sentido inverso de la apertura entre gimnasios. Ninguno exigió tocar código de `src/`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (solo un archivo de test; mitiga T-227-06, T-227-03, T-227-07 y T-227-02 con los casos de la tabla).

## Self-Check: PASSED

`el-templo-api/test/share/access.test.ts` presente (584 líneas, 15 `it`); commit `66d5ad9b8` en `feat/compartir-logros`.
