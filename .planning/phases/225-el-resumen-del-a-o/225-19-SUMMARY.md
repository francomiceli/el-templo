---
phase: 225-el-resumen-del-a-o
plan: 19
subsystem: app/share
tags: [share, year-summary, capturas, verification, uat]
requires: [225-18]
provides:
  - 47 capturas reales con las seis tarjetas (`.docs/capturas-225/`, no se commitean)
  - 225-VERIFICATION.md con D-29..D-35
  - 225-UAT.md al día (casillas, textos propuestos, preguntas 15 a 24)
key-files:
  modified:
    - .docs/tools/capturas-225.cjs (ignorado por git, ver desvíos)
    - .planning/phases/225-el-resumen-del-a-o/225-VERIFICATION.md
    - .planning/phases/225-el-resumen-del-a-o/225-UAT.md
metrics:
  tasks: 2
---

# Phase 225 Plan 19: capturas, verificación y hoja de prueba de la segunda tanda Summary

Se recapturaron las seis tarjetas (y las pantallas) con el demo de mentira, se miraron una por una y se dejaron al día la verificación y la hoja de prueba de Franco con D-29..D-35. No se tocó código de la app ni de la API.

## Commits

- `69ddac320` docs(225-19): verificación y hoja de prueba con D-29 a D-35
- Tarea 1: sin commit (el script de capturas vive en `.docs/`, ignorado por git; los PNG no se commitean).

## Qué se hizo

- `capturas-225.cjs`: `SHOTS` nueva (`medio-1..6`, `antiguo-1..6`, `justo-1/3/4/6`, `una-cifra-1/2/3/5`, `tres-cifras-1/3/4/5`, `franja-2/4`, `una-sede-3/4/6`, `bienvenida`, siete de código, diez `app-*`), cabecera con la numeración nueva. Se borraron los PNG que ya no están en la lista (`antiguo-5-codigo-largo`, `antiguo-2-codigo-largo`, `justo-5`, `una-cifra-4`, `tres-cifras-2`; `medio-3` y `antiguo-3` se sobreescribieron).
- Cuatro tandas, todas con `capturas con fallo: 0` y última línea `OK-apagado`: `^medio-` (11), `^antiguo-` (9), `^(justo|una-cifra|tres-cifras|franja|una-sede|bienvenida)` (21), `^app-` (10). Total 47 PNG. Varias capturas necesitaron un segundo intento (imagen a medio componer): es el reintento normal del script.
- La `app-cierre` usa `paso=7` (seis tarjetas + presentación = 8 barras de avance).

## Capturas revisadas y lo que se vio

- `medio-3` (10% Moreno + 15% todas): «ESTOY DENTRO DEL / 10% / QUE MÁS ENTRENÓ EN MORENO» y «15% de todas las sedes». Sin texto cortado ni encimado. El renglón de la sede a 39 px, holgado.
- `antiguo-3` (1% Juan B. Justo + 2%): la calle sale en UN renglón (a ~34 px), llega hasta x ~975 de 1008. Entra, legible, bastante más chica que en Moreno.
- `tres-cifras-3` (1% Constitución + 1%): «CONSTITUCIÓN» en un renglón a ~34 px, llega hasta x ~1000 de 1008: entra pero al límite (hallazgo 1).
- `una-sede-3` (5% Mario Bravo, sin «de todas las sedes»): número a 336, sin dato chico, mucho aire hasta la franja. Bien.
- `medio-4` y `antiguo-4` (cuatro filas; antiguo en el tope 1500, 120, 30, 5000): números sin dígitos fundidos, etiquetas de 1 o 2 renglones alineadas en una columna, rayas entre filas. La última fila termina en y ~1290; la franja empieza en 1347. «+ DE» queda a ~15 px del número (apretado, legible; hallazgo 3).
- `tres-cifras-4` (tres filas 750, 20, 2500): bien, queda aire debajo.
- `justo-4` (dos filas, 5 y 300): «+ DE» más grande, número a mayor tamaño; sobra espacio libre hasta la franja. Bien.
- `medio-4-sin-codigo`: lista igual; franja «ESCRIBÍ A / @eltemplomdp / Y vení a probar El Templo» + «1 SESIÓN GRATIS DE PRUEBA». Sin choques.
- `antiguo-4-codigo-largo`: `ALEJANDRA-7K2Q` se achica y entra sin tocar «3 SESIONES GRATIS»; la lista no cambia.
- `medio-6` (general): «Mi 2026 en El Templo», 36 sesiones, «23 semanas entrenando · 7:00 mi hora · ✦229 de Aura». Sin «en El Templo» en los datos, sin MESES/AÑOS.
- `una-cifra-5`: «Más que entrenar», «✦4 / DE AURA» con aire alrededor; aparece solo con Aura (D-34).
- `bienvenida`: igual que antes («Mi camino recién empieza», «3 semanas en El Templo»; es la única con la palabra «camino»).
- `app-tarjeta-porcentaje`: contador «✦ 0 / 12», seis fichas «+2» (la 3 con aro), «Mi constancia · 3 de 6», interruptor, botón con chip «✦ +2» y pie «Llevás ✦0 de 12». Tarjeta completa entre las flechas.
- `app-tarjeta-ejercicios`: igual con la lista de cuatro filas y «Lo que entrené · 4 de 6».
- `app-presentacion`: dice «6 tarjetas · compartí la que más te guste y sumá ✦2 de Aura», sin cortes.
- `app-cierre`: ocho barras llenas, «Que el 2027 nos encuentre entrenando.», «Compartir mi 2026» y «Volver a Mi Templo».

No miré una por una el resto de las capturas de la lista cruda (`antiguo-6`, `justo-1/3/6`, `una-cifra-1/2/3`, `tres-cifras-1/5`, `franja-2/4`, `una-sede-4/6`, `medio-1/2/5`, `antiguo-1/2/5`, `*-sin-codigo`, `app-*` restantes): se generaron sin errores y no cambió el código que las dibuja desde el plan 11 salvo las tarjetas 3, 4 y 6 ya revisadas.

## Hallazgos (no se cambió código)

1. **Calle en un solo renglón a ~34 px (tarjeta 3).** «Juan B. Justo» y «Constitución» (x hasta ~1000 de 1008) entran pero justo y bastante más chicas que «Moreno». Sugerencia: subir `YEAR_LAYOUT.unit.wrapMinSize` de 33 a 36 para que partan en dos renglones más grandes. No lo cambié (pedido explícito).
2. **«de todas las sedes» pegado a la franja (tarjeta 3 con el dato).** El renglón termina en y ~1338 contra la franja en 1347 (~9 px). No la pisa, pero se ve pegado. Sale del achique del número (300 con dato) que el plan 18 dejó para que entre; sugerencia: reservar ~36 px como `list.bottomClearance`, o bajar el número un escalón más. Anotado en `225-VERIFICATION.md` y como pregunta 24 de la UAT (la 24 pregunta por las calles; el margen quedó como casilla de la sección 1).
3. **«+ DE» a ~15 px del número en las filas de cuatro** (tarjeta 4). Legible; se pasa a Franco en la UAT.

## Verificación

| Chequeo | Resultado |
|---|---|
| Tandas de capturas | 4 de 4 en `OK-apagado`, 0 fallos |
| `ls` de `medio-3`, `medio-4`, `antiguo-4`, `una-sede-3`, `medio-6`, `app-tarjeta-ejercicios` y ausencia de `antiguo-5-codigo-largo` | OK |
| Grep de D-29..D-35 en `225-VERIFICATION.md`, «Lo que entrené» y «Mi constancia» en `225-UAT.md`, ausencia de «7 MESES» tiene el tamaño | OK |
| `year-layout.ts` y su test | no tocados (sin ajustes); no hizo falta correr `check.sh` ni vitest |
| `git status` | solo ` M .planning/STATE.md` (no es mío) |

## Supuestos

- «Mi constancia» y «Lo que entrené» figuran en la UAT como títulos propuestos por Claude (el plan los trata así).
- En la UAT la escala de redondeo de la pregunta 21 se describe como «de a 50 hasta 5000 en repeticiones y de 5 a 120 en minutos» (D-33); no repito la escala exacta.
- La entrada de la verificación sobre el Aura de la validación (`only`) y la caché de 10 minutos / 135 ms salen de los SUMMARY 13 y 15 y del plan; no los volví a medir.
- Las cifras 47.471 / 2.391 / 47.545 / 2.370 y «118 sesiones contra 120 días» de la pregunta 19 las tomé del texto del plan.

## Desvíos

- **[Tarea 1] Sin commit:** `.docs/` está en `.gitignore` y `.docs/tools/` no tiene archivos versionados (igual que en el plan 11), así que el script actualizado no entra al commit y `year-layout.ts` no cambió. No usé `git add -f`.
- **[Numeración de la verificación]** Insertar la sección 3 nueva movió «Chequeos», «No corrido en local», «Capturas» y «Hallazgos» a 4, 5, 6 y 7. La sección «Chequeos» se rotuló «(planes 01-12)» porque sus números son de antes de la segunda tanda.
- **[Cifras de la verificación]** El encabezado dice `head: 59a58fd5b` y el score «25/27 + D-29..D-35»: no recalculé el puntaje.
- No se miraron las imágenes que no estaban en la lista de revisión del plan (ver arriba).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-225-48: solo casos de `demo-year.ts` (datos de mentira), PNG sin commitear. T-225-49: las decisiones del planificador quedan en la sección 3 de `225-VERIFICATION.md` y como preguntas 15 a 24 de `225-UAT.md`.

## Self-Check: PASSED

- `225-19-SUMMARY.md`, `225-VERIFICATION.md` y `225-UAT.md` existen; commit `69ddac320` presente; los 6 PNG pedidos existen.
