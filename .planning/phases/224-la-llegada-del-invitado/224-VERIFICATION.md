---
phase: 224-la-llegada-del-invitado
verified: 2026-12-10
status: human_needed
score: 20/22
---

# Fase 224: La llegada del invitado - Verificación

Todo lo automatizable pasó (tipos, lint de tenancy, tests unitarios, guardias por grep). Quedan dos puntos que solo Franco puede cerrar (SC-2 y D-06: el link abre la app) y tres cosas que nunca se corrieron: los tests de integración de la API (corren en CI al subir la rama), un build de Quasar y cualquier pantalla en un teléfono. El "score" cuenta como cumplidos los puntos con el código escrito y revisado; no significa que estén probados en un teléfono ni en CI.

Estados usados: `cumplido en código` (existe y lo cubren tipos y tests unitarios o de fuente, sin correr integración ni verlo en un teléfono), `cumplido, falta prueba de Franco`, `pendiente de Franco`.

## Criterios del ROADMAP

| ID | Criterio (texto ajustado) | Estado | Evidencia |
|----|---------------------------|--------|-----------|
| SC-1 | La página de llegada muestra de quién viene la invitación. Qué pieza la trajo queda registrado, no se muestra (D-03) | cumplido, falta prueba de Franco | Página: `el-templo-app/src/pages/InvitacionLandingPage.vue:98` (consulta pública), `:111` (cuenta la apertura), `:121` (guarda el pendiente con la pieza). Texto "te invita" en `src/utils/invitation-landing.ts:51,97`. API: `el-templo-api/src/modules/referrals/public-routes.ts` y `public-invitation.ts:65-71`. La pieza solo viaja a `postInvitationOpen` y a `pendingInvitation.save`, nunca al texto. Tests: `invitation-landing.test.ts` (16), `invitacion-landing-source.test.ts` (8), `public-invitation-rules.test.ts` (27). Commits `46146165a`, `2d9fb9e37`, `496da747c`, `6a5878be0` |
| SC-2 | El link abre la app en Android y en iPhone cuando está instalada, incluido `/invitacion/*` | pendiente de Franco | En código: filtro `pathPrefix="/invitacion/"` en `AndroidManifest.xml:36`, AASA con `/invitacion/*` en `public/.well-known/apple-app-site-association:7`, `location` de la AASA como `application/json` en `deploy/nginx/app.eltemplo.org:16` y `app-staging.eltemplo.org:16`, resolución del link en `src/utils/deep-link-route.ts` (22 tests) y `src/boot/deep-links.ts`. Falta, y no está demostrado: huella de Play (`assetlinks.json` sigue con `TODO_PROD_PLAY_APP_SIGNING_SHA256` y `TODO_STAGING_SHA256`, líneas 8 y 18), perfil de Apple con Associated Domains (el bloque de `App.entitlements` sigue comentado, línea 13), nginx aplicado en el servidor y un build de cada tienda. Commits `6da54cd41`, `f484d30e5` |
| SC-3 | Queda registrada cada apertura del link, de qué alumno y con qué pieza (sin canal ni datos del visitante, D-15), y si después activó, vino y compró | cumplido en código (la lectura final es una consulta, no una pantalla) | Tabla `invitation_link_opens` en `0385_invitation_link_opens_and_fallbacks.sql` (alumno, pieza, día, total; sin IP ni datos del visitante). Upsert por día y pieza: `public-invitation.ts:175`. Pieza que trajo a quien activó: `invitations.piece_kind/piece_ref` (`0386_invitations_piece.sql`), se llena en `invitation-service.ts:395`. Las altas por el link de una pieza se clasifican como referido: `marketing/channel.ts:239`. "Activó, vino y compró" sale de la consulta D-16 (bloques 3 a 5, ver UAT sección 4). Commits `1f4ac88a8`, `4494afd19`, `496da747c`, `7403017ce`, `968f95c7a` |
| SC-4 | El cupo de invitaciones se comporta como decidió el discuss cuando una misma pieza la abren muchas personas | cumplido en código | El cupo no cambia y se descuenta al activar (D-10); abrir el link no gasta cupo. Sin cupo, el invitado no ve "no disponible": `ActivarInvitacionPage.vue:344` anota la llegada y `invitation-fallback.ts:44` ofrece la primera sesión gratis. Ruta `POST /members/referrals/invitations/fallback` en `referrals/routes.ts:181`, solo medición. La regla sale de `evaluateInviterCanInvite`, sin cuenta de cupo propia. Tests de integración escritos, sin correr: `test/invitations/fallback.test.ts` (10 casos), `activate.test.ts`, `member-routes.test.ts`. Commits `2d2a4f5e5`, `7403017ce`, `362bd3e99` |
| SC-5 | Está medido el embudo de Invitaciones de hoy, como número a superar | cumplido (documentado) | Línea de base D-17 medida en producción el 2026-12-10, solo lectura: `224-CONTEXT.md` D-17, copiada a `224-UAT.md` sección 4. Hay que refrescarla justo antes del estreno. |

## Decisiones

| ID | Decisión | Estado | Evidencia |
|----|----------|--------|-----------|
| D-01 | La página dice quién invita: nombre de pila, sede por su calle y accesos de la configuración | cumplido en código | `public-invitation.ts:122` toma los accesos de `getInvitationAccessesPerCountry` (AR/ES, si no `null`, sin número fijo en el texto); `publicBranchLabel` nunca cae a `name`; sin apellido (grep `last_name` en `public-invitation.ts` = 0). Texto en `invitation-landing.ts:51-97` |
| D-02 | Código inexistente avisado en la misma página antes de crear la cuenta | cumplido en código | `invitation-landing.ts:67` "No encontramos ese código."; con ese estado no se guarda pendiente ni se redirige. API: `public-invitation.ts:65,71` devuelve `not_found` |
| D-03 | Misma página para todas las piezas; la pieza solo se registra | cumplido en código | `pieceFromQuery` en `InvitacionLandingPage.vue:91`; ningún texto depende de la pieza (`invitation-landing.test.ts`) |
| D-04 | Cuenta primero, app después: tiendas solo al terminar de activar | cumplido en código | `ActivarInvitacionPage.vue:163,209` (`showStoreButtons(Capacitor.isNativePlatform())`); la página de llegada no tiene botones de tiendas (grep en `invitacion-landing-source.test.ts`). URLs en `utils/store-links.ts:7-8`, verificadas contra `el-templo-web/data/app-landing.ts` por `store-links.test.ts` |
| D-05 | Vista previa fija con el texto de Franco | cumplido en código, sin probar (no hubo build ni WhatsApp) | `el-templo-app/index.html:14-15` (`og:title` "Te invitaron a entrenar en El Templo", `og:description` "Tenés sesiones gratis para probar"), 10 metatags `og:*`; imagen `public/og/invitacion-v1.jpg` (1200x630, 41.758 bytes); `quasar.config.js:14-20` (`appOrigin` en `htmlVariables`). Sin dígitos en la descripción. No se corrió un build de Quasar: la interpolación de `<%= appOrigin %>` está sin comprobar. Commits `237b16187`, `045d80515` |
| D-06 | El link abre la app en Android y iPhone | pendiente de Franco | Igual que SC-2. Todo lo de código quedó listo; las guardias `deep-link-files-source.test.ts` (6 tests) vigilan que `assetlinks.json` y el entitlement sigan como están hasta que Franco los cambie |
| D-07 | Vuelve el código `PREFIJO-XXXX`; se deshace NOMBRE-APELLIDO | cumplido en código | Revert `7c10d3efb` (13 archivos). `grep referralCodeLegacy\|name-code` en `el-templo-api/src` y `el-templo-app/src`: vacío. Ninguna migración `0382` (hoy 0383, 0384, 0385, 0386). Sufijo con `crypto.randomInt`: `referrals/referral-suffix.ts:9,20`, usado en `referrals/service.ts:114`. 5 tests en `referral-suffix.test.ts` |
| D-08 | La línea de la imagen no cambia de forma | cumplido en código | Ejemplos de tests de `share/__tests__` pasan a `FRAN-7K2Q` (commit `43eb279e8`); 124 tests de esa carpeta pasan |
| D-09 | Sin aviso al alumno ni aprobación | cumplido en código | No existe ninguna de las dos cosas en la rama (nada que verificar a favor, se verificó que no apareció) |
| D-10 | El cupo no cambia | cumplido en código | `invitation-rules.ts` y `invitation-settings.ts` sin tocar en la fase (`git diff` de la fase no los lista) |
| D-11 | Sin puerta cerrada: sin cupo se ofrece la primera sesión gratis y queda anotado | cumplido en código, sin probar | `invitation-fallback.ts:44` y `ActivarInvitacionPage.vue:344`; tabla `invitation_fallbacks` con UNIQUE `(tenant, invitado, alumno)`; texto del servidor `INVITER_UNAVAILABLE_FOR_INVITEE` (`invitation-service.ts`) sin "clase" ni "no disponible". La oferta distingue cuenta nueva con prueba disponible, prueba ya reservada y ex alumno (planes, sin prometer nada gratis) |
| D-12 | "Tengo un código de invitación" para quien tiene cuenta y no tiene membresía | cumplido en código, sin probar en pantalla | `InvitationCodeDialog.vue` usado en `MiTemplo.vue:39,257` y `PlanesPage.vue:136,155`; lleva a `activar-invitacion` con `query.code`. Tests: `invitation-code-entry.test.ts` (11), `invitation-code-entry-source.test.ts` (8) |
| D-13 | Instagram: consulta de código en el admin y buscador por código | cumplido en código, sin probar | API: `GET /api/admin/referrals/code-lookup` (`referrals/admin-routes.ts`, roles de invitaciones, 403 coach), `referralCodeSearchTerm` en `members/service.ts:706`. Admin: botón "Buscar código" en `AlumnosPage.vue:48`, diálogo `InvitationCodeLookupDialog.vue`, hint "Buscá por nombre, DNI o código al socio que invita" en `InvitationCreateDialog.vue:32` (commit `26fa4eca7`) y en `ReferrerSelect.vue`. Texto de respuesta para Instagram: `224-UAT.md` sección 3. Tests de integración sin correr: `code-lookup.test.ts` (12), `search.test.ts` (+5), ISO-03 (+2) |
| D-14 | Ex alumnos: regla de hoy sin cambios | cumplido en código | Ningún cambio en reglas de elegibilidad; la ruta de medición no las evalúa por su cuenta |
| D-15 | Se cuenta cada apertura: alumno, pieza y día; sin canal ni datos del visitante | cumplido en código, con un desvío | Ver "Desvíos". Tabla sin columnas del visitante (`0385`), body del POST con `additionalProperties: false`. Tope y `Cache-Control: no-store` en `public-routes.ts:32,43,61`, `shared/rate-limits.ts:104-105` |
| D-16 | Cuadro a las 4 semanas del estreno | pendiente de Franco (se corre a las 4 semanas) | La consulta está en `224-UAT.md` sección 4, copia literal de `224-RESEARCH.md:616-648` |
| D-17 | Embudo de hoy como punto de comparación | cumplido (documentado) | `224-CONTEXT.md` D-17 y `224-UAT.md` sección 4. Refrescar antes del estreno |

## Desvíos respecto del CONTEXT

1. **Código inexistente no se cuenta como apertura.** El supuesto del CONTEXT ("el conteo de aperturas se hace también cuando el código no existe") no se cumple. Un código inexistente no tiene alumno (`inviter_id` es NOT NULL y D-15 pide "de qué alumno era"). Sí se cuentan las aperturas cuando el alumno no tiene cupo o membresía (`public-invitation.ts`, estado `unavailable`). Tampoco se cuenta cuando la consulta pública falla (estado `error` de la página).
2. **Sede de la página y de la consulta del staff.** La página pública usa solo `public_name` de la sede (si no tiene, no muestra sede y dice "El Templo"). La consulta del staff cae al nombre interno (`branchLabel = publicBranchLabel(...) ?? branch.name`), porque es de uso interno.
3. **`pieceRef` inválido.** Un `pieceRef` que no es entero hace que la activación responda 400 (lo decide el schema), mientras que un tipo de pieza desconocido o un número fuera de rango se descarta y la activación sigue. La app propia nunca manda lo primero.

## Chequeos corridos (2026-12-10, sobre `26fa4eca7`)

| Chequeo | Resultado |
|---------|-----------|
| `check.sh api` | `api total 5 nuevos 0` |
| `check.sh app` | `app total 21 nuevos 0` |
| `check.sh admin` | `admin total 43 nuevos 0` |
| `pnpm lint:tenant` (API) | salida 0, `DISCREPANCIAS: 0` |
| Unit de la API (5 archivos de la fase: sufijo, canal, share-url, reglas públicas, búsqueda por código) | 5 archivos, 102 tests pasan |
| Tests de la app de la fase (35 archivos, incluye `share`, deep links, landing, activar, código a mano, metatags, planes, progresión) | 35 archivos, 466 tests pasan |
| Test del admin (`invitation-code-lookup-view`) | 7 tests pasan |
| Migraciones `038x` | 0383, 0384, 0385, 0386; ninguna 0382 |
| `grep referralCodeLegacy\|name-code` (api/src, app/src) | vacío |
| `ENTRADAS_BASELINE` | 656 (`iso-01-manifiesto.test.ts:563`) |
| `CASOS_BASELINE` | 68 (`iso-03-cobertura-analytics-resto.test.ts:274`) |
| `GYM_OWNED_TABLES` / tablas del schema / `gymOwnedChecked` | 148 (`tenant-tables.test.ts:162`) / 153 (`:167`) / 148 (`0192-0195-tenant-columns.test.ts:207`) |
| `invitation_fallbacks` e `invitation_link_opens` en `TENANT_STRICT_MODULES.referrals` | presentes (`tenant-tables.ts:164-165` y `:805-806`) |
| `git diff <base> HEAD` de `assetlinks.json` y `App.entitlements` | vacío (siguen con los dos `TODO_*` y el Associated Domains comentado) |
| `grep -iw clase` en las 5 piezas de la llegada y la salida sin cupo | vacío |
| `og:description` | "Tenés sesiones gratis para probar", sin dígitos; `public/og/invitacion-v1.jpg` existe |
| `console.` y `any` en los 48 archivos `.ts` y `.vue` de código tocados por la fase | ninguno (la única coincidencia de "any" es un comentario en inglés de `users.ts:224`, ajeno) |
| `git status --short` | solo `.planning/STATE.md` modificado (no es de la fase) |

Los errores previos de tipos (bases 5, 21 y 43) y los ajenos del tsconfig acotado de la API (`src/app.ts`, `campaigns/templates.ts`, `photo-reencode.ts`, `per-user-rate-limit.ts`, `test/helpers.ts`, `anti-fraud.test.ts(61)`, `subscriptions/_helpers.ts(67)`, `members/search.test.ts(88)`) no se tocaron.

## No corrido en local

- **Integración de la API (necesita MySQL, corre en CI al subir la rama):** `test/referrals/public-invitation.test.ts` (11 casos), `test/referrals/invitation-opens.test.ts` (8), `test/invitations/fallback.test.ts` (10), `test/invitations/activate.test.ts` (+3), `test/invitations/member-routes.test.ts` (+6), `test/referrals/code-lookup.test.ts` (12), `test/members/search.test.ts` (+5), `test/tenancy/iso-03-referrals.test.ts` (+4 entre planes 07 y 08), `test/migrations/0385-invitation-link-opens-and-fallbacks.test.ts` (12), `test/migrations/0386-invitations-piece.test.ts` (5), y los contadores de `tenant-tables.test.ts`, `0192-0195-tenant-columns.test.ts`, `0196-tenant-unique-contracts.test.ts`, `iso-01-manifiesto.test.ts` e `iso-03-cobertura-analytics-resto.test.ts`.
- **Tests unitarios que importan `sharp` o `@fastify/rate-limit`** (faltan en el `node_modules` local, previo a la fase): no cargan acá.
- **Build de Quasar:** no se corrió; la interpolación de `<%= appOrigin %>` en los metatags está sin comprobar.
- **Pantallas:** ninguna se vio en un teléfono ni en un navegador. La app y el admin no tienen runner de componentes: las páginas `.vue` se cubren con tipos, eslint y tests de fuente.
- **Link que abre la app, vista previa en WhatsApp, nginx en el servidor:** nada de eso se pudo probar desde acá.

## Hallazgos abiertos (huecos)

1. **SC-2 / D-06 sin demostrar.** Faltan la huella de Play (prod y, si la hay, staging), el perfil de Apple con Associated Domains, el bloque de `App.entitlements` descomentado junto con la guardia (c) de `deep-link-files-source.test.ts`, nginx aplicado en el servidor (los dos hosts) y un build de cada tienda. Hasta entonces `pnpm check-well-known --strict` falla por diseño.
2. **El criterio 2 de la fase 223 en el ROADMAP** todavía menciona el código NOMBRE-APELLIDO. Lo tiene que ajustar el orquestador (este plan no toca el ROADMAP).
3. **Orden de despliegue.** Una app nueva que manda `pieceKind`/`pieceRef` o llama a `/invitations/fallback` contra una API vieja rechaza la activación con 400. API y app tienen que salir juntas (el pipeline de siempre lo hace; un build de tienda que se publique antes que la API, no).
4. **Vista previa en todos los links de la app.** Los `og:*` van en el `index.html` de la app, así que `/register`, `/r/trial` y cualquier otro link de `app.eltemplo.org` también muestran "Te invitaron a entrenar en El Templo". Aceptado en la investigación (A12), a confirmar por Franco.
5. **"Compartieron" queda corto.** Los links de Mis invitados enviados por el camino de respaldo (solo texto) no pasan por `share_pieces`, así que el bloque 1 de la consulta D-16 subcuenta.
6. **Nombres de columnas de la consulta D-16** (`bookings`, `subscriptions`, `attendance`): salen del schema y del SQL de D-17, no de producción. Hay que hacer `DESCRIBE` antes de correrla (la UAT lo dice).
7. **Escáneres.** Algunos escáneres de links que ejecutan JavaScript pueden sumar aperturas de más (supuesto A11).

## Supuestos de la fase (juntados de los SUMMARYs)

- La consulta de código del staff no tiene alcance por sede: un `admin_sede` ve el código de cualquier sede de su gimnasio (quien escribe por Instagram puede venir de cualquier sede).
- Tope de 30 pedidos cada 10 minutos por IP en las dos rutas públicas (`RATE_LIMITS.publicInvitation` y `publicInvitationOpen`). Un visitante que recargue mucho queda frenado un rato.
- Ruido de aperturas: el alumno que abre su propio link se cuenta (la app no sabe su código sin otra consulta), y en modo privado del navegador una recarga puede contar dos veces.
- Los textos de la página de llegada (los cinco estados), del aviso de código inexistente, de la salida sin cupo y del diálogo del código a mano son propuestos por el plan y no están confirmados por Franco. Están copiados en `224-UAT.md` sección 2.
- La vista previa sale también en links que no son de invitación (hallazgo 4).
- La suscripción en pausa cuenta como vigente: quien está pausado no ve "Tengo un código de invitación" en Planes.
- Sin cupo, la salida distingue: cuenta nueva con prueba disponible, prueba ya reservada, y ex alumno o prueba usada (se le ofrecen los planes sin prometer nada gratis).
- La imagen de la vista previa (variante A, terracota con el logo) se commiteó sin que Franco la viera.
- Los pasos de la `223-UAT.md` que ya no aplican (7, 8, 9) quedaron como "paso eliminado" en vez de renumerar.
- Un código con forma inválida o inexistente se loguea a nivel `debug` sin incluir el código.

## TDD / gates

El plan 16 no cambia código. Sin commits `fix(224-16)`.
