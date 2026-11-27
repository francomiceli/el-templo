# Phase 219: Encuentros - Context

**Gathered:** 2026-11-26
**Status:** Sketches elegidos (D-23 a D-29). Sigue el UI-SPEC y después el plan

Las decisiones del milestone se citan como "milestone D-xx" (`.planning/comunidad-2/DECISIONES.md`). Las de la fase 218 como "218 D-xx". Las de este documento son D-01 a D-29 de la fase 219.

<domain>
## Phase Boundary

Gerencia publica encuentros desde el admin (Gerencia → Comunidad → Encuentros). El alumno los ve en la app, toca "Asisto", ve quiénes van y recibe los avisos. Mi Templo muestra el próximo encuentro más cercano con cuántos van.

Hay un solo tipo de encuentro. La inscripción es propia del encuentro, salvo que gerencia lo marque como **Reservable**: en ese caso se anota, se toma asistencia y se suma Aura por Reservas, como hoy.

Fuera de esta fase: la lista de todos los encuentros dentro de Ágora (fase 221), la barra de abajo (fase 220) y cualquier cambio a las actividades especiales o a los pases.

**Cambio respecto de los requisitos originales.** En el discuss Franco cambió el sentido de EVT-04 y EVT-05: en un encuentro propio no se toma asistencia, y el Aura se da por tocar "Asisto" (D-12 a D-15). La asistencia por QR o a mano queda solo para los encuentros reservables, donde ya existe. `REQUISITOS.md` y el criterio 3 del roadmap se actualizaron con esto.

</domain>

<decisions>
## Implementation Decisions

### Qué es un encuentro

- **D-01:** Un solo tipo de encuentro. Palabras de Franco: "debería haber un solo tipo de eventos y a lo sumo que se pueda activar en algún caso 'reservable' y de ahí te lleva a reservas". Descartó la división en "propio" y "vidriera".
- **D-02:** El encuentro es una página con información y con quiénes dijeron que van: "que se vea como un evento con información, ver quiénes ya pusieron que asisten, etc, como si fuese un evento de Facebook por decir algo".
- **D-03:** **Lugar.** Al crear el encuentro gerencia elige una sede o escribe un lugar a mano (ejemplo: "Playa Varese, bajada de Alem"). Un encuentro afuera no exige crear una sede.
- **D-04:** ~~Único o periódico con períodos fijos~~ **Reemplazada por D-29 (2026-11-27).** Sigue valiendo que cada fecha es un encuentro con sus propios anotados y que se puede cancelar una sola fecha.
- **D-05:** Cualquier día de la semana, domingo incluido (EVT-01). Vale para la inscripción propia. Ver "Reservable en domingo" en Deferred.
- **D-06:** **El cupo es opcional.** "Vamos a tener un evento que es una fiesta de fin de año ahora y eso no tiene cupo, funciona distinto". Gerencia pone cupo solo si el encuentro lo necesita.
- **D-07:** **Reservable.** Opción que gerencia activa al crear el encuentro, vinculándolo a un horario de Reservas (por ejemplo una masterclass). El encuentro se ve igual que los demás, pero el botón lleva a Reservas, donde siguen valiendo el pase, el cupo, la lista de espera, la asistencia y el Aura de siempre. El encuentro no duplica ni la inscripción ni el cupo: "cuántos van" y "quiénes van" salen de las reservas de ese horario y esa fecha.
- **D-08:** Las actividades especiales y las masterclass no se tocan ni se migran. Siguen en Reservas con su pase.

### Quién se anota y qué le cuesta

- **D-09:** Anotarse a un encuentro no reservable no gasta nada: no descuenta clases del plan ni cuenta para el cupo semanal. Lo que tenga que consumir clases o pedir un pase se crea como Reservable.
- **D-10:** **Quién puede anotarse** lo elige gerencia en cada encuentro: "solo alumnos activos" o "abierto a toda la comunidad" (ex alumnos e invitados con cuenta). Por defecto, solo activos.
- **D-11:** **Alcance por sedes.** Gerencia marca las sedes convocadas, con el mismo selector agrupado por país que usan las Novedades. Lo ven y se anotan los alumnos de esas sedes. Ejemplo: la fiesta de fin de año se convoca a todas las sedes de Mar del Plata.
- **D-12:** **Una sola respuesta: "Asisto".** No hay "No voy" ni "Me interesa". El alumno puede darse de baja. Franco eligió esto contra la recomendación de sumar "No voy".
- **D-13:** **Cupo lleno:** lista de espera automática. Si alguien se da de baja, entra el primero de la lista y recibe un aviso, igual que en Reservas.
- **D-14:** Sin acompañantes por ahora. Solo se anota quien tiene cuenta.

### Asistencia y Aura

- **D-15:** **En un encuentro no reservable no se toma asistencia.** "Los encuentros no reservables no nos importa tanto la asistencia sino que sirvan para tener una idea nosotros de a quién le interesa venir y que otros alumnos vean quiénes ponen que quieren ir". No hay QR del encuentro ni lista para tildar.
- **D-16:** **Tocar "Asisto" da Aura.** "Que al poner que 'asisten' solo eso les dé 1 de aura, no importa si van o no después, y que sea editable". Gerencia fija el número en cada encuentro; arranca en 1 y con 0 ese encuentro no da Aura. (La lectura "editable = por encuentro" es de Claude; Franco no la objetó.)
- **D-17:** Ese Aura se da una sola vez por encuentro. **Si el alumno se da de baja, se le retira**; si vuelve a anotarse, la recupera. Franco eligió retirarla contra la recomendación de dejársela. Es la única excepción del milestone a "premiar, no restar": el alumno va a ver un movimiento en contra en su detalle de Aura.
- **D-18:** En los encuentros reservables la asistencia y el Aura son las de Reservas (QR de la sede o a mano, con el Aura fijada en la actividad). Tocar "Reservar" no da el Aura de D-16.
- **D-19:** **Solo gerencia crea y edita encuentros** (dueño y gerencia). El admin de sede los ve y no los toca. Los profes no ven la sección.

### Mi Templo y avisos

- **D-20:** La tarjeta de Mi Templo muestra el encuentro más cercano entre los convocados a la sede del alumno, con cuántos van y un botón **"Asisto"** para anotarse de un toque. Tocar el resto de la tarjeta abre la página del encuentro. Si ya se anotó, la tarjeta lo dice. En un reservable el botón lleva a Reservas.
- **D-21:** **Avisos.** Franco eligió los cuatro propuestos, más el de la lista de espera:
  1. Al publicar: a los alumnos de las sedes convocadas. Gerencia puede desmarcarlo al crear, como en las Novedades.
  2. Recordatorio el día anterior: a quienes pusieron "Asisto".
  3. Cambios (fecha, hora o lugar) y cancelación: solo a quienes pusieron "Asisto".
  4. Último llamado: un único aviso, unos días antes, a los convocados que todavía no se anotaron.
  5. "Conseguiste lugar" al salir de la lista de espera: siempre.

### Método

- **D-22 [informational]:** **La fase lleva sketches antes de planificar.** "Tiene que haber también sketches varios ya que es algo pesado visualmente esto". Superficies: la página del encuentro, la tarjeta de Mi Templo y el menú de creación del admin. Cada variante es una dirección de arte distinta, no un reacomodo. Después del sketch elegido va el UI-SPEC y recién entonces el plan. Los sketches de la 221 reutilizan la tarjeta de encuentro que salga de acá.

### Sketches elegidos (2026-11-27)

- **D-23:** **App: sketch 039, variante A (La plaza)**, por ahora: foto de portada, ficha de calendario, caras y número. Franco: "por ahora A; al finalizar podríamos introducir variantes o pedirte nuevos sketches". Que cambie el aspecto no debería obligar a tocar la lógica. Como gana A, cada encuentro lleva portada (foto que sube gerencia o un dibujo de la casa).
- **D-24:** **Admin: sketch 040, mezcla B + C.** "Estaría bueno el paso a paso del B para crear y que la tab de encuentros muestre el calendario del C". Tocar un día del calendario, o "Nuevo encuentro", abre el paso a paso con esa fecha puesta. Tocar un encuentro existente abre el panel de C: anotados (ocultos incluidos), lista de espera y cancelar solo esa fecha. El paso a paso suma la pregunta de portada (D-23).
- **D-25:** **Lugar, textos y datos de la página:** se usan los que propone el 039 como punto de partida, y Franco puede cambiarlos después ("luego decido si cambio"). La tarjeta va debajo de Novedades con el kicker "Próximo encuentro". Los textos son "Asisto", "Vas", "Lista de espera" / "Anotarme en la lista de espera", "Sos el 5.º en espera" y "Reservar →". La página muestra "Llegá a las", punto de encuentro, "Qué llevar", "Cómo llegar", a quién está abierto y "Otras fechas". Los textos van en un solo lugar para cambiarlos sin tocar lógica.
- **D-26 [informational]:** ~~"Cada mes" editable~~ **Reemplazada por D-29**: ya no hay reglas de repetición.
- **D-27:** **Aura y avisos, confirmados como en el 040.** Aura por anotarse de 0 a 5, con 1 ya puesto. Un solo interruptor, "Avisar al publicar". El resto de los avisos sale solo y se lista para que gerencia lo vea: en los periódicos, uno por serie. En los reservables no hay recordatorio propio, porque lo manda Reservas.
- **D-28:** **Reservable con varias fechas: sí, atado al horario.** Gerencia elige el horario de Reservas, y en el selector de fechas solo se pueden tocar los días de ese horario (nunca domingo, porque Reservas no abre). Cada fecha muestra las reservas de ese día y de ese horario. Franco: "que se repita no significa que la misma gente va a ir".
- **D-29:** **Las fechas se eligen a mano (2026-11-27).** Franco: "en lugar de opciones tan fijas como 'todos los sábados' o lo que sea, hacer un datepicker desplegable y que se elijan a mano las fechas, por lo general estos encuentros no se van a elegir más de 3 o 4 juntos, si fuese más ya es una actividad y pasa por horarios". En el paso a paso, gerencia toca en un calendario desplegable una o más fechas sueltas. Todas comparten título, hora, lugar, cupo, Aura y sedes, y después cada fecha vive sola: tiene sus anotados, se cancela sola y se edita sola. **Tope: 6 fechas por grupo** (decisión de Claude, ajustable). El uso normal es de 1 a 4, y más que eso es una actividad de Horarios. No hay "cada semana", "cada mes" ni fecha de fin. La página muestra "Otras fechas" con las demás fechas del grupo.

### Claude's Discretion

- **Baja:** hasta la hora de inicio. Faltar a un encuentro no resta nada (lo que se retira es el Aura de quien se da de baja, D-17).
- **Lista de espera y Aura:** quien está en lista de espera recibe el Aura de D-16 recién cuando consigue lugar.
- **Qué ve gerencia:** la lista completa de quienes pusieron "Asisto", ocultos incluidos, y la lista de espera.
- **"Cuántos van"** cuenta a todos los anotados. Nombres y caras, solo de quienes se muestran en "quiénes van" (218 D-01), con la reciprocidad de hoy: quien está oculto ve el número pero no la lista.
- **Sin encuentros próximos** la tarjeta de Mi Templo no aparece.
- **Encuentro con varias fechas:** el alumno se anota fecha por fecha. No hay "anotarme a todas".
- **Avisos en encuentros con varias fechas.** "Al publicar" va una vez por grupo de fechas, no una vez por fecha. El "último llamado" va por fecha solo si esa fecha tiene pocos anotados. Con una sola respuesta posible (D-12) el alumno no tiene cómo decir "no me interesa". Respetar las preferencias de notificaciones que ya existen.
- **Avisos en reservables.** Reservas ya manda su recordatorio de clase. No duplicar.
- **Tope diario de Aura** (`day-cap.ts`): decidir si el Aura de "Asisto" entra o no en el tope del día. Recomendado: que no reduzca el Aura de una asistencia del mismo día.
- **Cómo se retira el Aura** de D-17 en el ledger (movimiento en contra o anulación) y qué texto ve el alumno.
- **Qué es "alumno activo"** en D-10: usar la definición que ya usan las audiencias de Novedades.
- **Datos de la página** (portada, descripción, hora de llegada distinta de la de inicio, punto de encuentro, qué llevar): se definen con los sketches. Ideas en `encuentros-referencias-apps.md` §4.
- **Encuentro reservable con varias fechas:** resuelto en D-28.
- **Editar una sola fecha** (hora o lugar) después de publicar: recomendado permitirlo desde el panel de esa fecha. Dispara el aviso "cambió el lugar" solo a los anotados de esa fecha. Sumar fechas a un grupo ya publicado: permitido desde el mismo panel.
- **Menores de 18:** se anotan como cualquiera; su visibilidad en la lista sigue la regla de siempre.
- **Textos** de botones, avisos y estados vacíos, en el vocabulario de El Templo (milestone D-15). El botón se llama "Asisto" salvo que el sketch proponga algo mejor.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone
- `.planning/comunidad-2/DECISIONES.md` — D-02 (QR y a mano valen igual), D-03 (oculto sigue sumando), D-09 (encuentros en Mi Templo y en Ágora), D-15 (nombres: encuentros, Ágora, Olimpo)
- `.planning/comunidad-2/REQUISITOS.md` — EVT-01 a EVT-06, con la redacción actualizada en este discuss
- `.planning/comunidad-2/MILESTONE.md` — Método: migraciones desde la 0364 (re-verificar), ejecutores sonnet secuenciales, sin push sin OK, sin bump de versión
- `.planning/ROADMAP.md` — Sección "Milestone: Comunidad 2", Phase 219 (goal y criterios de éxito)

### Investigación
- `.planning/comunidad-2/research/encuentros-referencias-apps.md` — Cómo resuelven los eventos Facebook, WhatsApp, Meetup, Luma, Partiful, Spond y otras. Insumo de los sketches (§4 ideas, §5 qué evitar)
- `.planning/comunidad-2/research/inventario-comunidad-aura.md` §6 (eventos y especiales hoy) y §3 (privacidad)
- `.planning/comunidad-2/research/teardown-bigg-strava.md` ficha S5 — Eventos de club de Strava

### Fases anteriores
- `.planning/phases/218-cimientos-visibilidad-por-partes-y-aura-de-profes/218-CONTEXT.md` — 218 D-01 ("Aparecer en quiénes van" vale para sesiones y encuentros) y D-02 (el general manda)
- `.planning/phases/218-cimientos-visibilidad-por-partes-y-aura-de-profes/218-EJECUTORES.md` — Reglas y lecciones para los ejecutores (tests en foreground, no migrar la base local, `test/setup.ts` agota su hook)
- `.planning/phases/214-comunidad-anotados-aura/214-CONTEXT.md` — Lista de anotados y reglas de visibilidad de origen

### Reglas del repo
- `.claude/skills/el-templo-db-migrations/SKILL.md` — Migraciones escritas a mano, runner propio
- `.claude/skills/el-templo-change-control/SKILL.md` — Staging-first, `git add` por ruta explícita

</canonical_refs>

<code_context>
## Existing Code Insights

Relevamiento del 2026-11-26 sobre `feat/comunidad-2`. Rutas relativas a `el-templo-api/src/` salvo indicación.

### Reusable Assets
- `modules/scheduling/community-visibility.ts` (`listAccess`, `appearsInAttendees`, `resolveCommunityVisibility`, `defaultVisible`): reglas puras de visibilidad. La lista de un encuentro las usa tal cual.
- `community-service.ts` (`getViewerCommunityState`), `resolveCommunityPhotos`, `shownAuraByUsers`, `pickDayFaces`: piezas de la lista de anotados que no dependen del horario.
- `capacity.ts` y `promoteWaitlist` (`booking-service.ts`): modelo de cupo y lista de espera, y el aviso `waitlist_promoted`.
- `auraService.award` y el ledger de Aura: para el Aura de "Asisto".
- `communications/novedades-push.ts`: push por audiencia acotada por sedes (`scope_branch_ids`), con casilla para no enviar. Modelo para el aviso "al publicar".
- `jobs/notification-cron.ts` (`runClassReminderForTenant`): modelo de recordatorio programado, deduplicado.
- Admin: `el-templo-admin/src/pages/ComunidadPage.vue` ya tiene pestañas (Fotos, Regalos de Aura) con permisos por pestaña. "Encuentros" es una pestaña más. El selector de sedes agrupado por país es el de Novedades.
- App: `el-templo-app/src/modules/progression/pages/MiTemplo.vue` apila tarjetas en orden fijo (`TodayCard`, `NovedadesCard`, ...), con esqueletos en `utils/mi-templo-slots.ts`. `NovedadesCard` es el modelo de tarjeta con endpoint propio. `AttendeesSheet.vue` y `utils/attendees-view.ts` son el modelo de la lista de quiénes van.

### Established Patterns
- `bookings` exige `schedule_id` y `schedules` es una plantilla semanal sin vigencia ni fecha única. Reservar exige plan o pase y descuenta clases. Por eso la inscripción propia del encuentro no puede montarse sobre `bookings`: necesita tablas propias.
- `loadSlotBookers`, `assertSlotScope` y `recordListOpen` (`attendees-service.ts`) están pegados a `schedules` y `bookings`. La lista de un encuentro es una función hermana con los mismos filtros de visibilidad. Para un reservable se usa la lista que ya existe.
- El QR de asistencia es por sede y exige una reserva en ±20 minutos. No se usa en los encuentros propios (D-15).
- Tabla gym-owned nueva: `tenantIdColumn()`, alta en `GYM_OWNED_TABLES`, conteos de `test/db/tenant-tables.test.ts` y de los tests de migraciones 0192-0196, uniques compuestas con `tenant_id`. Ruta nueva: manifiesto ISO-01 (`test/tenant-manifest.ts`) y lint CON-06. Job nuevo: `forEachActiveTenant` (CON-04).
- Ajv corre con `removeAdditional`: todo campo nuevo de respuesta se declara en el schema o se pierde en silencio.
- La app 1.9.x publicada no conoce los encuentros. Las fases 218 a 221 salen juntas a tiendas.

### Integration Points
- `MiTemplo.vue`: tarjeta nueva en la pila, con su store y su endpoint.
- Reservas (`ReservasPage.vue`): destino del botón de un encuentro reservable, con el horario y la fecha ya ubicados.
- `notifications/types.ts` e `inbox-service.ts`: tipos nuevos de aviso y su entrada en la bandeja.
- Perfil → Ágora: el texto del interruptor "Aparecer en quiénes van" ya menciona los encuentros (218).
- La fase 221 lista todos los encuentros en Ágora y lee lo que deja esta fase.

</code_context>

<specifics>
## Specific Ideas

- El primer encuentro real es **una fiesta de fin de año**: sin cupo, para saber quién quiere venir y que los demás vean quiénes van. Es el caso de prueba de la fase.
- Referencia visual de Franco: "como si fuese un evento de Facebook por decir algo, pero imagino que habrá más tipos de eventos en otras apps de los que nos podemos servir ideas".
- Para qué sirve un encuentro propio: "para tener una idea nosotros de a quién le interesa venir y que otros alumnos vean quiénes ponen que quieren ir".
- De la investigación, para los sketches: hora de llegada distinta de la de inicio, punto de encuentro, estado propio en la tarjeta ("Vas" o "Anotate") con lugares que quedan, y aviso de "cambió el lugar" o "se canceló" sobre la tarjeta.

</specifics>

<deferred>
## Deferred Ideas

- **Reservable en domingo.** Los horarios de Reservas van de lunes a sábado en la API, en el admin y en la app. Un encuentro reservable hereda ese límite. Abrir el domingo en Reservas es otra tanda.
- **Acompañantes sin cuenta** (+1 con tope por encuentro). Descartado por ahora (D-14).
- **"No voy" y "Me interesa".** Descartados (D-12). Revisar si la tarjeta de Mi Templo queda fija en un encuentro que no le interesa a la mayoría, o si el último llamado molesta.
- **Pasar lista en un encuentro propio** y guardar "dijo que iba" separado de "fue". Descartado (D-15).
- **Fotos del encuentro en la misma página después.** Idea de la investigación.
- **Si el Aura de "Asisto" cuenta para el Olimpo.** Un punto puede decidir un puesto entre empatados. Se define en el discuss de la fase 221, junto con el Aura regalada por profes.
- **Que el admin de sede o los profes creen encuentros.** Descartado por ahora (D-19).
- **Período libre** ("cada N semanas"). Descartado: alcanzan los tres de D-04.

### Reviewed Todos (not folded)
- `v51-milestone-data-rollout.md` (rollout de datos v5.1): coincidencia por palabras sueltas, no tiene relación con la fase.

</deferred>

---

*Phase: 219-Encuentros*
*Context gathered: 2026-11-26*
