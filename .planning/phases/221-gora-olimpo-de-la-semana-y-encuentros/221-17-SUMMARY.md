---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 17
subsystem: app
tags: [olimpo, controles, accesibilidad, teclado]
requires: [221-14, 221-16, 221-22]
provides: [OlimpoPeriodBar, OlimpoTables, OlimpoScopes, OlimpoRuleTip]
key-files:
  created:
    - el-templo-app/src/modules/agora/components/OlimpoPeriodBar.vue
    - el-templo-app/src/modules/agora/components/OlimpoTables.vue
    - el-templo-app/src/modules/agora/components/OlimpoScopes.vue
    - el-templo-app/src/modules/agora/components/OlimpoRuleTip.vue
    - el-templo-app/src/modules/agora/components/__tests__/olimpo-controls-source.test.ts
  modified:
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 17: Controles del Olimpo Summary

Cuatro controles presentacionales del Olimpo (período semana/mes, tablas que se deslizan, sedes y regla en un globo propio con `role="status"`), con teclado por `rovingIndex`, sin medir el layout ni animar, y su test de fuente.

## Commits

- `b52152824` feat(221-17): selector de período, control de tablas y sedes del Olimpo
- `347fdea9b` feat(221-17): la regla del Olimpo en un tooltip que se alcanza con teclado y lector de pantalla

## Resultados exactos

- `olimpo-controls-source.test.ts`: 34 tests verdes (23 al cerrar la Task 1, 34 con el tooltip). `agora-copy.test.ts`: 43 verdes (suma `tablesAria`, `scopesAria`, `ruleButtonAria`, `ruleLead`; el caso "toda clave se usa" pasa).
- Suite completa de la app (`--exclude test/level-display.test.ts`): 170 archivos, 3155 tests, todo verde.
- `vue-tsc`: 20 errores en 11 pares, la misma lista de "Pares de la app" de la línea de base (ninguna línea de `agora`/`Olimpo`). Se corrió después de cada tarea.
- SCSS (`220-scss-check.cjs`): `OK` en los cuatro `.vue`. eslint de `src/modules/agora/components` y `src/constants`: 0. prettier `--check`: limpio.
- Grep del plan (nombres de tabla, "Todas las sedes", `q-tooltip`, `q-btn-toggle` en los tres controles y `q-tooltip` en el tooltip): 0.

## Mutaciones (copia al scratchpad y `cmp` tras restaurar)

- (a) `OlimpoTables.vue`: se escribió "Aura de la semana" a mano en la plantilla -> mordió: falla "los botones salen de la lista y ningún nombre de tabla está escrito". Restaurado.
- (b) `OlimpoRuleTip.vue`: `v-if="open"` en la raíz del globo -> mordió: falla "el globo es un status SIEMPRE en la plantilla". El primer intento no aplicó (prettier parte la etiqueta en varias líneas y el `sed` no encontró el texto); se rehizo editando la línea del `role="status"`. Restaurado.
- (c) `OlimpoRuleTip.vue`: borrado el `removeEventListener('keydown')` -> mordió: falla "Escape y toque afuera, con un removeEventListener por cada addEventListener". Restaurado.

## Desviaciones

1. **Orden del test.** El plan decía que los casos de `OlimpoRuleTip.vue` quedarían rojos hasta la Task 2. Como el test lee los cuatro `.vue` al cargar, un archivo faltante rompe todo el archivo: la Task 1 lo escribió solo con los tres controles y la Task 2 sumó el cuarto (constante `TIP`, su `describe` y su entrada en el recorrido común). Resultado final idéntico al del plan.
2. El test comparte tres casos entre los cuatro componentes (sin medir ni animar, sin store/API/`q-tooltip`/`v-html` y foco visible sin azul) para cubrir T-221-64 y T-221-65 en todos.
3. Mutación (b) re-hecha (ver arriba). Sin otras desviaciones; `useId()` existe (Vue 3.5.27).

## Para el orquestador (plan 18, props y eventos exactos)

Carpeta `el-templo-app/src/modules/agora/components/`:

- `OlimpoPeriodBar.vue`: props `kind: OlimpoPeriodKind`, `periods: OlimpoPeriod[] | null`, `selected: OlimpoPeriodKey`; evento `select(key: OlimpoPeriodKey)`.
- `OlimpoTables.vue`: props `tables: OlimpoTable[]`, `selected: string`, `panelId: string`; evento `select(key: string)`. Cada botón tiene `id="olimpo-tab-<clave>"`: el bloque de abajo (`role="tabpanel"`, `id` = el `panelId` que se pasa) lleva `aria-labelledby="olimpo-tab-<tabla elegida>"`. Con 1 tabla no se dibuja; con 3 o más corre en modo scroll (clase `olimpo-tables--scroll`).
- `OlimpoScopes.vue`: props `scopes: OlimpoScope[]`, `selected: string`; evento `select(key: string)`. No se dibuja con menos de 2 opciones. Ids `olimpo-scope-<clave>`.
- `OlimpoRuleTip.vue`: props `blurb: string`, `rule: string`, `periodKind: OlimpoPeriodKind`, `tableName?: string | null` (con una sola tabla), `closeKey: string` (la página pasa `olimpoComboKey(selection)`); sin eventos.
- Textos nuevos: `AGORA_COPY.tablesAria`, `scopesAria`, `ruleButtonAria`, `ruleLead`.
- Para el panel: el período elegido se conserva al cambiar de tabla, pero el `kind` y `periods` salen de la tabla elegida (`olimpoPeriods[selection.table]`).

## Para el UAT (teléfono a 320, 360 y 390 px)

1. **Control de tablas:** con las tres tablas se desliza siempre; a 360 asoma el tercer botón unos 60 px (unos 20 a 320). No se achican nombres. El elegido tiene aro marrón además del fondo blanco. Elegir el tercero lo trae a la vista.
2. **Selector de período:** flechas de 44x44; "Esta semana" con "30 de noviembre al 6 de diciembre"; con la tabla mensual "Este mes" y "diciembre de 2026"; la flecha sin destino se ve gris y no responde.
3. **Sedes:** botones de 36 px con área de toque de 44; elegida oscura con texto crema; con sede propia, queda a la vista al entrar; sin barra de scroll.
4. **Regla:** tocar la "i" abre el globo oscuro debajo de la línea, pegado a la derecha, con el piquito debajo del ícono; no se corta a 320; tocar de nuevo, tocar afuera, Escape (teclado externo) y cambiar de tabla, sede o período lo cierran.
5. **Teclado (escritorio):** Tab entra a un solo botón de cada control; flechas izquierda/derecha, Inicio y Fin mueven y eligen; foco visible con aro terracota.
6. **Lector de pantalla:** al abrir la regla se lee "Cómo se arma." y las cuatro frases; el botón dice "Cómo se arma esta tabla, expandido/contraído"; el centro del selector anuncia el cambio; el grupo dice "Semana del Olimpo" o "Mes del Olimpo".
7. **iOS:** en Safari el botón no recibe foco al tocarlo; el cierre por toque afuera usa `pointerdown`, no el foco.

## Self-Check: PASSED

- Existen los 5 archivos nuevos y 2 modificados; commits `b52152824` y `347fdea9b` en `feat/comunidad-2-app`.
- Mutaciones restauradas con `cmp`. `git status --short` limpio antes de este documento.
