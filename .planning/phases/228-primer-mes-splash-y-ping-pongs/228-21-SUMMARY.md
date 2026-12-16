---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 21
subsystem: app-sentry-y-reached-home
tags: [camino, sentry, reached_home, mejor-esfuerzo, privacidad]
requirements: [REQ-18, REQ-19]
key-files:
  created:
    - el-templo-app/src/utils/sentry-context.ts
    - el-templo-app/src/modules/camino/reached-home.ts
    - el-templo-app/test/camino/sentry-context.test.ts
    - el-templo-app/test/camino/sentry-boot.test.ts
    - el-templo-app/test/camino/reached-home.test.ts
  modified:
    - el-templo-app/src/boot/sentry.ts
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/layouts/MainLayout.vue
completed: 2026-12-16
---

# Fase 228 Plan 21: Sentry con etiquetas del camino y evento reached_home (app)

Con DSN, Sentry lleva el id del usuario, la versión de la app y dos etiquetas (`camino`, `primer_mes`) que siguen al perfil y a la tarjeta de Mi Templo. Y cada alumno del camino nuevo manda una vez por apertura el evento `reached_home` cuando Mi Templo ya tiene perfil fresco. Nada de esto puede frenar la entrada.

## Commits

- `a4554ee05` feat(228-21): Sentry con usuario, versión y etiquetas del camino
- `a09b40155` feat(228-21): evento de llegada a Mi Templo (reached_home)

## Exactamente qué se manda a Sentry (antes no iba usuario ni etiquetas)

- `setUser({ id: '<id numérico del usuario>' })`: solo la clave `id`. Hay un test que pasa un perfil con email, nombre, apellido y teléfono y afirma `Object.keys(user) == ['id']` y que esos textos no aparecen en nada de lo enviado. Sin sesión: `setUser(null)`.
- `setTag('app_version', <versión>)`: `1.x.y` en nativo, `web` en navegador, `desconocida` si no se pudo leer. Solo se pone cuando ya se conoce.
- `setTag('camino', 'nuevo' | 'viejo')`: `nuevo` solo si el servidor dijo `camino.mode === 'nuevo'`; cualquier otro caso `viejo`.
- `setTag('primer_mes', 'si' | 'no')`: `si` si es camino nuevo o la tarjeta de Mi Templo es `pingpong` (y hay sesión); si no, `no`.
- No se tocó `release`, ni `beforeSend`, ni `shouldDropEvent`, ni `sendDefaultPii`. Ningún nombre, email, DNI ni teléfono.
- El id del usuario es lo único que el plan pide explícitamente y que antes no viajaba. [DECIDIR] si Franco no quiere ni el id: se saca una línea de `sentry-context.ts` (y el test de `['id']`).

## Qué se hizo

- **`utils/sentry-context.ts`** (puro, sin importar el SDK): `applySentryUserContext(profile, { sentry, appVersion, card })` con `SentryContextSink`. Todo dentro de `try/catch` que traga en silencio (el logger de la app reporta a Sentry: loguear un fallo de Sentry daría bucle).
- **`boot/sentry.ts`**: después de `Sentry.init` (el `if (!dsn) return` sigue antes, sin DSN no pasa nada distinto de hoy) arma un `watch` inmediato sobre `userStore.profile` y `caminoStore.state?.card`; la versión se pide con `getAppVersion()` sin esperarla: si tarda, el boot vuelve igual y la etiqueta se suma después; si rechaza, se ignora; todo el bloque va en `try/catch`.
- **`modules/camino/reached-home.ts`**: `shouldSendReachedHome` (pura: solo `nuevo` + perfil fresco + no mandado), candado en memoria `isReachedHomeSent / markReachedHomeSent / resetReachedHome`.
- **`MiTemplo.vue`**: en `onMounted`, un `watch` inmediato sobre el modo (`resolveCaminoEntryMode(userStore.profile)`) y `userStore.profile !== null && !userStore.profileStale`; si corresponde, marca el candado, `trackCaminoEvent({ event: 'reached_home' })` y `void flushCaminoEvents()`. Sin `await`, en `try/catch (err: unknown)` con `log.warn`. No cambia el template ni lo que ve ningún alumno. No mide layout.
- **`MainLayout.vue`**: `resetReachedHome()` junto a `resetCaminoEvents()` en el cierre de sesión (archivo fuera de `files_modified`, previsto por el plan).

## API (sin cambios)

Revisada, no tocada: `POST /members/camino/events` ya acepta `reached_home` (`CAMINO_EVENT_KINDS` del schema de la tabla) y `step` es opcional en el schema (queda NULL, como dice `db/schema/camino-events.ts`). La identidad sale del token. Por eso no se corrieron tests de API.

## Resultados reales (todo en primer plano)

- `test/camino/sentry-context.test.ts`: 17 de 17. `test/camino/sentry-boot.test.ts`: 7 de 7 (sin DSN, con DSN, logout, tarjeta que cambia, versión que rechaza, versión que tarda, `setUser` que lanza). `test/camino/reached-home.test.ts`: 16 de 16.
- Puertas (`test/puertas-de-entrada.test.ts`, `-arranque`, `-deep-link`), `test/router-guard.test.ts`, `test/camino`, `src/modules/camino` y `src/layouts`: 25 archivos, 965 de 965. `git diff 771b0c20f` de los 4 archivos de caracterización: 0 líneas quitadas.
- Suite entera de la app: 299 archivos, 7017 de 7017 (antes 6977).
- `eslint` sobre `src/modules/camino`, `src/boot`, los archivos tocados y `test/camino`: 0 errores; 1 advertencia previa ajena (`src/boot/axios.ts`, `Capacitor` sin usar). `prettier --check`: limpio.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.

## Mutaciones (de a una, revertidas; los archivos quedaron idénticos, verificado con `cmp`)

Rojo: mandar `{ id, email }` en `setUser`; `primer_mes` sin mirar la tarjeta; sacar el `try/catch` del contexto; sacar el `watch` del boot; sacar el `if (!dsn) return`; poner `app_version` aunque sea null; sacar `alreadySent`, `profileFresh` o dejar pasar `viejo` en la decisión pura; sacar `markReachedHomeSent()` de la página; `await` del flush; sacar `!profileStale`; sacar `resetReachedHome()` del layout; sacar `immediate`.
Atrapada solo por la corrida y no por un caso: sacar el `.catch` de `getAppVersion` da «Unhandled Rejection» (vitest sale con error) pero los 24 casos siguen en verde.

## Desvíos del plan

- **Dos tests de más**: `test/camino/sentry-boot.test.ts` (comportamiento real del boot con Sentry y las tiendas simuladas), porque el pedido exige un test por caso (sin DSN, versión que falla o tarda). El plan solo listaba dos archivos de test.
- **Sin `store` en el boot**: el plan decía `({ app, router, store })` y `useUserStore(store)`. `BootFileParams` no tiene `store` en los tipos (da 1 error nuevo en el typecheck); se usa `useUserStore()` sin argumento, como el resto de los boots (`auth.ts`). Pinia ya está activa cuando corre el boot.
- **No hubo commit RED separado**: la implementación pura se escribió antes de los tests; en su lugar las mutaciones de arriba prueban que los tests muerden.
- Prettier reformateó una condición ya existente de `shouldDropEvent` (un `if` partido en una línea). Sin cambio de comportamiento.

## Decisiones tomadas

- «Una vez por apertura» se entiende como una vez por arranque del proceso de la app (candado en memoria), no por cada entrada a la pestaña Mi Templo; se suelta al cerrar sesión (otro alumno en el mismo teléfono sí manda el suyo). Un alumno que se cierra y reabre la app manda otro `reached_home` (el servidor tiene topes y la consulta diaria solo busca «los que no tienen ninguno»).
- Si el perfil llega viejo y se refresca después, el watch espera: manda cuando `profileStale` pasa a `false`.
- `primer_mes=si` exige sesión: sin perfil queda `no` aunque la tarjeta del alumno anterior siga en memoria (el logout igual la limpia).
- No se probó el watch de `MiTemplo.vue` montando la página (no hay `@vue/test-utils`): la prueba es de fuente más la decisión pura. Hueco honesto: un error de cableado que conserve esas líneas no se vería hasta el UAT.

## Para Franco (UAT)

- En staging, con un alumno del camino nuevo: abrir la app, llegar a Mi Templo y verificar que en la tabla de eventos del camino aparece un `reached_home` sin `step`. Provocar un error y filtrar en Sentry por `primer_mes:si` / `camino:nuevo`, y mirar que el usuario sea solo el id.
- Sin DSN local no se pudo mandar un evento de prueba a Sentry.
- La versión se filtra como `app_version`, no como `release`. Si se quiere `release`, requiere una versión de build y va en otro cambio.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. La superficie nueva (id de usuario a Sentry, evento a la API con identidad del token) está en el modelo de amenazas del plan.

## Self-Check: PASSED

Archivos creados presentes, commits `a4554ee05` y `a09b40155` en el log, árbol limpio salvo este SUMMARY.
