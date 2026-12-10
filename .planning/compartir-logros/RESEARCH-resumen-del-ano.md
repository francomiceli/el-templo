# Qué datos puede llevar "El resumen del año"

Investigación para el discuss de la fase 225. Fecha de la medición: 2026-12-10, base de producción en solo lectura (tenant 1). Apoyada en `RESEARCH-que-datos-lleva-la-pieza.md` (qué muestran otras apps): acá no se repite.

Convenciones: **[VERIFICADO]** = lo medí en producción o lo leí en el código (con archivo:línea). **[SUPUESTO]** = no lo comprobé.

**Grupo medido:** alumnos con membresía vigente hoy = `users.status = 'activo'` y `role = 'member'`: **926** [VERIFICADO]. (Con 2 profes y 1 admin de sede que también figuran como "activo" son 929. Los 916 / 429 / 487 del milestone eran de otro corte: hoy son 926 / 430 anteriores a mayo / 496 posteriores.) Los 926 tienen una suscripción activa o pausada. Período de los datos: 4 de mayo al 10 de diciembre de 2026 = 32 semanas. Los percentiles son "rango más cercano" sobre los 926 (los 10 con cero asistencias entran).

---

## 1. Qué es una "sesión" en Mi Templo, y si coincide con las asistencias

**Respuesta corta:** Mi Templo cuenta filas de `completed_sessions` (sesiones completadas), **de toda la historia del alumno y de todos los tipos**, no filas de `attendance`. [VERIFICADO]

- El número "total de sesiones" al pie de "Tus sesiones" sale de `GET /progression/stats` → `stats.totalSessions` = `COUNT(*)` de `completed_sessions` donde `user_id` = el alumno, sin filtro de fecha ni de `goal_plan_type` (`el-templo-api/src/modules/progression/routes.ts:87-96` la consulta, `:221` la respuesta). La app lo pasa a `WeekStrip` (`el-templo-app/src/modules/progression/pages/MiTemplo.vue:129`, `components/WeekStrip.vue:36`).
- Cada check-in por QR o manual crea una fila espejo en `completed_sessions` con `goal_plan_type = 'presencial'` (`modules/attendance/service.ts:433-440`, `recordPresencialSession`). Las visitas de Wellhub no la crean (comentario en `db/schema/attendance.ts:23-30`).
- Además suman las sesiones hechas con la app (`goal_plan_type` NULL) y los planes por objetivo.

**¿Coincide con `attendance`?** Casi, no del todo. [VERIFICADO]

| Comparación (926 alumnos, desde el 4/5) | Resultado |
|---|---|
| Mismos números (asistencias = sesiones completadas) | 867 de 926 |
| Distintos en alguno | 59 |
| Distintos en más de 2 | **17** (10 con más sesiones que asistencias, 7 con menos) |
| Distintos en más de 5 / más de 10 | 9 / 3 |
| Total de Mi Templo (histórico) vs. completadas desde el 4/5: distintos | 19 alumnos (4 por más de 2): tienen sesiones de antes del 4/5 (hay 61 filas) |

Por qué difieren:
- **60 días de alumnos tienen 2 filas de asistencia el mismo día** (doble check-in); la sesión espejo no se duplica (0 casos). Por eso "días distintos con asistencia" coincide casi siempre con las sesiones completadas y "filas de asistencia" las infla.
- 42 alumnos tienen sesiones hechas con la app (131 sesiones desde mayo): las suma `completed_sessions` y no `attendance`. Explican 39 de los 41 casos con más sesiones que asistencias.
- 6 check-ins sin sesión espejo y 11 sesiones espejo sin asistencia el mismo día (el espejo se escribe fuera de la transacción: si falla, el check-in igual vale).

**Recomendación para el resumen:** usar la misma cuenta de Mi Templo (`completed_sessions`). Si el resumen dice "desde el 4 de mayo" hay que contar `completed_sessions` desde esa fecha, y entonces el número no iguala al total de Mi Templo para 19 alumnos (el de Mi Templo incluye lo anterior). Para que coincida exacto hay que mostrar el total histórico, o aclarar el período en Mi Templo.

Qué más ve el alumno sobre su historia hoy [VERIFICADO]:

| Qué ve | De dónde sale |
|---|---|
| Antigüedad ("5 meses en El Templo") | `users.created_at` (viaja como `memberSince`, `modules/auth/routes.ts:1304`); la app la formatea con `el-templo-app/src/utils/tenure.ts` en `components/MiTemploHeader.vue:127` |
| Sello de veterano (3, 6 y 12+ meses; 0, 1 y 2 anillos) | `memberSince` + `src/utils/veteran-seal.ts` (`MiTemploHeader.vue:57`) |
| Aura (cifra dorada del encabezado y hoja "Detalle") | `earnedAuraForUser` = suma del libro `aura_transactions` sin canjes (`modules/aura/earned.ts:37-83`; `auth/routes.ts:1192-1195`; `MiTemploHeader.vue:130`). No es el saldo (`aura_balances`) |
| Nivel | `users.level` (`progression/routes.ts:216`) |
| Sesiones de la semana y días L-D | `GET /sessions/weekly` (`sessions/routes.ts:200`) |
| Racha | **No se muestra**: `TrainingStats.vue` y `StreakRow.vue` existen pero no están montados en ninguna página (grep en `el-templo-app/src`). La API la devuelve igual (`progression/routes.ts:202-203,224`) |
| Perfil (`pages/ProfilePage.vue`) | No muestra sesiones ni racha |

---

## 2. Datos candidatos

Todas las cifras: 926 alumnos, desde el 4 de mayo salvo que se indique. p10 / p50 / p90 = el que menos vino / el del medio / el que más.

| Dato | ¿Se calcula para todos? | p10 / p50 / p90 | ¿Sirve a quien solo pasa el QR? | Riesgo de "ese número está mal" |
|---|---|---|---|---|
| **Sesiones** (`completed_sessions` desde el 4/5) | Sí, desde mayo. Total histórico de Mi Templo: sí | 4 / 35 / 91 (máx. 176; 8 alumnos con 0 sesiones) | Sí, es lo que cuenta | **Bajo** si usa la definición de Mi Templo; **medio** si se usan filas de `attendance` (doble check-in, 17 alumnos con más de 2 de diferencia) |
| **Semanas distintas en las que vino** (semanas lunes-domingo con asistencia) | Sí, desde mayo (32 semanas posibles) | 3 / 17 / 30 (máx. 32) | Sí | Bajo. Para los que entraron después de mayo, "de 32" engaña: el denominador sería sus semanas desde que entraron |
| **Racha más larga guardada** (`member_profiles.longest_streak`) | **No**. Solo la actualiza completar una sesión en la app (`sessions/routes.ts:622`), no el check-in por QR | 0 / 0 / 0 (máx. 14). 876 de 926 en 0; 676 de los 724 alumnos con 10+ asistencias están en 0 | No: da 0 | **Altísimo**: casi todos dirían "mi racha no es 0" |
| **Racha de semanas seguidas** (calculada de las sesiones) | Sí, desde mayo, se puede calcular (hoy no existe como dato) | [SUPUESTO] no medido | Sí | Medio: hay que definir qué cuenta como semana "seguida" (con pausa, feriados) |
| **Día de la semana más frecuente** | Sí (de la fecha de la asistencia) | Peso mediano del día favorito: **33%** (p10 23%, p90 53%). Empate en el primer lugar: 237 de 916 (26%) | Sí | **Alto**: con 1 a 3 sesiones por semana el "día favorito" es casi azar; de los 724 con 10+ asistencias, 541 tienen un día favorito con menos del 40% de sus sesiones. Sábado casi no existe (6 alumnos) |
| **Franja horaria más frecuente** (mañana antes de las 11, tarde 11 a 19, noche desde las 19, por el horario de la clase) | Sí | Peso mediano de la franja: **87%** (p10 53%, p90 100%). Empates: 28. Reparto: mañana 371, tarde 288, noche 257 | Sí (el horario viene del check-in) | Bajo a medio: es el horario de la clase, no la hora real de llegada |
| **Sedes distintas donde entrenó** | Sí, desde mayo | 1 / 1 / 2 (máx. 6). 230 de 926 (25%) entrenaron en más de una | Sí | Medio: el 25% es alto, y la sede de 75 alumnos cambió por la reasignación automática |
| **Aura total (ganada)** | Sí, desde el 18/3 | 30 / 200 / 484 (máx. 1.026) | Sí | Bajo si es la "ganada" de Mi Templo. Pero **no agrega información**: el 90% sale de la asistencia (5 por clase; 237.675 de ~264.000 desde mayo) |
| **Aura ganada en el período** (desde el 4/5) | Sí | 30 / 199 / 483. Casi igual al total | Sí | Bajo; mismo comentario |
| **Meses de antigüedad** (`users.created_at`) | Sí | 0 / 6 / 28 (máx. 48). Anteriores a mayo: 8 / 17 / 37. Posteriores: 0 / 2 / 6 | Sí | Bajo para casi todos; **alto para 5 importados el 2026-03-16** sin fecha real (mostrarían 9 meses) |
| **Horas en El Templo** (duración del horario de cada clase) | Sí | 4 / 35 / 91 horas (todas las clases duran exactamente 60 minutos: es 1 hora por sesión) | Sí, pero es "horas de clase", no tiempo real | Medio: es el mismo dato que sesiones, y quien llegó tarde o se fue antes lo discute |
| **Invitados que trajo** (`invitations`, estado activo) | Sí, pero hay 18 invitaciones en total | 0 / 0 / 0 (máx. 2). Solo **14 alumnos** tienen alguno | Sí | Bajo, pero **no sirve**: lo tiene el 1,5% |
| **Encuentros a los que fue** (`encuentro_inscripciones`, "asiste") | Solo desde el 3/12 (el primer registro) | 0 / 0 / 0 (máx. 1). 84 alumnos con 1 | Sí | "Asiste" es estar en lista, no haber ido ("Quiero ir"/"en lista"); **no sirve todavía** |
| **Profes con los que entrenó** | **No**. `schedules.coach_user_id` está vacío en los 375 horarios; la asignación semanal (`class_coach_assignments`) arranca el 22/6 y cubre 1.916 de 47.330 asistencias (4%) | n/a | n/a | Inviable |
| **Rutas / músculos entrenados** | Solo por un cruce check-in con la planificación del nivel y día, que no existe guardado | n/a | Solo con el cruce | Alto hasta construirlo; ver la investigación previa |
| **Desafío de la Barra** (`users.bar_challenge_*`) | Solo quien lo intentó | 10 activos lo intentaron, 1 lo completó | n/a | No sirve para un resumen general |
| **Conquer** | `conquer_sessions` y `conquer_members`: 0 filas | n/a | n/a | No existe |
| **Marcas** (con números) | No se guardan | n/a | n/a | No existe |
| **Nivel actual** | Sí, pero sin historial (no se puede decir "subiste de nivel este año") | [SUPUESTO] no medido | Sí | Medio: el nivel actual no es un logro del año |
| **Reservas** (`bookings`) | Sí, desde el 23/3 | [SUPUESTO] no medido | n/a | Una reserva no es una asistencia: no usar |

Pisos [VERIFICADO]: 99 alumnos con menos de 5 asistencias, 202 con menos de 10, 253 con menos de 15, 312 con menos de 20 (de 926, menores incluidos). Con piso de 10 asistencias y solo mayores de 18: **707** reciben resumen.

### Distribución de asistencias y sesiones desde el 4 de mayo

| Cubeta | Asistencias | Sesiones completadas |
|---|---|---|
| 0 | 10 | 8 |
| 1-9 | 192 | 194 |
| 10-24 | 174 | 172 |
| 25-49 | 228 | 228 |
| 50-99 | 254 | 256 |
| 100+ | 68 | 68 |

| | p10 | p25 | p50 | p75 | p90 | máx. |
|---|---|---|---|---|---|---|
| Asistencias | 4 | 12 | 35 | 62 | 91 | 188 |
| Sesiones completadas | 4 | 12 | 35 | 62 | 91 | 176 |

El máximo de asistencias (188) es mayor por el doble check-in del mismo día.

Los que llegaron antes de mayo (430) tienen asistencias p10 / p50 / p90 = **21 / 59 / 107** y los posteriores (496) **3 / 17 / 49**: son dos poblaciones muy distintas, y una pieza "para todos" las trata igual.

---

## 3. Casos raros (cantidades sobre los 926)

| Caso | Cantidad |
|---|---|
| Visitas de Wellhub entre los activos | **0**. Los 27 alumnos con visitas de Wellhub (121 filas) tienen estado `wellhub`, no `activo`: quedan fuera de este grupo. No generan sesión completada |
| Pausa de membresía desde el 4/5 | **20** (18 pausadas hoy y siguen contadas como activas) |
| Entrenaron en más de una sede | 230 |
| Reasignados de sede por el cron en el período | 75 |
| Importados el 2026-03-16 sin fecha real de ingreso | **5** |
| Cero asistencias desde el 4/5 | 10 (3 con 0 meses de antigüedad; 7 con 7 a 35 meses). 2 de ellos tienen una sesión completada |
| Menores de 18 | 23 (17 con 10+ asistencias); no tienen pieza |
| Sin fecha de nacimiento | 11 |
| Con sesiones hechas con la app (no solo QR) | 42 (131 sesiones) |
| Días con doble fila de asistencia | 60 (alumno-día) |
| Racha guardada distinta de 0 | 50 |

---

## 4. Tres resúmenes de ejemplo (alumnos reales, sin nombre)

Elegidos entre los mayores de 18 con asistencias, el más cercano a cada percentil de asistencias.

**Alumno A (p10)**: 5 sesiones desde el 4 de mayo · en 3 semanas distintas · 5 horas · prefiere la mañana (60%) y el miércoles (2 de 5) · una sede · 45 de Aura ganada · 4 meses en El Templo · llegó después de mayo.

**Alumno B (p50)**: 36 sesiones · en 23 semanas distintas · 36 horas · casi siempre de mañana (97%) · miércoles (42%) · una sede · 229 de Aura · 7 meses en El Templo · fue a 1 encuentro · llegó antes de mayo.

**Alumno C (p90)**: 91 sesiones (92 en el total de Mi Templo) · en 31 de las 32 semanas · 91 horas · de mañana (90%) · martes (apenas 24%: "día favorito" débil) · una sede · 461 de Aura (469 de saldo) · 10 meses · racha más larga guardada: 1 (error evidente si se muestra) · llegó antes de mayo.

Lectura: A tiene números chicos pero ciertos (las semanas y la franja se pueden decir); B y C llenan una pieza sin esfuerzo. Lo que desentona: el día favorito de C y la racha. No se hizo la prueba de los 20 alumnos reales contra su pantalla de Mi Templo: queda para el discuss.

---

## 5. Qué reutiliza de la fase 223 y qué falta

**Ya está [VERIFICADO]:**

- **Tipos de pieza:** `PIECE_KINDS` ya incluye `year` (`el-templo-api/src/modules/share/types.ts:6-12`; espejo en `el-templo-app/src/modules/share/types.ts`). El `ref` del año es el año (2026). Prioridad D-09: el año gana sobre mes y semana (`PIECE_PERIOD_RANK`).
- **Aura por compartir:** `SHARE_PIECE_AURA.year = null` hoy (`modules/aura/amounts.ts:54-60`): el monto se decide en el discuss.
- **Registro por tipo:** `registerPieceKind` (`share/piece-kinds.ts`) con validador del `ref`; hoy solo está `invite`.
- **Aviso al abrir la app:** `registerSplashProvider` (`share/splash-providers.ts`); el registro arranca vacío. Una vez por pieza (`first_presented_at`), los menores se cortan antes, gana el período más largo. Lo consume la cola de avisos (`communications/prompt-service.ts:150-165`, variante `share_piece`) y lo dibuja `SharePieceSplash.vue`.
- **Registro de piezas:** tabla `share_pieces` (una fila por alumno, tipo y ref; `piece_kind` es texto libre, sin migración).
- **Endpoints:** `GET /share/context` y `POST /share/events` (`share/routes.ts`).
- **Generador de imagen:** lienzo de 1080x1920 (`el-templo-app/src/modules/share/piece-layout.ts:23`, `compose-piece.ts`), el compartir con el menú del teléfono (`share-flow.ts`, `send-image.ts`), la pantalla `pages/SharePage.vue`, la foto del alumno (`useSharePhoto.ts`) y el mapa de cuerpo (`figure-canvas.ts`).
- **Contrato del contenido:** `PieceContent = { kicker, hero:{value, unit}, routes[≤4], messageLead }` (`types.ts` de ambos lados).

**Falta para la pieza "año":**

1. Proveedor del contenido en la API: calcular por alumno las cifras (sesiones desde `completed_sessions`, semanas distintas, etc.). Hoy nada arma un contenido real salvo la invitación.
2. El contrato solo tiene un número grande (`hero`) y rutas: **no tiene lugar para 2 o 3 datos secundarios** (semanas, horas, antigüedad). Hay que ampliar `PieceContent`, `piece-layout.ts` y `compose-piece.ts`, con sus pruebas, en API y app.
3. `registerPieceKind('year')` (validar que el ref sea el año del resumen y que el alumno lo tenga) y `registerSplashProvider('year')` en la API, con piso y menores.
4. Un constructor de la pieza en la app (equivalente a `build-invite-piece.ts`) y sus textos (`share-copy.ts`).
5. El monto de Aura de `year` y su texto en el libro.
6. La regla del período ("desde mayo") y el trato de los anteriores a mayo (sin datos por mes).
7. Pruebas de integración de API (obligatorias por CLAUDE.md) y la revisión a ojo de 30 resúmenes (criterio de éxito 6).
8. El informe posterior (aperturas, compartidos) ya cuenta con el índice `idx_share_pieces_tenant_kind_shared`.

---

## 6. Sorpresas

1. **La racha guardada no sirve**: 876 de 926 están en 0 porque solo se actualiza al completar una sesión con la app; el QR no la mueve. Y la app ni la muestra hoy.
2. **El Aura es casi la misma información que las sesiones** (5 por clase): 90% del Aura ganada es asistencia.
3. **Todas las clases duran 60 minutos**: "horas" es "sesiones", no un dato nuevo.
4. **El "día favorito" es débil** (peso mediano 33%, 26% de empates) y casi nadie va el sábado.
5. **Invitados y encuentros no dan para un resumen** (14 y 84 alumnos con algo; los encuentros arrancan el 3 de diciembre).
6. **No se puede decir con qué profe entrenó**: ningún horario tiene profe asignado.
7. **Las asistencias duplican** en 60 casos (doble check-in); contar `attendance` da 17 alumnos con más de 2 de diferencia contra las sesiones.
8. **Wellhub no es un caso raro entre los activos** (0): sus visitantes tienen otro estado.
9. El 25% entrenó en más de una sede: "tu sede" no es un dato firme.
10. 430 alumnos entraron antes de mayo pero para el sistema su historia empieza el 4/5; los 496 que llegaron después tienen menos de 8 meses: nadie tiene un año completo de datos.

---

## Apéndice: método y consultas

Todas por `bash .docs/tools/prodq.sh archivo.sql` (solo lectura). Los percentiles y la moda (día, franja) se calcularon localmente sobre la salida por alumno (sin nombres: se guardó un id interno solo para cruzar tablas, no se imprimió). Método percentil: rango más cercano, `ceil(q·n)`. Grupo: `users.status='activo'`, `role='member'`, `tenant_id=1`. Hoy = 2026-12-10, Argentina UTC-3 (sin `CONVERT_TZ`).


### q1.sql: Grupo, cortes y fuentes

```sql
SELECT role, COUNT(*) n FROM users WHERE tenant_id=1 AND status='activo' GROUP BY role;
SELECT
 COUNT(*) activos,
 SUM(created_at < '2026-05-04 03:00:00') anteriores_mayo,
 SUM(created_at >= '2026-05-04 03:00:00') desde_mayo,
 SUM(date_of_birth IS NULL) sin_nacimiento,
 SUM(date_of_birth IS NOT NULL AND date_of_birth > DATE_SUB(CURDATE(), INTERVAL 18 YEAR)) menores_18,
 SUM(DATE(created_at)='2026-03-16') importados_0316,
 MIN(created_at) min_creado
FROM users WHERE tenant_id=1 AND status='activo';
SELECT MIN(session_date) min_att, MAX(session_date) max_att, COUNT(*) n, SUM(session_date<'2026-05-04') antes FROM attendance WHERE tenant_id=1;
SELECT MIN(date) min_cs, MAX(date) max_cs, COUNT(*) n, SUM(date<'2026-05-04') antes FROM completed_sessions WHERE tenant_id=1;
SELECT source, COUNT(*) FROM attendance WHERE tenant_id=1 AND session_date>='2026-05-04' GROUP BY source;
SELECT IFNULL(goal_plan_type,'(app)') t, COUNT(*) FROM completed_sessions WHERE tenant_id=1 AND date>='2026-05-04' GROUP BY goal_plan_type;
```

### q2.sql: Métricas por alumno (una fila por alumno, base de los percentiles)

```sql
SELECT u.id AS uid,
 (u.date_of_birth > DATE_SUB(CURDATE(), INTERVAL 18 YEAR)) AS minor,
 (u.date_of_birth IS NULL) AS nodob,
 (u.created_at < '2026-05-04 03:00:00') AS pre_may,
 (DATE(u.created_at)='2026-03-16') AS imp,
 TIMESTAMPDIFF(MONTH, u.created_at, NOW()) AS tenure_m,
 IFNULL(a.att,0) att, IFNULL(a.att_wh,0) att_wh, IFNULL(a.weeks,0) weeks, IFNULL(a.days,0) days,
 IFNULL(a.branches,0) branches, IFNULL(a.mins,0) mins, IFNULL(a.nosched,0) nosched,
 IFNULL(c.cs,0) cs, IFNULL(c.cs_all,0) cs_all, IFNULL(c.cs_app,0) cs_app,
 IFNULL(mp.longest_streak,0) longest, IFNULL(mp.current_streak,0) cur,
 IFNULL(ab.balance,0) aura_bal, IFNULL(t.earned_total,0) aura_tot, IFNULL(t.earned_period,0) aura_per,
 IFNULL(iv.inv,0) invitees, IFNULL(en.enc,0) enc,
 IFNULL(sp.paused,0) paused, IFNULL(br.reass,0) reass
FROM users u
LEFT JOIN (
  SELECT at.member_id,
   COUNT(*) att,
   SUM(at.attendance_source IN ('wellhub','wellhub_manual')) att_wh,
   COUNT(DISTINCT YEARWEEK(at.session_date,1)) weeks,
   COUNT(DISTINCT at.session_date) days,
   COUNT(DISTINCT at.branch_id) branches,
   SUM(IFNULL(TIME_TO_SEC(TIMEDIFF(CONCAT(s.end_time,':00'),CONCAT(s.start_time,':00'))),0))/60 mins,
   SUM(s.id IS NULL) nosched
  FROM attendance at LEFT JOIN schedules s ON s.id=at.schedule_id
  WHERE at.tenant_id=1 AND at.session_date>='2026-05-04'
  GROUP BY at.member_id) a ON a.member_id=u.id
LEFT JOIN (
  SELECT user_id, SUM(date>='2026-05-04') cs, COUNT(*) cs_all, SUM(date>='2026-05-04' AND goal_plan_type IS NULL) cs_app
  FROM completed_sessions WHERE tenant_id=1 GROUP BY user_id) c ON c.user_id=u.id
LEFT JOIN member_profiles mp ON mp.user_id=u.id AND mp.tenant_id=1
LEFT JOIN aura_balances ab ON ab.user_id=u.id AND ab.tenant_id=1
LEFT JOIN (
  SELECT user_id,
   SUM(amount) earned_total,
   SUM(CASE WHEN created_at>='2026-05-04 03:00:00' THEN amount ELSE 0 END) earned_period
  FROM aura_transactions
  WHERE tenant_id=1 AND NOT (source_type='subscription_discount' OR (source_type='manual_adjustment' AND reference_type <=> 'subscription'))
  GROUP BY user_id) t ON t.user_id=u.id
LEFT JOIN (SELECT inviter_id, COUNT(*) inv FROM invitations WHERE tenant_id=1 AND status='active' GROUP BY inviter_id) iv ON iv.inviter_id=u.id
LEFT JOIN (SELECT user_id, COUNT(*) enc FROM encuentro_inscripciones WHERE tenant_id=1 AND status='asiste' GROUP BY user_id) en ON en.user_id=u.id
LEFT JOIN (SELECT user_id, COUNT(*) paused FROM subscriptions WHERE tenant_id=1 AND (paused_at IS NOT NULL OR subscription_status='paused') GROUP BY user_id) sp ON sp.user_id=u.id
LEFT JOIN (SELECT member_id, COUNT(*) reass FROM branch_reassignments WHERE tenant_id=1 GROUP BY member_id) br ON br.member_id=u.id
WHERE u.tenant_id=1 AND u.status='activo' AND u.role='member';
```

### q3.sql: Día de la semana y franja por alumno

```sql
SELECT at.member_id AS uid, WEEKDAY(at.session_date) dow,
  CASE WHEN CAST(SUBSTRING(s.start_time,1,2) AS UNSIGNED)<11 THEN 'manana'
       WHEN CAST(SUBSTRING(s.start_time,1,2) AS UNSIGNED)<16 THEN 'mediodia'
       WHEN CAST(SUBSTRING(s.start_time,1,2) AS UNSIGNED)<19 THEN 'tarde'
       ELSE 'noche' END band,
  COUNT(*) n
FROM attendance at JOIN schedules s ON s.id=at.schedule_id JOIN users u ON u.id=at.member_id
WHERE at.tenant_id=1 AND at.session_date>='2026-05-04' AND u.status='activo' AND u.role='member'
GROUP BY at.member_id, WEEKDAY(at.session_date), band;
```

### q4.sql: Profes, Wellhub, pausas, reservas, encuentros, Aura por tipo

```sql
SELECT 'att_con_cca' k, COUNT(*) n, SUM(c.coach_id IS NOT NULL) con_cca FROM attendance at JOIN schedules s ON s.id=at.schedule_id LEFT JOIN class_coach_assignments c ON c.tenant_id=at.tenant_id AND c.branch_id=at.branch_id AND c.day_of_week=s.day_of_week AND c.slot=IF(CAST(SUBSTRING(s.start_time,1,2) AS UNSIGNED)<14,'morning','afternoon') AND c.week_start_date=DATE_SUB(at.session_date, INTERVAL WEEKDAY(at.session_date) DAY) WHERE at.tenant_id=1 AND at.session_date>='2026-05-04';
SELECT 'wellhub_universe' k, COUNT(*) filas, COUNT(DISTINCT member_id) alumnos FROM attendance WHERE tenant_id=1 AND attendance_source IN ('wellhub','wellhub_manual');
SELECT u.status, COUNT(DISTINCT at.member_id) alumnos FROM attendance at JOIN users u ON u.id=at.member_id WHERE at.tenant_id=1 AND at.attendance_source IN ('wellhub','wellhub_manual') GROUP BY u.status;
SELECT 'users_activo_sin_sub_vigente' k, COUNT(*) n FROM users u WHERE u.tenant_id=1 AND u.status='activo' AND u.role='member' AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id=u.id AND s.subscription_status IN ('active','paused'));
SELECT 'pausa_en_periodo' k, COUNT(DISTINCT s.user_id) n FROM subscriptions s JOIN users u ON u.id=s.user_id WHERE s.tenant_id=1 AND u.status='activo' AND u.role='member' AND ((s.paused_at>='2026-05-04') OR s.subscription_status='paused');
SELECT 'pausadas_hoy_entre_activos' k, COUNT(DISTINCT s.user_id) n FROM subscriptions s JOIN users u ON u.id=s.user_id WHERE s.tenant_id=1 AND u.status='activo' AND u.role='member' AND s.subscription_status='paused';
SELECT 'bookings' k, COUNT(*) n, MIN(booking_date) mn FROM bookings WHERE tenant_id=1;
SELECT 'encuentros' k, COUNT(*) n, MIN(signed_at) mn FROM encuentro_inscripciones WHERE tenant_id=1 AND status='asiste';
SELECT 'branches' k, COUNT(*) n FROM branches WHERE tenant_id=1;
SELECT source_type, COUNT(*) n, SUM(amount) total FROM aura_transactions WHERE tenant_id=1 AND created_at>='2026-05-04' GROUP BY source_type ORDER BY total DESC;
SELECT 'aura_min' k, MIN(created_at) mn FROM aura_transactions WHERE tenant_id=1;
SHOW TABLES LIKE '%bar%';
```

### q5.sql: Coincidencia asistencias vs sesiones, reasignaciones, meses, Conquer

```sql
SELECT 'att_sin_cs_mismo_dia' k, COUNT(*) n, COUNT(DISTINCT at.member_id) alumnos, MIN(at.session_date) mn, MAX(at.session_date) mx FROM attendance at WHERE at.tenant_id=1 AND at.session_date>='2026-05-04' AND at.attendance_source IN ('qr','manual') AND NOT EXISTS (SELECT 1 FROM completed_sessions c WHERE c.user_id=at.member_id AND c.date=at.session_date AND c.goal_plan_type='presencial');
SELECT 'cs_presencial_sin_att_mismo_dia' k, COUNT(*) n, COUNT(DISTINCT c.user_id) alumnos, MIN(c.date) mn, MAX(c.date) mx FROM completed_sessions c WHERE c.tenant_id=1 AND c.date>='2026-05-04' AND c.goal_plan_type='presencial' AND NOT EXISTS (SELECT 1 FROM attendance at WHERE at.member_id=c.user_id AND at.session_date=c.date);
SELECT 'att_dup_mismo_dia' k, COUNT(*) FROM (SELECT member_id, session_date FROM attendance WHERE tenant_id=1 AND session_date>='2026-05-04' GROUP BY member_id, session_date HAVING COUNT(*)>1) x;
SELECT 'cs_pres_dup_mismo_dia' k, COUNT(*) FROM (SELECT user_id, date FROM completed_sessions WHERE tenant_id=1 AND date>='2026-05-04' AND goal_plan_type='presencial' GROUP BY user_id, date HAVING COUNT(*)>1) x;
SELECT 'reasignados_en_periodo' k, COUNT(DISTINCT b.member_id) n FROM branch_reassignments b JOIN users u ON u.id=b.member_id WHERE b.tenant_id=1 AND u.status='activo' AND u.role='member' AND b.reassigned_at>='2026-05-04';
SELECT 'mes' k, DATE_FORMAT(session_date,'%Y-%m') m, COUNT(*) n FROM attendance WHERE tenant_id=1 GROUP BY m ORDER BY m;
SELECT 'conquer_sessions' k, COUNT(*) n FROM conquer_sessions;
SELECT 'conquer_members' k, COUNT(*) n FROM conquer_members;
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND (TABLE_NAME LIKE '%bar%' OR TABLE_NAME LIKE '%challenge%');
```

### q6.sql: Desafío de la Barra

```sql
SELECT 'barra_intentos_activos' k, SUM(bar_challenge_attempted_at IS NOT NULL) intentaron, SUM(bar_challenge_completed=1) completaron FROM users WHERE tenant_id=1 AND status='activo' AND role='member';
SELECT 'desde_mayo_en_cs_pre' k, COUNT(*) FROM completed_sessions WHERE tenant_id=1 AND date<'2026-05-04';
```
