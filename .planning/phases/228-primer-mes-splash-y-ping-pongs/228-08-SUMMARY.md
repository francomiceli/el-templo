---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 08
subsystem: api-entrada
tags: [auth, login, magic-link, capacidad, camino, member_logins]
requirements: [REQ-03, REQ-05, REQ-07, REQ-08]
key-files:
  created:
    - el-templo-api/src/modules/camino/capability.ts
    - el-templo-api/test/unit/camino-capability.test.ts
    - el-templo-api/test/entrada/camino-capacidad.test.ts
  modified:
    - el-templo-api/src/modules/segmentation/service.ts
    - el-templo-api/src/modules/auth/routes.ts
    - el-templo-api/src/modules/auth/schemas.ts
    - el-templo-api/src/modules/campaigns/routes.ts
    - el-templo-api/src/modules/campaigns/schemas.ts
    - el-templo-api/src/modules/campaigns/magic-link-service.ts
completed: 2026-12-16
---

# Fase 228 Plan 08: la app nueva se anuncia con `camino=2`

`GET /auth/me` (query), `POST /auth/login` y `POST /campaigns/exchange` (cuerpo) aceptan la capacidad `camino=2`. Con ella la respuesta suma `camino: { mode, splashPending, on }` (en la raíz de `/me`, dentro de `user` en login y canje) y estampa la entrada una sola vez. Sin ella, ninguna de las tres rutas hace una consulta nueva ni cambia un campo. `/me` además guarda versión y plataforma de la app en `member_logins`.

BASE del plan: `5c7599962064ad76c505e8261239059e1c66dc5b`.

## Commits

- `a0f53c816` test(228-08): capacidad camino=2 (rojo)
- `f2ff248c5` feat(228-08): leer la capacidad y guardar la versión de la app
- `644beaae0` feat(228-08): capacidad camino=2 en /auth/me, login y canje
- `b4d2b6e57` test(228-08): capacidad camino=2 por las tres puertas
- `702d8fd47` test(228-08): la entrada sigue respondiendo si la lectura del camino falla o tarda

## Qué se hizo

- `camino/capability.ts`: `readCaminoCapability(raw)` (puro, nunca lanza; solo claves propias del objeto; `camino` solo si es el string `"2"`; `appVersion` con `^[0-9A-Za-z.+-]{1,20}$`; `platform` ios/android/web), `CAMINO_CAPABILITY` y `withCaminoTimeout(promesa, log, ms)`.
- `SegmentationService.recordLogin(userId, info = {})` guarda `appVersion` y `platform` (null si no vienen). El llamador sin segundo argumento sigue igual.
- `/auth/me`: `cap = readCaminoCapability(request.query)`; `recordLogin(userId, { appVersion, platform })` dentro del mismo `Promise.all`/`try` de hoy (mejor esfuerzo: si falla, se anota y el perfil sale igual). Con `cap.camino`, `resolveCaminoAuthInfo(..., { stamp: true }, request.log)` para cualquier rol (no `member` devuelve `viejo` sin estampar) y `camino` en la raíz del perfil, justo después de `onboardingCompleted`. Sigue SIN schema de query.
- `POST /login`: `loginSchema` suma `camino: { type: "string", enum: ["2"] }` (sin `additionalProperties`, sin tocar `required`). Con `camino: "2"` resuelve con el `ctx` de la fila del usuario ya validado y devuelve `user.camino`.
- `POST /exchange`: `exchangeSchema` suma el mismo `camino`; la ruta llama `magicLink.exchange(token, { camino: body.camino === "2" })`; el servicio resuelve con el `ctx` de la fila del envío y devuelve `user.camino` (`MagicLinkSessionUser.camino?` opcional en el tipo).
- Ninguna línea existente de las rutas se borró salvo `recordLogin(userId),` (ahora con segundo argumento). Sin rutas nuevas (manifiesto sin cambios), sin migraciones, sin env vars.

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .` (API): 0 errores. `lint-tenant`: `DISCREPANCIAS: 0`. Prettier: sin diferencias en los archivos tocados.
- `test/unit/camino-capability.test.ts`: 38 de 38.
- `test/entrada/camino-capacidad.test.ts`: 26 de 26 (los 22 casos del plan más 4 de falla o demora: ver desvíos).
- `test/entrada/contrato-app-vieja.test.ts` (C): 25 de 25. `test/entrada/puertas-de-entrada.test.ts` (A): 24 de 24. `git diff --exit-code 5c7599962..HEAD -- test/entrada/contrato-app-vieja.test.ts test/entrada/puertas-de-entrada.test.ts`: termina en 0 (ni una línea cambiada).
- `test/campaigns-magic-link.test.ts`: 14 de 14. `test/auth/auth.test.ts`: 28 de 28. `test/auth/me-branch-timezone.test.ts`: 8 de 8. `test/segmentation/segmentation.test.ts`: 23 de 23.

## Mutaciones (de a una, revertidas con `git checkout` del archivo; árbol limpio al final)

1. (a) `caminoInfo = true` en `/me` (camino siempre): caen (1), (4) y (13). C NO cae (25 de 25): sus claves fijas del perfil no son un conjunto cerrado, así que C no detecta una clave extra; la que lo cubre es (1).
2. (b) `stamp: false` en `/me`: caen (2), (3), (4) y (11). La primera corrida solo hacía caer (3), (4) y (11): (2) usaba `.not.toBeNull()` sobre `undefined` y pasaba de más. Se cambió a `toBeInstanceOf(Date)` y ahora cae.
3. (c) sacar el `&& i.on` de `decideCaminoMode` (estampar apagado): caen (5), (6) y (7).
4. (d) `withCaminoTimeout` relanza el error en vez de devolver null: caen (23), (24) y (25) (los tres darían 500).

## Desvíos y decisiones tomadas

- **Pedido del orquestador (falla o demora), agregado al plan.** `resolveCaminoAuthInfo` ya nunca lanza (228-05), pero el plan no cubría una promesa que rechaza ni una que se cuelga. Se agregó `withCaminoTimeout` (tope 3000 ms, `log.warn`, devuelve null) y las tres puertas lo usan: si la lectura falla o tarda, la respuesta sale sin la clave `camino`. Casos nuevos (23) `/me`, (24) login, (25) canje con la lectura rechazada y (26) `/me` con la lectura colgada. La clave `camino` ausente (en vez de `viejo`) es a propósito: la app nueva sin el campo cae al comportamiento viejo.
- La atribución de los commits es la del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.
- Login y canje también estampan (`stamp: true`), como pedía el plan: son la primera entrada de la app nueva y así no queda una respuesta `nuevo` sin marca guardada.
- `loginSchema` no tiene `additionalProperties: false` (el outline decía que sí): solo se sumó la propiedad.
- Las acceptance greps del plan dan lo pedido: `resolveCaminoAuthInfo(` 2 en `auth/routes.ts` y 1 en `magic-link-service.ts`; `enum: ["2"]` 1 y 1; `recordLogin(userId, {` 1.
- El caso (3) espera 1,1 s reales entre dos llamadas (la marca guarda segundos enteros): es la única espera del archivo.
- (14): un `appVersion` o `platform` inválido en `/me` queda como null y la respuesta es 200, sin 400.
- Un `recordLogin` que falla (p. ej. columna inexistente) cae en el `catch` que ya existía en `/me` (se anota con `request.log.error`, como antes) y el perfil sale igual.
- El tool movió a segundo plano un bucle de 4 archivos de tests (pasó los 120 s por defecto de la herramienta); no lo pedí. Terminó solo, todos verdes, y no hubo dos vitest a la vez.

## Textos [BORRADOR]

Ninguno: el plan no agrega textos para el alumno.

## Para Franco / el orquestador

- Nada pendiente de Franco. La migración 0392 (columnas `app_version` y `platform`) tiene que estar aplicada antes de desplegar esta API: el `INSERT` de `member_logins` ahora siempre nombra esas dos columnas (y si faltaran, el login de `/me` no falla, pero no se registra la visita).
- Nombres reales para la app (E4/E5): enviar `?camino=2&appVersion=<versión>&platform=<ios|android|web>` en `GET /api/auth/me`; `camino: "2"` en el cuerpo de login y de canje; leer `camino` de la raíz de `/me` y de `user` en login y canje. Si `camino` falta en la respuesta, tratar como modo viejo.

## Self-Check: PASSED
