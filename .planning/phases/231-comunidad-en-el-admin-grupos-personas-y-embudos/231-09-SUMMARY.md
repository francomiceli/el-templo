---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 09
subsystem: admin
tags: [admin, comunidad, analiticas, quasar, vue3]
requires: ["231-06"]
provides:
  - tipos, pedidos, panel de personas y cinco secciones de Comunidad (sin montar)
metrics:
  commits: ["5a5b5c433", "802109f9a", "94dd97d61"]
  completed: 2026-12-22
---

# Phase 231 Plan 09: piezas de la pantalla nueva de Comunidad (admin)

Todo en `el-templo-admin`, sin montar (lo hace el plan 10). La pantalla actual no cambió.

## Commits

| Tarea | Commit      | Contenido                                                                                                 |
| ----- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 1     | `5a5b5c433` | tipos, pedidos, `community-format.ts`, `ComunidadPersonasPanel.vue`                                       |
| 2     | `802109f9a` | `ComunidadRatio`, `ComunidadMarca`, `ComunidadNumeroLista`, `ComunidadNucleo`, `ComunidadAUnPaso`, estilo |
| 3     | `94dd97d61` | `ComunidadPaso`, `ComunidadVuelta`, `ComunidadEmbudos`, `ComunidadCortes`, `dayMonthLabel`                |

## Firmas

```ts
// types/community-analytics.ts: calco de community-types.ts de la API + CommunityFilters {branchId?, country?: 'AR'|'ES', quincena?}
// composables/useCommunityAnalyticsApi.ts
useCommunityAnalyticsApi(): { loading, error, getNumbers(filters), getPeople(filters, listKey), cleanup() }
// utils/community-format.ts
formatCount(n), formatPct(pct: number|null) // "44 %" o "sin casos", normalizeText(s)
// utils/ymd.ts
dayMonthLabel('2026-12-11') // "11 de diciembre"; si no es fecha, devuelve el texto
```

Props y eventos (todos reciben `numbers: CommunityNumbers` y emiten `open-list` con la `listKey` como único argumento):

| Componente               | Props                                            | Eventos              |
| ------------------------ | ------------------------------------------------ | -------------------- |
| `ComunidadPersonasPanel` | `modelValue`, `listKey: string\|null`, `filters` | `update:modelValue`  |
| `ComunidadNucleo`        | `numbers`                                        | `open-list(listKey)` |
| `ComunidadAUnPaso`       | `numbers`                                        | `open-list(listKey)` |
| `ComunidadCortes`        | `numbers`                                        | `open-list(listKey)` |
| `ComunidadVuelta`        | `numbers`                                        | ninguno              |
| `ComunidadEmbudos`       | `numbers`                                        | ninguno              |
| `ComunidadRatio`         | `ratio`                                          | ninguno              |
| `ComunidadMarca`         | `mark?` o `reason?` (sin medir)                  | ninguno              |
| `ComunidadPaso`          | `value: StepValue`                               | ninguno              |
| `ComunidadNumeroLista`   | `count`, `name`                                  | `open`               |

## Controles (resultados reales)

| Control                                                                                         | Resultado                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-tsc` antes de empezar                                                                      | 54 errores                                                                                                                                                                                        |
| `vue-tsc` después de cada tarea y al final                                                      | 54 errores, 0 en archivos de Comunidad, Analíticas ni `ymd.ts`                                                                                                                                    |
| `vue-tsc` detecta errores en templates (error puesto a propósito)                               | sí: marcó 2 en `ComunidadEmbudos.vue`; restaurado con `diff`                                                                                                                                      |
| eslint sobre mis archivos                                                                       | 0 avisos                                                                                                                                                                                          |
| prettier `--check` sobre mis archivos                                                           | limpio                                                                                                                                                                                            |
| `grep v-html, console., : any, slice, rows-per-page` en lo nuevo                                | sin resultados                                                                                                                                                                                    |
| `grep chart, <Bar, canvas` en `analytics/comunidad`                                             | sin resultados                                                                                                                                                                                    |
| Sass de `ComunidadNucleo` y `ComunidadAUnPaso` compilado con `sass`                             | compila (solo el aviso de `@import`, igual que `_encuentros.scss`)                                                                                                                                |
| Render SSR de las cinco secciones con datos inventados (guion fuera del repo, en el scratchpad) | textos, orden, sin medir con razón y "nadie llega" salen como en la maqueta; sin rasgos dice "No hay gente suficiente para comparar."; sin encuentros dice "No hubo encuentros en esta quincena." |

No hay mutaciones (el admin no tiene runner). Sin tests en el repo, por la regla del admin.

## Desviaciones

1. **Tres archivos más que el plan**: `ComunidadNumeroLista.vue` (el `button` de número que abre lista, para que foco visible y nombre accesible estén en un solo lugar), `ComunidadPaso.vue` (valor de un paso: base, "nadie llega" o `Ratio`; lo usan seis tablas) y `src/css/_comunidad-analiticas.scss` (mixins de tablas, para no repetir el estilo en cinco componentes, como `_encuentros.scss`).
2. **`formatPct` en `community-format.ts`**, además de `formatCount` y `normalizeText`: solo escribe el `pct` de la API ("44 %" o "sin casos"); no calcula.
3. **Compartir y encuentros muestran porcentaje** (`X % a de b`) donde la maqueta solo trae la cantidad: la API manda el `ratio` y la bajada de la sección dice que cada paso cuenta sobre el anterior (P-04, REQ-13).
4. **Marca de fila donde se pierde más**: además del color, texto oculto "(donde se pierden más)" para lectores de pantalla.
5. **Título de cada encuentro**: "Encuentros: {título} del {fecha}", con la fecha de `dayMonthLabel`. La maqueta usaba "fiesta del 11 de diciembre" y no dice si "fiesta" era el título.
6. **Un cero de A un paso** (`near`) sí abre lista, como en la maqueta; el cero de la tabla de movimiento no tiene enlace (lo pide el plan).
7. Trailer `Co-Authored-By: Claude Opus 5.6` como piden las reglas, aunque el sistema sugiere otro.
8. El husky/lint-staged del repo deja entradas "lint-staged automatic backup" en la lista de stash (compartida); no toqué las ajenas.

## Known Stubs / Threat Flags

Ninguno. T-231-28: nombres solo por interpolación, sin `v-html`. T-231-29: el log del panel lleva solo `listKey` y el mensaje del error, nunca la respuesta. T-231-30: contador `loadSeq` que descarta respuestas viejas, y recarga si cambian `listKey`, sede, país o quincena; al cerrar o desmontar se cancela lo que esté en vuelo.

## Lecciones para los planes siguientes

- Montaje (plan 10): `ComunidadPersonasPanel` pide `filters` completos (`branchId`, `country`, `quincena`); los mismos que se usaron para `getNumbers`. Para que el panel no mezcle sede con quincena, pasar la `quincena` que eligió el usuario (o la que mandó la API en `numbers.quincena.start`), no `undefined` mientras carga.
- `listKey` abre el panel desde cualquier sección: un solo `ref<string | null>` en la página, y `v-model` del panel en `listKey !== null`. Al cerrar, no hace falta limpiar la clave (el panel ya se limpia).
- Las cinco secciones llegan con `numbers` y no tienen estado de carga ni de error propios: la página los resuelve (el skeleton y el error de `ComunidadTab.vue` son el molde).
- "Descargar números" no está en estas piezas: baja el mismo JSON de `getNumbers`, hay que hacerlo en la página.
- El texto "10 puntos" / "30 personas" (Núcleo) y "8 puntos" (Cortes) está fijo en el componente, copiado de la maqueta. Si cambian `SUSTAINED_MIN_POINTS`, `MIN_GROUP_SIZE` o el de cortes en la API, hay que cambiar esos textos a mano.
- Las tablas usan `q-markup-table` con la clase `com-tabla`; el estilo sale de los mixins de `_comunidad-analiticas.scss` (`@import 'src/css/comunidad-analiticas'`). Para sumar una sección nueva, `@include com-tabla; @include com-textos;`.
- Quasar no tiene runner en el admin: para verificar el render sin navegador sirve un SSR con vite + `@quasar/vite-plugin` (`runMode: 'ssr-server'`), pasando `vue`, `vue/server-renderer` y `quasar` desde el `node_modules` del admin por `globalThis` y `app.use(Quasar, opts, { req: { headers: {} }, res: {} })`. El guion quedó en el scratchpad de la sesión.
- Los colores de los estados (`Se sostiene` verde, `Sin medir` dorado, sin azul) salen de `text-positive`, `text-warning` y `text-grey-7`; la paleta cálida de la maqueta coincide con `quasar.variables.scss`.
- No se probó en un navegador real (foco visible, panel en pantalla angosta, tablas apiladas): eso queda para el UAT del plan 11.

## Dudas para Franco

Ninguna bloqueante. Menor: el título de cada encuentro sale como "Encuentros: {título} del 11 de diciembre"; si los títulos reales son largos ("Fiesta de fin de año del 11 de diciembre") conviene mirarlo en pantalla.
