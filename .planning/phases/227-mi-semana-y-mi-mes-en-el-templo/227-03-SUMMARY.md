---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 03
subsystem: api
tags: [share, test-group, admin, tenancy]
requires: ["227-01", "227-02", "227-02b"]
provides:
  - "GET y PUT /api/admin/share/access (grupo de prueba + abrir a todos)"
  - "share/access-admin.ts: getShareAccessView, updateShareAccess"
affects: [227-18]
key-files:
  created:
    - el-templo-api/src/modules/share/access-admin.ts
    - el-templo-api/test/unit/share-access-admin.test.ts
    - el-templo-api/test/share/admin-access.test.ts
  modified:
    - el-templo-api/src/modules/share/admin-routes.ts
    - el-templo-api/src/modules/share/admin-schemas.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
requirements-completed: [SM-06, SM-07]
completed: 2026-12-11
---

# Phase 227 Plan 03: rutas del admin para el grupo de prueba Summary

Dos rutas solo para dueño y admin: leer y guardar el grupo de prueba de compartir y el interruptor «abrir a todos». Al encender el interruptor, la fecha de estreno de las hazañas se escribe a «hoy» ANTES de escribir `share.open_to_all`.

## Qué se hizo

- `access-admin.ts` (solo lo importa `admin-routes.ts`; no está en `LIGHT_ENTRIES` ni `SHARE_ENTRIES`):
  - `getShareAccessView`: lee el acceso; sin ids no consulta `users`; con ids consulta `users` con `tenantWhere`, `inArray` y rol `member`, ordenado por apellido, nombre e id.
  - `updateShareAccess`: valida primero (sin repetidos, tope 200, todos alumnos de este gimnasio, o 400 sin escribir nada); lee el estado previo; si `open === true` y estaba cerrado escribe el estreno (zona más temprana de las sedes activas no virtuales, consulta local `activeBranchZones`; sin sedes, la zona por defecto) y DESPUÉS escribe el acceso; devuelve la vista.
- Schemas `getShareAccessSchema` y `updateShareAccessSchema` (`minProperties: 1`, `additionalProperties: false`, `userIds` con `uniqueItems`, `maxItems: 200`, enteros >= 1) y rutas `GET`/`PUT /access` con `ADMIN_ROLES` (403 con el mensaje del plan), `assertTenant` y `handleServiceError`. Cabecera de `admin-routes.ts` actualizada.
- Manifiesto: dos entradas `tenant-scoped` y `ENTRADAS_BASELINE` 658 a 660 (comentario fechado y título del `it`) en el MISMO commit que las rutas.

## Commits

| Commit | Mensaje |
|---|---|
| 60f5f208a | feat(227-03): rutas del admin para el grupo de prueba de compartir (D-15, D-16) |
| 2cfbd6b1d | test(227-03): integración del grupo de prueba en el admin (corre en CI) |

## Verificaciones

- Unit: `share-access` 24 + `share-access-admin` 12 + `share-achievement-imports` 13 = 49 verdes (el gate de importaciones sigue verde con `access-admin.ts` fuera de las listas livianas).
- Casos unit del orden: (a) estreno antes que interruptor, (b) si el estreno rechaza no hay insert de `share.open_to_all`, (c) ya abierto no mueve el estreno, (d) apagar no lo mueve, (e) zonas Buenos Aires y Auckland con un `now` en que difieren de día: gana la más temprana (también con el orden de zonas invertido), más sin sedes, 400 por id ajeno / más de 200, repetidos, y solo se escriben las claves que vinieron.
- Mutación: se movió la escritura del acceso ANTES del estreno: cayeron (a) y (b) (2 fallos); restaurado, 12 verdes.
- `lint:tenant`: exit 0, `DISCREPANCIAS: 0` (sin tocar la allowlist).
- `check.sh api`: `api total 5 nuevos 0`.
- Prettier de todos los archivos tocados: limpio.
- Gate de importaciones por grep: ningún archivo de `src/modules/share/` importa `olimpo-push`, `olimpo-service`, `notifications/` ni `prompt-service`; `access-admin.ts` no nombra `branchCountryZones` (solo lo importa `admin-routes.ts`).
- Conteo del manifiesto: en HEAD de partida eran 657 claves `METHOD /ruta` + `OPTIONS *` = 658 (coincide con el baseline); ahora 659 + 1 = 660. El test `iso-01-manifiesto` es de integración (no está en el include del unit): corre en CI.
- Integración `test/share/admin-access.test.ts`: 16 `it(` (el plan pedía 11 como mínimo), 525 líneas. NO corrido local: corre en CI. `tsc -p tsconfig.test-check.json` (heap 8192): 291 errores totales (los mismos 291 de la 02b, ajenos), 0 en los archivos nuevos.
- Integración, casos: 0 sin token, 1 dueño cerrado (sin claves extra), 1b admin, 2 dos alumnos con nombre/DNI/orden/JSON ordenado, 3 staff da 400 sin cambiar la lista, 3b id inexistente da 400 sin escribir nada (ni interruptor ni estreno), 4 alumno del segundo gimnasio 400, 5 schema (vacío, repetidos, claves extra, no enteros, 201 ids), 6 coach/admin_sede/alumno 403 en GET y PUT, 7 estreno movido al encender, 8 ya abierto no mueve, 9 apagar no mueve, 9b reabrir mueve otra vez, 10 y 10b aislamiento entre gimnasios, 11 un solo PUT con las tres cosas.

## Supuestos

- `access-admin.ts` recibe `log: Pick<FastifyBaseLogger, "info">` (en lugar del logger completo) para poder pasarle un logger mínimo en los unit; `request.log` encaja.
- El orden de los alumnos de la vista es apellido, nombre e id (el id desempata para que el orden sea estable).
- Los tests de integración aceptan como estreno correcto «hoy» calculado antes O después del pedido (cruce de medianoche), en lugar de una sola fecha.
- Como en la 02b: el estado original de `tenant_settings` (acceso y estreno) se guarda UNA vez en `beforeAll` y se restaura en `afterAll`; cada `beforeEach` lo deja cerrado con `setShareAccessRows(null, null)` y sin fila de estreno (llamar `closeShareAccess` en cada `beforeEach` perdería el original).

## Desvíos

- Más casos que los 11 pedidos (0, 1b, 3b, 9b, 10b) y más casos unit que los (a) a (e): dentro de lo que el plan enumera, sin tocar código fuera de lo previsto.
- Ninguna ruta ni consulta fuera de `share/`. Sin migración, sin tabla, sin job: `JOBS_ESPERADOS` y los conteos de tablas no cambian.

## Bugs o sorpresas

- Ninguno. Nota: `reply` de las rutas nuevas se sirve con el mismo patrón que `/instagram` (el chequeo de rol reutiliza la constante `INSTAGRAM_ROLES = ADMIN_ROLES`, solo el mensaje 403 es propio).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (las dos rutas son las del `<threat_model>`; mitigan T-227-09, T-227-10, T-227-11, T-227-04 y T-227-50 como indica la tabla).

## Self-Check: PASSED
