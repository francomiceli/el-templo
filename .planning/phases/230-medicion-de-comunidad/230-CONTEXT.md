# Phase 230: Medición de comunidad — uso por día, solo desde la API - Context

**Gathered:** 2026-12-21
**Status:** Lista para planificar. El alcance lo fijó Franco el 21-12. Las decisiones técnicas son de Claude y Franco puede vetar cualquiera.
**Rama / worktree:** `feat/comunidad-analiticas` en `/home/franco/projects/et-comunidad-analiticas` (cortada de `origin/master` `95791ea0e`). SIN PUSH.
**De dónde sale:** `/home/franco/projects/el-templo/.docs/comunidad-2026-12-21/`: `AUDITORIA-datos-comunidad.md` (qué no se guarda hoy) y `ANALISIS-comunidad-2026-12-21.md` (por qué importa).
**Dos fases (Franco, 21-12):** tres era demasiado. Esta es la de medición; la 231 es la de pantallas. No dependen una de la otra. Va primero porque cada día sin ella es un día de datos que no se junta.
**Sin build a tiendas (Franco, 21-12):** esta fase no toca la app. Todo se registra del lado del servidor.

<domain>

## Phase Boundary

Hoy no queda ningún registro de entrar a Olimpo, abrir un encuentro ni abrir la hoja de regalar Aura. De Ágora queda una sola fecha por persona, que se pisa. Y ningún dato de comunidad dice si vino de Android, iPhone o web.

La app de hoy ya le pide algo al servidor en cada uno de esos momentos. Esta fase aprovecha esos pedidos para dejar, del lado de la API, una fila por alumno, día, función y plataforma, con un contador. Es permanente, no cambia la app y por lo tanto no guarda nada en el teléfono. Empieza a medir a todos los alumnos desde el día del deploy, sin esperar a que actualicen.

No entra: cambios en la app, mostrar estos datos en el admin (fase 231 y el pendiente anotado ahí), nada que vea el alumno, el desafío de la barra, niveles o premios.

</domain>

<decisions>

## Decisiones

### A. De Franco (21-12). No se vuelven a discutir

- **P-01** Se mide lo mínimo: entradas a Ágora y a Olimpo, vista y clic de encuentros, y plataforma por evento.
- **P-02** Es permanente. No hay flag para apagarlo ni fecha de retiro.
- **P-03** No llena la caché del teléfono.
- **P-04** Nada de esto se le muestra al alumno.
- **P-05** Fuera de alcance: desafío de la barra, Aura para las primeras clases de los nuevos, niveles o premios nuevos.
- **P-06** Sin build a tiendas: la fase es solo de API. El clic en el enlace de un encuentro, que es lo único que no se puede ver desde el servidor, queda para el próximo build que se haga por otro motivo.

### B. Técnicas, resueltas por Claude (Franco puede vetar cualquiera)

- **T-01 Una sola tabla, `community_usage_days`.** Columnas: `tenant_id`, `user_id`, `local_date`, `event` (varchar, validado en código; no enum, para no depender de migraciones al sumar un evento), `ref_id` (0 si no aplica), `platform` (`android`, `ios`, `web`, `sin_dato`; NOT NULL para que entre en la clave única), `use_count`, `first_at`, `last_at`, `app_version` (la última vista ese día). Clave única: tenant, alumno, día, evento, ref, plataforma. Se escribe con insert + `ON DUPLICATE KEY UPDATE` como `recordListOpen` (`el-templo-api/src/modules/scheduling/list-opens.ts`).
- **T-02 Por qué por día y con contador.** Alcanza para armar alumno × semana × función y saber si alguien volvió, y el tamaño queda acotado: como mucho una fila por alumno, función y día. Con unos 800 alumnos por semana son del orden de 2.000 filas por día.
- **T-03 El contador es aproximado; lo que vale es si hubo uso ese día.** Un pedido puede repetirse al refrescar la pantalla o al reintentar. Las pantallas de la 231 cuentan personas y días, no la suma de los contadores.
- **T-04 `local_date` en la zona de la sede del alumno**, con el helper que ya usa la API para "hoy" por sede. Nunca UTC (trampa conocida: de noche UTC ya es el día siguiente).
- **T-05 Eventos nuevos, tomados de pedidos que la app ya hace. Resuelto al planificar (21-12) leyendo la app 1.11.0, con archivo y línea en `230-PLAN` y en el resumen de abajo:**
  - `agora_open`: `GET /members/encuentros/upcoming`. Sale en cada montaje de la portada de Ágora (`AgoraPage.vue:359`) y al entrar directo a `/agora/encuentros`. Se cambió respecto de la idea original (`POST /members/encuentros/seen`) porque ese pedido no sale mientras el alumno no resolvió el cartel de consentimiento ni cuando no quedan encuentros sin ver. **El planificador confirma con una búsqueda que `/upcoming` no se pide fuera de las pantallas de Ágora, y si se pide, vuelve a `POST /seen`.** `POST /seen` y `agora_seen_at` quedan como están.
  - `olimpo_detail`: `GET /members/aura/olimpo` SOLO cuando el pedido no es el de la portada. El de la portada es exactamente `tabla=mes&periodo=esta` sin `sede` y no se cuenta. Cualquier otro (con `sede`, con `periodo=pasada`, con `tabla` distinta de `mes`, o sin parámetros) sale únicamente de la pantalla de Olimpo: cambiar de sede o de pestaña, llegar por el aviso del lunes, reintentar.
  - `olimpo_breakdown`: `GET /members/aura/olimpo/desglose`. Sale solo al tocar una fila del podio o de la lista.
  - **Abrir Olimpo desde la portada de Ágora NO se puede medir sin tocar la app:** la portada ya trajo la tabla del mes y la pantalla de Olimpo la reusa sin pedir nada (`AgoraOlimpoPage.vue:51-57`, `useAgoraStore.ts:301-303`). Queda "sin medir" hasta el próximo build. Lo que sí queda es quién hizo algo adentro de Olimpo (los dos eventos de arriba).
  - `encuentro_open`: `GET /members/encuentros/:id`, con el id del encuentro. La app también lo pide sola justo después de tocar "Quiero ir" o la lista de espera en una tarjeta, sin abrir el encuentro (`useAgoraEncuentroActions.ts:27`). Por eso NO se cuenta el pedido que llega dentro de los 10 segundos siguientes a que esa misma persona se anotó o se dio de baja de ese mismo encuentro. Si ya estaba adentro del encuentro, la apertura se contó al entrar. Dos imprecisiones conocidas y aceptadas: si el encuentro estaba lleno, ese pedido automático sí queda contado como apertura (no hubo inscripción que mirar), y si alguien se anota desde la tarjeta y abre el encuentro de verdad dentro de esos 10 segundos, esa apertura no se cuenta.
  - `gift_sheet_open`: `GET /members/aura/gifts/candidates`. Confirmado: solo sale con la hoja abierta (`GiveAuraSheet.vue:500-513`). **Agregado de Claude a la lista de Franco**: es el paso sin medir donde se pierde casi toda la gente del embudo de Aura (de 6.443 asistencias con la app abierta, 700 regalos).
  - Para todos: se registra solo cuando la ruta respondió bien (2xx) y solo si quien pide es alumno. Ningún otro cliente (admin, web, TV) llama a estas rutas.
- **T-06 Eventos que ya se guardan en otra tabla** y se copian acá en el mismo momento, para tener día y plataforma en un solo lugar: `list_open`, `gift_given`, `share_presented`, `share_opened`, `share_shared`, `encuentro_signup`, `encuentro_leave`. Las tablas de siempre siguen siendo la fuente de la verdad de cada función.
- **T-07 Plataforma sin tocar la app.** La app 1.11.0 ya manda plataforma y versión al arrancar y quedan en `member_logins`. Cada evento toma la plataforma y la versión del último arranque de esa persona que las traiga. Sin ninguno, `sin_dato`. Es por persona y no por pedido: solo difiere para quien usa dos teléfonos distintos. Las filas ya escritas no se reescriben cuando la persona cambia de teléfono.
- **T-08 El registro nunca rompe ni cambia la función.** Igual que `recordListOpen`: cualquier falla al guardar se loguea y la ruta responde normal. Las respuestas de las rutas tocadas quedan idénticas a las de hoy.
- **T-09 Solo alumnos.** El staff no genera filas, como en `member_logins`.
- **T-10 Ocultarse de la comunidad no frena el registro.** Es el comportamiento actual de las aperturas de lista y es medición interna.
- **T-11 `agora_seen_at` no se toca.** Se sigue escribiendo como hoy; la pantalla nueva deja de usarlo (fase 231).
- **T-12 Número de migración: 0395.** Revisado el 21-12 contra `origin/master` (tope 0393) y todas las ramas y worktrees locales (la 0394 es de `et-compartir-video`). Se vuelve a mirar antes de subir. El número de fase 229 también está tomado ahí (`229-video-con-sticker`), por eso estas fases arrancan en 230.

</decisions>

<code_context>

## Qué ya existe

- Patrón de contador por día: `el-templo-api/src/modules/scheduling/list-opens.ts` y `invitation_link_opens`.
- Plataforma y versión por arranque: `member_logins.platform` y `.app_version` (migración 0392), escritas en `GET /auth/me` (`el-templo-api/src/modules/auth/routes.ts:1117`). Antes de la app 1.11.0 vienen vacías.
- Ágora visto: `el-templo-api/src/modules/encuentros/member-routes.ts:119`.
- Olimpo: `el-templo-api/src/modules/aura/olimpo-totals.ts`.
- Eventos de compartir: `POST /members/share/events` (`el-templo-api/src/modules/share/service.ts:277`).
- Inscripción a encuentros: `el-templo-api/src/modules/encuentros/signup-service.ts`.
- Regalo de alumno y candidatos: `el-templo-api/src/modules/aura/gift-service.ts`.

## Gates que una tabla nueva dispara

- Tabla con `tenant_id`: `GYM_OWNED_TABLES`, los conteos fijos de los tests de tenancy y `TABLES_TO_CLEAN` en `test/helpers.ts`.
- Accesos a la base con `tenantWhere` / `tenantValues`.
- No hay rutas nuevas, así que el manifiesto de rutas no cambia.

</code_context>

<deliveries>

## Entregas (cada una se prueba sola)

1. Tabla, schema y helper `recordCommunityUse` con sus tests.
2. Plataforma y versión tomadas del último arranque (T-07).
3. Los cinco eventos nuevos (T-05): `agora_open`, `olimpo_detail`, `olimpo_breakdown`, `encuentro_open`, `gift_sheet_open`.
4. Los eventos que ya se guardan en otra tabla (T-06).
5. Consulta de control diaria.

## Tabla decisión → requisito → test (semilla; el planificador le pone nombre a cada test)

| Req    | Qué tiene que pasar                                                                                                                                                                                                                     | Cómo se comprueba                                              |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| REQ-01 | Entrar a Ágora dos veces el mismo día (`GET /members/encuentros/upcoming`) deja una fila `agora_open` con `use_count` 2, y al día siguiente una fila nueva                                                                              | Integración                                                    |
| REQ-02 | El pedido de Olimpo de la portada (`tabla=mes&periodo=esta` sin `sede`) no deja fila; el mismo pedido con `sede`, con `periodo=pasada`, con otra `tabla` o sin parámetros deja `olimpo_detail`; ver un desglose deja `olimpo_breakdown` | Integración, un caso por variante                              |
| REQ-03 | Abrir un encuentro deja una fila `encuentro_open` con su id; ver la lista de próximos no la deja; el pedido del detalle dentro de los 10 segundos de anotarse o darse de baja de ese encuentro tampoco                                  | Integración                                                    |
| REQ-04 | Abrir la hoja de regalar sin regalar deja `gift_sheet_open` y ningún `gift_given`                                                                                                                                                       | Integración                                                    |
| REQ-05 | Regalar, abrir una lista, anotarse, darse de baja y cada paso de compartir dejan su fila                                                                                                                                                | Integración, uno por evento                                    |
| REQ-06 | La fila lleva la plataforma del último arranque de esa persona; si después arranca desde otro teléfono, las filas nuevas cambian y las viejas no                                                                                        | Integración                                                    |
| REQ-07 | Sin ningún arranque con plataforma (app anterior a la 1.11.0), la fila queda como `sin_dato`                                                                                                                                            | Integración                                                    |
| REQ-08 | Un staff no genera filas                                                                                                                                                                                                                | Integración                                                    |
| REQ-09 | Si guardar el uso falla, la función responde normal                                                                                                                                                                                     | Integración con la base stubbeada, como `list-opens`           |
| REQ-10 | Las respuestas de las rutas tocadas son idénticas a las de hoy                                                                                                                                                                          | Los tests actuales de esas rutas pasan sin cambios             |
| REQ-11 | El día se calcula en la zona de la sede: un evento a las 23:30 de Buenos Aires cae en ese día y no en el siguiente                                                                                                                      | Integración con reloj relativo, sin fecha fija                 |
| REQ-12 | La fase no cambia ningún archivo de `el-templo-app/`                                                                                                                                                                                    | Revisión del diff al cierre                                    |
| REQ-13 | Tenancy: un gimnasio no ve ni escribe el uso de otro                                                                                                                                                                                    | Gates de tenancy en verde                                      |
| REQ-14 | Hay una consulta de solo lectura que lista, por día, cuántas personas y eventos entraron por función y plataforma, para ver que el registro sigue vivo                                                                                  | Archivo SQL en el repo, corrido contra prod después del deploy |

</deliveries>

<deferred>

## Fuera de esta fase

- **Abrir Olimpo desde la portada de Ágora.** No genera ningún pedido al servidor (ver T-05). Se suma en el próximo build a tiendas junto con el clic del enlace: un aviso de la app a la API y un evento más en esta tabla. Hasta entonces la pantalla dice "sin medir" para "abrió Olimpo" y muestra lo que sí hay: quién cambió de sede o pestaña y quién miró un desglose.
- **Clic en el enlace de un encuentro.** La app abre el enlace directo y el servidor no se entera. Se suma en el próximo build a tiendas que se haga por otro motivo: es un aviso de la app a la API y un evento más en esta tabla. Hasta entonces la pantalla dice "sin medir".
- Plataforma leída de cada pedido en vez del último arranque: también pediría build.
- Lectura de avisos de comunidad. Hoy "leyó el aviso" sale de la bandeja, que se borra a los 90 días: **la primera purga es el 18/2/2027**. Antes de esa fecha hay que decidir si se copia la lectura a esta tabla. No entra ahora porque Franco pidió lo mínimo.
- Si la persona fue al encuentro.
- Tarjeta de encuentro vista sin abrir el detalle.
- Que el resumen del año avise "abierta" (`Mi2026Page` no lo manda).
- Qué foto, video o fondo se usó al compartir: está en `et-compartir-video`, sin subir.

</deferred>
