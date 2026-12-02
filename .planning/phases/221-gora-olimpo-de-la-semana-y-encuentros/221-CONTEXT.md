# Phase 221: Ágora — Olimpo de la semana y encuentros - Context

**Gathered:** 2026-12-01
**Status:** Discuss cerrado. Sketch 043 elegido por Franco (variante D, ver D-28); sigue el UI-SPEC. El hallazgo del sketch sobre los empates quedó resuelto en D-14 (10 alumnos en total) y los nombres de las tablas en D-09

Las decisiones del milestone se citan como "milestone D-xx" (`.planning/comunidad-2/DECISIONES.md`). Las de fases anteriores como "218 D-xx", "219 D-xx", "219.1 D-xx", "220 D-xx". Las de este documento son D-01 a D-29 de la fase 221.

<domain>
## Phase Boundary

En la app de alumnos, la pestaña Ágora deja de ser la pantalla provisoria de la 220 y pasa a mostrar dos cosas:

1. **El Olimpo**: tablas semanales de alumnos ordenados por Aura. En esta fase son dos tablas (Aura de la semana y Aura recibida de otros), cada una por sede y general del país, con "Esta semana" y "Semana pasada".
2. **Los encuentros**: todos los próximos del país del alumno, con "Asisto" desde ahí, y los últimos que ya pasaron.

Suma una notificación semanal a quienes llegaron al Olimpo y el punto de aviso en el botón Ágora por encuentros nuevos.

Toca API (el Olimpo no existe: ni consulta, ni ruta), app y, del admin, el alta de encuentros, de donde salen las "sedes convocadas" (D-22). Probablemente no lleva migración salvo lo que pida la notificación o un índice para sumar por semana (lo decide el planificador).

No entra: Olimpo de sedes, movimiento público de regalos, mover Novedades a Ágora, premios por llegar al Olimpo (milestone D-11), niveles.

</domain>

<decisions>
## Implementation Decisions

### Ya decidido antes del discuss (no se reabre)

- Nombres: **Ágora**, **Olimpo**, **encuentros**. La palabra "ranking" no aparece en nada que vea el alumno (milestone D-15), tampoco en la notificación.
- Reciprocidad: quien está oculto del Olimpo no aparece y tampoco lo ve (218 D-03, 219.1 D-19). Los menores de 18 quedan afuera siempre (COM-05, 219.1 D-13).
- Quien se oculta sigue sumando Aura y viendo la suya (milestone D-03).
- Encuentros: solo "Asisto", lista de espera automática, sin "No voy" (219 D-12, D-13). Los reservables llevan a Reservas (219 D-07, D-28). "Asisto" da el Aura que gerencia fijó, de 0 a 5 (219 D-16, D-17).
- Alumnos de Argentina y de España no se ven entre sí en un encuentro (219.1).
- La tarjeta del encuentro es la A "La plaza" del sketch 039 y se reusa en Ágora (219 D-22, D-23).
- Toda acción automática de la app espera `consentStore.gate === 'clear'` (220 D-04).
- El dorado es solo para Aura (219 UI-SPEC). Paleta cálida, sin azul. Sedes siempre por su calle.

### Qué Aura cuenta para el Olimpo

- **D-01:** Cuenta el Aura de lo que el alumno hizo o recibió en la semana: clases (asistencia), entrenamientos y bloques extra, estiramientos, anotarse a encuentros ("Asisto") y **regalos** (los del profe, los de compañeros y, cuando exista la 220.1, el punto que suma quien regala). Franco, sobre los regalos: "sí".
- **D-02:** **No cuentan los premios de una sola vez**: aniversario en El Templo, programa completo, racha y referidos. Suman al Aura total como siempre, pero no al Olimpo. Ejemplo que lo motivó: alguien cumple un año, recibe 50 y queda primero habiendo venido una vez.
- **D-03 (lectura de Claude, a revisar):** la regla se implementa como una **lista cerrada de lo que sí cuenta** (`attendance`, `training_completion`, `extra_block`, `stretch`, `encuentro`, `social`), no como una lista de exclusiones, para que un tipo de Aura nuevo no entre al Olimpo por descuido. Quedan afuera además: foto de perfil, onboarding, objetivo de plan, desafíos, ajustes manuales, canjes y `program_week_completion`. Este último es dudoso (es actividad semanal): el planificador mira cuánto vale y lo deja marcado para Franco.
- **D-03b (ajuste del orquestador tras el mapa de patrones, 2026-12-01, MANDA sobre D-03):**
  - La lista cerrada tiene que incluir los **movimientos en contra** de lo que cuenta, aunque estén guardados con otro tipo. El caso relevado: la asistencia anulada se guarda como `manual_adjustment` con referencia `attendance_reversal`; sin ese par, D-04 no se cumple. El planificador releva los demás pares (regalo anulado, baja de encuentro) en `221-PATTERNS.md` y en el código.
  - **`goal_plan_completion`** (3 de Aura, comparte el tope diario con los entrenamientos) y **`program_week_completion`** (8 de Aura por semana de programa) **sí cuentan**: son actividad de la semana, no premios de una sola vez. Los ajustes manuales que no son reversas siguen afuera. Criterio de Claude, marcado para que Franco lo revise.
  - El punto de quien regala (220.1) cuenta en "Aura de la semana" y no en "Aura recibida".
- **D-04 (criterio de Claude):** los movimientos en contra (asistencia anulada, regalo anulado, baja de un encuentro) restan en la semana en que ocurren. El total de la semana nunca se muestra por debajo de 0 y quien tiene 0 o menos no aparece en la tabla.
- **D-05 (criterio de Claude):** la semana va de lunes a domingo en la hora local del país del alumno, igual que la semana de los regalos (`giftWeekRange`).

### Empates

- **D-06:** Los empatados **comparten el puesto**. No hay regla de desempate que ordene a uno sobre otro (Franco eligió esto frente a "quien llegó antes", que era la recomendada).
- **D-07:** La numeración salta **como en el deporte**: con dos primeros de 30, el que sigue con 25 es **3.º**, no 2.º.
- **D-08 (criterio de Claude):** dentro de un mismo puesto el orden en pantalla es estable y no significa nada (por ejemplo alfabético). El texto de la regla dice que comparten puesto.

### Las tablas del Olimpo

- **D-09:** En esta fase hay **dos tablas**: Aura de la semana (D-01 a D-05) y **Aura recibida de otros** en la semana (regalos de profes más regalos de compañeros). Nombres que ve el alumno, elegidos por Franco el 2026-12-01: **"Aura de la semana"** y **"Aura recibida"** (descartó "Hazañas" y "Ofrendas"). Franco: "podría haber dos tablas, aura total de la semana y mayor cantidad de aura recibida por otros (profes + compañeros)".
- **D-10:** **Va a haber más tablas.** Franco: "la idea es que en el futuro haya más tablas así que tiene que estar pensado así". La API y la pantalla tratan cada tabla como un elemento de una lista (clave, nombre, regla, qué Aura suma), no como dos casos escritos a mano. Sumar la tercera no debería tocar la pantalla.
- **D-29 (sumado por Franco el 2026-12-01, con la fase en ejecución):** una **tercera tabla, mensual**. Franco: "al terminar: me gustaría incluir a los dos rankings pensados, un tercero que sea el ranking mensual". Definido con él:
  - **Qué suma:** lo mismo que "Aura de la semana" (D-01 a D-03b), acumulado en el mes calendario. Los premios de una sola vez siguen sin contar.
  - **Períodos:** "Este mes" y "Mes pasado". Al elegir la tabla mensual, el selector de período se mueve por mes. El mes va del día 1 al último, en la hora del país del alumno.
  - **Sin aviso** al cerrar el mes, por ahora.
  - Criterio de Claude: se llama **"Aura del mes"** (a confirmar en el UAT), se ve por sede y general como las otras, con los mismos empates, el mismo corte en 10 y la misma fila propia. Es la primera tabla cuyo período no es la semana: la lista de tablas de la API pasa a decir qué período usa cada una, y la app no lo da por sabido.
  - **Cuándo se hace:** el plan `221-22` (API) se ejecuta después del 13 y ANTES del 14, para que la app nazca con el período propio de cada tabla; los planes 14, 17, 18, 20 y 21 se ajustaron (`221-DECISIONES-PLANIFICADOR.md`, DP-36 a DP-46). La verificación final y el UAT la incluyen.
- **D-11:** Cada tabla se ve **por sede y general**. La general es de **todas las sedes del país del alumno**: Argentina y España no se mezclan. No cambia el texto del pop-up de consentimiento ni la política de privacidad.
- **D-12:** El alumno con plan de una sede ve su sede y la general. El de plan de todas las sedes ve además la de cada sede de su país (COM-02).
- **D-13:** El **Olimpo de sedes** (sede contra sede) no entra. Queda para más adelante.

### Cómo se ve cada tabla

- **D-14:** Cada tabla muestra **10 alumnos en total**. Ajustado por Franco el 2026-12-01, después de ver en el sketch 043 que con la numeración que salta y muchos empates la tabla de "Aura recibida" quedaba en dos o tres puestos: "en el caso de los 17 terceros mostrar los que entren hasta que sean 10 en total, no pasa nada". Si el corte cae en medio de un empate, entran solo los que caben hasta completar 10. La numeración que salta (D-07) se mantiene. Reemplaza la versión anterior ("10 primeros puestos con todos los empatados").
- **D-14b (criterio de Claude, a mostrar en el UI-SPEC):** quiénes de un empate entran cuando no caben todos tiene que ser estable y explicable: entra primero quien llegó antes a ese Aura. Debajo de la tabla, una línea chica dice cuántos más comparten ese puesto ("y 14 más con 2 de Aura"), para que quien quedó afuera entienda por qué no se ve. Su fila propia (D-15) le muestra su puesto igual.
- **D-15:** El alumno ve siempre **su propia fila fija abajo** ("Vos · puesto 34 · 15 de Aura"), aunque no esté entre los que se muestran. Solo la ve él. Sin la línea de "cuánto te falta".
- **D-16:** Se puede cambiar entre **"Esta semana" y "Semana pasada"**. El lunes, con la lista vacía, hay algo para mirar.
- **D-17:** Quien no puede ver el Olimpo porque eligió no aparecer encuentra **un cartel que explica y lleva a Perfil**. Franco: "número 1 pero con otro texto, no poner eso de quienes eligieron aparecer, algo relacionado a para participar de la comunidad". El texto habla de participar de la comunidad y lo propone el UI-SPEC para que Franco lo apruebe. El cambio se hace en Perfil, donde queda en el historial de consentimiento (VIS-06); en Ágora no hay interruptor.
- **D-18:** La regla (qué Aura cuenta, que los empatados comparten puesto, que se reinicia cada lunes) se lee en **un tooltip**. Franco: "un tooltip". En el teléfono se abre al tocar un ícono junto al título. Es lo que cumple COM-04, así que tiene que alcanzarse con teclado y lector de pantalla.

### Cierre de semana

- **D-19:** **Notificación el lunes** a quienes quedaron en los 10 primeros puestos. Franco: "número 2, para los casos de este update, el olimpo es de todas las sedes juntas".
  - **Lectura de Claude** (se la planteé a Franco con las dos lecturas y respondió "ok vamos con eso", 2026-12-01)**:** la notificación se calcula sobre la lista **general** (todas las sedes del país juntas), no sobre la de cada sede, y sobre la tabla de Aura de la semana. Las listas por sede de D-11 siguen existiendo en la pantalla.
  - La otra lectura posible es que en este lanzamiento el Olimpo entero sea solo general, sin listas por sede. Contradice milestone D-07, COM-01 y COM-02, por eso no se tomó. Si era esa, se sacan D-11 (parte sede) y D-12 y el sketch se simplifica.
- **D-20 (criterio de Claude):** la notificación va solo a quienes aparecen en el Olimpo (nunca a ocultos ni menores), a una hora razonable de la mañana en la hora de cada país, una vez por semana, y no nombra a otros alumnos. Al tocarla abre Ágora en "Semana pasada".

### Encuentros en Ágora

- **D-21:** **Todos los alumnos ven los encuentros de todas las sedes de su país.** Franco: "todos los alumnos ven los eventos de todas las sedes, lo único que no ven es lo de otro país". **Cambia 219 D-11**, que mostraba solo los que convocaban a la sede del alumno.
- **D-22:** **Cualquiera puede anotarse a cualquier encuentro de su país.** Las **"sedes convocadas" dejan de existir**. Franco (2026-12-01), cuando Claude propuso dejarlas como dato del encuentro: "no existe esto, los eventos son siempre para gente de todas las sedes". Un encuentro es siempre para todas las sedes de su país: gerencia no elige sedes al crearlo, la app no muestra "dirigido a" y el campo sale de la pantalla del admin. Lo único que separa es el país. La regla "solo activos / abierto a todos" (219 D-10) no cambia. El planificador define de dónde sale el país del encuentro (hoy sale de las sedes convocadas) y qué se hace con el dato ya guardado.
- **D-23:** La tarjeta del próximo encuentro de **Mi Templo** muestra el más cercano en fecha del país, **sin distinguir sede**. Cambia lo que devuelve hoy el "próximo encuentro".
- **D-24:** El botón **Ágora lleva punto de aviso** cuando hay un encuentro nuevo del país que el alumno todavía no vio, de cualquier sede. Se apaga al entrar a Ágora. El Olimpo no prende el punto. Cambia 220 D-16 (Ágora sin punto).
- **D-25:** La lista muestra también **los últimos encuentros que ya pasaron, con cuántos fueron**. Ojo: en los encuentros que no son reservables no se toma asistencia (EVT-04), así que el número es el de anotados; en los reservables es la asistencia de Reservas. El texto tiene que decir la verdad en cada caso ("12 anotados" o "12 fueron").

### Armado de Ágora

- **D-26:** **El sketch 043 prueba alternativas** de qué va primero y cómo conviven Olimpo y encuentros (por ejemplo Olimpo arriba, encuentros arriba, dos pestañas). Franco elige viéndolo. El sketch tiene que resolver dos tablas, sede y general, dos semanas, la fila propia, el cartel de quien no lo ve, la lista de próximos y la de pasados.
- **D-28:** **Elección de Franco sobre el sketch 043 (2026-12-01): variante D.** Franco: "la opción C, pero la parte de olimpo que se vea como se ve en la opción B". Armado: encuentros arriba en una fila que se desliza, Olimpo debajo, encuentros pasados al final. El Olimpo es la lista clara de la B: semana con flechas y fechas, las dos tablas en un control de dos botones, sedes en una fila, regla en la "i", una fila por alumno con el número repetido en gris para los empatados, y la fila propia como última fila resaltada. Sin estelas oscuras ni tablas que se deslizan. Con tres tablas o más el control de dos botones no alcanza: el UI-SPEC define cómo crece (D-10).
- **D-27:** **Novedades se queda en Mi Templo** y el movimiento público de regalos no entra (era de la fase 216, que esta absorbe). Franco no pidió moverlos.

### Claude's Discretion

Temas que Franco eligió no discutir. Quedan a criterio de Claude y se le muestran en el UI-SPEC o en las decisiones del planificador:

- **Quiénes pueden estar en el Olimpo:** solo alumnos (rol `member`) con plan vigente, mayores de 18 y visibles, que es lo que ya dice `olimpoAccess`. El staff no aparece aunque entrene. Las sedes virtuales o inactivas no tienen lista propia. Sesión de prueba y Wellhub: lo que resulte de la regla de "plan vigente" que ya existe; el planificador lo releva y lo deja escrito.
- **A qué sede pertenece el Aura:** el libro de Aura no guarda sede, así que cada alumno cuenta en su sede actual (`users.branch_id`). Un alumno con plan de todas las sedes figura en una sola, su sede principal.
- **Qué se ve de cada alumno:** foto, nombre de pila e inicial, como en "quiénes van", más su Aura de la semana. Tocar a alguien no hace nada en esta fase.
- **Semana pasada:** si se calcula al vuelo o se guarda al cerrar. Cuidado: si se calcula al vuelo, alguien que se ocultó después desaparece de la semana pasada (correcto) y los puestos se mueven.
- **Cuántos encuentros pasados:** una cantidad corta (por ejemplo los del último mes, hasta 5).
- **Estados vacíos:** semana sin Aura todavía, país sin encuentros próximos, sede con menos de 10 alumnos visibles.
- **Rendimiento:** la suma semanal se hace al vuelo sobre `aura_transactions`, que no tiene índice por fecha.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone Comunidad 2
- `.planning/comunidad-2/REQUISITOS.md` — COM-01 a COM-05 y COM-07 (COM-06 reemplazado). Ojo: COM-04 hablaba de "regla de desempate"; con D-06 la regla visible es "comparten puesto"
- `.planning/comunidad-2/DECISIONES.md` — D-07 (Olimpo acotado), D-09 (encuentros en dos lugares), D-15 (nombres), D-17 (220.1), "Avisos de Claude" y "Anotado para no perder" (Olimpo de sedes)
- `.planning/comunidad-2/MILESTONE.md` — orden de fases y salida conjunta a tiendas
- `.planning/ROADMAP.md` — entrada "Phase 221" y "Phase 216" (absorbida)

### Fases anteriores que condicionan
- `.planning/phases/218-cimientos-visibilidad-por-partes-y-aura-de-profes/218-CONTEXT.md` — parte "Olimpo" de la visibilidad, D-03 (reciprocidad)
- `.planning/phases/219-encuentros/219-CONTEXT.md` — D-10, D-11 (cambia con D-21 y D-22 de esta fase), D-12, D-13, D-16, D-17, D-20, D-22, D-23, D-29
- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-CONTEXT.md` — D-10, D-13, D-19, D-23, y el cruce Argentina/España
- `.planning/phases/220-barra-de-abajo-oraculo/220-CONTEXT.md` — D-04 (esperar al consentimiento), D-16 (Ágora provisoria, cambia con D-24)
- `.planning/phases/220-barra-de-abajo-oraculo/220-EJECUTORES.md` — método y lecciones de los ejecutores, vale para esta fase

### Investigación
- `.planning/comunidad-2/research/inventario-comunidad-aura.md` — no existe ranking; datos de prod sobre empates (14 alumnos con 80 puntos, 7 con 90)
- `.planning/comunidad-2/research/consentimiento-219.1-legal-mapa-medicion.md` — `olimpoAccess` sin llamadores; qué promete el pop-up
- `.planning/comunidad-2/research/encuentros-referencias-apps.md` — referencias de listas de encuentros

### Sketches
- `.planning/sketches/039-encuentros-app/` — tarjeta A "La plaza" del encuentro, que se reusa
- `.planning/sketches/042-oraculo-y-barra/` — barra con Ágora y pantalla provisoria
- `.planning/sketches/043-agora-olimpo-y-encuentros/` — armados de Ágora (D-26). Elegida la variante D (D-28); el README lista los textos propuestos y el hallazgo de la numeración

</canonical_refs>

<code_context>
## Existing Code Insights

Relevado el 2026-12-01 en el worktree `et-comunidad-2`.

### Reusable Assets
- `el-templo-api/src/modules/scheduling/community-visibility.ts` — `resolveCommunityVisibility` (`inOlimpo`), `isMinor`, `olimpoAccess` (hoy sin llamadores)
- `el-templo-api/src/modules/scheduling/community-consent.ts` — `consentFacts`, fecha de corte
- `el-templo-api/src/modules/aura/earned.ts` — `earnedAuraByUsers`, `earnedRowsFilter` para sumar Aura ganada sin canjes
- `el-templo-api/src/modules/aura/gift-rules.ts` — `giftWeekRange` / `isoWeekStart`, semana de lunes a domingo
- `el-templo-api/src/modules/encuentros/attendees.ts` — patrón de lista de alumnos con visibilidad y cruce de países
- App: `EncuentroCard.vue` (en `modules/progression/components/`, presentacional, eventos `open`, `attend`, `reserve`), `useEncuentroActions`, `encuentro-view.ts`, `EncuentroPage.vue` (ruta `encuentros/:id`), `useEncuentrosStore` (hoy solo guarda `next`)
- App: `NoveltyDot.vue` y `utils/nav-tabs.ts` de la 220 (`navTabDot` devuelve `null` para `agora`)

### Established Patterns
- El libro `aura_transactions` tiene `user_id`, `source_type`, `amount`, `reference_*`, `created_at`. No guarda sede ni fecha local, no hay totales semanales ni índice por fecha
- El repo evita `CONVERT_TZ`: los límites de la semana se calculan en JS por zona y se pasan a la consulta
- `hiddenCommunityUserIds` usa `appearsInAttendees` y no mira la parte Olimpo: hace falta un helper por lotes de "quién está en el Olimpo"
- "Todas las sedes" en el código es todas las del mismo país (`subscription_plans.multi_branch`, cron `jobs/reassign-multibranch.ts`)
- Tests de la app: vitest en `node`, lógica pura y tests de fuente. Typecheck con `vue-tsc` por pares contra línea de base (método de `220-EJECUTORES.md`)

### Integration Points
- `el-templo-api/src/modules/encuentros/member-routes.ts` y `member-read-service.ts` — hoy solo `/next`, `/:id`, `/:id/attendees`, anotarse y baja. Falta la lista de próximos y de pasados; `buildView` hace varias consultas por encuentro (riesgo de N+1 al listar). El filtro `JSON_CONTAINS(scope_branch_ids, viewer.branchId)` cambia a "mismo país" (D-21 a D-23), y con él los tests de la 219 que lo afirman. `scope_branch_ids` deja de usarse como alcance (D-22): relevar todo lo que lo lee (API, admin, textos como "Todas las sedes de…")
- `el-templo-app/src/modules/agora/` — `AgoraPage.vue` provisoria y ruta `/agora`; sus textos están en `constants/oraculo-copy.ts`
- `el-templo-app/src/utils/community-switches.ts:23` — `OLIMPO_CAPTION` ya promete "tu sede y entre todas las sedes": revisar el texto contra D-11
- Notificación semanal (D-19): tarea programada nueva. Una ruta o tarea nueva dispara los gates de tenancy del repo, y hay que resolver la hora por país
- Mi Templo: la tarjeta del próximo encuentro cambia de alcance (D-23)

### Dependencias y riesgos
- **La 220.1 va antes y no está discutida.** Cambia el valor del regalo de alumno (2) y suma un punto a quien regala. Las dos tablas de esta fase dependen de eso: el punto de quien regala cuenta en "Aura de la semana" y no en "Aura recibida de otros"
- Un alumno que cambia de sede a mitad de semana pasa con todo su Aura a la sede nueva
- Franco agregó el 2026-12-01 un pedido que va a la 220.1 (AUR-04, el "+5" en la zona de la foto), no a esta fase

</code_context>

<specifics>
## Specific Ideas

- Franco quiere que el Olimpo empuje a dar y recibir Aura: por eso los regalos cuentan y hay una tabla propia de "Aura recibida de otros".
- El cartel para quien no aparece tiene que invitar a "participar de la comunidad", no señalar que eligió ocultarse.
- "Como en el deporte" para la numeración de los puestos.
- La regla va en un tooltip, no en un texto fijo ni en una hoja aparte.

</specifics>

<deferred>
## Deferred Ideas

- **Olimpo de sedes** (qué sede juntó más Aura), comparando por promedio por alumno. Anotado por Franco en "Condiciones aura"
- **Más tablas del Olimpo**: la estructura queda lista (D-10), las tablas nuevas son de otra fase
- "Te faltan N de Aura para subir un puesto" en la fila propia
- Festejo al abrir la app para quien llegó al Olimpo
- Regalar Aura tocando a alguien de la tabla
- Movimiento público de regalos de Aura y mover Novedades a Ágora (fase 216)
- Filtros del Olimpo por ciudad y "leyenda del horario"
- Premios o descuentos por llegar al Olimpo (milestone D-11)

### Reviewed Todos (not folded)
- "Rollout de datos v5.1 — poblar milestone_exercise_id": coincidió solo por palabras sueltas, no tiene relación con esta fase

</deferred>

---

*Phase: 221-agora-olimpo-de-la-semana-y-encuentros*
*Context gathered: 2026-12-01*

---

## Cambios de decisiones por la portada de Ágora (sketch 048, 2026-12-02)

Franco eligió la **variante D** del sketch 048 (`.planning/sketches/048-portada-de-agora/`). Ágora pasa a tener una portada y dos pantallas de detalle (`/agora`, `/agora/olimpo`, `/agora/encuentros`). Cambian cinco decisiones de esta fase; las demás siguen como están (empates y numeración D-06, D-07, D-14; las tres tablas D-09, D-10, D-29; sedes D-11, D-12; períodos D-16; la "i" D-18; el punto de la barra D-24; la palabra "ranking" sigue sin aparecer).

- **D-28 (cambia el armado):** la portada lleva arriba la tarjeta del Olimpo del mes y debajo el próximo encuentro (la tarjeta de Mi Templo, **siempre el más cercano en fecha**, aunque otro más adelante sea "Nuevo"). La lista de 10, las tablas, las sedes, los períodos y la "i" pasan a `/agora/olimpo`; la fila de encuentros y los que ya pasaron, a `/agora/encuentros` (las tarjetas una debajo de la otra). La portada tiene 4 controles como mucho y ningún selector.
- **D-15 (cambia la fila propia):** la portada suma "a cuánto estás del puesto de arriba" ("Estás a 2 de Aura del puesto de arriba"). Es solo un número: nunca nombra a quien está arriba. Para eso la API manda `board.me.above: { rank, aura } | null` (el puesto distinto inmediatamente superior; `null` si va primero o no tiene puesto). La fila propia fija del detalle sigue como era.
- **D-17 (cambia el cartel del oculto):** el título pasa de "El Olimpo de la semana" a **"El Olimpo de El Templo"** (la portada habla del mes). En la portada el cartel va dentro de la misma tarjeta terracota, **sin número**: el alumno oculto no ve su Aura del mes y no se agregó ningún dato a la API para eso. Menores y alumnos sin plan, igual: solo el cartel (el del menor sin botón).
- **D-20 (cambia a dónde abre el aviso del lunes):** abre directo `/agora/olimpo` en la tabla de la semana, la semana pasada y todas las sedes. No pasa por la portada: la ruta `/agora` redirige esa dirección exacta (`parseAgoraDeepLink`) antes de montarse. Ese ingreso no marca "visto" el punto de la barra (la pantalla no muestra encuentros).
- **D-25 (cambia dónde van los pasados):** los encuentros que ya pasaron pasan al final de `/agora/encuentros`. En la portada solo hay un enlace ("Ver los N encuentros", o "Encuentros que ya pasaron" si no hay próximos o hay uno solo).

Detalles que quedaron decididos con la D:

- **Sin foto:** el círculo de las iniciales va en marfil con las iniciales en terracota, solo dentro de la tarjeta del Olimpo (`MemberAvatar tone="ivory"`). El avatar del resto de la app no cambia.
- **"Nuevo" en 360 px:** el rótulo, "Nuevo", "En N días" y el chevron no entran en un renglón (medido: tampoco en 390 con "En 24 días"). En el aspecto de Mi Templo la marca va al lado del título del encuentro; en la fila de Ágora sigue junto al rótulo.
- **Una sola llamada del Olimpo para la portada** (`tabla=mes&periodo=esta`, la sede la elige el servidor). El panel del detalle ya no reinicia el store al montarse: lo reinicia la portada, así el detalle abre con lo ya pedido y cada entrada a Ágora sigue arrancando en lo que elige el servidor (Propuesta 23).
- **Primera visita:** marca guardada en el teléfono (`useTipsSeenStorage`, clave `agora-portada`, por alumno); la segunda frase de "tu lugar" explica de dónde sale el Aura y no vuelve a salir.

## Cambios por la versión final de la portada (sketch 050, 2026-12-02)

Franco aprobó la versión final del sketch 050 (`.planning/sketches/050-agora-titulos-y-contexto/`). Cambia respecto del sketch 048:

- **Orden:** Encuentros primero, Olimpo después (D-28 decía al revés). Sin encuentros próximos la pantalla abre con el aviso "Ninguno por ahora" y el Olimpo queda abajo (decisión 6 del plan, con la regla recomendada).
- **Los nombres salen de las tarjetas:** ENCUENTROS y OLIMPO son títulos de sección de la página, con filete. La tarjeta del Olimpo ya no lleva "OLIMPO" adentro y la del encuentro de la portada no lleva la fila "PRÓXIMO ENCUENTRO" ni su flecha (`EncuentroCard` con `kicker` en `null`). Mi Templo conserva su rótulo y su flecha.
- **La línea de Ágora a la vista:** "Ágora · la plaza de El Templo" es ahora el `<h1>` visible, pegada a la barra de arriba (que no lleva sombra en `/agora`). Oráculo decidió no tener título (D-22 del milestone); Ágora sí.
- **"Nuevo" es solo el punto** (en la portada, en la lista y en Mi Templo). La palabra se borró (`AGORA_COPY.newLabel`).
- **Una sola palabra para el botón:** "Voy" (reemplaza a "Yo también" y a "Asisto", también en la API y en el admin) y el contador dice "23 irán" (con la cantidad oculta, "irán" solo). "Quiénes van", "Mostrar cuántos van" y el aviso del celular "Mirá quiénes van" no cambian.
- **Enlace de la portada:** vive en el rótulo ENCUENTROS: "Ver los 2" o "Ya pasaron" (el nombre accesible sigue siendo "Ver los 2 encuentros" / "Encuentros que ya pasaron").
