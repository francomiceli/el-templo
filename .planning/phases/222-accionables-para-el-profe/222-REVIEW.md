---
phase: 222-accionables-para-el-profe
reviewed: 2026-12-03T00:00:00Z
depth: standard
files_reviewed: 33
files_reviewed_list:
  - el-templo-admin/src/components/scheduling/AccionableGroup.vue
  - el-templo-admin/src/components/scheduling/MemberTags.vue
  - el-templo-admin/src/components/scheduling/SlotDetailDialog.vue
  - el-templo-admin/src/components/settings/AccionableTextEditor.vue
  - el-templo-admin/src/composables/useAccionablesApi.ts
  - el-templo-admin/src/composables/useAttendanceApi.ts
  - el-templo-admin/src/config/templo-config.ts
  - el-templo-admin/src/pages/AccionablesTextosPage.vue
  - el-templo-admin/src/router/routes.ts
  - el-templo-admin/src/types/accionables.ts
  - el-templo-admin/src/types/admin.ts
  - el-templo-admin/src/types/scheduling.ts
  - el-templo-admin/src/utils/accionables-texts-form.ts
  - el-templo-admin/src/utils/accionables-view.ts
  - el-templo-api/src/app.ts
  - el-templo-api/src/db/migrations/0376_users_accionables_hide_bullets.sql
  - el-templo-api/src/db/schema/users.ts
  - el-templo-api/src/modules/accionables/build.ts
  - el-templo-api/src/modules/accionables/facts.ts
  - el-templo-api/src/modules/accionables/routes.ts
  - el-templo-api/src/modules/accionables/rules.ts
  - el-templo-api/src/modules/accionables/schemas.ts
  - el-templo-api/src/modules/accionables/settings.ts
  - el-templo-api/src/modules/accionables/texts.ts
  - el-templo-api/src/modules/accionables/types.ts
  - el-templo-api/src/modules/attendance/schemas.ts
  - el-templo-api/src/modules/attendance/service.ts
  - el-templo-api/src/modules/auth/routes.ts
  - el-templo-api/src/modules/scheduling/routes.ts
  - el-templo-api/src/modules/scheduling/schemas.ts
  - el-templo-api/src/modules/scheduling/service.ts
  - el-templo-api/src/modules/scheduling/types.ts
  - el-templo-api/test/accionables/ (4 archivos), test/unit/accionables-*.test.ts, admin utils/__tests__/accionables-*.test.ts (solo asserts débiles y fechas frágiles)
findings:
  critical: 0
  warning: 3
  info: 3
  total: 6
status: issues_found
---

# Phase 222: Code Review Report

**Reviewed:** 2026-12-03
**Depth:** standard
**Files Reviewed:** 33
**Status:** issues_found

## Summary

Se revisó el diff `origin/master...HEAD` del código fuente de la fase. Lo que se verificó leyendo el código y salió bien:

- Multi-tenancy: todas las consultas nuevas llevan `tenantWhere` en el `where` y en el `ON` de cada join. `PUT /preference` toma el id de `request.user.userId` y nunca del cuerpo, así que no hay IDOR. Los roles de las rutas de textos (`ADMIN_ROLES`) y de la preferencia (`ATTENDANCE_ROLES`) coinciden con los que abren el diálogo.
- D-04: sin `CHECKIN_ROSTER_ROLES` no se consulta `check_in_responses` (`checkInRows: null`), tanto en `getSlotAttendance` como en `getSlotDetail`.
- `inArray` con listas vacías: `loadAccionableFacts` corta con `memberIds.length === 0`, `candidateIds` está protegido y `loadPreviousAttendanceDates` también. `settingKeys` nunca es vacío.
- Sin N+1: número fijo de consultas por clase.
- Fechas: todo se compara como strings `YYYY-MM-DD` con aritmética UTC, sin DST. Los límites de Nuevo (días 1 a 30, `daysBetween <= 29`) y de Vuelve (>= 14) son consistentes entre `facts.ts` y `rules.ts`. Las columnas `date` de Drizzle usan `mode: "string"`, así que no hay corrimiento por zona.
- Marcado de asistencia, regalo de Aura y baja de reserva/asistencia del diálogo quedaron intactos. La lista de espera se dibuja desde el mismo `v-for`.
- Sin `any`, sin `console.*`; el logger se usa donde corresponde.

No hay hallazgos Critical. Quedan 3 Warning de comportamiento y 3 Info.

## Warnings

### WR-01: "Vuelve tras ausencia" da falsos positivos en la vista futura (clases de la semana siguiente en adelante)

**File:** `el-templo-api/src/modules/accionables/rules.ts:231-240` (datos de `facts.ts:97-120`, `build.ts:41`)
**Issue:** `vuelveDetail` mide `daysBetween(previousAttendanceDate, classDate)`. En la vista futura `previousAttendanceDate` es la última asistencia ya registrada (`MAX(session_date) < classDate`), y `classDate` puede estar semanas adelante: `HorariosPage.vue` permite navegar semanas sin límite con `prevWeek`/`nextWeek`.
Escenario: un alumno que viene todas las semanas asistió ayer, tiene reservas para esta semana y para la próxima, y hoy es miércoles. Al abrir el lunes de dentro de 12 días, la brecha desde "ayer" es 13. Un jueves más adelante ya son 15 y aparece en "Vuelve tras ausencia" con "vuelve después de 15 días", cuando entre medio va a asistir a las clases que ya reservó. El profe recibe la indicación "dale la bienvenida y preguntale por qué paró" para un alumno constante.
D-09 pide calcularlo en la vista futura, pero no que la brecha incluya días futuros que el alumno todavía puede cubrir.
**Fix:** en la vista futura medir la brecha hasta hoy, no hasta la clase, y usar el dato futuro solo para el texto. Por ejemplo, en `vuelveDetail`:
```ts
const gapEnd = c.isFutureClass ? c.referenceDate : c.classDate; // referenceDate = min(classDate, hoy)
const days = daysBetween(f.previousAttendanceDate, gapEnd);
if (days < VUELVE_MIN_DAYS) return null;
```
Así solo entra quien, a hoy, ya lleva 14 días o más sin venir. Agregar un test unitario de "alumno constante en clase a 12 días vista no entra".

### WR-02: Gerencia guarda el nombre del gimnasio ya resuelto: se pierde `{gimnasio}` y los textos quedan desactualizados si el tenant se renombra

**File:** `el-templo-admin/src/components/settings/AccionableTextEditor.vue:103,113-117` (origen en `el-templo-api/src/modules/accionables/settings.ts:138`)
**Issue:** `GET /texts` devuelve `text: texts[key]`, que ya pasó por `resolveGymName`. El editor arma el borrador con `cloneText(props.item.text)` y al guardar manda ese texto. Escenario: gerencia abre "Nuevo" (por defecto `Está en su primer mes en {gimnasio}.`), corrige solo una viñeta y guarda. El servidor guarda `Está en su primer mes en El Templo.` en `tenant_settings`: el marcador desapareció. Si el gimnasio cambia su nombre en `tenants.name`, ese texto sigue diciendo el nombre viejo. Lo mismo pasa si gerencia escribe `{gimnasio}` a mano: en la próxima carga se ve resuelto y al guardar de nuevo queda literal. El comentario de `settings.ts` ("Lo que se guarda es lo que escribió la persona, sin reemplazar") no se cumple desde la pantalla, y D-13 ("en otros gimnasios 'El Templo' se reemplaza por el nombre del gimnasio") se pierde en cuanto alguien edita cualquier campo del grupo. La pantalla tampoco avisa que `{gimnasio}` existe.
**Fix:** que `GET /texts` devuelva también el texto crudo (`rawText`, con el marcador) y que el editor edite ese; la vista previa ("Así lo ve el profe") lo resuelve en el cliente con el nombre. Alternativa mínima: devolver `text` crudo y `gymName` en la respuesta, y resolver solo en la vista previa. Agregar una nota bajo el editor ("`{gimnasio}` se reemplaza por el nombre del gimnasio").

### WR-03: `:key="bullet.lead"` duplicado cuando gerencia repite el comienzo de dos viñetas

**File:** `el-templo-admin/src/components/scheduling/AccionableGroup.vue:17`
**Issue:** Ni `normalizeAccionableText` (`texts.ts:143-166`) ni `textErrors` (`accionables-texts-form.ts`) exigen comienzos distintos. Escenario: gerencia pone "Al llegar" en las viñetas 1 y 2. Vue recibe dos `<li>` con la misma key en el diálogo de la clase y puede reutilizar o mezclar nodos al parchear (advertencia de claves duplicadas, y la lista se actualiza mal cuando cambia el texto sin recargar). El editor de la pantalla de gerencia usa `index`, pero el diálogo del profe no.
**Fix:**
```vue
<li v-for="(bullet, index) in bullets" :key="index">
```

## Info

### IN-01: "Nuevo" para quien viene de Wellhub aparece recién al marcarle la asistencia y reordena la lista

**File:** `el-templo-api/src/modules/accionables/facts.ts:198` (`lte(schema.attendance.sessionDate, classDate)`)
**Issue:** La primera asistencia Wellhub cuenta con `<= classDate`. Un alumno Wellhub realmente nuevo no tiene fecha de inicio hasta que el profe le marca la asistencia de esta clase. Mientras tanto cae en "El resto" y, al marcarla, `refreshAll` lo mueve al grupo "Nuevo" con "día 1 · 1.ª clase", así que la lista se reordena mientras el profe marca. D-06 dice "desde su primera asistencia por Wellhub", así que el efecto es coherente con la decisión; solo conviene anotarlo en la guía del profe o contemplar la reserva Wellhub (`bookings.source = 'wellhub'`) como primera visita si se quiere que aparezca antes.
**Fix:** documentarlo en `222-UAT.md` o, si no gusta, sumar la primera reserva `source = 'wellhub'` no cancelada a `firstWellhub`.

### IN-02: Constantes duplicadas entre `facts.ts` y `rules.ts` que deben mantenerse a mano en sincronía

**File:** `el-templo-api/src/modules/accionables/facts.ts:44-46` y `rules.ts:41-45`
**Issue:** `NUEVO_MAX_DAYS_BETWEEN = 29` (facts) debe ser siempre `NUEVO_DAYS - 1` (rules), y `CHECKIN_WINDOW_DAYS = 7` está definido en los dos archivos. Si alguien cambia uno solo, los candidatos de `facts` dejan de coincidir con lo que `rules` acepta (por ejemplo un Nuevo sin `classesSinceStart` calculado, que mostraría "1.ª clase" siempre).
**Fix:** exportar `NUEVO_DAYS` y `CHECKIN_WINDOW_DAYS` desde `rules.ts` e importarlos en `facts.ts` (`NUEVO_DAYS - 1`).

### IN-03: Tests con "hoy" calculado una sola vez en `beforeAll`

**File:** `el-templo-api/test/accionables/accionables-build.test.ts:72`, `accionables-slot.test.ts:221`
**Issue:** `C`/`HOY` se fija en `beforeAll` con `todayInTz(SEDE_TZ)`, mientras el código bajo prueba llama a `loadScheduleToday` en cada request. Si la suite cruza la medianoche de la sede (las 00:00 de Buenos Aires son las 03:00 UTC) algunos casos comparan contra un día distinto. Es poco probable pero fue exactamente el modo de fallo documentado en la memoria `reference_test_shifts_utc_vs_tz_sede`.
**Fix:** recalcular `todayInTz` dentro de cada caso, o aceptar el riesgo y dejarlo anotado.

---

_Reviewed: 2026-12-03_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Resolución (orquestador, 2026-12-03)

- **WR-01:** no se cambia. Pasa a `222-UAT.md`, "Para decidir", pregunta 6, con la opción de dejarlo como recomendada: contar hasta el día de la clase acierta en la vista de hoy y de los próximos días, que es la que usa el profe.
- **WR-02:** aceptado. Los textos editados son por gimnasio, así que guardar el nombre ya puesto es lo que gerencia ve y escribe. Solo afecta si el gimnasio cambia de nombre después de editar, y se arregla volviendo a editar. Queda anotado.
- **WR-03:** arreglado. Las viñetas usan el índice como `key`.
- **IN-02:** arreglado. `NUEVO_DAYS` y `CHECKIN_WINDOW_DAYS` se exportan desde `rules.ts`, y `facts.ts` los importa (`NUEVO_MAX_DAYS_BETWEEN = NUEVO_DAYS - 1`). Typecheck 0, `accionables-rules` 65/65 y `accionables-build` 22/22.
- **IN-01, IN-03:** sin cambios.
