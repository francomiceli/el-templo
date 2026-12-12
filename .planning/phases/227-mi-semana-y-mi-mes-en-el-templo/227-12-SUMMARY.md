---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 12
subsystem: app (el-templo-app), compartir
tags: [tanda, splash, componentes, presentacional]
requires: ["227-11"]
provides:
  - "SplashFooter.vue: pie común de los avisos (Compartir 50 px, ficha de Aura, Ahora no)"
  - "PeriodNoticeSlide.vue: aviso de semana o mes, presentacional"
  - "HazanaSplash.vue con bare y shared, pie común"
affects: ["227-13", "227-14"]
key-files:
  created:
    - el-templo-app/src/modules/share/components/SplashFooter.vue
    - el-templo-app/src/modules/share/components/PeriodNoticeSlide.vue
    - el-templo-app/src/modules/share/__tests__/splash-slides-source.test.ts
  modified:
    - el-templo-app/src/modules/share/components/HazanaSplash.vue
    - el-templo-app/src/modules/share/__tests__/hazana-splash-source.test.ts
decisions:
  - "El botón Compartir es de 50 px en todos los avisos; la hazaña pierde el ícono y baja de 58 a 50 px (va al UAT)"
metrics:
  tests_nuevos: 21 (splash-slides-source)
---

# Fase 227 Plan 12: piezas visuales de la tanda

Los tres tipos de aviso (hazaña, semana, mes) comparten ahora el mismo pie y pueden vivir dentro de un mismo carrusel. Todo presentacional: props y eventos, sin stores, router ni red.

## Qué se hizo

- `SplashFooter.vue`: props `{ aura: number | null; shared: boolean }`, eventos `share` y `dismiss`. Botón «Compartir» de 50 px (ancho completo hasta 480 px), variante `shared` de contorno (1.5 px `#fbf3e6`, fondo transparente), `AuraPickup` en la esquina solo con `aura > 0` y `:got="shared"`, «Ahora no» de 40 px, pie a `16px + env(safe-area-inset-bottom)`, foco de 2 px con desplazamiento 2 px.
- `PeriodNoticeSlide.vue`: imagen en marco 9:16 (radio 14, sombra, `max-height: 58vh`), título y texto interpolados, 32 px hasta el pie, `SplashFooter` abajo, fondo transparente, 48 px más área segura arriba.
- `HazanaSplash.vue`: props `bare?` y `shared?`. Con `bare` sin «×» (`v-if="!bare"`) y fondo transparente (`hz-splash--bare`). El pie siempre es `SplashFooter`. Se borró el CSS del botón viejo, el svg, la ficha propia y el pie absoluto; el contenido pasó a un contenedor `__scroll` (el texto se desplaza si no entra, el pie queda fijo).

## Commits

| Commit | Mensaje |
| --- | --- |
| a4652f717 | feat(227-12): pie común y aviso de semana y mes (D-05, D-08) |
| c800098d7 | feat(227-12): el aviso de hazaña entra en la tanda con el pie común (D-05) |

## Verificaciones

- Tarea 1: `splash-slides-source` 15 tests en verde; grep de medidas de layout, `v-html`, `useRouter`, `console.` sin resultados; eslint limpio; `check.sh app` `nuevos 0` (base 8).
- Tarea 2: `hazana-splash-source`, `splash-slides-source`, `share-splash-source`, `achievement-notice`, `demo-hazanas-source`, `piece-cleanup-source` = 122 tests en verde (`splash-slides-source` quedó en 21); eslint limpio; `check.sh app` `nuevos 0`.
- Vitest completo de la app: 258 archivos pasan, 5646 tests pasan; únicos rojos `test/level-display.test.ts` (2 tests, admitido).
- Mutaciones: (a) `v-if="aura !== null"` en lugar de `> 0` en el pie hace fallar el test de la ficha de Aura; (b) `v-if="true"` en la «×» de `HazanaSplash` hace fallar el test de `bare`. Ambas revertidas con `git checkout` del archivo (sin cambios míos pendientes), árbol limpio.

## Supuestos

- Con la hazaña ya no se usa `notice.later` (el pie común pone `SHARE_COPY.splashDismiss`, que dice lo mismo, «Ahora no»). El campo queda en el tipo `AchievementNotice` sin tocar.
- El relleno lateral de 24 px del pie vive en `SplashFooter` (y el del contenido en cada aviso), así el botón queda igual en los tres avisos.
- `PeriodNoticeSlide` recibe `imageUrl` obligatorio; el plan 13/14 no monta el aviso hasta tener la imagen compuesta.

## Desvíos

- **Test viejo, línea adicional a las del plan:** en `hazana-splash-source.test.ts` el caso «respeta las áreas seguras» afirmaba `env(safe-area-inset-bottom` en `HazanaSplash.vue`; ahora ese borde lo cuida `SplashFooter`, así que la línea afirma lo mismo sobre el pie común. Fuera de eso se editaron solo los casos del botón propio: la firma de `defineProps`, el campo `later`, la ficha de Aura (`:aura="notice.aura"`) y la etiqueta «Compartir».
- El botón de la hazaña pasa de 58 px con ícono a 50 px sin ícono (decisión del plan, va al UAT).

## Stubs / Threat flags

Ninguno. Mitigaciones: T-227-29 (todo interpolado, test sin `v-html`), T-227-31 (sin medidas de layout, test de fuente), T-227-32 (`AuraPickup` solo con `aura > 0`, test de fuente).

## Self-Check: PASSED
