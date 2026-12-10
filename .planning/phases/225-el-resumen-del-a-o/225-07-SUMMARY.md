---
phase: 225-el-resumen-del-a-o
plan: 07
subsystem: app/share
tags: [share, year-summary, layout, fonts]
requires: [225-06]
provides:
  - YEAR_LAYOUT, YEAR_PALETTE, yearFontSpecs, layoutYearCard (puro, con medida inyectable)
  - Montserrat 900 cargada en app.scss
affects: [225-08, 225-09, 225-10, 225-11]
key-files:
  created:
    - el-templo-app/src/modules/share/year-layout.ts
    - el-templo-app/src/modules/share/__tests__/year-layout.test.ts
  modified:
    - el-templo-app/src/css/app.scss
metrics:
  tasks: 2
  files: 3
  tests: 35
---

# Phase 225 Plan 07: medidas de las tarjetas del año (app) Summary

Las medidas de la tarjeta crema del sketch 057 ronda 4 (por 3) y la ubicación de cada texto están en un archivo puro, `year-layout.ts`, con medida de texto inyectable. Montserrat 900 queda importada en `app.scss` (ya estaba en `node_modules`, no se instaló nada).

## Qué se hizo

- `app.scss`: una línea, `@import '@fontsource/montserrat/900.css'` (el archivo y `montserrat-latin-900-normal.woff2` existen).
- `year-layout.ts`:
  - `YEAR_LAYOUT` (tabla del plan), `YEAR_PALETTE` (crema, tinta, oscuro, acento, tan, etiqueta, Aura y crema al 92% para el pie), `yearFontSpecs()` (900/800 Montserrat, 600/500 Geologica, para `ensureFonts`).
  - `layoutYearCard(spec, invite, measure)` devuelve `{ background, elements, contentBottom }`. `elements` es una lista ordenada de `relief`, `logo`, `text`, `rule` y `band`. Cada `text` trae `role`, `x`, `y` (LÍNEA BASE, el dibujo usa `textBaseline = 'alphabetic'`), `font` completo, `size`, `color`, `align` (`left`/`right`), `letterSpacingEm` y `width` medido.
  - Número: 336, o 276 con 5 caracteres o más, y achica hasta entrar en 936. Línea (`mode: 'line'`): 216/198/168 según el largo y achica. «✦» a 0,5 del tamaño, elevado 0,32 em, color Aura (también como `factStar` delante del valor de un dato con Aura).
  - Datos de 1 a 4: tamaños y separaciones de la tabla (1-2: gap 72, etiqueta 36; 3: gap 48, etiqueta 33, máximo 300; 4: valor 66, etiqueta 33, máximo 216 y reparto del espacio; valor `wide` 57). Si todo junto no entra en 936 las etiquetas se angostan de a 12 px (se parten en más renglones) hasta que entra; un valor de texto o una palabra larga no se parten.
  - Bienvenida (`spec.welcome` o `hero` null): título 900 de 111 en varios renglones, sin número ni unidad, margen 54 y un solo dato con etiqueta de hasta 324. Sin dato no hay raya.
  - Franja: y 1347 a 1920 en tinta. Con código: «USÁ EL CÓDIGO», código 900 de 81, derecha «N SESIONES GRATIS / DE PRUEBA» alineada a la derecha (N = `accesses`), pie «En la app, o envialo a @cuenta» (sin cuenta, «En la app»). Sin código (D-20): «ESCRIBÍ A», `@cuenta` 900 de 57, «1 SESIÓN GRATIS / DE PRUEBA» (usa `NO_CODE_TRIAL_SESSIONS` del plan 05) y «Y vení a probar El Templo». Sin código ni cuenta no hay franja.
- Test (35 casos): medida falsa con anchos por tipo de carácter (mayúsculas/dígitos anchos, minúsculas más angostas, Geologica más angosta que Montserrat).

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run year-layout.test.ts` | 35 de 35 en verde (RED confirmado antes: falla por módulo inexistente) |
| `vitest run src/modules/share` (app) | 20 archivos, 374 tests en verde |
| Mutaciones hechas a mano (quitar el achique del número, mover el pie, quitar el recorte de etiquetas, subir el margen del sobretítulo) | cada una hace fallar 2 o 3 tests |
| `eslint` de los dos archivos | limpio |
| `check.sh app` | `app total 21 nuevos 0` |
| Cinco colores del plan en `year-layout.ts` | los cinco presentes; test confirma que ninguno es azul |
| `any` / `console.*` / DOM en `year-layout.ts` | ninguno (hay un test que lo vigila) |
| `lint:tenant`, API | no tocados |

## Tamaños finales donde la tabla dejaba margen (medida falsa del test, alumno del medio)

| Tarjeta | Número | Borde inferior de los datos (límite 1347) |
|---|---|---|
| 1 | 336 | 1303 |
| 2 (3 datos, hora `7:00`) | 336 | 1339 |
| 3 («7 MESES») | 198 | 1251 |
| 4 (`✦ 229`, 4 datos) | 336 | 1300 |
| 5 | 336 | 1246 |

El peor caso es la tarjeta 2 con tres datos y etiquetas en dos renglones: queda a 8 px de la franja (el sketch tiene la misma holgura). Con tres renglones de etiqueta se pisaría; el test lo vigila (`contentBottom <= 1347`).

## Supuestos

1. **Línea base**: cada `y` de texto es la línea base calculada como en CSS (renglón centrado, tipografía de 1,219 em, ascenso 0,968). Es una aproximación para Montserrat y Geologica; en la UAT visual del plan 08 puede hacer falta mover algún renglón unos píxeles.
2. **Tarjeta 5 sin sobretítulo** (`kicker` vacío): no se dibuja y el título toma su lugar con margen 33 (el del sobretítulo). El sketch no lo definía.
3. **Código largo**: el código se achica solo (piso 36 px) para no pisar el texto de la derecha. Con medidas de navegador `FRAN-7K2Q` a 81 px más «3 SESIONES GRATIS» seguramente no entran juntos en 936: la estimación con la medida de test da 74 px (estimación, no medición real). Un prefijo largo (`ALEJANDRA-7K2Q`) baja más. Para verlo en la UAT.
4. **Etiquetas largas con 1 o 2 datos**: se parten recién si la etiqueta tiene más de 24 caracteres (el `.lg` del sketch) con un ancho igual al reparto, o si todo junto no entra.
5. **Sin código ni cuenta no hay franja**: el sketch siempre tenía una; el plan 08 debería comprobar que `invite` trae alguno de los dos (la pieza ya lo exige en la 223).
6. **Relieve**: `x = (1080 - 1836) * 0.04 = -30,24` (posición 4% 0% de CSS). El alto de la imagen escalada lo calcula el dibujo (1536x1024 a 1836 de ancho da 1224); solo se muestra `clipHeight: 600`.
7. **Pie de la franja**: crema con alfa .92 (`creamSoft`), como el `opacity: .92` del sketch.

## Desvíos del plan

Ninguno de fondo. Detalle de implementación: los textos llevan `role` y `width` además de lo pedido en la interfaz del plan, para que el test y el dibujo puedan identificarlos sin adivinar. Se agregó `contentBottom` al resultado.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: funciones puras sin red ni acceso a datos. T-225-17: el test falla si alguna línea base queda por debajo de 250 o por encima de 1580 (todas las tarjetas, con código, sin código y la bienvenida).

## Commits

- `b55e7b240` feat(225-07): Montserrat 900 para las tarjetas del año
- `bba15623a` test(225-07): medidas de las tarjetas del año (rojo)
- `92fb44587` feat(225-07): medidas de las tarjetas del año

## Self-Check: PASSED

- `year-layout.ts`, `year-layout.test.ts` y el import en `app.scss`: existen
- commits `b55e7b240`, `bba15623a`, `92fb44587` presentes en `feat/compartir-logros`
