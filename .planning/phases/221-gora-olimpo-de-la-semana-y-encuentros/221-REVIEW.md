---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
reviewed: 2026-12-01T20:26:00Z
depth: deep
scope: "git diff 6a0da2c9c..ca9a2cfb0 -- el-templo-api el-templo-admin (planes 02 a 13)"
files_reviewed: 33
files_reviewed_list:
  - el-templo-api/src/modules/aura/olimpo-tables.ts
  - el-templo-api/src/modules/aura/olimpo-week.ts
  - el-templo-api/src/modules/aura/olimpo-rank.ts
  - el-templo-api/src/modules/aura/olimpo-totals.ts
  - el-templo-api/src/modules/aura/olimpo-service.ts
  - el-templo-api/src/modules/aura/olimpo-routes.ts
  - el-templo-api/src/modules/aura/olimpo-schemas.ts
  - el-templo-api/src/modules/aura/olimpo-push.ts
  - el-templo-api/src/modules/aura/ledger-references.ts
  - el-templo-api/src/modules/aura/earned.ts
  - el-templo-api/src/modules/aura/module.ts
  - el-templo-api/src/modules/aura/movement-labels.ts
  - el-templo-api/src/modules/attendance/service.ts
  - el-templo-api/src/modules/scheduling/community-service.ts
  - el-templo-api/src/modules/encuentros/rules.ts
  - el-templo-api/src/modules/encuentros/queries.ts
  - el-templo-api/src/modules/encuentros/member-read-service.ts
  - el-templo-api/src/modules/encuentros/member-routes.ts
  - el-templo-api/src/modules/encuentros/signup-service.ts
  - el-templo-api/src/modules/encuentros/admin-service.ts
  - el-templo-api/src/modules/encuentros/admin-routes.ts
  - el-templo-api/src/modules/encuentros/push.ts
  - el-templo-api/src/modules/encuentros/agora-seen.ts
  - el-templo-api/src/modules/encuentros/agora-past.ts
  - el-templo-api/src/modules/encuentros/attendees.ts
  - el-templo-api/src/modules/encuentros/schemas.ts
  - el-templo-api/src/modules/notifications/types.ts
  - el-templo-api/src/modules/shared/rate-limits.ts
  - el-templo-api/src/jobs/notification-cron.ts
  - el-templo-api/src/db/migrations/0368_aura_transactions_tenant_created_index.sql
  - el-templo-api/src/db/migrations/0369_encuentros_country.sql
  - el-templo-api/src/db/migrations/0370_member_profiles_agora_seen.sql
  - el-templo-admin/src/utils/encuentro-wizard.ts
findings:
  critical: 1
  warning: 6
  info: 10
  total: 17
status: issues_found
---

# Fase 221: revisión de código (API y panel, planes 02 a 13)

**Revisado:** 2026-12-01 · **Profundidad:** deep · **Commit revisado:** `ca9a2cfb0` (solo código commiteado) · **Estado:** hay hallazgos

## Resumen

1. El Olimpo y las lecturas de encuentros del alumno están bien cerrados: no encontré ningún camino por el que un alumno reciba datos de quien no debe ver, ni cruce de gimnasios, ni cruce de países entre alumnos.
2. El hallazgo grave está en el panel: un usuario con rol `admin` que no es dueño lee (con nombre y apellido de los anotados), edita, cancela y suma fechas a encuentros del otro país. Viene de la 219, pero esta fase fijó "solo para tu país" únicamente en el alta.
3. El aviso del lunes no tiene llave de lanzamiento ni tope de destinatarios: sale el primer lunes con la API desplegada, también a quien tiene la app vieja, y con empates grandes puede llegarle a cientos.

Cantidad: 1 CRÍTICO, 1 ALTO, 5 MEDIOS, 10 BAJOS.

Cómo leer cada hallazgo: **Verificado** = lo seguí en el código. **Sospecha** = no lo pude confirmar leyendo (depende de datos de producción, de la app o de configuración).

---

## CRÍTICO

### CR-01 · CRÍTICO · Un `admin` que no es dueño lee y escribe encuentros del otro país

**Archivos:**
- `el-templo-api/src/modules/encuentros/admin-service.ts:188-198` (`visibleToScope`: `if (scope.enforced === null) return true`)
- `el-templo-api/src/modules/encuentros/admin-service.ts:513` (`updateEncuentro`), `:826` (`cancelEncuentro`), `:874` (`addDates`): ninguna recibe el alcance de quien pide
- `el-templo-api/src/modules/encuentros/admin-routes.ts:158-214` (las tres rutas de escritura solo miran el rol)
- `el-templo-api/src/modules/encuentros/admin-service.ts:952` (`listAdminAttendees` devuelve `userId`, nombre, apellido completo y sede)

**Qué pasa (verificado):** para los roles sin recorte por sede (`owner` y `admin`), `visibleToScope` devuelve `true` sin mirar el país. Y editar, cancelar y sumar fechas no reciben `scope`: alcanza con tener rol `admin`. El resto del sistema trata a `admin` como un rol de un solo país (`users.country`, regla 3 de `canAccessBranch`, lista de sedes filtrada por país), y esta misma fase escribió la regla "quien no es dueño solo crea para su propio país" (`resolveEncuentroCountry`, DP-11), pero la aplicó solo en `createGroup`.

**Escenario:** `admin` con `users.country = 'AR'`.
- `GET /api/admin/encuentros?from=…&to=…` → le llegan los encuentros de España.
- `GET /api/admin/encuentros/:idDeEspaña/attendees` → nombre, apellido y sede de los alumnos de España anotados, incluidos los ocultos de la comunidad.
- `POST /api/admin/encuentros/:idDeEspaña/cancel` → lo cancela y les llega el aviso de cancelación a los anotados de España.
- `PATCH /:idDeEspaña` (título, fecha, hora, cupo) y `POST /:idDeEspaña/dates` → también pasan. Lo único que se rechaza es mover el lugar a una sede de otro país.

**No es una regresión de esta fase:** antes (`touchesBranches` con `allowed === null`) pasaba igual. Lo marco crítico porque es lectura de datos personales y escritura entre países, y porque ahora hay una columna `country` que lo arregla en pocas líneas. Solo aplica a cuentas `admin` (gerencia), no a alumnos.

**Arreglo propuesto:**
```ts
// admin-service.ts
export function visibleToScope(
  row: { country: string; branchId: number | null },
  scope: { enforced: readonly number[] | null; country: string | null; isOwner: boolean },
): boolean {
  if (scope.isOwner) return true;
  if (scope.enforced === null) {
    // admin: solo su país. Sin país resuelto no ve nada (mismo criterio que canAccessBranch).
    return scope.country !== null && row.country === scope.country;
  }
  if (scope.enforced.length === 0) return false;
  if (row.branchId !== null && scope.enforced.includes(row.branchId)) return true;
  return scope.country !== null && row.country === scope.country;
}
```
Y pasar `request.scope` a `updateEncuentro`, `cancelEncuentro` y `addDates`; después de cargar la fecha, `if (!this.canSee(e, scope)) throw new NotFoundError(...)` (404, igual que el detalle). Usar `isOwner` y no `scope.country` para el dueño: su `?country=` es un filtro de pantalla, no un permiso. Tests: `admin` AR contra encuentro ES en lista, detalle, anotados, PATCH, cancel y dates.

---

## ALTO

### WR-01 · ALTO · El aviso del lunes sale apenas se despliega la API, también a quien no tiene Ágora

**Archivos:** `el-templo-api/src/modules/aura/olimpo-push.ts:190-276`, `el-templo-api/src/jobs/notification-cron.ts:704-716`

**Qué pasa (verificado):** `runOlimpoWeeklyNotice` corre en cada tick para todo gimnasio con `templo-gamification` prendido. La única condición es "lunes entre las 10:00 y las 20:00". No hay fecha de arranque, ni llave de configuración, ni filtro por "ya usó la app nueva". Los destinatarios salen de `olimpoMemberRows`, donde un adulto de Argentina con plan figura por defecto aunque nunca haya respondido el pop-up (219.1 D-03, hasta la fecha de corte).

**Escenario:** la API llega a producción un miércoles; las apps nuevas todavía están en revisión o los alumnos no actualizaron. El lunes siguiente a las 10:00 de Argentina, los alumnos de los puestos 1 a 10 reciben "Llegaste al Olimpo. Terminaste la semana en el puesto 3 entre todas las sedes… Mirá cómo quedó". En la app 1.9.x no existe Ágora: el aviso abre Mi Templo y no hay nada que mirar. Lo mismo si la API se despliega un lunes dentro de la ventana: sale en el primer tick.

**Sospecha (sin confirmar):**
- Qué hace la app 1.9.x cuando el alumno toca ese aviso desde la bandeja: la fila guarda la ruta `/agora?semana=pasada&sedes=todas`, que en esa versión no existe.
- Si la API de staging tiene Firebase configurado. `eltemplo_staging` es un clon de producción con alumnos reales; si además conserva sus `device_tokens`, staging mandaría este aviso a teléfonos reales el primer lunes. Es un riesgo que ya existe para otros avisos automáticos, pero este es nuevo y no depende de que nadie cargue nada.

**Arreglo propuesto (elegir uno):**
- A (recomendado, permanente): avisar solo a quien ya respondió el pop-up de la comunidad (`member_profiles.community_consent_version IS NOT NULL`). Ese dato solo lo escribe la app nueva, así que es prueba de que tiene Ágora, y además deja el aviso solo para quien dio una respuesta explícita. Se agrega como condición al armar `recipients`, no a `olimpoMemberRows` (la tabla no cambia).
- B: una clave en `tenant_settings` con la fecha desde la que se avisa (`olimpo.notice_from`), sin fila = no avisa. Hay que acordarse de cargarla.

---

## MEDIO

### WR-02 · MEDIO · El aviso del lunes no tiene tope de destinatarios

**Archivo:** `el-templo-api/src/modules/aura/olimpo-rank.ts:133-140` (`olimpoTopRanks`), usado en `olimpo-push.ts:222`

**Qué pasa (verificado):** reciben el aviso todos los que comparten un puesto del 1 al 10, sin límite. La tabla se cortó en 10 filas justamente porque los empates son masivos (D-14, "17 terceros"), pero el aviso quedó con la regla anterior.

**Escenario:** semana con feriados. 3 alumnos arriba y 180 empatados con 5 de Aura (una clase) en el puesto 4. Salen 183 avisos "Llegaste al Olimpo… en el puesto 4". Cada uno hace además 2 lecturas y 1 escritura en serie dentro del tick.

**Arreglo propuesto:** decidirlo con Franco. Opción simple: si el grupo empatado que cruza el corte no entra entero en un tope (por ejemplo 30 destinatarios), ese grupo no recibe aviso; los puestos de arriba sí. Dejar el tope como constante junto a `OLIMPO_NOTICE_MAX_RANK`.

### WR-03 · MEDIO · Cada apertura del Olimpo recalcula todo desde el libro, sin caché

**Archivos:** `el-templo-api/src/modules/aura/olimpo-service.ts:130-179` y `:284-434`, `el-templo-api/src/modules/aura/olimpo-totals.ts:55-80`

**Qué pasa (verificado):** cada `GET /olimpo` (y cada cambio de tabla, sede o semana en la pantalla) hace: suma de la semana de TODO el gimnasio (los dos países), y después `olimpoMemberRows` con un `IN (…)` de todos los que sumaron más de 0, de cualquier país, con dos `LEFT JOIN` y un `EXISTS` de suscripción por alumno. Con unos 2.000 alumnos activos son miles de filas por pedido. El tope por usuario es 40 por minuto. "Semana pasada" da siempre la misma suma y también se recalcula.

**Escenario:** aviso de un encuentro a todo el país o el aviso del lunes → cientos de alumnos abren Ágora en pocos minutos → cientos de recorridos de la semana entera más la lectura de visibilidad de todos.

**Arreglo propuesto:** guardar en memoria solo la suma (`weeklyAuraTotals`), que no tiene datos de visibilidad: 30 a 60 segundos para "esta" y varios minutos para "pasada", por gimnasio, tabla y ventana. La lectura de visibilidad (`olimpoMemberRows`) se deja siempre en vivo para que ocultarse tenga efecto inmediato. Con la tabla mensual (D-29) el recorrido se multiplica por cuatro: conviene hacerlo antes.

### WR-04 · MEDIO · Migración 0368: índice sobre el libro de Aura sin protección contra bloqueos y sin medir

**Archivo:** `el-templo-api/src/db/migrations/0368_aura_transactions_tenant_created_index.sql:12`

**Qué pasa:** `CREATE INDEX` a secas. En InnoDB se construye en línea y deja escribir, pero necesita un candado de metadatos al empezar y al terminar. Si en ese momento hay una transacción larga abierta sobre `aura_transactions`, el `CREATE INDEX` espera y todo lo que llega después a esa tabla (cada acreditación de Aura de un check-in) queda en cola detrás, sin límite de tiempo razonable (`lock_wait_timeout` por defecto es un año). El propio archivo dice que no se midió.

**Sospecha (sin confirmar):** tamaño real de `eltemplo.aura_transactions` y cuánto tarda. Con cientos de miles de filas deberían ser segundos.

**Arreglo propuesto:**
```sql
SET SESSION lock_wait_timeout = 15;
CREATE INDEX `idx_aura_transactions_tenant_created` ON `aura_transactions` (`tenant_id`, `created_at`) ALGORITHM=INPLACE, LOCK=NONE;
```
Así falla rápido (y el deploy hace rollback) en vez de frenar los check-ins. Antes de mergear a master, medir en `eltemplo_staging` (es un clon): `SELECT COUNT(*)` y el tiempo del `CREATE INDEX`. Desplegar fuera del horario de clases.

### WR-05 · MEDIO · Sin fecha de corte cargada, el Olimpo muestra por defecto a todo adulto de Argentina, para siempre

**Archivos:** `el-templo-api/src/modules/scheduling/community-service.ts:306-385` (`olimpoMemberRows`), regla en `community-visibility.ts:144-153` y `:186-214`

**Qué pasa (verificado):** no es un defecto del diff, es una dependencia que esta fase vuelve visible. El Olimpo es la primera pantalla que usa `inOlimpo`. Un adulto de Argentina con plan que nunca respondió el pop-up figura (nombre, inicial, foto propia aprobada y Aura de la semana) mientras no exista o no haya llegado `community.consent_cutoff` en `tenant_settings`. Si esa fila falta o tiene un valor inválido, el código lo toma como "sin corte" y nunca oculta a nadie. Ninguna migración la crea.

**Escenario:** se abre el Olimpo y nadie carga la fecha de corte → pasados los 30 días de 219.1 D-11, quienes nunca vieron el pop-up (app vieja) siguen saliendo en una tabla pública.

**Arreglo propuesto:** dejar en el plan de lanzamiento, como paso con fecha, la carga de `community.consent_cutoff`, y sumar un chequeo automático (por ejemplo en el resumen diario o un test de humo) que avise si el gimnasio tiene `templo-gamification` prendido y no tiene esa fila. Es coherente con lo decidido en 219.1 D-03; solo falta que no dependa de la memoria de nadie.

### WR-06 · MEDIO · `admin_sede`: el país sale de su sede personal y pasa a ver nombre y apellido de anotados de todo el país

**Archivos:** `el-templo-api/src/modules/encuentros/admin-service.ts:188-198` y `:215-223`; el país viene de `shared/country-scope.ts` (`resolveBranchCountry` sobre `users.branch_id`)

**Qué pasa (verificado):**
1. Con al menos una sede asignada, un `admin_sede` ve todos los encuentros de su país y, en `/attendees`, nombre, apellido y sede de todos los anotados (antes: solo los encuentros que convocaban sus sedes). Es DP-12, aceptado en el plan 07 como consecuencia de D-22. Lo dejo acá para que Franco lo confirme a conciencia: es una ampliación de lectura de datos personales.
2. El país con el que se compara es el de su sede PERSONAL (`users.branch_id`), no el de las sedes que administra (`user_branches`).

**Escenario del punto 2:** `admin_sede` con `users.branch_id` en una sede de Argentina y `user_branches` con una sede de España → ve todos los encuentros de Argentina con sus anotados y, de España, solo los que tienen de lugar su sede.

**Qué está bien:** sin sedes asignadas no ve nada (se resuelve antes de mirar el país) y sigue sin poder escribir.

**Arreglo propuesto:** para los roles con recorte por sede, calcular el país desde las sedes asignadas (países de `scope.branchIds`) en vez de `scope.country`. Si Franco no quiere que vea los anotados de otras sedes, devolver en `/attendees` solo los de sus sedes cuando el lugar no es una de ellas.

---

## BAJO

### IN-01 · BAJO · El desempate "entra primero quien llegó antes" usa el último movimiento, no el momento en que llegó a esa Aura

**Archivo:** `el-templo-api/src/modules/aura/olimpo-totals.ts:65-68`, `olimpo-rank.ts:63-71`
**Qué pasa (verificado):** `lastAt` es `MAX(created_at)` de todos los movimientos contados, también los que restan. **Escenario:** Ana llega a 10 el lunes; el viernes recibe un regalo de 2 y se lo anulan (sigue en 10, `lastAt` = viernes). Beto llega a 10 el miércoles. Si solo entra uno en la fila 10, entra Beto. **Arreglo:** aceptarlo y decirlo así en el texto, o calcular el instante en que la suma acumulada alcanzó el total final.

### IN-02 · BAJO · `lastInitial` puede salir como cadena vacía en el Olimpo

**Archivo:** `el-templo-api/src/modules/scheduling/community-service.ts:381`
**Qué pasa (verificado):** `LEFT(last_name, 1)` de un apellido vacío da `""`. En "quiénes van" se normaliza (`row.lastInitial || null`, `attendees.ts:136`); acá no. **Escenario:** alumno sin apellido cargado → la app puede dibujar "Juan .". **Arreglo:** `lastInitial: row.lastInitial || null`.

### IN-03 · BAJO · Una asistencia anulada no resta en el Olimpo si el alumno ya canjeó ese Aura

**Archivo:** `el-templo-api/src/modules/attendance/service.ts:1432-1458`
**Qué pasa (verificado):** la reversa usa `AuraService.spend`, que lanza `InsufficientBalanceError` si el saldo no alcanza; el error se registra y no queda fila en el libro. El filtro del Olimpo no tiene nada que restar. **Escenario:** asistencia de 5, el alumno canjea su saldo, se anula la asistencia → sigue contando 5 esa semana. Código anterior a la fase, pero D-04 depende de él. **Arreglo:** escribir la reversa con un movimiento negativo que no exija saldo (como hace la baja de un encuentro).

### IN-04 · BAJO · Un encuentro publicado entre la carga de la lista y el "visto" nunca figura como nuevo

**Archivo:** `el-templo-api/src/modules/encuentros/agora-seen.ts:47-59`
**Qué pasa (verificado):** `POST /seen` guarda la hora del servidor al recibirlo, no la de la lista que el alumno vio. **Escenario:** `GET /upcoming` a las 10:00:00, gerencia publica a las 10:00:02, `POST /seen` a las 10:00:03 → ese encuentro queda como visto sin haberse mostrado. Ventana de segundos. **Arreglo:** que `/upcoming` devuelva un `asOf` y `/seen` lo reciba (acotado a "no futuro").

### IN-05 · BAJO · Tres listas cortan con `LIMIT` antes de filtrar en JS

**Archivos:** `agora-past.ts:105-114` (15 candidatos, entran los de hoy y mañana que todavía no empezaron), `agora-seen.ts:121-130` (30, entran los ya empezados de ayer y hoy), `member-read-service.ts:313-322` (60, entran cancelados y los que el alumno no puede anotarse)
**Qué pasa (verificado):** si los descartados llenan el cupo, la lista sale corta o vacía. **Escenario:** 15 fechas de hoy y mañana sin empezar en el país → "pasados" vacío aunque haya pasados. Poco probable con el volumen actual. **Arreglo:** en pasados, techo `<= hoy` en la zona más adelantada y filtro de estado en SQL; o subir los candidatos.

### IN-06 · BAJO · `POST /seen` comparte el tope por IP de "Asisto" (30 por minuto)

**Archivo:** `el-templo-api/src/modules/encuentros/member-routes.ts:99-109`
**Qué pasa (verificado):** usa `RATE_LIMITS.encuentroAttend`. **Escenario:** una clase entera abre Ágora desde el Wi-Fi de la sede (o detrás del mismo NAT del operador) → a partir del pedido 31 del minuto responde 429 y a esos alumnos no se les apaga el punto hasta la próxima entrada. **Arreglo:** usar los topes de `attendees` (120 por IP), como `/upcoming`.

### IN-07 · BAJO · Anotarse a encuentros futuros suma al Olimpo de esta semana y la baja resta recién cuando ocurre

**Archivo:** `el-templo-api/src/modules/aura/olimpo-tables.ts:51-60`, `encuentros/signup-service.ts:76-97`
**Qué pasa (verificado el alta; la baja hasta el inicio no la seguí línea por línea):** el Aura de "Asisto" se acredita al tocar el botón. **Escenario:** domingo 23:50, un alumno toca "Asisto" en 3 encuentros de 5 de Aura (+15), cierra la semana arriba y recibe el aviso; el lunes se da de baja. La resta cae en la semana nueva y el total nunca se muestra bajo 0. Es consecuencia directa de D-01 y D-04. **Arreglo:** decisión de Franco: dejarlo, o contar el Aura del encuentro en la semana en que el encuentro ocurre.

### IN-08 · BAJO · Detalles del alta en el panel

- `admin-service.ts:1220-1265`: `listReservableSchedules` le muestra a un `admin` no dueño horarios de sedes del otro país; al elegir uno, el alta responde 403. **Arreglo:** filtrar por `scope.country` cuando no es dueño.
- `db/schema/encuentros.ts` (columna `country` con `.default("AR")`): un `INSERT` futuro que olvide el país compila y guarda Argentina en silencio. Hoy los dos que existen (`createGroup` y `addDates`) lo ponen. **Arreglo:** cuando el milestone esté en producción, sacar el default del schema Drizzle (dejarlo en la base) para que el compilador lo exija.
- `el-templo-admin/src/utils/encuentro-wizard.ts` (`toCreateBody`): si la lista de sedes no cargó, "En otro lugar" viaja sin país y la API usa el del dueño sin avisar. **Arreglo:** bloquear publicar si `encuentroCountryOf` da `null`.

### IN-09 · BAJO · Detalles del aviso del lunes

- `olimpo-push.ts:72`: la ruta dice `sedes=todas`; el parámetro de la API es `sede`. La app todavía no está hecha: revisar que el plan de la app lea ese nombre. **Sospecha, sin confirmar.**
- `olimpo-push.ts:116-134` y `:222-224`: solo se recorren las zonas de sedes activas y presenciales. Un alumno cuya sede es virtual o inactiva y tiene otra zona nunca recibe el aviso, aunque figure en la tabla.

### IN-10 · BAJO · `/upcoming` lee todos los anotados de hasta 30 encuentros para mostrar 6 caras de cada uno

**Archivo:** `el-templo-api/src/modules/encuentros/attendees.ts:75-148` (`loadEncuentroGoersByIds`), llamado desde `member-read-service.ts:853-880`
**Qué pasa (verificado):** la cantidad de consultas es fija, pero la de filas crece con los anotados (el filtro de visibilidad se hace en JS). También se leen todas las fechas de cada grupo, pasadas incluidas. **Escenario:** 10 encuentros con 200 anotados cada uno → 2.000 filas con dos joins por cada apertura de Ágora. Los reservables piden su lista a Reservas de a uno. **Arreglo:** por ahora nada; si un encuentro pasa de unos cientos de anotados, guardar las caras por encuentro unos segundos.

---

## Áreas revisadas sin hallazgos

- **Olimpo, acceso y orden de comprobaciones:** primero se lee solo a quien mira y se decide; con `canSee: false` la respuesta no trae filas, tablas, sedes ni semanas. Bien.
- **Olimpo, parámetros del cliente:** `tabla` y `semana` son listas cerradas en el schema; `sede` se valida contra las sedes que el servidor armó para ese alumno (su país, activas, presenciales, su gimnasio, y solo la suya si el plan no es de todas las sedes). Otra sede, otro país u otro gimnasio dan 403. Ningún id de usuario entra ni sale; el schema de respuesta es estricto.
- **Olimpo, quién figura:** la intersección con `olimpoMemberRows` deja afuera oculto general, oculto del Olimpo, menor, sin plan, "No acepto", oculto por el corte, equipo, cuenta borrada y otro país. La fila propia (`me`) se calcula solo para quien pide. Fotos: solo de las filas mostradas, por la función compartida de la comunidad.
- **Qué Aura cuenta:** lista cerrada correcta; la reversa de asistencia entra por su par explícito; regalo anulado, punto de quien regala y su retiro, y baja de encuentro comparten tipo con el alta. "Aura recibida" toma solo `aura_gift` y `aura_gift_void`.
- **Semana y zona horaria:** lunes 00:00 local incluido, lunes siguiente excluido, calculado por fecha de calendario; correcto también en las semanas de cambio de hora de Madrid.
- **Puestos:** empates, numeración que salta (1, 1, 3), corte en 10, línea "y N más", totales en 0 o negativos y puesto propio fuera del corte. Bien.
- **Reclamo del aviso del lunes:** `UPDATE` con la condición en el `WHERE` sobre una fila con clave única; dos procesos o un reinicio dan a lo sumo un envío, y es correcto con `affectedRows` de mysql2.
- **Encuentros del alumno:** próximos, pasados, conteo de nuevos, detalle, "quiénes van" y anotarse filtran por el país de quien mira; las caras filtran además por país del anotado; el reservable pasa por `assertSlotScope`. Los avisos de publicación y último llamado van solo al país del encuentro.
- **Aislamiento entre gimnasios:** todas las consultas nuevas llevan `tenantWhere` en el `WHERE` y en cada `JOIN`; las dos exenciones `tenant-safe` de `olimpo-tables.ts` son fragmentos de `WHERE` que `weeklyAuraTotalsQuery` combina con `tenantWhere`. Las cinco rutas nuevas están en el manifiesto con la categoría correcta.
- **Migraciones 0369 y 0370:** correctas y repetibles con el runner (tolera "Duplicate column"). El relleno de 0369 no toca filas en producción: la tabla `encuentros` nace en este mismo milestone (0364). Staging y producción son bases distintas del mismo MySQL, así que nada de esto alcanza a la API vieja; entre "migrar" y "reiniciar" el código viejo no usa ninguna de las tres cosas. El comentario de 0369 que dice que el código de producción todavía escribe `scope_branch_ids` no es cierto hoy, y no hace daño.
- **Robustez:** sin `any`, sin `console.log`, errores con `catch (err: unknown)`; schemas de entrada cerrados.

## Qué no revisé

- Tests (`el-templo-api/test/**`, `__tests__` del panel): no los leí ni los corrí, por pedido. Tampoco typecheck ni lint.
- La app de alumnos (`el-templo-app`): fuera del alcance; por eso quedan como sospecha la ruta del aviso y lo que hace la app vieja.
- Datos reales: tamaño de `aura_transactions`, plan de ejecución real de la suma semanal, cuántos `admin` no dueños hay por país, si staging tiene Firebase y tokens.
- Código que no cambió en el rango pero del que depende la privacidad: `pickCommunityPhotos` (lo di por bueno), `getSlotAttendees` más allá del control de país, el flujo completo de anotarse y baja (solo el control de país), y el módulo de notificaciones más allá de `queueAdHocNotification`.
- Componentes Vue del panel más allá del diff del asistente (`EncuentroWizard.vue`, `WizardStepQuienes.vue`, `WizardStepAvisos.vue`) y `encuentros-copy.ts`.
- Cambios sin commitear que aparecieron durante la revisión en `olimpo-push.ts`, `olimpo-schemas.ts` y `olimpo-service.ts` (tabla mensual, D-29).
- El archivo `.claude/skills/` del repo: no cargué los skills; apliqué las reglas de `CLAUDE.md` y las de migraciones que figuran en los propios archivos.

---

_Revisado: 2026-12-01T20:26:00Z_
_Revisor: Claude (gsd-code-reviewer)_
_Profundidad: deep_
