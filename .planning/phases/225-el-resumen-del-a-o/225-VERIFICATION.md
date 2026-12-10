---
phase: 225-el-resumen-del-a-o
verified: 2026-12-10
status: human_needed
score: 25/27 + D-29..D-37 (ver sección 3)
base: d603e5578
head: 59a58fd5b
---

# Fase 225: El resumen del año (Mi 2026 en El Templo) — Verificación

`status: human_needed`. Todo lo que se puede comprobar sin base de datos y sin teléfono pasó. La segunda tanda (planes
13-19, D-29..D-35) está en la sección 3. Quedan tres cosas con dueño: la revisión liviana de resúmenes reales (D-17, orquestador), la prueba en el
teléfono y las respuestas de Franco (`225-UAT.md`), y los tests de integración de la API, que
nunca se corrieron (CI al subir el milestone completo).

`score 25/27`: 25 decisiones con evidencia o con motivo de fuera de alcance; D-16 (comparar las
capturas con la ronda 4 del sketch; hay capturas nuevas del plan 19) y D-17 (revisión de resúmenes reales) quedan pendientes con dueño.

## 1. Criterios del ROADMAP (con los ajustes)

| # | Criterio | Estado |
|---|---|---|
| 1 | Ningún alumno anterior a mayo de 2026 ve datos por meses | Cumplido: no hay ninguna tarjeta ni dato por meses. Desde D-29 «Mi camino» ya no existe: la antigüedad solo aparece en la bienvenida de quien no llega al piso. |
| 2 | La pieza dice su período de forma que no parece un año incompleto | Ajustado por D-11: sin aclaración del período. Ningún texto dice «desde mayo» (grep en API y app, vacío). |
| 3 | Cada número coincide con Mi Templo, con una sola definición de sesión | Ajustado por D-12: misma tabla (`completed_sessions`), pero el resumen cuenta DÍAS distintos y Mi Templo cuenta filas. Con dos sesiones el mismo día, Mi Templo muestra más (225-02, desvío 3). Aceptado por Franco («no tiene que ser estrictamente exacto»). |
| 4 | Quien no llega al piso ve lo que decida el discuss y conoce igual la función de compartir | Cumplido: bienvenida «Mi camino recién empieza», entrada «Tu camino en El Templo recién empieza» en Mi Templo y botón «Invitar a entrenar» (`year-copy.ts:324,373-377`). |
| 5 | Se comparte con la función de la 223 y lleva el código | Cumplido: `runShare({ key: { kind: 'year', ref } ... })` en `useYear2026.ts`; la franja de cada tarjeta lleva el código, con interruptor. |
| 6 | Revisión a ojo de 30 resúmenes y grupo chico primero | Reemplazado por D-17: revisión liviana de 10 resúmenes por el orquestador, sin grupo de ensayo. Consulta lista (`.docs/tools/muestra-resumen-225.sql`), revisión pendiente. |

## 2. Decisiones D-01 a D-28

| D | Estado | Evidencia |
|---|---|---|
| D-01 | Hecha, ajustada por D-35 | Hasta SEIS tarjetas (`YEAR_CARD_COUNT = 6`): `buildYearSummary`. Cada una compartible por separado: una pieza por tarjeta, refs `20261`..`20266` (`year-piece.ts`). |
| D-02 | Hecha | Un dato en cero o nulo no se muestra (`shown()` en `year-copy.ts:73`); tarjeta casi vacía no existe (`moreThanTrainingMin` 5, `generalMinExtraFacts` 2, `YEAR_SUMMARY_RULES`); `yearCardSpec` devuelve null y `yearCardSpecs` filtra. Tests de 225-01 y 225-06. |
| D-03 | Hecha | Botón y menú del teléfono de la 223 (`runShare`), franja con el código y interruptor «Con mi código / Sin mi código» (`setWithCode` en `useYear2026.ts`). |
| D-04 | Hecha | Tarjeta 1: `weeksAndRecord` (`year-summary-rules.ts:227`); récord solo desde 2 sesiones en la semana (`recordWeekMin`). |
| D-05 | Hecha, ajustada por D-28 | Tarjeta 2: `preferredHour` (:285), `clearFavoriteWeekday`, `earlyLateOf`. Día solo si es claro (`weekdayMinCount` 6, `weekdayMinShare` 0,4, ventaja 2). |
| D-06 | Reemplazada por D-29 | Ya no hay tarjeta de «Mi camino». `tenureOf` solo alimenta la bienvenida (`facts.tenure`). Las sedes aparecen solo como la calle de la tarjeta del porcentaje (D-30). Texto histórico: tarjeta 3: `tenureOf` (:349) desde 2 meses; importados del 2026-03-16 sin antigüedad (`importDate`, :357); sedes por calle y solo si fueron más de una (`COALESCE(public_name, name)` en `year-summary.ts`; `branchNamesMax` 3). |
| D-07 | Hecha, ajustada por D-34 | Tarjeta 5 «Más que entrenar» (antes 4); ya no exige 5 actividades: aparece con cualquier Aura ganada (D-34). Texto histórico: tarjeta 4: Aura ganada, actividades (`AURA_ACTIVITY_TYPES`), registros del día, Aura dada y recibida (`year-summary.ts`, consultas c a f). Solo sumas, nunca nombres (T-225-05). |
| D-08 | Hecha, ajustada por D-29 | Tarjeta 6 general (antes 5), SIN antigüedad («en El Templo» ya no figura; capturas `medio-6`, `antiguo-6`). Texto histórico: tarjeta 5 general: sesiones como número grande y hasta 4 datos chicos (lo principal de las otras cuatro), `year-copy.ts`. |
| D-09 | Fuera de alcance, no construido | Profe con el que más entrenó, rutas y mapa de músculos (van a la 227 o no hay dato), racha, mes más fuerte, comparaciones y compañeros: descartados en la discusión. Ideas diferidas (fondos por defecto, Aura por racha, encuentros como dato propio): no se construyeron. |
| D-10 | Reemplazada por D-23 | El nombre «Mi año en El Templo» ya no existe en el código. |
| D-11 | Hecha | Sin «desde mayo» en ningún texto (grep vacío). |
| D-12 | Hecha, con desvío conocido | Una sola fuente (`completed_sessions`); días distintos en vez de filas (ver criterio 3). |
| D-13 | Hecha | Piso `floorSessions: 10`; con menos, bienvenida con tiempo en El Templo y «Invitar a entrenar». |
| D-14 | Hecha | Menores y no alumnos quedan fuera: `resolveEligibleViewer` en la ruta; en pausa cuentan como activos. Tests de integración (no corridos) casos de `year.test.ts`. |
| D-15 | Hecha, ajustada por D-35 | Hasta ✦12 (6 tarjetas x +2; la bienvenida y la entrada 20260 no suman; capturas `app-tarjeta-*` con «✦ 0 / 12»). +2 por tarjeta la primera vez (`SHARE_PIECE_AURA.year = 2`, `amounts.ts:60`; `awardsAura` en `year-piece.ts:36`: la entrada 20260 no suma). Señal visible: chip, ficha «+2», botón dorado «Sumaste ✦2», contador «✦ n / total» y pie (`year-copy.ts:384-398`). |
| D-16 | Sketch hecho; comparación pendiente | Sketch 057 cerrado antes de planificar. Hay 47 capturas reales (plan 19) en `.docs/capturas-225/` para compararlas con la ronda 4 (la mira Franco, `225-UAT.md` sección 1). |
| D-17 | Consulta lista, revisión a cargo del orquestador | `.docs/tools/muestra-resumen-225.sql` (solo lectura, 10 alumnos, sin nombres). Sin SSH ni consultas a producción en esta fase. |
| D-18 | Hecha | Tarjeta 1 «Mi entrenamiento» (`year-copy.ts:25`). |
| D-19 | Hecha | Sin foto en el compositor: `composeYearCard` no recibe foto ni nombre; `grep -c "photo\|Photo"` da 0 (225-08). |
| D-20 | Hecha | Sin código: «Escribí a @cuenta» + «1 sesión gratis de prueba» (`NO_CODE_TRIAL_SESSIONS`, `share-copy.ts:22`); también en las piezas de la 223 (plan 05) y en la franja del año. Es solo texto (supuesto 1). |
| D-21 | Hecha | Paleta cálida (crema, carbón, terracota); tests de fuente prohíben `#22304a`, `navy` y `blue` (`mi-2026-page-source.test.ts:137`, `year-screens-source.test.ts:105`, `mi-2026-entry-source.test.ts:91`). |
| D-22 | Hecha | Cada tarjeta se sostiene sola (mismo molde, ninguna depende de otra); no hay nada que compartir en conjunto salvo la general. |
| D-23 | Hecha | «Mi 2026 en El Templo» y sobretítulo «MI 2026 EN EL TEMPLO» (`year-copy.ts:21,29,368`). |
| D-24 | Reemplazada por D-29 en las tarjetas | «7 MESES» / «3 AÑOS» ya no se usa en ninguna tarjeta (no hay «Mi camino»). El modo línea (`mode: 'line'`) se conserva en el layout solo para la franja de «Mi momento». Texto histórico: «7 MESES» / «3 AÑOS» en modo línea, a tamaño de número (`year-layout.ts`, `mode: 'line'` 216/198/168). Captura `medio-3`, `antiguo-3`. |
| D-25 | Hecha | Presentación y cierre dentro de `/mi-2026` y del aviso de apertura (`YearIntroScreen.vue`, `SharePieceSplash.vue`). |
| D-26 | Hecha | Tarjeta crema con relieve (`bars-open.webp`), Montserrat 900, Geologica, franja oscura con el código, márgenes de 250 y 340 px (`year-layout.ts`); igual para las cinco y la bienvenida. |
| D-27 | Hecha | Los textos de presentación y cierre están en `YEAR_SCREEN_COPY` (`year-copy.ts:347-357`) y un test los compara carácter a carácter. Los `.vue` no tienen ninguno escrito a mano. |
| D-28 | Hecha | «Mi momento» existe con hora clara o franja y suma `atHeroCount` («sesiones a las 19», «sesiones a la noche»); `earlyLate` en null si la hora grande ya es extrema. Tests de 225-01 y caso 12 de `year.test.ts` (integración, no corrida). |

## 3. Decisiones D-29 a D-37 (planes 13-19, después de ejecutar)

Decididas por Franco el 2026-12-10, con la fase ya ejecutada y nada en producción: mandan sobre los planes 01-12.
Chequeos sobre `59a58fd5b` (último commit de código, plan 18); el plan 19 no toca código.

| D | Estado | Evidencia |
|---|---|---|
| D-29 | Hecha | Sale «Mi camino» y la antigüedad de la general. `share/year-summary-rules.ts` ya no arma tarjeta de antigüedad (`tenureOf` solo para la bienvenida, `facts.tenure`); `shareYearCardSchema` ya no declara `tenure`/`startedMonth`/`branches` (plan 15). App: `year-copy.ts` general = tarjeta 6 sin «en El Templo» (plan 17). Capturas `medio-6`, `antiguo-6`: sin «MESES/AÑOS»; solo la bienvenida los muestra. Tests: 467 unit share API (plan 15), 523 vitest app (plan 17). |
| D-30 | Hecha | Tarjeta 3 «Mi constancia»: `share/year-percent-rules.ts` (`topPercentBucket`, escala 1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50 redondeando hacia arriba, empates en contra, mínimos de 30) y `share/year-percent.ts` (distribución por gimnasio). Dibujo (plan 18): «ESTOY DENTRO DEL / 10% / QUE MÁS ENTRENÓ EN MORENO» y dato «15% / de todas las sedes»; sin «ranking» ni puestos (grep en código de `year-copy.ts` = 0). Capturas `medio-3`, `antiguo-3`, `una-sede-3`, `tres-cifras-3`. Tests: 33 de reglas + 8 de distribución (plan 13), 16 de layout nuevos (plan 18). |
| D-31 | Hecha | Tarjeta 4 «Lo que entrené»: `share/year-exercise-lines.ts`, `year-exercise-rules.ts` (`EXERCISE_FAMILIES`), `year-exercises.ts` (`loadYearExerciseTotals`). Celdas «+ DE / número / etiqueta» (plan 18; grilla desde D-36). Capturas `medio-4` y `antiguo-4` (4 filas), `tres-cifras-4` (3), `justo-4` (2). Tests: 289 de reglas de ejercicios (plan 14, con 6 mutaciones). |
| D-32 | Hecha | Circuito cooperativo a la mitad: `cooperativeFactor` (mutación en 1 hace caer 4 tests, plan 14). |
| D-33 | Hecha | Escalas finas (repeticiones 50..5000; minutos 5..120) y mínimo 50 repeticiones / 5 minutos por línea en `year-exercise-lines.ts` (`floorToScale`); la tarjeta exige >= 2 líneas (`YEAR_EXERCISE_LINE_RULES.minLines`, aplicado en `buildYearSummary`; mutación `>` cae 3 tests, plan 15). Clases especiales y días sin plani se saltean. |
| D-34 | Hecha | «Más que entrenar» (tarjeta 5) aparece con Aura ganada > 0 (mutación `>= 0` cae 1 test, plan 15). Captura `una-cifra-5`: solo «✦4 / DE AURA». |
| D-35 | Hecha | `YEAR_CARD_N` y `YEAR_CARD_COUNT = 6` en la API y en la app (test que fija el mismo literal), refs `20261`..`20266` (renumerados: nada salió a producción). `20260` sigue siendo la entrada. Aura por compartir hasta ✦12 (`app-tarjeta-*`: «✦ 0 / 12», seis fichas). `app-presentacion`: «6 tarjetas». |
| D-36 | Hecha | Tarjeta 4 en grilla 2x2 (`layoutGrid`, `YEAR_LAYOUT.grid`, roles `gridPrefix/gridValue/gridLabel`; sale `layoutList`). Tests con 1, 2, 3 y 4 celdas, etiquetas largas, número ancho y título partido: fin del contenido a >= 24 px de la franja, todo en 72..1008. Capturas `medio-4`, `antiguo-4` (1500, 120, 30, 5000), `tres-cifras-4` (3 celdas), `justo-4` (2): la última etiqueta termina en y ~1305 contra la franja en 1347. |
| D-37 | Hecha | Tarjeta 3 sin título en la imagen (`YearCardSpec.hideTitle`), «DENTRO DEL» y «QUE MÁS ENTRENÓ EN SU SEDE» sin calle (`year-copy.ts`); «Mi constancia» queda como nombre de pantalla (`spec.title`, mutación sin `hideTitle` hace caer 2 tests de layout). «de todas las sedes» termina en y ~1285 contra la franja en 1347 (~62 px; antes ~9 px). Capturas `medio-3`, `antiguo-3`, `tres-cifras-3`, `una-sede-3`, `app-tarjeta-porcentaje` («Mi constancia · 3 de 6» sigue en la pantalla). |

Decisiones del planificador que Franco todavía tiene que confirmar (están como preguntas en `225-UAT.md`):

| Tema | Qué se decidió | Dónde |
|---|---|---|
| Renumeración | Refs `20261`..`20266` (`YEAR_CARD_N`), sin dejar hueco; nada en producción | plan 15 |
| Fuente del porcentaje | Sale de la asistencia (`attendance`), NO de `completed_sessions`; población = todo el gimnasio | planes 13 y 14 |
| Caché | 10 minutos por gimnasio, en memoria, sin migración (135 ms medidos); `resetTrainingDistributionCache()` para tests | plan 13 |
| Umbrales de población | 30 personas para nombrar una sede y 30 para la distribución | plan 13 |
| Cruce de ejercicios | Con las funciones de `/sessions` (nivel y día de la plani), sin compartir nada con la app | plan 14 |
| Cooperativo | A la mitad (D-32) | plan 14 |
| Bloques alternativos | `COMBOS_II_ALT` y `TECNICA_II_ALT` no cuentan; entre los dos Deuteros cuenta el menor | plan 14 |
| Escalas y mínimos | D-33 | plan 14 |
| Aura de la validación | Solo paga la lectura de la tarjeta validada (`only`; `yearLoadPlan`) | plan 15 |

Hallazgos de las capturas del plan 19 (no se tocó código, ver `225-19-SUMMARY.md`):

1. Tarjeta 3 con «Constitución»: «QUE MÁS ENTRENÓ EN CONSTITUCIÓN» sale en un solo renglón a 34 px y llega hasta x ~1000 de 1008. Entra pero justo. Sugerencia: subir `YEAR_LAYOUT.unit.wrapMinSize` de 33 a 36 para que parta en dos renglones más grandes («Juan B. Justo» sale a 34 px y también entra justo).
2. Tarjeta 3 con el dato «de todas las sedes»: la última línea termina ~9 px arriba de la franja oscura (y 1338 contra 1347). No la pisa, pero se ve pegada. Sugerencia: reservar un margen mínimo de ~36 px como en la lista (`bottomClearance`) o achicar el número grande un escalón.
3. Tarjeta 4: «+ DE» queda a ~15 px del número en las filas de 4 y se ve apretado (legible).

Pendiente de la segunda tanda:

- Tests de integración de `year.test.ts` (14 + 9 casos nuevos escritos) y `year-events.test.ts` (11 + 4 nuevos): escritos, nunca corridos, a CI.
- Re-medir en producción las medianas de ejercicios con el cooperativo a la mitad (relevamiento §5) y cuántos alumnos con 10+ sesiones ven la tarjeta 4.
- Revisión liviana D-17 sumando las tarjetas 3 y 4 (`.docs/tools/muestra-resumen-225.sql` no las cubre).

## 4. Chequeos corridos (planes 01-12) (sobre `3a082bf48`, el último commit de código)

El commit `fix(225-11)` del orquestador (número grande a -.02em y marco 9:16 en `Mi2026Page.vue`) está
incluido: todos los tests de la app se corrieron DESPUÉS de él.

| Chequeo | Resultado |
|---|---|
| `check.sh api` | `api total 5 nuevos 0` |
| `check.sh app` | `app total 8 nuevos 0` (la base de 21 bajó a 8 por la referencia a `vite/client` del plan 11; el criterio sigue siendo `nuevos 0`) |
| `check.sh admin` | `admin total 43 nuevos 0` |
| `pnpm lint:tenant` (API) | código 0, `DISCREPANCIAS: 0`; 321 accesos cubiertos por exenciones, ninguna nueva en `tenant-lint-allowlist.json` |
| Unit API (`share-year-summary-rules`, `share-piece-kinds`, `share-splash-providers`, `share-year-splash`) | 4 archivos, 87 tests en verde (55 + 11 + 10 + 11) |
| Vitest app (`src/modules/share` + `src/modules/progression/pages/__tests__`) | 28 archivos, 517 tests en verde |
| `ENTRADAS_BASELINE` | 657 (`iso-01-manifiesto.test.ts:564`); era 656 al empezar la fase |
| Migraciones | ninguna nueva: la última sigue siendo `0386_invitations_piece.sql`; `git diff d603e5578 HEAD -- el-templo-api/src/db` vacío |
| `GYM_OWNED_TABLES` / tablas del schema / `gymOwnedChecked` | 148 / 153 / 148, sin cambios (`src/db` intacto; los tests que los fijan son de integración y no se corrieron) |
| `console.*` en los 28 archivos nuevos | vacío |
| «Escribile» en `el-templo-app/src/modules/share` | solo el test que prohíbe la palabra (`share-copy.test.ts:91-93`) |
| `navy` / `#22304a` en los archivos nuevos | solo tests que lo prohíben |
| `any` en los archivos nuevos | vacío |
| «clase» en textos para el alumno | solo «Clase a clase» (D-27); aparece además en comentarios internos |
| `git status --short` (sin seguimiento aparte) | solo ` M .planning/STATE.md`, que no es de la fase |

Total de la fase: 63 archivos, 11045 inserciones y 35 borrados desde `d603e5578` (incluye `.planning/`).

## 5. No corrido en local

Necesitan MySQL y quedan para CI al subir el milestone completo (lo informa Franco):

| Test de integración | Casos | Qué cubre |
|---|---|---|
| `el-templo-api/test/share/year.test.ts` | 14 | `GET /api/members/share/year`: elegibilidad, 10 sesiones, días distintos, tarjetas 1 a 5, D-28 |
| `el-templo-api/test/share/year-events.test.ts` | 11 | +2 por tarjeta, la entrada no suma, ref que no existe da 400 |
| `el-templo-api/test/share/splash-prompt.test.ts` | casos 14 a 17 nuevos | aviso `year/20260` una sola vez, no con menos de 10 sesiones |
| `el-templo-api/test/share/events.test.ts` | 1 comentario aclarado | `year`/`ref: 1` sigue en 400 |
| `el-templo-api/test/tenancy/iso-01-manifiesto.test.ts` | manifiesto + `ENTRADAS_BASELINE` 657 | la ruta nueva figura como `tenant-scoped` |

Además los tests de migraciones que fijan 148 tablas (`0192-0195`, `0196`) y `test/db/tenant-tables.test.ts`
(148 y 153): no se tocaron y no se corrieron.

Riesgo conocido: nunca corrieron. Si CI muestra algo, lo más probable es el caso 3 de `year-events.test.ts`
(siembra de 8 asistencias a las 18:00) y el esquema de la respuesta de `/year`, que descarta en silencio
cualquier campo no declarado en `shareYearCardSchema`.

## 6. Capturas (`.docs/capturas-225/`, 47 PNG del plan 19)

Recapturadas en el plan 19 (lista nueva, seis tarjetas; los PNG no se commitean; detalle por imagen en `225-19-SUMMARY.md`; método en `225-11-SUMMARY.md`). Lo anterior (plan 11) quedó superado salvo la bienvenida y las pantallas que no cambian.

| Imagen | Lo observado |
|---|---|
| `medio-1..6`, `antiguo-1..6` | Las seis tarjetas de los alumnos del medio y antiguo. Sin superposiciones ni texto dentro de la franja. |
| `justo-1/3/4/6`, `una-cifra-1/2/3/5`, `tres-cifras-1/3/4/5`, `franja-2/4`, `una-sede-3/4/6`, `bienvenida` | Casos de borde: 2 filas, 3 filas, solo Aura, porcentaje solo con la sede (sin «de todas las sedes»). Ver hallazgos 1 a 3 de la sección 3. |
| `*-sin-codigo`, `*-codigo-largo` | Franja «ESCRIBÍ A @cuenta»; `ALEJANDRA-7K2Q` se achica y entra. |
| `app-*` | Presentación («6 tarjetas»), tarjetas con «✦ 0 / 12» y seis fichas, cierre con ocho barras, bienvenida igual que antes. |

Sigue pendiente de mirar con ojos de producto: los ~370 px inferiores de las tarjetas son franja oscura casi vacía (margen para la interfaz de Instagram).

## 7. Hallazgos abiertos y supuestos

### Los seis supuestos del orquestador

1. Sin código, «Escribí a @eltemplomdp» y «1 sesión gratis de prueba» es solo texto, apoyado en la sesión de prueba que ya existe.
2. Con menos de 10 sesiones no hay aviso a pantalla completa; la bienvenida se ve desde Mi Templo y no suma Aura.
3. «Actividades con Aura» = `AURA_ACTIVITY_TYPES`: encuentros, desafíos, bloque libre, estiramiento y programas.
4. Montserrat 900 para los números y títulos.
5. Umbrales en `YEAR_SUMMARY_RULES`, medidos por el orquestador antes de ejecutar.
6. Sin migración.

### Supuestos de los planes

- 225-01: empate arriba en la hora cae a la franja; `bandMinCount: 5` agregado; `earlyLate` en null con hora grande extrema; antigüedad de la tarjeta 3 y 5 desde 2 meses; sedes por par (fecha, sede).
- 225-02: actividades = movimientos a favor menos reversas (piso 0); regalos de Aura por `session_date` y solo vigentes; ventana del año por `created_at` sin zona; la ruta ignora cualquier query string.
- 225-03: la entrada 20260 es válida sin consultar nada (la comparte quien tiene 4 sesiones, sin Aura).
- 225-04: aviso sin fecha de fin; el piso es `floorSessions`.
- 225-05: la invitación sin código muestra 1 en el número grande; la línea sin código no existe si no hay cuenta.
- 225-06: franja «sesiones a la noche», «sesiones desde las 20», «sesiones antes de las 8»; números sin separador de miles; las dos frases de la bienvenida difieren a propósito.
- 225-08: si el relieve o el logo no cargan, la función rechaza y la pantalla ofrece «Reintentar».
- 225-09: se pasa de tarjeta con flechas y fichas, sin deslizar; se agregó una «×» a la presentación y al cierre.
- 225-10: el aviso hace un `GET /members/share/year` extra para contar tarjetas.
- 225-11: capturas en PNG; la página de ejemplo solo existe en desarrollo.

### Hallazgos abiertos

| # | Hallazgo | Dueño |
|---|---|---|
| 1 | Los tests de integración de la API nunca corrieron | CI al subir el milestone (lo informa Franco) |
| 2 | Primer arranque de la app: `PushPermissionDialog` no pasa por la cola de avisos y podría coincidir con el aviso del año | Franco, en teléfono nuevo |
| 3 | iOS: falta `PrivacyInfo.xcprivacy` del plugin de archivos (heredado de la 223) | build de iOS |
| 4 | El código largo (`ALEJANDRA-7K2Q`) se achica a ~50 px | Franco, mirar en teléfono |
| 5 | «Mi momento» con 3 datos deja ~60 px hasta la franja (medido con Chrome de escritorio) | Franco, mirar en teléfono |
| 6 | API y app salen juntas: la app nueva pide `/year` y una API vieja daría 404 | quien suba el milestone |
| 7 | Sin separador de miles: 1234 se dibuja «1234» | Franco decide |
| 8 | La captura `medio-3` muestra «1 sedes» porque el dato de mentira trae una sola sede; la API real manda `branches` en null en ese caso | solo mirar en un alumno real |
| 9 | `year-events.test.ts` repite tres ayudas de siembra de `year.test.ts` | limpieza futura |
