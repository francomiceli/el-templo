# Inventario de solo lectura: tickets/créditos por horario y "Tu primer mes en el templo"

Todo sale de `origin/master` (1261aab33, 2026-11-25), con `git grep` y `git show`. No usé el checkout local ni toqué nada. Las rutas son relativas a `el-templo-api/src/` salvo que diga otra cosa.

## PARTE A: Planes, clases y cupos

### 1. Modelo de planes y membresías

**`subscription_plans`** (`db/schema/subscription-plans.ts:33-98`):
- Identidad y plan: `name`, `description`, `planTier` (flex | foundation | performance | other), `bookingMode` (fixed | flexible) y `planCategory`.
- Precios: `priceRegular`, `priceZero` y `priceCreditCard` (nullable), todos enteros.
- Vigencia y cupo: `durationDays`, `classesPerWeek` (nullable) y `monthlyClassBudget` (solo para el pase especial).
- Pase especial: `requiresPresencial` (Socio vs Externo) y `specialLine` (NULL = "Actividades con Aura").
- Flags: `multiBranch`, `isTrial`, `allowsInvitationDiscount`, `isGroup`, `groupMaxMembers`, `isActive`, `isArchived`, `grantsAllPrograms` y `linkedProgramId`.
- País y moneda: `country` (default AR) y `currency` (default ARS).
- El nombre es único por (tenant, nombre, país) (`:92`).

**Categorías de plan** (`:24-31`): `presencial`, `online_regular`, `online_goal`, `online_coach`, `especial` y `paquete`. El código las agrupa en tres (`subscriptions/types.ts:57`):
- `presencial` y `paquete` van al grupo presencial.
- `especial` va al grupo especial.
- Las tres `online_*` van al grupo online.

**Tipos de plan que el código distingue** (verificado en código; la lista real de la base de producción no la pude ver):
- Mensual o largo con `classesPerWeek`. `seed-production.ts` siembra Flex (30 días, 2 por semana), Flex+ (30, 6), Foundation (120, 2), Foundation+ (120, 6) y Performance (240, 6).
- Presencial sin `classesPerWeek`, es decir sin tope.
- Online, sin `classesPerWeek` ni presupuesto.
- Fijo vs flexible. El fijo ancla horarios en `subscription_schedules` y los pre-reserva.
- Pase especial (`especial`), con una línea (Aura, Yoga, etc.).
- `paquete`, corto plazo. Si además es `isTrial`, es el plan "Invitación" (`types.ts:143`).
- Sesión de Prueba: `presencial` con `isTrial`.
- Clase única: 1 día, 1 clase (`subscriptions/coverage.ts:166-172`).
- Semana de partner: `paquete` de 7 días, 3 clases, precio 0 (`scheduling/partner-week-service.ts:1-40`).

**`subscriptions`** (`db/schema/subscriptions.ts:53-119`):
- Estado: `status` (active, paused, cancelled, expired, completed, changed, scheduled) y `startDate`/`endDate`.
- Cobro: `pricePaid`, `currency` y `priceTypeApplied` (regular, zero, credit_card).
- Descuentos: `auraDiscount*`, `referralDiscount*`, `partnerDiscount*`, `priceOverrideAmount`/`priceOverrideReason`, `boardingPassUsed` y `priceRegularSnapshot`.
- Clasificación: `membershipKind` (paga, bonificada, staff).
- Saldo de clases: `classesRemaining`, `classesBudget` y `replacementCredits`.
- Encadenado: `previousSubscriptionId`. La pausa usa `pausedAt` y `pauseEndDate`.
- Aviso al socio: `memberNotifiedAt` y `memberSeenAt`.

**Precio por país y moneda.** No hay tabla de precios por país. Cada plan es una fila con su `country` y `currency`. `assignPlan` rechaza un plan de otro país que la sede del alumno (`subscriptions/service.ts:2264`, `:4822`, `:5459`). `credit_card` y `zero` son filas de precio del mismo plan. Un setting los normaliza a `regular` si la regla está apagada (`:7447-7491`).

### 2. Cómo se cuenta el consumo de clases

**Saldo.** Es un contador guardado, sin libro de movimientos: `subscriptions.classes_remaining` más `classes_budget`, una fila por período. Se fija al crear la suscripción:
- Con `classesPerWeek`: `ceil(durationDays/7) * classesPerWeek` (`subscriptions/service.ts:2623-2625`, `:5071-5075`, `:5572-5575`, `:6250-6253`).
- Sin `classesPerWeek` (pase): `monthlyClassBudget`.
- Si no hay ninguno: NULL, que significa sin tope.

Una `classesRemaining` en NULL se trata como ilimitada. `member-routes.ts:232-237` lo comenta explícitamente para el pase.

**Dónde se descuenta.** Siempre exactamente 1, y nunca al reservar ni al cancelar:
- Check-in QR: `attendance/service.ts:366-382`.
- Check-in forzado: `attendance/service.ts:608-635`.
- Check-in del profe: `attendance/service.ts:1136-1152`.
- No-show: `jobs/mark-no-shows.ts:237-257`.
- Al deshacer un check-in se devuelve 1 sin tope (`attendance/service.ts:1406-1421`).
- Las visitas y reservas de Wellhub no descuentan (`shared/wellhub-sources.ts`).

**Job de no-show** (`jobs/mark-no-shows.ts`):
- Corre a las 22:00 en la zona horaria de cada sede (`:289-306`).
- Marca `no_show` las reservas en estado `reservado` con `bookingDate < hoy` (`:168-179`). Una clase del lunes se marca el martes a las 22:00.
- Agrupa por (alumno, es-especial, línea) y elige la suscripción con `pickSubscriptionForActivity` (`subscriptions/service.ts:1972`).
- Descuenta `min(classesRemaining, cantidad)` solo si el saldo es mayor que 0 (`:237-256`).
- No deja registro del descuento aparte del contador.

**Qué pasa con las clases no usadas.** Se pierden al terminar el período:
- Cada renovación crea una fila nueva con presupuesto fresco (`subscriptions/service.ts:6434-6435`).
- `calculateProration` lo dice en un comentario: "single period, no accumulation".
- No encontré código de arrastre de clases.
- `replacementCredits` es solo informativo. Se suma por feriados o clases canceladas en planes fijos y solo lo muestra `SubscriptionCard.vue:88`. No encontré dónde se canjea.

**Tipo de límite.** Hay dos a la vez:
- Semanal (lunes a sábado, `shared/date-utils.ts:60`): en la reserva cuenta reservas vigentes no especiales (`scheduling/booking-service.ts:382-398`, `:2491`). En el check-in cuenta asistencias (`attendance/service.ts:1795`).
- Por período: el saldo `classesRemaining`.
- Planes fijos: 2 clases "bonus" por ventana de 30 días fuera del cupo semanal (`booking-service.ts:330-360`).

**¿Se puede reservar más de lo que permite el plan?**
- En planes regulares, `reserve()` solo bloquea si `classesRemaining <= 0` (`booking-service.ts:281-286`) y por el tope semanal. Las reservas pendientes no se restan contra el saldo.
- El pase especial y el plan de Invitación sí restan las reservas pendientes del saldo (`booking-service.ts:~307-322`, `:2648`).
- El staff puede agregar reservas igual: `adminAddBooking` solo emite avisos ("Clases del periodo agotadas", "Limite semanal alcanzado", `:965`, `:982`).
- `promoteWaitlist` (`:2335`) no revalida saldo ni tope semanal al promover.
- Un `no_show` o `cancelado` no cuenta para el tope semanal (`:2491`).

### 3. ¿Existe un costo variable por clase u horario?

No. Verificado leyendo los schemas completos de `activities`, `schedules` y `attendance`: ninguno tiene una columna de costo. Todo consume 1 unidad. Lo que hay son carriles separados:
- **Pase especial.** `activities.is_special` y `special_line` rutean a otra suscripción con su propio saldo (`booking-service.ts:~127-140`, `subscriptions/service.ts:1972-2010`). Sigue costando 1.
- **Wellhub.** `bookings.source='wellhub'` no toca el plan, pero sí ocupa cupo.
- **Sesión de Prueba.** `bookings.is_trial` no consume cupo general. Tiene su propio tope de 3 por turno (`scheduling/capacity.ts:67`) y una por vida.
- **Invitación.** Plan `paquete` con `is_trial` y `classes_budget` de "accesos" (`referrals/invitation-states.ts:94-103`).
- **Prueba de Yoga.** `scheduling/especial-trial-service.ts` crea un pase con precio 0.
- **Freemium.** `users.status` es `freemium` hasta que reserva una prueba o compra.
- **Aura por asistencia.** `activities.aura_amount` (mig 0358, `aura/amounts.ts:75`) es una recompensa por actividad. No es un costo, pero es el único parámetro por actividad de este tipo.

Dos hechos que importan para cambiar la unidad de cuenta:
- `attendance` no guarda cuánto se descontó en cada asistencia.
- El deshacer devuelve un +1 fijo (`attendance/service.ts:1406-1421`).

### 4. Cobro

**Lo asigna el staff.** Todas las rutas que escriben suscripciones exigen rol de admin (`subscriptions/routes.ts:~120-150`; prefijo `/api/admin/subscriptions`, `app.ts:270`).
- Hay `assign`, `change-plan`, `renew`, `pause`, `cancel`, previews y `bulk-migrate`.
- La UI es `AssignPlanDialog.vue`. Pide método de pago (`:1026`), monto recibido (`:1009`), "Precio acordado" (`:398-420`) y prorrateo a fin de mes (`:357`).
- Cada cobro crea una transacción `plan_charge` en `financial_transactions`.
- Hay también un POS del coach (`finance/coach-load-routes.ts`) y la liquidación de deuda (`RegisterPaymentDialog.vue`).

**La app de alumnos no vende nada.** Solo lee:
- `GET /me/subscription`, `/coverage`, `/me/especial-pass`, `/me/plan-status`, `/me/plan-summary`.
- `GET /plans` devuelve el catálogo "member-safe (no prices)" (`member-routes.ts:315-376`).
- Hay una página `ContactoVentasPage` hacia WhatsApp de ventas (`router/routes.ts`).
- Un grep de `comprar|purchase|checkout` en `el-templo-app/src` no encontró un flujo de compra.

**Pasarelas.** Un grep de `stripe|mercadopago|redsys|gocardless|paypal|payway` sobre `src` y los `package.json` del api y la app no dio hits. No hay pasarela integrada ni débito automático.

**España (SEPA).** Es solo captura y exportación:
- La tabla `user_sepa_details` (`db/schema/user-sepa-details.ts`) guarda IBAN (validado mod-97), deudor y NIF.
- `GET /admin/members/export-sepa` genera un xlsx para el banco (`members/routes.ts:435-478`).
- `direct_debit` existe en el enum de `payment_method`. Su regla de caja es `finance/payment-method-rules.ts:24-32`. No verifiqué si se usa en cobros de planes.

**Hook `pricing.adjust` y descuentos:**
- `resolvePlanPrice` (`subscriptions/pricing.ts:109`) es el único que lo invoca. El único handler es `aura/module.ts:54` → `aura/pricing-benefits.ts:73`, módulo `templo-gamification`.
- Orden: `[prorrateo | override | filtro(boarding pass) | base + filtro(AURA)] → referidos` (cabecera de `pricing.ts`).
- Prorrateo y override son mutuamente excluyentes y definen un precio final.
- El árbitro (`subscriptions/discount-arbiter.ts`) hace competir AURA, partner e invitación. Gana el mayor monto y el empate lo gana el core (que no gasta puntos). Boarding pass, override y prorrateo son exclusivos.
- Hay un tope en dinero por país para la invitación (`getDiscountCapAmount`).
- Tramos de AURA: 500→5%, 1000→10%, 2000→20%, 5000→30% (`types.ts:186-191`).
- `paquete` queda fuera de AURA, boarding pass y referidos. `especial` queda fuera de referidos pero puede recibir AURA (`types.ts:130-135`, `:175`).
- El admin no ofrece AURA ni boarding pass en la UI aunque el API los soporta (`AssignPlanDialog.vue:388-396`).

### 5. Cupos y ocupación

**Capacidad** (`scheduling/capacity.ts:30-59`):
- Es por turno: `activities.max_capacity ?? branches.max_capacity`, con `branches.max_capacity` en 22 por defecto.
- No hay un tope agregado por edificio ni por sede.
- Las reservas de prueba no cuentan en el cupo (`booking-service.ts:2453`). Las de Wellhub sí.

**Lista de espera:**
- Si `activeCount >= maxCapacity`, la reserva queda en `lista_espera` con `waitlistPosition` (`booking-service.ts:~468-492`). No tiene tope de largo.
- Una cancelación que liberaba cupo promueve a la primera en `promoteWaitlist` y envía el push `waitlist_promoted` (`:2335`).

**Métricas de ocupación que ya existen:**
- **Grilla semanal** `getWeeklyGrid` (`scheduling/service.ts:264-610`). Devuelve por horario y fecha `bookedCount`, `trialCount`, `maxCapacity` e `isFull`. Lo consumen `ReservasPage.vue` y `HorariosPage.vue` (celda de ocupación).
- **Analítica** `GET /api/admin/analytics/attendance` (`analytics/routes.ts:204-231`), pantalla `AsistenciaTab.vue`.
  - `getSlotOccupancy` (`analytics/service.ts:1295-1410`) calcula el promedio de reservas por semana dividido por la capacidad efectiva, con tope en 100%.
  - Cuenta `reservado`, `qr_escaneado` y `confirmado`, incluyendo pruebas y Wellhub. Solo toma horarios con `isActive`.
  - `weeksInPeriod = días/7`, no el número real de ocurrencias.
  - Sin `branchId` usa 22 como capacidad de sede (`:1325-1340`).
  - El mapa de calor `getPeakHoursHeatmap` usa `attendance` por día y hora, normalizado por la capacidad de sede, no por horario (`:1228-1292`).
- Existe un test en `test/analytics/analytics.test.ts`.

**¿Hay historial suficiente por `schedule_id` y fecha?** Parcialmente.
- `bookings` tiene `schedule_id`, `booking_date`, `status`, `is_trial`, `source`, `booked_at` y `cancelled_at`, con el índice `idx_bookings_schedule_date_status`. `attendance` tiene `schedule_id`, `session_date` y un índice equivalente.
- La mig 0360 (2026-11-25) dejó de borrar `cancelado` y `no_show` al re-reservar. Antes se borraban (comentario de la migración). Cuántos casos hay en la base no lo pude verificar.

Huecos que afectan el cálculo:
1. `attendance.schedule_id` es nullable (check-in forzado, auto-escaneo de coach, Wellhub). Las asistencias se borran al deshacer un check-in (`attendance/service.ts:1307`).
2. `clearFutureBookings` borra las reservas futuras no canceladas de un plan fijo al cambiarlo (`subscriptions/booking-population.ts:347-355`).
3. `deleteSchedule` borra todas las reservas del horario (`scheduling/service.ts:1347-1375`).
4. Los horarios se editan en el lugar: `updateScheduleTime` (`:1275`) y `updateScheduleActivity` (`:1132`). El histórico bajo el mismo `schedule_id` adopta la nueva hora o actividad.
5. La capacidad es solo el valor actual, sin historial.
6. Los planes fijos pre-crean reservas `reservado` para todo el período, que luego pasan a `no_show`.
7. La grilla excluye cuentas borradas (`scheduling/service.ts:87-93`). La analítica no, porque no une `users`.

### 6. Reglas de reserva y cancelación

- **Anticipación para reservar.** Hasta hoy + 2 días (`MEMBER_BOOKING_WINDOW_DAYS`, `booking-service.ts:84`). Las pruebas usan 30 días. Las actividades especiales llegan hasta el fin del pase (`:2630`).
- **Cierre de reserva.** Por defecto 5 minutos antes (`scheduling/booking-constants.ts:9`), configurable por actividad con `activities.booking_close_minutes`, tope de 1440.
- **Cierre de cancelación.** Por defecto 20 minutos antes (`:17`), con `activities.cancel_close_minutes`.
- **Al cancelar a tiempo** (`booking-service.ts:528-640`):
  - Pasa a `cancelado` con `cancelledAt`.
  - No hay un saldo que devolver, porque nada se descontó al reservar.
  - Se promueve la lista de espera.
- **Cancelación tarde.** No se permite. La reserva sigue `reservado` y se convierte en `no_show` en el barrido de las 22:00, que cobra 1 clase.
- **Pruebas.** No se cancelan desde la app (`booking-service.ts:~548`). El self-service tiene una ventana de 24 horas (`trials-service.ts:64`).
- Otras reglas: una reserva por día y por categoría (`:424-456`), bloqueo por cobertura vencida (`CoverageExpiredError`), feriados, `schedule_exceptions` y tope por país.
- **Check-in.** Exige reserva `reservado` del día y una ventana de ±20 minutos (`shared/checkin-window.ts:13`).
- Tests: `test/scheduling/activity-booking-cutoffs.test.ts`, `test/scheduling-reserve-coverage.test.ts`, `test/scheduling/scheduling.test.ts`.

### 7. Puntos de acople (radio de impacto de cambiar la unidad de cuenta)

Quién lee o escribe el saldo (`classesRemaining`, `classesBudget`, `classesPerWeek`, `monthlyClassBudget`):
- `subscriptions/service.ts` (82 menciones): alta, cambio de plan, renovación, prorrateo y `getClassUsageThisWeek`.
- `scheduling/booking-service.ts`: reserva, cancelación y `adminAddBooking`.
- `attendance/service.ts`: los tres check-ins y `removeCheckIn`.
- `jobs/mark-no-shows.ts`.
- `scheduling/partner-week-service.ts` y `subscriptions/member-routes.ts` (`/me/especial-pass`).
- `referrals/invitation-*.ts` (estados, listado, overview, roster tag).
- `segmentation/service.ts`: usa `classesPerWeek` para el denominador esperado, con tope `ATTENDANCE_TARGET_MAX_PER_WEEK = 3`.
- `streaks/service.ts`: usa `classesPerWeek` para días de entrenamiento esperados.
- `progression/routes.ts:323-352` (`sessionBudget`).
- `finance/coach-load-routes.ts:134` y `db/import-turnos.ts`.
- **App:** `stores/useUserStore.ts` y `modules/plan/utils/plan-timeline.ts:92-106`. El contador "Te quedan X de Y clases" solo se muestra para el pase especial. Para planes regulares el texto muestra clases por semana.
- **Admin:** `AssignPlanDialog.vue`, `PlanFormDialog.vue`, `SubscriptionCard.vue`, `PlanesPage.vue`, `CobrosPage.vue` y `FixedSchedulePicker.vue`.

Tests que lo cubren (`el-templo-api/test/`):
- `subscriptions/class-tracking.test.ts`, `especial-pass*.test.ts`, `renewal.test.ts`, `change-plan.test.ts`.
- `attendance/attendance.test.ts`, `especial-consumption.test.ts`.
- `scheduling/especial-gating.test.ts` y `scheduling/trials.test.ts`.
- `wellhub/plan-separation-*.test.ts`.
- `invitations/access-usage.test.ts`.
- `segmentation/segmentation.test.ts` y `streaks/streak-service.test.ts`.
- `tenancy/con-04-crons-per-tenant.test.ts` toca el no-show job.
- No encontré un test dedicado a `mark-no-shows` fuera de esos.

**Restricciones de multi-tenancy** (gates en CI y en tests):
- **Tabla nueva.** Debe llevar `tenantIdColumn()` (`db/schema/tenant-column.ts`) y clasificarse en `db/tenant-tables.ts`. `test/db/tenant-tables.test.ts` es fail-closed en ambos sentidos. Las uniques nuevas deben ser compuestas con `tenant_id` (`verify-tenant-uniques.ts`).
- **Código nuevo.** CI corre "Tenant lint (CON-06)" (`.github/workflows/ci.yml:63`). Un acceso a tabla gym-owned sin `tenantWhere`/`tenantValues` o sin `/* tenant-safe: */` deja el build en rojo. `tenant-lint-allowlist.json` solo puede achicarse. Los módulos strict están en `TENANT_STRICT_MODULES` (`tenant-tables.ts:675`). Ahí figuran `subscriptions`, `scheduling` (bookings, schedules, holidays, schedule_exceptions) y `members`.
- **Rutas nuevas.** `test/tenancy/iso-01-manifiesto.test.ts` exige que cada ruta esté clasificada en `test/tenant-manifest.ts`.
- **Crons nuevos.** Deben barrer con `forEachActiveTenant` (`con-04-crons-per-tenant.test.ts`).
- **Módulos Templo.** Hay cuatro: `templo-training`, `templo-gamification`, `templo-marketing`, `templo-onboarding` (`shared/modules.ts:30`). Las rutas de esos módulos llevan el guard `requireModule`.
- **Migraciones.** Se escriben a mano. La 0360 dice que `drizzle-kit generate` sigue roto por drift. La última existente es la 0361.

## PARTE B: Alumno nuevo (primer mes)

### 8. Recorrido real

**Entradas del lead:**
- Auto-registro (`auth/routes.ts:121`): crea el usuario con `status: "freemium"`, `level: "kairos"` y rol `member` (`:416-440`). Con un `promoCode` vigente se asigna el plan con precio `zero` en el acto (`:445-513`).
- Alta por el staff: `POST /admin/members/trial` deja `status: "prueba"` y `lead_status: "en_seguimiento"` (`members/service.ts:1337`).

**Sesión de prueba:**
- `reserveTrialSelfService` (`scheduling/trials-service.ts:262`): promueve de freemium a prueba y crea una reserva `is_trial` con `source: "self_service"`. Todo ocurre en una transacción.
- Exige teléfono y una sede física. Es una prueba por vida.
- Programa el push `trial_session_reminder` unas 24 horas antes.
- El staff hace el seguimiento manual M1, M2 y M3 en `trial_followups` (`db/schema/trial-followups.ts:53-98`): quién y cuándo lo envió, si respondió, motivo de pérdida y reagenda. El estado (Agendada, Asistió, No asistió, Reagendada, Ganada, Perdida) nunca se guarda. Se deriva de `bookings`, `attendance` y `users.lead_status`.
- El cron `expire-lost-leads` pasa el lead a `perdido` cuando su última prueba quedó fuera de la ventana `leads.perdido_window_days`, salvo que el estado sea manual. Marcar Perdida cancela las pruebas por venir (`trial-bookings-on-lost.ts`).

**Conversión a alumno:**
- `assignPlan` llama a `recomputeUserStatus` (`subscriptions/service.ts:~8250-8420`), que pone `status = 'activo'` si hay una membresía vigente no `is_trial`.
- En la misma operación pone `lead_status = 'ganado'`, `purchased_plan_id` y `converted_at`, esto último solo si el usuario tuvo una prueba o una invitación (`:8328`).
- Registra una fila en `user_status_history`.
- `resolvePendingTrialBookings` convierte las pruebas pendientes dentro del período del plan (`subscriptions/trial-bookings-on-assign.ts`).

**Embudo:** `analytics/funnel-service.ts` (cohortes mensuales de `users.created_at`, etapas freemium → prueba → activo desde `user_status_history`) y `analytics/trial-funnel-service.ts`.

**Onboarding en la app:**
- El guard (`router/guards.ts:90-98`) manda a `onboarding` a todo `member` sin onboarding completo, salvo freemium que viene de un magic link.
- Guarda el cuestionario v2 en `member_profiles` (rango de edad, trayectoria, dolor, frecuencia, avatar). Si elige "el templo" muestra un selector de nivel (`modules/onboarding/types.ts:345-355`).
- Otorga 5 de Aura una sola vez (`AURA_AMOUNTS.onboarding`, `onboarding/service.ts`, `aura/amounts.ts:24`).
- Todo alumno nuevo nace con nivel `kairos` (`auth/routes.ts:435`, `members/service.ts:1153`).
- No encontré una auto-graduación de `kairos` a `alfa` implementada. Solo existen la columna `level_override` y comentarios que la mencionan.
- Las rutas de onboarding pertenecen al módulo `templo-onboarding`.

**Guía "Empezá acá":**
- Son 7 historias: bienvenida, semana, clase, niveles, avanzar, app y cierre (`modules/guia/empeza-aca-content.ts`). La ruta `/empeza-aca` redirige a `/training/guia`.
- Se abren solas una vez si el socio completó el onboarding, no las vio y `isNewMember` (menos de 60 días desde `users.created_at`, `guia/new-member.ts:10`) (`MainLayout.vue:~436-452`).
- La app registra `introStoriesSeenAt`, `introStoriesCompletedAt` e `introStoriesLastSlide` en `member_profiles` (`POST /me/intro-stories`, `auth/routes.ts:1445`).
- Hay una pelotita roja en la tab Guía hasta que las abre.
- Los tips de primer uso se guardan solo en el dispositivo (`composables/useTipsSeenStorage.ts`), no en la base.

**Mi Templo, primer día** (`modules/progression/pages/MiTemplo.vue`):
- `PermissionBanner`, `TodayCard`, `NovedadesCard`, `CheckInPanel`, `SponsorsCarousel` y `WeekStrip`.
- `GeneralContent` (evaluación), "Mi árbol" (con flag) y la sección "Para vos": `ReferralCtaCard`, `UpsellBadge`, `ProgramCtaCard` y `AvisoCard`.
- `DailyQuote`.
- El encabezado ya dice "Tu primer mes en El Templo" mientras la antigüedad calendario es menor a 1 mes (`utils/tenure.ts:23-27`), y el sello de veterano aparece desde los 3 meses.

**Productos de entrada que ya existen** (los más parecidos a "primer mes"):
- La semana de partner, un plan `paquete` de 7 días con 3 clases y precio 0 que se activa al reservar la primera clase (`scheduling/partner-week-service.ts`).
- El plan de Invitación (accesos limitados).
- El promo code de registro (`promo_plans`, tipo `auto` o `admin_assignable`).

### 9. Motor de notificaciones por reglas

**Disparadores disponibles** (`notifications/rules.ts:62-122`):

| Disparador | Condición |
|---|---|
| `plan_expires_in_days` | El plan vence en N días |
| `plan_expired_days_ago` | El plan venció hace N días |
| `days_without_attendance` | N días sin asistir |
| `member_since_days` | Cumple N días de antigüedad (N entre 0 y 365) |
| `segment_is` | Su segmento es óptima, regular, alerta o ausente |
| `has_active_program` / `no_active_program` | Estado de programa activo |
| `has_booking_today` | Tiene una reserva vigente hoy |
| `branch_is_virtual` | Es socio de una sede virtual |

**Cómo se evalúan:**
- `member_since_days` compara `users.created_at` en hora de Buenos Aires contra "hoy menos N" (`rules.ts:342-349`).
- El universo de toda regla es `users.role = 'member'`, `status = 'activo'` y no borrado (`rules.ts:186-210`). Un freemium o un lead en `prueba` queda fuera.
- Corre una vez al día a las 10:00 AR por tenant (`jobs/notification-rules.ts:79`).
- Se filtra por sede o país, se descarta a quien ya la recibió dentro de `cooldownDays` (default 30) y se encola con `queueNotification`.

**Reglas sembradas:**
- Las plantillas `system` salen de `TEMPLATE_SEEDS` (19 en `notifications/types.ts:143`) y las disparan jobs, no el motor de reglas. Ejemplos: `segment_transition_*`, `weekly_summary`, `plan_renewal_warning_*`, `trial_session_reminder`, `class_reminder`, `plan_loaded` y `stretch_followup` (nace apagada).
- No encontré reglas `custom` sembradas en el repo. Si existen en producción no lo pude verificar.

**Canal:**
- Push, a través de `pending_notifications` y `device_tokens`.
- Bandeja `member_notifications` (retención de 90 días, `notifications/inbox-rules.ts:12`). La cadencia de las reglas también mira la bandeja para quien no tiene push (`rules.ts:~540`).
- Hay pop-ups de la app (`communications/prompt-service.ts`).

**Creación desde el admin:** sí. `POST /api/notifications/admin/templates` crea una plantilla `kind: 'custom'` con trigger, valor, segmento, alcance y `cooldownDays`. Exige rol admin u owner. La UI es `PushRuleEditorDialog.vue` y `PushTab.vue` (botón "Nueva notificación"), con vista previa de audiencia (`/admin/templates/preview-audience`).

### 10. Datos para marcar hitos sin tablas nuevas

| Hito | Fuente | Advertencia |
|---|---|---|
| Alta real | `users.createdAt` (`db/schema/users.ts:295`), expuesto como `memberSince` (`auth/routes.ts:1226`) | Es la creación de la cuenta, incluyendo la etapa freemium o lead. Para socios importados es la fecha del import (`shared/tenure-milestones.ts` docblock). |
| Inicio de membresía | `MIN(subscriptions.startDate)`; `user_status_history` con `to_status='activo'`; `users.convertedAt` | El historial es preciso solo desde 2026-05-26 (`funnel-service.ts` docblock). `convertedAt` solo existe si hubo prueba o invitación (`subscriptions/service.ts:8328`). |
| Primera asistencia y conteo | `attendance` (`member_id`, `session_date`, `source`) | Excluir `wellhub` y `wellhub_manual` (`notWellhubAttendanceSql`). Las filas se borran al deshacer un check-in. |
| Primera reserva propia | `bookings.booked_at`, `status` | `bookings.source` no distingue: `reserve()` (`booking-service.ts:494`), `adminAddBooking` (`:1043`) y el poblado de planes fijos (`booking-population.ts:284`) dejan `source` en NULL. Solo `self_service` (pruebas) y `wellhub` se marcan. |
| Aura dada o recibida | `aura_gifts` (`giver_user_id`, `receiver_user_id`, `created_at`, `status`); el libro `aura_transactions` | Un regalo anulado sigue en la tabla. |
| Foto subida | `member_photos` (`status='aprobada'`, `uploaded_at`, `reviewed_at`); `aura_transactions` con `source_type='profile_photo'` (5 de Aura); `users.photo_url` | La foto mostrada puede venir de la ficha del staff (`origin='ficha'`). |
| Entrenamiento en la app | `completed_sessions` (`user_id`, `date`, `completed_at`); `aura_transactions` con `training_completion` | Hay también `extra_blocks_completed`, `stretch` y Conquer. |
| Programa iniciado | `program_enrollments` (`enrolledAt`, `currentWeek`, `sessionsCompletedThisWeek`, `status`); `users.currentProgramEnrollmentId` | La inscripción se crea al asignar el plan (`source: plan_linked | plan_bundle | admin_addon`). "Inscripto" no es lo mismo que "empezó". |
| Onboarding | `member_profiles.onboardingCompletedAt`; `aura_transactions` con `onboarding_completion`; tabla `onboarding_analytics` | |
| Guía vista | `member_profiles.introStoriesSeenAt`, `introStoriesCompletedAt`, `introStoriesLastSlide` | |

No encontré en el código ni en la base ningún indicador de "primera clase" o "primera vez" como dato guardado.

### 11. Qué sabe el profe de que un alumno es nuevo

- **Roster del horario (admin).** `scheduling/service.ts:753` calcula `seniority: computeSeniority(users.createdAt)` (`shared/date-utils.ts:254-269`): `nuevo` si lleva menos de 1 mes (mes = 30,44 días), luego `1-3m`, `3-6m` y `6m+`. Se pinta con `MemberTags.vue`. La etiqueta de asistencia se oculta cuando es `nuevo` (`MemberTags.vue:40`), igual que en la segmentación (`segmentation/service.ts`).
- **Otras etiquetas en el roster:** pill PRUEBA (`isTrial`), etiqueta de invitación (accesos usados / presupuesto), chip "Visita · Sede", Aura acumulada y pill de vencimiento. Todo está en `scheduling/types.ts:135-200` y `SlotDetailDialog.vue`.
- **Lista de asistencia del admin:** `attendance/service.ts:831` repite la antigüedad y agrega `anniversaryLabel` ("Cumple X en El Templo") solo en el día exacto del hito.
- **Cartelera de aniversarios y cumpleaños:** `anniversaries/service.ts`.
- **App de alumnos:** la lista de anotados no etiqueta a nadie (`scheduling/attendees-service.ts:18`, decisión D-52).
- **Ficha del alumno** (`AlumnoDetailPage.vue`): muestra badge de estado (freemium, prueba, activo...), segmento y nivel. Para leads en `prueba` agrega un bloque de lead con estado, plan comprado y notas (`:157-232`). No encontré ahí la etiqueta de antigüedad: el grep de `seniority` solo da hits en `MemberTags`, `SlotDetailDialog` y tipos.

### 12. Hitos de antigüedad y rachas

**Antigüedad:**
- Se calcula desde `users.createdAt`. Los hitos son 3 meses, 6 meses, 12 meses y cada año siguiente (`shared/tenure-milestones.ts`).
- El job `jobs/tenure-milestones.ts` regala Aura de 15, 25 y 50 al 3.º, 6.º y cada año, y encola un push (`aura/amounts.ts:40-44`). El cron es a las 09:00 AR según el docblock; no verifiqué la línea del schedule.
- El job aplica solo a `role='member'` y `status='activo'`. El libro `aura_transactions` con `reference_type='tenure_milestone'` evita repetir el hito.
- El Sello de Veterano de la app aparece desde los 3 meses, con un anillo a los 6 y dos al año (`VeteranSeal.vue`).

**Rachas** (`streaks/service.ts`):
- Es **por días**, no por semanas. Los hitos son 7, 14, 30, 60 y 100 (`streaks/types.ts:11`) y regalan 5, 10, 15, 25 y 50 de Aura (`aura/amounts.ts:47-53`).
- Cada vez que se completa una sesión de la app se suma 1 (`updateStreak` se llama desde `sessions/routes.ts:622`). Cuenta `completed_sessions`, no asistencia QR.
- La racha se rompe si en algún día esperado entre la última actualización y ayer no hay un `completed_sessions` con esa fecha (`:178-205`).
- Los días esperados salen de los horarios fijos de la suscripción, o de `classesPerWeek` repartido de lunes a sábado, o todos los días de lunes a sábado sin plan (`:43-122`). Los días de descanso no la rompen.
- No hay un cron de reinicio. `currentStreak` se guarda y solo baja a 0 cuando llega la siguiente sesión (`:208-218`).
- `longestStreak` solo sube.
- No encontré deduplicación por fecha dentro de `updateStreak`. No verifiqué si algo más arriba impide dos llamadas el mismo día.
- El código usa `getDay` y `toISOString` mezclando zona local y UTC (`:166-201`). No verifiqué si eso se desfasa en producción.

## Cierre

### (i) Tickets con precio por horario

| Pieza existente que se reutiliza | Lo que habría que construir | Mayor riesgo técnico |
|---|---|---|
| El contador `subscriptions.classes_remaining`/`classes_budget` y los puntos de descuento (check-in QR, forzado y de coach, no-show, deshacer). | Un costo por horario, que hoy no existe, y su resolución en cada punto de descuento. | El deshacer devuelve un +1 fijo y `attendance` no guarda lo descontado (`attendance/service.ts:1406-1421`). El no-show no deja registro del descuento. |
| `getWeeklyGrid` y `analytics/getSlotOccupancy`, que ya calculan ocupación por horario. | Una ocupación promedio por horario y por semana sobre las últimas N semanas, y la regla automatizada que fije el costo. | Las ocupaciones calculadas hoy tienen huecos: capacidad solo actual, 22 de capacidad cuando no hay `branchId`, `weeksInPeriod` por calendario, horarios editados en el lugar, historial borrado antes de la mig 0360. |
| `activities` y `schedules` (donde ya viven `max_capacity`, `aura_amount` y los cortes por actividad); el pase especial como carril con saldo propio. | Una definición de qué pasa con los planes fijos (pre-crean reservas) y con el tope semanal, que hoy cuenta reservas y no unidades. | El tope semanal (`booking-service.ts:382-398`), el pase y la Invitación cuentan reservas pendientes en unidades de 1. |
| Rutas y vistas de `/me/*` y `plan-timeline.ts` (ya muestran saldo para el pase). | Mostrar el costo al reservar. Los planes regulares hoy no muestran saldo en la app. | La segmentación y la racha leen `classesPerWeek` como unidad de esperado. |
| `calculateProration` y el cambio de plan usan `classesRemaining/classesBudget` como razón. | Reglas de conversión al cambiar de plan y al renovar. | Una unidad variable cambia el valor de la prorrata (`subscriptions/service.ts:~6243-6262`). |
| Gates de CI para tablas, rutas, crons y módulos. | Clasificar tablas y rutas nuevas, y un cron por tenant si la regla se automatiza. | Los gates son fail-closed. Una migración a mano con número consecutivo, desde 0362. |

### (ii) "Tu primer mes en el templo"

| Pieza existente que se reutiliza | Lo que habría que construir | Mayor riesgo técnico |
|---|---|---|
| Un plan `paquete` con `isTrial`, `monthlyClassBudget`/`durationDays`, y los carriles de la semana de partner y la Invitación. | Un plan o producto con su vigencia, y su regla de cómo se vende, porque la app no vende nada hoy. | El cobro y la venta son solo del staff, sin pasarela. |
| `users.createdAt` y `memberSince` (60 días de "socio nuevo", etiqueta "Tu primer mes" en el encabezado), `computeSeniority` en el roster. | Un criterio de "nuevo" propio de este producto, distinto de la antigüedad de la cuenta. | `createdAt` incluye la etapa freemium y para socios importados es la fecha del import. |
| El motor de reglas (`member_since_days`, `days_without_attendance`, `segment_is`) y la creación de reglas desde el admin. | Reglas ancladas al primer mes. | El universo del motor es solo `status='activo'` (`rules.ts:186-210`). No alcanza a freemium ni leads. |
| `attendance`, `completed_sessions`, `member_photos`, `aura_gifts`, `member_profiles.introStories*`, `program_enrollments` y `aura_transactions`. | Las consultas de hitos sobre esos datos. | No hay marca de "primera reserva propia" (`bookings.source` queda NULL). Las asistencias se borran al deshacer. |
| La Guía "Empezá acá", los tips y el onboarding con 5 de Aura. | Contenido y hitos propios del primer mes. | Los tips se guardan solo en el dispositivo. |
| El embudo, `trial_followups`, `user_status_history` y `converted_at`. | La medición de conversión del producto. | `converted_at` solo se sella si hubo prueba o invitación. |

## Lo que no pude verificar

- El catálogo real de planes y precios en producción (solo vi `seed-production.ts`).
- Si existen reglas `custom` en la base de producción.
- Cuántas reservas históricas se perdieron antes de la mig 0360.
- Si Foundation y Performance (120 y 240 días) se cobran por cuotas o de una vez.
- Si `direct_debit` se usa en cobros de planes.
- El comportamiento de zona horaria del código de rachas en el servidor real.
- Dónde se canjea `replacementCredits`.
- El horario exacto de 09:00 del cron de hitos de antigüedad.