---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 06
subsystem: api
tags: [share, achievements, route, tenancy, integration-test]
requires: ["226-01", "226-05"]
provides:
  - "GET /api/members/share/achievements: las cuatro medallitas del alumno, solo hechos (sin textos)"
  - "getShareAchievementsSchema / shareAchievementsResponseSchema"
  - "RATE_LIMITS.shareAchievements (60 por minuto por IP)"
affects: [226-07, 226-08, 226-09]
key-files:
  created:
    - el-templo-api/test/share/achievements.test.ts
  modified:
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/src/modules/share/schemas.ts
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "La ruta no usa resolveEligibleViewer: los menores ven sus monedas; el recorte (shareRef null, isNew false) lo hace withoutSharing del plan 01"
  - "Orden de medals garantizado por el orden de propiedades del esquema (tenure, sessions, specials, podium); verificado con un Fastify de prueba"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 06: Ruta de las hazañas del alumno Summary

`GET /api/members/share/achievements`: un solo pedido, sin parámetros, que devuelve siempre las cuatro medallitas (antigüedad, sesiones, especiales, podio) con escalón actual, próximo, lo que falta y `shareRef`. Es la fuente de «Mis hazañas», la barra de Mi Templo y el aviso. Solo hechos: los textos viven en la app.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `0f24f7e37` | feat(226-06): ruta de las hazañas del alumno |
| `9e19e8a61` | test(226-06): integración de la ruta de hazañas (corre en CI) |
| `519ec8394` | test(226-06): aserciones explícitas de shareRef e isNew del menor |

Más el commit de este resumen.

## Qué se hizo

- `routes.ts`: `GET /achievements` después de `/year`, con `assertTenant(request.scope, "share.member.achievements")`. Rol distinto de `member` o alumno inexistente → `{ eligible: false }`. Si no, `loadAchievementFacts` (una lectura) y `{ eligible, canShare: !minor, podiumsEnabled, auraPerShare, today, medals }`; para menores `medals` pasa por `withoutSharing`. Cabecera del archivo actualizada.
- `schemas.ts`: `shareAchievementsResponseSchema` con cada campo declarado, `additionalProperties: false` en todos los objetos, `kind` con `enum`, y los campos que pueden faltar con `["integer", "null"]`. Ningún `userId`, nombre ni sede.
- `rate-limits.ts`: `shareAchievements: 60 / 1 minute`.
- Manifiesto: entrada `GET /api/members/share/achievements` (`tenant-scoped`) y `ENTRADAS_BASELINE` 657 → 658 con su comentario fechado, todo en el MISMO commit que la ruta (los cinco archivos).
- Test de integración `test/share/achievements.test.ts`: 19 `it` en 14 grupos (el caso 8 son seis subcasos).

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `ENTRADAS_BASELINE` antes de editar | 657 (confirmado), ahora 658 |
| Título del `it` «exactamente las N entradas» | estaba en 652 (desactualizado desde antes); corregido a 658 |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0`, allowlist sin tocar |
| `check.sh api` | `api total 5 nuevos 0` (tras cada commit) |
| `tsc -p tsconfig.test-check.json` (heap 8 GB) | 0 errores en `achievements.test.ts`, `iso-01-manifiesto.test.ts`, `tenant-manifest.ts`, `routes.ts`, `schemas.ts`, `rate-limits.ts` (los errores que aparecen son de otros archivos) |
| Prettier (6 archivos) | limpio |
| `share-achievement-imports.test.ts` | 10 en verde |
| `grep -c "^\s*it("` en el test | 19 (el plan pedía 14 o más) |
| Ids de `users` literales en el test | 0 |
| Serialización del esquema (Fastify de prueba, archivo temporal ya borrado) | orden `tenure, sessions, specials, podium`; `userId` y `aura` extra descartados; el esquema compila |
| Test de integración | NO corrido local: necesita MySQL, corre en CI |

## Cobertura de las mutaciones que dejó el plan 05

- `COUNT(DISTINCT date)` → `COUNT(*)`: caen el caso (1) (110 días con dos filas repetidas daría 112) y el (4) (6 filas, 3 días). También el `COUNT(DISTINCT CASE ...)` del «antes del estreno»: el caso (8) deja una fila repetida en un día previo, así que con `COUNT(*)` las 99 serían 100 y la sesión 100 no sería nueva.
- `<=` → `<` en el estreno: sesiones (8d: la 100.ª del día del estreno no es nueva), especiales (8e: la 5.ª del día del estreno) y antigüedad (8f). Los tres fallan si el día del estreno deja de ser inclusivo.
- Estas no se pudieron correr porque la integración no corre en local; quedan para CI.

## Supuestos

- `auraPerShare` con la gamificación prendida se compara contra `SHARE_PIECE_AURA.achievement` (hoy `null`, lo fija el plan 07). Hoy el caso (7) no distingue la constante de `null` para el lado «prendido»; cuando el plan 07 ponga un número, el mismo test cae si la ruta ignora la gamificación.
- Caso (8f): en un 29 de febrero el recorte de fin de mes corre el aniversario y el caso no se puede armar; usa `testContext.skip()` en ese día.
- El caso (13) deja el módulo de gamificación del gimnasio 2 como esté (apagado por defecto): solo se prueba que no ve el podio ni el estreno del gimnasio 1.
- La antigüedad del caso (1) se arma con `addMonths(hoy, -25)` y mediodía UTC, para que el día de `created_at` no se corra.

## Deviations from Plan

None - plan executed exactly as written. Detalle de proceso: el primer commit del test usaba un bucle para las aserciones del menor y no pasaba el `grep` literal del `<automated>` (`shareRef).toBeNull`); se reemplazó por aserciones explícitas en un commit nuevo.

## Bugs o sorpresas

- El título del `it` de `ENTRADAS_BASELINE` decía «652 entradas» desde la fase 223; se alineó con el número real (658).
- Ninguno en el código del plan 05: la ruta lo consume sin cambios.

## Known Stubs

Ninguno. `auraPerShare` sale `null` mientras `SHARE_PIECE_AURA.achievement` sea `null` (plan 07).

## Threat Flags

Ninguno fuera del registro del plan: la ruta nueva está en el manifiesto de tenancy, sin parámetros, con tope por IP; el alumno y el gimnasio salen de `request.user` / `request.scope`.

## Self-Check: PASSED

Archivos y commits verificados (`0f24f7e37`, `9e19e8a61`, `519ec8394`).
