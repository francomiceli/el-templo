---
phase: 225-el-resumen-del-a-o
plan: 04
subsystem: api
tags: [share, year-summary, splash, prompt-service]
requires: [225-03]
provides:
  - proveedor de aviso `year` (entrada 20260) registrado desde `share/year-splash.ts`
affects: [225-10]
key-files:
  created:
    - el-templo-api/src/modules/share/year-splash.ts
    - el-templo-api/test/unit/share-year-splash.test.ts
  modified:
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/test/share/splash-prompt.test.ts
metrics:
  tasks: 2
  files: 4
---

# Phase 225 Plan 04: Aviso del resumen del año Summary

Al abrir la app, el alumno adulto con 10 sesiones o más en 2026 que todavía no vio la entrada recibe `share_piece` `year/20260` una sola vez. Con menos de 10 sesiones no hay aviso. Para todos los demás el costo es de dos consultas indexadas, sin armar el resumen.

## Qué se hizo

- `year-splash.ts`: `registerSplashProvider("year", ...)`. Corta en este orden: `wasYearEntryPresented` -> null, `countYearSessions < floorSessions` -> null, si no devuelve la entrada. Importa SOLO `./splash-providers`, `./year-summary` y `./year-summary-rules`. Nunca llama `loadYearSummary`.
- `prompt-service.ts`: un import de efecto `import "../share/year-splash";` (más una línea de comentario) justo debajo del de `../share/splash-providers`. Ningún otro cambio.
- Tests: unit nuevo (11 casos, corre en local) e integración con 4 casos nuevos (NO corrida, para CI).

## Cadena de imports comprobada

Coincide con `<interfaces>` del plan:

- `prompt-service.ts` importa `../share/splash-providers` (y ahora `../share/year-splash`).
- `splash-providers.ts:27` importa `resolveShareViewer` de `./service`; `service.ts:45` importa `piece-kinds.ts`; `piece-kinds.ts:15` importa `year-piece.ts` (que a su vez importa `piece-kinds` y `year-summary`).
- `year-splash.ts` -> `splash-providers` + `year-summary` + `year-summary-rules`. Ningún módulo de la cadena importa `year-splash`: solo `prompt-service`. No hay ciclo nuevo. `year-piece.ts` no registra proveedores (0 apariciones de `registerSplashProvider`).

## `content` mínimo elegido

`{ kicker: "TU 2026 EN EL TEMPLO", hero: { value: "", unit: "" }, routes: [], messageLead: "" }`, con `title: "Mi 2026 en El Templo"` y `subtitle: ""`. El esquema de la respuesta (`communications/schemas.ts:371`) declara los campos como `string` sin mínimo de largo, así que el vacío es válido. El año sale de `YEAR_SUMMARY_YEAR`, no está escrito a mano.

## Verificación

| Chequeo | Resultado |
|---|---|
| `check.sh api` | `api total 5 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0` |
| `prettier --check` (year-splash, prompt-service, los 3 tests) | limpio |
| Grep del verify (sin `loadYearSummary`, `./service`, `./piece-kinds`, `./year-piece` en year-splash) | 0 coincidencias |
| Typecheck acotado (`tsconfig.test-check.json`) filtrado a mis archivos | 0 errores en `share-year-splash`, `splash-prompt`, `year-splash`, `prompt-service` |
| Unit `share-year-splash` | 11 de 11 en verde |
| Unit `share-year-splash` + `share-splash-providers` + `share-piece-kinds` | 32 de 32 en verde |
| Mutación (cambiar `<` por `<=` en el piso) | falla 1 caso («con 10 sesiones ofrece la entrada»); revertido |
| Integración `splash-prompt.test.ts` (casos 14 a 17) | escrita, NO corrida (necesita MySQL; queda para CI) |

## `vi.mock` usados

- `year-summary`: se mockean `wasYearEntryPresented`, `countYearSessions` y `loadYearSummary` (espías vía `vi.hoisted`), el resto es el módulo real (`importOriginal`).
- `splash-providers`: NO se mockea a nivel de archivo. Los 4 casos de orden de carga usan los módulos reales (`splash-providers`, `year-splash`, `prompt-service`, `piece-kinds`) tras `vi.resetModules()`. Los casos del corte barato usan `vi.doMock` con un `registerSplashProvider` falso para capturar el proveedor y llamarlo a mano.
- No hizo falta mockear ninguna dependencia ausente (`sharp`, `@fastify/rate-limit`): `prompt-service` carga completo en local.

## Conteos

Sin cambios: `ENTRADAS_BASELINE` 657, `GYM_OWNED_TABLES` 148, `schemaTables` 153. Sin rutas, tablas ni migraciones.

## Decisiones y supuestos

1. Piso: `YEAR_SUMMARY_RULES.floorSessions` (10). Con menos de 10 sesiones no hay aviso a pantalla completa (supuesto vigente del orquestador).
2. El aviso no tiene fecha de fin.
3. `share-splash-providers.test.ts` NO se tocó: usa `year` solo como dato de `pickSplashCandidate` (`piece("year", 2025)`), nunca registra un proveedor `year`, y ese archivo no carga `year-splash`, así que `hasSplashProviders() === false` sigue valiendo ahí.
4. Los tests de orden usan 3 órdenes (A, B, y prompt-service primero) más un caso que verifica que `piece-kinds` por sí solo no registra ningún proveedor. El plan pedía 2 órdenes.

## Efecto lateral a tener presente (plan 10 y siguientes)

Desde ahora `hasSplashProviders()` es siempre true en la API real (lo carga `prompt-service`). Con `?pieces=1`, cada apertura de la app de un alumno adulto elegible hace `resolveShareViewer` más las dos consultas del proveedor. En `splash-prompt.test.ts` (integración) los casos 1 a 13 siguen valiendo porque los alumnos de esos casos no tienen sesiones de 2026 (el proveedor real devuelve null). Se actualizaron el comentario de cabecera y el título del caso 1 («sin piezas listas»). Si un test futuro registra un proveedor `year` de prueba, va a chocar con el real («ya registrado»).

## Desvíos del plan

Ninguno.

## Sorpresas

La primera versión del test envolvía `registerSplashProvider` con `importOriginal`: `vi.resetModules()` no reinicia el módulo original que devuelve `importOriginal`, así que el Map de proveedores persistía entre casos y daba «ya registrado: year». Se rehízo con `vi.doMock` + módulo falso solo para los casos que capturan el proveedor.

## Known Stubs

Ninguno. El `content` vacío es el mínimo válido del tipo y es intencional: la app no compone imagen para `year` (plan 10).

## Commits

- `955ec23bd` feat(225-04): aviso del resumen del año al abrir la app
- `fdbb22ee9` test(225-04): aviso del resumen del año

## Self-Check: PASSED

- `year-splash.ts` y `share-year-splash.test.ts`: existen
- commits `955ec23bd` y `fdbb22ee9` presentes en `feat/compartir-logros`
