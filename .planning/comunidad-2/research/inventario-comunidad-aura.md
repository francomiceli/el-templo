Inventario hecho sobre `origin/master` (`1261aab33`, 2026-11-25; `origin/staging` apunta al mismo commit). No hice checkout ni edité nada. Leí los documentos pedidos, incluidos los `.planning/phases` de la 214 y la 215 en `origin/master`.

**No pude verificar:** si ese commit está desplegado en producción, qué versión de la app está publicada en las tiendas (`el-templo-app/version.txt` dice 1.9.9), ni ningún dato de la base real (conteos, valores editados a mano, si las sedes de la 0271 siguen igual). Todo lo que sigue sale del código y de los documentos.

**Aviso de nomenclatura.** "Aura" tiene tres significados en el repo:
- La moneda de puntos.
- El pase "Actividades con Aura": `special_line` en NULL, es la línea por defecto de las actividades especiales (`activities.ts:28-33`, `EspecialesTab.vue`).
- "AURA CLUB", un festival (`/home/franco/projects/aura-web`, y los assets `public/desafio-aura/` del Desafío de la Barra).

## 1. Aura hoy (EXISTE)

**Fuentes y montos.** Los montos son constantes de código: `el-templo-api/src/modules/aura/amounts.ts:15-53`. `aura_config` solo es respaldo en `service.ts:66-78`, y no hay pantalla para editarlo.

| Fuente | Monto |
|---|---|
| Asistencia clase regular | 5 |
| Asistencia especial | 10 (desde 2026-11-25, `amounts.ts:20`) |
| Onboarding | 5 (`onboarding/service.ts:69-72`) |
| Entrenar en la app | 3, solo con el 80 % del tiempo propuesto (`sessions/routes.ts:562-612`) |
| Plan a medida | 3 (`goal-plans/routes.ts:482`) |
| Bloque libre | 2 (`free-blocks-service.ts:543`) |
| Estiramiento | 1 (`stretch-service.ts:839`) |
| Foto aprobada | 5, una sola vez (`profile-photo-service.ts:930`) |
| Antigüedad 3 / 6 meses / cada año | 15 / 25 / 50 (`amounts.ts:40`; job `jobs/tenure-milestones.ts:173`) |
| Rachas 7 / 14 / 30 / 60 / 100 | 5 / 10 / 15 / 25 / 50 (`amounts.ts:47`; `streak-reward.ts:139`) |
| Programas | 8 por semana, 50 por completo, editable por programa (`programs/service.ts:893-969`) |
| Regalo de alumno | 1 (`amounts.ts:31`) |
| Regalo de profe | 2 por defecto, rango 1 a 10 (`gift-rules.ts:73`) |
| Referido | 0 (`referrals/service.ts:784`) |

- **Montos por actividad.** `activities.aura_amount` (mig 0358, `activities.ts:44-47`) fija el Aura por presente. NULL usa la de la categoría (especial 10, regular 5), 0 significa que no da Aura, y el tope es 50 (`amounts.ts:67`). Se edita en `ActivitiesDialog.vue:183`.
- **Retroactivo.** La 0359 reescribió en el lugar las filas `attendance` especiales de 2026 de 5 a 10, así que el ledger no es append-only.
- **Tope diario.** El día paga una asistencia más lo que ya cobró la app, con máximo igual al valor de la clase (`day-cap.ts:118-150`). Con una clase de 5 el tope es 5. Estirar y bloque libre se suman aparte. Los regalos no cuentan para el tope.
- **Entrenar en la app.** Se paga una vez por día local por fuente (`daily-award.ts`).
- **Ledger.** `aura_transactions` (`db/schema/aura-transactions.ts:36-60`) tiene estas columnas:
  - `tenant_id`, `user_id`, `amount`, `created_at`.
  - `source_type`: enum de 16 valores (`:14-34`).
  - `reference_type`, `reference_id`: la referencia del movimiento.
  - `description`: varchar de 255.
  - No tiene columna de actor (quién lo generó) ni de sede.
  - Único `(user, source, reference_type, reference_id)`. No protege las filas con `reference_id` NULL.
- **Saldo.** `aura_balances.balance` es un caché que se mantiene en la misma transacción (`service.ts:91-95`). El "Aura ganada" que se muestra es la suma del ledger sin canjes (`earned.ts:37-83`).
- **Regalos.** El regalo no tiene fuente propia en el ledger: usa `source_type='social'` con `reference_type='aura_gift'` (`gift-service.ts:446`). La tabla `aura_gifts` (`aura-gifts.ts:49-122`) guarda dador, receptor, tipo de dador (`giver_kind`), sede, horario, fecha, asistencias de ambos, motivo, monto y estado (`vigente`/`anulado`, `void_cause`).
  - **Alumno a alumno:**
    - Un regalo por cada asistencia propia (único `uq_aura_gifts_tenant_giver_attendance`).
    - A compañeros con asistencia en la misma clase, visibles, no staff y no de prueba (`gift-eligibility.ts:2-30`).
    - Máximo 2 por persona por semana lunes a domingo (`gift-rules.ts:70`).
    - Ventana: día de la clase y el siguiente (`gift-rules.ts:54`).
    - Solo después de la hora de fin del horario.
    - El dador tiene que ver la lista: plan vigente y visible (`gift-eligibility.ts:259`).
    - Motivo de una lista cerrada de 4.
    - Quien regala no pierde Aura.
  - **Profe a alumno:**
    - Un rol "coach-like" con la sede asignada (`gift-service.ts:~495`).
    - Una vez por persona y por día de clase y por profe (único `uq_aura_gifts_tenant_coach_day`), sin tope de cantidad.
    - Monto vigente en `tenant_settings` clave `aura.gift_coach_amount` (`gift-settings.ts:38`), editable por dueño y admin.
    - Cualquier profe de la sede puede regalar a cualquier asistente.
  - **Receptor:** no tiene tope.
  - **Anulación** (`gift-void.ts`):
    - Por staff (dueño, admin, admin_sede en sus sedes, `gift-admin-routes.ts:85`), o automática al deshacer la asistencia.
    - Escribe una fila negativa (`social` / `aura_gift_void`) con el monto guardado.
    - No devuelve el cupo del dador.
    - El saldo del receptor puede quedar negativo (decisión ME-05).
- **Rutas de regalos.** Alumno: `/api/members/aura/gifts/pending`, `/gifts/candidates`, `POST /gifts`. Profe y admin: `/api/admin/aura/gifts`, `/gifts/:id/void`, `/gifts/by-coach`, `/gift-settings`.
- **Restas o penalizaciones.** No existe ninguna penalización, y no hay ruta ni pantalla de ajuste manual. Solo hay tres movimientos negativos:
  1. La reversa al deshacer una asistencia: `spend()` con `manual_adjustment` / `attendance_reversal`, sin `reference_id` (`attendance/service.ts:1442`). Si el saldo no alcanza, se registra y no se aplica (`:1455-1470`).
  2. La anulación de un regalo.
  3. El canje (ver sección 2).

## 2. Ranking, niveles y descuento

- **Ranking de Aura: NO EXISTE.** No hay endpoint, ni pantalla en la app, ni pantalla en el admin. `git grep leaderboard` no da nada en `src`.
  - Lo más cercano es el número de Aura al lado de cada anotado (`attendees-service.ts:315`), sin orden por puntos (orden de reserva). Y el roster del profe (sección 5).
  - Los documentos lo prohíben: 214 D-17 "Sin ranking entre alumnos", D-04, D-14 "Sin niveles de estatus", y `COMMUNITY-BENCHMARK.md` hallazgo 5 ("leaderboards = antipatrón").
  - La idea (a) contradice esas decisiones escritas.
- **Niveles, rangos e insignias de Aura: NO EXISTE.**
- **Kairos no es un nivel de Aura.** Es el nivel de entrenamiento por defecto de los alumnos nuevos: `users.level` default `kairos` (`users.ts:182`, migs 0140 y 0141). Da sesiones simplificadas con 2 ejercicios por bloque (`sessions/pipeline/utils/kairos.ts`).
- **`level-display.ts`** (`el-templo-app/src/modules/training/level-display.ts:16-46`) solo mapea el nivel de entrenamiento (kairos, alfa, delta, sigma, omega, spartan) a su letra griega y nombre.
- **Lo que sí actúa como insignia:**
  - El sello de antigüedad bronce / plata / oro: `VeteranSeal.vue`, usado en `MiTemploHeader.vue:41`.
  - Los hitos de antigüedad con Aura.
  - Las rachas con Aura.
- **Descuento por Aura: existe a medias, apagado solo en la pantalla.**
  - La API sigue completa: `aura/pricing-benefits.ts:112-243` y tramos 500 / 1.000 / 2.000 / 5.000 = 5 / 10 / 20 / 30 % (`subscriptions/types.ts:186-191`).
  - El canje usa `AuraService.spend`, que resta saldo pero no el "Aura ganada".
  - Excluye planes paquete, y pierde ante un descuento de partner o invitación igual o mayor (`pricing-benefits.ts:189-222`).
  - Se apagó quitando el bloque del selector en `AssignPlanDialog.vue:391-396` (fase 214 D-22): `auraSpend` queda siempre en null.
  - La API sigue aceptando `auraSpend` si alguien lo manda.
  - Con la escala actual (5 por clase), 500 puntos son unas 100 clases.
  - No hay canjes en toda la historia, según los documentos.

## 3. Privacidad (EXISTE)

- **Oculto / "Aparecer en las listas".** Se guarda en `member_profiles.community_visible` (boolean con NULL = regla por defecto, `member-profiles.ts:85-90`).
  - Se activa desde el Perfil en la app: `PUT /api/members/scheduling/attendees/visibility` (`scheduling/routes.ts:1438`). Desde el admin no se puede.
  - La regla vive en `community-visibility.ts:20-79`: la preferencia explícita gana. Por defecto es visible si es adulto (menor de 18 = oculto, sin fecha de nacimiento = adulto) y su sede es del país `AR`.
  - Quien está en sede de España queda oculto por defecto (`:50-55`). La 214 D-11 lo dice igual.
  - Un alumno solo ve la lista si él mismo es visible (reciprocidad) y tiene plan vigente. El staff siempre la ve (`listAccess`, `:70-79`).
- **Qué oculta.** No genera fila en la lista de anotados ni en las caras de la fila, y solo cuenta en `total` / `hiddenCount`.
- **Caminos de código que respetan la regla** (todos pasan por `effectiveVisible`; leen la columna en 5 lugares):
  1. Lista de anotados y caras del día (`attendees-service.ts:206`, `:253`, `:348`).
  2. Estado del propio alumno (`community-service.ts:102`).
  3. `hiddenCommunityUserIds` (`community-service.ts:123`), usado por los textos de regalos en el detalle de Aura, la celebración y la bandeja (`gift-label-inputs.ts:59`, `inbox-service.ts:379`).
  4. Quién puede regalar y recibir (`gift-eligibility.ts:259`, `:395`). Quien se oculta no regala ni recibe.
  5. `GET /auth/me` (`auth/routes.ts:1139`).
- **No oculta** frente al staff: el roster de Horarios muestra a todos con su Aura.
- **Fotos con aprobación.** `member_photos` (`member-photos.ts`) tiene estados `pendiente`, `aprobada`, `rechazada`, `quitada`, `reemplazada`, `fallida`, y origen `alumno` o `ficha`.
  - El alumno acepta normas, sube la foto y el servidor la re-codifica a 1024 px sin EXIF (`profile-photo-service.ts:21-27`).
  - Mientras está pendiente, los demás ven la foto anterior o las iniciales.
  - Revisan los roles `PHOTO_REVIEW_ROLES`: admin, owner, gestion, recepcion y admin_sede (`permissions.ts:240`).
  - Las fotos de la ficha (subidas por el staff) se espejan como aprobadas (214 D-43).
- **"Reportar foto"** (EXISTE): `POST /profile-photos/:photoId/report` (`profile-photo-routes.ts:135`).
  - Un reporte por persona y foto.
  - La foto sigue visible y entra primero en la cola del admin (Comunidad → Fotos, con contador).
  - No hay bloqueo entre alumnos (214 D-45).

## 4. Asistencia

- **Cómo se marcó (EXISTE).** `attendance.source` es un enum `qr | manual | wellhub | wellhub_manual` (`attendance.ts:27-32`).
  - `qr` es el autoservicio del alumno (`attendance/service.ts:359`). Exige una reserva con horario a ±20 minutos (`shared/checkin-window.ts:13`, `service.ts:299`) y deja la reserva en `qr_escaneado`.
  - `manual` lo marca staff, en `coachCheckIn` (`service.ts:1109`) y en `forceCheckIn` (`:581`). Deja la reserva en `confirmado`.
  - `forceCheckIn` guarda `schedule_id` en NULL; `coachCheckIn` sí lo guarda.
  - El enum no distingue profe, recepción o admin, y no hay columna de quién marcó. Eso solo va al log (`service.ts:~647`).
  - El `reason` queda únicamente en `aura_transactions.description` ("Asistencia manual: …"), y solo si esa asistencia dio Aura.
  - Una asistencia manual puede ser un alumno sin reserva que no escaneó, que entró de visita o que se olvidó del QR. El enum no los separa.
  - `wellhub_manual` y `wellhub` no dan Aura.
- **No-show (EXISTE, con matices).** `bookings.status` tiene `reservado | qr_escaneado | confirmado | cancelado | lista_espera | no_show` (`bookings.ts:19-26`).
  - Un job pasa a `no_show` las reservas aún en `reservado` con fecha anterior a hoy en la zona de la sede (`jobs/mark-no-shows.ts:175-188`) y descuenta una clase del plan. Las reservas Wellhub no descuentan.
  - Hay un KPI de tasa de no-show en el admin (`analytics/service.ts:1428-1468`).
  - Antes del 2026-11-25 (mig 0360) las canceladas y no_show se borraban al re-reservar el mismo turno (`0360_…sql:6-10`), así que el historial anterior de faltas es incompleto. Otros caminos también borran reservas: `scheduling/service.ts:1369` y `booking-population.ts:348`.
- **Cancelación tardía: NO EXISTE como estado.** El alumno no puede cancelar dentro de la ventana de la actividad: `booking-service.ts:600` lanza 400, con 20 minutos por defecto (`booking-constants.ts:17`) y `activities.cancel_close_minutes` por actividad. Cancelar sí fija `status='cancelado'` y `cancelled_at` (`booking-service.ts:~606`).
- **Implementabilidad.** "No cancelaste" equivale al `no_show` que ya existe, con datos disponibles desde el 2026-11-25. "Te marcó el profe" solo se detecta como `source='manual'` o `booking_status='confirmado'`, pero no distingue quién marcó ni por qué. Que falte un `marked_by` es un hecho.

## 5. Qué ve el profe del alumno (EXISTE desde 2026-11-25)

Commit `44f7f03bf`: en el detalle de la clase en Horarios (`SlotDetailDialog.vue:341,403,468,565`, componente `RosterAura.vue`) el profe ve "✦ N" con el Aura ganada (`attendance/service.ts:709-710,932`, `scheduling/service.ts:733`, `attendees-service.ts:305`). Es null si el Aura es 0 o si el gimnasio no tiene el módulo `templo-gamification`.

Además ve:
- Segmento de asistencia (Óptima, Regular, Alerta, Ausente).
- Antigüedad, aniversario y cumpleaños.
- Fecha de vencimiento del plan.
- Etiqueta de invitado.
- Registro del día de salud (solo coach y admin).

En la ficha del alumno (`AlumnoDetailPage.vue`) NO hay Aura. El detalle de Aura es privado y solo lo ve el dueño de la cuenta (`aura/member-routes.ts`).

Los profes no ven la página Comunidad: en el menú del admin no aparece (`templo-config.ts:234`). El botón de regalar está en la clase.

## 6. Eventos y actividades especiales

- **Modelo.** No hay entidad "evento". Una especial es una `activities` con `is_special=1` y `special_line` (`activities.ts:27-33`), colgada de un `schedules` semanal (`day_of_week` 1 a 6, hora de inicio y fin, `schedules.ts:31-33`).
  - No hay fecha de vigencia propia. Solo existen `schedule_exceptions` para cancelar una fecha (`schedule-exceptions.ts`) y `deleted_from` / `is_active`.
  - Un evento de una sola fecha se simula con un horario recurrente y se corta a mano. No encontré mecanismo nativo de evento puntual, ni de periodicidad más allá de la semanal. Tampoco encontré una forma de poner un horario en domingo (el comentario de `schedules.ts:31` dice 1 = lunes a 6 = sábado).
  - Las "masterclass" son un pase especial (`subscription_plans.plan_category='especial'`, `special_line`) más una actividad. Lo confirma la mig 0357.
  - Los avisos de TV tienen formato "evento" solo de visualización (`communications.ts:167-175`).
- **Cómo se anota la gente.** Con reserva: `bookings` con `booking_date`; también hay lista de espera y cupo por actividad (`max_capacity`).
- **Asistencia.** Es la misma que para una clase (QR o manual). El Aura sale de `attendanceAuraFor` (`amounts.ts:75-83`).
- **Lista de anotados.** Existe para cualquier horario activo de una sede física y del mismo país que el alumno (`attendees-service.ts:19-24`, ruta `scheduling/routes.ts:1493`; las caras en lote: `:1535`). Cuenta `reservado`, `qr_escaneado` y `confirmado`, no pruebas, y respeta la privacidad de la sección 3.

## 7. Geografía

Es un solo gimnasio (tenant 1) con varias sedes, no un tenant por país.
- `branches.country` (default `AR`, `branches.ts:48`) y `branches.timezone`.
- Datos web de la sede: `locality`, `region`, `postal_code`, `publish_on_web` (`branches.ts:85-87`). La 0271 siembra Mar del Plata para CONST, JUJUY, MORENO, ALEM, ALBERTI, MOGOTES y PARK, y Barcelona / Cataluña / `ES` para BCN. CHAPADMALAL y ONLINE no se publican y no tienen `locality`.
- El código solo conoce los países `AR | ES` (`country-scope.ts`).
- El alumno hereda su sede por `users.branch_id`. `users.country` es solo para staff con alcance por país. `users.address` es un texto libre sin ciudad (`users.ts:193`).
- `GET /auth/me` devuelve `branchLocality` (`auth/routes.ts:1052-1069`).
- La app solo pide dirección en Mar del Plata (`member-address.ts:16`).
- Los precios de planes son por país y moneda (mig 0091). Novedades, Comunicaciones y campañas se dirigen por sede, con selector agrupado por país.
- Las listas de anotados ya quedan acotadas al país del que mira.

## 8. Superficies de comunidad

**App de alumnos:**
- Barra inferior: Mi Templo, Guía, Entrenar, Reservas y Planes (`MainLayout.vue:562-576`). No hay pestaña Comunidad.
- Mi Templo (`MiTemplo.vue`): encabezado con foto, antigüedad y Aura (`MiTemploHeader.vue`), card de hoy con oferta de regalar (`TodayCard.vue`, `GiveAuraSheet.vue`), Novedades, celebración de Aura (`AuraCelebrationCard.vue`) y detalle privado (`AuraDetailSheet.vue`).
- Novedades: son oraciones cortas escritas por el admin (tabla `novedades`, `communications.ts:237-277`), con alcance por sede y push opcional.
- Reservas: caras y número de anotados en cada fila, y hoja "Quiénes van" (`AttendeesSheet.vue`).
- Perfil → sección Comunidad (`#comunidad`, `ProfilePage.vue:119`): visibilidad y foto.
- Bandeja de notificaciones (`NotificationsPage.vue`, campana `NotificationBell.vue`): tabla `member_notifications` con retención de 90 días (`inbox-rules.ts:11`). Guarda todo lo que sale por push, más la Aura celebrada (commit `64cc98b9a`).
- NO EXISTE: feed o muro, y la fase 216 "pestaña Comunidad" (solo es una idea en `215-CONTEXT.md` Deferred; no hay carpeta de fase 216).

**Push:**
- El enum `notification_category` tiene 7 valores: `entrenamiento`, `programas`, `motivacion`, `anuncios`, `planes`, `referidos` y `regalos_aura` (`notifications.ts:18-26`).
- En el Perfil solo hay interruptores para 5: Entrenamiento, Programas, Planes, Regalos de Aura (solo con el módulo prendido) y Novedades (`anuncios`) (`notification-categories.ts:17-40`). No se ve interruptor para `motivacion` ni `referidos`.

**Admin → Gerencia → Comunidad** (`ComunidadPage.vue`, ruta `routes.ts:161`):
- Pestaña Fotos: cola, aprobar y rechazar con motivo. Quién revisa: sección 3.
- Pestaña Regalos de Aura: lista, anular, medición de 4 semanas, valor del regalo del profe y conteo por profe y semana.
- Roles: dueño, admin y admin_sede ven Regalos (`templo-config.ts:233`).

## 9. Alumnos nuevos: PARCIAL, sin producto para el primer mes

Lo que existe:
- Onboarding con cuestionario, nivel Kairos por defecto y 5 de Aura.
- La Guía "Empezá acá".
- El primer hito de Aura recién a los 3 meses.
- Sesiones de prueba para leads, con embudo (`analytics/trial-funnel-service.ts`) y cadencia manual de mensajes (`trial_followups`).
- El segmento de asistencia queda NULL antes de 1 mes (`analytics/engagement-service.ts`).
- Un motor de notificaciones por reglas con disparadores `member_since_days`, `days_without_attendance` y `segment_is`.

NO EXISTE: hitos, seguimiento o pantalla del primer mes.

## 10. Métricas ya instrumentadas (EXISTE)

- Asistencia semanal por alumno activo: `analytics/frequency-service.ts` (promedio de visitas por semana en 4 semanas, bandas Inactivo/Bajo/Medio/Alto, lista de "enfriándose"). Ruta `/frequency` (`analytics/routes.ts:922`).
- Únicos 7 / 14 / 30 días y adopción de check-in por sede: `/attendance/unique-members` y `/attendance/checkin-adoption` (`analytics/routes.ts:271`, `:302`), servicio `attendance-metrics-service.ts`.
- Retención por cohortes de ciclos de plan: `/retention` (`:375`), `retention-service.ts`. Además `/churn`, `/ltv`, `/funnel`, `/trial-funnel`, `/engagement`, `/member-flows`.
- Aperturas de app: `member_logins` guarda una fila por cada `GET /auth/me` de un socio, sin deduplicar (`segmentation/service.ts:259`, `auth/routes.ts:1077`).
- Aperturas de la lista de anotados: `community_list_opens`.
- Línea de base manual de la 214 (consultas SQL, no instrumentación): 1,4 a 1,7 reservas y 1,2 a 1,5 asistencias por alumno por semana, con unos 1.200 activos (`214-comunidad-anotados-aura/consultas/07-linea-de-base.sql`).
- El admin tiene un tablero semanal de gerencia (`weekly_board_*`).

## Contradicciones entre documentos y código

1. **Revisión de fotos.** 214 D-46 dice "`MEMBER_ROLES`, profes incluidos". El código excluye a `coach` y `coach_actividad` (`permissions.ts:240`, por decisión del 2026-11-18). El CONTEXT quedó desactualizado.
2. **Tope de 5 al día.** 214 D-18 y D-64 dicen "nunca más de 5". Desde el 2026-11-25 las especiales valen 10 y la 0359 reescribió el ledger. `day-cap.ts` ya lo contempla, pero el texto de D-64 está desfasado.
3. **Aura para el staff.** 214 D-15 (no mostrar) fue revocada por D-58. El código la muestra al profe en el roster (commit del 2026-11-25), no en la ficha del alumno.
4. **Graduación automática de Kairos a Alfa.** `STATE.md` dice "graduation is event-driven… 5 tests" y la verificación de la fase 130 la da por hecha. En `origin/master` no encuentro implementación ni el test `kairos-graduation.test.ts`; solo quedan comentarios (`users.ts:184`, `members/service.ts:1959`). No encontré el motivo.
5. **Montos de la doc de valores.** `214-AURA-VALORES-RESEARCH.md` dice que `aura_config` manda en cuatro fuentes y que los programas valen 15 y 100. El código usa constantes y 8 y 50 por defecto (la 0344 migró los valores).
6. **Ranking.** Las decisiones 214 D-17 y D-04 y el benchmark desaconsejan el ranking público. La idea (a) del roadmap las contradice. La doc advierte además que un número al lado del nombre ya funciona como ranking implícito (`214-AURA-VALORES-RESEARCH.md` §2).
7. **AGORA.** Era un proyecto separado (Next.js, Hono y Postgres con RLS, en `/home/franco/projects/AGORA`): red social gamificada con moneda AURA, tiers, leaderboard semanal por sede, squads y misiones. Sus recomendaciones P0 a P2 (`COMMUNITY-AGORA-CONTRAST.md`) no se portaron a este repo. No hay squads, leaderboards ni misiones. Según el contraste, sus 14 notificaciones y el reparto de Aura eran un riesgo de sobrecarga.
   - Parcialmente alineado: asistencia como fuente principal de Aura (72 % a 80 % según la investigación de valores) y preferencia de push por categoría (ya existía).
   - Contrario a las recomendaciones: el lanzamiento fue a todas las sedes a la vez, sin piloto.

## Tabla final

| Idea | Estado | Se reutiliza | Obstáculo técnico principal |
|---|---|---|---|
| (a) Ranking público de Aura | NO EXISTE | `earnedAuraByUsers` / `shownAuraByUsers` (`aura/earned.ts`); el mismo filtro de visibilidad | No hay endpoint ni pantalla. Contradice 214 D-17. La visibilidad por defecto oculta a los alumnos de España y a los menores de 18, y el Aura de un oculto igual se ve al staff |
| (b) Filtros por ciudad o país y vista general | NO EXISTE | `branches.country` y `branches.locality`, `users.branch_id`, `attachCountryScope` | La lista de anotados ya queda acotada al país del que mira, y no hay vista global. Las sedes de Argentina son todas de Mar del Plata, así que "ciudad" solo distingue Mar del Plata de Barcelona. Los alumnos de España arrancan ocultos |
| (c) Niveles o rangos visibles en el perfil | NO EXISTE | `VeteranSeal.vue` (antigüedad), el nivel Kairos (`level-display.ts`) y el Aura ganada del encabezado | Kairos es el nivel de entrenamiento, no de estatus. No existe ningún umbral de Aura. 214 D-14 los descartó |
| (d) Penalización por marcado del profe o reserva no cancelada | NO EXISTE; PARCIAL en datos | `attendance.source`, el `no_show` del job, `bookings.cancelled_at`, la fila negativa del ledger (`spend()` o `awardInTransaction`) | `source='manual'` no distingue quién marcó ni por qué (entra el alumno sin reserva o sin QR). No hay actor guardado. El historial de faltas anterior al 2026-11-25 es incompleto. `spend()` falla con saldo insuficiente y la reversa existente no se aplica en ese caso |
| (e) Lista de "no participo" | PARCIAL | `member_profiles.community_visible` y `effectiveVisible` (5 caminos de código) | Es un oculto de listas, no de juego, y solo se activa desde la app (el admin no puede ocultar a nadie). No hay vista de quiénes se ocultaron ni de "no participo" aparte. Nada excluye a un oculto de un ranking futuro |
| (f) Reglamento o tope para el Aura de los profes | PARCIAL | Único `uq_aura_gifts_tenant_coach_day`, monto 1 a 10 en `tenant_settings`, anulación por staff, conteo `/gifts/by-coach`, ventana de 2 días | Sin tope de cantidad ni de presupuesto por profe: cualquier profe de la sede, una vez por persona y por día. Otro profe puede dar a la misma persona. La doc fijó "cuando les nace" |
| (g) Profe ve el Aura del alumno | EXISTE | `shownAuraByUsers`, `RosterAura.vue` en el detalle de clase | Solo en el roster de Horarios, no en la ficha del alumno (`AlumnoDetailPage.vue`) |
| (h) Descuento para el top 10 | NO EXISTE; PARCIAL el descuento | Hook `pricing.adjust`, `AURA_DISCOUNT_TIERS`, `auraSpend` | Es por saldo gastado, no por posición. No hay ranking. La UI está apagada (`AssignPlanDialog.vue:391`), y gastar resta saldo. El orden de magnitud con la escala actual no cuadra con los tramos |
| (i) Eventos puntuales con asistencia manual, lista de participantes y periodicidad | PARCIAL | `activities.is_special`, `schedules`, `schedule_exceptions`, `coachCheckIn` (asistencia manual), `AttendeesSheet` | No hay modelo de evento puntual: `schedules` es una plantilla semanal sin vigencia (`day_of_week` 1 a 6). La asistencia manual y la lista de participantes sí existen |
| (j) Aura extra por especiales o verticales | EXISTE (desde 2026-11-25) | `activities.aura_amount` (mig 0358), `AURA_AMOUNTS.attendanceSpecial=10`, `attendanceAuraFor`, `ActivitiesDialog.vue` | Ya implementado. Sin Aura configurada, toda especial vale 10 y el ledger de 2026 fue reescrito (0359). La doc 214 no lo refleja |
| (k) "Tu primer mes en el templo" | NO EXISTE | Onboarding, Kairos, motor de reglas de notificaciones (`member_since_days`), `trial_followups`, la Guía | No hay estado del primer mes. El segmento de asistencia es NULL antes de 1 mes. El primer hito de Aura es a los 3 meses. La graduación automática de Kairos no está en el código (ver contradicción 4) |
| (l) Reactivación a inactivos con Aura alta | NO EXISTE | Campañas por email (`campaigns/audience-service.ts`: `bajas`, `alerta_ausente`, `prueba_no_convertida`), magic link `volver`, `frequency-service` (lista de inactivos) | Ninguna audiencia, regla de push ni disparador usa Aura. Hay que sumar la condición de Aura. El Aura de quien se dio de baja se conserva en el ledger y el saldo |