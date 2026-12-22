---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 10
subsystem: admin
tags: [admin, comunidad, analiticas, quasar, vue3]
requires: ["231-09"]
provides:
  - pestaña nueva de Analíticas → Comunidad montada (tarea 1)
  - ruta GET /community vieja y sus bloques retirados de la API, gates de tenancy al día (tarea 2)
metrics:
  commits: ["f9024e9cf", "cdd949abe", "9c2299b5c"]
  completed: 2026-12-22
---

# Phase 231 Plan 10: pestaña nueva de Comunidad (admin)

**Estado: tareas 1 y 2 hechas.** La tarea 2 (API) la hizo otro ejecutor en `et-comunidad-pantalla`; sus tests con base están pendientes de correr por el orquestador.

## Tarea 1 (`f9024e9cf`)

- `ComunidadTab.vue` reescrito: props `branchId`, `country`, `scopeReady`. Selector "Quincena" (con las `options` de la API), botón "Descargar números", y las cinco secciones en el orden de la maqueta (Núcleo, A un paso, Vuelta, Embudos, Cortes) más un solo `ComunidadPersonasPanel`.
- `AnaliticasPage.vue`: pasa `branch-id`, `country` y `scope-ready`; se sacaron `fetchComunidad`, `communityData`, `loadingComunidad`, `errorComunidad`; en `fetchTabData` el caso `comunidad` ya no pide nada. `isCommunityTab` oculta Plan, Turno, rango de fechas y las tarjetas de arriba; País y Sucursal quedan.
- Borrados `getCommunity` (`useAnalyticsApi.ts`) y los tipos `Community*` de `types/analytics.ts`.

## Tarea 2 (`9c2299b5c`): retirar la ruta y los bloques de antes

- Borrados `community-service.ts` (620 líneas), `test/analytics/community.test.ts` (572), la ruta `GET /community` con su instancia del servicio y su import, y `communitySchema`. Los comentarios de `routes.ts` que decían "como /community" quedaron sin esa referencia.
- `tenant-manifest.ts`: sale `"GET /api/admin/analytics/community"`; quedan `/numbers` y `/people` (2 claves).
- `iso-01-manifiesto.test.ts`: `ENTRADAS_BASELINE` 673 → 672, con su línea de historial, y el título del test ("las 672 entradas").
- `iso-03-cobertura-analytics-resto.test.ts`: `CASOS_BASELINE` 70 → 69, con su línea de historial y el comentario de `ARCHIVOS_BATERIA` (24 rutas).
- `iso-03-analytics.test.ts`: se borra el `describe` de `GET /community` (2 casos: aislamiento y control), la clave de `RUTAS_MANIFIESTO` (25 → 24), los dos `toBe(24)`, el título del test de precondición y los dos textos que decían "25 rutas"; se saca el import `randomUUID`, que solo usaba ese `describe`.
- No se tocó `modules/aura` ni `components/comunidad`; `weekStartSql` sigue en `gift-admin-queries.ts` hasta la tarea 1 del plan 11 (hecha en `d8fe399f9`).

### Controles de la tarea 2 (resultados reales)

| Control                                                                                                  | Resultado                                                                                                           |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit` de la API (caché propia `api-pantalla.tsbuildinfo`)                                       | 0 errores                                                                                                           |
| prettier sobre los 6 archivos de test/src tocados                                                        | sin cambios                                                                                                         |
| `grep CommunityAnalyticsService\|communitySchema\|modules/analytics/community-service` en `src` y `test` | sin resultados                                                                                                      |
| `grep '"GET /api/admin/analytics/community"'` en `tenant-manifest.ts`                                    | sin resultados; `grep -c '"GET /api/admin/analytics/community'` da 2                                                |
| Referencias a `/api/admin/analytics/community` sin `/numbers` ni `/people`                               | solo líneas de historial en los comentarios de baselines                                                            |
| Tests con base                                                                                           | NO corridos (a pedido; los corre el orquestador)                                                                    |
| `lint:tenant`, tipos de tests completos                                                                  | NO corridos (a pedido). Un `tsc -p tsconfig.test-check.json` propio abortó por memoria (core dumped), sin resultado |

Cuenta a mano de los gates: rutas de analytics en el manifiesto = 24 (las 25 de antes menos la vieja); casos de cobertura = un `describe` con clave por ruta, así que sacar el `describe` viejo baja 1 (70 → 69); entradas del manifiesto 673 → 672.

## Comportamiento

| Punto                 | Cómo quedó                                                                                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------- |
| Carrera de respuestas | contador `loadSeq`; cada pedido nuevo aborta el anterior (`cleanup()`) y lo que llegue viejo se descarta                                                                                                        |
| Panel y filtros       | `shownFilters` = filtros del pedido que dio los números en pantalla, con la `quincena.start` que respondió la API (nunca `undefined`); cualquier pedido nuevo cierra el panel                                   |
| Primera carga         | sin `quincena`                                                                                                                                                                                                  |
| Cambio de sede o país | se pide con la quincena que se venía mirando; si la API contesta 400 "Quincena inválida", un segundo pedido sin quincena (la última). Es el único caso con dos pedidos                                          |
| Pedir dos veces       | `scopeReady = !loadingBranches` de la página: mientras se recalculan las sedes del país la pestaña espera, y `requestedKey` (sede+país) evita repetir el mismo pedido cuando `loadingBranches` vuelve a `false` |
| Cancelado             | `axios.isCancel` o contador viejo: no cambia el estado ni se loguea                                                                                                                                             |
| `BRANCH_REQUIRED`     | estado propio con el mensaje de la API, sin botón de reintento. Otros errores: mensaje de la API (o genérico si es de red) y "Probar de nuevo"                                                                  |
| Log                   | `log.error` solo si no es un 4xx esperado                                                                                                                                                                       |
| Descargar             | `JSON.stringify(numbers, null, 2)` del objeto recibido, sin pedir de nuevo; `comunidad-<inicio>-<sede-<id>                                                                                                      | todas>-<país | todos>.json`(sede y país de`numbers.scope`); deshabilitado si no está `ready` |
| Otras cinco pestañas  | sin cambios en filtros, tarjetas ni pedidos (solo se envolvieron en `v-if="!isCommunityTab"`)                                                                                                                   |

## Controles (resultados reales)

| Control                                                                                          | Resultado                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-tsc` con caché                                                                              | 54 errores (igual que la base), 0 en Comunidad, AnaliticasPage, useAnalyticsApi ni types                                                                                                                                                                                                                                                                      |
| eslint sobre `src/components/analytics`, página, composables, types                              | 0 avisos                                                                                                                                                                                                                                                                                                                                                      |
| prettier `--check` sobre los 4 archivos                                                          | limpio (lint-staged lo volvió a pasar al commitear)                                                                                                                                                                                                                                                                                                           |
| grep `chart`, `<Bar` en `ComunidadTab.vue` y `analytics/comunidad`                               | sin resultados                                                                                                                                                                                                                                                                                                                                                |
| grep `getCommunity`, `CommunityParticipation`, `CommunityAnalytics` en `src`                     | sin resultados                                                                                                                                                                                                                                                                                                                                                |
| grep "Quiénes participan", "Aura que circula", "Abrieron la lista" en `src/components/analytics` | sin resultados                                                                                                                                                                                                                                                                                                                                                |
| `pnpm run build` (una vez, repetido una por leer el log)                                         | **FALLA**, ajeno al plan: `Rollup failed to resolve import "html5-qrcode"` desde `QrScannerDialog.vue`. El paquete está en `package.json` (2.3.8) pero no en el `node_modules` compartido (symlink a `/home/franco/projects/el-templo/el-templo-admin`). No instalé nada. No faltan variables de entorno. Lint del build: 2 avisos viejos de `CobrosPage.vue` |
| `git status`                                                                                     | sin `dist` ni `.quasar` (borré los generados por el build, ignorados)                                                                                                                                                                                                                                                                                         |

No hay mutaciones ni tests (el admin no tiene runner). No se probó en un navegador.

## Desviaciones

1. Prop extra `scopeReady` en `ComunidadTab` (el plan solo nombra `branchId` y `country`): sin ella, un cambio de país dispara dos pedidos (primero el país, después la sede reseteada).
2. El diff de `AnaliticasPage.vue` es grande (~390 líneas) solo por la sangría de los dos `<template v-if>` que envuelven los filtros y las tarjetas.
3. El commit lleva dos trailers `Co-Authored-By` (Opus 5.6 por las reglas y Sonnet 5.5 por el sistema).
4. `ComunidadTab` usa `getNumbers` del composable pero ignora su `loading`/`error` compartidos (con pedidos solapados se pisan); el estado es propio del componente.

## Known Stubs / Threat Flags

Ninguno. T-231-31: se baja solo la respuesta de `numbers` (sin nombres). T-231-32: `BRANCH_REQUIRED` muestra el mensaje de la API.

## Lecciones para los planes siguientes

- Para validar el build del admin hace falta `html5-qrcode` en el `node_modules` compartido; sin eso `pnpm run build` falla en este entorno aunque el código esté bien. El plan 11 / el orquestador deben correrlo donde el paquete esté instalado.
- La API no distingue por código la quincena inválida: el 400 "Quincena inválida" se detecta por el texto del mensaje. Si ese texto cambia en la API (tarea 2 no lo toca), cambia `INVALID_QUINCENA_MESSAGE` en `ComunidadTab.vue`.
- La tarea 2 no tocó nada de `el-templo-admin`: ya no queda ninguna referencia a `/admin/analytics/community` (sin `/numbers` ni `/people`) en el admin.
- Los gates cuentan rutas por `describe` con clave `"<MÉTODO> <url>"`: al retirar una ruta se saca su `describe` entero y bajan juntos manifiesto, casos y la lista transcrita de `iso-03-analytics`.
- UAT pendiente (plan 11): cambiar país/sede con el panel abierto, `admin_sede` con varias sedes sin elegir, quincena que no existe en la otra sede, descarga del archivo.

## Pruebas con base

Las corrió el orquestador con la rama unida: 399 pasan y 1 salteada en 15 archivos (detalle en `231-11-SUMMARY.md`, sección "Cierre").
