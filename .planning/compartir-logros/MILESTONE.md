# Milestone: Compartir logros y resumen del año (fases 223-227)

Origen: conversación con Franco del 2026-12-09, sobre el prompt por etapas propuesto la semana anterior. Corre fuera de v6.1, igual que Comunidad 2. No se tocó `STATE.md` ni `REQUIREMENTS.md`, que siguen siendo de v6.1.

"Compartir logros", "resumen del año" y "cucardas" son nombres de trabajo. Los nombres que ve el alumno se deciden en el discuss de las fases 223, 225 y 226, con palabras de la narrativa de El Templo (nada de "Wrapped", "ranking", "clase", "promo").

## Objetivo

Que los alumnos puedan compartir sus logros de El Templo en redes, y que eso sea el principal canal de invitación. El botón de compartir y el resumen del año de cada alumno se estrenan juntos; después el alumno puede compartir otros logros en cualquier momento.

## Decisiones ya tomadas por Franco (2026-12-09)

- El resumen del año es simple y compartible en redes.
- No se muestran datos por meses a quien tiene membresía desde antes de que la app contara las asistencias.
- El botón de compartir logros está disponible al mismo tiempo que el resumen del año, no después.
- Son cuatro fases. Medir antes de diseñar y leer el resultado después no son fases: lo primero se reparte en los discuss y lo segundo es una consulta en la fecha que se fije.
- Todo lo demás se resuelve en el discuss de cada fase.

Sumadas en el discuss de la 223 (2026-12-09):

- No hay fecha de estreno ni fecha de corte: "lo vamos a ir haciendo y cuando esté listo estará listo". No armar cronogramas.
- Se suma la fase 227, "Mi semana en El Templo" y "Mi mes en El Templo": resumen de sesiones, minutos entrenados, ejercicios más realizados y zonas entrenadas, con una foto propia y los datos encima, al estilo de Strava.
- Ese resumen aparece a pantalla completa al abrir la app, para incentivar el uso, y además vive en un lugar fijo (Franco sugirió alguna parte de Ágora).
- Compartirlo suma Aura, una sola vez por cada semana o mes compartido.
- Compartir puede sumar Aura en cualquier pieza, una vez por pieza, con un ícono tipo pickup. Fijado: +2 la semana y +2 el mes. El resumen del año, los logros y la invitación simple se deciden en su fase.
- El código de invitación pasa a ser NOMBRE-APELLIDO, con -2, -3 si se repite, y mostrarlo en la imagen es opcional. Deshecho en la 224 (D-07): vuelve el código anterior, por ejemplo FRAN-7K2Q.
- En la historia de Instagram todo pasa por la cuenta de la sede (@eltemplomdp, @eltemplobcn); en WhatsApp, por el link. Un solo camino por canal, para no cargar la pieza.
- Los menores de 18 no tienen piezas para compartir.

El detalle de la 223 está en `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md`.

## Datos de partida (producción, solo lectura, 2026-12-09)

Refrescar antes de usarlos; no hace falta medirlos de cero.

- Las asistencias con fecha empiezan el 4 de mayo de 2026 (antes hay 5 filas sueltas). Las sesiones completadas y los movimientos de Aura arrancan igual. Un documento interno dice "desde el 18/03"; la base dice 4 de mayo.
- Enero a abril de 2026 no existe para nadie. De 916 alumnos activos, 429 ya estaban antes de mayo y 487 entraron desde mayo.
- La fecha de ingreso (`users.created_at`) es la real y llega hasta 2022, salvo 367 importados el 2026-03-16 sin fecha real, de los que 5 siguen activos.
- No se guarda historial de rachas (solo la actual y la más larga), ni historial de niveles, ni marcas con números. `conquer_sessions` tiene 0 filas.
- Asistencias desde mayo entre los activos: 10 con ninguna, 189 con 1 a 9, 168 con 10 a 24, 229 con 25 a 49, 253 con 50 a 99, 67 con 100 o más.
- 23 activos tienen menos de 18 años y 12 no tienen fecha de nacimiento.
- En mayo hay 4.719 asistencias y 4.799 sesiones completadas: son dos conteos distintos de "sesión". Las visitas de Wellhub no generan sesión completada.

## Lo que ya existe en el sistema

- Invitaciones (fase 194): link por alumno `app.eltemplo.org/invitacion/CÓDIGO`, 3 accesos gratis en 10 días hábiles, cupo de 2 invitaciones por mes. El link no registra quién lo abre y no muestra imagen al pegarlo en WhatsApp. En Android no abre la app (falta la huella de Play).
- Piezas sueltas de logro: sello de veterano a los 3, 6 y 12 meses, hitos de racha, antigüedad, niveles, peldaños de Conquer. No existe el concepto "logro".
- Única imagen compartible: la del Desafío de la Barra, armada dentro de la app (`el-templo-app/src/modules/bar-challenge/composables/useImageComposer.ts`, canvas de 1080x1920) y compartida con `@capacitor/share` (`pages/Resultado.vue`). No lleva código ni link.

## Método

- Una fase GSD por tanda. Rama única `feat/compartir-logros` en el worktree `/home/franco/projects/et-compartir-logros` (base `origin/master` `679eebd6e`, 2026-12-09). Fases secuenciales.
- Cada fase pasa por discuss antes de planificar. Las decisiones de cada discuss están listadas abajo: se preguntan una por una, en lenguaje llano y con ejemplo.
- Las fases 223, 225 y 226 llevan sketch (`/gsd-sketch`) con direcciones de arte distintas, vistas dentro del marco real de una historia.
- Planifica el modelo caro; ejecutan `gsd-executor` en `model: sonnet`, secuenciales. El orquestador verifica tras cada plan.
- Sin push sin OK de Franco. Staging-first. Sin bump de versión de la app dentro de las fases.
- Migraciones: `origin/master` y `origin/staging` llegan a la **0381** (2026-12-09). Re-verificar contra ambos y contra los worktrees con trabajo sin subir antes de escribir cada migración y antes de cada push.
- Las cuatro fases salen juntas: el botón de compartir no se publica sin el resumen del año, ni al revés.

## Fases

| Fase | Tanda | Estado |
|---|---|---|
| 223 | La función de compartir y sus piezas por canal | Ejecutada 17 de 17 planes (2026-12-10). Falta la prueba en teléfono real (`223-UAT.md`) |
| 224 | La llegada del invitado | Ejecutada 16 de 16 planes (2026-12-10). Falta la prueba en teléfono (`224-UAT.md`), los tests de integración en CI y, para que el link abra la app, la huella de Play, el perfil de Apple, nginx y un build |
| 225 | El resumen del año | Discutida el 2026-12-10 (`225-CONTEXT.md`): "Mi año en El Templo", hasta 5 tarjetas compartibles. Falta sketch |
| 226 | Logros para compartir en cualquier momento | Discutida el 2026-12-11 (`226-CONTEXT.md`): cuatro medallitas debajo del nombre (antigüedad, sesiones, actividades especiales, podio) y la pantalla «Mis hazañas». Sketch 059 cerrado: monedas, «La Histórica», «La Tenaz», «La Aventurera», «La Olímpica». Falta planificar |
| 227 | Mi semana y Mi mes en El Templo | Sumada el 2026-12-09 en el discuss de la 223. Sin discutir. Requiere sketch |

## Decisiones que resuelve cada discuss

### 223 — La función de compartir

- Fecha de estreno y fecha de corte de los datos. El milestone se creó el 9 de diciembre: hay que ver qué camino de entrega llega (versión nueva en las tiendas o link) y cuántos días lleva cada uno.
- Cómo es el gesto: uno solo para cualquier pieza (el resumen, un logro).
- Dónde vive el botón en la app.
- Qué lleva la pieza: código de invitación, link, nombre, foto.
- Diferencia por canal: en una historia de Instagram la imagen no se toca; en WhatsApp lo que se toca es un link con vista previa. Probarlo en teléfono real antes de decidir.
- Privacidad: menores, nombre y foto en una imagen pública.
- Nombre de la función.
- Material que aporta Franco: capturas de lo que los alumnos ya publican por su cuenta, incluidos los resúmenes de fin de año de otras apps.

### 224 — La llegada del invitado

- Qué recibe el desconocido que llega por una pieza compartida.
- Cómo convive con el cupo de 2 invitaciones por mes: una historia la ven cientos.
- Qué muestra la página de llegada según la pieza que lo trajo.
- Con qué números se considera que funcionó, contra el embudo de Invitaciones de hoy.
- Heredadas de la 223: escribir el código a mano en la app, qué responde el staff por Instagram y cómo carga la invitación con el código, botones de descarga en la página de llegada, y qué pasa con el cupo si alguien adivina un código NOMBRE-APELLIDO.

### 225 — El resumen del año

- Cómo se dice el período ("desde mayo") sin que parezca un año incompleto.
- Una sola pieza para todos, sin meses y con la antigüedad, o dos versiones. Con dos versiones, los alumnos más antiguos reciben la más pobre.
- Qué datos lleva, entre los que se pueden calcular igual para todos. Para cada candidato, mirar qué le sale al que menos vino, al del medio y al que más.
- Qué definición de "sesión" se usa, para que coincida con Mi Templo. Comprobarlo con el resumen de 20 alumnos reales.
- Piso: desde cuántas sesiones se recibe resumen, y qué ve quien no llega (199 de 916 tienen menos de 10).
- Qué pasa con alumnos de Wellhub, con pausa o que cambiaron de sede.
- A quiénes se les manda primero como ensayo y cómo se avisa el estreno.
- Nombre del resumen.
- Cuánta Aura suma compartirlo (la semana y el mes suman +2).

### 226 — Logros para compartir en cualquier momento

- Qué logros se pueden compartir en el estreno, según cuántos alumnos los tienen y según lo que la gente ya publica.
- Qué pasa con lo ya ganado por los alumnos antiguos.
- Si el centro de logros reemplaza la barra de nombre, antigüedad y Aura.
- Nombres de los logros.
- Cuánta Aura suma compartir un logro, y si la invitación simple suma algo.

### 227 — Mi semana y Mi mes en El Templo

- **Decidido por Franco (2026-12-10):** «Mi semana» y «Mi mes» también llevan los ejercicios estimados de la 225 (dominadas, minutos de vertical, minutos de plancha, sentadillas, «+ de N»). Reutilizar `el-templo-api/src/modules/share/year-exercises.ts` + `year-exercise-rules.ts` + `year-exercise-lines.ts`: hoy la ventana está fija en el año (`YEAR_FIRST_DAY`/`YEAR_LAST_DAY`); hay que pasarla como parámetro (desde, hasta) y revisar las escalas y mínimos para una semana o un mes (una semana da números chicos: probablemente sin «+ de» y con otros mínimos). Relevamiento en `RESEARCH-ejercicios-y-porcentaje-del-ano.md`.

Datos relevados en el código el 2026-12-09 (sin consultar producción):

- Sesiones: se pueden contar para todos desde `completed_sessions`, que es lo que usa Mi Templo. Las visitas de Wellhub no generan fila.
- Minutos, ejercicios y zonas: solo existen para quien hace la sesión con la app abierta y marca ejercicios. Quien solo pasa el QR tiene la sesión contada con 0 minutos y sin ejercicios.
- La silueta del cuerpo ya existe (`el-templo-app/src/components/anatomy/BodyFigure.vue`). El cálculo de zonas por alumno y por período no existe.
- Ya hay un push "Tu resumen semanal" los sábados a las 15:00, con texto fijo y sin números, y un endpoint `GET /progression/weekly-summary` que nadie usa en la app.

Decisiones del discuss:

- Qué se muestra a quien solo pasa el QR: lo que se dio en la sesión a la que fue (planificación del día y duración del horario) o solo lo que la app registró.
- Medir antes en producción qué parte de las sesiones son de QR y qué parte se hacen con la app.
- Cuándo cierra la semana y cuándo salta la pantalla; qué pasa con el push del sábado.
- Desde cuántas sesiones hay resumen, y qué ve quien no llega.
- El lugar fijo es una tarjeta arriba de todo en Ágora, con la opción semanal y la mensual (decidido por Franco en el discuss de la 223).
- Decidido por Franco (2026-12-09): la pieza lleva las sesiones y, bajo el rótulo "CON MAYOR INTENSIDAD", las 3 o 4 rutas más trabajadas (máximo 4). El mapa de músculos resalta lo que trabajan esas rutas. Sale de lo que se dio en las sesiones a las que fue el alumno. Falta definir cómo se mide "más trabajada".
- Si el resumen compartido lo ven otros alumnos dentro de Ágora (idea de Franco, "tal vez").
- **Decidido por Franco (2026-12-11): los avisos acumulados se muestran juntos, y se construye en esta fase.** Cuando al abrir la app hay varios avisos pendientes (hazañas de la 226, «Mi semana», «Mi mes»), mostrarlos en una sola pantalla y pasarlos deslizando en horizontal, en vez de uno por apertura (regla actual: D-09 y D-10 de la 223, D-21 de la 226). El resumen del año queda afuera: es por única vez y va solo. Ejemplo del problema: un lunes 1 de mes pueden juntarse «Mi semana», «Mi mes», el podio de la semana, el podio del mes y un escalón de sesiones, o sea cinco aperturas para verlos todos, y el aviso del podio vence antes. Va con esta fase porque semana y mes son los que acumulan todas las semanas, y acá se toca igual el mecanismo de avisos. A decidir: cuántos como máximo, en qué orden, si «Ahora no» cierra todos, si se marcan como vistos todos o solo los que se llegó a ver. La 226 lo deja preparado: el servidor arma la lista ordenada de hazañas pendientes (hoy muestra la primera) y el aviso de hazaña es un componente que recibe una hazaña por parámetro.

- **Pedido de Franco (2026-12-11): grupo de prueba antes de abrir a todos.** Cuando el build llegue a las tiendas, la parte de compartir la usan primero solo los alumnos elegidos como «de prueba»; después, con un botón en el admin, se abre a todo el resto. Es para probar las funciones de compartir en teléfonos reales. Reemplaza lo decidido en la 225 («sale para todos sin grupo de ensayo»). Relevado en el código: no existe ningún mecanismo de usuarios de prueba; sí existe una sola puerta en el servidor que decide quién puede compartir (`resolveEligibleViewer` en `el-templo-api/src/modules/share/service.ts`, hoy: alumno y mayor de 18) y los avisos pasan por `resolveSplashPiece`; la app ya sabe ocultar «Compartir» cuando el servidor dice que no (caso de los menores, `canShare: false` en la ruta de hazañas de la 226). Propuesta de Claude: quien no es de prueba se trata como hoy se trata a un menor (ve sus monedas y «Mis hazañas», sin «Compartir», sin avisos y sin resumen del año) hasta que se abre a todos. A decidir en el discuss: (1) qué ven mientras tanto los que no son de prueba, las monedas sin «Compartir» o nada nuevo; (2) que la invitación a un amigo, que ya existía antes del milestone, les siga funcionando como hoy; (3) qué pasa con los avisos el día que se abre a todos (lo ganado durante la prueba puede avisar todo junto); (4) cómo se eligen los de prueba en el admin (buscador de alumnos); (5) que la cuenta con la que Apple y Google revisan la app sea de prueba; (6) si el mecanismo queda para funciones futuras (preferencia de Franco: permanente antes que temporal que hay que apagar).

- **Decidido por Franco (2026-12-11): sale de Mi Templo el bloque «Tus sesiones».** Es el bloque que hoy dice «3 sesiones esta semana», muestra los siete días (L M M J V S D) y abajo «114 sesiones totales en El Templo». Se elimina como parte de esta fase. En el código es `WeekStrip.vue` (el total sale de `sessionsTotalCaption`, con `totalSessions` de `progression/routes.ts`). Al planificar: ver qué más usa ese componente y sus datos antes de borrarlo, y qué queda en su lugar en la pantalla (la tarjeta de «Mi semana» de esta fase es candidata). Efecto bueno: desaparece la diferencia entre el total de Mi Templo (cuenta sesiones registradas) y la moneda «La Tenaz» de la 226 (cuenta días con sesión), que era una de las preguntas del UAT de la 226.

## Viaja con el milestone: estiramiento con 5 minutos para sumar Aura (Franco, 2026-12-11)

No es una fase: sale en la misma versión de la app que el milestone, y lo toma el plan que arme la versión (la 227 si no hay otro).

- El mínimo para que el estiramiento post-clase sume Aura pasa de 3 a 5 minutos. Va en el servidor y en la app al mismo tiempo: la app tiene el número escrito (`el-templo-app/src/modules/training/utils/stretchSession.ts`, `STRETCH_AURA_SECONDS = 180`, y los textos "Con 3 minutos sumás AURA" y "Todavía no llegaste a los 3 minutos" en `StretchPlayer.vue`). Si se sube solo el servidor, la app promete Aura a los 3 minutos y no la da. En el servidor: `STRETCH_AURA_MIN_SECONDS` en `el-templo-api/src/modules/sessions/stretch-service.ts`.
- Dato de prod (2026-12-11, últimos 30 días): de 81 estiramientos terminados, el promedio dura 280 segundos (4 min 40 s), o sea menos de 5 minutos. Avisarle a Franco cuántos alumnos van a quedar sin Aura con el mínimo nuevo, y revisar si alguna rutina dura menos de 5 minutos (`stretch_offers.planned_seconds`): con esa rutina nadie podría llegar.
- El tope de 10 estiramientos con Aura por mes ya sale antes, solo en el servidor. Con la app nueva, que el reproductor no diga "Ya sumás AURA al terminar" a quien ya llegó al tope del mes.

## Después del estreno

No es una fase. En la fecha que se fije en el discuss de la 224, Claude corre las consultas y arma el informe: qué parte abrió su resumen, qué parte lo compartió y por qué canal, cuántos reclamaron un número, y cuántos desconocidos abrieron, activaron y vinieron, contra el embudo de Invitaciones medido en la 224.

## Qué muestra que salió bien, fuera de Franco y de Claude

- Alumnos: qué parte de quienes abren su resumen lo comparte, y cuántos reclaman un número mal.
- Instagram: historias que etiquetan a El Templo esa semana contra una semana normal.
- Desconocidos: aperturas del link, accesos activados y primera sesión, contra el embudo de Invitaciones de hoy.
- Terceros: el depurador de vista previa de Meta/WhatsApp y teléfonos reales.
- Recepción: gente que llega diciendo "vi la historia de tal".

## Fuera de este milestone

- Datos por meses para alumnos anteriores a mayo de 2026.
- Importar asistencias de la app vieja.
- Cobros, tickets o cambios al plan Invitación más allá de lo que decida la fase 224 sobre el cupo.
