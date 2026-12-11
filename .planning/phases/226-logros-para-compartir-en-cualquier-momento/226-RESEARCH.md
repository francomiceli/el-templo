# Fase 226: Logros para compartir en cualquier momento («Mis hazañas») - Research

**Researched:** 2026-12-11
**Domain:** cuatro medallitas (monedas) calculadas en el servidor, guardado de los podios del Olimpo, pieza `achievement` de la función de compartir (API Fastify + Drizzle + MySQL, app Quasar/Vue 3, lienzo 1080x1920)
**Confidence:** HIGH en el modelo de piezas, el Olimpo, los gates de tenancy y el flujo de la app (leído en el código); MEDIUM en el dibujo de la moneda en el lienzo (SVG rasterizado: solo se confirma en teléfono) y en el costo por apertura del proveedor de aviso (no medido)

Marcas: **[VERIFICADO: archivo:línea]** = leído en este worktree (`/home/franco/projects/et-compartir-logros`, rama `feat/compartir-logros`, `HEAD d4db0f7c5`, tras `git fetch`). **[DATO DE PROD]** = medido por el orquestador el 2026-12-11 (no se volvió a medir). **[SUPUESTO]** = no comprobado; está en el Assumptions Log. No se corrió nada contra producción ni tests de integración, no se instaló nada.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
(Copiado de `226-CONTEXT.md`, decisiones de Franco del 2026-12-11.)

- **D-01:** son cuatro, en este orden de izquierda a derecha: **antigüedad, sesiones, actividades especiales, podio**. La antigüedad es la primera que se lee.
- **D-02:** la medallita de Aura NO existe. El Aura sigue en su ficha dorada, sin escalones.
- **D-03:** fuera del estreno, porque el dato no alcanza: racha, programas (0), El comienzo (0), Conquer (0), Desafío de la Barra (1) y nivel (no hay historial).
- **D-04 Antigüedad:** muestra el tiempo («2 años»). Escalones: los mismos del sello y del aviso de aniversario que ya existen: 3 meses, 6 meses, 1 año y después cada año. Sale de la fecha de ingreso (`users.created_at`).
- **D-05 Sesiones:** muestra el escalón alcanzado («100»). Escalones: **25, 50, 100, 150, 200**. Se cuenta lo registrado (días distintos con sesión, desde mayo de 2026); no se estima lo anterior. Al tocar la medallita se aclara «desde mayo de 2026».
- **D-06 Actividades especiales:** muestra las veces («x3»). Cuenta una por cada asistencia a una actividad marcada como especial en la grilla (`activities.is_special`), desde mayo de 2026.
- **D-07 Podio:** muestra las veces («x4»). Cuenta los podios (los 3 primeros de la sede) de Aura **sumada**, de la **semana** y del **mes**. El podio de Aura recibida no cuenta.
- **D-08:** hay que **guardar** los puestos del Olimpo semanales y mensuales al cerrar cada período. Los podios pasados **no se recalculan**: se cuenta desde el estreno y todos arrancan en «x0».
- **D-09:** las cuatro medallitas se ven **siempre**. La que no se ganó va medio en gris con «x0» (o sin escalón), «así dan ganas de tenerla», y al tocarla dice qué falta (ejemplo: «te faltan 20 sesiones»).
- **D-10:** el día del estreno cada alumno ve lo que ya ganó en antigüedad, sesiones y actividades especiales (todo se calcula con datos guardados). Solo el podio arranca en cero (D-08).
- **D-11:** un alumno con años en El Templo puede figurar con pocas sesiones porque el registro empieza en mayo de 2026: se acepta, y su antigüedad real se ve en la primera medallita.
- **D-12:** las medallitas van en la barra de arriba de Mi Templo (`MiTemploHeader`), debajo del nombre.
- **D-13:** las medallitas **reemplazan** el sello de veterano pegado al nombre (la roseta pasa a ser la medallita de antigüedad) y la línea de texto de antigüedad.
- **D-14:** tocar cualquier medallita abre una **pantalla propia con las cuatro** en grande: qué es cada una, cuánto falta para la próxima y el botón «Compartir» en las ganadas.
- **D-15:** la pantalla se llama **«Mis hazañas»**.
- **D-16:** de antigüedad y de sesiones se comparte **solo el escalón actual** (con 110 sesiones se comparte «100 sesiones»).
- **D-17:** cada **podio** es una pieza propia y se puede compartir cada vez que se gana. Las **actividades especiales** se comparten al llegar a **1, 5, 10 y 25**.
- **D-18:** compartir una hazaña suma **+2 de Aura, una sola vez por escalón o por podio**, igual que el resto de las piezas (mecanismo D-22 a D-24 y D-31 de la 223).
- **D-19:** la invitación simple sigue **sin sumar** Aura al compartirla.
- **D-20:** los **menores de 18** ven las medallitas y «Mis hazañas», pero sin botón «Compartir» y sin avisos de pieza.
- **D-21:** al ganar un escalón o un podio nuevo salta un aviso a pantalla completa al abrir la app, con la medallita y «Compartir» (uno por apertura). El día del estreno **nadie** recibe avisos por lo ya ganado: lo descubren en la barra.
- **D-22:** antes de planificar va un sketch (hecho: 059).
- **D-23:** dirección de arte **A · Monedas** (`.planning/sketches/059-mis-hazanas/`): monedas acuñadas tipo dracma, con el número en una contramarca oscura sobre el canto; la no ganada es una moneda gris sin acuñar.
- **D-24:** nombres: **«La Histórica»** (antigüedad), **«La Tenaz»** (sesiones), **«La Aventurera»** (actividades especiales) y **«La Olímpica»** (podio).
- **D-25:** la moneda de «La Histórica» NO lleva el búho del sketch: lleva un símbolo de tiempo (reloj de arena o similar).

### Claude's Discretion
- Color de las monedas: el dorado está reservado al Aura; por defecto bronce y cobre, con el oro solo si no compite con la ficha de Aura.
- Que la pieza de un podio puntual («2.º, podio de la semana») no muestre el total «x4» de la medallita.
- Que la cuarta hazaña no quede bajo el pliegue en «Mis hazañas», si se puede sin achicar las otras.
- Cómo se guarda el puesto del Olimpo (tabla nueva o no), el job que cierra la semana y el mes, y los ids numéricos estables de cada hazaña para `share_pieces.piece_ref`.
- Qué pasa con los empates en el tercer puesto del podio: seguir la regla que ya usa la pantalla del Olimpo.
- La sede del podio es la del alumno al cierre del período.
- Los 367 importados sin fecha real de ingreso (5 activos): se usa la fecha guardada, sin trato especial.
- Texto exacto de «qué falta» en cada medallita y de la aclaración «desde mayo de 2026».
- Qué proveedor de aviso se registra y su prioridad frente al resumen del año (hoy gana el período más largo; un logro vale 0).
- Si el aviso de aniversario existente (push y Aura a los 3, 6 y 12 meses) se toca: por defecto no; la medallita convive con él.

### Deferred Ideas (OUT OF SCOPE)
- Que otros alumnos vean las medallitas de un compañero (perfil en la comunidad, Ágora).
- Medallitas de racha, programas, El comienzo, Conquer, Desafío de la Barra y nivel, cuando haya datos.
- Escalones de Aura (250, 500, 1000, 2000), si alguna vez vuelve una medallita de Aura.
- Recalcular los podios desde mayo de 2026 (se puede, con el libro de Aura): Franco eligió contar desde el estreno.
- Podio de Aura recibida.

### Supuestos sin confirmar por Franco (del CONTEXT)
- El podio cuenta junto semana y mes en un solo número («x4» = 3 semanas + 1 mes).
- La medallita de sesiones sin ganar (menos de 25) se muestra en gris sin número de escalón, con «te faltan N».
- El aviso por un podio nuevo convive con el push del lunes del Olimpo.
</user_constraints>

<phase_requirements>
## Phase Requirements

El ROADMAP dice «Requirements: se definen en el discuss» y no hay IDs formales. D-01 a D-25 hacen de requisitos. IDs de trabajo propuestos para el mapa de tests (el planificador puede renombrarlos):

| ID | Descripción | Qué lo habilita |
|----|-------------|-----------------|
| HZ-01 | Reglas puras de escalones, «qué falta», «es nueva» e ids de `piece_ref` (D-04 a D-06, D-09, D-16, D-17) | §Q3, §Q4 |
| HZ-02 | Guardar los podios de la semana y del mes al cerrar el período, idempotente y sin recalcular lo pasado (D-07, D-08) | §Q1 |
| HZ-03 | Ruta `GET /api/members/share/achievements` con las cuatro medallitas (D-01, D-09, D-10, D-14) | §Q4 |
| HZ-04 | Pieza `achievement` registrada: `validateRef` del servidor, +2 de Aura una vez, menores fuera (D-16 a D-20) | §Q3 |
| HZ-05 | Aviso a pantalla completa de lo recién ganado, nada por lo ganado antes del estreno (D-21) | §Q5 |
| HZ-06 | Barra de Mi Templo con las monedas, sin sello ni línea de antigüedad (D-12, D-13, D-23 a D-25) | §Q6 |
| HZ-07 | Pantalla «Mis hazañas» y la pieza que se comparte con la moneda (D-14, D-15, D-23) | §Q6 |
</phase_requirements>

## Summary

La 223 y la 225 dejaron casi todo el lado del servidor para una pieza nueva: `achievement` ya es un valor de `PIECE_KINDS` (`el-templo-api/src/modules/share/types.ts:7-13`), `share_pieces` guarda una fila por `(alumno, tipo, ref)` y el Aura «una sola vez por pieza» ya se resuelve con `FOR UPDATE` más el UNIQUE del libro (`share/service.ts:316-377`). **Compartir un logro no necesita migración**: alcanza con registrar el tipo, ponerle `SHARE_PIECE_AURA.achievement = 2` y codificar cada escalón o podio como un entero estable. Lo único que obliga a una migración y a una tabla nueva es D-08: los puestos del Olimpo no se guardan en ningún lado (`olimpo-service.ts` los recalcula en cada pedido) y hay que guardarlos al cerrar cada semana y cada mes.

El diseño recomendado es chico y reutiliza lo que ya hay. (1) **Tabla nueva `olimpo_podiums`** (migración **0387**), una fila por alumno y período cerrado entre los 3 primeros de su sede, con índice único `(tenant_id, period_kind, period_start, user_id)` que hace idempotente el guardado. (2) **Un paso más en el tick de 5 minutos** de `notification-cron.ts` (el mismo precedente que el aviso del lunes: no es un job, así que no dispara el gate de crons), que por zona horaria calcula el último período cerrado con **el mismo código de la pantalla** (`olimpoCountryEntries` + `olimpoTopRanks`), lo guarda y deja la marca del período en `tenant_settings`. (3) **Ids de pieza** `ref = familia × 1.000.000 + dato` (antigüedad = meses, sesiones = escalón, especiales = escalón, podio semana = `YYMMDD` del lunes, podio mes = `YYMM`). (4) **Una ruta** `GET /api/members/share/achievements` que devuelve hechos (números, escalón actual, siguiente, refs compartibles, ya-compartido), no textos. (5) **«Es nueva»** sale de una **fecha de estreno guardada por gimnasio** (`tenant_settings`, la fija la primera corrida): un escalón es nuevo solo si el alumno lo cruzó después de esa fecha (`contar antes del estreno < escalón ≤ contar hoy`), sin escribir nada por alumno. (6) En la app, **una sola fuente de la moneda**: un generador puro de SVG (`achievement-coin.ts`) que usa un componente Vue en la barra y en «Mis hazañas» y que el lienzo rasteriza como imagen para la pieza; el número va aparte (HTML en la interfaz, texto de canvas en la pieza), porque una imagen SVG no puede usar las fuentes de la página.

Lo más fácil de pasar por alto: (a) la pantalla del Olimpo ordena **por país** y recorta por sede (`inScope`), y el puesto de «la sede» se calcula sobre ese recorte, no sobre el país; (b) quien está oculto en la comunidad, es menor o no tiene plan en vigor no figura en el Olimpo y por lo tanto **nunca gana podio**; (c) el Aura que se suma por compartir una pieza **no entra** al Olimpo (`manual_adjustment` solo cuenta con referencias de reversa y de gimnasio), así que no hay círculo vicioso; (d) Mi Templo hoy muestra `totalSessions` (filas) y no los días distintos (`totalDaysTrained`): la medallita de sesiones cuenta días distintos (D-05) y puede quedar por debajo del número de Mi Templo en quien tiene dos check-ins el mismo día; (e) hay seis lugares que tocar por la tabla nueva, no cinco (se suma la limpieza de tests).

**Primary recommendation:** tabla `olimpo_podiums` (mig 0387) llenada por un paso del tick de notificaciones con marca por zona en `tenant_settings`; pieza `achievement` registrada en `achievement-piece.ts` con `validateRef` que solo acepta el escalón actual (o un podio propio guardado); ruta `GET /api/members/share/achievements` que alimenta la barra, «Mis hazañas» y el aviso; fecha de estreno en `tenant_settings` para decidir «es nueva»; moneda como SVG puro compartido entre Vue y canvas.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Contar sesiones, actividades especiales, antigüedad, escalón actual y «qué falta» | API / Backend | — | Salen de `completed_sessions`, `attendance`, `users.created_at`; el alumno y el gimnasio salen del token; el cliente no decide qué ganó |
| Guardar los podios al cerrar semana y mes | API / Backend (tick) | Database | Necesita el libro de Aura, la visibilidad de la comunidad y la sede al cierre; corre sin nadie mirando |
| Validar que un `ref` de hazaña es del alumno y cobrar el +2 | API / Backend | — | `validateRef` + `recordShareEvent`; el cliente jamás manda monto (T-223-10) |
| Decidir «es nueva» y qué aviso toca | API (cola de avisos) | Browser (splash) | El servidor elige una pieza por apertura (`resolveSplashPiece`); la app solo la muestra |
| Textos («La Tenaz», «te faltan 20 sesiones», «desde mayo de 2026») | Browser / Client (app) | — | Español de la app, como `year-copy.ts`; el servidor manda números |
| Geometría y colores de la moneda | Browser / Client (app) | — | Una sola fuente en TypeScript puro: componente Vue y lienzo comparten el mismo SVG |
| Dibujar la pieza 1080x1920 | Browser / Client (app) | — | Canvas; la foto y las imágenes nunca viajan (D-13 de la 223) |
| Barra de Mi Templo y pantalla «Mis hazañas» | Browser / Client (app) | API (misma ruta) | Pantalla nueva y cambio en `MiTemploHeader` |

## Standard Stack

### Core (ya instalado, sin cambios)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Fastify + Drizzle ORM + MySQL | los del repo | ruta, tabla nueva, tests de integración | Stack del proyecto (CLAUDE.md) |
| Vue 3 + Quasar + Pinia | los del repo | pantalla, barra, store | Stack del proyecto |
| Canvas 2D propio (`utils/canvas-compose.ts`, `modules/share/compose-piece-card.ts`) | — | dibujar la pieza con la moneda | Ya resuelve fuentes (`ensureFonts`), imágenes (`loadImage`), JPEG y liberación de memoria |
| `node-cron` (ya cableado en `notification-cron.ts`) | el del repo | el tick de 5 minutos donde corre el cierre | Precedente `runOlimpoWeeklyNotice` |
| Vitest (API unit, app) | los del repo | pruebas | ver Validation Architecture |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@fontsource/montserrat` 900 y Geologica | ya instalados (Montserrat 900 desde la 225) | número de la contramarca y textos | `ensureFonts` antes de medir y dibujar |
| `@capacitor/share` vía `runShare`/`sendImage` | ya instalado | menú del teléfono | Cada hazaña se comparte con el flujo de la 223 |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| SVG rasterizado como `Image` para la moneda en el lienzo | `Path2D` + gradientes de canvas | Duplica la geometría (una versión SVG para la interfaz, otra de canvas) y obliga a mantenerlas iguales; el SVG como imagen es una sola fuente |
| Fecha de estreno por gimnasio en `tenant_settings` | Filas «ya presentada» escritas por alumno la primera vez | N escrituras por alumno dentro de un GET, y esconde lo ganado entre el estreno y la primera apertura |
| Paso nuevo en el tick de 5 min | Archivo nuevo en `src/jobs/` | Dispara el gate CON-04 (`JOBS_ESPERADOS`) y un `cron.schedule` más; el precedente del Olimpo ya es un paso del tick |
| Tabla `olimpo_podiums` | Recalcular los podios desde el libro cuando se piden | D-08 lo descarta (se cuenta desde el estreno) y el recálculo no sabría la sede ni la visibilidad de aquel día |

**Installation:** ninguna. No se agrega ninguna dependencia (CLAUDE.md y memoria: nunca instalar sin preguntar).

## Package Legitimacy Audit

No se recomienda ningún paquete externo. **Packages removed due to slopcheck [SLOP] verdict:** ninguno. **Packages flagged as suspicious [SUS]:** ninguno. No hubo que correr slopcheck.

## Q1. Olimpo y podios (D-07, D-08)

### Cómo se calcula hoy [VERIFICADO]

- **Qué es «Aura sumada».** La tabla `semana` y la tabla `mes` usan el mismo `weekFilter()` (`aura/olimpo-tables.ts:86-108`, tablas `:137-157`): lista cerrada `OLIMPO_WEEK_SOURCES` = `attendance`, `training_completion`, `goal_plan_completion`, `extra_block`, `stretch`, `encuentro`, `social`, `program_week_completion` (`:70-79`), **más** la reversa de asistencia (`manual_adjustment` + `ATTENDANCE_REVERSAL_REFERENCE`) **más** el Aura del gimnasio y su anulación (`manual_adjustment` + `GRANT_REFERENCE.grant|void`). Quedan afuera `streak_bonus`, `referral`, `subscription_discount`, el resto de `manual_adjustment`, `program_completion`, `tenure_milestone`, `profile_photo`, `comienzo`. **Consecuencia:** el +2 por compartir una pieza (`manual_adjustment` + `SHARE_REFERENCE`) y el Aura del aniversario no suman al Olimpo: ganar una hazaña o compartirla no mueve el podio.
- **Qué es «Aura recibida».** `receivedFilter()` (`:115-124`): solo `social` con referencia `GIFT_REFERENCE.gift|void`. Es la otra pareja de tablas (`recibida`, `recibida_mes`). D-07 la excluye: el cierre usa solo las tablas `semana` y `mes` (`olimpoTable("semana")`, `olimpoTable("mes")`).
- **Suma por período.** `weeklyAuraTotals` (`olimpo-totals.ts:83-99`) agrupa `aura_transactions` por alumno en `[from, to)` con `tenantWhere`; la sirve el índice `idx_aura_transactions_tenant_created` (mig 0368). Devuelve a todos los que tuvieron movimientos (visibles o no).
- **Quién figura.** `olimpoCountryEntries` (`olimpo-service.ts:170-224`) suma primero, se queda con `aura > 0` y recién ahí cruza con `olimpoMemberRows` (`scheduling/community-service.ts:306-385`): rol `member`, no borrado, sede del país, plan en vigor (`activeMemberExists`), `resolveCommunityVisibility(...).inOlimpo` (mayor de 18, no oculto, consentimiento). Además exige nombre de pila. **Es la única puerta de privacidad.**
- **Regla de empates.** `rankAll` (`olimpo-rank.ts:71-102`): descarta `aura <= 0`, ordena por Aura descendente (desempata `lastAt`, `lastId`, `userId` solo para el **orden**), y los que tienen la misma Aura **comparten puesto** con numeración deportiva (1, 1, 3). `olimpoTopRanks(entries, maxRank)` (`:155-162`) devuelve **todos** los que comparten un puesto `<= maxRank` (propuesta 13 del aviso del lunes: «aunque por un empate no entren en las 10 filas»).
- **Sede de un alumno.** `users.branch_id` (viene en `OlimpoMemberRow.branchId`, `olimpo-service.ts:215-221`). El recorte por sede de la pantalla es `entries.filter(e => e.branchId === Number(scope))` y **el puesto se vuelve a calcular sobre ese recorte** (`rankOlimpo(inScope, ...)`, `:437-449`). El Olimpo es por país; «la sede» es un recorte con puestos propios.
- **Semana y mes.** `olimpoPeriodWindow(kind, tz, now, key)` (`olimpo-period.ts:66-81`): semana lunes 00:00 a lunes 00:00 (`olimpo-week.ts:30-44`, `giftWeekRange(today).start` es el lunes), mes calendario día 1 a día 1 (`olimpoMonthWindow`, `:48-64`). La clave `pasada` es el período ya cerrado. Todo en la zona horaria **de la sede**; los límites se calculan en JS con `buildClassDateTime` y viajan como `Date` (nunca sumar 30 días ni milisegundos: el mes del cambio de hora de Madrid dura 743 o 745 horas).
- **Dónde corre el aviso del lunes.** `runOlimpoWeeklyNotice` (`olimpo-push.ts:220-317`) **no es un job** (comentario de cabecera, CON-04): lo llama `runNotificationQueueTickForTenant` (`jobs/notification-cron.ts:704-716`), que corre dentro del `cron.schedule("*/5 * * * *")` de `startNotificationJobs` (`:1054-1067`) vía `forEachActiveTenant`. Solo actúa lunes entre las 10:00 y las 20:00 de cada zona. «No corre dos veces»: lee `tenant_settings` `olimpo.notified_week.<país>.<zona>` y la **reclama** con un `UPDATE ... WHERE valor <> semana` (`claimNoticeWeek`, `:192-213`; mysql2 cuenta filas encontradas, por eso la condición va en el WHERE). Además PM2 corre `instances: 1` (comentario de `weekly-board-close.ts`). `branchCountryZones` (`:123-141`, privada) lista los pares (país, zona) de sedes activas y presenciales.
- **El puesto no se guarda en ningún lado.** `grep` de `olimpo` en `db/schema`: no hay tabla. La pantalla y el aviso recalculan cada vez.

### Diseño recomendado para guardar los podios

**Tabla `olimpo_podiums`** (una fila por alumno y período cerrado en el que quedó entre los 3 primeros de su sede):

| Columna | Tipo | Nota |
|---------|------|------|
| `id` | `int` AUTO_INCREMENT PK | |
| `tenant_id` | `int NOT NULL DEFAULT 1` | `tenantIdColumn()`; FK a `tenants` |
| `user_id` | `int NOT NULL` | FK a `users` **ON DELETE CASCADE** (se va con la cuenta, como `share_pieces`) |
| `period_kind` | `varchar(5) NOT NULL` | `'week'` o `'month'`. `varchar` y no enum: evita la trampa del nombre físico de `mysqlEnum` y los tests «termina en» |
| `period_start` | `date NOT NULL` | `mode: "string"`; el lunes o el día 1 **local** (`window.start`) |
| `branch_id` | `int NOT NULL` | la sede del alumno al cierre (`users.branch_id`); FK a `branches` sin cascade |
| `podium_place` | `tinyint unsigned NOT NULL` | 1 a 3 (con empates). **No llamarla `rank`**: es palabra reservada de MySQL 8 (función de ventana) y obligaría a comillas en todo |
| `aura` | `int NOT NULL` | Aura sumada del período (auditoría y la línea de la pieza si se quiere) |
| `created_at` | `timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP` | |

Índices: `UNIQUE KEY uq_olimpo_podiums_tenant_period_user (tenant_id, period_kind, period_start, user_id)` (idempotencia: un alumno tiene a lo sumo una fila por período) y `KEY idx_olimpo_podiums_tenant_user (tenant_id, user_id, period_start)` (la lectura por alumno). Los dos arrancan con `tenant_id` (exigencia del gate 0196).

**Quién cierra.** Un paso nuevo del tick, `runOlimpoPodiumClose(db, ctx, log, now = new Date())`, en `el-templo-api/src/modules/aura/olimpo-podiums.ts`, llamado desde `runNotificationQueueTickForTenant` **inmediatamente después** del bloque de `runOlimpoWeeklyNotice` (`notification-cron.ts:704-716`) con el mismo `try/catch` y el mismo mensaje de log. **No crear archivo en `src/jobs/`** (dispararía `con-04-crons-per-tenant.test.ts`). Pasos, por cada par (país, zona) de `branchCountryZones` y por cada tipo (`week` con la tabla `semana`, `month` con la tabla `mes`):

1. Cortar si el módulo `templo-gamification` está apagado (`isModuleEnabled`, igual que el aviso).
2. `closed = olimpoPeriodWindow(table.period, zona, now, "pasada")` → `closed.start` es el período cerrado más reciente. Si `closed.start < launchDate` (fecha de estreno, §Q5) o la marca `olimpo.podium_closed.<tipo>.<país>.<zona>` en `tenant_settings` ya vale `>= closed.start`, **no hacer nada** (una lectura barata por tick).
3. Calcular con **el mismo código de la pantalla**: `olimpoCountryEntries(db, ctx, { country, timezone, table, period: "pasada", now })`. Filtrar a los de esa zona (`members.get(id)?.branchTimezone === timezone`, como hace el aviso) y **agrupar por `branchId`** (descartar `branchId === null`). Por cada sede: `olimpoTopRanks(entradasDeLaSede, 3)` (puesto 1 a 3 con todos los empatados).
4. Insertar las filas con `INSERT ... ON DUPLICATE KEY UPDATE user_id = user_id` (`tenantValues`) para ser idempotente.
5. **Recién después** dejar la marca (`UPDATE tenant_settings SET value = closed.start WHERE ... AND value < closed.start`, con la misma forma de `claimNoticeWeek`). Orden inverso al aviso del lunes a propósito: si algo falla entre el paso 4 y el 5, el próximo tick repite el cálculo y el UNIQUE evita duplicar; el aviso del lunes prefiere perder a repetir, esto prefiere repetir a perder.

La función de cálculo (pasos 3) debe ser **pura** una vez leídas las entradas: `buildPodiumRows(entries, members, timezone, top = 3)` en `olimpo-podium-rules.ts` (hoja, sin base), testeable con el `fakeDb`-less de `olimpo-rank.test.ts`.

**Si el servidor estuvo caído en el cierre.** El paso mira «el último período cerrado» y no una franja horaria (a diferencia del aviso, que solo corre lunes 10 a 20): cualquier caída menor que un período se recupera sola en el primer tick después de reiniciar (modelo: `weekly-board-close.ts`, «se recupera solo»). Una caída que cubra un período entero pierde ese período; se acepta (PM2 reinicia en segundos) y queda anotado en el UAT. Recalcular uno perdido a mano es posible desde el libro, pero no automático: el resto de los datos de aquel día (visibilidad, plan en vigor, sede) no se pueden reconstruir con exactitud.

**Cómo se cuenta desde el estreno sin recalcular.** La regla `closed.start >= launchDate` hace que nunca se guarde un período que empezó antes de la fecha de estreno: el período en curso el día del estreno no cuenta (queda incompleto), el primero que cuenta es el primero que **empieza** después. Todos arrancan en «x0» (D-08) sin migración de datos ni caso especial de «primera corrida». La fecha de estreno vive en `tenant_settings` (`achievements.launch_date`, valor `YYYY-MM-DD`), la fija con `INSERT ... ON DUPLICATE KEY UPDATE setting_key = setting_key` (idempotente) la **primera corrida del paso del tick o del proveedor de aviso, la que llegue antes** (el tick corre cada 5 minutos desde el deploy; no hace falta una fecha escrita a mano ni una migración de datos, y respeta «sin fecha de estreno como decisión»). Los tests la fijan explícitamente.

**Estado del alumno «al cierre».** `olimpoMemberRows` evalúa plan en vigor, visibilidad y sede **en el momento del cierre** (unos minutos después de las 00:00 del lunes o del día 1). Eso es lo pedido por D-07/«la sede del alumno al cierre». La pantalla del Olimpo, en cambio, evalúa la visibilidad de **hoy** al mirar la semana pasada: pueden diferir en casos raros (alguien que se oculta el martes). El podio guardado manda para la hazaña; anotarlo en el UAT.

### Los 5 conteos fijos de tenancy y los 3 gates (con archivos y números actuales)

Tabla nueva con `tenant_id` → hay que tocar, **en el mismo commit que la migración y el schema** (cuidado: `tsc` y `lint:tenant` no detectan nada de esto, solo corre en CI con MySQL):

| # | Dónde | Hoy | Pasa a |
|---|-------|-----|--------|
| 1 | `el-templo-api/src/db/tenant-tables.ts`: `GYM_OWNED_TABLES` (en orden alfabético, cerca de las «o») y `TENANT_STRICT_MODULES` (clave nueva `olimpo: ["olimpo_podiums"]`; lo vecino: `share: ["share_pieces"]` en `:740`) | — | + `olimpo_podiums` |
| 2 | `test/db/tenant-tables.test.ts:162` `GYM_OWNED_TABLES.length` y `:167` `schemaTables.size`, más el comentario fechado de `:155-161` | 148 y 153 | **149 y 154** |
| 3 | `test/db/tenant-tables.test.ts` `MODULOS_DECLARADOS` (`:454`; espejo `:498`, comparación `:624`) | sin `olimpo` | + `olimpo: ["olimpo_podiums"]` |
| 4 | `test/migrations/0192-0195-tenant-columns.test.ts:207` `report.gymOwnedChecked` | 148 | **149** |
| 5 | `test/migrations/0196-tenant-unique-contracts.test.ts:665-672` (conteo, `.toBe(148)` y el texto «de las 148 tablas») | 148 | **149** |
| 6 (sexto, de limpieza) | `test/helpers.ts` `TABLES_TO_CLEAN` (`:197`, `schema.olimpoPodiums` antes de `users`) y `test/fixtures/second-tenant.ts` `limpiarSegundoGimnasio` (`:502` ya borra `share_pieces`: sumar `DELETE FROM olimpo_podiums WHERE tenant_id = ${TENANT_DOS}` antes de borrar usuarios) | no están | agregar |

Sumar `export * from "./olimpo-podiums"` al `db/schema/index.ts`. La memoria `reference_tabla_gym_owned_nueva_cinco_conteos` registra que un ejecutor omitió el 6 en `aura_grants` y CI cayó: **verificarlo a mano al revisar el plan**.

Gates de ruta o job nueva (memoria `reference_gates_tenancy_ruta_job_nueva`):

1. **ISO-01 manifiesto** (hay **una ruta nueva**, `GET /api/members/share/achievements`): entrada `"GET /api/members/share/achievements": { categoria: "tenant-scoped" }` en `test/tenant-manifest.ts` (vecinas en `:1302-1307`) y `ENTRADAS_BASELINE` **657 → 658** en `test/tenancy/iso-01-manifiesto.test.ts:564` (con su comentario fechado y el título del `it` que lleva el número). 657 es el valor actual (ya incluye `/share/year`).
2. **CON-04 crons** (`test/tenancy/con-04-crons-per-tenant.test.ts`, `JOBS_ESPERADOS` en `:295`): **no cambia** porque no se agrega archivo a `src/jobs/` (el cierre es un paso del tick, como el aviso del Olimpo). Si el planificador eligiera un job nuevo, deberá sumarlo ahí.
3. **CON-06 lint** (`pnpm lint:tenant` = 0, sin tocar `tenant-lint-allowlist.json`): toda consulta nueva a `olimpo_podiums`, `completed_sessions`, `attendance`, `schedules`, `activities`, `users`, `tenant_settings` con `tenantWhere`/`tenantValues`; `olimpo_podiums` es strict, así que el sentinel hace throw en test si falta. **ISO-03**: `/api/members/share` no es uno de los 8 prefijos cubiertos [VERIFICADO en la memoria; la 225 sumó `/year` sin caso ISO-03], así que la ruta nueva no pide caso ISO-03.

Nota extra: `test/migrations/0383-share-pieces.test.ts` es el modelo del test de migración (`0387-olimpo-podiums.test.ts`).

## Q2. Número de migración

Verificado con `git fetch` y un bucle sobre `git worktree list` (solo `ls`) y `git ls-tree` de las ramas:

- `origin/master` y `origin/staging` terminan en **0382**.
- Este worktree llega a **0386** (`0383_share_pieces`, `0384_branches_instagram_handle`, `0385_invitation_link_opens_and_fallbacks`, `0386_invitations_piece`).
- Ningún otro worktree ni rama local o remota tiene un archivo `0383` a `0399` salvo esta rama. El tren (`et-192-tren`, otra numeración) llega a 0315 y los de 192.x a 0253; ninguno choca.
- **Número libre: `0387_olimpo_podiums.sql`.** Aviso: el STATE de la memoria anota que la decisión «motivos nuevos de regalo de Aura» del estiramiento quedó como «fase chica dentro del milestone, mig 0387+». Si esa fase se planifica antes, hay que repartir 0387 y 0388; **re-verificar con `git ls-tree` justo antes de escribir el archivo**.

**Formato exacto** (modelo `0383_share_pieces.sql`, leída entera): comentarios `--` con número de migración, fase, para qué sirve, «Nace con tenant_id y strict en el módulo X», «Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la única fuente de verdad. Cero datos de prueba», y la advertencia de no usar el separador de statements dentro de comentarios (**ningún `;` dentro de un comentario `--`**: el runner parte por `;` antes de sacar comentarios; si hay prosa rica se usa `--> statement-breakpoint`). Después un único `CREATE TABLE` con backticks, `PRIMARY KEY`, `UNIQUE KEY`, `KEY` y `CONSTRAINT fk_... FOREIGN KEY`, `utf8` por defecto (como las vecinas). El schema Drizzle acompaña en el **mismo commit**: `el-templo-api/src/db/schema/olimpo-podiums.ts` con `mysqlTable("olimpo_podiums", {...}, (t) => [uniqueIndex("uq_olimpo_podiums_tenant_period_user").on(...), index("idx_olimpo_podiums_tenant_user").on(...)])`, `tenantId: tenantIdColumn()`, `userId: int("user_id").references(() => users.id, { onDelete: "cascade" }).notNull()`, `periodStart: date("period_start", { mode: "string" }).notNull()` (patrón de `attendance.sessionDate`), y export de `OlimpoPodiumRow`. Nombres de columna físicos idénticos entre SQL y schema (como no hay `mysqlEnum`, la trampa del primer argumento no aplica). Nunca `drizzle-kit migrate` ni `db:push`.

## Q3. Módulo de piezas (D-16 a D-20)

### Lo que hay [VERIFICADO]

- `PIECE_KINDS` incluye `achievement` (`share/types.ts:7-13`); `ref` es entero y el contrato lo documenta como «el id del logro» (`:19-25`). `PIECE_PERIOD_RANK.achievement = 0` (`:34-40`).
- `registerPieceKind` lanza si el tipo ya está (`piece-kinds.ts:47-58`); hoy registra `invite` (`:67-71`) y `year` mediante `registerYearPiece()` llamado al **pie** de `piece-kinds.ts` (`:76`), no con un efecto de importación (evita el ciclo `year-piece → piece-kinds`). `PieceKindDefinition` ya trae `awardsAura?(ref)`, `ledgerDescription` y `validateRef(db, ctx, userId, ref)` (`:19-38`).
- `SHARE_PIECE_AURA.achievement = null` (`aura/amounts.ts:56-62`); `pieceAuraAmount(kind)` lo lee (`piece-kinds.ts:63-65`), y `getShareContext` (`service.ts:196-218`) y `recordShareEvent` (`:325-330`) lo consultan: pasar a 2 alcanza, sin tocar el servicio.
- El esquema JSON acepta `ref` entero de 0 a 99.999.999 (`share/schemas.ts:19-25`).
- `year-piece.ts`: `registerYearPiece()` con `awardsAura` y un `validateRef` que **recalcula** la existencia de la tarjeta (`loadYearSummary(..., { only })`) para que nadie cobre Aura por una tarjeta que no tiene.
- El `piece_kind` es `varchar(20)`: `achievement` entra.

### Ids numéricos estables recomendados

`ref = familia × 1.000.000 + dato` (máximo ≈ 5.991.231, muy por debajo de 99.999.999 y del `int`):

| Familia | Valor | `dato` | Ejemplos | Es compartible cuando |
|---------|-------|--------|----------|----------------------|
| Antigüedad | 1 | meses del escalón: 3, 6, 12, 24, 36, … | `1_000_003`, `1_000_012` | es el **escalón actual** del alumno hoy |
| Sesiones | 2 | escalón: 25, 50, 100, 150, 200 | `2_000_100` | es el escalón actual (días distintos con sesión) |
| Especiales | 3 | escalón: 1, 5, 10, 25 | `3_000_005` | es el escalón actual |
| Podio de semana | 4 | `YYMMDD` del lunes local | `4_261207` (lunes 7-dic-2026) | existe una fila de `olimpo_podiums` del alumno para ese lunes |
| Podio de mes | 5 | `YYMM` | `5_002612` | existe una fila del alumno para el día 1 de ese mes |

Por qué así: «una sola vez por escalón o por podio» (D-18) sale **sin lógica nueva** del UNIQUE `(tenant_id, user_id, piece_kind, piece_ref)` de `share_pieces` y del UNIQUE del libro por `referenceId = share_pieces.id`. Cada escalón y cada podio es una fila distinta. El puesto (1.º, 2.º, 3.º) **no** entra en el id: una persona tiene un solo puesto por período, así que el período identifica el podio; el puesto se lee de la tabla. El dato `YYMMDD` se decodifica a `20YY-MM-DD` con ida y vuelta (rechaza fechas imposibles) y la consulta busca la fila exacta (un martes jamás matchea).

**Funciones puras** (hoja sin imports, en `el-templo-api/src/modules/share/achievement-rules.ts`): `ACHIEVEMENT_FAMILY`, `achievementRef(family, dato)`, `parseAchievementRef(ref) → { family, dato } | null` (rechaza familia fuera de 1 a 5, dato 0 o fuera de rango), `SESSION_STEPS = [25, 50, 100, 150, 200]`, `SPECIAL_STEPS = [1, 5, 10, 25]`, `currentStep(steps, count) → number | null`, `nextStep(steps, count) → number | null`, `tenureStepMonths(months) → number | null` (menos de 3: `null`; 3 a 5: 3; 6 a 11: 6; 12 a 23: 12; desde 24: `floor(m/12)*12`), `nextTenureStepMonths`, `completedMonths(createdAtUtcDate, today)`, `isNewStep(stepNow, stepBeforeLaunch)`. Reusar `addMonthsClamped`/`isMilestone` de `modules/shared/tenure-milestones.ts` (lógica compartida con el job de aniversarios y la línea de asistencia): **sumar ahí** las dos funciones puras de antigüedad que faltan (`completedMonths` y el escalón actual) para que haya **una sola definición de hito** y el test del job/aniversario las cubra.

**`validateRef` del servidor** (`achievement-piece.ts`, patrón de `year-piece.ts`, registrado desde el pie de `piece-kinds.ts` con `registerAchievementPiece()`):

- Antigüedad: `dato` debe ser **igual** al escalón actual calculado con `users.created_at` y «hoy» de la sede (`branchToday`, ya existe en `year-summary.ts:64`). Un hito viejo da 400.
- Sesiones y especiales: `dato` igual al escalón actual de la cuenta de ese alumno.
- Podio: existe una fila en `olimpo_podiums` con ese alumno, tipo y fecha.
- Cualquier otra cosa (familia 0, dato inexistente, ref mal formado) → `false` → 400 sin escribir nada.

«Solo el escalón actual» (D-16) cierra además un abuso: sin esto, quien tiene 200 sesiones cobraría +2 por cada uno de los 5 escalones viejos con `POST /events` (T-223-10).

**Aura.** `SHARE_PIECE_AURA.achievement: 2` (y el comentario de `amounts.ts:51-55`). No hace falta `awardsAura` (todos los refs suman). `ledgerDescription: "Compartiste una hazaña"`. Con el módulo de gamificación apagado no suma (ya lo resuelve el servicio).

**Menores y adultos.** Ya resuelto: `resolveEligibleViewer` corta antes de todo (`service.ts:130-139`) y `resolveSplashPiece` descarta menores (`splash-providers.ts:119-120`). D-20 pide que **los menores vean las medallitas y «Mis hazañas» sin «Compartir»**: la ruta `/achievements` **no** debe usar `resolveEligibleViewer` para cortar; usa rol `member` (los de staff no tienen medallitas) y devuelve el campo `canShare` (`false` si es menor). Sin fecha de nacimiento cuenta como adulto (regla existente). **La invitación simple sigue sin sumar** (`SHARE_PIECE_AURA.invite` queda `null`, `piece-kinds.test.ts` lo fija).

**Tests existentes que cambian** (mismo commit): `test/unit/share-piece-kinds.test.ts:66-70` (afirma que `achievement` NO está registrado) y `:185-194` (`pieceAuraAmount("achievement")` y el `toEqual` de `SHARE_PIECE_AURA`); `test/share/events.test.ts:369-373` (el bucle manda `ref: 1` a `achievement`: sigue dando 400 porque 1 es un ref mal formado; actualizar el comentario «no tienen validador»). En la app, `src/modules/share/__tests__/piece-copy.test.ts:299` (`pieceCardOf(achievement)` cae hoy en `plainCard`; cambia a tarjeta propia). `unit/share-url.test.ts:35` y `public-invitation-rules.test.ts:91` usan `achievement` solo como dato: no se rompen.

## Q4. Datos de cada medallita y la ruta

### (a) Antigüedad
`modules/shared/tenure-milestones.ts` ya define los hitos (3, 6, y múltiplos de 12 desde 12: `isMilestone`, `:31-35`) con aritmética de calendario en UTC (`addMonthsClamped`, `monthsElapsedExact`). `jobs/tenure-milestones.ts` es el push + Aura diario y **no se toca** (D-: la medallita convive). En la app, `utils/tenure.ts` (`formatTenure`) y `utils/veteran-seal.ts` (`monthsSince`, `sealRings`, `sealLabel`) calculan en el cliente con la misma regla de meses completos de calendario (día incluido, UTC). Escalones del sello: 3 meses (0 anillos), 6 (1), 12 o más (2); la medallita sigue 3, 6, 12 y cada año. **Recomendación:** el servidor calcula los meses y el escalón (una sola cuenta, UTC de `users.created_at` contra «hoy» de la sede) y la app solo dibuja lo que llega; así se puede borrar el cálculo del cliente. [DATO DE PROD] antigüedad: 269 con menos de 3 meses (moneda gris), 165 de 3 a 5, 197 de 6 a 11, 164 de 1 año, 72 de 2, 48 de 3, 5 de 4: unos 651 de 920 tienen escalón el día del estreno. Los 5 activos importados con fecha ficticia usan `created_at` tal cual (CONTEXT).

### (b) Sesiones: qué definición
`progression/routes.ts:90-91` devuelve `totalSessions: count()` (filas de `completed_sessions`) y `totalDays: COUNT(DISTINCT date)`; la respuesta mapea `stats.totalSessions` a las filas y `stats.totalDaysTrained` a los días (`:218-226`). **Mi Templo muestra `totalSessions`** (`WeekStrip.vue:36`, `sessionsTotalCaption`). El resumen del año y el relevamiento del discuss usan **días distintos** (`countYearSessions`, `year-summary.ts:82-102`). El índice único `completed_sessions_user_day_uq (tenant_id, user_id, day_id)` permite dos filas el mismo día con distinto `day_id`.

**Recomendación: días distintos (`COUNT(DISTINCT date)`)**, sin filtro de fechas («lo registrado», que empieza en mayo): es lo que dice D-05, lo que usó la 225 (D-12: una sola definición) y lo que midió el discuss (549 alumnos con escalón). Costo a conocer: quien tiene dos check-ins en un mismo día ve en Mi Templo un número mayor que la medallita (puede ver «102» en Mi Templo y todavía no tener «100»). Se anota en el UAT y como pregunta a Franco (§Preguntas abiertas). [DATO DE PROD] días distintos: 0 → 7; 1-9 → 189; 10-24 → 175; 25-49 → 225; 50-74 → 161; 75-99 → 93; 100-149 → 68; 150-199 → 2.

### (c) Actividades especiales
Consulta (una fila de resultado), con scoping de tenant:

```typescript
// Fuente: forma de especial-report-service.ts (attendance -> schedules -> activities.is_special)
const [row] = await db
  .select({
    total: sql<number>`COUNT(*)`,
    before: sql<number>`COALESCE(SUM(${attendance.sessionDate} < ${launchDate}), 0)`,
  })
  .from(attendance)
  .innerJoin(schedules, and(tenantWhere(schedules, ctx), eq(schedules.id, attendance.scheduleId)))
  .innerJoin(activities, and(tenantWhere(activities, ctx), eq(activities.id, schedules.activityId)))
  .where(and(tenantWhere(attendance, ctx), eq(attendance.memberId, userId), eq(activities.isSpecial, true)));
```
(`attendance` tiene `tenant_id`; `especial-report-service.ts` solo lo resuelve por el JOIN a `schedules` y lo documenta con `tenant-safe`: **acá usar `tenantWhere(attendance, ctx)` directo**, sin comentario). Índice: `idx_attendance_member_checked_in (member_id, checked_in_at)`. `attendance.status` solo tiene el valor `confirmado` (`db/schema/attendance.ts:14-16`); `source` incluye `wellhub` y `wellhub_manual` (esas visitas son filas de `attendance`: ver pregunta a Franco). Las visitas sin horario (`schedule_id` NULL) quedan fuera por el `INNER JOIN`. [DATO DE PROD, ya medido] asistencias especiales desde 2026-07-18 (no desde mayo): 167 filas, todas `confirmado`; por alumno: 33 con 1, 16 con 2 a 4, 6 con 5 a 9, 4 con 10 a 16 (máximo 16); 59 alumnos en total, 48 con membresía vigente; **nadie llega a 25**. Con los escalones 1, 5, 10 y 25: 59 alumnos con escalón 1+, 10 con 5+, 4 con 10+, 0 con 25. Actividades: Verticales (57 asistencias, 21 alumnos), Acrobacias de piso (55, 18), Yoga para calisténicos (27, 8), Masterclass Verticales Intermedio (11, 11), Masterclass Verticales Principiante (9, 9), Yoga regenerativo (8, 7). **La aclaración «desde mayo de 2026» de D-05 es solo de sesiones; las especiales empiezan en julio**: no escribir «desde mayo» en esa medallita.

### (d) Podio
`SELECT` de `olimpo_podiums` del alumno (`tenantWhere` + `userId`), ordenado por `period_start` descendente. La medallita muestra el **número de filas** (D-07: semana y mes juntos). Para el listado de «Mis hazañas» devolver los últimos 10 con `{ ref, kind, periodStart, periodEnd, place, shared }`.

### La ruta
**UNA ruta:** `GET /api/members/share/achievements` en `shareMemberRoutes` (`share/routes.ts`), mismo `onRequest` (`authenticate` + `attachCountryScope`), `assertTenant(request.scope, "share.member.achievements")`, `config.rateLimit: RATE_LIMITS.shareAchievements` (`{ max: 60, timeWindow: "1 minute" }`, vecina de `shareYear` en `shared/rate-limits.ts:103`), esquema de **respuesta** declarado (Fastify descarta lo que no figura). Alumno y rol salen de `request.user`; ningún parámetro. Reusa `branchToday`.

Forma de la respuesta (hechos, no textos):

```json
{
  "eligible": true,             // false si el rol no es alumno: sin ningún dato
  "canShare": true,             // false para menores de 18 (ven las monedas, sin Compartir)
  "podiumsEnabled": true,       // false si el módulo de Aura/Olimpo no está prendido para el gimnasio
  "today": "2026-12-11",
  "medals": {
    "tenure":   { "months": 25, "step": 24, "nextStep": 36, "missing": 11,
                  "shareRef": 1000024, "shared": false, "isNew": false },
    "sessions": { "count": 110, "step": 100, "nextStep": 150, "missing": 40,
                  "shareRef": 2000100, "shared": true,  "isNew": false },
    "specials": { "count": 3, "step": 1, "nextStep": 5, "missing": 2,
                  "shareRef": 3000001, "shared": false, "isNew": true },
    "podium":   { "count": 4, "recent": [
                  { "ref": 4261207, "kind": "week", "start": "2026-12-07", "end": "2026-12-13",
                    "place": 2, "shared": false, "isNew": true } ] }
  }
}
```
`step: null` = sin escalón (moneda gris); `shareRef`/`shared`/`isNew` valen `null`/`false` si no hay escalón o `canShare` es `false`; `missing` es lo que falta para `nextStep` (null en el último escalón de sesiones, 200). `shared` sale de **una** lectura de `share_pieces` del alumno con `piece_kind = 'achievement'` (`first_shared_at IS NOT NULL`). La app arma «Te faltan 20 sesiones para las 150», «Todavía sin podio», «Contamos desde mayo de 2026» y los nombres de las monedas.

**Dónde vive la lógica.** Reglas puras en `share/achievement-rules.ts` (hoja, sin imports, con test que lo fija como `share-year-exercise-rules.test.ts`); consultas en `share/achievement-summary.ts` (`loadAchievements(db, ctx, userId, today)`, sin importar `service.ts` ni `splash-providers.ts`: ciclos conocidos del share); la ruta, el `validateRef` y el proveedor de aviso llaman a las mismas funciones (patrón «una validación, tres usos» de la 225). La ruta de Mi Templo **no** se mete en `/me`: `/me` se pide en todos lados y las cuatro consultas no valen ahí; la app guarda el resultado en un store y lo refresca al montar Mi Templo.

## Q5. «Recién ganada» y el aviso (D-21)

### Cómo deciden hoy los proveedores [VERIFICADO]
`resolveSplashPiece` (`splash-providers.ts:105-153`) corre **todos** los proveedores en cada apertura de la app de cada alumno, descarta lo ya presentado (filas de `share_pieces` con `first_presented_at`) y elige por `PIECE_PERIOD_RANK` y luego `ref` más alto (`pickSplashCandidate`, `:88-102`). La app manda el evento `presented` al **mostrar** (`present-piece.ts`, 3 intentos) y eso crea/actualiza la fila. El proveedor de `year` (`year-splash.ts`) corta barato (una consulta a `share_pieces` + un `COUNT`) y devuelve `content` mínimo; la app **no compone imagen** para `year`, pide el resumen y muestra una pantalla propia (`SharePieceSplash.vue:76-90, 158-172`). Se registra desde `communications/prompt-service.ts:77` con `import "../share/year-splash"` (no desde `year-piece.ts`, por el ciclo).

### Mecanismo recomendado (el más simple)
Una **fecha de estreno por gimnasio** (`tenant_settings`, clave `achievements.launch_date`, `YYYY-MM-DD`, fijada por la primera corrida del paso del tick o del proveedor, §Q1) y una regla pura: un escalón es **nuevo** si el alumno lo cruzó **después** de esa fecha, o sea `step(contar hasta hoy) > step(contar solo lo anterior a la fecha de estreno)`.

- Sesiones: `SELECT COUNT(DISTINCT date) AS total, COUNT(DISTINCT CASE WHEN date < ? THEN date END) AS antes` (una consulta) → `isNewStep(currentStep(SESSION_STEPS, total), currentStep(SESSION_STEPS, antes))`.
- Especiales: la consulta de §Q4(c) con `SUM(session_date < launch)`.
- Antigüedad: `completedMonths(createdAt, launchDate)` contra `completedMonths(createdAt, hoy)`.
- Podio: toda fila de `olimpo_podiums` es posterior al estreno por construcción (§Q1): siempre «nueva» hasta que se presente.

Por qué esto y no una línea de base por alumno: (1) **cero escrituras por alumno**: la alternativa (guardar filas «ya presentadas» de todo lo que ya ganó la primera vez que se corre el proveedor) hace N inserciones dentro de un GET para ~550 alumnos, y deja sin aviso a quien cruzó un escalón entre el deploy y su primera apertura; (2) es una sola regla pura, testeable sin base; (3) el día del estreno **nadie** recibe aviso por lo ganado antes (D-21) y la fecha no está escrita a mano en ningún lado. Costo: el cruce de dos números puede equivocarse ±1 día en la frontera (fechas locales de la sede contra `YYYY-MM-DD` de estreno): irrelevante para un reconocimiento.

**Proveedor `achievement`** (archivo propio `achievement-splash.ts`, importado desde `prompt-service.ts:77` junto a `year-splash`; mismo motivo de ciclo): `registerSplashProvider("achievement", ...)`:
1. Una consulta a `share_pieces` (`piece_kind = 'achievement'`, `first_presented_at IS NOT NULL`) para conocer lo ya presentado.
2. Calcular los candidatos: escalón actual de cada familia con `isNew`, y los podios de los **dos últimos períodos cerrados** (el cierre más reciente de semana y de mes: un podio de hace seis semanas no vale un aviso; sigue visible y compartible en «Mis hazañas»).
3. Quitar los ya presentados y devolver **uno**: el de `earnedOn` más reciente (podio primero, después sesiones, especiales, antigüedad, que es el orden de D-01 invertido por relevancia; el planificador puede fijar otro orden, es una función pura).
4. `SplashPiece { kind: "achievement", ref, title: "", subtitle: "", content: mínimo }`, sin armar texto: la app pide `GET /achievements`, encuentra el ítem por `ref` y dibuja el aviso (patrón de `year`, `loadYearCardCount`). El evento `presented` ya hace que salga una sola vez.
5. Costo por apertura: todos los alumnos pagan ~5 consultas indexadas (filas presentadas, `users.created_at`, `COUNT DISTINCT` de sesiones, `COUNT` de especiales, podios recientes). No se midió; para 920 alumnos es chico, pero **cortar antes de calcular** si no hay gamificación o si el alumno es menor (ya lo hace `resolveSplashPiece`) y hacer los cuatro cálculos en paralelo con `Promise.all`.

**Prioridad frente al resumen del año.** Dejar `PIECE_PERIOD_RANK.achievement = 0`: cuando coinciden, el resumen del año (3) y las piezas de semana y mes de la 227 (1 y 2) van primero y la hazaña espera a la apertura siguiente, sin perderse (queda sin presentar). El resumen del año se presenta una sola vez y no hay inanición. Solo el podio vence (los dos últimos períodos): si la 227 ocupa varias aperturas seguidas, un podio podría vencer sin aviso; sigue en «Mis hazañas». **Convive con el push del lunes del Olimpo** (supuesto del CONTEXT): son canales distintos y el aviso de pantalla completa del podio solo existe si el cierre guardó la fila.

## Q6. App

### Lo que hay [VERIFICADO]
- **Barra.** `components/MiTemploHeader.vue` (434 líneas; montada en `layouts/MainLayout.vue:73` y `:141`, una vez por vista) arma foto 52 px + columna de texto (`mth__text`: nombre con `<VeteranSeal class="mth__seal">` y la «subline») + `AuraChip` (80 px). La subline sale de `utils/mi-templo-header.ts` `headerSubline`: **`cta`** («Subí tu foto y sumá Aura», sin foto y con Aura prendida) o **`tenure`** (la línea de antigüedad con `formatTenure`).
- **Sello.** `VeteranSeal.vue` (151 líneas) + `utils/veteran-seal.ts`; solo lo usa `MiTemploHeader`.
- **Piezas.** `modules/share/piece-copy.ts`: `PieceCard = PeriodCard | PlainCard`; `pieceCardOf(spec)` manda `week`/`month` con número a `periodCard` y **todo lo demás a `plainCard`** (`:147-152`). `composePieceCard(card, invite, { photo, relief })` (`compose-piece-card.ts:147-221`) dibuja lo que `layoutPieceCard` (puro, `piece-card-layout.ts:1022`) ubica; elementos de dibujo: `photo`, `gradient`, `relief`, `logo`, `rule`, `band`, `text` (el `switch` de `:178-203` es exhaustivo por `kind`). Rechaza si no cargan el relieve o el logo (error y «Reintentar», UAT 15 de la 225.1). Compartido: `year-layout.ts` exporta paleta, `YEAR_LAYOUT`, `layoutCodeBand`; `compose-year-card.ts` exporta `drawRelief`, `drawLogo`, `drawText`, `drawBlock`.
- **Cargar imágenes.** `utils/canvas-compose.ts`: `loadImage(src)` acepta cualquier `src` (también `data:`), `releaseImage`, `ensureFonts`, `canvasToJpegBlob`.
- **Pantalla Compartir.** `pages/SharePage.vue` (773 líneas) toma la pieza de `useSharePieceStore.pending` (`stores/useSharePieceStore.ts`: `open`, `clear`, `reset`), pide `fetchShareContext(key)`, compone con `composePieceCard(pieceCardOf(spec), ...)` y trae los chips de foto, código y relieve.
- **Aviso.** `SharePieceSplash.vue` (366 líneas), montado en `MainLayout.vue:223`, ramifica por `kind === 'year'` (presentación propia) y, para el resto, compone la imagen; «Compartir» hace `pieceStore.open(...)` y `router.push({ name: 'compartir' })`. `AuraPickup.vue` (76 líneas) es la ficha «+2 AURA».
- **Router.** `/compartir` y `/mi-2026` son hijos del layout protegido (`router/routes.ts:127-140`), con `() => import('pages/...')`.
- **Sin pruebas de montaje:** vitest corre con `environment: 'node'` y no hay `@vue/test-utils`; todo se prueba con funciones puras, canvas simulado (`__tests__/helpers/fake-canvas.ts`) y «source tests» que leen el archivo.

### La moneda: una sola fuente en TypeScript
El sketch 059 (`index.html`, `A_medal`, líneas 260-305) genera la moneda como SVG: polígono irregular determinista (`coinPoly(seed)`), gradiente radial por metal (`METALS`), gráfila de puntos, símbolo en relieve (tres capas: sombra, luz, base) y la contramarca oscura con el número como HTML. **Recomendación:** portar esa generación a un módulo puro `modules/share/achievement-coin.ts` — `coinSvg({ family, metal, state: 'earned' | 'gray', size, withCount })` — que devuelve un **string SVG con `width` y `height` explícitos y sin texto** (una imagen SVG no puede usar las fuentes de la página, y WebKit/Firefox necesitan tamaño explícito para dibujarla en canvas).

- **Interfaz:** un componente `AchievementCoin.vue` que inserta el SVG (`v-html` con el string generado por nuestro código, nunca con datos del servidor) y superpone la contramarca como un `<span>` en Montserrat 900 (el sketch usa `.coin .cm`). Tamaños: 34 px en la barra, 72 px en «Mis hazañas», 170 px en el aviso (valores del sketch).
- **Pieza:** `loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(coinSvg(...)))`, `drawImage` en la posición que ubique el layout y, **aparte**, el número con `drawText`. La sombra (`Path` con `translate`) y el degradé van dentro del SVG; el filtro de CSS no se usa. Si la moneda no carga, `composePieceCard` rechaza igual que con el relieve o el logo («Reintentar»): una pieza sin moneda no es la que se diseñó.
- **Colores:** bronce y cobre, sin oro (CONTEXT, discreción y nota del sketch: el dorado es del Aura y `YEAR_PALETTE.aura` ya existe). Escalón bajo = bronce, alto = cobre; gris para lo no ganado. Los tonos concretos salen de `METALS.bronce` del sketch más un cobre más rojizo; **confirmarlos mirando en teléfono** (UAT).
- **Símbolos:** antigüedad = reloj de arena (D-25, reemplaza la lechuza del sketch), sesiones = anillas, especiales = antorcha, podio = podio con estrella.

### Piezas nuevas en el compositor
1. `piece-copy.ts`: sumar `AchievementCard { kind: 'achievement', family, metal, kicker: 'MI HAZAÑA', hero: { value, unitLines }, name, footer }` a `PieceCard` y una rama `pieceCardOf` para `kind === 'achievement'` que decodifica la familia de `spec.key.ref` (función espejo mínima `achievementFamilyOf(ref)` en la app, con un test que fija que las constantes coinciden con la API) y lee el número de `spec.content.hero`. Palabras en un archivo puro nuevo `achievement-copy.ts` (nombres de monedas, «te faltan N…», «Contamos desde mayo de 2026», el pie del podio «AURA SUMADA · 7 AL 13 DIC»).
2. `piece-card-layout.ts`: una rama `achievement` en `layoutPieceCard` (sin foto: relieve + moneda grande centrada sobre el relieve + logo y «MI HAZAÑA» + número grande + línea fina + nombre y pie + franja del código), siguiendo el sketch S3 (`card()` de `index.html:450-468`; capturas `08` a `10`). Agrega **un tipo de elemento** `coin` al `PieceElement` (con `x, y, size, svg`) y un `case 'coin'` al `switch` de `composePieceCard`. La pieza del podio **no muestra el «x4» de la medallita** (CONTEXT): la moneda va sin contramarca y el número grande es el puesto («2.º»).
3. **Foto de fondo:** el sketch S3 solo dibuja la pieza sobre relieve. **Recomendación: sin foto en esta versión.** `SharePage.vue` debe ocultar los chips de foto cuando `piece.key.kind === 'achievement'` (decisión de producto a confirmar, ver preguntas).
4. `pieceCardFontSpecs()` ya pide los pesos de Montserrat 800/900 y Geologica: sumar los tamaños nuevos que use la rama y mantener `ensureFonts` **antes** de medir.

### Barra, «Mis hazañas», aviso, ruta
- **Barra** (`MiTemploHeader.vue`): reemplazar `<VeteranSeal>` y la línea `mth__tenure` por una fila `AchievementMedals` (cuatro monedas de 34 px con 3 px de separación, `gap` del sketch) debajo del nombre; tocar cualquiera navega a `/mis-hazanas`. Cabe en el ancho que deja la barra (foto 52 px + ficha 80 px + ~194 px de columna) según el sketch. **Cuidado con la CTA de la foto** (`headerSubline` → `cta`): sin foto y con Aura prendida la barra hoy muestra «Subí tu foto y sumá Aura» donde iría la antigüedad; el sketch no dibujó ese caso. Recomendación: mantener la CTA como línea propia entre el nombre y las monedas solo para ese caso (la barra sube ~20 px para quienes no subieron foto) y simplificar `headerSubline` a `cta | null` (queda sin la rama `tenure`).
- **Datos de la barra:** un store Pinia `useAchievementsStore` (patrón de `defineStore` con `setup`), que pide `GET /achievements` al montar Mi Templo y lo comparte con «Mis hazañas» y el aviso; esqueleto con el alto final (como ya hace `mth` con `q-skeleton`, D-08 de la 214) para que no salte el layout. Con `auraVisible` falso (gimnasio sin Aura/Olimpo) **no mostrar la moneda de podio** (`podiumsEnabled: false` de la respuesta).
- **«Mis hazañas»:** página nueva `pages/MisHazanasPage.vue` (ruta `mis-hazanas`, junto a `mi-2026`), con un composable `useAchievements` que expone `cleanup()` (sin `onUnmounted` adentro, CLAUDE.md); estructura de `Mi2026Page.vue` como análogo. Cuatro tarjetas de 72 px del sketch S2 (`S2()` `index.html:426-443`), cada una con nombre, estado, descripción, barra de avance, «qué falta» y el botón «Compartir» + ficha `AuraPickup` o «Ya sumaste el +2». Para el podio, el botón va sobre el podio más reciente y debajo una lista corta de los anteriores (cada uno compartible, D-17). «Compartir» hace `pieceStore.open({ key: { kind: 'achievement', ref }, content, compact: false })` y navega a `compartir`, igual que hoy `SharePieceSplash.onShare`. Para menores no hay botón (`canShare: false`). La cuarta hazaña queda bajo el pliegue a 844 px en las tres direcciones del sketch (nota del README): si se quiere que no quede, achicar el texto descriptivo, no las monedas (CONTEXT, discreción).
- **Aviso:** `SharePieceSplash.vue` suma `isAchievement` (como `isYear`): sin compositor de imagen; muestra la pantalla oscura del sketch S4 (`S4()`: «NUEVA HAZAÑA», moneda de 170 px, título, nombre, «Compartir» + `AuraPickup`, «Ahora no») con los datos de `GET /achievements` encontrados por `ref`. Si el ítem ya no existe (cambió de escalón), no se muestra y se manda `presented` igual para que no se repita (patrón `omit`).
- **Se borra o queda sin uso (D-13):** `components/VeteranSeal.vue`, `utils/veteran-seal.ts` y su test, `utils/tenure.ts` y su test (`formatTenure` solo lo usa la barra; verificar con `grep` antes de borrar), la rama `tenure` de `headerSubline` y sus casos en `utils/__tests__/mi-templo-header.test.ts` (`:8-76`), el estilo `.mth__seal` y `.mth__tenure` de `MiTemploHeader.vue`. El job y el push de aniversarios **no se tocan**.
- **Capturas y demo:** `.docs/tools/capturas-225.1.cjs` levanta `quasar dev` y fotografía las pantallas de prueba que solo existen con `import.meta.env.DEV` (`/compartir-demo`, `pages/ShareDemoPage.vue`, `router/routes.ts:182`). **Extender**: casos `achievement` en `demo-piece.ts` (4 familias, con y sin código, podio 1.º/2.º/3.º, 5 dígitos no aplica) y un script `capturas-226.cjs` copiado del anterior (salida `.docs/capturas-226/`, `--only=<regex>`, `timeout 900`). Para la barra y «Mis hazañas» hace falta una pantalla de prueba (`/hazanas-demo`, solo desarrollo, sin sesión) con los tres alumnos del sketch (con todo, intermedio, nuevo). Los tests de «fuente» existentes (`demo-piece-source.test.ts`, `piece-cleanup-source.test.ts`) leen archivos y **cuentan comentarios**: mirar los `*-source.test.ts` vecinos antes de comentar archivos de `modules/share/`.

## Q7. Tests y validación
Ver la sección «## Validation Architecture».

## Q8. Seguridad
Ver «## Security Domain».

## Q9. Trampas
Ver «## Common Pitfalls» (incluye las lecciones de las cadenas 223 a 225.1 que aplican).

## Architecture Patterns

### System Architecture Diagram

```
                CIERRE (cada 5 min, por gimnasio activo, dentro de runNotificationQueueTickForTenant)
 notification-cron ──> runOlimpoPodiumClose(db, ctx, log, now)
        |   gamificación prendida? ── no ──> fin
        |   por (país, zona) y por tipo (week: tabla 'semana', month: tabla 'mes'):
        |      closed = olimpoPeriodWindow(tipo, zona, now, 'pasada')
        |      closed.start < launch_date  o  marca >= closed.start ── sí ──> fin (1 lectura barata)
        |      olimpoCountryEntries(...) ── mismas reglas que la pantalla (lista cerrada de Aura,
        |        privacidad, plan en vigor) ── agrupa por branchId ── olimpoTopRanks(sede, 3)
        |      INSERT ... ON DUPLICATE KEY (olimpo_podiums)  ──>  marca en tenant_settings
        v
   olimpo_podiums (tenant, tipo, período, alumno, sede, puesto, aura)

                LECTURA (alumno adulto o menor, rol member)
 Mi Templo ──> useAchievementsStore ──> GET /api/members/share/achievements
        |            loadAchievements: users.created_at | COUNT DISTINCT completed_sessions |
        |            attendance→schedules→activities.is_special | olimpo_podiums | share_pieces
        |            + reglas puras (escalón, qué falta, es nueva, refs)
        v
 MiTemploHeader (4 monedas) ──toca──> /mis-hazanas ──"Compartir"──> useSharePieceStore.open ──> /compartir
                                                                          |
        fetchShareContext(achievement, ref) -> código, link, +2 ... composePieceCard (moneda = SVG→Image)
                                                                          |
        runShare ── POST /share/events {achievement, ref, shared} ── validateRef (escalón actual
        o podio propio) ── transacción FOR UPDATE ── +2 Aura la primera vez

                AVISO (cada apertura de la app)
 GET /communications/me/prompt?pieces=1 ── resolveSplashPiece (menores fuera)
        └─ proveedor 'achievement' (1 pieza): escalón cruzado después de launch_date y no presentado,
           o podio de los 2 últimos períodos cerrados ──> SharePieceSplash(isAchievement)
           ──> evento 'presented' ──> no vuelve
```

### Recommended Project Structure
```
el-templo-api/src/
├── db/schema/olimpo-podiums.ts            # tabla nueva (+ export en schema/index.ts)
├── db/migrations/0387_olimpo_podiums.sql
├── modules/aura/olimpo-podium-rules.ts    # PURO: buildPodiumRows(entries, members, tz, top=3)
├── modules/aura/olimpo-podiums.ts         # runOlimpoPodiumClose + marca + lectura por alumno
├── modules/share/achievement-rules.ts     # PURO (hoja): pasos, ids, qué falta, es nueva
├── modules/share/achievement-summary.ts   # consultas (tenantWhere) + loadAchievements
├── modules/share/achievement-piece.ts     # registerAchievementPiece (validateRef, +2)
├── modules/share/achievement-splash.ts    # registerSplashProvider('achievement')
├── modules/shared/tenure-milestones.ts    # + completedMonths y escalón actual (puras)
└── jobs/notification-cron.ts              # + un paso en el tick (sin archivo nuevo en jobs/)
el-templo-app/src/
├── modules/share/achievement-coin.ts      # PURO: SVG de la moneda (una sola fuente)
├── modules/share/achievement-copy.ts      # PURO: nombres, «te faltan», aclaraciones
├── modules/share/achievement-api.ts       # fetchAchievements
├── modules/share/components/AchievementCoin.vue, AchievementMedals.vue
├── modules/share/useAchievements.ts       # composable con cleanup()
├── stores/useAchievementsStore.ts
├── pages/MisHazanasPage.vue               # + ruta 'mis-hazanas'
└── (cambios) piece-copy.ts, piece-card-layout.ts, compose-piece-card.ts, SharePieceSplash.vue,
    SharePage.vue (sin chips de foto), MiTemploHeader.vue
```

### Pattern 1: hechos en el servidor, palabras en la app
Igual que `GET /year`: el servidor decide qué existe y qué número vale (`null` = no hay); la app dice «Te faltan 20 sesiones para las 150». Un cambio de frase no exige deploy de la API.

### Pattern 2: una validación, tres usos
`loadAchievements` (+ reglas puras) alimenta la ruta, el `validateRef` y el proveedor de aviso: lo que la ruta no muestra como compartible tampoco se puede cobrar.

### Pattern 3: reutilizar el cálculo del Olimpo, no copiarlo
El cierre llama a `olimpoCountryEntries` y `olimpoTopRanks`. La única lógica nueva es agrupar por sede. Si cambia la lista cerrada de Aura, cambia sola para el podio (la docblock de `olimpo-tables.ts:24-28` pide una sola definición).

### Anti-Patterns to Avoid
- **Copiar `weekFilter()` o recalcular puestos con otro orden:** el podio tiene que coincidir con lo que vio el alumno en el Olimpo.
- **Archivo nuevo en `src/jobs/` para el cierre:** dispara CON-04 y suma un cron; el precedente es un paso del tick.
- **Escribir filas «ya presentadas» por alumno desde el GET del aviso** (ver §Q5).
- **`rank` como nombre de columna** (reservada).
- **Texto en la API** (nombres de monedas, «te faltan…»).
- **Texto dentro del SVG de la moneda:** no toma las fuentes de la página; el número va aparte.
- **Dibujar monedas con dos implementaciones** (SVG para la interfaz y `Path2D` para el lienzo).
- **Aceptar en `validateRef` cualquier escalón ya ganado:** abre el cobro de +2 por escalón viejo.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Aura «una vez por pieza» | un contador propio | `recordShareEvent` + `share_pieces` + UNIQUE del libro | ya resuelve concurrencia y doble toque (`service.ts:316-377`) |
| Qué Aura cuenta y quién figura | otra suma del libro o otra regla de visibilidad | `olimpoCountryEntries` + `olimpoTable("semana"/"mes")` | misma puerta de privacidad y misma lista cerrada que la pantalla |
| Puestos y empates | otro orden o numeración | `olimpoTopRanks(entries, 3)` / `rankAll` | 1, 1, 3 y todos los empatados, igual que el Olimpo |
| Límites de semana y mes por zona | restar 7 o 30 días | `olimpoPeriodWindow(kind, tz, now, 'pasada')` | Madrid, febrero y el cambio de hora |
| Que no corra dos veces | un lock propio | UNIQUE de la tabla + marca en `tenant_settings` con el patrón `claimNoticeWeek` | probado con carreras (aviso del lunes) |
| Hitos de antigüedad | otra cuenta de meses | `modules/shared/tenure-milestones.ts` (`addMonthsClamped`, `isMilestone`) | una definición para el job, la línea de asistencia y la medallita |
| Menores y rol | otra edad | `resolveEligibleViewer` / `isMinor` | fecha local de la sede, sin fecha = adulto |
| Link y utm | armar la URL | `buildPieceShareUrl` | ya trae `utm_content=achievement-<ref>` |
| Compartir con el menú del teléfono | `@capacitor/share` directo | `runShare` / `sendImage` | descarga, cancelado, archivo temporal |
| Cargar imágenes y fuentes | `new Image()` suelto | `loadImage`, `ensureFonts`, `canvasToJpegBlob`, `releaseImage` | timeouts y memoria de iOS |
| Ficha «+2 AURA» | otra ficha | `AuraPickup.vue` | una sola señalización del Aura |

**Key insight:** casi todo lo difícil (concurrencia, privacidad, Aura única, link, empates, zonas horarias, quién figura) ya está resuelto. Lo nuevo de verdad son la tabla de podios, el paso de cierre, las reglas de escalones y el dibujo de la moneda.

## Common Pitfalls

### Pitfall 1: tabla nueva, seis lugares y no cinco
**What goes wrong:** se actualiza `tenant-tables.ts` y `tenant-tables.test.ts` y CI cae por los otros. **How to avoid:** hacer los seis de la tabla de §Q1 en el mismo commit y `grep -rn "gymOwnedChecked\|MODULOS_DECLARADOS\|GYM_OWNED_TABLES.length\|schemaTables.size" el-templo-api/test` antes de cerrar. **Warning signs:** CI rojo en `0192-0195-tenant-columns`, `0196-tenant-unique-contracts` o en un test que cuenta filas de otra tabla (falta `TABLES_TO_CLEAN`).

### Pitfall 2: el podio no coincide con el Olimpo
**What goes wrong:** el cierre usa otra Aura, otro orden o los puestos de todo el país en vez de los de la sede. **How to avoid:** `olimpoCountryEntries` + agrupar por `branchId` + `olimpoTopRanks(grupo, 3)`; un test que siembra el libro y compara el podio guardado con `OlimpoService.getBoard({ tabla: 'semana', periodo: 'pasada', sede: <id> })`. **Warning signs:** alguien en el 4.º puesto de la pantalla con medalla de podio, o la inversa.

### Pitfall 3: la marca avanza antes que las filas
**What goes wrong:** si se reclama el período antes de insertar (como el aviso del lunes) y falla el insert, ese período se pierde. **How to avoid:** insertar (idempotente), **después** marcar; los tests incluyen una corrida que falla a mitad y otra que repara. **Warning signs:** períodos sin filas pese a haber Aura.

### Pitfall 4: ciclos de importación del módulo `share`
`piece-kinds.ts` importa `year-piece.ts` y registra al pie; `splash-providers.ts` importa `service.ts`, que importa `piece-kinds.ts`. **How to avoid:** `achievement-piece.ts` se registra desde una función llamada al pie de `piece-kinds.ts` (junto a `registerYearPiece()`, `:76`), `achievement-splash.ts` se importa desde `prompt-service.ts:77`, y ninguno importa `service.ts` ni `splash-providers.ts` salvo el segundo a `splash-providers`. `achievement-rules.ts` y `olimpo-podium-rules.ts` son **hojas sin imports**. **Warning signs:** «ya registrado» o un `Map` de proveedores `undefined` según quién cargue primero.

### Pitfall 5: `validateRef` demasiado generoso
Ver §Q3: solo el escalón **actual** o un podio propio. Un test debe probar que con 200 sesiones el ref de 25 da 400 y que el ref de otro alumno (podio de otro) da 400.

### Pitfall 6: el aviso paga el cálculo en cada apertura
Ver §Q5: cortar barato (filas presentadas, módulo apagado), una consulta por familia y en paralelo.

### Pitfall 7: sesiones de Mi Templo ≠ medallita
Ver §Q4(b). Anotarlo en el UAT con un alumno de doble check-in.

### Pitfall 8: las especiales empiezan en julio
No escribir «desde mayo de 2026» en la medallita de especiales: esa aclaración es solo de sesiones.

### Pitfall 9: SVG en canvas sin tamaño o con texto
Una imagen SVG sin `width`/`height` explícitos no se dibuja bien en WebKit; el texto de un SVG-imagen no usa las fuentes de la página. **How to avoid:** tamaño explícito, número aparte, probar en teléfono real (UAT) y en el Chrome de las capturas. **Warning signs:** moneda de 0 px o número con tipografía de sistema.

### Pitfall 10: tests con fechas y zonas
`reference_test_shifts_utc_vs_tz_sede`: nunca `toISOString()` contra columnas «día local de sede»; usar `todayInTz(<tz de la sede del fixture>)` y el `now` inyectable del cierre. Sedes de otra zona (Auckland) rompen los domingos desde las 08:00 de Buenos Aires si se siembra con la semana de BA. Nada de fechas fijas en la ventana de períodos (`reference_test_arpu_dependiente_del_calendario`). La fecha de estreno se **fija en cada test** (UPDATE de `tenant_settings`); el default es «hoy».

### Pitfall 11: ids de `users` en tests
Nunca un id literal: resolver el alumno desde la base (`feedback_test_user_id_nunca_hardcodeado`).

### Pitfall 12: lecciones de las cadenas 223 a 225.1 que aplican (`prompt-ejecutor-225.1.md`, `reglas-ejecutor-225.1.md`)
- Tests de la API de integración **solo en CI**; los unitarios con `vitest -c vitest.config.unit.ts`; en foreground con `timeout`; sin `run_in_background` ni `pgrep`.
- `check.sh api|app` debe terminar en «nuevos 0» (**re-guardar las bases con `--base` al empezar**: el HEAD cambió desde la 225); `pnpm lint:tenant` = 0 sin tocar la allowlist; la API no tiene ESLint (usa `prettier --check`); `vue-tsc` no está en el `node_modules` de la app (lo usa `check.sh` desde `el-templo-web`).
- Faltan `sharp` y `@fastify/rate-limit` en el `node_modules` de la API: usar `vi.mock` si un unit los importa de rebote.
- `vi.resetModules()` no reinicia lo que devuelve `importOriginal`: registrar otra pieza o proveedor ya registrado choca («ya registrado»).
- Los `*-source.test.ts` cuentan comentarios; `year-layout.ts` no puede nombrar `document`, `window` ni `getContext`.
- El `fakeDb` de los unitarios **no evalúa el `where`**: que las ventanas y el aislamiento de tenant se respeten solo lo prueba la integración; escribirla para que un cálculo que ignore la ventana falle.
- Hay una **foto dorada** del layout del año (`year-layout-golden.test.ts` y su `.snap`, 165 casos) y los tests del año no se editan; esta fase no debe mover un píxel del año ni de semana/mes/invitación. Si se toca `piece-card-layout.ts`, correr esos snapshots. **Nunca `-u`.**
- Al revertir una mutación no usar `git checkout -- <archivo>` con cambios sin commitear. `tsc -p tsconfig.test-check.json` pide `NODE_OPTIONS=--max-old-space-size=8192`.
- `prettier --write` solo sobre archivos propios (reformatea líneas ajenas) y antes de commitear tests; el pre-commit no siempre los formatea.
- Voseo, «sesión» (nunca «clase»), sedes por calle y sin cantidades fijas de sedes, «ranking», «promo» y «Wrapped» prohibidos; paleta cálida sin azul; sin CDN; commits `tipo(226-NN): …` con `Co-Authored-By`; sin push, sin instalar, sin bump de versión, sin tocar `STATE.md`/`ROADMAP.md`/`REQUIREMENTS.md`; el worktree de la app tiene `node_modules` propio (no tocarlo).
- `SharePage.vue` no tiene tests de montaje: lo de pantalla se mira en las capturas y en el UAT.

## Code Examples

### Registro del tipo `achievement` (forma; sigue a `year-piece.ts`)
```typescript
// Source: patrón de el-templo-api/src/modules/share/year-piece.ts
export function registerAchievementPiece(): () => void {
  return registerPieceKind({
    kind: "achievement",
    ledgerDescription: "Compartiste una hazaña",
    validateRef: async (db, ctx, userId, ref) => {
      const parsed = parseAchievementRef(ref);
      if (parsed === null) return false;
      const today = await branchToday(db, ctx, userId);
      return isShareableNow(await loadAchievementFacts(db, ctx, userId, today), parsed);
    },
  });
}
```

### Reglas puras (forma)
```typescript
export const SESSION_STEPS = [25, 50, 100, 150, 200] as const;
export const SPECIAL_STEPS = [1, 5, 10, 25] as const;

export function currentStep(steps: readonly number[], count: number): number | null {
  let best: number | null = null;
  for (const step of steps) if (count >= step) best = step;
  return best;
}
/** Nueva = el escalón de hoy es mayor que el que tenía antes de la fecha de estreno. */
export function isNewStep(now: number | null, beforeLaunch: number | null): boolean {
  return now !== null && (beforeLaunch === null || now > beforeLaunch);
}
export function achievementRef(family: 1 | 2 | 3 | 4 | 5, dato: number): number {
  return family * 1_000_000 + dato;
}
```

### Cierre de un período (forma)
```typescript
// Source: patrón de olimpo-push.ts (runOlimpoWeeklyNotice) con orden inverso: insertar y recién marcar
const closed = olimpoPeriodWindow(table.period, timezone, now, "pasada");
if (closed.start < launchDate || (await readClosedMark(db, ctx, markKey)) >= closed.start) continue;
const { members, entries } = await olimpoCountryEntries(db, ctx, {
  country, timezone, table, period: "pasada", now,
});
const rows = buildPodiumRows(entries, members, timezone, 3); // agrupa por branchId + olimpoTopRanks
for (const row of rows) {
  await db.insert(schema.olimpoPodiums)
    .values(tenantValues(ctx, { ...row, periodKind: kind, periodStart: closed.start }))
    .onDuplicateKeyUpdate({ set: { userId: row.userId } });
}
await advanceClosedMark(db, ctx, markKey, closed.start);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Sello de veterano + línea «N meses en El Templo» | Cuatro monedas con nombre y pantalla «Mis hazañas» | D-13 (esta fase) | Se borra `VeteranSeal.vue`, `veteran-seal.ts`, `tenure.ts` y la rama `tenure` de `headerSubline` |
| Puesto del Olimpo siempre recalculado | Podios guardados al cierre (desde el estreno) | D-08 (esta fase) | Tabla `olimpo_podiums` y un paso nuevo del tick |
| `achievement` valor sin registrar (`SHARE_PIECE_AURA = null`) | Pieza registrada con +2 una vez por escalón o podio | D-18 (esta fase) | Cambian 4 aserciones de tests (§Q3) |
| Piezas de la 223 (mapa, rutas) | Formato del resumen (crema, relieve, franja) | 225.1 | La pieza de hazaña nace en el formato vigente |

**Deprecated/outdated:** la lechuza del sketch 059 para «La Histórica» (D-25: símbolo de tiempo). Las capturas de `.planning/sketches/059-mis-hazanas/capturas/` muestran los nombres viejos.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Esquema de ids `familia × 1.000.000 + dato` (podio con `YYMMDD`/`YYMM`) | §Q3 | Indiferente técnicamente; si se prefiere otro, cambia una constante y los tests |
| A2 | La fecha de estreno por gimnasio en `tenant_settings`, fijada por la primera corrida, decide «es nueva» (descarta la línea de base por alumno) | §Q5 | Si Franco quiere un día de estreno explícito, es el mismo valor escrito a mano |
| A3 | El período en curso el día del estreno no cuenta para el podio (solo períodos que empiezan después) | §Q1 | Alumnos que ganen el podio de la semana del estreno no lo ven; la alternativa es contar desde el último cierre |
| A4 | El aviso del podio solo para los dos últimos períodos cerrados | §Q5 | Un podio de hace más de una semana (o un mes) no avisa; sigue compartible en «Mis hazañas» |
| A5 | Prioridad `achievement = 0` frente al resumen del año y a semana/mes | §Q5 | Si la 227 ocupara muchas aperturas, un podio puede vencer sin aviso |
| A6 | Sesiones = días distintos (D-05), no las filas que muestra Mi Templo | §Q4(b) | Un alumno puede ver más sesiones en Mi Templo que en la medallita |
| A7 | Las visitas Wellhub a una actividad especial cuentan (son filas de `attendance`) | §Q4(c) | Se infla la medallita de especiales con visitas de plataformas externas |
| A8 | Sin foto de fondo en la pieza de hazaña | §Q6 | Si Franco la quiere, hace falta un segundo layout con foto |
| A9 | Bronce y cobre en vez de oro; los tonos exactos se confirman en teléfono | §Q6 | La moneda puede competir con la ficha dorada del Aura |
| A10 | Un cierre que se pierde por una caída de más de un período se acepta | §Q1 | Un período sin podios guardados |
| A11 | Costo de ~5 consultas por apertura del proveedor es aceptable (no medido) | §Q5 | Latencia extra en `me/prompt` |
| A12 | La pieza no pide caso ISO-03 (prefijo `/api/members/share` fuera de los 8 cubiertos) | §Q1 | Un caso más en la batería ISO-03 si CI lo exige |
| A13 | La CTA «Subí tu foto» queda como línea propia entre el nombre y las monedas | §Q6 | Barra algo más alta sin foto; es decisión de diseño |
| A14 | Moneda de podio oculta si el gimnasio no tiene Aura/Olimpo | §Q6 | Un gimnasio sin Olimpo vería «x0» para siempre |
| A15 | 0387 es el próximo número libre (hay otra fase chica que podría pedir 0387+) | §Q2 | Choque de numeración si se planifican en paralelo |

## Open Questions

1. **¿Cómo se ve la barra de quien no tiene foto?**
   - Se sabe: hoy muestra «Subí tu foto y sumá Aura» donde iría la antigüedad; el sketch no dibujó ese caso.
   - No se sabe: si Franco prefiere la barra más alta o que la CTA se mueva a otro lado.
   - Recomendación: línea propia entre el nombre y las monedas (A13).
2. **¿Qué pasa con el puesto de quien se oculta o cambia de sede después del cierre?**
   - Se sabe: el podio guardado manda; la pantalla del Olimpo recalcula con el estado de hoy.
   - Recomendación: aceptado, anotado en el UAT.
3. **¿Cuánto cuesta el proveedor de aviso en producción?**
   - No se midió. Recomendación: loguear la duración en la primera semana y recortar si hace falta.

## Environment Availability

Fase de código y configuración sin dependencias externas nuevas. Los tests de integración de la API necesitan MySQL y **corren solo en CI** (la regla de la cadena los prohíbe localmente; no se verificó MySQL local). `vue-tsc` no está en el `node_modules` de la app: el chequeo de tipos va por `bash .docs/tools/check.sh <api|app|admin>`. Las capturas usan el Chrome de Windows sin ventana (`/mnt/c/Program Files/Google/Chrome/Application/chrome.exe`) y `quasar dev` de la app; no se probó la disponibilidad en esta investigación. Las consultas de medición contra producción son de solo lectura vía `.docs/tools/prodq.sh`, a cargo de quien lo autorice.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework API | Vitest contra MySQL real (`eltemplo_test`), `test/helpers.ts` y `test/share/_helpers.ts`; la integración corre **solo en CI** |
| Unit API | `el-templo-api/vitest.config.unit.ts` (`test/unit/**/*.test.ts`), corre local sin base |
| Framework app | Vitest, `environment: 'node'` (sin `@vue/test-utils`); de a un archivo, en primer plano |
| Quick run (API unit) | `cd /home/franco/projects/et-compartir-logros/el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/<archivo>.test.ts` |
| Quick run (app) | `cd /home/franco/projects/et-compartir-logros/el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/<archivo>` |
| Tipos | `bash /home/franco/projects/et-compartir-logros/.docs/tools/check.sh <api\|app\|admin>` → «nuevos 0» (**re-guardar con `--base` al empezar**; bases de la 225.1: api 5, app 8, admin 43) |
| Tenancy local | `cd el-templo-api && timeout 300 pnpm lint:tenant` = 0, sin entradas nuevas en `tenant-lint-allowlist.json` |
| Lint | app: `node_modules/.bin/eslint -c ./eslint.config.js <archivos>`; API: `prettier --check <archivos>` |
| Full suite | CI (lo informa Franco; no se consulta GitHub; CI verde no autoriza push) |

### Phase Requirements → Test Map

| Req | Behavior | Test Type | Automated Command | File Exists? |
|-----|----------|-----------|-------------------|-------------|
| HZ-01 | Escalones de sesiones/especiales/antigüedad: bordes (24/25, 199/200, 2 y 3 meses, 11→12 meses, 24→25 meses), `nextStep`/`missing`, último escalón de sesiones, `isNewStep` con y sin escalón previo | unit API | `test/unit/share-achievement-rules.test.ts` | ❌ Wave 0 |
| HZ-01 | `achievementRef`/`parseAchievementRef` ida y vuelta, familia 0 o 6, dato 0, fecha imposible, lunes que no existe | unit API | mismo archivo | ❌ Wave 0 |
| HZ-01 | `completedMonths` y escalón actual de antigüedad: 31 de enero + 1 mes, año bisiesto, alta futura, importado 03-16 | unit API | `test/unit/shared-tenure-milestones.test.ts` (ampliar o crear según exista) | ❌ revisar |
| HZ-02 | `buildPodiumRows`: 1, 1, 3; 1, 2, 2, 2 (todos los empatados entran); sede con 1 solo alumno; `branchId` nulo se descarta; zona ajena se filtra; sin Aura no hay fila | unit API | `test/unit/olimpo-podium-rules.test.ts` | ❌ Wave 0 |
| HZ-02 | Cierre contra la base: guarda semana y mes; idempotente (segunda corrida y dos a la vez); caída (tick tardío cierra); período anterior al estreno no se guarda; marca avanza solo después de insertar; falla a mitad y reparación; módulo de Aura apagado; Madrid y Auckland (zona propia); otro gimnasio no cruza; oculto, menor, sin plan y equipo no figuran; sede distinta separa los rankings | integración (CI) | `test/aura/olimpo-podium-close.test.ts` | ❌ Wave 0 |
| HZ-02 | El podio guardado coincide con `OlimpoService.getBoard(tabla semana, periodo pasada, sede)` | integración (CI) | mismo archivo | ❌ Wave 0 |
| HZ-02 | Migración: columnas, UNIQUE, FK en cascada, `podium_place` | integración (CI) | `test/migrations/0387-olimpo-podiums.test.ts` (modelo `0383-share-pieces.test.ts`) | ❌ Wave 0 |
| HZ-03 | `GET /achievements`: adulto con 110 sesiones/3 especiales/25 meses → valores exactos; sin datos → todo gris; menor → `canShare:false` y sin refs; no-alumno → `eligible:false` sin datos; días distintos con dos check-ins el mismo día; aislamiento entre gimnasios; `podiumsEnabled` | integración (CI) | `test/share/achievements.test.ts` | ❌ Wave 0 |
| HZ-04 | `validateRef`: solo el escalón actual (200 sesiones: ref de 25 → 400); podio de otro alumno → 400; ref mal formado → 400; un martes como podio de semana → 400 | integración (CI) | `test/share/achievement-events.test.ts` | ❌ Wave 0 |
| HZ-04 | Aura: `shared` acredita 2 la primera vez y 0 la segunda; dos pedidos a la vez → un solo movimiento; escalón nuevo → otro +2; gamificación apagada → 0; el +2 no suma al Olimpo | integración (CI) | mismo archivo | ❌ Wave 0 |
| HZ-04 | `achievement` registrado, `SHARE_PIECE_AURA.achievement === 2`, invitación sigue `null` | unit API | `test/unit/share-piece-kinds.test.ts` (ampliar: `:66-70`, `:185-194`) | ✅ cambia |
| HZ-04 | `events.test.ts:369-373` sigue en 400 con `ref: 1` | integración (CI) | `test/share/events.test.ts` | ✅ revisar |
| HZ-05 | Proveedor: nada por lo ganado antes de la fecha de estreno; escalón cruzado después → una pieza; uno por apertura; podio de los dos últimos períodos; ya presentado no vuelve; menor no; corte barato | unit + integración | `test/unit/share-splash-providers.test.ts` (ampliar), `test/share/achievement-splash.test.ts` | ✅ ampliar / ❌ Wave 0 |
| Tenancy | Entrada de manifiesto y `ENTRADAS_BASELINE` 658; 149/154/149/149 y `MODULOS_DECLARADOS` | tenancy (CI) | `test/tenancy/iso-01-manifiesto.test.ts`, `test/db/tenant-tables.test.ts`, `0192-0195…`, `0196…` | ✅ actualizar |
| HZ-06 | `achievement-coin`: SVG con `width`/`height`, sin `<text>`, determinista por familia, gris vs ganada, tamaños | unit app | `src/modules/share/__tests__/achievement-coin.test.ts` | ❌ Wave 0 |
| HZ-06 | `achievement-copy`: nombres de D-24, singular/plural, «te faltan», «Contamos desde mayo de 2026» solo en sesiones, voseo, sin «clase»/«ranking» | unit app | `__tests__/achievement-copy.test.ts` | ❌ Wave 0 |
| HZ-06 | `headerSubline` sin rama `tenure`; se borran los tests del sello y de `formatTenure` | unit app | `src/utils/__tests__/mi-templo-header.test.ts` (editar) | ✅ editar |
| HZ-07 | Layout de la pieza de hazaña: moneda dentro del lienzo, nada en y < 250 ni > 1580, número de 3 cifras entra, pie del podio, sin «x4» en el podio | unit app | `__tests__/piece-card-layout-achievement.test.ts` | ❌ Wave 0 |
| HZ-07 | `composePieceCard` con la moneda: `drawImage` con la moneda en las coordenadas del layout, rechaza si la moneda no carga, libera todo en `finally` | unit app | `__tests__/compose-piece-card-achievement.test.ts` (con `helpers/fake-canvas.ts`) | ❌ Wave 0 |
| HZ-07 | `pieceCardOf(achievement)` y `achievementFamilyOf(ref)` coinciden con la API; `piece-copy.test.ts:299` | unit app | `__tests__/piece-copy.test.ts` | ✅ cambia |
| HZ-06/07 | Fuente de `MisHazanasPage`, `AchievementMedals`, store y composable (sin `console.*`, sin `onUnmounted` en composables, URLs liberadas, sin «ranking») | fuente app | `__tests__/mis-hazanas-source.test.ts` | ❌ Wave 0 |
| Aspecto real: moneda en teléfono, tamaño de barra, número en la contramarca, márgenes de Instagram, +2 visible, aviso | — | **manual** (teléfono real, capturas) | `.docs/tools/capturas-226.cjs` | `226-UAT.md` |

### Sampling Rate
- **Per task commit:** `check.sh` del componente tocado («nuevos 0») + el test nuevo o tocado + `pnpm lint:tenant` si toca consultas, rutas o la tabla + `prettier --check`/eslint de lo tocado.
- **Per wave merge:** el orquestador corre los tres `check.sh`, revisa que el worktree quede limpio, repite `grep -rn "ENTRADAS_BASELINE\|gymOwnedChecked\|MODULOS_DECLARADOS" el-templo-api/test` y corre `src/modules/share` + `progression/pages/__tests__` + `src/stores` de la app (54 archivos y 1292 tests al cierre de la 225.1: partir del número real que dé la corrida).
- **Phase gate:** CI verde en la API (lo informa Franco) + `226-UAT.md` en teléfono + capturas.

### Wave 0 Gaps
- [ ] `test/unit/share-achievement-rules.test.ts`, `test/unit/olimpo-podium-rules.test.ts`
- [ ] `test/aura/olimpo-podium-close.test.ts`, `test/migrations/0387-olimpo-podiums.test.ts`
- [ ] `test/share/achievements.test.ts`, `test/share/achievement-events.test.ts`, `test/share/achievement-splash.test.ts`
- [ ] App: `achievement-coin.test.ts`, `achievement-copy.test.ts`, `piece-card-layout-achievement.test.ts`, `compose-piece-card-achievement.test.ts`, `mis-hazanas-source.test.ts`
- [ ] Re-guardar las bases de tipos: `check.sh api --base`, `app --base`, `admin --base`
- [ ] Medir (solo lectura, por quien lo autorice) cuántas sedes tienen pocos alumnos con Aura por semana, para ver qué tan fácil es el podio (pregunta 1 a Franco)
- [ ] Sin framework nuevo que instalar

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | sí | `fastify.authenticate` en el `onRequest` de `shareMemberRoutes` |
| V3 Session Management | no | sin cambios |
| V4 Access Control | sí | alumno, rol y tenant salen de `request.user`/`request.scope`; `tenantWhere` en toda consulta; ningún id de persona en el payload; `olimpo_podiums` strict |
| V5 Input Validation | sí | JSON schema de Fastify (`kind` enum, `ref` entero 0-99.999.999); `parseAchievementRef` y `validateRef` del lado del servidor |
| V6 Cryptography | no | sin cambios |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cobrar +2 por una hazaña que no se ganó (ref inventado) | Tampering | `validateRef` recalcula del lado del servidor: escalón actual o fila propia de `olimpo_podiums` (T-223-10) |
| Cobrar +2 por escalones viejos ya superados | Tampering | `validateRef` solo acepta el escalón actual (D-16) |
| Doble toque o dos pedidos a la vez | Tampering | `FOR UPDATE` + UNIQUE del libro (ya hecho) |
| Podio de otro alumno | Elevation / Spoofing | La consulta del `validateRef` filtra por `userId` del token y `tenantWhere` |
| Fuga entre gimnasios | Information disclosure | `tenantWhere`/`tenantValues`, strict en `olimpo_podiums`, manifiesto ISO-01 |
| Alumno oculto o menor que aparece como ganador | Information disclosure | El cierre usa `olimpoCountryEntries`, la misma puerta de privacidad de la pantalla; menores no figuran ni reciben aviso ni botón (D-20) |
| Datos de menores | Information disclosure | `canShare: false` para menores: ven sus monedas pero sin refs compartibles ni aviso; la pieza no lleva nombre ni foto (D-34 de la 223) |
| Abuso de la ruta de lectura (4 consultas) | DoS | `RATE_LIMITS.shareAchievements` por IP |
| Doble cierre o cierre de otro gimnasio | Tampering | UNIQUE `(tenant_id, period_kind, period_start, user_id)` + marca por gimnasio en `tenant_settings` |
| Datos de otros en la pieza | Information disclosure | La pieza no lleva nombre, sede ni puestos de otros; el pie del podio solo trae las fechas |
| `v-html` con contenido del servidor | Tampering (XSS) | El SVG de la moneda lo genera nuestro código con parámetros acotados (familia, metal, tamaño); nunca texto del servidor |

## Project Constraints (from CLAUDE.md)

- Logs: API con `request.log`/`app.log` (Pino); apps con `createLogger()` de `src/utils/logger.ts`. Nunca `console.*`.
- TypeScript sin `any`; `unknown` + narrowing; `catch (err: unknown)` con `instanceof Error`.
- Rutas nuevas de la API con tests de integración en `el-templo-api/test/` (corren en CI).
- Cambios de base: schema Drizzle + SQL a mano en el mismo commit; **nunca `drizzle-kit migrate` ni `db:push`** en trabajo commiteado; sin `;` dentro de comentarios SQL; sin datos de prueba en la migración.
- Variables de entorno nuevas: actualizar `.env.example` (esta fase no suma ninguna).
- Pinia con `defineStore` + `setup`; composables con `cleanup()` y sin `onUnmounted` adentro.
- Patrón de servicios con fachada para los complejos (`edit-service.ts`): no aplica, los módulos son chicos.
- Pre-commit Husky + lint-staged (Prettier): si falla, arreglar y hacer un commit **nuevo**.
- Plan Mode Review y delegación a subagentes: el orquestador (modelo caro) planifica y los planes se ejecutan con `gsd-executor` en sonnet, secuencial, un plan por ola, con verificación (worktree limpio, typecheck, lint) después de cada plan; los ejecutores corren tests solo en primer plano con timeout, prohibido `run_in_background`; pasar las lecciones acumuladas en el prompt.
- Memorias de Franco que mandan: sin push sin preguntar, sin SSH, sin deploys manuales de frontend, sin instalar dependencias, nunca `git add -A`, sin bump de versión en fases GSD, sedes por su calle sin cantidades fijas, vocabulario de la narrativa (nada de «ranking», «clase», «promo», «Wrapped»), colores cálidos sin azul y sin CDN, tests de integración solo en CI, sin fechas de estreno como decisión, sin ids de `users` hardcodeados en tests.
- Skills del repo: `el-templo-db-migrations` (leído: migraciones a mano, runner propio, trampa del `;`, host compartido staging/prod) y `el-templo-change-control` (no leído a fondo para esta investigación: el planificador debe leerlo antes de cerrar los planes) [SUPUESTO].

## Sources

### Primary (HIGH confidence) — código leído en este worktree (`HEAD d4db0f7c5`)
- `el-templo-api/src/modules/aura/{olimpo-tables,olimpo-rank,olimpo-period,olimpo-week,olimpo-totals,olimpo-service,olimpo-push,amounts}.ts`
- `el-templo-api/src/modules/scheduling/community-service.ts` (`olimpoMemberRows`)
- `el-templo-api/src/modules/share/{types,piece-kinds,service,routes,schemas,splash-providers,year-piece,year-splash,year-summary,session-rows}.ts`; `modules/communications/{prompt-service,schemas}.ts`
- `el-templo-api/src/modules/shared/{tenure-milestones,rate-limits,date-utils}.ts`; `jobs/{notification-cron,weekly-board-close,tenure-milestones}.ts`; `modules/progression/routes.ts`; `modules/analytics/especial-report-service.ts`
- `el-templo-api/src/db/{tenant-tables.ts,schema/{share-pieces,attendance,completed-sessions,tenants}.ts,migrations/0383_share_pieces.sql,0385_*.sql}`
- `el-templo-api/test/{tenant-manifest.ts,tenancy/iso-01-manifiesto.test.ts,tenancy/con-04-crons-per-tenant.test.ts,db/tenant-tables.test.ts,migrations/0192-0195-tenant-columns.test.ts,migrations/0196-tenant-unique-contracts.test.ts,helpers.ts,fixtures/second-tenant.ts,aura/olimpo-push.test.ts,share/events.test.ts,unit/share-piece-kinds.test.ts}`
- `el-templo-app/src/components/{MiTemploHeader,VeteranSeal}.vue`, `utils/{mi-templo-header,tenure,veteran-seal,canvas-compose}.ts`, `modules/share/{types,piece-copy,piece-spec,compose-piece-card,piece-card-layout,present-piece,share-flow}.ts`, `modules/share/components/SharePieceSplash.vue`, `pages/SharePage.vue`, `stores/useSharePieceStore.ts`, `router/routes.ts`, `vitest.config.ts`
- `.planning/phases/226-*/226-{CONTEXT,DISCUSSION-LOG}.md`, `.planning/phases/225-*/225-RESEARCH.md`, `225.1-CONTEXT.md`, `225.1-UAT-RESPUESTAS.md`, `.planning/sketches/059-mis-hazanas/{README.md,index.html,capturas/}`, `.planning/compartir-logros/MILESTONE.md`
- `.docs/tools/{prompt-ejecutor-225.1,reglas-ejecutor-225.1}.md`, `capturas-225.1.cjs`, `check.sh`; `CLAUDE.md`; `.claude/skills/el-templo-db-migrations/SKILL.md`
- Memorias: `reference_tabla_gym_owned_nueva_cinco_conteos`, `reference_gates_tenancy_ruta_job_nueva`, `reference_tests_enum_termina_en`, `reference_test_shifts_utc_vs_tz_sede`, `reference_drizzle_enum_column_name`, `reference_drizzle_select_unqualified_columns`, `feedback_no_semicolon_in_sql_comments`, `feedback_test_user_id_nunca_hardcodeado`, `feedback_vocabulario_narrativa_templo`, `feedback_sedes_por_calle`

### Secondary / Tertiary
- Datos de producción del 2026-12-11 aportados por el orquestador (especiales, antigüedad, sesiones). Ninguna fuente externa: no se consultó la web ni Context7 (todo es código propio del repo).

## Metadata

**Confidence breakdown:**
- Modelo de piezas, Aura y gates de tenancy: HIGH — leído con líneas; los cambios son pocos y acotados.
- Olimpo, empates, sede y zona: HIGH — leído el código de la pantalla y del aviso.
- Cierre, marca y estreno: MEDIUM — diseño propio apoyado en el precedente del aviso; el caso de una caída de más de un período es una decisión aceptada.
- Dibujo de la moneda en canvas: MEDIUM — SVG como imagen es estándar pero solo se confirma en teléfono (WebKit).
- Costo del proveedor de aviso: LOW-MEDIUM — no medido.

**Research date:** 2026-12-11
**Valid until:** 2026-12-18 (el HEAD de la rama y la numeración de migraciones se mueven; re-verificar el número 0387, los conteos de tenancy, `ENTRADAS_BASELINE` y las bases de tipos al planificar)

## Preguntas abiertas para Franco

(Las que son de producto, en lenguaje llano. Ninguna frena la planificación: cada una trae la opción recomendada.)

1. **El podio en una sede con poca gente.** Hoy el Olimpo muestra a cualquiera que haya sumado algo de Aura. Si una semana en una sede solo tres alumnos sumaron Aura (aunque sea 5 puntos cada uno), los tres quedan en el podio y se llevan la moneda. ¿Está bien, o querés un mínimo (por ejemplo, que se hayan sumado al menos 5 alumnos o que el Aura sea de al menos cierto número)? **Recomendación:** sin mínimo, así lo que ve el alumno en el Olimpo coincide con su moneda.
2. **Los que no aparecen en el Olimpo.** Quien se ocultó en la comunidad (o no tiene plan en vigor) no figura en el Olimpo y por lo tanto **no puede ganar el podio** aunque sume mucho Aura. Se queda con «x0». ¿Está bien? **Recomendación:** sí, es lo coherente con la privacidad que eligió.
3. **Las sesiones de Mi Templo y la moneda.** La moneda cuenta **días** con sesión: si alguien entrenó dos veces el mismo día, cuenta uno. Mi Templo, en cambio, muestra la cantidad de sesiones registradas, que puede ser un poco mayor. Ejemplo: Mi Templo dice «102» y la moneda todavía no llegó a «100». ¿Dejamos los días (como decidiste) o igualamos con el número de Mi Templo? **Recomendación:** días, como decidiste y como el resumen del año.
4. **Visitas de Wellhub a una actividad especial.** Quien viene con Wellhub a «Verticales» queda anotado como asistencia. ¿Cuenta para «La Aventurera»? **Recomendación:** sí, es una asistencia a la actividad (si no, habría que filtrarlas).
5. **Foto propia en la pieza de la hazaña.** Las piezas de semana y mes dejan poner una foto de fondo. En la hazaña la moneda va grande en el centro del relieve y el sketch no pensó en foto. ¿Sin foto en esta versión? **Recomendación:** sin foto; el alumno elige entre los tres relieves.
6. **La barra de quien no subió foto.** Hoy ahí dice «Subí tu foto y sumá Aura» en el lugar donde iba la antigüedad. Con las monedas, ese texto quedaría entre el nombre y las monedas y la barra se ve un poco más alta solo para esos alumnos. ¿Lo dejamos así? **Recomendación:** sí; es la forma de no perder la invitación a subir la foto.
7. **Avisos de podio atrasados.** Si un alumno no abre la app en dos semanas, ¿le avisamos igual del podio de hace dos semanas? **Recomendación:** no; el aviso solo sale por el último período cerrado (la última semana o el último mes). El podio viejo se sigue viendo y compartiendo en «Mis hazañas».
8. **Colores.** Propuesta: bronce en los escalones bajos y cobre en los altos, sin oro para no competir con la ficha dorada del Aura. Se confirma mirando las monedas en un teléfono real.

Aviso aparte para el orquestador (no es de Franco): la migración propuesta es **0387**; hay otra fase chica pendiente (motivos nuevos de regalo de Aura del estiramiento) que también habla de «0387+». Si se planifican las dos, repartir el número antes de escribir el SQL.
