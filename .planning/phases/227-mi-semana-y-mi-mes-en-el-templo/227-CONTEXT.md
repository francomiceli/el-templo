# Phase 227: Mi semana y Mi mes en El Templo - Context

**Gathered:** 2026-12-11
**Status:** Ready for UI-SPEC (`/gsd-ui-phase 227`) y después planificar. Sin sketch: Franco revisa los diseños en el UAT, al final.

<domain>

## Phase Boundary

Al cerrar cada semana y cada mes, el alumno que entrenó lo suficiente ve su resumen («Mi semana», «Mi mes») al abrir la app y en una tarjeta arriba de Ágora, y lo comparte con una foto suya o un relieve, con +2 de Aura por cada uno.

Buena parte ya está hecha por las fases 223, 225, 225.1 y 226 (ver «Qué ya existe» en `<code_context>`). **Esta fase conecta lo que hay y suma lo que falta:**

1. Registrar `week` y `month` como piezas que se pueden compartir, con su Aura, y la ruta que le entrega a la app los datos reales de la semana y del mes.
2. El aviso al abrir la app después del cierre de la semana y del mes.
3. La tanda de avisos: cuando hay varios pendientes (hazañas de la 226, «Mi mes», «Mi semana») se muestran juntos y se pasan deslizando.
4. La tarjeta arriba de todo en Ágora, con la semana y el mes.
5. El grupo de prueba: lo de compartir lo usan primero los alumnos elegidos, y un interruptor en el admin lo abre a todos.
6. Sacar de Mi Templo el bloque «Tus sesiones».
7. Sacar el push de los sábados «Tu resumen semanal».
8. Viaja con la versión: el estiramiento suma Aura desde 5 minutos (hoy 3).

No entra: Aura por racha de asistencia en la semana, que otros alumnos vean el resumen de un compañero dentro de Ágora, video, rutas y mapa de músculos, un push nuevo para el resumen.

</domain>

<decisions>

## Implementation Decisions

Todas son de Franco (2026-12-11) salvo las marcadas como de Claude.

### Lo que ya viene decidido de fases anteriores (no se vuelve a discutir)

- **Ventanas:** semana de lunes a domingo, mes calendario, con la fecha local de la sede (225.1 D-17). Referencia de la semana = su lunes `YYYYMMDD`; del mes = `YYYYMM`.
- **Contenido de la pieza:** títulos «MI SEMANA» y «MI MES», las sesiones como dato grande (días distintos con sesión, 225.1 D-18) y debajo hasta 4 ejercicios estimados «+ DE N» (225.1 D-10 a D-13, UAT 2 y 11: «SQUATS»). Una sola escala para semana y mes, desde 10 repeticiones o 1 minuto (225.1 D-15). Si ningún ejercicio llega al mínimo, solo las sesiones.
- **Sin rutas ni mapa de músculos** (225.1 D-14 anuló 223 D-34 y D-36). El criterio 3 del ROADMAP («minutos, ejercicios más realizados, zonas») y `MILESTONE.md` línea 22 quedaron viejos: valen las piezas de la 225.1.
- **Mínimos:** pieza de semana desde 2 sesiones, de mes desde 4 (UAT 225.1, puntos 10 y 10b).
- **Foto y fondos:** foto propia opcional, elegida dentro de la app, no se sube; sin foto, tres relieves (anillas, barra, atleta) y se recuerda el último elegido; el aviso usa ese (223 D-12, D-13, D-33; 225.1 D-02 a D-09; UAT 3).
- **Compartir:** abre el menú del teléfono, un solo botón (223 D-29 a D-31).
- **Aura:** +2 por cada semana y +2 por cada mes compartido, una sola vez por cada uno, al tocar «Compartir», mostrado con el ícono pickup (223 D-22 a D-24, D-31).
- **Quién:** los menores quedan afuera, sin botón ni avisos (223 D-20). Los adultos ocultos de la comunidad comparten igual (223 D-21).
- **El resumen del año va solo**, fuera de la tanda de avisos (Franco, 2026-12-11).

### Cuándo salta el aviso

- **D-01 Semana:** el aviso de «Mi semana» aparece la primera vez que el alumno abre la app después del cierre del domingo y sigue vigente **toda la semana siguiente** (de lunes a domingo). Pasada esa semana ya no sale: lo reemplaza el de la semana nueva. Las semanas viejas no se acumulan. Ejemplo: semana del 7 al 13; si abre la app el miércoles 16, lo ve; si recién abre el lunes 21, ya no.
- **D-02 Mes:** el aviso de «Mi mes» vale **los primeros 10 días** del mes siguiente. Después solo se encuentra en la tarjeta de Ágora. Ejemplo: noviembre avisa del 1 al 10 de diciembre.
- **D-03 El push de los sábados se elimina.** Hoy sale a las 15:00 a todos («Tu resumen semanal · Mirá lo que tu constancia construyó esta semana»), sin números y antes del cierre. Se saca el envío y no se reemplaza por otro push: el alumno se entera al abrir la app o al entrar a Ágora. (Franco descartó la opción de pasarlo al lunes con datos.)
- **D-04 Quien no llega al mínimo no ve nada:** ni pieza, ni aviso, ni tarjeta (ver D-11). Esto reemplaza la idea original de «que cada alumno lo vea al menos una vez por semana» (223 D-10 y el «A resolver» del ROADMAP). Dato: casi 1 de cada 3 alumno-semanas tiene un solo día de entrenamiento.

### La tanda de avisos (varios pendientes juntos)

- **D-05** Todos los avisos pendientes se muestran **juntos, sin tope**, en una sola pantalla que se pasa deslizando en horizontal, con una señal de cuántos hay (puntitos o similar). En el peor caso son unos 5: podio de la semana, podio del mes, moneda de sesiones, «Mi mes», «Mi semana».
- **D-06 Orden: primero las hazañas**, después «Mi mes», al final «Mi semana». Entre las hazañas vale el orden que ya arma la 226 (podios, sesiones, especiales, antigüedad). Motivo: lo primero es lo único que ve seguro quien cierra rápido, y las hazañas pasan pocas veces.
- **D-07 «Ahora no» (o cerrar) cierra la tanda entera y todos se dan por vistos**, también los que no llegó a deslizar. No vuelven a saltar. Los sigue encontrando en Ágora (semana y mes) y en «Mis hazañas».
- **D-08 Después de compartir uno, vuelve a la tanda parado en el siguiente**, con el compartido marcado (+2 de Aura). Puede seguir compartiendo o cerrar.

### La tarjeta en Ágora y Mi Templo

- **D-09** La tarjeta va arriba de todo en Ágora, con la opción semanal y la mensual (223). Muestra **la última semana cerrada y el último mes cerrado**, los mismos del aviso, con «Compartir». La semana cambia cada lunes y el mes cada día 1. No muestra la semana en curso.
- **D-10** La tarjeta sigue mostrando el mes cerrado durante todo el mes siguiente, aunque el aviso del mes ya haya vencido a los 10 días (D-02), y la semana cerrada aunque el alumno haya cerrado el aviso.
- **D-11 Si no hay nada para compartir, la tarjeta no aparece.** Franco eligió esto antes que una tarjeta de aliento («con 2 sesiones tenés tu resumen»).
- **D-12 Mi Templo:** se borra el bloque «Tus sesiones» (`WeekStrip.vue`: «3 sesiones esta semana», los siete días y el total) y **no queda nada en su lugar**; sube lo de abajo. «Mi semana» vive solo en Ágora y en el aviso.

### Grupo de prueba

- **D-13 Mientras dura la prueba, quien no es de prueba ve las monedas y «Mis hazañas», pero nada de compartir:** sin botón «Compartir», sin avisos al abrir, sin tarjeta en Ágora y sin resumen del año. Es el mismo trato que hoy recibe un menor. Reemplaza 225 D-17 («sale para todos sin grupo de ensayo»).
- **D-14 La invitación a un amigo sigue funcionando para todos.** Para Franco es obvio («¿por qué no podrían invitar?»). El grupo de prueba no puede bloquear la pieza `invite`.
- **D-15 En el admin, dentro de Comunicaciones:** un control para elegir quiénes ven todo (los alumnos de prueba) y, aparte, otro interruptor que lo abre a todos. Palabras de Franco: «un interruptor en comunicaciones que me permita elegir quiénes ven todo y luego otro interruptor que permita todo».
- **D-16 El día que se abre a todos:** las hazañas ganadas antes no avisan (se ven en «Mis hazañas»), igual que la regla del estreno de la 226 (226 D-21). «Mi semana» y «Mi mes» sí salen si están vigentes (D-01 y D-02). Desde ahí todo lo nuevo avisa normal.
- **D-17 Es a medida para compartir.** No se arma como mecanismo general para funciones futuras. (Franco descartó la opción «queda permanente».)

### Estiramiento (viaja con la versión)

- **D-18** El mínimo para que el estiramiento post-clase sume Aura pasa de 3 a **5 minutos**, en el servidor y en la app a la vez, con sus textos («Con 5 minutos sumás AURA», «Todavía no llegaste a los 5 minutos»). Con la app nueva, el reproductor no le dice «Ya sumás AURA al terminar» a quien ya llegó al tope de 10 del mes.
- **Dato de producción que Franco ya vio (2026-12-11, últimos 30 días):** 81 estiramientos terminados, 70 con Aura; de esos 70, 56 duraron menos de 5 minutos (22 de los 39 alumnos que estiraron). Solo 14 llegaron a 5 minutos. Todas las rutinas duran 5 min 20 s o más (320, 365, 410 y 455 segundos), así que con cualquiera se puede llegar haciéndola entera. La decisión de subir a 5 sigue en pie.

### Diseño

- **D-19 Sin sketch.** Franco eligió primero «contexto y después sketch» y lo cambió por: contexto, `/gsd-ui-phase 227`, y **revisar los diseños de la 227 en el UAT, al final de todo**. Las dos pantallas nuevas (la tanda de avisos y la tarjeta de Ágora) salen del contrato de diseño y se arman con el lenguaje de las piezas y avisos que ya existen (formato crema de la 225 y 225.1, aviso de hazaña de la 226). El UAT de la 227 tiene que traer capturas de las dos para que Franco opine.

### Claude's Discretion

- La forma de la señal de «cuántos avisos hay» y del gesto de deslizar; con un solo aviso pendiente no hace falta la señal.
- Cómo se elige entre semana y mes dentro de la tarjeta de Ágora (pestañas, dos botones, etc.) y qué muestra la tarjeta además del número de sesiones.
- Los textos de la tarjeta y de la tanda, con el vocabulario de las fases anteriores.
- Dónde exactamente se guarda la lista de alumnos de prueba y el interruptor (ajuste por gimnasio).
- Si el push del sábado se saca borrando el envío o dejándolo apagado; qué se hace con `GET /progression/weekly-summary`, que nadie usa.
- El número de migración: la 226 usa la 0387; la próxima libre sería la 0388, a verificar contra `origin/master`, `origin/staging` y los otros worktrees.

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone y fase

- `.planning/compartir-logros/MILESTONE.md` §227 y «Viaja con el milestone: estiramiento» — origen de la fase, pedidos de Franco del 12-10 y 12-11. La línea 22 (minutos y zonas) quedó vieja.
- `.planning/ROADMAP.md` «Phase 227» — objetivo y criterios. El criterio 3 quedó viejo (ver arriba); el «A resolver» quedó resuelto por D-04 y por la idea diferida de Ágora.

### Decisiones heredadas

- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md` — D-09, D-10 (aviso), D-12, D-13, D-20 a D-24, D-29 a D-33 (compartir, foto, Aura, menores). D-34 y D-36 están anuladas.
- `.planning/phases/225-el-resumen-del-a-o/225-CONTEXT.md` — D-15 (señal de Aura), D-17 (reemplazada por el grupo de prueba), D-18 a D-27 (formato crema).
- `.planning/phases/225.1-las-piezas-al-formato-del-resumen/225.1-CONTEXT.md` — D-02 a D-18 y D-21: diseño y cálculo de semana y mes.
- `.planning/phases/225.1-las-piezas-al-formato-del-resumen/225.1-UAT-RESPUESTAS.md` — puntos 2, 3, 4, 6, 8, 9, 10, 10b y 11.
- `.planning/phases/226-logros-para-compartir-en-cualquier-momento/226-CONTEXT.md` — D-20, D-21 (aviso de hazaña, regla del estreno).
- `.planning/phases/226-logros-para-compartir-en-cualquier-momento/` planes 08 y 15 y sus SUMMARY — el proveedor del aviso de hazaña y `HazanaSplash.vue`, base de la tanda.

### Datos

- `.planning/compartir-logros/RESEARCH-que-datos-lleva-la-pieza.md` — cuántos alumnos van 1 o 2 días por semana.
- `.docs/tools/prodq.sh` — consultas de solo lectura a producción (no está en git).

</canonical_refs>

<code_context>

## Existing Code Insights

Relevado el 2026-12-11 con la 226 en ejecución (planes 01 a 10 hechos). **Volver a mirar el código al planificar: la 226 sigue cambiando el aviso.**

### Qué ya existe (no rehacer)

- **Cálculo por ventana en el servidor:** `el-templo-api/src/modules/share/period-rules.ts` (`weekWindowOf`, `monthWindowOf`) y `period-summary.ts` (`loadPeriodFacts`: sesiones y líneas de ejercicios por ventana). Nadie los llama todavía.
- **Diseño de la pieza de período en la app:** `el-templo-app/src/modules/share/piece-copy.ts` (`pieceCardOf`, `PERIOD_TITLES`), visible con datos de mentira en `pages/ShareDemoPage.vue` (`/compartir-demo`, `demo-piece.ts` `demoPeriodPiece`).
- **Pantalla de compartir real:** `el-templo-app/src/pages/SharePage.vue`.
- **Aviso a pantalla completa:** `modules/share/components/SharePieceSplash.vue`, pedido desde `stores/useAvisosStore.ts` (`?pieces=1`) y montado en `layouts/MainLayout.vue`.
- **Aura por compartir:** `share/service.ts` `recordShareEvent` («presented» marca la primera vez que se mostró; «shared» acredita en una transacción). `SHARE_PIECE_AURA` ya vale 2 (`aura/amounts.ts`).
- **Lista ordenada de hazañas pendientes:** `share/achievement-rules.ts` `pendingAchievementNotices` (el proveedor hoy toma solo la primera).

### Qué falta

- `share/piece-kinds.ts` registra solo `invite`, `year` y `achievement`: `week` y `month` hoy devuelven 400. Falta registrarlos con su validación de referencia.
- No hay ruta que entregue los datos de semana y mes (`share/routes.ts` tiene `/context`, `/year`, `/achievements`, `/events`).
- No hay proveedor de aviso para `week` y `month` (`share/splash-providers.ts`; existen `year-splash.ts` y `achievement-splash.ts`).
- `resolveSplashPiece` devuelve **una** pieza (`pickSplashCandidate`: período más largo y después referencia más alta) y `communications/prompt-service.ts` devuelve `{kind:'share_piece', piece}` con una sola. La tanda necesita pasar a lista, con el orden de D-06, y marcar todos como vistos al cerrar (D-07).
- `HazanaSplash.vue` (plan 15 de la 226) recibe una hazaña por parámetro: es la pieza para armar la tanda.
- No existe ningún concepto de «usuario de prueba». La única puerta de quién puede compartir es `resolveEligibleViewer` (`share/service.ts`: rol alumno y mayor de 18); los avisos cortan en `resolveSplashPiece`; la app ya oculta «Compartir» cuando el servidor dice que no (`canShare: false` en la ruta de hazañas).

### Established Patterns

- Ajustes por gimnasio como clave-valor en `tenant_settings` (`share/achievement-launch.ts`, `aura/gift-settings.ts`).
- Ajustes de compartir en el admin: `el-templo-admin/src/components/comunicaciones/AjustesDialog.vue` (Comunicaciones › Ajustes, ya tiene WhatsApp de ventas e Instagram de cada sede) con `share/admin-routes.ts` (solo roles de admin).
- Orden fijo de avisos al abrir (`prompt-service.ts`): vencimiento del plan, pieza de compartir, aviso del staff, valoración, mejora.
- Carruseles que ya existen en la app: `progression/components/SponsorsCarousel.vue` (scroll-snap), `agora/components/AgoraEncuentrosRail.vue`, `progression/components/NovedadesCard.vue` (deslizar con umbral).
- Tabla o ruta nueva: aplican los conteos y gates de tenancy del repo (`lint:tenant`).

### Integration Points

- **Ágora:** `el-templo-app/src/modules/agora/pages/AgoraPage.vue`: arriba está el título «Ágora · la plaza de El Templo» y después ENCUENTROS. La tarjeta va entre los dos.
- **Mi Templo:** `WeekStrip.vue` se usa solo en `progression/pages/MiTemplo.vue`. Al borrarlo: `useWeekData` **no se borra** (`weekSessions` alimenta `todayRouteName` y `nextRouteName`); `totalSessions` lo sigue usando `TrainingStats.vue`; ajustar el slot `weekStrip` en `utils/mi-templo-slots.ts` y `composables/useCardHadContentStorage.ts`, y `WEEKSTRIP_SKELETON_PX`; en `utils/check-in-summary.ts` quedan huérfanas `weekDots`, `sessionsThisWeek`, `dotAriaLabel` y `sessionsTotalCaption` (`CheckInPanel` usa otras funciones del mismo archivo); tests `mi-templo-slots.test.ts`, `check-in-summary.test.ts`, `useCardHadContentStorage.test.ts`.
- **Push del sábado:** `el-templo-api/src/jobs/notification-cron.ts` (envío) y `notifications/types.ts` (plantilla «Tu resumen semanal»).
- **`GET /progression/weekly-summary`** (`progression/routes.ts`): calcula con la hora del servidor en UTC, no con la sede, y ningún componente lo llama. No usarlo como base.
- **Estiramiento:** API `sessions/stretch-service.ts` (`STRETCH_AURA_MIN_SECONDS = 180`, comentarios y usos), `aura/types.ts`, tests `test/sessions/stretch-complete.test.ts`. App `modules/training/utils/stretchSession.ts` (`STRETCH_AURA_SECONDS = 180`, su test afirma 180) y textos en `training/pages/StretchPlayer.vue`.
- **`PushPermissionDialog`** no pasa por la cola de avisos y puede coincidir con la tanda en el primer arranque (hueco ya anotado en la 223).

</code_context>

<specifics>

## Specific Ideas

- El ejemplo que usó Franco para pedir la tanda: un lunes 1 de mes se juntan «Mi semana», «Mi mes», el podio de la semana, el podio del mes y un escalón de sesiones; uno por apertura eran cinco aperturas y el podio vencía antes.
- El grupo de prueba es para probar compartir en teléfonos reales cuando el build llegue a las tiendas, antes de abrirlo a todos.
- Sacar «Tus sesiones» elimina de paso la diferencia entre el total de Mi Templo (sesiones registradas) y la moneda «La Tenaz» de la 226 (días con sesión).

</specifics>

<deferred>

## Deferred Ideas

- **Aura por racha de asistencia en la semana** (idea de Franco del 12-10): queda anotada para después del estreno. Es una regla nueva de Aura (cuántos días, cuánta Aura, cómo convive con las monedas de la 226).
- **Que otros alumnos vean el resumen compartido dentro de Ágora** (el «tal vez» de Franco): fuera de la 227. Es una función de comunidad aparte (quién lo ve, cómo se oculta, moderación).
- **Push del lunes con datos** («Entrenaste 3 días la semana pasada»): descartado por ahora; Franco eligió no tener push.
- **Grupo de prueba como mecanismo general** para funciones futuras: descartado; queda a medida para compartir.
- **Tarjeta de aliento** en Ágora para quien no llega al mínimo: descartada.
- **Video** de la pieza: sigue fuera (223).

### Reviewed Todos (not folded)

- «Rollout de datos v5.1 — poblar milestone_exercise_id»: coincidió solo por palabras; no tiene relación con esta fase.

</deferred>

<assumptions>

## Supuestos sin confirmar por Franco

Son de Claude. Van como preguntas al UAT si nadie los corrige antes.

1. Si el alumno tiene el mes pero no la semana (o al revés), la tarjeta de Ágora aparece solo con lo que hay.
2. La tarjeta de Ágora no aparece para menores ni, durante la prueba, para quien no es de prueba (sale de D-13 y de 223 D-20).
3. «Los primeros 10 días» es del 1 al 10 inclusive, con la fecha de la sede.
4. Si el alumno ya compartió la semana desde la tarjeta de Ágora antes de ver el aviso, ese aviso no salta.
5. El interruptor «abrir a todos» se puede volver a apagar.
6. La cuenta con la que Apple y Google revisan la app tiene que estar entre los alumnos de prueba (si no, no ven la función que se les describe).
7. Los de prueba se eligen entre alumnos. Hoy una cuenta de staff no puede compartir (la puerta exige rol alumno): si Franco quiere probar con una cuenta de staff, hay que decidirlo.
8. El grupo de prueba es por gimnasio.
9. Con el aviso del mes vencido (día 11 en adelante) y la semana vigente, la tanda muestra solo la semana.

</assumptions>

---

_Phase: 227-mi-semana-y-mi-mes-en-el-templo_
_Context gathered: 2026-12-11_
