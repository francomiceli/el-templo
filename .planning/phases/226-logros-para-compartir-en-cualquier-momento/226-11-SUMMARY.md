---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 11
subsystem: app
tags: [share, achievements, mis-hazanas, coin, vue]
requires: ["226-10"]
provides:
  - "AchievementCoin.vue: la moneda (imagen con data URL) y su contramarca en CSS, una sola para todas las pantallas"
  - "HazanaCards.vue: las cuatro tarjetas del sketch 059, presentacionales (props in, evento share(ref) out)"
  - "MisHazanasPage.vue y la ruta mis-hazanas"
affects: [226-12, 226-15, 226-16]
key-files:
  created:
    - el-templo-app/src/modules/share/components/AchievementCoin.vue
    - el-templo-app/src/modules/share/components/HazanaCards.vue
    - el-templo-app/src/pages/MisHazanasPage.vue
    - el-templo-app/src/modules/share/__tests__/mis-hazanas-source.test.ts
  modified:
    - el-templo-app/src/router/routes.ts
key-decisions:
  - "Los menores ven las tarjetas y la lista de podios, sin ningún botón (canShare en false)"
  - "La pantalla pide las hazañas siempre al montarse, para que al volver de compartir llegue el shared nuevo"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 11: Pantalla «Mis hazañas» Summary

«Mis hazañas» ya existe con las cuatro monedas en grande del sketch 059 (dirección A), lo que falta para la próxima, y «Compartir» que va a la función de compartir de la 223 sin tocarla.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `7d1efd693` | feat(226-11): moneda y tarjetas de las hazañas |
| `a063aa92a` | feat(226-11): pantalla Mis hazañas |
| `ac4de50cf` | test(226-11): la pantalla pide siempre al montarse, sin condición |

Más el commit de este resumen.

## Qué se hizo

- `AchievementCoin.vue`: `<img :src>` con `coinDataUrl(coinSvg(...))` y `width`/`height` explícitos; la contramarca es `<span class="coin__cm">` en CSS (Montserrat 900, los dos tonos de gris con `tone="light"`). Medidas del sketch: 10 px y corrimiento 8 px bajo 60 px, `round(size × .2)` y `round(size × .14)` desde 60 px, todo calculado desde `size`.
- `HazanaCards.vue`: recorre `visibleMedals(data)`; cada tarjeta lleva moneda de 72 px, tipo, nombre, `medalStatus`, descripción, barra (no en el podio), `medalMissing` y `medalNote`. «Compartir» solo bajo `canShare` y con `shareRef` (lleno + `AuraPickup` si no se compartió y hay `auraPerShare`; de contorno + `sharedNote` si ya). El podio lista `podium.recent` (máximo 10, el orden del servidor) con un botón por podio. No lee stores ni navega.
- `MisHazanasPage.vue`: barra con «‹» (`leave()` del patrón de Mi2026Page) y título; esqueletos (4, alto de tarjeta) mientras carga o sale; «No pudimos cargar tus hazañas.» + «Reintentar» (con `log.warn`); `ineligible` → `leave()`; `onMounted` → `store.load()` siempre; `?hazana=` validado contra `MEDAL_ORDER` y un único `scrollIntoView`; `onShare` → `achievementPendingPiece` → `pieceStore.open` + `router.push({ name: 'compartir' })` (null → `log.warn` y nada).
- `routes.ts`: solo la ruta hija `mis-hazanas` con su comentario, después de `mi-2026`.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `mis-hazanas-source.test.ts` | 32 tests (el plan pedía al menos 14) |
| `demo-piece-source.test.ts` | 23 tests en verde |
| `vitest run src/modules/share src/router src/pages` | 40 archivos, 1160 tests en verde |
| `grep -c v-html` en los 3 archivos de la tarea 1 y `grep -cE 'v-html\|console\.'` en la página | 0 |
| `grep -q "Mis hazañas" achievement-copy.ts` | presente |
| `check.sh app` (tras cada tarea) | `app total 8 nuevos 0` |
| ESLint (los 6 archivos) | limpio |
| Prettier | aplicado a mis archivos |
| `git diff` de `routes.ts` | solo la ruta nueva con su comentario (+6 líneas) |

## Mutaciones (después de commitear, deshechas con `git checkout` del archivo propio)

| Mutación | Qué cayó |
| -------- | -------- |
| botón de podio sin `data.canShare` | «Compartir solo bajo canShare» |
| `shareOf` sin `!data.canShare` | el mismo test |
| `?hazana=` sin validar contra `MEDAL_ORDER` | «valida ?hazana= contra MEDAL_ORDER» |
| `v-html` en la moneda | «muestra la moneda como imagen… nunca con v-html» |
| lista de podios sin `.slice(0, PODIUMS_SHOWN)` | «el podio lista … máximo 10» |
| `load()` solo si no hay dato en `onMounted` | NO cayó con la regex original (demasiado laxa); se endureció el test (bloque de `onMounted` sin `if (` y con `void load()`) y ahora cae (commit `ac4de50cf`) |

## Supuestos

- Los menores ven también la lista de podios (texto), sin botón; el plan no lo precisaba.
- El `phase` de la página: con dato → tarjetas (aunque se esté pidiendo de nuevo); sin dato y cargando o sin primera carga → esqueletos; `lastLoadOk === false` → error; carga ok sin dato (no elegible) → esqueletos hasta que `leave()` saca.
- Con dato viejo en memoria y una falla de red se muestran los datos viejos (el store conserva el dato); el error solo aparece sin dato, como pide el plan.
- La ficha «+N ✦ AURA» es `AuraPickup` tal cual (con su animación flotante), no el `.pick` estático del sketch.
- El alto del esqueleto (208 px) es un mínimo estimado; a confirmar en teléfono junto con las medidas de la moneda.

## Desvíos

- Un comentario de `AchievementCoin.vue` decía «v-html» y hacía fallar el gate `grep -c v-html` del plan; se reescribió («marcado crudo») y el test de fuente lee la plantilla y el script sin comentarios.
- El test de fuente se escribió completo y se dividió en dos commits (tarea 1 sin los bloques de página y ruta, que no existían todavía).

## Bugs o sorpresas

Ninguno. Nota: `check.sh app` no tipa las plantillas `.vue` (sin `vue-tsc`), así que el tipado de la plantilla de `HazanaCards.vue` (el `:amount="data.auraPerShare"` bajo `!== null`) queda para CI/UAT.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-22 (sin `v-html`, test), T-226-26 (`?hazana=` validado), T-226-14 (botón solo bajo `canShare`, test) y T-226-01 (solo se emiten `ref` de los datos del servidor) mitigados.

## Self-Check: PASSED

Archivos y commits verificados (`7d1efd693`, `a063aa92a`, `ac4de50cf`).
