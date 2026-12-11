---
phase: 226-logros-para-compartir-en-cualquier-momento
verified: 2026-12-11
status: human_needed
score: 25/25 decisiones con evidencia (10 con la integración de la API pendiente de CI, 4 a confirmar en teléfono) + 3/3 criterios (los tres con salvedad)
base: 2a40e1954
head: 4ea0516bc
---

# Fase 226: Logros para compartir en cualquier momento — Verificación

`status: human_needed`. Todo lo que se puede comprobar sin base de datos y sin teléfono pasó. Quedan tres cosas con dueño: los tests de integración de la API, que se escribieron y nunca se corrieron (primer resultado en CI), la prueba en un teléfono real (`226-UAT.md`) y las respuestas de Franco a las 25 preguntas de esa hoja.

Cada número de este documento sale de un `226-NN-SUMMARY.md` o de un archivo citado. Lo que no se pudo comprobar está dicho como no comprobado.

Alcance medido: 75 commits entre `2a40e1954` (base: los planes ya verificados) y `4ea0516bc`; 52 de ellos tocan `el-templo-api` o `el-templo-app` (94 archivos, +15.668 y −479 líneas). Los planes 17b y 18 no cambian la lógica de negocio: el 17b ajusta dos textos (`3b404a011`), el 18 solo escribe documentos. Un solo archivo de migración: la 0387.

## 1. Criterios del ROADMAP

| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| Criterio 1 | Los logros elegidos se ven en un lugar propio de la app y cada uno se comparte con la función de la 223 | Cumplido con salvedad de teléfono | Pantalla `MisHazanasPage.vue` con ruta `mis-hazanas` (plan 11): `mis-hazanas-source.test.ts` 32 casos. Barra de Mi Templo con las cuatro monedas (plan 12, 16b): `mi-templo-medals-source.test.ts` 20 casos. «Compartir» abre la pantalla de la 223 con la pieza `achievement` (plan 11 → `useSharePieceStore.open` + ruta `compartir`; planes 13 y 14 para el dibujo). El servicio de la 223 no se tocó: `git diff 2a40e1954` de `share/service.ts`, `splash-providers.ts`, `types.ts` y `communications/schemas.ts` vacío (planes 07 y 08). Capturas `barra-320`, `barra-360`, `barra-390`, `barra-430`, `hazanas-todo`, `hazanas-intermedio`, `hazanas-nuevo`, `hazanas-menor`, `app-compartir-hazana`, `pieza-sesiones-anillas` y las otras 10 piezas (plan 17, revisadas contra el sketch 059 en el 17b). Sin comprobar: que el menú del teléfono ofrezca Instagram y que la imagen con la moneda dibujada en SVG se exporte en un iPhone real. |
| Criterio 2 | Los alumnos antiguos ven desde el primer día lo que ya ganaron | Cumplido con salvedad de CI | Antigüedad, sesiones y especiales se calculan con datos guardados (`loadAchievementFacts`, `achievement-summary.ts`, plan 05): 18 tests unitarios; con la fecha de estreno, lo ya ganado se ve y no avisa (`isNewStep`, `pendingAchievementNotices`, plan 01: 93 tests). El podio arranca en «×0» a propósito (D-08). Lo que de verdad ejecuta el SQL (`COUNT(DISTINCT date)`, el `<=` del día del estreno, el filtro por gimnasio) lo prueban solo `test/share/achievements.test.ts` (19 casos) y `test/share/achievement-splash.test.ts` (12 casos), escritos y NO corridos. |
| Criterio 3 | Está disponible el mismo día que el resumen del año | Cumplido con salvedad de despliegue | Todo viaja en el mismo milestone y sale en el mismo deploy que el resumen del año; no hay bandera ni fecha aparte. La fecha de estreno de las hazañas la escribe el primer paso de cierre de podios del servidor después del deploy (`ensureAchievementsLaunchDate`, plan 03) y el aviso solo la lee (plan 08). No se puede comprobar acá: depende de que el deploy conjunto ocurra y del primer ciclo real del servidor. La hoja de prueba lo cubre en el paso de teléfono (g y h). |

## 2. Decisiones D-01 a D-25

Estados: **Hecha** (comprobada con tests unitarios y de fuente en local), **Hecha, CI pendiente** (la parte que ejecuta SQL se prueba solo en integración, escrita y no corrida) y **Hecha, a confirmar en teléfono**.

| D | Plan | Estado | Dónde vive | Evidencia |
|---|---|---|---|---|
| D-01 | 01, 06, 09 | Hecha | `MEDAL_ORDER` (antigüedad, sesiones, especiales, podio) en `achievement-rules.ts` y en `achievement-types.ts` (app); `medals` sale con ese orden por el orden de propiedades del esquema | `share-achievement-rules.test.ts` 93; `achievement-types.test.ts` 13 (lee las reglas de la API); orden verificado con un Fastify de prueba (plan 06); caso 1 de `achievements.test.ts` |
| D-02 | 01 | Hecha | No existe medallita de Aura: `MEDAL_ORDER` tiene cuatro claves; el Aura sigue en `AuraChip` | `share-achievement-rules.test.ts` (constantes); `achievement-types.test.ts` |
| D-03 | 01 | Hecha | Racha, programas, El comienzo, Conquer, Desafío de la Barra y nivel no existen como familia: `ACHIEVEMENT_FAMILY` con cuatro | `share-achievement-rules.test.ts`; búsqueda de familias en `achievement-types.ts` |
| D-04 | 01, 05 | Hecha | `tenureStepMonths`, `nextTenureStepMonths`, `completedMonths` en `tenure-milestones.ts` (la misma definición de hito que el aviso de aniversario) y `stepAtLaunch` en `achievement-summary.ts` | `tenure-milestones.test.ts` 64 (30 nuevos, 34 viejos intactos); `share-achievement-summary-load.test.ts` 18 (el aniversario el mismo día del estreno no es nuevo); mutación (e) del plan 05 |
| D-05 | 01, 05, 06 | Hecha, CI pendiente | `SESSION_STEPS` (25, 50, 100, 150, 200) y `COUNT(DISTINCT date)` en `achievement-summary.ts` | `share-achievement-rules.test.ts` (mutación `SESSION_STEPS` con 75 cae 7); `achievement-types.test.ts`; `achievements.test.ts` casos 1, 4, 8d (`COUNT(*)` en vez de `DISTINCT` lo hace caer) |
| D-06 | 01, 05, 06 | Hecha, CI pendiente | `SPECIAL_STEPS` (1, 5, 10, 25) y la consulta `attendance → schedules → activities` con `is_special` | `share-achievement-rules.test.ts`; `achievements.test.ts` casos 3 y 8e; las visitas Wellhub con horario cuentan, las de `schedule_id` NULL no (supuesto del plan 05, pregunta 5 del UAT) |
| D-07 | 02, 03, 04, 05 | Hecha, CI pendiente | `olimpo-podium-rules.ts` (`buildPodiumRows`), `runOlimpoPodiumClose` (reutiliza `olimpoCountryEntries` + `olimpoTopRanks`), tabla `olimpo_podiums`, `readUserPodiums` | `olimpo-podium-rules.test.ts` 28 y `olimpo-podium-close.test.ts` 20 (unitarios, en verde); `test/aura/olimpo-podium-close.test.ts` 20 casos de integración (el podio guardado coincide con `getBoard`), NO corridos. Desvío del plan 04: la tabla sumada INCLUYE el Aura que te regalan, como la pantalla; la pregunta 3 del UAT lo confirma |
| D-08 | 02, 03, 04 | Hecha, CI pendiente | Mig 0387 `olimpo_podiums` + schema `olimpo-podiums.ts`; paso del tick `runOlimpoPodiumClose` (inserta y DESPUÉS marca); `PodiumKind`; sin recálculo del pasado | `0387-olimpo-podiums.test.ts` 11 casos (NO corrido); unit del cierre 20 con mutación (a) «marcar antes de insertar» que cae 4; `olimpo-podium-close.test.ts` 20 de integración (NO corridos); `lint:tenant` 0 y los seis lugares de tenancy en el mismo commit `cf060d3be` |
| D-09 | 10, 11, 12 | Hecha | `medalStatus`, `medalMissing`, `medalProgress` en `achievement-copy.ts`; moneda gris `coinSvg(..., 'gris')`; esqueleto de la barra con cuatro grises | `achievement-copy.test.ts` 46; `achievement-coin.test.ts` 29; captura `hazanas-nuevo` (Joaquín: todo gris); «×0» en las cuatro, decisión del planificador 4 |
| D-10 | 01, 05, 08 | Hecha, CI pendiente | `isNewStep` + estreno inclusivo (`<=`) en las consultas de sesiones y especiales | `share-achievement-rules.test.ts` mutación (b); `achievements.test.ts` casos 8d, 8e, 8f; `achievement-splash.test.ts` caso 5 (estreno hoy y sesión 100 hoy: nada). El `<=` en SQL se prueba solo en CI |
| D-11 | 05 | Hecha | Sin trato especial: se usa `users.created_at` tal cual | Supuesto del plan 05; el UAT lo deja a la vista (pregunta 4) |
| D-12 | 12, 16b | Hecha, a confirmar en teléfono | `AchievementMedals.vue` dentro de `MiTemploHeader.vue`, debajo del nombre; `--coin` calculado del ancho de la columna con `container-type` | `mi-templo-medals-source.test.ts` 20; medidas del DOM en Chrome: holgura mínima 8,0 px en 20 combinaciones (320, 360, 390, 430 × 5 alumnos), ninguna moneda pisa la ficha de Aura; capturas `barra-320`, `barra-360`, `barra-390`, `barra-430`. Sin medir en Safari ni en iOS 15 |
| D-13 | 12 | Hecha | `VeteranSeal.vue`, `veteran-seal.ts`, `tenure.ts` y sus dos tests borrados con `git rm`; `headerSubline` solo con la invitación de la foto | `mi-templo-header.test.ts` 10; `<automated>` del plan 12: 0 archivos con el sello fuera del test de fuente; búsqueda previa de usos en `src` |
| D-14 | 11 | Hecha, a confirmar en teléfono | `MisHazanasPage.vue` + `HazanaCards.vue` (cuatro tarjetas, qué es, cuánto falta, «Compartir»); `?hazana=` marca la tarjeta | `mis-hazanas-source.test.ts` 32; capturas `hazanas-todo`, `hazanas-intermedio`, `hazanas-nuevo`, `hazanas-menor`. Alto del esqueleto (208 px) estimado |
| D-15 | 10, 11 | Hecha | `MIS_HAZANAS_TITLE` en `achievement-copy.ts` | `achievement-copy.test.ts` 46; `mis-hazanas-source.test.ts` |
| D-16 | 01, 07 | Hecha, CI pendiente | `isShareableAchievementRef` (solo el escalón ACTUAL de antigüedad, sesiones y especiales); `validateRef` de `achievement-piece.ts` | `share-achievement-rules.test.ts` mutación (a) cae 2; `share-achievement-piece.test.ts` 6 (mutación `validateRef` generoso cae 4); `achievement-events.test.ts` 16 casos de integración (el ref de 25 con 200 sesiones da 400), NO corridos |
| D-17 | 01, 07 | Hecha, CI pendiente | `podiumRefs` / `podiumRefOf` (un ref por podio propio) y `SPECIAL_STEPS` (1, 5, 10, 25); el podio de otro alumno da 400 | `share-achievement-rules.test.ts`; `share-achievement-piece.test.ts` («podio de otro»); `achievement-events.test.ts` (NO corrido) |
| D-18 | 07 | Hecha, CI pendiente | `SHARE_PIECE_AURA.achievement = 2` en `aura/amounts.ts`; `recordShareEvent` de la 223 sin cambios (una sola vez por ref); la app no escribe el +2 (decisión del planificador 3) | `share-piece-kinds.test.ts` (`pieceAuraAmount`); mutación (f) del plan 05; `achievement-events.test.ts` (el +2 una sola vez, compartir de nuevo no suma), NO corrido |
| D-19 | 07 | Hecha | La invitación queda sin Aura: `SHARE_PIECE_AURA.invite` sigue en `null` | `share-piece-kinds.test.ts` (el `toEqual` de las constantes); `piece-copy.test.ts` y tests de la invitación sin tocar |
| D-20 | 01, 06, 10, 11, 15 | Hecha, CI pendiente | `withoutSharing` (sin `shareRef`, `isNew` en false) y `canShare` falso para menores; sin botón en `HazanaCards`; `achievementNoticeOf` devuelve null sin `canShare`; el proveedor del aviso corta por `minor` | `share-achievement-rules.test.ts`; `mis-hazanas-source.test.ts` (botón solo bajo `canShare`, mutación cae); `achievement-notice.test.ts` 15 (mutación del corte cae); `achievements.test.ts` caso 8 (seis subcasos) y `achievement-splash.test.ts` caso 8, NO corridos |
| D-21 | 01, 08, 15 | Hecha, CI pendiente | `pendingAchievementNotices` (lista ordenada, `pending[0]` por apertura) y `achievement-splash.ts` (proveedor `achievement`); `HazanaSplash.vue` y la rama en `SharePieceSplash.vue` | `share-achievement-splash.test.ts` 26 (mutación «el último de la lista» cae 4); `achievement-notice.test.ts` 15; `hazana-splash-source.test.ts` 15; `achievement-splash.test.ts` 12 casos de integración (el año va antes que la hazaña), NO corridos |
| D-22 | 11, 12, 13, 15, 17b | Hecha | El sketch 059 es el contrato visual: barra (S1), Mis hazañas (S2), pieza (S3), aviso (S4) | `.planning/sketches/059-mis-hazanas/`; capturas del plan 17 revisadas una por una por el orquestador en el 17b (`226-17b-SUMMARY.md`): igual al sketch, con dos ajustes (`3b404a011`) |
| D-23 | 09, 13, 14 | Hecha, a confirmar en teléfono | `coinSvg`, `haloSvg`, `contramarkSvg`, `coinDataUrl` en `achievement-coin.ts` (una sola fuente); la moneda se muestra como imagen, nunca como marcado insertado | `achievement-coin.test.ts` 29 (sin `<text`, ancho y alto explícitos); `compose-piece-card-achievement.test.ts` 19; capturas de las piezas. Colores bronce y cobre: a confirmar en teléfono |
| D-24 | 10 | Hecha | `ACHIEVEMENT_NAMES`: La Histórica, La Tenaz, La Aventurera, La Olímpica; los tests de las palabras prohibidas no encuentran ninguna | `achievement-copy.test.ts` 46 (gates de palabras prohibidas y de «La Histórica») |
| D-25 | 09 | Hecha, a confirmar en teléfono | `COIN_SYMBOLS.tenure` = reloj de arena; ninguna moneda lleva el búho | `achievement-coin.test.ts` («La Histórica lleva el reloj de arena», mutación del trazo cae); captura `pieza-antiguedad-anillas` |

## 3. Decisiones del planificador y de los ejecutores

Cada una tiene su pregunta en `226-UAT.md` (entre paréntesis, el número).

| # | Decisión | Motivo | UAT |
|---|---|---|---|
| 1 | La fecha de estreno es el «hoy» más temprano entre las zonas de las sedes y la escribe solo el paso del cierre de podios del tick; el aviso solo la lee | Ningún alumno puede quedar con un «día del estreno» que todavía no llegó en su sede; un GET no escribe estado | 22, 24 |
| 2 | Un podio es «nuevo» solo si es del último período cerrado de su tipo | Un alumno que no abre la app en dos semanas no recibe un aviso viejo; igual se ve y se comparte en «Mis hazañas» | 8 |
| 3 | El servidor manda cuánto Aura suma compartir; la app no escribe el +2 | Si cambia el monto cambia sin sacar versión de la app | 21 |
| 4 | Las monedas no ganadas dicen «×0» en las cuatro y son grises | Pedido de Franco (D-09), aplicado igual a las cuatro | 11 |
| 5 | Bronce para escalones bajos y cobre para altos (antigüedad desde 1 año, sesiones desde 100, especiales desde 5, podios desde 5); en la pieza de podio, cobre si fue 1.º | El dorado es del Aura; el cobre es una propuesta | 9 |
| 6 | La pieza no lleva foto; la contramarca con el número va en antigüedad, sesiones y especiales, no en el podio; el podio dice «2.º» y el pie «AURA SUMADA · 30 NOV AL 6 DIC» en un solo color | El sketch no pensó en foto; el total «×4» no corresponde a un podio puntual | 6, 16 |
| 7 | «Mis hazañas» muestra en el podio el último ganado («Último: 2.º de la semana del 30 de noviembre») y lista los últimos 10 con su «Compartir» | La posición en vivo no es un hecho guardado; cada podio es una pieza propia (D-17) | 17 |
| 8 | «Contamos desde mayo de 2026» solo en sesiones | Las especiales se registran desde julio, no desde mayo | 18 |
| 9 | Varias hazañas nuevas a la vez: una por apertura, primero el podio, después sesiones, especiales y antigüedad; el aviso del resumen del año va antes que cualquier hazaña | La lista completa queda para la 227 | 19 |
| 10 | La barra vuelve a pedir las hazañas cada vez que se entra a Mi Templo; tocar una moneda abre «Mis hazañas» con esa tarjeta marcada | Para que lo recién compartido o ganado se vea sin cerrar la app | 20 |
| 11 | Se borraron el sello de veterano y la línea de antigüedad (y su código) | La moneda de «La Histórica» los reemplaza (D-13) | 20 |
| 12 | La moneda se muestra como imagen, nunca como marcado insertado | Seguridad (T-226-22) y una sola fuente para pantalla y pieza | — (técnica) |
| 13 | Podio sin mínimo de alumnos ni de Aura | Que la moneda coincida con lo que se ve en el Olimpo | 1 |
| 14 | Quien se ocultó o no tiene plan en vigor no figura en el Olimpo y no gana podio | Coherente con la privacidad elegida | 2 |
| 15 | El Aura que te regalan SÍ cuenta para el podio (la tabla sumada del Olimpo la incluye; la de «recibida» es otra lista y no cuenta) | El cierre reutiliza el cálculo de la pantalla; si no coincidiera, el alumno vería un puesto distinto en cada lado (plan 04) | 3 |
| 16 | Sesiones por días distintos, no el número de Mi Templo | Lo decidió Franco (D-05) y es la misma definición del resumen del año | 4 |
| 17 | Las visitas de Wellhub a un horario de actividad especial cuentan en «La Aventurera» | Son asistencias a la actividad (plan 05) | 5 |
| 18 | La invitación a subir la foto queda en su propia línea entre el nombre y las monedas | Para no perder el empujón; margen de −8 px para no pisar las monedas | 7 |
| 19 | El aviso de podio convive con el aviso del lunes del Olimpo | Son avisos distintos; no se tocó el existente | 12 |
| 20 | El primer podio guardado es el del período en curso el día del estreno; un período con el servidor caído se pierde; con el Aura apagada no hay moneda de podio | Supuestos del CONTEXT | 13, 14, 15 |
| 21 | Fila de monedas adaptable (`--coin` de 25 a 34 px) y, si no entran, 2 × 2 en la misma columna | La fila de 177 px pisaba la ficha de Aura a 360 px (hallazgo del plan 16, arreglo del 16b); sin ajuste fino en iOS 15 | Teléfono (barra angosta, iOS 15) |
| 22 | Moneda de especiales: el metal usa la CANTIDAD en la pantalla y el aviso, y el escalón del ref en la pieza | Ambos dan lo mismo salvo que alguien salte un escalón (plan 15) | 9 |
| 23 | Si no carga el halo, la moneda o la contramarca, la pieza se rechaza entera («No se pudo cargar la moneda») | Nunca sale una imagen a medias (plan 14) | Teléfono (iPhone, SVG en el lienzo) |
| 24 | La hazaña no ofrece foto en la pantalla de compartir | Va con la decisión 6 | 6 |
| 25 | El +2 del aviso es la ficha animada de Aura y no la etiqueta fija del sketch; el podio lista hasta 10 con un botón cada uno; el pie del podio va en un solo color | Gustos del 17b | 16, 17, 21 |
| 26 | `onDuplicateKeyUpdate` conserva la fila ya guardada: el podio refleja el primer cierre | Un cierre repetido no pisa lo guardado (plan 03) | 14 |
| 27 | Un menor ve las monedas y la lista de podios (texto), sin botón | D-20 | Teléfono (menor) |

Desvíos de orden en el plan 15 (`onShareAchievement` antes de `onOpenYear`, `withTimeout` dentro de `loadAchievementNotice`) y el cambio retrocompatible de `loadImage(src, size?)` en el plan 14: no cambian lo que ve el alumno.

## 4. Lo que no se probó en local

1. **Tests de integración de la API: escritos y NUNCA corridos.** Necesitan MySQL y corren solo en CI. Su primer resultado será el de CI. Si alguno cae, mirar primero los puntos señalados en cada SUMMARY.

| Archivo | Plan | Casos | Qué vigila que el unitario no puede |
|---|---|---|---|
| `test/migrations/0387-olimpo-podiums.test.ts` | 02 | 11 | Columnas, UNIQUE de cuatro columnas, FKs y cascada contra la tabla real |
| `test/aura/olimpo-podium-close.test.ts` | 04 | 20 | Ventanas cerradas, zonas (Madrid y Auckland), tenancy, comparación con `getBoard`, estreno inclusivo, corrida concurrente (si CI muestra un bloqueo repetido, empezar por el caso 14) |
| `test/share/achievements.test.ts` | 06 | 19 | `COUNT(DISTINCT)`, estreno inclusivo en SQL, menor sin `shareRef`, otro gimnasio |
| `test/share/achievement-events.test.ts` | 07 | 16 | Refs válidos e inválidos, +2 una sola vez, el caso 15b (sesiones del gimnasio 2 para un alumno del 1: si choca una restricción, es el único punto a revisar) |
| `test/share/achievement-splash.test.ts` | 08 | 12 | Un aviso por apertura, estreno inclusivo, compartida no avisa, menor, otro gimnasio |

   Total: 78 casos escritos. Cada uno se tipó aparte con `tsconfig.test-check.json` (0 errores en los archivos propios), porque `check.sh api` no tipa los tests.

2. **El primer cierre real de podios.** Nada del servidor se corrió contra datos reales. La semana que sigue al deploy es la primera prueba de que se guardan los puestos y de que `olimpo_podiums` se llena.
3. **El costo del aviso en cada apertura.** `loadAchievementFacts` hace sus lecturas indexadas en paralelo (T-226-21); no se midió. Anotado para mirar la primera semana.
4. **La pieza en un teléfono y en Instagram:** nitidez de la moneda, posición de la franja del código frente a la barra de la historia, lectura del número grande (el espaciado de −.03 em se vio bien en la captura).
5. **El SVG dibujado en el lienzo de un iPhone real.** WebKit puede «manchar» el lienzo con un SVG y entonces no se exporta el JPEG (T-226-29). El compositor ya rechaza y ofrece «Reintentar», pero no se probó.
6. **La barra a 360 y 320 px y en iOS 15.** Se midió en Chrome; Safari no se pudo medir desde WSL. En iOS 15 (o menos) no existen `cqw` ni `@container`: queda la base de 28 px con la fila que baja de línea cuando no entra, sin ajuste fino.
7. **Los colores bronce y cobre en un teléfono real** y la lectura de la moneda como imagen dibujada junto al nombre.
8. **Las comparaciones de «lo que no tenía que moverse»** (plan 17): 3 de 5 idénticas byte a byte; `ano/medio-1` salió distinta una vez (67 píxeles, máx. 1 de 255) y idéntica al repetirla (ruido de Chrome); la invitación difiere en 45 píxeles de 2.073.600 (máx. 2 de 255, dentro de una caja de 8 × 8 en el borde del «3»), de forma reproducible. Sospecha fuerte pero no demostrada: la captura base es más vieja que las de la 225.1 y entre ambas cambiaron `compose-piece-card.ts`, `piece-card-layout.ts` y `piece-copy.ts`; la 226 no tocó la rama de la invitación (`git diff 2a40e1954..HEAD`). Para tener certeza habría que sacar la invitación en `2a40e1954` en otro worktree.

### Suite local (plan 17, estado final)

| Verificación | Resultado |
|---|---|
| API unit | 95 archivos: 93 en verde y 2 rojos por `sharp`; 2919 de 2919 tests en verde |
| App vitest completo | 254 archivos: 253 en verde y 1 rojo; 5564 de 5566 tests en verde |
| App, `src/modules/share` tras el 17b | 45 archivos, 1307 tests en verde |
| `check.sh api` / `check.sh app` | `api total 5 nuevos 0` / `app total 8 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0`, allowlist sin tocar |
| Prettier (43 archivos de la API) y ESLint (50 de la app) | limpios |
| Rojos ajenos a la fase | `test/unit/olimpo-notice.test.ts` y `test/unit/profile-photo-reencode.test.ts` (faltan `sharp` en este `node_modules`, se instala en CI); `test/level-display.test.ts` (2 tests: el nivel «kairos» sumó un sexto nivel y el test espera 5; viene de antes de la fase) |
| Rojo de la fase, arreglado | `share-period-summary-load.test.ts` (candado de la 225.1) fallaba porque `achievement-summary.ts` también contiene `.from(completedSessions)`; commit `61490da6c` (reversible con `git revert` si se prefiere cambiar la fuente) |

## 5. Deuda anotada

- La invitación difiere 45 píxeles de una base vieja (ver sección 4, punto 8). Sin acción hasta decidir si se quiere certeza.
- `test/unit/olimpo-podium-close.test.ts` (plan 03) tiene dos errores de tipo según `tsconfig.test-check.json`: `(289,42) TS7006` y `(438,31) TS2835`. No afectan a `check.sh api` ni a vitest.
- Comentario viejo en `share-achievement-summary-load.test.ts` (plan 05): dice que la constante «hoy es null»; ahora vale 2 y el `vi.mock` quedó redundante pero inofensivo.
- Comentario viejo en `useUserStore.ts:69` («gatea el sello de veterano», plan 12). `memberSince` sigue en uso por la guía de nuevos socios.
- Un cierre con una fecha de estreno guardada que no es una fecha válida no guarda nada y deja un `log.warn` por tick (plan 03). Hoy solo este mismo paso la escribe.
- Aura tardía dentro de un período ya cerrado no se refleja en el podio guardado: se conserva el primer cierre. Si más adelante se quiere reflejarla, cambia el `set` del `onDuplicateKeyUpdate`.
- Los botones de variantes de la pantalla de demo (`.hd__nav`) se salen por la derecha a 320, 360 y 390 px. Es de la demo de desarrollo, no de la app.
- El alto del esqueleto de «Mis hazañas» (208 px) y la lista larga de podios son estimaciones: mirar en teléfono.
- El título del `it` de `ENTRADAS_BASELINE` decía 652 desde la fase 223; se alineó con el número real (658, plan 06).
- El plan 05 no corrió los tests vecinos de la 225.1 y dejó uno en rojo hasta el plan 17: para próximas fases, correr toda la carpeta `test/unit` de la API al tocar un candado de lectura.
- Barra más alta cuando las monedas pasan a 2 × 2 (145 px en vez de 96): solo en 320 px de ancho.
- `ROADMAP.md`, `STATE.md` y `REQUIREMENTS.md` no se tocaron en toda la fase (los casilleros de los planes en el ROADMAP siguen sin tildar): los actualiza el orquestador.

## 6. Para la fase 227

Queda listo, sin cambiar reglas:

- **La lista ordenada de avisos pendientes.** `pendingAchievementNotices` (`achievement-rules.ts`) devuelve todas las hazañas nuevas, sin presentar ni compartir, en el orden podio → sesiones → especiales → antigüedad (podios más nuevos primero, y a igual fecha el mes antes que la semana). El proveedor de la 226 solo toma `pending[0]`.
- **El aviso de una hazaña por props.** `HazanaSplash.vue` recibe una sola hazaña (`notice`) y emite `share` y `dismiss`, sin stores ni red; `achievementNoticeOf(ref, data)` arma esos datos. La demo `/hazanas-demo?vista=aviso` los muestra de a uno.

Falta, y es de la 227:

- El carrusel que muestre varios avisos juntos y se pase deslizando (hazañas, «Mi semana», «Mi mes»).
- Su contrato: hoy `GET /api/communications/me/prompt` devuelve una sola pieza (`kind: "achievement"`, `ref` en `pending[0]`). Para mostrar varias hay que tocar `resolveSplashPiece` y el contrato de ese pedido, que la 226 no toca.
- Quitar el bloque «Tus sesiones» de Mi Templo, las piezas `week` y `month` y el grupo de prueba (ya anotado en el MILESTONE).
- No se debe tocar `.planning/phases/227-*` desde la 226.
