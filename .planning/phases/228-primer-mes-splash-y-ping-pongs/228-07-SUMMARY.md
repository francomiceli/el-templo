---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 07
subsystem: api-routes
tags: [rutas, camino, tenancy, rate-limit, eventos]
requirements: [REQ-03, REQ-04, REQ-10, REQ-17]
key-files:
  created:
    - el-templo-api/src/modules/camino/schemas.ts
    - el-templo-api/src/modules/camino/events-service.ts
    - el-templo-api/src/modules/camino/routes.ts
    - el-templo-api/test/camino/camino-routes.test.ts
  modified:
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 07: rutas HTTP de Tu camino

Plugin `caminoMemberRoutes` registrado en `/api/members/camino` (justo después de El comienzo) con las 5 rutas: `GET /state`, `POST /steps/:step/complete`, `POST /steps/:step/skip`, `POST /splash/shown` y `POST /events` (lote de 1 a 20, responde 204). Schemas estrictos (`additionalProperties: false`, respuesta con las 10 claves de `CaminoState`), cuatro topes nuevos (`caminoWrite`/`caminoWritePerUser` 30 y 20 por minuto, `caminoEvents`/`caminoEventsPerUser` 60 y 30) y manifiesto de tenancy de 663 a 668.

## Commits

- `6fe1a5ddf` feat(228-07): schemas, eventos y topes del camino nuevo
- `35f156dce` feat(228-07): rutas de Tu camino
- `14e6f827c` test(228-07): rutas de Tu camino

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .` (API): 0 errores. `lint-tenant`: `DISCREPANCIAS: 0`.
- `test/tenancy/iso-01-manifiesto.test.ts`: 13 de 13 (baseline 668).
- `test/camino/camino-routes.test.ts`: 19 de 19 (casos a-k).
- `test/entrada/contrato-app-vieja.test.ts`: 25 de 25. `test/entrada/puertas-de-entrada.test.ts`: 24 de 24. `git diff` de `test/entrada/`: vacío.
- No se corrió `camino-service.test.ts` ni `camino-aura.test.ts` (no se tocó el servicio de 228-05/06).

## Mutaciones (de a una, revertidas con `git checkout` o copia; árbol limpio al final)

1. Eventos: el `catch` relanza el error en vez de responder 204: cae «un error al guardar los eventos…».
2. Sacar el `preHandler` de tope por usuario de `/events`: cae (k) del lote 31.
3. `:step` con máximo 8 en vez de 7: cae (d) (el 8 dejaría de dar 400).

## Decisiones tomadas

- (c) Un `userId` o `tenantId` en el cuerpo NO da 400: Ajv (`removeAdditional`) lo descarta y la ruta responde 200 solo sobre el alumno del token. Verificado en (c) y en el caso de eventos (la fila queda con el user y el gimnasio del token; el otro alumno y el gimnasio 2 quedan sin filas).
- `POST /events`: un cuerpo inválido da 400 (lo corta el schema) y, ante un error al guardar o al resolver el gimnasio, se anota con `request.log.warn` y se responde 204 igual, para que el registro nunca frene a la app (REQ-17). El 401 y el 429 siguen existiendo (autenticación y tope).
- Un solo prefijo de tope por usuario (`camino-write`) para complete, skip y splash (el mismo criterio de El comienzo): las tres suman al mismo 20 por minuto.
- (h) «modo viejo con inicio antes de `desde`»: con el encendido prendido, un alumno sin estampar entra como nuevo aunque haya empezado antes (F-01); el modo viejo sin cuestionario se prueba con el encendido apagado (`activo: "0"`) y alta de hace 60 días, y además con coach y con cuestionario viejo hecho (splash).
- (g) La prueba de que el splash no se pisa mueve la marca una hora atrás (en segundos enteros, porque MySQL redondea) y comprueba que la segunda llamada la deja igual.
- El tipo `CaminoEventInput` se declaró en `camino/schemas.ts` (junto al cuerpo) y `events-service.ts` lo importa; el outline lo ubicaba solo como contrato.
- `GET /state` no estampa (como dejó 228-05): el estampado sigue siendo de `resolveCaminoAuthInfo` con `stamp`; los tests lo llaman directo.
- El criterio `grep -cE "statusCode\)\.toBe\((400|…)\)"` da 8 y no 10: prettier parte esas líneas en dos. Contando las partidas hay unas 26 afirmaciones de esos códigos en el archivo.
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.

## Textos [BORRADOR]

Ninguno: el plan no agrega textos para el alumno (los mensajes de 404 y 409 son los de 228-05).

## Para Franco / el orquestador

- Nada pendiente de Franco. Sin migraciones ni env vars.
- `ENTRADAS_BASELINE` queda en 668; 228-26 (`catalog`) lo sube a 669.
- Nombres reales para la app (E4/E5): rutas bajo `/api/members/camino`; los topes devuelven 429 con el cuerpo estándar de `perUserRateLimit`.

## Self-Check: PASSED
