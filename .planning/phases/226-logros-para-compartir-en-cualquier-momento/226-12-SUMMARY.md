---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 12
subsystem: app
tags: [share, achievements, mi-templo, header, coins, vue]
requires: ["226-11"]
provides:
  - "AchievementMedals.vue: la fila de monedas de 34 px de la barra de Mi Templo (botones hacia Mis hazañas, esqueleto del mismo alto)"
  - "MiTemploHeader.vue con las monedas en lugar del sello de veterano y de la antigüedad"
  - "headerSubline sin antigüedad: solo queda la invitación de la foto"
affects: [226-13, 226-15, 226-16]
key-files:
  created:
    - el-templo-app/src/modules/share/components/AchievementMedals.vue
    - el-templo-app/src/components/__tests__/mi-templo-medals-source.test.ts
  modified:
    - el-templo-app/src/components/MiTemploHeader.vue
    - el-templo-app/src/utils/mi-templo-header.ts
    - el-templo-app/src/utils/__tests__/mi-templo-header.test.ts
  deleted:
    - el-templo-app/src/components/VeteranSeal.vue
    - el-templo-app/src/utils/veteran-seal.ts
    - el-templo-app/src/utils/__tests__/veteran-seal.test.ts
    - el-templo-app/src/utils/tenure.ts
    - el-templo-app/src/utils/__tests__/tenure.test.ts
key-decisions:
  - "La barra pide las hazañas con un watch de route.name (immediate) cada vez que se entra a Mi Templo"
metrics:
  tasks: 2
  commits: 2
---

# Phase 226 Plan 12: Monedas en la barra de Mi Templo Summary

Debajo del nombre de la barra de Mi Templo hay una fila de cuatro monedas (antigüedad, sesiones, especiales, podio), cada una un botón que abre «Mis hazañas» con esa tarjeta marcada. El sello de veterano y la línea de antigüedad se fueron, y su código se borró.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `7d439550d` | feat(226-12): monedas en la barra de Mi Templo |
| `fd29946cd` | refactor(226-12): sin sello de veterano, la antigüedad la dice la moneda |

Más el commit de este resumen.

## Qué se hizo

- `AchievementMedals.vue` (props `data`, `loading`): con `data`, un `<button>` por cada `visibleMedals(data)` con `AchievementCoin` a 34 px (separación 3 px como `A_row`), `aria-label` «`<nombre>`: `<estado>`», `router.push({ name: 'mis-hazanas', query: { hazana: key } })`. Sin `data` y cargando: cuatro monedas grises (`<img>` con `coinSvg(... 'gris')`) sin contramarca ni botones, del mismo alto. Sin `data` y sin carga: nada. Botón y esqueleto miden 46 px de alto (moneda de 34 + relleno de la contramarca = 38, más 4 arriba), por encima de los 44 del área tocable.
- `MiTemploHeader.vue`: `mth__name` queda solo con el nombre; debajo `<AchievementMedals :data :loading>`; debajo, la invitación de la foto en su propio renglón. El esqueleto cambió `mth__sk-tenure` por la misma fila en modo carga. `watch(() => route.name, ...)` con `immediate` pide `achievementsStore.load()` al entrar a `mi-templo`. Se quitaron `VeteranSeal`, `formatTenure`, `memberSince`, `tenure` y los estilos `__tenure`, `__sk-tenure` y `.mth__seal`.
- `mi-templo-header.ts`: `HeaderSubline` es `{ kind: 'cta'; text } | null`; `HeaderSublineInput` sin `tenure`. Se conservan `PHOTO_CTA_TEXT` y `photoCtaText`.
- Borrados con `git rm` (rutas explícitas): `VeteranSeal.vue`, `veteran-seal.ts`, `tenure.ts` y sus dos tests.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `<automated>` de la tarea 1 (4 archivos de test) | 42 tests en verde (medals-source 12, mi-templo-header 10, photo-aura-source 14, aura-bump-source 6) |
| `grep -cE 'VeteranSeal\|formatTenure' MiTemploHeader.vue` | 0 |
| `git diff --quiet 2a40e1954 -- photo-aura-source.test.ts aura-bump-source.test.ts` | sin cambios |
| ESLint (los 5 archivos de la tarea 1) | limpio |
| `check.sh app` (tras cada tarea) | `app total 8 nuevos 0` |
| `<automated>` de la tarea 2: archivos con el sello fuera del test de fuente | 0 |
| `vitest run src/utils/__tests__ src/components/__tests__` | 75 archivos, 1510 tests en verde |
| `vitest run src/modules/share` (comprobación extra) | 38 archivos, 1154 tests en verde |

## Mutaciones (después de commitear, deshechas con `git checkout` del archivo propio)

| Mutación | Qué cayó |
| -------- | -------- |
| `AchievementMedals` navega a `mi-templo` en vez de `mis-hazanas` | «cada moneda es un botón … abre Mis hazañas con ?hazana=» |
| El `watch` pide con `'perfil'` en vez de `'mi-templo'` | «pide las hazañas dentro de un watch de route.name…» |
| Sin la fila de esqueleto en la barra | «el esqueleto repite la fila de monedas…» |

## Búsqueda de usos antes de borrar

`grep -rn "VeteranSeal\|veteran-seal\|utils/tenure\|formatTenure" el-templo-app/src` (más `monthsSince`, `sealLabel`, `sealRings` y los imports de `tenure`, también en `el-templo-web/src`): solo `MiTemploHeader.vue` y los cinco archivos borrados con sus tests. No hay uso en `ShareDemoPage`, demos ni otros componentes. Otras apariciones de «veterano» (`modules/guia/new-member.ts` y sus tests: «nuevo vs veterano» de la guía) son otro concepto y no usan nada de lo borrado. Se borró todo.

## Líneas de tests existentes cambiadas

Solo `src/utils/__tests__/mi-templo-header.test.ts` (los dos tests de fuente `photo-aura-source` y `aura-bump-source` quedaron sin tocar):

- `base`: se quitó `tenure: 'Hace 8 meses en El Templo'`.
- «con foto (propia aprobada o de la ficha)»: ahora espera `null` (antes `{ kind: 'tenure', ... }`).
- «con la foto en revisión»: ahora espera `null`.
- «con el módulo de Aura apagado»: ahora espera `null`; título «…y sin foto no promete Aura: nada».
- Borrados por probar solo la antigüedad: «sin foto, sin Aura y sin antigüedad: nada» (duplicaba el anterior, ya que sin antigüedad el caso es el mismo), «con foto y sin antigüedad: nada» y «la invitación sale aunque no haya dato de antigüedad».
- «con `photoAura: 5` pero con foto a la vista»: ahora espera `null`.

## Supuestos

- La invitación de la foto conserva su botón, con el margen superior de `-12px` cambiado a `-8px` para no pisar la fila de monedas (hay 8 px libres bajo cada moneda).
- Cuando el perfil ya cargó pero las hazañas no llegan (falla de red o alumno no elegible) y `loading` es false, la fila no se dibuja y la barra queda más baja; el plan lo pide así («Sin `data` y sin `loading` → nada»).
- El esqueleto de la barra (perfil sin cargar) usa siempre `:loading="true"`.
- El comentario de `useUserStore.ts:69` («gatea el sello de veterano») quedó desactualizado; no está en los archivos del plan y no se tocó. `memberSince` sigue en uso por la guía de nuevos socios.

## Desvíos

Ninguno respecto del plan.

## Bugs o sorpresas

- A comprobar en teléfono (UAT): ancho de la fila a 360 px. Cuatro monedas de 34 px con su relleno derecho de 8 y separación de 3 miden unos 177 px; el espacio de la columna de texto a 360 px es de unos 148 px (menos la ficha de Aura). El sketch usa la misma medida pero en una barra más ancha. Si se pisa con la ficha, ajustar la separación o recortar el relleno derecho de la última moneda. Ningún test mide layout; el alto sí es estable.
- `check.sh app` tipa las plantillas `.vue` (usa el `vue-tsc` de `el-templo-web`) y dio `nuevos 0`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-22 (sin `v-html`, test de fuente), T-226-24 (la barra vuelve a pedir al entrar a Mi Templo; el store se vacía al cerrar sesión, plan 10), T-226-27 (aceptado: un pedido por entrada, compartido si hay otro en vuelo).

## Self-Check: PASSED

Archivos y commits verificados (`7d439550d`, `fd29946cd`); los cinco archivos del sello no existen.
