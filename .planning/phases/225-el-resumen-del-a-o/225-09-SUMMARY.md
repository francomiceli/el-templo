---
phase: 225-el-resumen-del-a-o
plan: 09
subsystem: app/share
tags: [share, year-summary, screen, aura, composable]
requires: [225-06, 225-08]
provides:
  - useYear2026 (estado de la pantalla, con cleanup())
  - Mi2026Page.vue (ruta /mi-2026, ?paso=1 entra a la primera tarjeta)
  - YearIntroScreen.vue (presentación y cierre, reutilizable en el aviso del plan 10)
affects: [225-10, 225-11]
key-files:
  created:
    - el-templo-app/src/modules/share/useYear2026.ts
    - el-templo-app/src/modules/share/__tests__/use-year-2026.test.ts
    - el-templo-app/src/pages/Mi2026Page.vue
    - el-templo-app/src/modules/share/components/YearIntroScreen.vue
    - el-templo-app/src/modules/share/__tests__/mi-2026-page-source.test.ts
    - el-templo-app/src/modules/share/__tests__/year-screens-source.test.ts
  modified:
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/modules/share/year-copy.ts
metrics:
  tasks: 3
  files: 8
  tests: 66
---

# Phase 225 Plan 09: pantalla Mi 2026 (app) Summary

`/mi-2026` ya recorre presentación → tarjetas de a una → cierre (o solo la bienvenida para quien no llega a 10 sesiones). Cada tarjeta se comparte con el menú del teléfono y suma el Aura que acredita el servidor, con ficha, contador, chip, botón dorado y pie a la vista.

## Qué se hizo

- `useYear2026.ts`: composable con `cleanup()` y sin `onUnmounted`. `load()` pide el resumen, arma los pasos, pide el contexto de cada tarjeta (una vez, en paralelo) y manda `presented` de la 20260 (una sola vez por instancia, solo con presentación). Compone la tarjeta actual y la siguiente **de a una por vez** (cola `pump`), revoca la URL de lo que sale de la ventana (como mucho 2 vivas) y todo en `cleanup()`. `setWithCode()` es el interruptor único: suelta y recompone todas, y una composición que termina después del cambio (o de salir) se descarta con un contador de época.
- `Mi2026Page.vue`: barra con cerrar y contador «✦ n / total», imagen, flechas, una ficha por tarjeta («+2» o «✓», la actual marcada), «título · i de n», interruptor «Con mi código / Sin mi código», botón con chip `AuraPickup` (dorado «Sumaste ✦2» al acreditar, después «Compartir de nuevo») y pie `auraFooter`. Si `composeYearCard` rechaza, la tarjeta muestra el error con «Reintentar» (nunca en blanco). Bienvenida: imagen, «Todavía no llegás a las 10 sesiones del resumen», botón «Invitar a entrenar», sin fichas, contador, chip ni flechas, y el pie de la bienvenida.
- `YearIntroScreen.vue`: variantes `presentation` (crema) y `closing` (`#2e2a26`), relieve `bars-open.webp` y logo `el-templo.png` del repo, barras de avance (n tarjetas + 2) con tinta `rgba(61, 55, 50, .22)` / `#3d3732` sobre la crema y crema `rgba(242, 237, 229, .35)` / `#f2ede5` sobre el oscuro. Emite `primary` y `secondary`. Todos los textos salen de `YEAR_SCREEN_COPY`.
- Ruta `mi-2026` junto a `compartir` (mismo grupo y mismo guard). `?paso=1` entra a la primera tarjeta.
- Cierre: «Compartir mi 2026» → tarjeta general (la 5; si no hay, la primera); «Volver a Mi Templo» → `/mi-templo`. «Ver mi 2026» → primera tarjeta.

## Firma real de `runShare` usada

`runShare({ key: PieceKey, blob: Blob, text: string }, deps?) → Promise<{ outcome: SendOutcome, auraAwarded: number }>` (`share-flow.ts`). El composable la llama con `key = { kind: 'year', ref: spec.ref }`, el JPEG compuesto y `shareText(shareMessageLead(firstName), context.shareUrl)`; devuelve `{ outcome, auraAwarded, text }` a la página, que copia el link si `outcome.kind === 'downloaded'`, muestra el error si `failed` y llama `userStore.refreshProfile()` solo si `auraAwarded > 0`. El evento `shared` y la imagen salen dentro del mismo gesto, como en la 223. Sin entrada directa a Instagram ni Meta.

## Cómo se pasa de tarjeta

Con las flechas de los costados y tocando una ficha (va directo a esa tarjeta). Sin gesto de deslizar (supuesto vigente). Desde la primera tarjeta, «anterior» vuelve a la presentación; desde la última, «siguiente» va al cierre.

## Verificación

| Chequeo | Resultado |
|---|---|
| RED del composable | falla por módulo inexistente (commit `8e39afcff`) |
| `vitest run use-year-2026.test.ts` | 29 de 29 |
| `vitest run mi-2026-page-source.test.ts` | 21 de 21 |
| `vitest run year-screens-source.test.ts` | 16 de 16 |
| `vitest run src/modules/share` (app) | 24 archivos, 463 tests en verde (antes 21 y 397) |
| Mutaciones a mano sobre `useYear2026.ts` (sin revocar URLs, sin la época, ventana de 3, `presented` sin tope, Aura sin mirar `auraAwarded`) | cada una hace fallar 1 a 3 tests |
| `eslint` de los archivos tocados | limpio |
| `check.sh app` (vue-tsc) | `app total 21 nuevos 0` (tras cada tarea) |
| `grep -c onUnmounted` en el composable y en la página | 0 / 0 (la página usa `onBeforeUnmount`) |
| Textos de D-27 escritos en los `.vue` | 0 (los tests comparan contra `YEAR_SCREEN_COPY`) |
| API, `lint:tenant`, conteos | no tocados |

## Supuestos

1. **Se pasa de tarjeta con flechas y fichas, sin deslizar** (decisión vigente del orquestador).
2. **Texto que acompaña a la imagen**: `shareMessageLead(firstName)` (la frase de invitación de la 223) + el link de `shareUrl`, igual que en `SharePage`. Con el código apagado el link se manda igual (misma conducta de la 223). El nombre de pila va solo en el texto, nunca en la imagen.
3. **«Hecha» = Aura acreditada ahora o `auraOffer` null/0 en el contexto** (el servidor ya no la ofrece porque estaba cobrada). El contador suma `YEAR_CARD_AURA` por tarjeta hecha, sobre `tarjetas × 2`.
4. **Un contexto que falla** deja esa tarjeta en error con «Reintentar» y el resto sigue; si fallan todos, la pantalla muestra el error general con «Reintentar».
5. **`presented`** se manda cuando hay presentación (también con `?paso=1`: el servidor ya lo trata como idempotente y así la entrada de Mi Templo no vuelve a ofrecer el aviso). En la bienvenida no se manda.
6. **Cierre de las pantallas completas**: se agregó una «×» sobre la presentación y el cierre (la presentación no tenía otra salida que el botón del sistema). Usa `SHARE_COPY.close`.
7. **Barras de avance**: pintan las barras hasta el paso actual (como las historias del sketch), no solo la activa.
8. **El test de la barrita (`rgba(61, 55, 50`)** vive en `year-screens-source.test.ts` (donde están las barras: `YearIntroScreen.vue`) y no en el de la página, porque la página no dibuja barras.

## Desvíos del plan

1. **`year-copy.ts` (plan 06) suma `YEAR_SCREEN_COPY.nav = { prev: 'Anterior', next: 'Siguiente' }`** para los nombres accesibles de las flechas (el plan pedía solo textos de ese objeto y no había ninguno para esto). Cambio aditivo; los 48 tests de `year-copy` siguen en verde.
2. **El composable también expone `justShared`** (índice de la tarjeta compartida en esta visita) para que el botón dorado y el chip «✓ sumado» solo aparezcan en esa visita y no al volver a la tarjeta.
3. El composable no recibe dobles por parámetro: los tests usan `vi.mock` de los módulos (`year-api`, `share-api`, `compose-year-card`, `share-flow`, `present-piece`).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-225-21: composiciones de a una, a lo sumo 2 URLs vivas, revocación al salir de la ventana y en `cleanup()` (tests de máximo concurrente, de URLs vivas y de una composición tardía tras `cleanup()`). T-225-20: el contador es solo vista; la ficha sale de `auraOffer` del servidor.

## Para la UAT (no se pudo mirar en pantalla en este entorno)

- Mirar `/mi-2026` en un teléfono: tamaño de la tarjeta entre las flechas, ficha «+2» sobre el botón y las barras de la presentación sobre el relieve claro.
- Con el código apagado, comprobar la franja «Escribí a @cuenta» en las cinco tarjetas.
- La entrada desde Mi Templo y el aviso de apertura son del plan 10.

## Commits

- `8e39afcff` test(225-09): estado de la pantalla Mi 2026 (rojo)
- `2f57808bb` feat(225-09): estado de la pantalla Mi 2026
- `437c59423` feat(225-09): pantalla Mi 2026 con las tarjetas
- `5fd41cc89` feat(225-09): presentación, cierre y bienvenida de Mi 2026

## Self-Check: PASSED

- `useYear2026.ts`, `Mi2026Page.vue`, `YearIntroScreen.vue` y los tres tests: existen
- commits `8e39afcff`, `2f57808bb`, `437c59423`, `5fd41cc89` presentes en `feat/compartir-logros`
