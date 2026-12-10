# Relevamiento: tarjetas «porcentaje que más entrenó» y «ejercicios del año» (fase 225, D-29 a D-35)

Pedido por Franco el 2026-12-10, después de ejecutar la 225. Medido en producción en solo lectura con `.docs/tools/prodq.sh` (subagente sonnet para los ejercicios, orquestador para el porcentaje). Consultas originales en el scratchpad de la sesión (temporales): lo que importa está acá.

## 1. Porcentaje que más entrenó

- Sesiones 2026 por alumno = días distintos de `attendance` (igual que la tarjeta 1). Sede principal = la sede con más días del alumno (desempate por id).
- Población (D-29): todos los que tienen al menos una asistencia en 2026 del gimnasio: 2.391 personas; 999 con 10+.
- Contra todos, los 999 con 10+ quedan: 120 dentro del 5% (84-176 sesiones), 120 dentro del 10% (62-83), 364 dentro del 25% (28-61), 395 dentro del 50% (10-27). En su sede, todos los de 10+ quedan dentro del 50%.
- Sedes por cantidad de alumnos con sede principal: Constitución 443, Moreno 372, Barcelona 372, Mario Bravo 371, Juan B. Justo 301, Jujuy 277, Alberti 255. «Todas las sedes» incluye Barcelona (mismo gimnasio).

## 2. Cómo se guarda lo prescripto

- `sessions.day_id` único `W{semana}-{día}-{nivel}` (`sessions.ts:19`), `session_mode` (regular, rom, combos, tecnica; `sessions.ts:31`), `status` (`sessions.ts:36`).
- `session_blocks`: `role`, `format_name`, `format_params` JSON (`session-blocks.ts:16,22,27`). Sin columna de series; rondas/minutos solo en el JSON y muchas veces vacíos.
- `session_prescriptions`: `exercise_name`, `contraction` (CON/EXC/ISO), `reps`, `reps_max`, `seconds`, `seconds_max`, `notes`, `exercise_type` (main/mobility) (`session-prescriptions.ts:25-36`). ISO → `reps=0`, `seconds>0` (`stage-7-prescription.ts:165-166`, `format-prescribers.ts:62-76`). 1.073 filas CON solo con segundos = cardio (fuera). 415 filas ISO en 0/0 con `notes='PAUSA'` = turno del compañero en «I Go, You Go».
- Rangos en `reps_max`/`seconds_max`; no existe «máx» ni «al fallo». Usar el máximo cambia menos de 1%: se usa el MÍNIMO (`reps`, `seconds`).
- Nombres en códigos (`PL.UP`, `HS`, `PS`, `SQ`); `exercises` trae `route`, `category`, `pattern`, `exercise_2`, `position` (`exercises.ts:26-38`).

## 3. Cruce asistencia → plani (100% de cobertura)

`completed_sessions.day_id` NO sirve: el 99,4% es `presencial-AAAA-MM-DD` (`attendance/service.ts:1679`). Lo que sí sirve es `completed_sessions.session_level` (`completed-sessions.ts:33`): foto del nivel en cada check-in (72 de 2.365 alumnos cambiaron de nivel desde mayo).

1. `attendance` distinto por (alumno, fecha), con `schedules.activity_id IN (1, 2)` (General y ROM). Fuera las clases especiales (Verticales, Yoga, Open Gym, Acrobacias).
2. Nivel = `completed_sessions.session_level` de esa fecha; si falta, `users.level`.
3. Semana = `DATEDIFF(fecha,'2026-02-23') DIV 7 + 1` (igual que `week-dates.ts:23-34`).
4. `day_id = W{semana}-{día}-{nivel}`; si es kairos y no existe la sesión, alfa (`session-view.ts:52-72`); sábado: alfa y kairos → alfa, el resto → delta (`effectiveLevelForDay`, `session-view.ts:286`).

Medido (04-05 a 10-12): 47.274 de 47.274 asistencias cruzan con una sesión (100% por nivel y por día); contra 196 `completed_sessions` online con `day_id` real coincide en las 196; sin ediciones en `session_edit_logs` posteriores a la clase. Plan cargado hasta la semana 43 (termina el 19-12): días sin sesión planificada se saltean (cuentan cuando se carguen).

## 4. Qué cuenta en cada familia (solo `exercise_type='main'`, plani regular aprobada)

- **Dominadas:** `PL.UP` y `CH.UP` en todas sus variantes, `PULL UP STRICT`, `CHIN UP STRICT` (asistidas, rack, australianas, archer, búlgaras, commando, L-sit, typewriter), negativas EXC incluidas (D-31). Fuera: `FALSE GRIP PL.UP`, `HIGH PULL UP` (preparación de muscle-up), `BL…PRONE PULL UP` (back lever), `INVERTED PULL UPS`, `PULL OVER`, isométricas (`PL.UP TOP`, `HANG`, `OAP`, `OAC`), muscle-ups. Sin negativas el total cae casi a la mitad.
- **Vertical (estricta):** ISO de ruta HS/PHS/HSPU con categoría PUSH VERTICAL y nombre con HS, PHS o HSPU, más `PLANCHE PRESS TO HOLD WALL` (`WALL BELLY HS`, `HS BOX`, `OA FREE HS 3/5 FINGERS`, `FREE HS`…). Fuera: pike, `TRIPOD`, `CROW`, `FROG`, `VERTICAL PRESS`. Kairos casi no tiene: 78% de los kairos con 10+ en 0.
- **Plancha:** ISO frontales `PLANK FLOOR`, `PLANK SUPERMAN FLOOR`/`RING`, `KNEE PLANK SUPERMAN RINGS`, `PLANK SUPP FLOOR`. Fuera: `SIDE PLANK ELBOW`, `REVERSE PLANK`, `HOLLOW`, `PLANK JACK`, `PLANK SKIER`.
- **Piernas (sentadillas):** ruta PS (Pistol Squat: `CLOSE SQUAT`, `DEEP SQ`, `COSSACK`, `SHRIMP`, `PISTOL`…) + todo nombre con `SQ`/`SQUAT` (`SISSY SQ`, `HINDU SQ`, `SQ STEP OUT`, `POP SQUAT`). Fuera: `SQ JACK`, `SQ SIDE TOUCH` y nombres con BOX, BURPEE o PIKE.
- La clasificación va por nombre + ruta: si se agregan ejercicios nuevos hay que revisarla (una constante única).

## 5. Números (999 alumnos con 10+, una pasada, mínimo del rango, cooperativo contado ENTERO)

| Cifra | p10 | p50 | p90 | en 0 |
|---|---|---|---|---|
| Sesiones | 13 | 36 | 90 | 0 |
| Dominadas (reps) | 30 | 225 | 658 | 41 |
| Vertical estricta (s) | 0 | 515 | 1920 | 245 |
| Plancha (s) | 220 | 750 | 1690 | 15 |
| Sentadillas (reps) | 390 | 1053 | 2620 | 0 |

Sin el circuito cooperativo las medianas bajan a: plancha 510, sentadillas 757, dominadas 194, vertical 390. D-32 lo cuenta a la MITAD: las medianas quedan entre ambos valores (re-medir al implementar).

## 6. Riesgos

1. Piso, no total: AMRAP, Complex, EMOM y Tabata se cuentan una pasada (juega a favor de «+ de»).
2. Circuito cooperativo (`combos-generator.ts:8`, cierre grupal de ATHLOS y EPIKOS): filas de 100 reps o 200 s que parecen metas de grupo → a la mitad (D-32).
3. Open Style: tiempo libre a criterio del profe; aporta 25% de las dominadas y casi la mitad de la vertical. Se cuenta (cota inferior).
4. Variantes más fáciles, media clase: no medible.
5. Niveles sin alguna familia (kairos sin vertical, omega/sigma casi sin plancha): se muestra solo lo que pasa el mínimo.
6. Alumnos online (0,5%): fuera, no pesan.

## 7. Redondeo y mínimos recomendados

- Repeticiones: escala fina 50, 100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000 (pérdida mediana 10-12%).
- Vertical y plancha en minutos: 5, 10, 15, 20, 30, 45, 60, 90, 120 (pérdida mediana ~18%).
- Mínimo para mostrar una línea: 50 repeticiones o 5 minutos. Bajo el mínimo: 157 de 999 en dominadas, 398 en vertical, 136 en plancha.
