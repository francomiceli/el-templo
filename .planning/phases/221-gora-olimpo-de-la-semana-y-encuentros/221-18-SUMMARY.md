---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 18
subsystem: app
tags: [olimpo, lista, carteles, panel]
requires: [221-14, 221-16, 221-17]
provides: [OlimpoBoard, OlimpoGate, OlimpoPanel]
key-files:
  created:
    - el-templo-app/src/modules/agora/components/OlimpoBoard.vue
    - el-templo-app/src/modules/agora/components/OlimpoGate.vue
    - el-templo-app/src/modules/agora/components/OlimpoPanel.vue
    - el-templo-app/src/modules/agora/components/__tests__/olimpo-panel-source.test.ts
  modified:
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/utils/olimpo-view.ts
    - el-templo-app/src/utils/__tests__/olimpo-view.test.ts
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
    - el-templo-app/src/modules/agora/components/__tests__/agora-encuentros-source.test.ts
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 18: El Olimpo en pantalla Summary

La lista del Olimpo (filas con aria propio, línea del corte, fila propia fuera de la lista, esqueleto, error y vacío), los tres carteles y el panel que los conecta al store y se monta en Ágora entre los encuentros y los pasados. La pantalla solo dibuja lo que manda el servidor.

## Commits

- `08444e6a5` feat(221-18): lista del Olimpo, fila propia y carteles
- `5b0472264` feat(221-18): el Olimpo en Ágora

## Resultados exactos

- Task 1: `olimpo-panel-source.test.ts` (parte de Board y Gate, 13 casos), `olimpo-view.test.ts` y `agora-copy.test.ts` verdes (130 tests entre los tres).
- Task 2: `src/modules/agora` + `agora-copy.test.ts` + `olimpo-view.test.ts`: 6 archivos, 222 tests verdes (incluye `agora-module.test.ts` y el caso de orden de `agora-encuentros-source.test.ts`).
- Suite completa de la app (`--exclude test/level-display.test.ts`): 171 archivos, 3203 tests, todo verde.
- `vue-tsc`: salida idéntica a la de antes del plan y a la línea de base (20 errores, 11 pares; ninguna línea de `agora`/`Olimpo`), corrido después de cada tarea.
- SCSS (`220-scss-check.cjs`): `OK` en `OlimpoBoard`, `OlimpoGate`, `OlimpoPanel` y `AgoraPage`. eslint de `src/modules/agora`, `src/constants` y `olimpo-view.ts`: 0. prettier `--check`: limpio.
- Grep del plan: `<ol`, `q-toggle`, `useAgoraStore` en Board y Gate: 0.

## Mutaciones (copia al scratchpad y `cmp`)

- (a) cerrar el `<ul>` después de la fila propia -> mordió: falla "la fila propia es un <p> con su aria, fuera de la lista y solo con me". Restaurado.
- (b) línea del corte sin `v-if="cutLine"` -> mordió: falla "la línea del corte va una sola vez y solo si hay cutLine". Restaurado.
- (c) sacar el `v-else` que separa el cartel de los controles -> mordió: falla "el cartel y los controles están en ramas distintas del mismo v-if". Restaurado.
- (d) `onTable` llama `loadOlimpo()` sin argumentos -> mordió: falla "cada manejador pide solo la parte que cambió". Restaurado.

## Desviaciones

1. **Prop `empty` de `OlimpoBoard` suma `linkText`** (`{ title, body, link, linkText }`): el plan la definía sin el texto del enlace, que depende del tipo de período; `olimpoEmptyView` lo devuelve como `linkText`.
2. `OlimpoBoard` recibe del panel un objeto `boardProps` (`v-bind`), porque se usa en dos ramas (carga/error inicial y panel con controles).
3. Handlers del panel: `onTable(key)` / `onScope(key)` llaman `loadOlimpo({ table: key })` / `{ scope: key }` (el parámetro no puede llamarse igual que la computed `table`).
4. La fila propia es un `<p>` con `aria-label` (como pide el UI-SPEC) pero su contenido visible NO va con `aria-hidden` (a diferencia de las filas de la lista): los lectores que ignoran el `aria-label` de un párrafo igual leen el contenido. Para el UAT con lector de pantalla.
5. Un `<p role="status">` con el anuncio se dibuja solo con lista o vacío ya cargados (no hay anuncio mientras carga).
6. `AgoraPage.vue` suma `const olimpoPanel = ref(...)` con `ref="olimpoPanel"` (lo usará el plan 20); no se leyó el consentimiento: el Olimpo se pide al montar como manda el plan (la compuerta de consentimiento es del plan 19 para "marcar visto").

## Para el orquestador (planes 19 y 20)

- `OlimpoPanel.vue` (sin props ni eventos): habla con `useAgoraStore`, `useUserStore` y el router. Expone `focusTitle()` (`defineExpose`). Título `<h2 id="agora-olimpo" tabindex="-1">`. Al montar: `store.resetOlimpo()` y `store.loadOlimpo()`. Carga por cambio: `loadOlimpo({ period })`, `{ table: key }`, `{ scope: key }`; "Ver la semana/mes pasado": `loadOlimpo({ period: 'pasada' })`; Reintentar: `loadOlimpo()`. Cartel: `/profile#comunidad` o ruta `planes`.
- Para el plan 20 (query `?semana=pasada&sedes=todas`): se puede llamar `store.loadOlimpo({ table: AGORA_NOTICE_TABLE, period: 'pasada', scope: 'todas' })` DESPUÉS de que el panel monte (el panel hace `resetOlimpo()` al montar, así que la carga del deep link tiene que ir después) y luego `olimpoPanel.value?.focusTitle()` desde `AgoraPage.vue`.
- `OlimpoBoard.vue`: props `state`, `rows`, `cutLine`, `me`, `mePhoto`, `listLabel`, `empty`, `skeletonRows`; eventos `retry`, `see-last-week`.
- `OlimpoGate.vue`: prop `view: OlimpoGateView`; evento `go('perfil' | 'planes')`.
- `olimpo-view.ts` suma `olimpoGateView`, `olimpoEmptyView`, `boardAnnounceText` (y tipos `OlimpoGateView`, `OlimpoGateAction`, `OlimpoEmptyView`). `agora-copy.ts` suma `olimpoTitle`, `olimpoLoading`, `olimpoLoadError`, `emptyBody`, `emptyPeriodTitle`, `seeLastPeriod`, `emptyLastPeriod`, `periodAnnounce`, `boardAnnounce`, `OLIMPO_GATE_COPY`.
- Plan 19: `store.reset()` al cerrar sesión sigue pendiente (T-221-55). El panel ya llama `resetOlimpo()` al montar.

## Para el UAT (teléfono a 320, 360 y 390 px)

1. **Entrar a Ágora:** debajo de los encuentros, "Olimpo" (22/700), luego "Esta semana" con sus fechas, el control de tablas, las sedes, la línea de la regla con la "i" y la lista. La sede del alumno queda elegida. Al cambiar de pestaña y volver, arranca otra vez en "Esta semana" y la primera tabla.
2. **Tres tablas:** el control se desliza; a 360 asoma el tercer botón unos 60 px (unos 20 a 320). Elegir "Aura del mes": el selector pasa a "Este mes" con "diciembre de 2026", flechas por mes y la regla termina con "Se reinicia el día 1 de cada mes."
3. **Lista:** filas de 56 px, puesto de 40 (el 1.º en terracota y más grande, el número repetido de un empate en gris), foto de 40 o iniciales, nombre en un renglón con "…" y Aura con la chispa dorada. Sin línea entre empatados. Ejemplo de empates de la Pantalla 3 ("y 15 más con 2 de Aura" una sola vez y la fila propia "9.º Vos · con 16 más" al final con filete terracota).
4. **Fila propia en cada caso:** fuera de los 10 ("34.º"), dentro (además de su fila resaltada), empatado, sin Aura ("— Vos · sin Aura todavía" / "sin Aura esa semana" / "ese mes"), mirando otra sede ("Tu Aura suma en Mario Bravo."), y que no exista para el equipo.
5. **Lunes vacío:** cuadro punteado "Esta semana todavía no hay nadie", enlace "Ver la semana pasada" de 44 px de alto que cambia el período, y debajo la fila propia sola. "Semana pasada" vacía: "La semana pasada no hubo nadie en esta tabla." sin enlace.
6. **Cargando y error:** al entrar, barras quietas de 44, 52 y 36 y 10 filas de esqueleto sin animación; al cambiar de tabla, tantas filas como la lista anterior (mínimo 3); con la red cortada, "No pudimos cargar el Olimpo." y "Reintentar" con los controles vivos.
7. **Carteles:** cuenta que no participa (cartel con "Ir a mi Perfil" que lleva a `#comunidad`, sin la frase "quienes eligieron aparecer"), menor de 18 (sin botón) y sin plan ("Ver planes"). Con cartel, no se ven los controles.
8. **Lector de pantalla:** la lista se anuncia como "Aura de la semana, Mario Bravo, esta semana", cada fila como "Puesto 2, compartido: Sofía R., 40 de Aura", el corte como "y 14 más con 2 de Aura", la fila propia como "Tu puesto: 14, compartido con 1 más, 15 de Aura", y al llegar una lista nueva se oye el anuncio de la combinación. Nunca la palabra "ranking".
9. **Tercera tabla de prueba:** con una cuarta tabla en la API el control sigue deslizándose sin tocar la pantalla.

## Self-Check: PASSED

- Existen los 4 archivos nuevos y los 6 modificados; commits `08444e6a5` y `5b0472264` en `feat/comunidad-2-app`.
- Mutaciones restauradas con `cmp`; `git status --short` limpio antes de este documento.
