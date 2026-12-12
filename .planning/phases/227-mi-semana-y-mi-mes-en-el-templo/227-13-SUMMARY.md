---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 13
subsystem: app (el-templo-app), compartir
tags: [tanda, carrusel, presentacional, accesibilidad]
requires: ["227-12"]
provides:
  - "ShareSplashBatch.vue: carrusel presentacional de la tanda (props items/index/hint/animate; eventos update:index, share(i), dismiss)"
  - "splash-batch-types.ts: BatchItem (hazaña o período)"
affects: ["227-14"]
key-files:
  created:
    - el-templo-app/src/modules/share/components/ShareSplashBatch.vue
    - el-templo-app/src/modules/share/splash-batch-types.ts
    - el-templo-app/src/modules/share/__tests__/share-splash-batch-source.test.ts
decisions:
  - "Pista de deslizar con un contenedor aparte (batch__nudge) para que su animación no choque con el transform en línea de la pista"
metrics:
  tests_nuevos: 19 (share-splash-batch-source)
---

# Fase 227 Plan 13: carrusel de la tanda

El carrusel de la tanda de avisos: recibe los avisos ya preparados y el índice, dibuja un solo fondo, barras, «×», avisos y flechas, y responde con eventos. Sin stores, router ni red: la conexión es del plan 14.

## Qué se hizo

- `splash-batch-types.ts`: `BatchItem` = hazaña (`notice`) o período (`imageUrl`, `title`, `body`, `aura`), ambos con `key` y `shared`.
- `ShareSplashBatch.vue`: raíz con el degradé de la tanda, `role="region"` y `aria-label` «Tus avisos»; barras (solo con 2 o más, `aria-hidden`, 3 px, 4 px de separación, encendidas hasta el índice); región `aria-live` oculta con «Aviso N de M»; «×» fija 44 × 44 que emite `dismiss`; pista con `transform: translateX(calc(-N*100% + Dpx))` y transición de 250 ms `ease-out` (sin ella al arrastrar, con `animate` falso o con movimiento reducido); avisos fuera de la vista `inert` y `aria-hidden`; `HazanaSplash bare` y `PeriodNoticeSlide`, con `share(i)` y `dismiss` reenviados.
- Gesto: `touchstart/move/end/cancel`, solo `clientX`; `dragOffset` al mover y `nextIndex` al soltar (umbral de `splash-batch.ts`, sin reimplementarlo). Con un solo aviso no hay gesto.
- Teclado: ArrowLeft/ArrowRight en la raíz (`tabindex="-1"`, foco al montar). Flechas desde 768 px (44 × 44, `chevron_*` 28 px), ocultas en los extremos y con un solo aviso inexistentes.
- Pista de deslizar: con `hint` y 2 o más avisos, 400 ms después de montar, empujón de 24 px y vuelta en 600 ms; sin animación con movimiento reducido; ambos timers se limpian en `onBeforeUnmount` y al primer toque.

## Commits

| Commit | Mensaje |
| --- | --- |
| 49e8b4352 | feat(227-13): carrusel de la tanda de avisos (D-05, D-07) |
| c78ebddf9 | test(227-13): fuente del carrusel de la tanda |

## Verificaciones

- Tarea 1: grep de medidas de layout, `v-html`, `useRouter`, `console.` vacío; `translateX(calc(` presente; eslint limpio; `check.sh app` `nuevos 0` (base 8).
- Tarea 2: `share-splash-batch-source` 19 + `splash-slides-source` 21 + `splash-batch` 17 = 57 en verde; eslint limpio; `check.sh app` `nuevos 0`.
- Vitest completo de la app: 259 archivos pasan, 5665 tests pasan; únicos rojos `test/level-display.test.ts` (2 tests, admitido).
- Mutaciones (hechas después de commitear, revertidas con `git checkout` del archivo sin cambios propios pendientes): (a) `:inert="false"` hace fallar «los avisos que no son el actual quedan inert y aria-hidden»; (b) quitar el `clearTimeout` del segundo timer hace fallar «la pista de deslizar ... se limpia al cerrar». Árbol limpio después.

## Supuestos

- «Anterior» / «Siguiente» se toman de `YEAR_SCREEN_COPY.nav` (mismo texto y mismas flechas que el resumen del año); un test afirma que el texto sigue siendo ese.
- Solo eventos táctiles para el gesto (el plan permite `pointer` «si hace falta»): en escritorio se navega con flechas visibles y teclado.
- `inert` se escribe `true`/`undefined` (nunca `false`) para que Vue quite el atributo en vez de dejar `inert="false"`.
- La «×» queda a `26px + área segura` desde arriba y 6 px a la izquierda, igual que en `HazanaSplash` (debajo de las barras).
- La pista de deslizar no consulta `matchMedia`: el movimiento reducido se resuelve solo con CSS (`animation: none`).

## Desvíos

Ninguno. El número de tests de fuente (19) sale de la corrida real.

## Stubs / Threat flags

Ninguno. Mitigaciones: T-227-31 (índice como estado, `transform` con `calc`, test sin medidas de layout), T-227-29 (sin `v-html`, test), T-227-33 (`clearTimeout` en `onBeforeUnmount`, mutación verificada).

## Self-Check: PASSED

Archivos y los 2 commits de código verificados con `git log`.
