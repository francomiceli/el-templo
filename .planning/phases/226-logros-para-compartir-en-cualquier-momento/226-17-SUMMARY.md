---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 17
subsystem: verificacion
tags: [suite, capturas, comparacion, chrome]
requires: ["226-16", "226-16b"]
provides:
  - "Suite local de la fase corrida y anotada (un candado de 225.1 arreglado)"
  - "29 capturas reales en .docs/capturas-226/ (no commiteadas) y comparacion.txt"
key-files:
  modified:
    - el-templo-api/test/unit/share-period-summary-load.test.ts
metrics:
  tasks: 2
  commits: 1
---

# Phase 226 Plan 17: Suite local y capturas Summary

Suite local verde salvo tres fallos previos y ajenos a la fase (dos por `sharp`, uno por un nivel nuevo de entrenamiento). Hay 29 capturas reales (las 25 del plan más barra a 320, 360, 390 y 430) y las cinco comparaciones de lo que no tenía que moverse: tres idénticas byte a byte, una con 45 píxeles distintos (máx. 2/255) y otra que en la primera corrida difirió 67 píxeles de 1/255 y en la repetición salió idéntica.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `61490da6c` | fix(226-17): el candado de lectura de sesiones admite el conteo de hazañas |

Más el commit de este resumen.

## Tarea 1: suite local

| Verificación | Resultado |
| ------------ | --------- |
| API unit (`vitest.config.unit.ts`), antes del arreglo | 95 archivos: 92 en verde, 3 rojos; 2918 de 2919 tests en verde (1 rojo de la fase) |
| API unit, después del arreglo | 95 archivos: 93 en verde y 2 rojos por `sharp`; **2919 de 2919 tests en verde** |
| App vitest completo | 254 archivos: 253 en verde y 1 rojo; 5564 de 5566 tests en verde, 2 rojos AJENOS (ver abajo) |
| `check.sh api` | `api total 5 nuevos 0` |
| `check.sh app` | `app total 8 nuevos 0` |
| `pnpm lint:tenant` | exit 0, `DISCREPANCIAS: 0` |
| Prettier `--check` (43 `.ts` de la API tocados desde `2a40e1954`; el único `.sql` se excluye) | limpio |
| ESLint (50 `.ts`/`.vue` de la app tocados desde `2a40e1954`) | exit 0, sin salida |
| Integración de la API | no corrida (CI) |

### Rojo de la fase, arreglado

`test/unit/share-period-summary-load.test.ts` («la lectura de completed_sessions por rango vive solo en session-rows.ts y countYearSessions», test de la 225.1): esperaba que solo `session-rows.ts` y `year-summary.ts` contengan `.from(completedSessions)`; desde el plan 05 también lo contiene `achievement-summary.ts`, que hace un `COUNT(DISTINCT date)` (no carga filas de sesiones, no duplica `loadSessionRows`). El plan 05 no corrió este test. Arreglo: se suma `achievement-summary.ts` a la lista esperada, con su propia cuenta (exactamente 1), y un comentario del motivo. Es el único cambio a un test heredado de la 225.1 (las reglas piden no editarlos salvo lo que el plan nombre: lo hice por la regla del plan de arreglar reds causados por la fase; si el orquestador prefiere que `achievement-summary.ts` no lleve esa cadena literal, se revierte con `git revert 61490da6c` y se cambia la fuente). 23 tests del archivo en verde.

### Rojos ajenos (no se tocan)

- `test/unit/olimpo-notice.test.ts` y `test/unit/profile-photo-reencode.test.ts` (API): `Cannot find package 'sharp'` (se instala en CI). Ninguno de los dos archivos ni `photo-reencode.ts` fue tocado por la fase.
- `test/level-display.test.ts` (app, 2 tests: «exports the frozen tuple in declared enum order» y «TRAINING_LEVELS has exactly 5 entries»): `TRAINING_LEVELS` trae ahora 6 niveles (`kairos`, `alfa`, `delta`, …) y el test espera 5. Ni `level-display.ts` ni su test cambiaron entre `2a40e1954` y HEAD: viene de antes de la fase.

## Tarea 2: capturas

`.docs/tools/capturas-226.cjs` (copia de `capturas-225.1.cjs`, puerto 9227, salida en `.docs/capturas-226/` con `antes/` y `ano/`). Cinco tandas, todas con `OK-apagado` y 0 fallos (en `aviso-sesiones` Chrome dejó la imagen a medio componer en el primer intento y salió bien en el segundo, comportamiento ya conocido del reintento). Más una repetición de las dos comparaciones dudosas.

| Grupo | Capturas | Tamaño (px) |
| ----- | -------- | ----------- |
| Barra (cinco alumnos, a 390 de ancho) | `barra` | 780 × 2200 |
| Barra por ancho (pedido extra) | `barra-320`, `barra-360`, `barra-390`, `barra-430` | 640, 720, 780, 860 de ancho |
| Mis hazañas | `hazanas-todo`, `hazanas-intermedio`, `hazanas-nuevo`, `hazanas-menor` | 780 × 3200 |
| Aviso | `aviso-sesiones` (ref 2000100), `aviso-antiguedad` (1000024), `aviso-especiales` (3000001, Sofía), `aviso-podio` (4261130, el podio más nuevo de Sofía) | 1170 × 2532 |
| Piezas | `pieza-sesiones-anillas|barra|atleta`, `pieza-antiguedad-anillas`, `pieza-especiales-anillas`, `pieza-podio-anillas|barra`, `pieza-sesiones-sin-codigo`, `pieza-sesiones-codigo-largo`, `pieza-podio-codigo-largo` | 1080 × 1920 |
| Pantalla de compartir | `app-compartir-hazana` | 1170 × 2532 |
| Comparación | `antes/semana-4-anillas`, `antes/invitacion-anillas`, `antes/semana-4-foto-clara`, `ano/medio-1`, `ano/antiguo-2` | 1080 × 1920 |

Verificación mecánica: las 29 existen y no están vacías (todas pesan entre 220 KB y 1,4 MB); `.docs/` sin cambios en `git status`; las bases de la 225 y la 225.1 intactas. Verificación visual mínima (miradas: `barra-360`, `barra-320`, `hazanas-todo`, `hazanas-menor`, `aviso-podio`, `pieza-podio-codigo-largo`, `pieza-sesiones-sin-codigo`, `pieza-especiales-anillas`, `app-compartir-hazana`): muestran lo que dice su nombre y no están en blanco. Las otras 20 se verificaron solo por existencia y peso. Sin juicio contra el sketch (es del 17b).

Observaciones de lectura (no son el juicio del 17b, solo para que no se pierdan):

- `hazanas-*` salen en un lienzo de 1600 px de alto y el contenido termina antes: queda negro debajo (en `hazanas-menor` y las barras sobre todo). Es el marco de la captura, no un defecto de la pantalla.
- `barra-320` (todos los alumnos) y `barra-360`: la ficha de Aura no pisa ninguna moneda; a 320 las monedas pasan a dos por línea (efecto del 16b); a 360 en una línea.
- En las piezas de hazaña las cuatro llevan el fondo de la pieza (foto en relieve con tarjeta crema) y la moneda con su contramarca; sin código sale «ESCRIBÍ A @eltemplomdp / 1 SESIÓN GRATIS DE PRUEBA».
- `aviso-especiales` usa el ref 3000001 de Sofía (3 actividades especiales); `pieza-especiales-anillas` usa la demo de piezas (alumno de mentira con 1): son datos distintos, no un error.

### Comparación de lo que no tenía que moverse

`.docs/capturas-226/comparacion.txt` (estado final):

```
antes/semana-4-anillas.png IGUAL nueva=961260 base=961260
antes/invitacion-anillas.png DISTINTA nueva=878059 base=878045
antes/semana-4-foto-clara.png IGUAL nueva=383091 base=383091
ano/medio-1.png IGUAL nueva=838239 base=838239
ano/antiguo-2.png IGUAL nueva=880725 base=880725
```

Como no hay decodificador PNG en el repo ni `PIL`, escribí uno mínimo (en el scratchpad, no commiteado) para comparar píxel a píxel:

- **`invitacion-anillas` (DISTINTA, 14 bytes más):** 45 píxeles de 2.073.600 distintos (0,002 %), diferencia máxima 2 de 255 por canal (43 píxeles con 1, 2 con 2), todos dentro de una caja de 8 × 8 px en (216–223, 960–967). Mirando el recorte, es el borde antialiaseado de la curva interna del «3» grande del cartel de la invitación (el «3» de «3 sesiones gratis»). Repetida la captura sale bit a bit igual a la primera: la diferencia es determinista, no ruido de Chrome. Sospecha sobre la base: esa captura base es de las 10:26 (225.1-09/10) y las otras dos bases de la 225.1 son de las 13:59, posteriores a los cambios 225.1-uat de las 13:51 a las 13:58 (squats, oscurecido del título con foto, el compositor que ahora rechaza si no cargan relieve/logo). Entre el commit de las 10:26 y `2a40e1954` esos archivos cambiaron (`compose-piece-card.ts`, `piece-card-layout.ts`, `piece-copy.ts`). En lo que hizo la 226 sobre ellos (`git diff 2a40e1954..HEAD`) solo se suma código nuevo para la hazaña (rama `svg`, `layoutAchievementCard`, tipos) y la firma de `layoutPeriod`/`layoutPlain` cambia a `PeriodCard | PlainCard` sin tocar el cuerpo; la rama de la invitación no cambia. No lo probé renderizando `2a40e1954`, así que queda como sospecha fuerte pero no demostrada. La diferencia no se ve a simple vista (menos de 1 por mil de nivel de gris en 45 píxeles de borde de letra). Si el orquestador quiere certeza, hay que sacar la invitación en `2a40e1954` en otro worktree y comparar.
- **`ano/medio-1` (primera corrida DISTINTA, repetida IGUAL):** la primera salida tenía 67 píxeles distintos (máx. 1 de 255, caja x 72–263, y 896–983, zona de texto), 5 bytes más que la base. Repetida, salió idéntica a la base (misma suma sha256). Ruido de antialiasing de Chrome, no de la fase. `comparacion.txt` guarda el estado final (IGUAL).
- Tres de las cinco son idénticas a la base byte a byte: no todas difieren en bytes (semana sin foto, semana con foto clara y `antiguo-2`).

Conclusión: ninguna pieza que no tenía que moverse se movió de forma visible; la única diferencia reproducible es de 45 píxeles de borde de letra en la invitación, con una base más vieja que las otras.

## Supuestos

- Lienzo de las capturas de hazañas: la barra y `barra-N` a su ancho por 1100 (1300 a 320) a escala 2; «Mis hazañas» a 390 × 1600 a escala 2 (más alto que los 844 del plan para que entren las cuatro tarjetas y el podio completo de Sofía); aviso a 390 × 844 a escala 3 como pedía el plan.
- La barra `barra` (sin ancho en el nombre) se saca a 390 px; los otros anchos son capturas aparte.
- `aviso-especiales`: Sofía, ref 3000001 (la nota del plan decía «anotado»).
- Para el candado heredado se editó el test (ver arriba).

## Desvíos

- Cuatro capturas extra (`barra-320|360|390|430`), pedidas por el orquestador. Total 29 en lugar de 25.
- Un commit `fix(226-17)` en un test de la 225.1 (el plan lo previó para reds de la fase).
- La frase del plan «las otras piezas no se movieron» se matiza con el hallazgo de la invitación.

## Bugs o sorpresas

- El plan 05 dejó un test heredado en rojo (`share-period-summary-load`): no corrió los tests de la 225.1 vecinos de su cambio.
- Los botones de la demo (`.hd__nav`) se salen por la derecha a 320 px, 360 px y 390 px (visible en las capturas de barra y de los avisos): es la demo del plan 16, ya anotado en el 16b.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-226-33: las capturas solo muestran datos de mentira y están en `.docs/` (ignorado por git). T-226-34: el script apagó el servidor en las seis corridas (`OK-apagado`).

## Self-Check: PASSED

29 PNG existen; `comparacion.txt` con 5 líneas; commit `61490da6c` existe; `.docs` sin cambios en git.
