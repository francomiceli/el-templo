---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 15
subsystem: app-datos
tags: [camino, store, api, eventos, fail-open]
requirements: [REQ-04, REQ-06, REQ-17]
key-files:
  created:
    - el-templo-app/src/modules/camino/camino-api.ts
    - el-templo-app/src/modules/camino/camino-events.ts
    - el-templo-app/src/stores/useCaminoStore.ts
    - el-templo-app/src/stores/__tests__/camino-store.test.ts
    - el-templo-app/src/modules/camino/__tests__/camino-events.test.ts
  modified:
    - el-templo-app/src/types/camino.ts
completed: 2026-12-16
---

# Fase 228 Plan 15: store, llamadas y cola de eventos de Tu camino (app)

La capa de datos de la app para el camino nuevo. Nada se engancha todavía a la entrada (eso es de 228-16 y 228-17): no se tocó guard, router, `boot/auth.ts`, `boot/axios.ts` ni `LoginPage.vue`.

## Commits

- `e5ee608c4` feat(228-15): tipos espejo y llamadas con tope de Tu camino
- `ce0700c3e` feat(228-15): useCaminoStore que falla abierto
- `1ca54d51a` feat(228-15): cola de eventos de Tu camino de mejor esfuerzo
- `67e012a31` chore(228-15): comentarios sin nombrar localStorage (los criterios piden `grep -c localStorage` = 0 y los docblocks lo nombraban)

## Qué se hizo

- `types/camino.ts`: espejo de la API sumado a lo de 228-10 (`CaminoMode`, `CaminoCardKind`, `CaminoStepStatus`, `CaminoStepView`, `CaminoState`, `CaminoAuthInfo`, `CaminoEventKind`, `CaminoEventInput`, `CaminoCompleteBody`). `CaminoGoal`, `CaminoPainPoint` y `CaminoStepNumber` ya existían: no se duplicaron.
- `camino-api.ts`: `fetchCaminoState`, `postCaminoComplete`, `postCaminoSkip`, `postCaminoSplashShown`, `postCaminoEvents`, cada una con `withTimeout` (8 s; eventos 5 s). Propagan el error. Cuerpos sin `userId` ni `tenantId`. Además exporta `isCaminoState(value)` (chequeo de forma).
- `useCaminoStore`: `state`, `loaded`, `lastLoadOk`, `loading`, `load`, `completeStep`, `skipStep`, `markSplashShown`, `reset`, `cleanup`. Ninguna función lanza; `generation` y `mutationEpoch` como El comienzo. Sin `localStorage`.
- `camino-events.ts`: `trackCaminoEvent` (devuelve `void`), `flushCaminoEvents` (nunca rechaza), `resetCaminoEvents`, y las constantes `CAMINO_EVENTS_MAX_QUEUE` 50, `_BATCH` 20, `_FLUSH_AT` 10, `_DELAY_MS` 2000. Un solo envío en vuelo a la vez; un lote que falla se descarta sin reintento.

## Verificación (todo en primer plano)

- `vitest run src/stores/__tests__/camino-store.test.ts`: 62 de 62.
- `vitest run src/modules/camino/__tests__/camino-events.test.ts`: 24 de 24.
- `test/puertas-de-entrada.test.ts` (P) 44, `-arranque` (R) 23, `-deep-link` (D) 15: 82 de 82, sin tocar.
- Suite entera de la app: 282 archivos, 6480 de 6480 (antes del último commit de comentarios; después se volvieron a correr los dos archivos nuevos: 86 de 86).
- `prettier --check` y `eslint` sobre los 6 archivos: limpios.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.
- Acceptance: `withTimeout(` = 5, `localStorage` = 0 en store y eventos, `throw` en el store = 0, 34 `it`/`it.each` en el test del store, `F5:`/`F6:`/`F7:`/`F8:` presentes.

## Mutaciones (de a una, revertidas; árbol limpio al final)

1. Sacar el tope de 50 de la cola: cae el caso de 70 eventos con red colgada.
2. El `catch` del envío relanza: cae «F7: si un lote falla, los que esperaban atrás se mandan».
3. Lote de 50 en vez de 20: cae el mismo caso de 70 eventos.
4. Tope de eventos a 9000 ms: cae el test de los 5000 ms.
5. Sacar el chequeo de `generation` en las escrituras: cae «reset() durante una escritura en vuelo».
6. Sacar el chequeo de `mutationEpoch` en `load`: cae «un load() anterior a la escritura no la pisa».
7. Una escritura fallida devuelve `true`: caen los 12 casos F6.
8. `isCaminoState` siempre verdadero: caen los casos de forma inesperada (load y completeStep).
9. El `catch` de `load` no deja `lastLoadOk = false`: caen los casos F8.
10. Sacar `generation++` de `reset()`: caen los 3 casos de reset en vuelo.
11. Temporizador de la cola que se rearma en cada evento: SOBREVIVIÓ a la primera tanda de tests; se agregaron dos casos (temporizador único; temporizador viejo tras el cierre de sesión) y ahora cae.
12. `resetCaminoEvents` sin cancelar el temporizador: caen 3 casos.

## Desvíos y decisiones tomadas

- **Lotes de 25 eventos seguidos: 10 y 15, no 10, 10 y 5.** El plan lo daba como 10/10/5; eso solo ocurre si cada disparo de 10 abre su propio pedido en paralelo. Se eligió un solo envío en vuelo a la vez (más seguro con la red colgada y con T-228-15-02: nunca se multiplican pedidos). Se cumple lo que importa: ningún POST pasa de 20, salen los 25 en orden. El test lo afirma así.
- **Respuesta con forma inesperada = falla.** Un 2xx con `null`, HTML de un proxy, `{}`, `steps` que no es lista o `mode` desconocido se trata como falla: `load` deja `state` null y `lastLoadOk` false; `completeStep`/`skipStep` resuelven `false` y no tocan el estado; `markSplashShown` no cambia nada. Es la opción conservadora de «forma inesperada se traga»; costo: si el servidor guardó pero contestó raro, el reproductor ve `false` (228-17 debe seguir de largo igual, es fail-open).
- Una respuesta de escritura que llega bien también deja `loaded = true` y `lastLoadOk = true` (en El comienzo no): así un `load()` descartado por `mutationEpoch` no deja `state` con valor y `loaded` en false.
- `CaminoCompleteBody` quedó definido en `types/camino.ts` (como pedía el plan) y 228-12 ya lo exporta desde `player.ts` con la misma forma: dos declaraciones idénticas. No se tocó `player.ts` (fuera de `files_modified`); queda para limpiar con un `import type` cuando algún plan toque `player.ts`.
- Nombres del outline sin diferencias con el código de la API (`CaminoState` 10 campos, `CaminoAuthInfo`, eventos). De 228-07/08: la clave `camino` viene en la raíz de `/auth/me` y dentro de `user` en login y canje; si falta, modo viejo (lo usa 228-16, no este plan).
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.
- `appVersion` si `getAppVersion()` falla: el evento sale sin ese campo (en vez de descartarse).

## Textos [BORRADOR]

Ninguno: el plan no tiene textos para el alumno.

## Para Franco / el orquestador

- Nada pendiente de Franco.
- Para 228-16 y 228-17: el logout tiene que llamar `useCaminoStore().reset()` y `resetCaminoEvents()` (nadie los llama todavía). `markSplashShown` no guarda marca local.
- Para 228-29: nombres de los casos `F5:` (3 + 1), `F6:` (completeStep ×6 causas + ×5 formas, skipStep ×6, tope), `F7:` (×5 causas + 2), `F8:` (load ×6 causas + tope + ×5 formas + recuperación).

## Self-Check: PASSED
