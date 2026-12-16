---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 16
subsystem: app-entrada
tags: [guard, router, axios, camino, capacidad, fail-open]
requirements: [REQ-01, REQ-06, REQ-08]
key-files:
  created:
    - el-templo-app/src/modules/camino/entry.ts
    - el-templo-app/src/modules/camino/splash-mark.ts
    - el-templo-app/src/modules/camino/capability.ts
    - el-templo-app/src/modules/camino/__tests__/entry.test.ts
    - el-templo-app/src/modules/camino/__tests__/capability.test.ts
    - el-templo-app/src/modules/camino/__tests__/capability-interceptor.test.ts
    - el-templo-app/src/modules/camino/__tests__/capability-interceptor-falla.test.ts
    - el-templo-app/src/modules/camino/__tests__/router-onerror-source.test.ts
    - el-templo-app/test/camino/camino-puertas.test.ts
  modified:
    - el-templo-app/src/router/guards.ts
    - el-templo-app/src/router/index.ts
    - el-templo-app/src/boot/axios.ts
    - el-templo-app/src/stores/useUserStore.ts
    - el-templo-app/src/stores/useAuthStore.ts
    - el-templo-app/src/composables/useMagicLink.ts
completed: 2026-12-16
---

# Fase 228 Plan 16: decisión de entrada, guard y capacidad camino=2 (app)

El guard decide con el modo de entrada (`nuevo` / `viejo` / `desconocido`) y nunca manda a un alumno al cuestionario viejo por un dato que falta del camino nuevo. La app pide `camino=2` solo en `/auth/me`, login y canje. No se tocaron `LoginPage.vue`, `boot/auth.ts`, `MainLayout.vue` ni ninguno de los archivos de caracterización.

## Commits

- `95feafb64` feat(228-16): decisión de entrada, marca local del splash y capacidad camino=2 (puras)
- `8ebd54f1e` feat(228-16): el guard decide con el modo de entrada y nunca manda al cuestionario por un dato que falta
- `c1d58ed7b` feat(228-16): camino=2 en perfil, login y canje; el perfil guarda el camino y el registro lo pide
- `e1ae0df1b` feat(228-16): tabla antes/después de cada puerta de entrada (camino-puertas.test.ts)
- (commit de `capability-interceptor-falla.test.ts`) test(228-16): una falla de la capacidad no rompe el pedido
- `bea6236b4` fix(228-16): un camino roto en el login no queda en el perfil

## Qué se hizo

- `entry.ts` (puro, sin Vue/Pinia/router): `readCaminoAuthInfo` (forma exacta o `undefined`), `resolveCaminoEntryMode`, `shouldOfferCaminoSplash`, `isCaminoEntryNavigation`, `resolveCaminoGuardFields`, `caminoNavigationFallback`. Perfil null, sin `camino`, con forma rara o `profileStale` = `desconocido` (A15: el stale gana aunque traiga `camino`).
- `splash-mark.ts`: clave `camino.splashShown.<userId>`, storage inyectable, runtime con `guarded()` que nunca lanza.
- `capability.ts`: `isCaminoCapabilityTarget` (URL y método exactos), `applyCaminoCapability` (pura), `readCapabilityInfoWithin` (tope 1500 ms; vence o falla → `null` → el pedido sale con solo `camino=2`).
- `guards.ts`: `caminoMode?` y `caminoSplash?` opcionales. (a) con sesión, destino `onboarding` y modo `nuevo` o `desconocido` → `home` (REQ-08; cubre el `router.push({ name: 'onboarding' })` de `LoginPage.vue:213` sin tocarla); (b) la regla del cuestionario solo corre con modo `undefined` o `viejo`; (c) después del Desafío, `caminoSplash === true` hacia Mi Templo/home → `camino-splash`.
- `router/index.ts`: el `beforeEach` calcula y pasa SIEMPRE los dos campos; `Router.onError` ante una ruta `camino-splash`/`camino-ping-pong` escribe la marca local y va a `/mi-templo` ANTES de la recarga de chunks (sin bucle).
- `boot/axios.ts`: el interceptor de pedidos suma la capacidad solo a las tres URL, dentro de `try/catch`.
- `useUserStore`: `UserProfile.camino?`. `useAuthStore.login`: lee `camino` de `user` o de la raíz, lo valida y arma el perfil con él o con `undefined`. `useAuthStore.register`: `await userStore.refreshProfile()` al final. `useMagicLink`: el perfil armado suma `camino` validado.

## Resultados reales (todo en primer plano)

- `entry.test.ts` 81, `capability.test.ts` 31, `capability-interceptor.test.ts` 14, `capability-interceptor-falla.test.ts` 2, `router-onerror-source.test.ts` 7, `test/camino/camino-puertas.test.ts` 80: todos pasan (215 tests nuevos).
- Caracterización, sin tocar una línea (`git diff c3b0eb641..HEAD` vacío sobre ellos, sobre `useMagicLink.test.ts`, `LoginPage.vue` y `boot/auth.ts`): P `puertas-de-entrada` 44/44, R `-arranque` 23/23, D `-deep-link` 15/15, `router-guard` 22/22, `useMagicLink` 12/12, `src/boot/__tests__/auth.test.ts` 13/13. (`test/auth.test.ts` no existe.)
- Suite entera de la app: 288 archivos, 6695 de 6695 (antes 6480; +215).
- `eslint` sobre los archivos tocados: 0 errores; 1 aviso previo ajeno (`Capacitor` sin usar en `boot/axios.ts:4`, ya estaba en HEAD). `prettier --check`: limpio.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.
- No se corrieron recorridos con navegador (son de 228-18).

## Qué hace el guard con un alumno nuevo sin marca vieja

| Modo | A dónde va |
|---|---|
| `nuevo` | Mi Templo; con splash solo si entra (arranque, login, registro, invitación, cuestionario), el servidor lo ofreció, la marca local no existe, el perfil es fresco y la ruta `camino-splash` existe. `onboarding` → home |
| `viejo` | cuestionario, como hoy |
| `desconocido` (perfil null, stale, sin `camino` o con forma rara; API vieja) | Mi Templo, sin splash. `onboarding` → home |

## Mutaciones (de a una, revertidas; árbol limpio al final)

Cada una cayó en rojo salvo la indicada:

1. Regla del cuestionario ignora el modo (REQ-01/F1): 44 rojos.
2. Perfil stale decide con su `camino` (A15): 4 rojos.
3. Se saca `onboarding` → home (REQ-08): 9 rojos.
4. Sin `camino` = `viejo` (REQ-06): 25 rojos.
5. Splash en cualquier navegación (F2): 9 rojos.
6. Splash también hacia `reservas` (deep link, F10): 3 rojos.
7. Splash sin mirar si la ruta existe (F10): 3 rojos.
8. El guard ofrece el splash hacia cualquier ruta: 1 rojo.
9. `profileFresh: true` fijo en `resolveCaminoGuardFields`: SOBREVIVE (equivalente: con perfil stale el modo ya es `desconocido`; la condición de `shouldOfferCaminoSplash` sí tiene su caso directo).
10. Capacidad con `startsWith('/auth/me')`: 4 rojos. Capacidad también en `/auth/register`: 2 rojos. Interceptor sin el predicado (toca todo): 7 rojos.
11. Sin tope para leer la versión (A17): 5 rojos. Tope de 5 s: 1 rojo. La falla de la versión se relanza: 8 rojos. `info: null` manda `appVersion`: 4 rojos.
12. El interceptor relanza la falla de `applyCaminoCapability` (R-01): 2 rojos.
13. `Router.onError`: bloque después de la recarga (2 rojos), sin escribir la marca (1), sin `return` (1).
14. Sin los campos nuevos el guard deja de ser el de hoy (`undefined` no va al cuestionario): 14 rojos, entre ellos P (`puertas-de-entrada.test.ts`); y `desconocido` va al cuestionario: 20 rojos.
15. El registro no pide `/auth/me`: 7 rojos. Login sin leer `camino`: 1. Login sin validar `camino` (SOBREVIVIÓ la primera vez: se agregó el caso «camino roto en el login» y se arregló un bug real, ver desvíos): ahora cae. Canje sin `camino`: 2.
16. Marca local sin id de usuario: 5 rojos. `guarded()` sin atrapar: 2 rojos. `readCaminoAuthInfo` sin validar booleanos: 6 rojos.

## Desvíos y decisiones tomadas

- **[Regla 1] Bug real en mi primera versión de `login`:** `setProfile(camino ? { ...userData, camino } : userData)` dejaba pasar un `camino` roto del servidor al perfil crudo (el guard igual lo trataba como `desconocido`, pero el dato sucio quedaba guardado). Ahora el perfil se arma siempre con `{ ...userData, camino }` (válido o `undefined`). Commit `bea6236b4`.
- **Nombres:** los del código de 228-15 coinciden con el plan (`CaminoAuthInfo`, `useCaminoStore`); la clave `camino` se lee de `user` primero y de la raíz después, como pidió el plan. `resolveCaminoEntryMode` y `resolveCaminoGuardFields` aceptan `{ camino?: unknown }` (más ancho que `CaminoAuthInfo`) para validar con `readCaminoAuthInfo`; `UserProfile` sigue asignable.
- **Tests de más que el plan no pedía:** `capability-interceptor.test.ts` y `capability-interceptor-falla.test.ts` usan el `api` REAL de `boot/axios.ts` con un adaptador que captura el pedido (comprueban las tres URL, el tope de 1,5 s y que una falla no rompe el pedido). `camino-puertas.test.ts` además trae un barrido de combinaciones (7 formas de `camino` × stale × marca × ruta existe × marca local × 8 destinos × 6 orígenes) que afirma «nunca bucle, nunca cuestionario con `nuevo`/`desconocido`, nunca login con sesión» y un bloque de `resolveGuardRedirect` puro con los campos nuevos.
- **Logout:** el plan NO engancha `useCaminoStore().reset()` ni `resetCaminoEvents()`; eso queda para 228-17 (rama de logout de `MainLayout.vue`, respetando `main-layout-source.test.ts:224`). No se hizo acá.
- **Registro:** `register` ahora espera `refreshProfile()` (tope 8 s, nunca lanza). Con la red caída justo después de crear la cuenta el alumno puede esperar hasta 8 s antes de navegar; si falla, el perfil queda sin `camino` y entra a Mi Templo.
- **Consecuencia deliberada del plan, para Franco:** contra una API vieja, o con el perfil stale (`profileStale`), un alumno sin la marca vieja ya NO va al cuestionario: entra a Mi Templo. Los alumnos con la marca (todos los actuales) no ven ningún cambio.
- `Router.hasRoute('camino-splash')` es falso hasta que 228-17 registre la ruta: hasta entonces nadie ve el splash (F10) y el resto funciona.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`, como en planes anteriores.
- Sin `try/catch` alrededor de `resolveCaminoGuardFields` en el `beforeEach`: las funciones son puras, `hasLocalSplashMark` nunca lanza y todo está cubierto por tests; un `catch` más sería código sin test.

## Textos [BORRADOR]

Ninguno: el plan no tiene textos para el alumno.

## Para 228-17 y para Franco

- 228-17: registrar `camino-splash` (`/bienvenida`) y `camino-ping-pong`; escribir `writeLocalSplashMark(userId)` al montar el splash; enganchar `useCaminoStore().reset()` y `resetCaminoEvents()` al logout; en arranque en frío con una notificación, el destino pendiente se consume al montar Mi Templo, así que el splash tiene que terminar SIEMPRE en Mi Templo.
- Nada pendiente de Franco en este plan.

## Self-Check: PASSED
