---
phase: 222-accionables-para-el-profe
verified: 2026-12-03T22:20:00Z
status: human_needed
score: 6/6 criterios del ROADMAP verificados en código (0 gaps bloqueantes; 18 pruebas visuales pendientes en navegador)
overrides_applied: 0
re_verification: no
gaps: []
human_verification:
  - test: "Abrir una clase de hoy y una de mañana en staging con las cuentas dueño, profe, recepción y gestión, y comparar contra las capturas A-ver.png y A-ocultas.png del sketch 053"
    expected: "Bloques con banda de color (ámbar, dorado, terracota, salvia, ladrillo, gris; ninguno azul), orden D-02, contador, contexto y 3 viñetas; 'El resto' gris y sin texto; recepción y gestión sin 'Molestia o mal día'"
    why_human: "Nadie abrió el diálogo en un navegador (lo dice el propio UAT); el admin no tiene tests de componentes. Se verificó la plantilla y el util puro, no el render."
  - test: "Pantalla Configuración → Accionables del profe: editar, guardar, 'Volver al texto original', validaciones, y ver el cambio al reabrir la clase"
    expected: "Insignia 'Editado', confirmación al volver al original, errores en rojo con Guardar apagado, el texto nuevo en la clase sin recargar el admin"
    why_human: "Flujo de UI (diálogos de Quasar, contadores, estados disabled) que solo se confirma en el navegador"
  - test: "Ocultar viñetas en la compu y abrir el admin desde el celular con el mismo usuario"
    expected: "En el celular ya están ocultas; otro profe las ve visibles; sobrevive a cerrar sesión"
    why_human: "Persistencia entre dispositivos. En código está cableado (PUT /preference, campo en /auth/me, checkAuth en cada navegación), pero nadie lo probó de punta a punta"
  - test: "Prueba 18 del UAT y las 5 preguntas de 'Para decidir' (DP-3, DP-11, DP-4, lista de espera, encabezados 'Reservados (n)' y 'Sesiones de Prueba (n)' que desaparecen)"
    expected: "Franco decide A o B en cada una; todas tienen una opción recomendada ya implementada"
    why_human: "Son decisiones de producto, no se pueden cerrar con código"
---

# Fase 222: Accionables para el profe, informe de verificación

**Objetivo de la fase:** En cada clase el profe ve qué hacer y con quién, en lugar de una lista de alumnos con etiquetas sueltas.
**Verificado:** 2026-12-03 sobre el worktree `/home/franco/projects/et-222-accionables` (rama `feat/222-accionables`, base `origin/master` sin cambios desde el rebase: `git log HEAD..origin/master` vacío).
**Estado:** human_needed. En el código no encontré fallas del objetivo ni marcadores de deuda. Lo que queda es todo lo que solo se ve en un navegador.
**Re-verificación:** No, verificación inicial.

Evidencia propia (no de los SUMMARY): leí línea por línea el módulo `accionables/` (types, texts, rules, facts, build, settings, routes, schemas), los diffs de `attendance/service.ts`, `scheduling/{service,routes,schemas,types}.ts`, `auth/routes.ts`, `app.ts`, la migración 0376, y en el admin `SlotDetailDialog.vue`, `MemberTags.vue`, `AccionableGroup.vue`, `accionables-view.ts`, `AccionableTextEditor.vue`, `AccionablesTextosPage.vue`, `accionables-texts-form.ts`, router y menú. Además corrí `tsc --noEmit` de la API (0 errores) y `test/unit/accionables-texts.test.ts` (26/26 verdes). No corrí los tests de integración ni los del admin (regla de un solo archivo); lo que dicen los SUMMARY sobre esas corridas queda sin confirmar por mí.

## Criterios del ROADMAP

| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| 1 | Cinco grupos en orden Prueba, Celebrar, Nuevo, Vuelve, Molestia y "El resto" al final, cada uno con su texto (contexto + 3 viñetas) | VERIFICADO | Orden en `accionables/types.ts:204-210` (`ACCIONABLE_GROUP_KEYS`) y `rules.ts:345` (itera esa lista; omite vacíos en `:352`). Títulos en `texts.ts:20-26`. Textos con contexto + 3 viñetas en `texts.ts:43-123`. El admin respeta el orden de la API y agrega "El resto" al final: `accionables-view.ts:50-77`; la lista de espera va después, como pseudo-bloque gris: `SlotDetailDialog.vue:1199-1212`. Dos vistas conectadas: `attendance/service.ts:1006-1034` (hoy/pasada) y `scheduling/service.ts:753-791` (futura). |
| 2 | Persona de prueba con la indicación de no exigirle el bloque completo y darle ejercicios para que muestre su fuerza | VERIFICADO | Entra por `bookings.isTrial` (`rules.ts:349`, `pruebaDetail` `:145-184`). Texto en `texts.ts:55-57`: "no le exijas el bloque completo: dale ejercicios para que muestre su fuerza y vaya entendiendo su cuerpo." Test HTTP D-20 en `test/accionables/accionables-slot.test.ts:365`. |
| 3 | Nuevo desde la primera membresía paga (30 días), con día y clase | VERIFICADO | Primera paga = `MIN(start_date)` con `membership_kind='paga'`, `price_paid>0`, `price_type_applied<>'zero'`, plan no de prueba, sin mirar `membershipKindOverride`: `facts.ts:229-252`. Ventana día 1 a 30 y dato "día N · K.ª clase": `rules.ts:217-226`. Clases = asistencias desde el inicio sin las de prueba: `facts.ts:359-393`. No usa `createdAt`. Casos A, B, C2, C3, D, E, F, G, G2, H y el borde 30/31 en `accionables-build.test.ts:243-345`. |
| 4 | Un alumno en dos grupos aparece en los dos | VERIFICADO | `rules.ts:347-351`: cada grupo recorre todos los `facts`, sin exclusión entre grupos; cada uno con su `detail` (D-19). El admin repite la fila por bloque y evita claves duplicadas con `rosterRowKey`: `accionables-view.ts:52-57,92-98`. "El resto" solo recibe a quien no cayó en ninguno (`:68`). Test del doble grupo: `accionables-slot.test.ts:337`. |
| 5 | Datos de salud solo los que cada rol ya ve; "Molestia o mal día" solo profes y dueños | VERIFICADO | Dos rutas con el mismo gate `CHECKIN_ROSTER_ROLES` (= admin, owner, coach, coach_actividad, `permissions.ts:568-573`): `attendance/routes.ts:133-140` y `scheduling/routes.ts:559-569`. Sin permiso, `loadAccionableFacts` no consulta `check_in_responses` y deja `checkInRows: null` (`facts.ts:287-308,419-423`), y `molestiaDetail` devuelve null (`rules.ts:265`), así que el grupo no se arma. Tests: hoy `accionables-slot.test.ts:378,388`; futura `:427,435`. |
| 6 | Gerencia edita los textos y vuelve al original; el profe oculta viñetas y se le guarda | VERIFICADO (UI sin ver) | Textos: GET/PUT/DELETE `routes.ts:235-299`, solo owner/admin por handler (`:212,240,259,283`, 403 en `:214-219`), en `tenant_settings` bajo `accionables.text.<grupo>` con `tenantWhere/tenantValues` (`settings.ts:94-98,161,173-178`); sin fila = original en código; DELETE borra la fila. Pantalla, ruta (`routes.ts` admin `allowedRoles: ['admin','owner']`) y menú (`DUENO_ROLES` = admin, owner, `templo-config.ts:74`). Preferencia: columna `users.accionables_hide_bullets` (mig 0376), `PUT /preference` que toma el id del token (`routes.ts:303-326`), campo en `/auth/me` (`auth/routes.ts:1042,1314`), botón con guardado optimista y rollback (`SlotDetailDialog.vue:1235-1250`); `checkAuth` recarga `/auth/me` en cada navegación (`router/index.ts:38`), por eso la preferencia vuelve tras un login nuevo. |

## Puntos especiales pedidos

| Punto | Resultado | Evidencia |
|---|---|---|
| (a) 5 textos de D-11 literales | OK | Comparé uno por uno con D-11: los 5 contextos y las 15 viñetas coinciden palabra por palabra (`texts.ts:47-122`), incluida la comilla recta de "El comienzo" (`:88`) y "Hoy no viene al 100 %." (`:110`). Los 3 lugares donde D-11 dice "El Templo" son `{gimnasio}` (`:48,66,76`) y `tenants.id=1` se llama exactamente "El Templo" (mig 0190), así que para El Templo el texto servido es idéntico. El test unit corre 26/26. |
| (b) Orden de D-02 | OK | Ver criterio 1. Una sola lista de claves para API, tipos y editor. |
| (c) "Molestia" solo `CHECKIN_ROSTER_ROLES` en las dos rutas | OK | Ver criterio 5. Además, el `checkIn` por alumno que ya existía en el payload de asistencia sigue con su gate original (`attendance/service.ts:1032-1040` de master, sin cambios). |
| (d) Etiquetas que se sacan y las que quedan | OK | En `SlotDetailDialog.vue` ya no hay `PRUEBA`, `CheckInChips`, `seniority`, `birthdayLabel`, `anniversaryLabel`, `trialBookingIds` ni los encabezados "Reservados (n)"/"Sesiones de Prueba" (grep vacío). `MemberTags.vue` quedó con asistencia + vencimiento y `hideSegment` (`:231-260`); la asistencia se oculta con `isInGroup(…,'nuevo',…)` (`SlotDetailDialog.vue:366,430,536`). Quedan Wellhub, Invitación, Aura, Visita·Sede. `MemberTags` solo se usa en este diálogo (D-16) y `CheckInChips` sigue en `RegistrosDelDiaCard.vue`. |
| (e) "Nuevo" desde la menor entre primera paga y primera Wellhub (DP-5) | OK | `firstStartDateOf` (`rules.ts:82-89`) usada en `facts.ts:325-328`; Wellhub = fuentes `wellhub` y `wellhub_manual` (`facts.ts:254-268`). Tests G (Wellhub hace un año + paga hoy = no nuevo) y G2 (`accionables-build.test.ts:297,305`). |
| (f) Textos solo owner/admin, por tenant, "Volver al original", `{gimnasio}` | OK | Roles y tenancy: ver criterio 6. `{gimnasio}` se reemplaza al servir con `tenants.name` (`settings.ts:119-122`, `texts.ts:176-189`); validación única al leer y al escribir (`texts.ts:145-170`); JSON roto se ignora con `log.warn` (`settings.ts:110-118`). Botón "Volver al texto original" con confirmación y apagado si no está editado (`AccionableTextEditor.vue:63-70,106-123`). Tests: `accionables-texts.test.ts` (a) a (g), incluido aislamiento entre gimnasios en (g). |
| (g) "Ocultar viñetas" por profe, migración 0376 | OK | `0376_users_accionables_hide_bullets.sql` (`boolean NOT NULL DEFAULT false`, sin `;` en comentarios), schema `users.ts:215-220`, última migración de la rama; `origin/master` termina en 0375, sin choque. Test del PUT: `accionables-preference.test.ts` (a) a (g), incluido que un `userId` en el cuerpo no cambia a otro. |
| (h) Multi-tenancy | OK | Cada consulta de `facts.ts` lleva `tenantWhere` (9 usos) y en el `ON` de cada join (`:153,238`); `settings.ts` igual; `loadGymName` filtra `tenants` por su PK (`:53-57`). `getSlotAttendance` ahora tiene `tenantWhere(schema.bookings, ctx)` y `tenantWhere(schema.attendance, ctx)` en sus dos consultas principales (`attendance/service.ts:770,812`), deuda que el docblock tenía anotada. Manifiesto con las 4 rutas nuevas y `ENTRADAS_BASELINE = 638` (master = 634), namespace `accionables.%` en el test 0190. Test de aislamiento: `accionables-build.test.ts:448`. |
| (i) Sin `console.*`, `any`, `v-html` | OK | Grep sobre los 44 archivos de `src/` y `test/` tocados de API y admin: sin `console.`, sin `: any`/`as any`, sin `v-html`. El admin usa `createLogger` (`SlotDetailDialog.vue:1241`, editor y página). Sin `TBD`/`FIXME`/`XXX`/`TODO` en los archivos nuevos (los hallazgos del grep son la palabra castellana "TODOS" en comentarios viejos). |

## Artefactos y conexiones

| Artefacto | Estado | Detalle |
|---|---|---|
| `accionables/{types,texts,rules,facts,build,settings,routes,schemas}.ts` | VERIFICADO | Existen, son sustantivos y están conectados: `app.ts` registra el plugin con prefijo `/api/admin/attendance/accionables`; `attendance/service.ts` y `scheduling/service.ts` llaman a `buildAccionables`. |
| `accionablesViewSchema` en las dos respuestas | VERIFICADO | `attendance/schemas.ts` (+`accionables:`) y `scheduling/schemas.ts`; sin esto Fastify descartaría el campo. |
| Datos reales (Level 4) | FLUYE | `facts.ts` lee `subscriptions`, `attendance`, `bookings`, `check_in_responses` en lote (5 a 6 consultas por clase, sin N+1); el admin lee `result.accionables` (`SlotDetailDialog.vue:1507`) y `slotDetail.accionables` (`:1221`). |
| Admin: página de textos, ruta y menú | VERIFICADO | `AccionablesTextosPage.vue`, `AccionableTextEditor.vue`, `useAccionablesApi.ts` (base `/admin/attendance/accionables`), ruta con `allowedRoles` y ítem de menú. |
| Migración 0376 | VERIFICADO | Una sola, en secuencia. La columna `can_give_aura` que usa en `AFTER` la crea la 0366. |

## Spot-checks

| Comportamiento | Comando | Resultado |
|---|---|---|
| Textos D-11, límites, validación y `{gimnasio}` | `cd el-templo-api && timeout 300 npx vitest run test/unit/accionables-texts.test.ts` | 26/26 verdes |
| Tipos de toda la API | `cd el-templo-api && npx tsc --noEmit -p tsconfig.json` | 0 errores |
| Probes (`scripts/*/tests/probe-*.sh`) | no aplican a esta fase | omitido |

## Anti-patrones y observaciones (ninguna bloqueante)

| Severidad | Dónde | Observación |
|---|---|---|
| Info | `SlotDetailDialog.vue` (lista de espera de hoy) y `222-DECISIONES-PLANIFICADOR.md` punto 5 | Quien está en lista de espera muestra su asistencia aunque sea "Nuevo" (la API no clasifica la lista de espera, DP-2). Está declarado y es la pregunta 4 de "Para decidir"; no contradice ningún criterio. |
| Info | `attendance/service.ts` | La API sigue mandando `anniversaryLabel`, `birthdayLabel`, `seniority` y `checkIn` por alumno aunque el diálogo ya no los dibuja. Payload sobrante, no un fallo; `checkIn` mantiene su gate de rol original. Se puede limpiar en otra fase. |
| Info | `pruebaDetail` (`rules.ts:145-184`) | En "Sesión de prueba" se muestran edad y respuestas del cuestionario a todos los roles de asistencia (recepción, gestión, admin_sede incluidos). No es dato de salud y D-05 lo aprobó, pero es una exposición nueva frente al "PRUEBA" que había antes. Franco puede confirmarlo al probar. |
| Info | `.planning/comunidad-2/REQUISITOS.md:63-67` | ACC-01 a ACC-05 siguen con `[ ]` y STATE dice "falta verificación". Es bookkeeping del orquestador al cerrar la fase, no del código. |
| Info | Plan 03 | El plan hablaba de la migración 0375; la real es la 0376 porque master ya tenía una 0375. Desvío documentado y correcto. |

## Deferred

Ninguno. "El comienzo N de 7" en el dato de "Nuevo" y la tarjeta de la app son de la 222.1 (D-24), fuera de alcance por decisión.

## Cobertura de requisitos

| Requisito | Estado | Evidencia |
|---|---|---|
| ACC-01 (anotados agrupados por accionable) | SATISFECHO | Criterio 1. |
| ACC-02 (indicación concreta por grupo) | SATISFECHO | Textos D-11 por defecto, criterio 2. |
| ACC-03 (más de un grupo) | SATISFECHO | Criterio 4. |
| ACC-04 (cinco grupos de la primera versión) | SATISFECHO | Criterios 1 a 3 y 5; "Molestia" sin registrar lesiones (D-08: solo se leen tablas que ya existen). |
| ACC-05 (gerencia edita el texto) | SATISFECHO (UI sin ver) | Criterio 6. |
| Requisitos huérfanos | ninguno | REQUISITOS mapea ACC-01 a ACC-05 a la 222 y los planes los declaran. |

## Verificación manual pendiente

Todo el UAT de `222-UAT.md` (18 pruebas) sigue pendiente de Franco en staging, empezando por las secciones A, D y E (render del diálogo, pantalla de textos, viñetas entre dispositivos). Orden de publicación: API con la migración 0376 antes que el admin. El detalle de cada ítem está en el frontmatter (`human_verification`).

## Resumen de gaps

No hay gaps. Los seis criterios del ROADMAP están respaldados por código conectado y datos reales, con tests de integración escritos para cada regla. El único motivo por el que el estado no es `passed` es que la interfaz nunca se abrió en un navegador y las decisiones de "Para decidir" son de Franco.

---

_Verificado: 2026-12-03T22:20:00Z_
_Verificador: Claude (gsd-verifier)_
