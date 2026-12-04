# Fase 222 — Decisiones del planificador

**Escrito:** 2026-12-03, al planificar, sobre `feat/222-accionables` (base `origin/master` e1b1df4e5). Franco no
estaba disponible: cada duda se resolvió con la opción más conservadora. Acá está cada decisión, la alternativa
y el porqué, para revisar.

Las decisiones de Franco están en `222-CONTEXT.md` (D-01 a D-24) y no se tocan. Lo de acá es lo que el CONTEXT
dejó abierto ("criterio de Claude") o lo que el código mostró distinto de lo que el CONTEXT daba por cierto.

## Para mirar primero

1. **Un alumno de Wellhub que después compra una membresía no aparece como "Nuevo" si ya venía hace más de
   30 días** (DP-5). Se cuenta desde lo que haya pasado primero: la primera paga o la primera clase por
   Wellhub. **Aprobada por Franco (opción A, 2026-12-03): ya no está para decidir.**
2. **En la vista de mañana, "Molestia o mal día" solo muestra molestias moderadas, no el sueño ni la energía**
   (DP-3). El sueño y la energía son de hoy, no del día de la clase.
3. **Dónde queda la pantalla de los textos:** Configuración → "Accionables del profe", solo para dueño y admin
   (DP-11). El nombre del ítem del menú se puede cambiar sin tocar nada más.
4. **El alumno que en los 7 días marcó molestia moderada y después "leve" sigue en el grupo** (DP-4). D-07
   dice que sale cuando marca "ninguna", y se tomó al pie de la letra.
5. **Quien está en lista de espera muestra su asistencia (Óptima, Regular, Alerta, Ausente) aunque sea nuevo**
   (revisión 1, plan 07). La lista de espera queda fuera de los grupos (D-03), así que la API no sabe si es
   nuevo. Ejemplo: alguien que pagó su primer mes hace una semana y está tercero en la lista de espera de mañana
   aparece con "Alerta". Arreglarlo pediría clasificar también a la lista de espera en la API.

---

## Cálculo de los grupos

### DP-1. Los grupos se calculan en la API, una sola vez para las dos vistas (resuelve "dónde se calculan")

- **Qué se hace:** un módulo nuevo `el-templo-api/src/modules/accionables/` arma los grupos. Las dos rutas del
  diálogo (`GET /admin/attendance/slot/:scheduleId/:date`, vista de hoy o pasada, y
  `GET /admin/scheduling/schedules/:scheduleId/detail`, vista futura) devuelven un campo nuevo `accionables`
  con los grupos ya armados: título, texto, alumnos y el dato de cada alumno. El admin solo los dibuja y agrega
  "El resto" con quien no cayó en ningún grupo.
- **Alternativa:** que la API mande los datos sueltos (primera paga, asistencia previa, registros del día) y el
  admin arme los grupos.
- **Por qué:** es lo que recomendó el CONTEXT. Las reglas quedan en un solo lugar, en funciones puras con tests
  que se corren en segundos. Los datos de salud nunca viajan a un rol que no debe verlos: la API ni arma el
  grupo. El admin no tiene tests que monten componentes, así que cuanta menos lógica tenga, mejor.
- **Costo:** la vista de hoy pide las dos rutas (como ya pasa hoy) y las dos arman los grupos. Son unas 6
  consultas en lote, con índice, sobre unos 20 alumnos. Se acepta.

### DP-2. Quiénes entran en los grupos

- Vista de hoy o pasada: los que tienen reserva activa (`reservado`, `qr_escaneado`, `confirmado`) y los que
  vinieron sin reserva. **La lista de espera queda afuera**, en su bloque de siempre, al final (D-03).
- Vista futura: las reservas activas (`reservado`, `qr_escaneado`, `confirmado`), comunes y de prueba. Quedan
  afuera la lista de espera y "Se restaurarán al reactivar" (D-03).
- Dentro de cada grupo los alumnos van en el mismo orden que tiene hoy la lista.

### DP-3. La fecha de referencia del registro del día (resuelve el hueco de PATTERNS sobre `getRecentForUsers`)

- **Lo que encontró PATTERNS:** `CheckInService.getRecentForUsers` devuelve solo el día más reciente con algún
  registro. Con eso, una molestia moderada de hace 3 días se pierde si hoy el alumno contestó otra pregunta.
- **Qué se hace:** no se toca `getRecentForUsers` (lo usa la tarjeta "Registros del día"). El módulo nuevo lee
  las respuestas de la ventana con su propia consulta (`check_in_responses` con `tenantWhere`) y una función
  pura decide.
- **La fecha de referencia** es la menor entre el día de la clase y el día de hoy en la sede. La ventana son los
  7 días que terminan en esa fecha (incluida).
  - Clase de hoy: referencia = hoy. Cuentan lo negativo de hoy (energía `bajo`, sueño `mal`, molestia
    `moderada`) y la molestia moderada de los 7 días.
  - Clase pasada: referencia = el día de la clase. Igual que hoy, pero mirando ese día.
  - **Clase futura: referencia = hoy, y solo cuenta la molestia moderada.** La energía y el sueño de hoy no
    dicen nada de cómo va a llegar mañana. "(hoy)" y "(hace N días)" se cuentan desde hoy, que es lo que el
    profe lee.
- **Alternativa:** usar el día de la clase como referencia también en la vista futura. Daría textos como
  "hace 3 días" para una molestia de ayer. Se descartó.

### DP-4. Cuándo sale alguien de "Molestia o mal día"

- **Regla:** entra por la molestia de los 7 días si la última respuesta `moderada` de la ventana no tiene
  después ninguna respuesta `ninguna`. Una respuesta `leve` posterior NO lo saca.
- **Alternativa:** que salga con cualquier respuesta posterior que no sea `moderada`.
- **Por qué:** D-07 dice "sale si después marca ninguna". Se tomó literal, que además es lo más cuidadoso con
  el alumno.

### DP-5. "Nuevo": desde qué fecha se cuenta

> **Aprobada por Franco (2026-12-03, opción A).** Quedó escrita en D-06 del CONTEXT. DP-3 y DP-4 se le presentaron y no las objetó.

- **Qué se hace:** la fecha de inicio es la MENOR (función pura `firstStartDateOf` de `rules.ts`, plan 01,
  revisión 1) entre (a) el `MIN(start_date)` de las suscripciones
  `membership_kind = 'paga'`, `price_paid > 0`, `price_type_applied <> 'zero'` y plan no de prueba, y (b) la
  primera asistencia por Wellhub (`source` en `wellhub` o `wellhub_manual`). Es "Nuevo" si esa fecha es anterior
  o igual al día de la clase y el día de la clase es el 1 al 30 desde ahí.
- **Qué cambia frente al CONTEXT:** D-06 describe los dos casos puros (con paga, y Wellhub sin suscripciones).
  El caso mixto no estaba: un alumno de Wellhub hace un año que compra una membresía hoy. Tomando la menor de
  las dos, no aparece como nuevo (ya conoce la mecánica).
- **Alternativa:** prioridad a la primera paga y Wellhub solo si no hay paga. Lo marcaría "Nuevo" un año
  después de empezar.
- **`price_type_applied <> 'zero'`:** suma el mismo criterio que el embudo de pruebas. En la práctica
  `price_paid > 0` ya lo cubre. Se ignora `users.membership_kind_override` (D-06).
- **Las clases** ("3.ª clase") se cuentan con las asistencias desde la fecha de inicio hasta el día anterior a
  la clase, más 1 (la clase que se mira). **Se descuentan las asistencias a una reserva de prueba** del mismo
  alumno, horario y día: si compró el mismo día de la prueba, la prueba no cuenta (D-06: "la sesión de prueba
  no cuenta"). `attendance` no guarda la reserva, por eso se cruza por alumno + horario + fecha.

### DP-6. Datos al lado del nombre (texto exacto de cada grupo)

Criterio de Claude que el CONTEXT dejó abierto. Si alguien está en dos grupos, en cada uno se ve solo el dato de
ese grupo (D-19). Las partes se unen con " · ".

| Grupo | Texto | Notas |
|---|---|---|
| Sesión de prueba | `34 años · 2.ª prueba · nunca entrenó en serio · empieza y no sigue · puede 3 días por semana` | Solo lo que haya. Sin fecha de nacimiento, se usa el rango del cuestionario si lo hizo ("25 a 34 años"). "N.ª prueba" solo desde la segunda. Sin datos: sin línea |
| Para celebrar | `🎂 cumple 34 hoy` · `🎉 1 año en El Templo` | En la vista futura o pasada: `🎂 cumple 34` (sin "hoy"). "El Templo" sale del nombre del gimnasio |
| Nuevo | `día 9 · 3.ª clase` | El "· El comienzo N de 7" lo suma la 222.1 (DP-14) |
| Vuelve tras ausencia | `volvió después de 18 días` | En la vista futura: `vuelve después de 18 días`. Sin asistencia anterior, no entra |
| Molestia o mal día | `poca energía (hoy) · durmió mal (hoy)` o `molestia moderada en hombros (hace 2 días)` | "(ayer)" para 1 día. Zona `general` → "molestia moderada general". Sin zona → "molestia moderada" |

Textos del cuestionario (de los valores que guarda la app):

| Campo | Valor → texto |
|---|---|
| `trainingBackground` | `el_templo` "ya entrenó acá", `nunca` "nunca entrenó en serio", `gym` "viene del gimnasio con pesas", `cardio` "hace running, natación o ciclismo", `yoga_pilates` "hace yoga o pilates", `calistenia` "hace calistenia", `deje` "entrenaba pero dejó" |
| `painPoint` | `tiempo` "le falta tiempo", `constancia` "empieza y no sigue", `no_se_por_donde` "no sabe por dónde empezar", `ambiente` "el gimnasio no le gustaba", `resultados` "entrenó y no vio resultados", `nada` (no se muestra) |
| `trainingFrequency` | `2` "puede 2 días por semana", `3` "puede 3 días por semana", `4` "puede 4 días por semana", `5_plus` "puede 5 o más días por semana" |
| `ageRange` (solo sin fecha de nacimiento) | `18_24` "18 a 24 años", `25_34` "25 a 34 años", `35_50` "35 a 50 años", `50_plus` "más de 50 años" |

Un valor que no está en la tabla no se muestra.

### DP-7. "2.ª prueba"

- Cuenta las reservas `is_trial` del alumno con fecha anterior a la clase y estado distinto de `cancelado`
  (las `no_show` cuentan: la tuvo agendada y no vino, sigue siendo su segunda vez agendada).
- **Alternativa:** contar solo las pruebas a las que vino. Se descartó porque el dato de prod del discuss
  (965 primeras y 34 segundas) cuenta reservas, no asistencias.

## Gate de roles

### DP-8. "Molestia o mal día" en la vista futura (resuelve el gate de `GET /schedules/:id/detail`)

- **Lo que hay hoy:** la ruta la abre todo el staff (`ALL_STAFF_ROLES`) y no mira el rol para nada más.
- **Qué se hace:** la ruta sigue abierta al mismo staff y con el mismo `requireScheduleBranchAccess`. Lo único
  nuevo: calcula `includeCheckIns` igual que la ruta de asistencia (`CHECKIN_ROSTER_ROLES`: admin, owner, coach,
  coach_actividad). Sin ese rol, el grupo no se arma ni se lee el registro del día (D-04, D-22).
- No se cambia `CHECKIN_ROSTER_ROLES` (lo fija `rbac-sets.test.ts`).

## Textos editables (ACC-05)

### DP-9. Dónde viven los textos y cómo se marca "texto editado" (resuelve las claves de `tenant_settings`)

- **Qué se hace:** sin tabla nueva. En `tenant_settings`, una clave por grupo:
  `accionables.text.prueba`, `accionables.text.celebrar`, `accionables.text.nuevo`, `accionables.text.vuelve`,
  `accionables.text.molestia`. El valor es un JSON `{"context": "...", "bullets": [{"lead": "...", "body": "..."}, x3]}`.
  **Sin fila = texto original** (los de D-11, en código). "Volver al texto original" borra la fila.
- **Alternativa:** tabla nueva por gimnasio. Sumaría la migración, los 5 conteos fijos de tabla gym-owned y sus
  gates, sin ganar nada.
- **Lectura a prueba de errores:** un JSON roto o que no pasa la validación se ignora, se usa el original y se
  avisa por log (mismo criterio que `aura/gift-settings.ts`).
- **Escritura:** se valida antes de guardar y un texto inválido da 400 sin tocar la base. Largos máximos (una
  sola fuente, `ACCIONABLE_TEXT_LIMITS`): contexto 160, comienzo de la viñeta 40, resto de la viñeta 280. Ninguno
  vacío. Siempre 3 viñetas.
- El namespace `accionables.%` se suma a la lista cerrada de `test/migrations/0190-0191-tenants.test.ts`.

### DP-10. "El Templo" en otros gimnasios (resuelve el reemplazo por el nombre)

- **Qué se hace:** los textos originales en código llevan la marca `{gimnasio}` donde D-11 dice "El Templo"
  (tres lugares: "Es su primera vez en {gimnasio}.", "aniversario en {gimnasio}.", "primer mes en {gimnasio}.").
  Al servir, `{gimnasio}` se reemplaza por `tenants.name` del gimnasio (en El Templo, "El Templo"). Lo mismo
  vale para el dato "🎉 1 año en El Templo".
- La pantalla de gerencia muestra y edita el texto ya reemplazado. Lo que se guarda es lo que la persona
  escribió (con el nombre literal). Si escribe `{gimnasio}`, también se reemplaza.
- Si el gimnasio no tuviera nombre (no puede pasar: la columna es NOT NULL), se usa "el gimnasio".
- Editan owner y admin (D-13). Leer la pantalla también es solo owner y admin: los demás reciben los textos
  dentro de la lista de la clase.
- Un cambio se ve en la próxima apertura del diálogo: los textos se leen en cada pedido, sin caché.

### DP-11. La pantalla de gerencia

- Página nueva `/configuracion/accionables`, ítem "Accionables del profe" en el grupo "Configuración" del menú,
  roles admin y owner. Una tarjeta por grupo, en el orden de D-02, con la línea de contexto, las tres viñetas
  (comienzo en negrita + resto), "Guardar" y "Volver al texto original" (con confirmación; activo solo si el
  texto está editado).
- **Alternativa:** sumarla a "Reglas de precio" o a "Comunicaciones". No tienen que ver con la clase.

### DP-12. Cómo se dibuja una viñeta

- `<strong>comienzo</strong>, resto`, igual que el sketch 053. Por eso el comienzo y el resto se guardan por
  separado y la coma la pone el dibujo. Los dos son obligatorios para no romper el formato fijo de D-11.

## Preferencia "Ocultar viñetas" (D-18)

### DP-13. Dónde se guarda (resuelve la opción de PATTERNS)

- **Qué se hace:** columna `users.accionables_hide_bullets` (boolean, NOT NULL, default false), migración
  **0375** escrita a mano (revisión 1, `git fetch` del 2026-12-03 a la noche: `origin/master` y `origin/staging`
  ya tienen la `0374_encuentro_avisos_y_borradores.sql` del hotfix de avisos, que esta rama no tiene; el
  ejecutor vuelve a mirar antes de crear el archivo). `GET /api/auth/me` suma
  `accionablesHideBullets`, y `PUT /api/admin/attendance/accionables/preference` con `{ "hideBullets": true }`
  la cambia. El usuario sale siempre del token, nunca del cuerpo. Lo puede usar todo el staff que abre el
  diálogo.
- **Alternativas:** una clave por usuario en `tenant_settings` (mezcla datos de una persona en los ajustes del
  gimnasio) o `localStorage` (no sigue entre el celular y la compu, D-18 lo descarta).
- **Rutas nuevas bajo `/api/admin/attendance/accionables`:** ese prefijo no está entre los del gate ISO-03, así
  que no pide casos de aislamiento extra. Son 4 rutas nuevas en el manifiesto (`ENTRADAS_BASELINE` de 634 a 638).

## Lo que muestra cada grupo hoy

### DP-14. "Nuevo" antes de la 222.1 (resuelve qué muestra la fila)

- La fila muestra `día 9 · 3.ª clase`, sin "· El comienzo N de 7". La viñeta del texto sigue nombrando
  "El comienzo" tal como la aprobó Franco (D-12). Si la 222 sale antes, gerencia la puede cambiar desde la
  pantalla nueva.

### DP-15. Etiquetas que se sacan y campos de la API

- El diálogo deja de mostrar la antigüedad, la línea de 🎂/🎉, los chips del registro del día y "PRUEBA"
  (D-14). **La API no borra ningún campo** (`seniority`, `birthdayLabel`, `anniversaryLabel`, `checkIn`):
  hay tests que los afirman y sacarlos no aporta. `CheckInChips.vue` se queda: lo usa `RegistrosDelDiaCard.vue`.
- `MemberTags.vue` solo se usa en este diálogo (verificado), así que pierde la antigüedad sin afectar otras
  pantallas (D-16). La asistencia se oculta para quien está en el grupo "Nuevo" (D-15), con una prop nueva
  `hideSegment`.

### DP-16. Deuda de tenancy en `getSlotAttendance`

- Las dos consultas principales (reservas y asistencias de la clase) suman `tenantWhere(schema.bookings, ctx)` y
  `tenantWhere(schema.attendance, ctx)`, como ya hace `getSlotDetail`. Se actualiza el comentario de la función.
  Si `lint:tenant` avisa que una entrada de la allowlist quedó "podrida" por deuda pagada, se borra esa entrada.

## Tests del admin

### DP-17. Los tests del admin se pueden correr

- El admin no tiene vitest, pero sus tests de funciones puras corren con el vitest de la API:
  `cd el-templo-admin && ../el-templo-api/node_modules/.bin/vitest run <archivo> --root . --environment node`
  (probado al planificar con `coach-gift-view.test.ts`: 17 verdes en medio segundo). Requisito: el archivo de
  lógica y su test importan solo con rutas relativas (sin el alias `src/`). Los tests nuevos del admin se corren
  así y llevan mutaciones, igual que los de la API.

## Fuera de alcance (guardas)

- Sin cambios en las reglas del Aura (D-23): ningún archivo de `el-templo-api/src/modules/aura/` cambia.
- Sin código de la app (D-24): ningún archivo de `el-templo-app/` cambia.
- Sin registrar lesiones (D-08): la única migración es la 0375 (la preferencia) y no hay preguntas nuevas en el
  registro del día.
- Los aniversarios siguen saliendo de `createdAt` (D-10).

## Revisión 1 (hallazgos del verificador)

1. **DP-5 (bloqueo, resuelto por Franco, opción A).** Plan 01, tarea 2: nueva función pura `firstStartDateOf`
   (la menor entre primera paga y primera Wellhub) con tests unit del caso mixto ("Wellhub hace un año + primera
   paga hoy → no es nuevo" y el caso al revés) y la mutación 9. Plan 04, tarea 1: `facts.ts` la usa en vez de
   comparar por su cuenta (criterio con `grep`). Plan 04, tarea 2: el caso G pasa a "Wellhub hace un año + paga
   desde hoy" y se suma G2 (mixto al revés). Contrato en `222-EJECUTORES.md`. "Para mirar primero" 1 marcado
   como aprobado.
2. **Plan 07, reutilización de la fila.** Tarea 1: se elige el pseudo-bloque `espera` dentro del mismo `v-for`
   (`todayDisplayBlocks` + `blockStyleKey`, que lo dibuja gris como "El resto"), solo en `SlotDetailDialog.vue`.
   Se descarta `SlotMemberRow.vue` (habría que pasarle unas 12 cosas del diálogo como props y eventos).
   Criterios nuevos: `quickCheckIn(member)`, `confirmRemoveCheckIn(member)` y `<AttendanceGiftAction` aparecen 1
   sola vez, `attendanceRows` = 0 y no existe `SlotMemberRow.vue`.
3. **Plan 01, textos de D-11.** Tarea 1: bloque `<default_texts>` con los 5 grupos pegados tal cual de D-11
   (comprobado con `diff` contra el CONTEXT), la orden de no cambiar una coma y las tres posiciones de
   `{gimnasio}` (DP-10 no cambia). Se suman el test de idempotencia de `normalizeAccionableText` sobre los 5
   defaults (crudos y resueltos con "El Templo") y un segundo `verify` que busca 10 frases literales en
   `texts.ts` (`FRASES-OK`).
4. **Plan 07, lista de espera sin ocultar la asistencia de los nuevos.** No sale gratis con el pseudo-bloque:
   queda como comportamiento conocido en la tarea 1 y en `must_haves`, se anota en el SUMMARY y pasa a "Para
   mirar primero" 5 (que el plan 08 lleva a "Para decidir" de `222-UAT.md`; DP-5 sale de esa lista).
5. **Plan 04, mutación de `tenantWhere`.** Tarea 2: la mutación 3 se corre SOLA (un archivo, primer plano, sin
   otra mutación ni otro vitest); las demás (1, 2 y la nueva 4 de DP-5) van juntas en la corrida A. Regla
   general sumada en `222-EJECUTORES.md`.
6. **Tests locales.** `222-EJECUTORES.md`: como mucho un archivo de integración por tarea, nunca `pnpm test`, y
   si la base de test local falla se anota "queda para CI" y se sigue. Plan 02: ISO-01 y 0190-0191 pasan a CI con
   chequeo por `grep` del manifiesto. Plan 03: ISO-01 a CI con chequeo por `grep`. Plan 05, tarea 3: las
   regresiones `check-ins-roster` y `roster-tag` pasan a CI. Planes 02 a 05: la salida "queda para CI" cubre
   también la base de test caída.
7. **Atribución.** `222-EJECUTORES.md` ya decía `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin
   cambios.
8. **Plan 03, `verify`.** La migración pasa a **0375**: `git fetch` mostró que `origin/master` y `origin/staging`
   ya tienen la `0374_encuentro_avisos_y_borradores.sql` (renumerado también en `222-EJECUTORES.md`, DP-13 y
   `222-PATTERNS.md`). Tarea 1: el `verify` comprueba que hay un solo `0375_*`, el `ADD COLUMN` completo con
   `AFTER` y que no hay `;` en comentarios, y corre el test de la migración (antes no se corría). Tarea 2: el
   `grep` de `accionablesHideBullets` ya no cuenta comentarios, e ISO-01 se reemplaza por el chequeo del
   manifiesto (punto 6).

- **Post-verificación (orquestador, 2026-12-03):** la rama se adelantó a `origin/master` `d5135e385` (trae la 0374 del hotfix de avisos). `ENTRADAS_BASELINE` de master es 634, así que los planes 02 y 03 pasan a 634 → 637 → 638 (antes 629 → 632 → 633). El plan 03 suma el mismo resguardo que el 02 (si el número cambió, sumar 1 al que haya). ROADMAP: la línea del plan 03 dice 0375.
- **Durante la ejecución (2026-12-03):** entró a master la `0375_vaciar_fechas_nacimiento_imposibles`. La migración de la fase quedó como **0376** (plan 03). La rama se rebasó sobre `origin/master` `afbc48853`.
