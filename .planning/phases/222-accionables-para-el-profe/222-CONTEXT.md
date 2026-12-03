# Phase 222: Accionables para el profe - Context

**Gathered:** 2026-12-03
**Status:** Discuss cerrado. Franco eligió cada punto y aprobó los textos y el diseño (sketch 053 A). Listo para planificar.

Las decisiones de este documento son D-01 a D-24 de la fase 222. El registro completo, con las palabras de Franco y los datos de prod, está en `222-DISCUSSION-LOG.md` (decisiones A-01 a A-28). Las decisiones del milestone se citan como "milestone D-xx" (`.planning/comunidad-2/DECISIONES.md`). La parte de la app ("El comienzo") se separó en la fase **222.1** (D-24).

<domain>
## Phase Boundary

En el detalle de una clase del admin (`SlotDetailDialog.vue`), los anotados se ordenan por **grupos de accionables**. Cada grupo dice qué hacer con esa persona, en lugar de mostrar una lista de alumnos con etiquetas sueltas (milestone D-12). Toca **API + admin** y sale con deploy, sin pasar por las tiendas.

Entra:
- Los cinco grupos, sus reglas y sus textos.
- La pantalla de gerencia para editar los textos.
- El botón "Ocultar viñetas", con la preferencia guardada por profe.
- La limpieza de las etiquetas que hoy aparecen por alumno.

No entra:
- Registrar lesiones (D-08).
- Las "condiciones del Aura" (que venir sin reservar reste, QR contra asistencia a mano): siguen en DECISIONES "para no perder".
- La tarjeta "El comienzo" y las secciones nuevas de la Guía: van en la 222.1.
- Cambiar de dónde salen los aniversarios.

</domain>

<decisions>
## Implementation Decisions

### Estructura de la lista

- **D-01:** La lista de la clase se arma **por grupos**. Arriba van los grupos, cada uno con su texto y sus alumnos, y abajo **"El resto"**. La asistencia se sigue marcando desde la misma lista. Quien cae en dos grupos **aparece en los dos** (ACC-01, ACC-03).
- **D-02:** Orden fijo, decidido por Franco: **Sesión de prueba → Para celebrar → Nuevo → Vuelve tras ausencia → Molestia o mal día → El resto**. Los grupos vacíos no se muestran.
- **D-03:** Los grupos aparecen en las dos vistas del diálogo: la del día de la clase (asistencia) y la de días futuros (reservas), para que el profe pueda preparar la clase de mañana. La lista de espera y lo que hoy se restaura al reactivar siguen como están, fuera de los grupos (criterio de Claude).
- **D-04:** "Molestia o mal día" lo ven solo los roles que hoy ven el registro del día (`CHECKIN_ROSTER_ROLES`: admin, owner, coach, coach_actividad). Para recepción, gestión y admin_sede, el grupo no existe y esas personas quedan en los demás grupos o en "El resto". Cumple el criterio 5 de la fase: no mostrar datos de salud a quien hoy no los ve.

### Los grupos

- **D-05 · Sesión de prueba:** la reserva tiene `is_trial`. Al lado del nombre van solo los datos que haya: la edad (si hay fecha de nacimiento, que tiene el 38 %), "2.ª prueba" si ya tuvo otra, y las respuestas del cuestionario de la app si lo hizo (el 1 % lo hace antes de venir). No se agrega ningún campo al agendar.
- **D-06 · Nuevo:** sus **primeros 30 días desde la primera membresía paga**, es decir el `MIN(start_date)` de `subscriptions` con `membership_kind='paga'`, `price_paid > 0` y un plan que no es de prueba (ignorar `membershipKindOverride`). El día 31 sale. En Wellhub, que no tiene suscripciones, se cuenta desde su primera asistencia por Wellhub. **Si tiene las dos, se cuenta desde la que pasó primero** (Franco, 2026-12-03, DP-5 opción A): el que viene de Wellhub hace un año y hoy compra su primera membresía no es nuevo. Un exalumno que vuelve no es nuevo. Al lado del nombre: **"día 9 · 3.ª clase"**, con las clases contadas desde la primera paga; la sesión de prueba no cuenta. El "· El comienzo N de 7" se suma cuando salga la 222.1.
- **D-07 · Molestia o mal día:** entra con lo negativo del registro **de hoy** (energía `bajo`, sueño `mal`, molestia `moderada`) o con una **molestia moderada de los últimos 7 días**. Sale si después marca "ninguna". Al lado del nombre: "molestia moderada en hombros (hace 2 días)" o "durmió mal (hoy)". Reutiliza `check_in_responses` y la lógica de `roster-service.ts` (`concernScore`).
- **D-08:** **No se registran lesiones** en esta fase: ni un campo para el profe ni una pregunta nueva para el alumno. Franco: "no vamos a ir con esto". Por eso el grupo se llama "Molestia o mal día" y no "lesión".
- **D-09 · Vuelve tras ausencia:** **14 días o más** desde su asistencia anterior. Al lado del nombre: "volvió después de 18 días". `getSlotAttendance` ya calcula la asistencia previa en lote (`attendance/service.ts:~893-905`); hay que exponerla y calcularla también en la vista futura.
- **D-10 · Para celebrar:** la misma regla que hoy, sin cambios. El cumpleaños sale de `dateOfBirth` (`shared/birthdays.ts`) y los aniversarios de 3 meses, 6 meses, 1 año y después anuales, de `createdAt` (`shared/tenure-milestones.ts`). Aparece si la fecha cayó entre la clase anterior y hoy. **No** se pasa a contar desde la primera paga, para no contradecir el "X años en El Templo" de la app ni la Aura por antigüedad. Al lado del nombre: "🎂 cumple 34 hoy" o "🎉 1 año en El Templo".

### Textos (ACC-02)

- **D-11:** Formato fijo para todos los grupos: **una línea de contexto y tres viñetas**, cada una con su comienzo en negrita. Franco: "así se ve formalizado para el profe en 3 cosas que no pueden faltar". Los textos por defecto, aprobados por Franco palabra por palabra:

  **Sesión de prueba.** Es su primera vez en El Templo.
  - **Al llegar**, preguntale qué lo trae, si tiene alguna lesión o dolor y si entrenó antes.
  - **Si le falta entrenamiento**, no le exijas el bloque completo: dale ejercicios para que muestre su fuerza y vaya entendiendo su cuerpo.
  - **Al terminar**, preguntale cómo se sintió.

  **Para celebrar.** Hay algo para festejar.
  - **Al llegar**, saludalo por su cumpleaños o su aniversario en El Templo.
  - **Durante la clase**, que el grupo se entere: una mención o un aplauso al empezar.
  - **Al terminar**, regalale Aura desde la lista.

  **Nuevo.** Está en su primer mes en El Templo.
  - **Al llegar**, saludalo por su nombre y preguntale cómo viene con las clases.
  - **Durante la clase**, asegurate de que entienda la mecánica: qué bloque toca, qué formato es y qué versión del ejercicio le conviene.
  - **Al terminar**, recordale que en la app tiene "El comienzo" para seguir aprendiendo.

  **Vuelve tras ausencia.** Volvió después de una pausa.
  - **Al llegar**, dale la bienvenida y preguntale por qué paró, sin reproche.
  - **Durante la clase**, que arranque más suave: menos carga o una versión más simple del ejercicio.
  - **Al terminar**, preguntale cómo se sintió y animalo a reservar la próxima.

  **Molestia o mal día.** Hoy no viene al 100 %.
  - **Al llegar**, preguntale cómo está la zona o cómo se siente.
  - **Durante la clase**, dale una versión que no cargue la zona, o bajale la intensidad si durmió mal o tiene poca energía.
  - **Al terminar**, preguntale cómo terminó.

  "El resto" no lleva texto.
- **D-12:** La viñeta de "Nuevo" nombra "El comienzo", que llega con la 222.1. Si la 222 sale antes, el texto puede quedar así (Franco lo aprobó así) o gerencia puede ajustarlo con D-13.
- **D-13 · Gerencia edita los textos (ACC-05):** hay una pantalla en el admin para editar la línea de contexto y las tres viñetas de cada grupo. Franco eligió esto frente a dejarlos fijos. Lo siguiente es criterio de Claude, sin objeción de Franco:
  - Editan owner y admin.
  - El texto es por gimnasio (tenant), no por sede.
  - Los de D-11 quedan como valor por defecto, con un botón **"Volver al texto original"**.
  - En otros gimnasios, "El Templo" se reemplaza por el nombre del gimnasio.
  - Un cambio se ve en la próxima apertura del diálogo.

### Etiquetas por alumno

- **D-14:** **Se sacan**:
  - la antigüedad "Nuevo / 1-3 / 3-6 / +6" (contada desde `createdAt`, choca con el grupo Nuevo)
  - la línea de 🎂/🎉 (ya está en "Para celebrar")
  - los chips del registro del día (ya están en "Molestia o mal día")
  - el badge "PRUEBA" (ya está su grupo)
- **D-15:** **Quedan**: la asistencia (Óptima / Regular / Alerta / Ausente; Franco: "mantené asistencia"), el vencimiento, Wellhub, Visita·Sede, Invitación y ✦ Aura. Hoy la asistencia se oculta cuando la antigüedad es "nuevo" (`MemberTags.vue:40`); pasa a ocultarse para quien está en el grupo Nuevo (criterio de Claude: en el primer mes no hay historial).
- **D-16:** La antigüedad se saca **solo de este diálogo**. Si `MemberTags` se usa en otras pantallas, ahí queda como está, salvo que el planificador encuentre un motivo para cambiarla.

### Diseño (sketch 053, elegido por Franco)

- **D-17:** Variante **A · La ficha**. Cada grupo es un bloque con banda de color a la izquierda: ícono, título, contador, línea de contexto y las tres viñetas a la vista, con sus alumnos debajo. "El resto" va gris y sin texto. Usa la paleta cálida, sin azul:

  | Grupo | Color |
  |---|---|
  | Prueba | ámbar |
  | Celebrar | dorado |
  | Nuevo | terracota |
  | Vuelve | salvia |
  | Molestia | ladrillo |
  | El resto | gris |

  Referencia: `.planning/sketches/053-lista-por-accionables/` (abre por defecto en la A; capturas `A-ver.png` y `A-ocultas.png`).
- **D-18:** En la línea de los contadores del encabezado va un botón **"Ocultar viñetas" / "Mostrar viñetas"**. Al ocultarlas queda solo la línea de contexto. **La preferencia se guarda por profe** en el servidor, por usuario, para que lo siga entre el celular y la compu (que sea en el servidor es criterio de Claude). Por defecto: viñetas visibles.
- **D-19:** El dato de cada grupo va en la línea debajo del nombre, en lugar de la línea de 🎂/🎉. Si alguien está en dos grupos, en cada uno se ve solo el dato de ese grupo.

### Criterios de aceptación de la fase (del ROADMAP, ajustados)

- **D-20:** El criterio 2 queda: una persona de prueba aparece con la indicación de no exigirle el bloque completo y darle ejercicios para que muestre su fuerza (D-11).
- **D-21:** El criterio 3 queda: el nuevo se cuenta desde la primera membresía paga y no desde la cuenta (D-06).
- **D-22:** El criterio 5 queda: los datos de salud que se muestran son los que el profe ya puede ver hoy (D-04, D-07).

### Fuera de esta fase

- **D-23:** Las "condiciones del Aura" no entran. Franco: "no importa esto ahora".
- **D-24:** "El comienzo" (tarjeta de la app, +20 de Aura, secciones nuevas de la Guía) va en la **fase 222.1**, que sale con build a tiendas. Ver `222.1-CONTEXT.md`.

### Claude's Discretion

- Dónde viven los textos editables (tabla nueva por tenant o ajuste existente) y cómo se marca "texto por defecto" contra "texto editado". Si es tabla nueva gym-owned, aplican los 5 conteos fijos y los 3 gates de tenancy de las rutas nuevas (ver memorias `reference_tabla_gym_owned_nueva_cinco_conteos` y `reference_gates_tenancy_ruta_job_nueva`).
- Si los grupos se calculan en la API (recomendado: una sola fuente para las dos vistas) o en el admin.
- Cómo se obtiene la primera paga sin N+1, en lote para todos los anotados. Hay consultas parecidas en `analytics/ltv-service.ts:238`, `referrals/invitation-conversion.ts` y `analytics/trial-funnel-service.ts`.
- Dónde se guarda la preferencia de "Ocultar viñetas".
- Textos exactos de los datos por alumno ("día 9 · 3.ª clase", "2.ª prueba", "hace 2 días") y del caso "sin registro".
- Toda consulta nueva lleva `tenantWhere`. Las consultas principales de `getSlotAttendance` sobre `bookings` y `attendance` hoy dependen del join a `users` (docblock `service.ts:660-666`): revisarlo al tocar esa función.

</decisions>

<code_context>
## Código existente

- `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue` (2.124 líneas): vista futura (~251-511) y vista de hoy o pasada (~514-648). En la de hoy, "PRUEBA" se cruza desde `slotDetail.bookings` (`trialBookingIds`, líneas 1142-1148).
- `GET /schedules/:id/detail` → `getSlotDetail` (`scheduling/service.ts:631`) y `GET /admin/attendance/slot/:scheduleId/:date` → `getSlotAttendance` (`attendance/service.ts:667`).
- `MemberTags.vue`, `CheckInChips.vue`, `RosterAura`, `InvitationTag`.
- `shared/date-utils.ts:254` (`computeSeniority`), `shared/birthdays.ts`, `shared/tenure-milestones.ts`, `check-ins/roster-service.ts` (`concernScore`), `permissions.ts:568` (`CHECKIN_ROSTER_ROLES`).

</code_context>

<canonical_refs>
## Referencias

- `222-DISCUSSION-LOG.md`: el registro completo del discuss (A-01 a A-28), los datos de prod y el inventario.
- `.planning/sketches/053-lista-por-accionables/`: diseño elegido.
- `.planning/comunidad-2/research/accionables-profes-buenas-practicas.md`: investigación de buenas prácticas.
- `.planning/comunidad-2/DECISIONES.md`: milestone D-12 y D-18.

</canonical_refs>
