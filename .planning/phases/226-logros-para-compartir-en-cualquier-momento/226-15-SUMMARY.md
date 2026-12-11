---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 15
subsystem: app
tags: [share, achievements, splash, notice, vue, tdd]
requires: ["226-08", "226-10", "226-11", "226-14"]
provides:
  - "achievement-notice.ts: achievementNoticeOf(ref, data), los datos del aviso de UNA hazaña (puro)"
  - "HazanaSplash.vue: aviso presentacional de una hazaña (props in, eventos share y dismiss out)"
  - "SharePieceSplash.vue: rama achievement (D-21), uno por apertura, Compartir lleva a la pantalla de compartir"
affects: [226-16, 227]
key-files:
  created:
    - el-templo-app/src/modules/share/achievement-notice.ts
    - el-templo-app/src/modules/share/__tests__/achievement-notice.test.ts
    - el-templo-app/src/modules/share/components/HazanaSplash.vue
    - el-templo-app/src/modules/share/__tests__/hazana-splash-source.test.ts
  modified:
    - el-templo-app/src/modules/share/components/SharePieceSplash.vue
    - el-templo-app/src/modules/share/components/AchievementCoin.vue
key-decisions:
  - "La contramarca de AchievementCoin pasa a ser opcional: el aviso del podio lleva la moneda sola"
  - "El tope de espera de las hazañas va dentro de loadAchievementNotice (no en prepare), para no romper el test de fuente del splash que exige exactamente 2 withTimeout en prepare"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 15: Aviso de la hazaña nueva Summary

Al abrir la app, si el servidor ofrece una hazaña (`kind: "achievement"`), `SharePieceSplash` busca las hazañas del alumno, arma el aviso de ESA hazaña con una función pura y lo muestra a pantalla completa con `HazanaSplash` (S4 del sketch 059): moneda de 170 px sobre rayos, «NUEVA HAZAÑA», título, nombre, texto, aclaración, «Compartir» con el +N y «Ahora no». Sin imagen compuesta: «Compartir» abre la pantalla de compartir con la pieza de la hazaña.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `6d408bd28` | test(226-15): datos del aviso de hazaña (rojo) |
| `e215099ae` | feat(226-15): datos del aviso de hazaña |
| `633e92f1e` | feat(226-15): aviso a pantalla completa de la hazaña nueva |

Más el commit de este resumen.

## Qué se hizo

- `achievement-notice.ts` (puro, sin `document`/`window`/`console`): `achievementNoticeOf(ref, data)` devuelve null sin `canShare`, con un `ref` mal formado, con un `ref` de escalón que no es el `shareRef` actual, o un podio que no está en `recent`. Las tres monedas de escalón usan `coinMetalOf(key, coinMetalValue(...))` y `coinFace`; el podio, cobre el 1.º y bronce el 2.º y 3.º (igual que la pieza) y `face: null`. Los textos salen de `noticeCopy`; `aura` es `auraPerShare` solo si es mayor que 0 (con null o 0 el cuerpo termina en «Compartila.»).
- `HazanaSplash.vue`: props `{ notice }`, emite `share` y `dismiss`. No importa stores, router ni red. Todo el texto interpolado, sin `v-html`. CSS del sketch (rayos con `repeating-conic-gradient`), áreas seguras con `env(safe-area-inset-*)`, sin medir layout.
- `SharePieceSplash.vue`: `isAchievement`, `achievementNotice` (`shallowRef`), `loadAchievementNotice(ref)` (después de `loadYearCardCount`, antes de `prepare`), rama `achievement` en `prepare`, rama de template `v-else-if` entre el año y la imagen, `onShareAchievement` y limpieza del aviso en `onHide`. Cabecera actualizada.
- `AchievementCoin.vue`: `face` pasa a opcional/nullable (`v-if="face"` en la contramarca y sin relleno de la caja si no hay). Los usos existentes pasan siempre `face`, no cambia nada para ellos.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| RED de la tarea 1 | falla por módulo inexistente (`achievement-notice`) |
| `achievement-notice.test.ts` | 15 tests, 49 `expect(` (el plan pedía al menos 15 expects) |
| `hazana-splash-source.test.ts` | 15 tests |
| `share-splash-source.test.ts` (sin tocar; `git diff 2a40e1954` vacío) | 24 tests en verde |
| `vitest run src/modules/share` completo | 43 archivos, 1260 tests en verde (partida 41 / 1230, +2 archivos, +30 tests) |
| `mis-hazanas-source.test.ts` (usa `AchievementCoin`) | 32 en verde sin tocarlo |
| `grep -cE 'document\|window\|console'` en `achievement-notice.ts` | 0 |
| `grep -cE 'useAchievementsStore\|useRouter\|v-html'` en `HazanaSplash.vue` | 0 |
| ESLint (6 archivos tocados) | limpio |
| `check.sh app` (tras cada tarea) | `app total 8 nuevos 0` (tipa las plantillas `.vue`) |
| Prettier | aplicado a mis archivos |

## Mutaciones (después de commitear, deshechas con `git checkout` del archivo propio; `git status` limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| sin el chequeo del `shareRef` | «un ref de sesiones que no es el escalón actual» y «sin escalón ganado» |
| sin el corte por `canShare` | «un menor no ve el aviso» |
| `aura` sin exigir `> 0` | «un monto en cero tampoco se promete» |
| `v-html` en el cuerpo de `HazanaSplash` | «todos los textos van interpolados» |
| `onShareAchievement` sin el guard de `pending === null` | el test de fuente de «Compartir» |

## Supuestos

- Moneda de especiales: el metal usa la CANTIDAD (`coinMetalValue`), como la pantalla «Mis hazañas» y como pide el plan (la pieza compartida usa el escalón del `ref`). Con 3 especiales y escalón 1 ambos dan bronce; a revisar en el UAT si alguien llega a 5 especiales pasando por un escalón menor.
- `aura` = `auraPerShare` solo si es mayor que 0 (misma regla que `shareCaption`).
- Una hazaña que ya no está (o menor sin `canShare`) se omite con `omit(key, err)` como cualquier pieza: se registra con `log.error`, se marca presentada y se baja el pop-up.
- El podio del aviso va sin contramarca (D-07); la pieza compartida tampoco la lleva.

## Desvíos

- **`onShareAchievement` va ANTES de `onOpenYear`** (el plan decía después). El test de fuente existente corta `onOpenYear` en `onDismiss` y exige que no contenga `pieceStore.open`; con la función nueva después habría fallado y `share-splash-source.test.ts` no se puede editar.
- **El `withTimeout` va dentro de `loadAchievementNotice`**, no en `prepare` (el plan decía `withTimeout(loadAchievementNotice(...))` en `prepare`). El mismo test exige exactamente 2 `withTimeout(` dentro de `prepare`. La espera que se acota es la de `achievementsStore.load()`, la única lenta.
- **`AchievementCoin.vue` se tocó** (no figuraba en `files_modified`): sin `face` opcional el podio habría mostrado una píldora de contramarca vacía. Cambio retrocompatible.

## Bugs o sorpresas

Ninguno. Sin verificar en pantalla: el aspecto del aviso (rayos, 170 px, altura con la ficha de Aura) queda para el UAT en teléfono; la altura mínima con `overflow-y: auto` cubre pantallas bajas.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-14 (menores): `achievementNoticeOf` devuelve null sin `canShare`, con test. T-226-22: texto interpolado y moneda como `<img>`, con test de fuente y mutación. T-226-31: el `ref` se exige contra el `shareRef` actual o `recent`, y `onShareAchievement` revalida con `achievementPendingPiece` antes de abrir.

## Self-Check: PASSED

Archivos y commits verificados (`6d408bd28`, `e215099ae`, `633e92f1e`).
