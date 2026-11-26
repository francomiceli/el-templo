---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 11
subsystem: app-alumnos
tags: [comunidad, visibilidad, perfil, olimpo, agora, pinia, vue]
requires: ["218-05"]
provides:
  - "util puro communitySwitchRows / communitySwitchNotice / landingSwitchKey con los textos de la decisión 12"
  - "Perfil con tres interruptores (general, quiénes van, Olimpo) que habla con el contrato nuevo del PUT"
affects: [219, 220, 221]
tech-stack:
  added: []
  patterns: ["util puro sin Vue + test", "estado final siempre desde la respuesta del servidor"]
key-files:
  created:
    - el-templo-app/src/utils/community-switches.ts
    - el-templo-app/src/utils/__tests__/community-switches.test.ts
  modified:
    - el-templo-app/src/types/community.ts
    - el-templo-app/src/composables/useCommunityApi.ts
    - el-templo-app/src/stores/useUserStore.ts
    - el-templo-app/src/pages/ProfilePage.vue
decisions:
  - "Si la API vieja no manda los campos nuevos, la sección Ágora no ofrece interruptores (switchRows vacío)"
metrics:
  tasks: 2
  files: 6
requirements: [VIS-01, VIS-02]
---

# Fase 218 Plan 11: Perfil con tres interruptores Summary

El Perfil de la app de alumnos muestra la sección "Ágora" con los interruptores "Mostrarme a mis compañeros", "Aparecer en quiénes van" y "Aparecer en el Olimpo", con la lógica de D-02 (general apagado: las dos partes apagadas y deshabilitadas) y reversión si el servidor no guarda.

## Qué se hizo

- **Tarea 1** (`fe01ff263`): `src/utils/community-switches.ts` con los textos exactos de la decisión 12, `communitySwitchRows` (null si falta algún campo de la API; general apagado o menor deshabilitan y apagan), `communitySwitchNotice` y `landingSwitchKey`. Test con 13 `it` (RED confirmado antes: el módulo no existía; GREEN 13/13).
- **Tarea 2** (`0f2d88846`):
  - `types/community.ts`: `CommunityVisibilityResponse` (seis campos) y `CommunityVisibilityChange`.
  - `useCommunityApi.setVisibility(change)` manda solo el interruptor tocado y devuelve la respuesta completa. Nunca se manda `visible` (daría 400).
  - `useUserStore`: cuatro campos nuevos en el perfil y `setCommunitySwitches` (copia solo las claves definidas) en lugar de `setCommunityVisible`.
  - `ProfilePage.vue`: título `COMMUNITY_SECTION_TITLE` ("Ágora"), `v-for` sobre `switchRows` con la misma estructura de fila de antes, `onSwitchChange` (optimista solo del campo tocado, luego `setCommunitySwitches(respuesta)`, aviso positivo; si falla restaura la copia de los 5 campos, `log.error` y "No pudimos guardar el cambio. Probá de nuevo."). `showCommunity` ahora mira `communityGeneral`. El aterrizaje de `#comunidad` enfoca y resalta el interruptor de `landingSwitchKey` (quiénes van, o el general si está apagado) con un `Map` de elementos por clave.

## Criterios de aceptación (evidencia)

- Test del util: 13 passed (mínimo pedido: 9). `grep -c` de las tres funciones exportadas = 3; texto del menor = 1; "ranking" en util y en ProfilePage = 0.
- `grep -rn "setCommunityVisible\|VISIBILITY_CAPTION" el-templo-app/src`: vacío. `onVisibilityChange` queda solo en MainLayout, NovedadesCard, SponsorsCarousel y MiTemploHeader (son otros handlers de `visibilitychange` del documento, sin relación; el criterio literal del plan los atrapa por nombre).
- `id="comunidad"` en ProfilePage: 1. Los 4 campos `community*?: boolean` en el store: 4.
- Enlaces `hash: '#comunidad'` intactos: AttendeesSheet.vue L356 y L362, TodayCard.vue L187. Esos dos archivos no se tocaron.
- vue-tsc de la app: 20 errores, los mismos 20 de la línea de base por archivo y código, ninguno en los 6 archivos del plan (hubo 2 errores propios en el test, TS2677/TS2339 por un type guard de `filter`; corregidos con `flatMap` antes del commit de la tarea 2).
- ESLint sobre los 6 archivos: 0 errores. Prettier aplicado.

## Desvíos respecto del plan

- El criterio `grep -rn "onVisibilityChange" el-templo-app/src` vacío del plan no se cumple a la letra por los 4 archivos ajenos arriba mencionados (nombre coincidente, otra función). Lo borrado es el `onVisibilityChange` de ProfilePage. No es un desvío de comportamiento.
- El fix del test (`flatMap`) se commiteó junto con la tarea 2 y no en la tarea 1.

## Decisiones propias

- Con una API vieja sin los campos nuevos, `switchRows` queda vacío y no se muestran interruptores (la sección sigue por la foto o el Aura). Es lo más conservador: no se ofrece lo que el servidor no soporta.
- `onSwitchChange` sale sin hacer nada si la fila está deshabilitada o el valor no cambia, además del bloqueo del toggle (`disable`).

## Para el UAT de Franco (con la app contra la API de esta rama)

1. Perfil → sección "Ágora" con tres interruptores y los textos de la decisión 12.
2. Apagar "Mostrarme a mis compañeros": las dos de abajo quedan apagadas y deshabilitadas; aviso "Listo, ya no aparecés en ninguna lista."
3. Prenderlo: vuelven las partes como el servidor las devuelve (alumno que nunca eligió: las dos prendidas).
4. Apagar solo "Aparecer en el Olimpo" y ver el aviso; recargar el Perfil y confirmar que sigue apagado.
5. Cuenta de menor de 18: Olimpo apagado y deshabilitado con "El Olimpo es para mayores de 18."
6. Cortar la red y tocar un interruptor: vuelve a como estaba y sale "No pudimos guardar el cambio. Probá de nuevo."
7. Desde la lista de una clase, "Ocultarme": baja a Ágora y resalta "Aparecer en quiénes van" (o el general si está apagado).
8. La fila de la foto y la de "Tu Aura" siguen igual.

## Lecciones

- vue-tsc rechaza un `filter` con type guard sobre `Object.values` de un módulo que mezcla funciones y strings (TS2677): usar `flatMap`.
- vue-tsc también revisa los tests de la app: correrlo después de escribir tests, no solo después del código.
- El nombre `onVisibilityChange` existe en 4 archivos más de la app (eventos `visibilitychange`): un grep global por ese nombre nunca va a quedar vacío.

## Self-Check: PASSED

Archivos creados y commits (`fe01ff263`, `0f2d88846`) verificados; `git status --short` limpio antes de este documento.
