---
phase: 220-barra-de-abajo-oraculo
plan: 08
subsystem: app (el-templo-app)
tags: [oraculo, tarjeta-de-planes, tu-plan, terracota, tests]
requires: ["220-01", "220-03", "220-04", "220-06"]
provides:
  - TuPlanCard.vue / TuPlanCardSkeleton.vue con tono terracota (props tone y showCta, huecos kicker-extra y actions)
  - mixins y tokens del tono terracota en _premium-card.scss (solo líneas nuevas)
  - OraculoPlanCard.vue como envoltorio de TuPlanCard (Ver planes, punto, error propio)
  - plan-card.ts reducido a cargando / error / lista
  - GuiaHomePage.vue sin título visible
affects: ["220-07"]
key-files:
  created:
    - el-templo-app/src/modules/plan/components/__tests__/tu-plan-card-source.test.ts
  modified:
    - el-templo-app/src/css/_premium-card.scss
    - el-templo-app/src/modules/plan/components/TuPlanCard.vue
    - el-templo-app/src/modules/plan/components/TuPlanCardSkeleton.vue
    - el-templo-app/src/modules/plan/components/OraculoPlanCard.vue
    - el-templo-app/src/modules/plan/utils/plan-card.ts
    - el-templo-app/src/modules/plan/utils/plan-timeline.ts
    - el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue
    - el-templo-app/src/constants/oraculo-copy.ts
  deleted:
    - el-templo-app/src/modules/plan/utils/__tests__/plan-fixtures.ts
requirements-completed: [NAV-01]
metrics:
  tasks: 2
  completed: 2026-11-30
---

# Fase 220 Plan 08: la tarjeta de planes elegida por Franco

La tarjeta de planes de Oráculo es ahora la tarjeta premium "Tu plan" de Planes (`TuPlanCard`), en terracota, con
el punto de novedad junto al rótulo y un botón "Ver planes". La portada no muestra título (el `<h1>` queda solo
para lector de pantalla). Se fueron el reloj de días, el título "Oráculo", la bajada y los campos del modelo que
solo servían al reloj. `PlanesPage.vue` no se tocó.

## Commits

- `7b68d0d63` feat(220-08): Tu plan acepta tono terracota, punto junto al rótulo y acciones
- `8fcf443da` test(220-08): la tarjeta de planes de Oráculo es Tu plan en terracota, sin reloj ni título (RED)
- `69828da23` feat(220-08): la tarjeta de planes de Oráculo es Tu plan en terracota, sin título

## Qué quedó

- **`TuPlanCard.vue`** (solo aditivo): props `tone?: 'dark' | 'terracota'` (por defecto `'dark'`) y `showCta?: boolean`
  (por defecto `true`); hueco `kicker-extra` pegado al texto de los DOS rótulos; hueco `actions` dentro de
  `<div class="tp-actions" v-if="$slots.actions">` al final de la card; `v-if="showCta"` en el botón de WhatsApp.
  Con `tone === 'terracota'` la raíz suma `tp-frame--terracota`, un único bloque de SCSS al final del archivo que
  cambia solo colores (los del bloque `.oD` del sketch 042). Sin las props nuevas el HTML es el de antes (la clase
  condicional y los huecos vacíos no escriben nada) y el CSS solo suma reglas que dependen de clases nuevas.
- **`TuPlanCardSkeleton.vue`**: prop `tone` y la misma clase terracota (marco, superficie y línea con los mismos mixins).
- **`_premium-card.scss`** (solo líneas nuevas): tokens `$pd-terra-text` (#f2ede5), `$pd-terra-text-strong` (#fff),
  `$pd-terra-soft` (#f3d9bd), `$pd-terra-btn-bg` (#f6ecdd) y los mixins `pd-frame-terracota`, `pd-card-terracota`,
  `pd-line-terracota`. `#96593a` sale de `$pd-terra-ink` y `#7e4529` de `$pd-btn-b`. Los usan `TuPlanCard`, el esqueleto
  y el error de la tarjeta de Oráculo: un solo lugar para el color.
- **`plan-card.ts`**: `OraculoPlanCardModel` (`loading | error | ready`) y `buildPlanCard` con la misma firma de
  entrada. La lista lleva `timeline = buildPlanTimeline(summary, today)` (el MISMO modelo de Planes);
  `hasNotice` sale solo de `hasUnseenPlan`.
- **`OraculoPlanCard.vue`**: raíz `<div class="oraculo-plan" @click="emit('open')">`. Lista: `TuPlanCard`
  (`tone="terracota"`, `:show-cta="false"`) con el punto en `#kicker-extra` y el botón "Ver planes" en `#actions`
  (`@click.stop`). Cargando: `TuPlanCardSkeleton tone="terracota"`. Error: marco, superficie y línea con los mixins,
  rótulo con punto, título y texto de `PLAN_CARD_COPY` y el mismo botón.
- **`GuiaHomePage.vue`**: `<h1 class="guia-home__sr">{{ ORACULO_TAB_LABEL }}</h1>` antes del hub, con el bloque
  `.guia-home__sr` restaurado desde `146a03158`. Fuera `.oraculo__title`, `.oraculo__h1`, `.oraculo__sub` y el import
  de `ORACULO_SUBTITLE`. El resto de la página sin cambios.
- **`plan-timeline.ts` y su test**: restaurados desde `03adcaa6c`; `git diff 03adcaa6c -- <ruta>` vacío para los dos.
- **`oraculo-copy.ts`**: borrados `ORACULO_SUBTITLE`, `PLAN_CARD_COPY.{ctaRenew, newPlan, endsToday, expiredOn,
  expired, noPlanYet, loading, dial}`. Quedan `label`, `ctaView`, `errorTitle` y `errorHint`. La lista [BORRADOR] del
  encabezado quedó con `errorHint` y `ORACULO_DOT_LABELS.both`.
- **Borrado**: `plan-fixtures.ts` (nadie lo importa), el modelo viejo (13 estados, reloj, tonos, "Renovar") y sus
  tests.

## Verificación (resultado literal)

- **Typecheck** (comando de pares), tras cada tarea: salida IGUAL al bloque "Pares" de `220-TYPECHECK-BASELINE.md`
  (11 pares: `axios-refresh-lock.test.ts` 3, `axios.ts` 4, `sentry.ts` 4, `staging-marker.ts` 1, `featureFlags.ts` 1,
  `OnboardingQuestion.vue` 2, `ChangePasswordPage.vue` 1, `IndexPage.vue` 1, `router/index.ts` 1, `routes.ts` 1,
  `logger.ts` 1). Pares nuevos: no.
- **Tests** (`src/modules/plan src/modules/anatomy src/constants src/layouts src/utils`): 63 archivos y 1062 tests
  verdes, 0 rojos. Por archivo: `plan-card.test` 21, `tu-plan-card-source` 15 (nuevo), `oraculo-plan-card-source`
  21, `oraculo-home-source` 11, `oraculo-copy` 18, `plan-timeline` 34, `planes-page-source` 11 y `planes-view` 23 (estos
  dos sin tocar). El RED (`8fcf443da`) dejó en rojo antes de implementar 15 tests de la tarjeta, 16 de `plan-card`, 2 de la
  portada y 1 de `plan-timeline`.
- **Tests borrados** (del plan 03): 22 de `plan-timeline` (los del reloj; vuelven los 34 de antes) y 63 de
  `plan-card` (13 estados), reemplazados por 21. `oraculo-copy` pasó de 7 a 18 (suma uno por constante: "se usa en la
  app"). No se tocó `test/level-display.test.ts`.
- **eslint** (`src/modules/plan src/modules/anatomy/pages src/constants`): 0 errores y sin avisos.
  Prettier `--check` limpio en todo lo tocado.
- **SCSS** (`220-scss-check.cjs`): `OK` para `OraculoPlanCard.vue`, `GuiaHomePage.vue`, `TuPlanCard.vue` y
  `TuPlanCardSkeleton.vue`, salida 0.
- **Greps**: `grep -rn "daysLeftLabel\|classesLeft\|expiredOn\|CurrentState\|ORACULO_SUBTITLE\|ctaRenew"
  el-templo-app/src` vacío. `git diff 03adcaa6c -- plan-timeline.ts` (y su test) vacío.
  `git diff 0bad05534 -- PlanesPage.vue` vacío (el diff contra `146a03158` es solo el de los planes 01 y 05).
  Sin cambios en `MainLayout.vue`, `nav-tabs.ts`, el módulo Ágora ni `TuCuerpoPage.vue`.

## Mutaciones probadas (todas en rojo y revertidas desde una copia; `RESTAURADO True` en cada una)

- `tu-plan-card-source`: `tone` por defecto `'terracota'`; quitar `v-if="showCta"`; quitar un `kicker-extra`; `tp-actions`
  sin `v-if`; pasar `tone="terracota"` en `PlanesPage` (la cazó solo el test nuevo); `$pd-cream-2` en el nombre del plan
  terracota; `tone` por defecto del esqueleto en `'terracota'`; un espacio entre el rótulo y el hueco `kicker-extra`.
- `plan-card`: `hasNotice` desde `summary.hasUnseen` (5 rojos); `error` cuando hay resumen previo (1); `loading` con
  `loadFailed` (3); sin "hoy" y con falla devuelve `loading` (1); "hoy" equivocado a `buildPlanTimeline` (4).
- `OraculoPlanCard`: quitar `:show-cta="false"`; quitar `tone="terracota"` de la tarjeta y del esqueleto; quitar
  `.stop`; raíz sin `@click`; punto sin `v-if`; texto de error escrito a mano; `markPlanSummarySeen` en el script;
  `transition` en los estilos.
- `GuiaHomePage`: `<h1>` sin la clase de solo lector; título y bajada de vuelta (`<header class="oraculo__title">`);
  `display: none` en `.guia-home__sr`; sacar la tarjeta de planes de su lugar (3 rojos).
- `oraculo-copy`: sumar `ctaRenew` y `ORACULO_SUBTITLE` sin uso (cada una en rojo con su nombre); `ctaView` con "ranking".

## Desvíos respecto del plan

1. **Dos `<button` en `OraculoPlanCard.vue`, no uno.** El botón "Ver planes" va dos veces en el archivo, uno en el hueco
   `actions` de la tarjeta lista y otro en la tarjeta de error; en pantalla hay uno solo por estado. El test fija
   exactamente dos, una por rama, ambos con `type="button"`, `class="oraculo-plan__btn"`, `@click.stop` y el texto de
   `PLAN_CARD_COPY.ctaView`. Alternativa descartada: armar un modelo falso de "Tu plan" para el error (con un `cta`
   inventado), que evitaba el segundo botón pero metía lógica en el componente.
2. **Resumen presente, sin "hoy" y con la carga fallida: `error`.** El plan dice "sin `summary` (o sin `today`) y con
   `loadFailed`: `error`", y así quedó. El plan 03 devolvía `loading` en ese caso. Solo ocurre sin perfil cargado y
   con una falla de carga, así que es muy raro.
3. **Clase `tp-top--no-cta` en `TuPlanCard`** (aditiva): con `showCta` en `false`, el bloque "sin plan / bienvenida"
   baja su `padding-bottom` de 20 a 6 (como el `.tp` de la variante D del sketch) para que el botón "Ver planes" no
   quede a 24 px del texto. Sin la prop nueva no existe.
4. **Reglas terracota que el plan no listaba**: `.tp-mk--ok` conserva su crema con el tilde oscuro (sin la regla, el
   fondo `#8a4f31` de `.tp-mk` la habría pisado por especificidad) y `.tp-mk--gap` pasa del dorado `#c9a24a` a crema
   `#f3d9bd` (el dorado da 2.3:1 sobre terracota y la regla de la fase es sin dorado).
5. **Test nuevo "nada sin usar" en `oraculo-copy.test.ts`**: lee `src/` (sin tests ni el propio archivo) y exige que
   cada constante, y cada clave de las que son objetos, aparezca en algún archivo. Es la regla del plan convertida en
   test; evita que vuelvan textos de adorno.
6. El error de la tarjeta tiene sus propias reglas de texto (rótulo con `pd-kicker-light`, título de 22 px, texto de 14 px)
   con los mismos valores que `TuPlanCard`: no son copia de las reglas `.tp-*` pero repiten tipografía. Marco,
   superficie y línea sí salen de los mixins compartidos.

## Para el UAT (no hay navegador: el CSS sigue el contrato al pie)

1. **Alto de la tarjeta**: con un solo nodo (plan sin próxima) y con dos (con próxima o hueco), y con un nombre de plan
   de dos líneas. La página ya no tiene el tope de 176 de la tarjeta vieja: ahora crece con el contenido
   (estimado a ojo: entre 230 y 340, sin medir). Mirar que "Empezá acá" y "Tus músculos" sigan bien debajo, que la página scrollee hasta ver
   "Tus músculos" entera y que no queden huecos. Es la duda principal.
2. **Esqueleto vs. tarjeta real**: el esqueleto mide 200 (el de Planes) y la tarjeta ya cargada suma el botón (~62 más),
   así que al llegar el dato la tarjeta crece. Si se nota, el esqueleto terracota necesita su barra de botón.
3. **Botón "Ver planes"**: ancho completo con 18 px a cada lado, alto 46, crema `#f6ecdd` con texto `#7e4529` (6.5:1).
   Que quede por encima de la línea luminosa, el anillo de foco blanco que entra en los márgenes (4 arriba y 12 abajo)
   sin cortarse, y que tocar el botón abra Planes una sola vez.
4. **Contraste y color**: textos `#f2ede5` (4.8:1 sobre `#96593a`) y `#fff` (5.5:1); el crema del punto de novedad
   (`#f0e6d6`, 4.5:1) lleva el aro `$pd-btn-b` (en el sketch era `#5e3620`). Marcadores del plan actual (crema), de
   la próxima (punteado crema), "sin renovación" y "confirmada"; pills "Vence pronto" y "Nuevo" sobre terracota.
5. **Estados**: "sin plan" y "bienvenida" (el botón de WhatsApp ya no sale; el único botón es "Ver planes"), plan en
   pausa, por vencer, con saldo de clases, y el error (cortar la red). Con el aviso de plan cargado, el punto junto a
   "Tu plan".
6. **Escritorio** (riel lateral, página de 630): la tarjeta de ~602 de ancho.
7. **Planes no cambió**: abrir Planes y comparar con producción (card oscura con su botón de WhatsApp, esqueleto
   oscuro).
8. Sigue pendiente la pregunta que quedó abierta en D-21: ¿la versión "solo el plan actual" (sin el nodo de la
   próxima, más baja)? No se implementó.

## Known Stubs

Ninguno. Los textos [BORRADOR] que dibuja la tarjeta (`errorHint`) vienen de `oraculo-copy.ts`.

## Threat Flags

Ninguno: sin endpoints, rutas ni esquemas nuevos. D-13 sigue cubierto por los tests de fuente (la tarjeta y la portada
no llaman a `markPlanSummarySeen`); el punto sale de `hasUnseenPlan` y lo prueba `plan-card.test.ts`.

## Self-Check: PASSED

Los tres commits están en `git log`; archivo nuevo presente (`tu-plan-card-source.test.ts`); `plan-fixtures.ts` borrado
y sin referencias; typecheck igual a la línea de base; worktree limpio salvo este documento.
