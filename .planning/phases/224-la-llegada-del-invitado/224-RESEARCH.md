# Phase 224: La llegada del invitado - Research

**Researched:** 2026-12-10
**Domain:** Invitaciones (API Fastify + Drizzle/MySQL, app Quasar/Capacitor, admin Quasar), links que abren la app, vista previa de WhatsApp, medición
**Confidence:** HIGH en el código del repo (leído en esta sesión); MEDIUM en requisitos de terceros (WhatsApp, Apple); las decisiones de texto y de imagen quedan para Franco

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### La página de llegada

- **D-01:** La página dice quién invita: nombre de pila del alumno, sede y cantidad de accesos. Ejemplo: "Franco te invita a entrenar en El Templo de [calle de la sede]. Tenés 3 sesiones gratis para probar". Sin foto y sin apellido. La sede se nombra por su calle, nunca "Centro/Sur". El "3" sale de la configuración de Invitaciones, no va fijo. Esto reemplaza la página genérica de la fase 194 (T-194-86) y necesita un dato público nuevo: hoy la página no consulta nada sin sesión.
- **D-02:** Un código que no existe se avisa en la misma página, antes de que la persona cree la cuenta. Hoy se entera recién después de registrarse.
- **D-03:** La página es igual para todas las piezas (invitación simple, semana, mes, año, logro). No cambia el texto según la pieza ni muestra números de entrenamiento del alumno. Qué pieza trajo a la persona queda anotado por dentro, para medir (D-13). Esto ajusta el criterio 1 del ROADMAP: "qué pieza la trajo" se registra, no se muestra.
- **D-04:** Cuenta primero, app después. El botón principal sigue siendo "Crear cuenta" en el navegador. Los botones de App Store y Google Play aparecen cuando la persona terminó de activar sus accesos. Así no hay código que se pierda entre el link y la tienda. Confirma D-19 de la 223 (los botones de descarga van en la llegada, no en la pieza).
- **D-05:** Vista previa del link al pegarlo solo en WhatsApp: una imagen fija y un texto fijo, iguales para todos los links. Ejemplo de texto: "Te invitaron a entrenar en El Templo. 3 sesiones gratis". No dice quién invita y no se arman imágenes por alumno. Cierra D-32 de la 223.
- **D-06:** El link de invitación abre la app en Android y en iPhone cuando está instalada, incluido `/invitacion/*` (criterio 2 del ROADMAP, sin cambios). Para Android hace falta que Franco saque la huella de firma de Play Console. Para iPhone hay que reactivar Associated Domains, que se sacó para destrabar un build.

#### El código de invitación

- **D-07:** Se vuelve al código anterior: primeras 4 letras del nombre más 4 caracteres al azar (ejemplo `FRAN-7K2Q`). El código NOMBRE-APELLIDO de la 223 (D-26 a D-28 de `223-CONTEXT.md`) se deshace. Motivos de Franco y de Claude: se podía adivinar y gastarle el cupo a otro alumno, y ponía el apellido en una imagen pública cuando la 223 había decidido que la pieza no lleve el nombre. No salió a producción: los 7.865 códigos de prod siguen con la forma anterior (medido el 2026-12-10), así que no hay códigos que migrar ni alias que mantener.
- **D-08:** La línea de la imagen (D-15 de la 223) no cambia de forma: "Usá el código FRAN-7K2Q en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba".
- **D-09:** Con el código no adivinable, no se construye el aviso al alumno cuando alguien activa su invitación ni ningún paso de aprobación.

#### El cupo

- **D-10:** El cupo no cambia: 2 invitaciones por mes por alumno, configurable en el admin, y se descuenta al activar.
- **D-11:** Sin puerta cerrada. Cuando el alumno ya no tiene cupo, al invitado no se le dice "no disponible": se le ofrece la primera clase gratis de siempre (la de la web) y queda anotado que llegó por ese alumno. Reemplaza el texto "Esta invitación no está disponible en este momento..." para ese caso.

#### Código a mano e Instagram

- **D-12:** Además del campo del registro, quien ya tiene cuenta y no tiene membresía ve una opción "Tengo un código de invitación", lo escribe y pasa a la pantalla de activar. Las reglas de quién puede ser invitado no cambian (D-14).
- **D-13:** Instagram: lo que responde quien atiende la cuenta de la sede queda fuera de la app. Del lado del sistema, en el admin se escribe un código y aparece quién invita y el link listo para copiar, y el buscador de quien invita acepta el código al cargar una invitación a mano (hoy solo busca por nombre o DNI). Claude entrega aparte un texto sugerido de respuesta para que Franco se lo pase a quien maneja la cuenta.
- **D-14:** Ex alumnos: queda la regla de hoy. Puede ser invitado quien nunca tuvo membresía o la terminó hace 6 meses o más (configurable en el admin), y la misma persona no puede ser invitada dos veces en 90 días. Franco lo preguntó y decidió no tocarla.

#### Qué se mide

- **D-15:** Se cuenta cada apertura del link: de qué alumno era, qué pieza lo trajo y el día. Nada del visitante (ni nombre ni datos personales). No se registra el canal: la app no sabe por qué app viajó la pieza (D-30 de la 223). Esto ajusta el criterio 3 del ROADMAP: "pieza y canal" pasa a ser "pieza".
- **D-16:** No hay meta fija. A las 4 semanas de estrenar, Claude arma el mismo cuadro (compartieron, abrieron, activaron, vinieron, compraron) al lado del de hoy y se lee con Franco.
- **D-17:** Embudo de hoy, medido en producción el 2026-12-10 (solo lectura): desde el 2026-10-28 se activaron 18 invitaciones (unas 3 por semana) de 15 alumnos distintos, sobre unos 900 activos. De esas 18, 14 vinieron al menos una vez y 4 compraron (varias siguen dentro del plazo). Una sola vez un alumno usó las 2 invitaciones del mismo mes. Ninguna anulada. Refrescar el número justo antes del estreno.

### Claude's Discretion

- Cómo se deshace el código NOMBRE-APELLIDO en la rama: qué se revierte de los planes 223-01 y 223-02 y qué pasa con la migración 0382 (columna ensanchada y `referral_code_legacy`), que no se subió. Dejar la app, los tests y las hojas `223-UAT.md` y `223-VERIFICATION.md` coherentes con el código anterior.
- Cómo se sirve la vista previa fija (metatags) y qué imagen se usa, dentro de la paleta de la marca.
- Texto exacto de la página de llegada, del aviso de código inexistente y del ofrecimiento de la primera clase gratis.
- Dónde aparece "Tengo un código de invitación" dentro de la app para quien no tiene membresía.
- Forma de guardar las aperturas y cómo evitar que recargas o robots inflen el conteo.
- Qué se expone en el dato público de la página (D-01) y cómo se limita para que no sirva para probar códigos en masa.

### Deferred Ideas (OUT OF SCOPE)

- Imagen de vista previa propia por alumno o por pieza: descartada por ahora (D-05). Volver si el link suelto resulta ser un camino importante.
- Página de llegada con los números de la pieza: descartada (D-03).
- Aviso al alumno cuando alguien activa su invitación: no hace falta con el código anterior (D-09).
- Lectura del resultado a las 4 semanas del estreno (D-16): no es una fase, es una consulta.
- "Rollout de datos v5.1 — poblar milestone_exercise_id": no tiene relación con la fase.

### Supuestos de Claude sin confirmar por Franco (del CONTEXT)

- La "primera clase gratis" de D-11 es el flujo que ya existe (`/r/trial` y la página de la web). **Esta investigación lo corrige en parte, ver "D-11" abajo:** `/r/trial` es el canje del magic link de campañas, no la primera sesión gratis.
- Con el link abriendo la app (D-06): con sesión de alumno va a activar; sin sesión muestra la misma página de llegada dentro de la app.
- El conteo de aperturas (D-15) se hace también cuando el código no existe o el alumno no tiene cupo.
</user_constraints>

<phase_requirements>
## Phase Requirements

`REQUIREMENTS.md` es de v6.1: no hay IDs. El planner mapea contra los criterios del ROADMAP (SC) ajustados por D-03 y D-15, y contra D-01..D-17.

| ID | Descripción | Qué de esta investigación lo habilita |
|----|-------------|---------------------------------------|
| SC-1 (ajustado por D-03) | La página de llegada muestra de quién viene la invitación; la pieza se registra, no se muestra | Endpoint público `GET /api/public/invitations/:code` (Pattern 2), `InvitacionLandingPage.vue` reescrita (Pattern 6) |
| SC-2 | El link abre la app en Android y iPhone, incluido `/invitacion/*` | Inventario D-06 (Pattern 8): manifest, `assetlinks.json`, AASA, entitlements, `deep-links.ts`, nginx; checklist de Franco |
| SC-3 (ajustado por D-15) | Queda registrado quién abrió (de qué alumno), con qué pieza, y si después activó, vino y compró | Tabla `invitation_link_opens` (Pattern 3), columnas `invitations.piece_kind/piece_ref` (Pattern 4), consulta del embudo (Code Examples) |
| SC-4 | El cupo se comporta como decidió el discuss cuando muchas personas abren la misma pieza | D-10 sin cambios; D-11 fallback a primera sesión gratis (Pattern 5) |
| SC-5 | Embudo de hoy medido | D-17 ya medido; consulta de comparación escrita (Code Examples) |
| D-07 | Vuelve `FRAN-7K2Q` | Revert de 5 commits de 223-01/02 (Pattern 1) + sufijo con `crypto.randomInt` |
| D-12 | "Tengo un código de invitación" | Diálogo compartido desde Mi Templo y Planes (Pattern 7) |
| D-13 | Admin: código → quién invita + link; buscador por código | `GET /api/admin/referrals/code-lookup` + búsqueda exacta por `referral_code` en `/admin/members/search` (Pattern 9) |
| D-04 | Botones de tiendas después de activar, solo en navegador | Constantes en la app + `Capacitor.isNativePlatform()` (Pattern 6) |
| D-05 | Vista previa fija en WhatsApp | `og:*` en `el-templo-app/index.html` + imagen estática (Pattern 10) |
| D-16/D-17 | Cuadro de comparación | SQL en Code Examples |
</phase_requirements>

## Summary

La fase tiene cuatro bloques de distinto riesgo. **Primero, deshacer el código NOMBRE-APELLIDO**: es un `git revert` limpio de 5 commits (`90e9f04c0`, `568421b63`, `fb6133021`, `be05110e5`, `b66f64086`). Ningún commit posterior toca esos 13 archivos (verificado con `git diff b66f64086 HEAD`), así que el revert aplica sin conflictos. La migración 0382 nunca salió de esta rama (`origin/master` y `origin/staging` llegan a 0381, verificado hoy con `git fetch`). Se borra y la numeración queda con un hueco en 0382. El runner no exige números consecutivos: aplica por nombre de archivo y ya hay 12 huecos en `origin/master`. Las migraciones nuevas de la 224 van desde **0385**. Lo que queda de la 223 con nombres de ejemplo (`FRANCO-MICELI` en 6 tests de la app y en `share-url.test.ts`) es texto de prueba sin lógica: conviene cambiarlo a `FRAN-7K2Q` por coherencia, no por necesidad.

**Segundo, la primera superficie pública de invitaciones**: dos rutas sin sesión, una de lectura (nombre de pila, sede por calle, accesos, estado) y otra que cuenta aperturas. Siguen el precedente exacto de `GET /api/web/site-data`: plugin dentro de `temploMarketingModule` (`modules-boot.ts`), tenant `DEFAULT_PUBLIC_TENANT_ID`, `config.rateLimit` con `@fastify/rate-limit` ya instalado (`^11.2.0`, `global: false`). Disparan los gates de tenancy conocidos: manifiesto ISO-01, `lint:tenant`, sentinel y, por la tabla nueva, los 5 conteos fijos. La ruta de admin bajo `/api/admin/referrals` y la de alumno bajo `/api/members/referrals` además piden su caso ISO-03.

**Tercero, el link que abre la app**: casi todo es código que se puede dejar listo ya (filtro del manifest, rutas en la AASA, `deep-links.ts`, tipo de contenido de la AASA en `deploy/nginx`). El resto depende de Franco: la huella SHA-256 de Play, la capacidad Associated Domains con su perfil de iOS, el ajuste de nginx en el servidor y un build de tiendas. **No hay que descomentar el entitlement de iOS antes de que Franco actualice el perfil**, porque eso rompe el build de iPhone, que fue exactamente la razón por la que se sacó.

**Cuarto, la vista previa fija**: como `app.eltemplo.org` sirve el mismo `index.html` para toda ruta (`try_files ... /index.html`), la única forma sin tocar nginx es poner los `og:*` en `el-templo-app/index.html`. Lo heredan todos los links de la app, cosa aceptable porque casi todos los links que se pegan en un chat son de invitación. La imagen puede salir de assets existentes (`agora-olimpo.webp` con el mismo tratamiento terracota de la pieza sin foto, más `desafio-aura/el-templo.png`). Un prototipo armado con ImageMagick, ya instalado en el sistema, pesa 42 KB a 1200x630, sin azul.

**Primary recommendation:** Revertir primero (plan 1, aislado), después la base de datos y la API pública con sus gates, después la app y por último el admin. Todo lo que depende de Franco va a un checklist `224-CHECKLIST-FRANCO.md` sin bloquear la cadena.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Resolver código → invitador, estado del cupo, accesos, sede | API / Backend | — | Reglas y cupo viven en `invitation-rules.ts`; el navegador nunca decide |
| Página de llegada (textos, estados, botones) | Browser / Client (SPA) | API | La SPA pinta lo que devuelve la ruta pública |
| Contar aperturas sin robots | Browser / Client (dispara) | API + DB (guarda) | Los crawlers de vista previa no ejecutan JS; el servidor solo suma |
| Evitar recargas | Browser (marca local por día) | API (rate limit por IP) | Sin datos del visitante en el servidor |
| Vista previa de WhatsApp | CDN / Static (`index.html` + imagen en `public/`) | nginx (servidor de Franco) | SPA estática, sin SSR |
| Link abre la app | OS (App Links / Universal Links) + archivos `.well-known` estáticos | App nativa (`deep-links.ts`) | Verificación del sistema operativo contra el dominio |
| Primera sesión gratis (D-11) | API (`/members/scheduling/trial-eligibility`, `/reserve-trial`) | App (Reservas) | Ya existe; solo se ofrece |
| Registro del fallback "llegó por este alumno" | API + DB | App (lo dispara al mostrar la oferta) | Sesión del invitado, userId del token |
| Código → quién invita (staff) | API (admin) | Admin (diálogo) | Roles `INVITATION_ROLES` |

## Standard Stack

### Core (ya instalado, sin cambios)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `fastify` | ^5.7.4 | Rutas públicas y de admin | Stack del repo [VERIFIED: el-templo-api/package.json] |
| `@fastify/rate-limit` | ^11.2.0 | Tope por IP en las rutas públicas (`config.rateLimit`, `global: false`) | Ya registrado en `app.ts:193` [VERIFIED: codebase] |
| `drizzle-orm` + `mysql2` | (repo) | Tabla de aperturas, columnas en `invitations` | Stack del repo [VERIFIED: codebase] |
| `node:crypto` `randomInt` | Node 22 (built-in) | Sufijo del código no adivinable | Built-in, sin dependencia [ASSUMED: API estándar de Node] |
| `quasar` / `@quasar/app-vite` | ^2.16 / 2.4.1 | `htmlVariables` para los `og:*` del `index.html` | Soportado en la versión instalada (`quasar-config-file.js:527,1146`) [VERIFIED: node_modules] |
| `@capacitor/app` | 8.0.0 | `appUrlOpen` (retiene el evento hasta que se consume, Android e iOS) | `AppPlugin.java:146` y `AppPlugin.swift:54` con `retainUntilConsumed` [VERIFIED: node_modules] |
| `vitest` | ^4.0.18 (app), API con `vitest.config.unit.ts` | Tests puros locales | Ya en uso [VERIFIED: codebase] |

### Supporting (herramientas del sistema, no dependencias del proyecto)

| Herramienta | Versión | Uso | Cuándo |
|---------|---------|---------|-------------|
| ImageMagick `convert` | `/usr/bin/convert` | Generar una vez `public/og/invitacion-v1.jpg` desde assets existentes | Solo en el plan de la vista previa; el JPG se commitea |

### Alternatives Considered

| En vez de | Se podría | Tradeoff |
|------------|-----------|----------|
| `og:*` en `index.html` (todas las rutas) | `location ^~ /invitacion/` en nginx con `sub_filter` o un HTML aparte | Precisión por ruta, pero requiere tocar el servidor (SSH, decisión de Franco); descartado para esta fase |
| Contador por día (`opens` con upsert) | Una fila por apertura | Más detalle (hora), más filas, nada que se use; el contador basta para D-15/D-16 |
| Ruta pública dentro de `temploMarketingModule` | Registrarla en `app.ts` con categoría `global` | `global` exige motivo y rompe el precedente de `site-data`; marketing ya resuelve `DEFAULT_PUBLIC_TENANT_ID` en el guard |
| Constantes de tiendas en la app | `system_settings` `app.store_url.*` por la ruta pública | Las settings pueden estar en `null` (nacieron sin fila, fase 179-12); las URLs son estables y ya están en `el-templo-web/data/app-landing.ts:217-218` |

**Installation:** ninguna. No se instala nada.

## Package Legitimacy Audit

**Ninguna dependencia nueva.** La fase usa solo lo instalado (`@fastify/rate-limit`, `@capacitor/app`, Quasar, Drizzle) y módulos built-in de Node (`node:crypto`). slopcheck no se corrió porque no hay paquetes que evaluar.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (ninguno nuevo) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** ninguno.
**Packages flagged as suspicious [SUS]:** ninguno.
**Regla del milestone:** si un plan cree necesitar una dependencia, queda bloqueado hasta el OK de Franco.

## Architecture Patterns

### System Architecture Diagram

```
 Alumno comparte pieza (223)                       Instagram (historia)
   link app.eltemplo.org/invitacion/FRAN-7K2Q        código leído en la imagen
   ?utm_campaign=<kind>&utm_content=<kind>-<ref>            │
            │                                               ├──> DM a @eltemplomdp ──> staff: admin
            v                                               │      "Buscar código" ──> GET /api/admin/referrals/code-lookup
  WhatsApp arma vista previa ──GET HTML──> nginx ──> index.html (og:* fijos, imagen /og/invitacion-v1.jpg)   (sin JS: no cuenta)
            │                                               └──> lo escribe en la app ("Tengo un código", D-12)
            v toca el link                                                    │
   ┌─ ¿app instalada y dominio verificado? ─┐                                 │
   │ sí: appUrlOpen ──> deep-links.ts        │ no: navegador ──> SPA          │
   │   ──> router /invitacion/:code?utm..    │   ──> /invitacion/:code        │
   └───────────────┬─────────────────────────┘                                │
                   v                                                          │
       InvitacionLandingPage                                                  │
        1. formato válido? no ──> "ese código no existe" (sin API)            │
        2. GET /api/public/invitations/:code ──> {status, firstName, sede, accesos}
        3. POST /api/public/invitations/:code/opens {kind, ref} (1 vez por día y pieza, marca local)
           └──> upsert invitation_link_opens (tenant, inviter, kind, ref, día) +1
        4. guarda pendiente {code, piece} (7 días)
        status=ok ─────────┐  status=unavailable ──> oferta 1ra sesión gratis  status=not_found ──> aviso D-02
                           v                         (mismo camino de cuenta)
        con sesión ──> ActivarInvitacionPage <── sin sesión: Crear cuenta / Ya tengo cuenta
                           │ GET /members/referrals/invitations/eligibility
                           ├─ eligible ──> POST /activate {code, branchId, phone, dni, pieceKind, pieceRef}
                           │                 └──> invitations (+piece) ──> done: "Reservar" + tiendas (solo navegador, D-04)
                           ├─ inviter_quota_exhausted | inviter_not_member (D-11)
                           │     ──> POST /members/referrals/invitations/fallback {code} ──> invitation_fallbacks
                           │     ──> trial-eligibility? sí ──> "Reservá tu primera sesión gratis" (/reservas)
                           │                             no ──> planes
                           └─ motivo definitivo ──> mensaje del servidor (sin cambios)
```

### Recommended Project Structure

```
el-templo-api/src/
├── db/migrations/0385_invitation_link_opens.sql       # tabla de aperturas (+ fallbacks, ver Pattern 5)
├── db/migrations/0386_invitations_piece.sql           # piece_kind/piece_ref en invitations
├── db/schema/invitation-link-opens.ts                 # (+ invitation-fallbacks.ts)
├── modules/referrals/public-routes.ts                 # GET :code y POST :code/opens (sin sesión)
├── modules/referrals/public-invitation.ts             # servicio: estado público + registrar apertura
├── modules/referrals/piece-from-utm.ts                # hoja pura: kind/ref válidos o null
├── modules/referrals/admin-routes.ts                  # + GET /code-lookup
└── modules-boot.ts                                    # + plugin en temploMarketingModule
el-templo-app/
├── index.html                                         # og:* fijos
├── public/og/invitacion-v1.jpg                        # imagen fija
├── public/.well-known/apple-app-site-association      # + /invitacion/*
├── src-capacitor/android/app/src/main/AndroidManifest.xml   # + pathPrefix /invitacion/
└── src/
    ├── utils/deep-link-route.ts                       # hoja pura (sale de boot/deep-links.ts)
    ├── utils/invitation-landing.ts                    # modelo puro de la página (estado → textos)
    ├── utils/invitation-open-mark.ts                  # marca local "ya contada hoy"
    ├── utils/store-links.ts                           # URLs de tiendas + "mostrar solo en navegador"
    ├── utils/pending-invitation.ts                    # + pieza (compatible con lo guardado)
    ├── components/InvitationCodeDialog.vue            # D-12
    ├── pages/InvitacionLandingPage.vue
    └── pages/ActivarInvitacionPage.vue
el-templo-admin/src/components/InvitationCodeLookupDialog.vue  # D-13
deploy/nginx/app.eltemplo.org (+ app-staging)          # tipo de contenido de la AASA (lo aplica Franco)
```

### Pattern 1: Deshacer NOMBRE-APELLIDO (D-07)

**Inventario exacto** [VERIFIED: `git diff --name-only 7371b1a45 b66f64086`]. Los commits de código de 223-01 y 223-02 tocan 13 archivos y ningún commit posterior los volvió a tocar:

| Archivo | Commit(s) | Qué pasa con el revert |
|---|---|---|
| `el-templo-api/src/db/migrations/0382_referral_code_names.sql` | `90e9f04c0` | Se borra |
| `el-templo-api/test/migrations/0382-referral-code-names.test.ts` | `90e9f04c0` | Se borra |
| `el-templo-api/src/db/schema/users.ts` | `90e9f04c0` | `referral_code` vuelve a `varchar(16)`, sin `referralCodeLegacy` ni su índice |
| `el-templo-api/src/modules/referrals/name-code.ts` | `568421b63` | Se borra |
| `el-templo-api/test/unit/referral-name-code.test.ts` | `568421b63` | Se borra |
| `el-templo-api/src/modules/referrals/service.ts` | `fb6133021` | `generateReferralCode` vuelve a `PREFIJO-XXXX`; `resolveReferralCode` sin alias |
| `el-templo-api/src/modules/referral-partners/code-resolver.ts` | `be05110e5` | Vuelve el orden partner → promo → socio |
| `el-templo-api/src/modules/referral-partners/service.ts` | `be05110e5` | Se va el comentario del invariante |
| `el-templo-api/test/referrals/code-names.test.ts` | `b66f64086` | Se borra |
| `el-templo-api/test/referral-partners/code-resolver.test.ts` | `b66f64086` | Se van los 4 casos de "alumno primero" |
| `el-templo-api/test/referrals/code-generation.test.ts` | `b66f64086` | Vuelve `clearCode` original |
| `el-templo-api/test/auth/register.test.ts`, `test/referrals/anti-fraud.test.ts` | `b66f64086` | `CODE_RE` vuelve a `/^[A-Z]+-[A-Z0-9]+$/` |

**Comando:** `git revert --no-commit b66f64086 be05110e5 fb6133021 568421b63 90e9f04c0` y un solo commit `revert(224): vuelve el código FRAN-7K2Q (D-07)`. Los commits de docs (`5c51dfaa4`, `a6776f5ff`) quedan como historia.

**Qué NO depende del formato** (verificado por grep): `share/service.ts:176` llama a `generateReferralCode(ctx, userId)` con la misma firma de antes; `share-url.ts` arma `/invitacion/<code>` con cualquier código; la app (`utils/invitation-code.ts`, tope 24, `[A-Z0-9-]`) **no se tocó en la 223** y acepta los dos formatos; `piece-layout.ts` parte códigos largos en su propia línea (el test `UN-CODIGO-LARGUISIMO` sigue siendo válido). Los `FRANCO-MICELI`, `JUAN-PEREZ` y `ANA-PEREZ` de `src/modules/share/__tests__/*` (6 archivos) y de `test/unit/share-url.test.ts` son strings de ejemplo: pasarlos a `FRAN-7K2Q` es cosmético y recomendable.

**Endurecimiento recomendado, de una línea:** `defaultSuffix()` usa `Math.random` con el comentario "la unicidad la garantiza el UNIQUE, NO la entropía — no hace falta crypto RNG" (`service.ts` base, líneas 113-115 y 951-958). D-07 ahora depende de que el sufijo **no se pueda adivinar**, así que conviene pasar a `randomInt(SUFFIX_ALPHABET.length)` de `node:crypto`. El generador inyectable de los tests no cambia. Hay 36^4 = 1.679.616 sufijos por prefijo [VERIFIED: `SUFFIX_ALPHABET` de 36 caracteres, `SUFFIX_LENGTH = 4`].

**Migración 0382, opciones:**
- **A (recomendada): borrarla con el revert.** Queda un hueco en 0382. El runner (`src/db/run-migrations.ts`) lee todos los `*.sql`, los ordena por nombre y saltea los que ya están en `_migrations`. No valida que los números sean consecutivos, y `origin/master` ya tiene 12 huecos (0038, 0101-0102, 0245-0253, 0263-0269, entre otros) [VERIFIED: codebase]. Ninguna base compartida la aplicó: staging y prod llegan a 0381, y este worktree no tiene `.env`, así que tampoco hay una base local conectada.
- B: dejar la columna ancha y `referral_code_legacy` sin uso. Sería una columna muerta que llega a prod y una deriva de schema sin motivo. Descartada.
- No reusar el número 0382 ni renumerar 0383/0384: los docs de la 223 los citan, y renumerar haría que una base que ya los aplicó los volviera a correr.

**Docs de la 223 a dejar coherentes** (Claude's Discretion):
- `223-UAT.md`: sección B (pasos 6 a 9), paso 28 ("no su nombre y apellido"), sección J (ítems 2, 3, 4 y 9) y el primer "hueco conocido" (partner `JUANPEREZ`). Reescribir el paso 6 como "el código tiene cuatro letras del nombre, guion y cuatro caracteres" y borrar el 7 (homónimos), el 8 (alias) y el 9.
- `223-VERIFICATION.md`: filas del criterio 2, D-26 y D-28, el riesgo 1 (línea 62) y la lista de tests sin correr (línea 86). Marcarlas como "deshecho por D-07 de la 224".
- `223-VALIDATION.md`: filas 223-01-xx y 223-02-xx.
- Una nota en `223-CONTEXT.md` (D-26 a D-28) y en `MILESTONE.md` (línea "El código de invitación pasa a ser NOMBRE-APELLIDO"). La UAT de la 223 todavía no se hizo, así que la hoja tiene que estar corregida antes de que Franco la use.

### Pattern 2: Ruta pública de la página de llegada (D-01, D-02)

**Registro:** nuevo plugin `invitationPublicRoutes` en `modules/referrals/public-routes.ts`, sumado a `temploMarketingModule.routes` en `modules-boot.ts` con `prefix: "/api/public/invitations"`. Es el mismo camino que `GET /api/web/site-data`: el guard de módulo resuelve `DEFAULT_PUBLIC_TENANT_ID` por la rama (3) de `module-registry.ts:69` ("cae acá TODO marketing") y el handler usa `{ tenantId: DEFAULT_PUBLIC_TENANT_ID }`, nunca un dato del request [VERIFIED: `web-public/routes.ts`, `modules-boot.ts:107`]. Los códigos son únicos por tenant (`uq_users_tenant_referral_code`), así que un código de otro gimnasio responde `not_found` en `app.eltemplo.org`, que es el comportamiento correcto.

**Contrato propuesto:**

```ts
// GET /api/public/invitations/:code   (params: code ^[A-Za-z0-9-]{1,24}$)
type PublicInvitation =
  | { status: "ok"; inviterFirstName: string; branchLabel: string | null;
      accesses: number | null; accessBusinessDays: number }
  | { status: "unavailable"; inviterFirstName: string; branchLabel: string | null } // sin cupo o sin membresía (D-11)
  | { status: "not_found" };                                                         // D-02
```

- `inviterFirstName`: `users.first_name` solamente (T-194-35 ya lo expone en `eligibility`). Nunca el apellido ni el id.
- `branchLabel`: la sede del invitador, `COALESCE(branches.public_name, branches.name)`. `public_name` ya trae la calle ("Juan B. Justo", "Mario Bravo", "Barcelona (Eixample)") según la migración `0271_seed_branches_web.sql`. Si la sede es virtual o inactiva, va `null` y la página dice "en El Templo" sin sede. Ojo con "El Templo Park": si el valor ya empieza con "El Templo", la página no le antepone "El Templo de".
- `accesses`: `getInvitationAccessesPerCountry(db, ctx)[país de la sede del invitador]`, la misma fuente que usa la pieza de la 223 (`share/service.ts:32`) [VERIFIED]. `accessBusinessDays` sale de `getInvitationSettings`.
- `unavailable` sale de `InvitationRules.evaluateInviterCanInvite`, la única fuente de la regla "puede invitar hoy". `inviter_not_found`, un usuario borrado o un código inexistente dan `not_found`.
- No hace falta distinguir sin cupo de sin membresía hacia afuera (ME-03 de la 194: el invitado no se entera del estado del invitador). Adentro sí se distingue, en la tabla de fallback (Pattern 5).
- `Cache-Control: no-store` (el estado cambia con el cupo).
- Respuestas 200 con `status` en los tres casos, para no ensuciar Sentry con 404 esperados.

**Enumeración (T-224-xx):** un atacante que prueba códigos aprende un nombre de pila y una calle. El valor es bajo pero no nulo. Mitigaciones:
1. `config.rateLimit` por IP: `publicInvitation: { max: 30, timeWindow: "10 minutes" }`. Un visitante real hace 1 GET y 1 POST, más alguna recarga.
2. Sufijo con `crypto.randomInt` (Pattern 1). Con el prefijo conocido ("JUAN") y unos 100 alumnos con ese prefijo, la probabilidad por intento es de alrededor de 6e-5. Con el tope de arriba son unos 4.300 intentos por día por IP: alrededor de 0,26 aciertos por día y por IP.
3. Sin datos que sirvan para otra cosa: no se devuelve el cupo usado ni el estado de membresía. Tampoco el id.
4. El POST de aperturas solo suma si el código existe, sin contar a ciegas.

`[ASSUMED]` el tope exacto (30 cada 10 minutos). Es una elección razonable, no una medición.

### Pattern 3: Conteo de aperturas (D-15)

**Tabla `invitation_link_opens`** (gym-owned, strict en el módulo `referrals`). Copia el precedente de `community_list_opens` de la migración 0354, contador con `open_count` [VERIFIED: codebase]:

| Columna | Tipo | Nota |
|---|---|---|
| `id` | int PK AI | |
| `tenant_id` | int NOT NULL DEFAULT 1, FK `tenants` | `tenantIdColumn()` |
| `inviter_id` | int NOT NULL, FK `users` ON DELETE CASCADE | de qué alumno era |
| `piece_kind` | varchar(20) NOT NULL | `invite`/`week`/`month`/`year`/`achievement`, o `none` sin utm (links de Mis invitados, código tipeado) |
| `piece_ref` | int NOT NULL DEFAULT 0 | 0 con `none` |
| `opened_on` | date NOT NULL | día en la zona de la sede del invitador (`todayInTz`) |
| `open_count` | int NOT NULL DEFAULT 1 | |
| `first_opened_at`, `last_opened_at` | timestamp | |
| UNIQUE | `(tenant_id, inviter_id, piece_kind, piece_ref, opened_on)` | Sin columnas NULL en la clave: con NULL, MySQL permite duplicados y el upsert no suma |
| KEY | `(tenant_id, opened_on)` | para el cuadro de D-16 |

- **Escritura:** `POST /api/public/invitations/:code/opens`, body `{ kind?: string; ref?: number }`, devuelve 204. Si el código no existe, 204 sin fila (los links que comparte la app siempre llevan un código válido, así que un código inexistente es un error de tipeo o alguien probando). `INSERT ... ON DUPLICATE KEY UPDATE open_count = open_count + 1, last_opened_at = NOW()` con `tenantValues(ctx, ...)`.
- **La pieza:** `share-url.ts` pone `utm_campaign=<kind>` y `utm_content=<kind>-<ref>` [VERIFIED]. Una hoja pura `piece-from-utm.ts` valida `kind ∈ PIECE_KINDS` y que `ref` sea un entero no negativo. Si algo no cierra, la apertura se guarda como `none`/0. No hace falta validar que el `ref` sea del invitador: `share_pieces` ya tiene esa verdad, y una pieza inventada solo ensucia el conteo de ese alumno.
- **Robots:** el crawler de WhatsApp hace un GET del HTML con `User-Agent: WhatsApp/2.x` y no ejecuta JS [CITED: developers.facebook.com/documentation/business-messaging/whatsapp/link-previews]. Contar desde la SPA los excluye solos, igual que a iMessage, Telegram y Slack. `[ASSUMED]` algunos escáneres de seguridad que ejecutan JS pueden sumar; el impacto es menor.
- **Recargas:** marca en `localStorage` con la clave `invitation-open:<CODE>:<kind>:<ref>` y el día local. Si ya está para hoy, no se llama. Best-effort: en modo privado cuenta de más, y es aceptable.
- **El alumno abriendo su propio link:** si hay sesión y el código es el del propio usuario, no se cuenta. Requiere conocer el código propio. Si no está a mano, aceptar el ruido y anotarlo.
- **Sin datos del visitante:** ni IP ni user agent en la tabla. Pino loguea la IP de cada request en los logs del proceso; eso no se persiste en la base y es igual para toda la API.
- **Con sin cupo o sin membresía, también se cuenta** (supuesto del CONTEXT, confirmado como recomendación: la apertura ocurrió).

### Pattern 4: Qué pieza trajo a quien activó (D-03 "queda anotado por dentro")

Las aperturas son anónimas: no hay forma de unir "esta apertura" con "esta activación". Para saber qué pieza trajo a quien activa hay que llevar la pieza hasta la activación:
- `pending-invitation.ts` guarda `{ code, savedAt, piece?: { kind, ref } }`. Los valores viejos sin `piece` se leen igual (compatibilidad hacia atrás).
- `POST /members/referrals/invitations/activate` acepta `pieceKind?` y `pieceRef?` opcionales. Migración 0386: `invitations.piece_kind varchar(20) NULL`, `piece_ref int NULL`. Se validan con la misma hoja pura y lo que no cierra va como NULL.
- **Pitfall:** el body del activate tiene `additionalProperties:false` **y** `rejectUnknownBodyKeys(INVITATION_ACTIVATE_BODY_KEYS)` (`routes.ts:132`). Una app que mande `pieceKind` a una API vieja recibe un 400 y la activación falla. La API tiene que estar desplegada antes que cualquier build que mande los campos. El pipeline despliega los tres juntos, pero hay que tenerlo presente con los builds de tienda.
- `signup_attributions.utm_campaign` no alcanza: solo existe si la persona se registró en el navegador **en la misma pestaña** (first-touch en `sessionStorage`, `boot/attribution.ts`). Quien ya tenía cuenta o llega por la app nativa (el `appUrlOpen` no pasa por `window.location`) no deja utm.

### Pattern 5: Sin cupo → primera sesión gratis (D-11)

**Corrección al supuesto del CONTEXT:** `/r/trial` **no** es la primera sesión gratis. Es el aterrizaje del magic link de campañas (fase 180, `MagicLinkPage.vue`, canje de token `?t=`) [VERIFIED: `router/routes.ts:33`, `campaigns/service.ts:52`]. La "primera clase gratis" de la web (`el-templo-web/components/PrimeraClaseGratisContent.vue`) es: elegir sede → `https://app.eltemplo.org/register?branchId=...` → cuenta nueva con `status: "freemium"` (`auth/routes.ts:448`) → en Reservas, **sesión de prueba gratis** por `POST /api/members/scheduling/reserve-trial`.

Reglas de `TrialService.getTrialEligibility` (`trials-service.ts:621-756`) [VERIFIED]:
- Elegible solo si `users.status === "freemium"`, sin suscripción `active/paused/scheduled`, sin beneficio de partner `free_pass` y sin una reserva de prueba no cancelada. Una por vida.
- Pide teléfono si el perfil no lo tiene (`phoneRequired`).

**¿Sirve tal cual para quien llega con un código sin cupo?**
- **Cuenta nueva (el caso común): sí.** Se registra (`freemium`) → la app la lleva a Activar (el servidor devuelve `invitation.code` porque el código resuelve a un socio, sin mirar el cupo) → eligibility devuelve `inviter_quota_exhausted` → la app ofrece "Reservá tu primera sesión gratis" → `/reservas`, que ya pinta el estado de prueba para un freemium elegible (no lee `?trial=1`: lo decide la elegibilidad cargada en `useUserStore`).
- **Ex alumno o quien ya usó su prueba: no.** `getTrialEligibility` da `eligible:false`. Para ese caso hay que ofrecer los planes (`/planes`) con un texto que no prometa una sesión gratis. `[ASSUMED]` es aceptable para Franco.

**"Queda anotado que llegó por ese alumno":**
- Hoy, para cuentas nuevas, `signup_attributions.ref_code` guarda el código: `recordRegisterAttribution` corre en **todo** `/auth/register`, también en la app nativa, y `effectiveRef` se llena cuando `resolveSignupCode` dice `member`, sin importar el cupo (`auth/routes.ts:368-372, 629-634`) [VERIFIED]. Pero el canal queda como `otro` si vino con `utm_source=app` (Pitfall 1), y nada se guarda para quien ya tenía cuenta.
- **Recomendado:** tabla `invitation_fallbacks` (gym-owned, strict en `referrals`): `tenant_id`, `invitee_user_id` (FK users CASCADE), `inviter_id` (FK users CASCADE), `reason` enum(`inviter_quota_exhausted`, `inviter_not_member`), `created_at`, UNIQUE `(tenant_id, invitee_user_id, inviter_id)`. Se escribe con `POST /api/members/referrals/invitations/fallback {code}` (userId del token, `INSERT IGNORE`/upsert idempotente) cuando Activar muestra la oferta. Una sola fuente para cuentas nuevas y existentes, y distingue sin cupo de sin membresía, que el CONTEXT pidió separar.
- Alternativas: (b) escribir dentro del `GET eligibility`, sin ruta nueva pero con un GET que escribe, poco explícito; (c) aceptar el hueco de las cuentas existentes y medir con `signup_attributions.ref_code`. Recomendación: la tabla. Cuesta lo mismo que la de aperturas si van en la misma migración y el mismo commit (los conteos suben de a 2).

**Textos del servidor:** `INVITEE_MESSAGES.inviter_quota_exhausted` e `inviter_not_member` hoy comparten "Esta invitación no está disponible en este momento..." (`invitation-types.ts:166-173`). Cambiar ese texto en el servidor **mejora también los builds viejos de la app**, que muestran el `message` del servidor. Propuesta: "Las invitaciones de quien te invitó ya se usaron este mes, pero podés venir a tu primera sesión gratis: reservala desde Reservas." Los tests de `test/invitations/member-routes.test.ts` comparan contra la constante, no contra el texto [VERIFIED], así que no se rompen. Usar "sesión", nunca "clase" (regla del milestone), aunque la card de Mi Templo hoy diga "Clase de prueba gratis".

### Pattern 6: Página de llegada y Activar (app)

- `InvitacionLandingPage.vue` queda fina y el modelo pasa a una función pura en `utils/invitation-landing.ts`, testeable en node: `(status, datos) → { headline, note, primary, secondary }`. El `.vue` no se typechequea en este entorno (ver Environment), así que la lógica tiene que vivir en `.ts`.
- Orden en `onMounted`: (1) `normalizeInvitationCode(route.params.code)`; si es null, el aviso D-02 sin llamar a la API; (2) GET público; (3) POST de apertura con marca local; (4) guardar el pendiente con la pieza **solo** si `ok` o `unavailable`; (5) con sesión, `router.replace({ name: 'activar-invitacion' })`, igual que hoy.
- La pieza sale de `route.query.utm_campaign` y `utm_content` con la misma validación pura que la API.
- `ActivarInvitacionPage.vue`: nuevo `stage: 'fallback'` para `inviter_quota_exhausted`/`inviter_not_member` (tanto del GET eligibility como del 409 del activate). Consulta `getTrialEligibility()` (`useSchedulingApi.ts:157`) y elige botón. Dispara el POST de fallback una vez.
- **D-04:** en `stage === 'done'` y **solo** si `!Capacitor.isNativePlatform()`, botones a App Store y Google Play. URLs en `utils/store-links.ts`: `https://apps.apple.com/app/el-templo-calistenia/id6761773726` y `https://play.google.com/store/apps/details?id=com.eltemplo.app`, copiadas de `el-templo-web/data/app-landing.ts:217-218` [VERIFIED], con un test de fuente que verifique que coinciden con las de la web (protege la duplicación). La función pura `showStoreButtons(platform)` se puede testear.
- **Textos (Claude's Discretion, `[ASSUMED]`, para que Franco los vea):** recordar que la persona está en el navegador ("Franco te invita a entrenar en El Templo de Mario Bravo. Tenés 3 sesiones gratis para probar. Creá tu cuenta acá y activá tu invitación"); código inexistente: "No encontramos ese código. Revisá que esté bien escrito o pedile a quien te invitó que te mande el link de nuevo"; sin cupo: "Franco te invitó a El Templo. Creá tu cuenta y reservá tu primera sesión gratis".

### Pattern 7: "Tengo un código de invitación" (D-12)

Qué ve hoy alguien con sesión y sin membresía [VERIFIED]:
- **Mi Templo:** la card de hoy en `sin-plan-nunca` ("Empezá hoy / Arrancá tu plan", principal Planes, link "Clase de prueba gratis" si es elegible) o en `sin-plan-vencio` ("Te extrañamos / Renová tu plan", link "Ver otros planes") (`today-card.ts:334-360`). La card admite **un solo** link y tiene alto fijo (fase 197, `TodayCard.vue:66`), así que no se puede sumar ahí una tercera acción.
- **Perfil:** fila "Tu plan" con "Sin plan activo".
- **Planes** (`/planes`): adonde llevan los dos botones de la card.

Recomendado: un componente `InvitationCodeDialog.vue` (campo normalizado con `normalizeInvitationCode`; al confirmar, `router.push({ name: 'activar-invitacion', query: { code } })`, porque Activar ya lee `route.query.code`) abierto desde (a) un link fino debajo de la card de hoy en Mi Templo cuando `todayCard.kind ∈ {sin-plan-nunca, sin-plan-vencio}` y la sede no es virtual, y (b) un link en la página de Planes. Activar ya está exenta de onboarding (`routes.ts:107`). Las reglas de D-14 las aplica el servidor sin cambios.

### Pattern 8: El link abre la app (D-06)

| Pieza | Estado hoy | Cambio en código (ahora) | Depende de Franco |
|---|---|---|---|
| `AndroidManifest.xml:28-33` | un filtro `autoVerify` con `pathPrefix="/r/trial"` | sumar `<data ... android:pathPrefix="/invitacion/" />` en el mismo filtro | Build de tienda (el manifest va compilado) |
| `public/.well-known/assetlinks.json` | huellas `TODO_` (nunca funcionó) | nada en código | Huella SHA-256 del **certificado de la clave de firma de apps** de Play (no la de subida); staging opcional (si no hay huella, sacar esa entrada **y** ajustar `REQUIRED_PACKAGES` de `scripts/check-well-known.mjs`) |
| `public/.well-known/apple-app-site-association` | `paths: ["/r/trial","/r/trial*"]` | sumar `"/invitacion/*"` | — |
| AASA en nginx | sin extensión: nginx no la manda como `application/json` (`docs/guia-195...:500`, `ROLLOUT-195.md:69`) | dejar en `deploy/nginx/app.eltemplo.org` (y `app-staging`) `location = /.well-known/apple-app-site-association { default_type application/json; }` | Aplicarlo en el servidor (las configs de nginx no las despliega CI: no aparecen en `.github/workflows`) |
| `ios/App/App/App.entitlements` | Associated Domains comentado: el perfil "El Templo App Store Distribution" no tenía la capacidad y el archive falló en la v1.5.5 (memoria `reminder_ios_deeplinks_associated_domains`) | **No descomentar en la cadena.** Descomentarlo sin el perfil nuevo rompe el build de iPhone | Activar la capacidad en developer.apple.com → regenerar el perfil → secret `IOS_PROVISION_PROFILE_BASE64` → recién ahí descomentar → build |
| `src/boot/deep-links.ts` | `resolveDeepLinkRoute` solo reconoce `/r/trial`; lo demás se ignora; sin sesión manda a `/login` | Sacar la resolución a `utils/deep-link-route.ts` (pura). `/invitacion/<code>` con `^[A-Za-z0-9-]{1,24}$` → `/invitacion/<CODE>` conservando **solo** `utm_campaign` y `utm_content` (lista blanca, sin redirect abierto). Para invitaciones: **sin canje de token y sin `/login`**: ir directo, porque la landing ya decide con sesión o sin ella | — |

**Checklist para Franco** (`224-CHECKLIST-FRANCO.md`, sin bloquear la cadena): huella de Play → pegar en `assetlinks.json` → `pnpm --dir el-templo-app check-well-known --strict` → deploy web de la app → volver a verificar el dominio en Play Console. Capacidad de Apple → perfil → secret → descomentar entitlements → build. nginx de la AASA → `curl -sI https://app.eltemplo.org/.well-known/apple-app-site-association` tiene que decir `application/json`. Build de tiendas: ya hace falta por la 223, con `@capacitor/filesystem`. La versión la define Franco, la fase no la sube.

### Pattern 9: Admin, código → quién invita (D-13)

- **Buscador:** `ReferrerSelect.vue` usa `GET /api/admin/members/search` → `MemberService.searchMembers`, que filtra con `buildMemberNameSearchCondition` (nombre, apellido, email, DNI con `LIKE`) [VERIFIED: `shared/member-search.ts:36-76`]. Sumar **solo en `searchMembers`**, no en el helper compartido (lo usan otros listados), un `OR users.referral_code = UPPER(:search)` cuando la búsqueda tiene forma de código: sin espacios, con guion, `^[A-Za-z0-9-]{3,24}$`. Igualdad exacta: aprovecha `uq_users_tenant_referral_code`. Cambiar el `hint` por defecto a "Buscá por nombre, DNI o código". Afecta a los 4 consumidores (`MemberFormDialog`, `MemberReferralsTab`, `TrialMemberFormDialog`, `InvitationCreateDialog`), todos de invitaciones o referidos. Test nuevo en `test/members/search.test.ts`.
- **Vista "código → quién invita + link":** `GET /api/admin/referrals/code-lookup?code=` en `referrals/admin-routes.ts` con `requireRoles(INVITATION_ROLES, ...)`. `INVITATION_ROLES` = owner, admin, gestion, admin_sede, recepcion (`permissions.ts:435`); recepción es quien carga invitaciones. Devuelve `{ found, inviter: { id, firstName, lastName, branchLabel }, canInvite, reason, quota: { used, limit }, inviteUrl }` con `buildInviteUrl(code)` (`invitation-overview.ts:68`) y `evaluateInviterCanInvite`. UI: `InvitationCodeLookupDialog.vue` con un botón "Buscar código" en `AlumnosPage.vue`, junto a "Nuevo en Prueba" (pantalla que usa recepción), con "Copiar link" y un acceso a la ficha del invitador. Sin runner en el admin: la lógica de presentación va en un `.ts` puro.
- La ruta está bajo `/api/admin/referrals` → **caso ISO-03** en `test/tenancy/iso-03-referrals.test.ts` (un `describe` con la clave exacta y dos `it`: código de otro gimnasio indistinguible de inexistente, y control positivo) y `CASOS_BASELINE` de `iso-03-cobertura-analytics-resto.test.ts:272` (66 → 67), más la entrada del manifiesto.
- **Texto sugerido para Instagram (D-13):** entregable de texto, no código. Va en la carpeta de la fase (por ejemplo `224-RESPUESTA-INSTAGRAM.md`), no en el checkout principal.

### Pattern 10: Vista previa fija (D-05)

- `app.eltemplo.org` es SPA: `try_files $uri $uri/ /index.html` (`deploy/nginx/app.eltemplo.org:15-17`). No existe `/invitacion/<code>` como archivo: toda ruta devuelve `index.html`. **Sin tocar nginx, el único lugar posible es `el-templo-app/index.html`.**
- Requisitos de WhatsApp [CITED: developers.facebook.com/documentation/business-messaging/whatsapp/link-previews]: `og:title`, `og:description` y `og:url` obligatorios y no vacíos; `og:image` con URL absoluta, menos de 600 KB, al menos 300 px de ancho, proporción de hasta 4:1; el `<head>` dentro de los primeros 300 KB. Varias guías repiten un tope de 300 KB sin fuente oficial: apuntar a menos de 300 KB. Sumar `og:image:width`, `og:image:height`, `og:image:type` y `og:type=website`.
- **Staging:** la imagen tiene que ser absoluta. Usar `htmlVariables` de primer nivel en `quasar.config.js` (soportado en `@quasar/app-vite` 2.4.1): `appOrigin = process.env.VITE_APP_ENVIRONMENT === 'staging' ? 'https://app-staging.eltemplo.org' : 'https://app.eltemplo.org'`, porque `deploy-staging.yml:270` define `VITE_APP_ENVIRONMENT: staging`. En el HTML: `<%= appOrigin %>/og/invitacion-v1.jpg`.
- **Caché:** nginx manda `.jpg` con `expires 1y; immutable` → nombre versionado (`invitacion-v1.jpg`). WhatsApp también cachea por URL.
- **Efecto lateral aceptado:** todo link de `app.eltemplo.org` pegado en un chat muestra esa vista previa: `/register` de la web, `/r/trial` de los mails. Es aceptable si el texto no promete algo falso fuera de una invitación (ver abajo). El `index.html` también entra al build nativo, donde no molesta. `robots noindex` no impide la vista previa.
- **Texto `[ASSUMED]`, para confirmar con Franco:** D-05 da como ejemplo "3 sesiones gratis", pero un número en un HTML estático queda viejo si se cambia la configuración (D-01 dice que el número no va fijo). Propuesta: `og:title` "Te invitaron a entrenar en El Templo", `og:description` "Sesiones gratis para probar. Creá tu cuenta y activá tu invitación." Si Franco quiere el "3", queda fijo y hay que acordarse de cambiarlo.
- **Imagen (sin arte nuevo, con assets existentes):** la opción A, recomendada, es `public/agora-olimpo.webp` (fondo de la pieza sin foto de la 223, `piece-layout.ts:106`) con el mismo tratamiento sepia y terracota (`compose-piece.ts:45`, `#96593a`) y el logo `public/desafio-aura/el-templo.png` en el centro. Le da continuidad con la imagen que el invitado acaba de ver. El prototipo de esta sesión pesa 41,7 KB a 1200x630 y no tiene azul. La opción B es `el-templo-web/public/images/photos/sesion-real.webp` (blanco y negro, ya publicada en la web), recortada: hay personas reconocibles y el recorte apaisado corta la figura. `temple1.webp` está descartada porque tiene una marca de agua de banco de imágenes visible, y `conquer/portada.jpg` porque es azul. Franco tiene que ver la imagen antes del commit (preferencia "mirar antes de mostrar").

### Anti-Patterns to Avoid

- **Descomentar Associated Domains en la cadena:** rompe el build de iPhone hasta que exista el perfil nuevo.
- **GET con efectos:** no contar aperturas dentro del GET de datos: cuenta recargas y no deja deduplicar del lado del cliente.
- **Clave única con columnas NULL** en la tabla de aperturas: el upsert deja de sumar y duplica filas.
- **Tocar `buildMemberNameSearchCondition`** para buscar por código: lo usan otros listados y es un statement que mira el lint de tenancy.
- **Tenant desde el request** en las rutas públicas: siempre `DEFAULT_PUBLIC_TENANT_ID` del servidor.
- **Mandar campos nuevos al activate** desde una app que puede hablar con una API vieja (400 por `rejectUnknownBodyKeys`).
- **Lógica en `.vue`:** no hay `vue-tsc` en el entorno; la lógica va en `.ts` con tests.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Tope por IP | contador propio en memoria o DB | `config.rateLimit` + `RATE_LIMITS` (`shared/rate-limits.ts`) | Ya registrado, respeta `trustProxy: 1`, los tests usan `remoteAddress` |
| Regla "puede invitar hoy" | otro chequeo de cupo y membresía | `InvitationRules.evaluateInviterCanInvite` | Única fuente (D-10/D-10d) |
| Accesos por país | leer planes a mano | `getInvitationAccessesPerCountry` | El mismo número que la pieza |
| Normalizar o validar código (app) | regex nueva | `normalizeInvitationCode` / `INVITATION_CODE_PATTERN` | Ya compartido por registro y pendiente |
| Link de invitación | concatenar strings | `buildInviteUrl` (API) | Respeta `FRONTEND_URL` |
| Elegibilidad de la prueba | reglas propias | `GET /members/scheduling/trial-eligibility` | Una por vida, partner, suscripciones |
| Filtro de tenant | `WHERE tenant_id = ?` a mano | `tenantWhere` / `tenantValues` | Lo exigen el lint y el sentinel |
| Validar `.well-known` | revisión a ojo | `pnpm check-well-known --strict` | Ya existe (fase 195) |

**Key insight:** casi todo lo que la fase necesita ya existe en alguna parte. El trabajo es cablear sin duplicar reglas: si la página de llegada calcula el cupo por su cuenta, el día que cambie D-10 van a decir cosas distintas.

## Runtime State Inventory

(La fase incluye un revert de un cambio de formato de datos. Se responde por completo.)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Prod y staging: ninguno. 0382 no salió (los dos llegan a 0381, verificado con `git fetch` hoy) y los 7.865 códigos de prod tienen la forma anterior (D-07). Bases locales: este worktree no tiene `.env`; ninguna base conocida aplicó 0382. Las bases de test se arman en cada corrida | Ninguna migración de datos. Si alguna base local de Franco la aplicó, sobran una columna ancha y `referral_code_legacy`, inofensivas: se pueden ignorar o bajar a mano |
| Live service config | Ninguno: el formato del código no vive en servicios externos | Ninguna |
| OS-registered state | Ninguno | Ninguna |
| Secrets/env vars | Ninguno por el revert. D-06 pide `IOS_PROVISION_PROFILE_BASE64` nuevo (Franco) | Checklist de Franco |
| Build artifacts | Ninguno: ningún build de tienda llevó el código por nombre (es solo de la API) | Ninguna |

## Common Pitfalls

### Pitfall 1: Las altas que vienen por una pieza quedan como canal "otro"
**What goes wrong:** `classifyChannel` (`marketing/channel.ts:228`) devuelve `otro` ante cualquier `utm_source`/`utm_medium` desconocido **antes** de mirar `refCode` (línea 239). Los links de pieza llevan `utm_source=app&utm_medium=compartir`.
**How to avoid:** medir con `ref_code`, `utm_campaign` e `invitations.piece_kind`, nunca con `channel`. Opcional y recomendado: sumar `if (source === "app" && medium === "compartir") return "referido"` antes del `otro`, con su caso en `test/unit/marketing-channel.test.ts`. Así Reportes de marketing también muestran bien esas altas.
**Warning signs:** el reporte de canales muestra altas "otro" en la semana del estreno.

### Pitfall 2: `signup_attributions` no cubre a quien ya tenía cuenta
**What goes wrong:** se escribe una fila por usuario en cada `/auth/register` (también desde la app nativa), pero el utm sale del first-touch en `sessionStorage` del navegador. En la app nativa, o con otra pestaña, no hay utm. Quien inicia sesión no deja fila nueva.
**How to avoid:** pieza en `invitations` (Pattern 4) y tabla de fallback (Pattern 5).

### Pitfall 3: El teléfono obligatorio con cualquier código con guion
**What goes wrong:** `RegisterPage.vue:307` define `invitationFlow = !!inviteCode || signupCode.includes('-')`, y con eso el teléfono pasa a ser obligatorio aunque el código no exista.
**How to avoid:** con D-02 la landing ya avisa antes, y el que llega con un código inexistente no se lleva el código al registro (no se guarda el pendiente). En el campo manual del registro el comportamiento sigue igual: el servidor también exige el teléfono solo si el código resuelve. Anotarlo y no tocarlo, salvo que el planner sume una consulta pública desde el registro (no hace falta).

### Pitfall 4: `share_pieces.first_opened_at` no es el invitado
**What goes wrong:** es el alumno abriendo su propia pieza (evento `opened` de la 223). Usarlo como apertura del link mezcla dos cosas.
**How to avoid:** aperturas del invitado solo de `invitation_link_opens`.

### Pitfall 5: Gates de tenancy (ruta nueva, tabla nueva)
**What goes wrong:** CI rojo por conteos fijos que ni `tsc` ni `lint:tenant` detectan.
**How to avoid**, en el mismo commit que la tabla:
- `src/db/tenant-tables.ts`: `GYM_OWNED_TABLES` y `TENANT_STRICT_MODULES.referrals` (orden alfabético dentro del módulo).
- `test/db/tenant-tables.test.ts`: hoy 146 gym-owned y 151 del schema, y `MODULOS_DECLARADOS` byte a byte.
- `test/migrations/0192-0195-tenant-columns.test.ts` (`gymOwnedChecked`, hoy 146).
- `test/migrations/0196-tenant-unique-contracts.test.ts` (Test 10, conteo y mensaje).
- `test/helpers.ts` `TABLES_TO_CLEAN` **antes** de `users` (tienen FK a users; el error de `aura_grants` del 12-08 fue justo este) y `test/fixtures/second-tenant.ts` `limpiarSegundoGimnasio`.

Por ruta:
- `test/tenant-manifest.ts` + `ENTRADAS_BASELINE` de `iso-01-manifiesto.test.ts:560` (hoy 652). Las públicas van como `templo-module`/`templo-marketing`, igual que `site-data`.
- ISO-03 para `/api/admin/referrals/*` y `/api/members/referrals/*` (`CASOS_BASELINE` 66).
- `con-06-lint`: nada en `tenant-lint-allowlist.json`.
- Re-verificar los números al escribir: otros trabajos pueden haberlos movido.
**Warning signs:** `grep -rn "gymOwnedChecked\|MODULOS_DECLARADOS\|GYM_OWNED_TABLES.length\|ENTRADAS_BASELINE\|CASOS_BASELINE" el-templo-api/test` muestra números sin tocar.

### Pitfall 6: Numeración de migraciones
**What goes wrong:** choque con otra rama que tome 0385.
**How to avoid:** hoy `origin/master`, `origin/staging` y todos los worktrees llegan a 0381, salvo esta rama (0382 a 0384). Antes de escribir: `git fetch origin && git ls-tree --name-only origin/master el-templo-api/src/db/migrations/ | sort | tail -3` (lo mismo para staging) y un loop sobre `git worktree list`. Sin `;` en comentarios `--`; SQL y schema en el mismo commit.

### Pitfall 7: El deep link de invitación cae en `/login`
**What goes wrong:** `handleAppUrlOpen` manda a `/login` con `pendingRoute` a todo link reconocido sin sesión. Una invitación sin sesión tiene que ir a la landing (ruta auth-agnóstica), no al login.
**How to avoid:** rama propia para `/invitacion/` sin canje ni `/login`; test de la función pura.

### Pitfall 8: Perder el utm al pasar del deep link al router
**What goes wrong:** si la ruta resuelta descarta la query, la landing dentro de la app no sabe la pieza.
**How to avoid:** `deep-link-route.ts` conserva `utm_campaign` y `utm_content` (lista blanca) y lo cubre un test.

### Pitfall 9: Typecheck que no cubre `.vue`
**What goes wrong:** ni la app ni el admin tienen `vue-tsc` en `node_modules`, y no es devDependency de ninguno de los dos. `check.sh` (otra sesión) ya no existe. Un error de tipos en un `.vue` no lo ve nadie, y CI tampoco typechequea los frontends.
**How to avoid:** lógica en `.ts` con tests; `node_modules/.bin/tsc --noEmit -p tsconfig.json` con criterio "0 nuevos" contra una base guardada antes del plan (la base de la app tenía 65 errores ajenos, 223-16-SUMMARY); eslint sobre los archivos tocados; tests "de fuente" que leen el `.vue` como texto (patrón de la 223).

### Pitfall 10: Imagen cacheada para siempre
**What goes wrong:** nginx sirve `.jpg` con `immutable` por un año y WhatsApp cachea por URL.
**How to avoid:** nombre versionado (`invitacion-v1.jpg`); si cambia, `-v2` y se actualiza `index.html`.

## Code Examples

### Ruta pública (esqueleto, sigue `web-public/routes.ts`)

```ts
// Source: patrón de el-templo-api/src/modules/web-public/routes.ts (fase 195)
export const invitationPublicRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { code: string } }>(
    "/:code",
    { schema: publicInvitationSchema, config: { rateLimit: RATE_LIMITS.publicInvitation } },
    async (request, reply) => {
      try {
        const ctx = { tenantId: DEFAULT_PUBLIC_TENANT_ID };
        reply.header("Cache-Control", "no-store");
        return await getPublicInvitation(fastify.db, request.log, ctx, request.params.code);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "referrals.public.get");
      }
    },
  );
  fastify.post<{ Params: { code: string }; Body: { kind?: string; ref?: number } }>(
    "/:code/opens",
    { schema: publicInvitationOpenSchema, config: { rateLimit: RATE_LIMITS.publicInvitationOpen } },
    async (request, reply) => {
      try {
        const ctx = { tenantId: DEFAULT_PUBLIC_TENANT_ID };
        await recordInvitationOpen(fastify.db, request.log, ctx, request.params.code, request.body);
        return reply.code(204).send();
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "referrals.public.open");
      }
    },
  );
};
// modules-boot.ts, temploMarketingModule.routes:
// { plugin: invitationPublicRoutes, prefix: "/api/public/invitations" },
```

### Upsert del contador

```ts
// Source: patrón de community_list_opens (mig 0354), con tenantValues de shared/tenant
await db
  .insert(schema.invitationLinkOpens)
  .values(tenantValues(ctx, { inviterId, pieceKind, pieceRef, openedOn }))
  .onDuplicateKeyUpdate({
    set: { openCount: sql`open_count + 1`, lastOpenedAt: sql`CURRENT_TIMESTAMP` },
  });
```

### Migración 0385 (forma; sin `;` en comentarios)

```sql
-- Migration 0385: aperturas del link de invitacion y llegadas sin cupo
-- Fase 224 (D-15, D-11). Contador por alumno, pieza y dia, sin datos del visitante.
-- Hand-written: nunca drizzle-kit migrate. Cero datos de prueba.
CREATE TABLE `invitation_link_opens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `inviter_id` int NOT NULL,
  `piece_kind` varchar(20) NOT NULL,
  `piece_ref` int NOT NULL DEFAULT 0,
  `opened_on` date NOT NULL,
  `open_count` int NOT NULL DEFAULT 1,
  `first_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invitation_link_opens_tenant_inviter_piece_day` (`tenant_id`, `inviter_id`, `piece_kind`, `piece_ref`, `opened_on`),
  KEY `idx_invitation_link_opens_tenant_day` (`tenant_id`, `opened_on`),
  CONSTRAINT `fk_invitation_link_opens_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_invitation_link_opens_inviter` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
```

### Resolución pura del deep link

```ts
// Source: extraído de el-templo-app/src/boot/deep-links.ts (resolveDeepLinkRoute)
const INVITE_PATH = /^\/invitacion\/([A-Za-z0-9-]{1,24})\/?$/
const KEPT_QUERY = ['utm_campaign', 'utm_content'] as const

export function resolveDeepLinkRoute(url: string): { kind: 'trial' | 'invitation'; route: string } | null {
  try {
    const parsed = new URL(url)
    if (parsed.pathname.startsWith('/r/trial')) return { kind: 'trial', route: '/reservas?trial=1' }
    const match = INVITE_PATH.exec(parsed.pathname)
    if (match) {
      const q = new URLSearchParams()
      for (const key of KEPT_QUERY) {
        const v = parsed.searchParams.get(key)
        if (v && /^[a-z0-9-]{1,40}$/.test(v)) q.set(key, v)
      }
      const qs = q.toString()
      return { kind: 'invitation', route: `/invitacion/${match[1].toUpperCase()}${qs ? `?${qs}` : ''}` }
    }
  } catch {
    // URL inválida: se ignora
  }
  return null
}
```

### Metatags (index.html) y AASA

```html
<!-- Source: requisitos de WhatsApp, developers.facebook.com/documentation/business-messaging/whatsapp/link-previews -->
<meta property="og:type" content="website" />
<meta property="og:title" content="Te invitaron a entrenar en El Templo" />
<meta property="og:description" content="Sesiones gratis para probar. Creá tu cuenta y activá tu invitación." />
<meta property="og:url" content="<%= appOrigin %>/" />
<meta property="og:image" content="<%= appOrigin %>/og/invitacion-v1.jpg" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
```

```json
{ "applinks": { "apps": [], "details": [ { "appID": "6D9R97DGAK.com.eltemplo.app",
  "paths": ["/r/trial", "/r/trial*", "/invitacion/*"] } ] } }
```

### Imagen de la vista previa (desde assets existentes; probado en esta sesión: 1200x630, 41,7 KB)

```bash
cd el-templo-app/public && mkdir -p og && convert agora-olimpo.webp -resize 1200x630^ -gravity center -extent 1200x630 \
  -sepia-tone 55% -modulate 100,70 \
  \( -size 1200x630 gradient:'rgba(150,89,58,0.84)-rgba(58,30,16,0.96)' \) -compose over -composite \
  \( desafio-aura/el-templo.png -resize 560x \) -gravity center -compose over -composite \
  -quality 82 og/invitacion-v1.jpg
```

### Consulta del cuadro (D-16, correr a las 4 semanas del estreno; mismo formato que el de D-17)

```sql
SET SESSION TRANSACTION READ ONLY;
SET SESSION max_execution_time=30000;
SET @desde = 'AAAA-MM-DD';  -- dia del estreno
SET @hasta = 'AAAA-MM-DD';  -- 4 semanas despues, excluido
-- 1. Compartieron (alumnos que tocaron Compartir en el periodo, por pieza)
SELECT piece_kind, COUNT(DISTINCT user_id) alumnos
FROM share_pieces
WHERE tenant_id = 1 AND last_shared_at >= @desde AND first_shared_at < @hasta
GROUP BY piece_kind WITH ROLLUP;
-- 2. Abrieron (aperturas del link, por pieza; none = sin utm)
SELECT piece_kind, SUM(open_count) aperturas, COUNT(DISTINCT inviter_id) alumnos
FROM invitation_link_opens
WHERE tenant_id = 1 AND opened_on >= @desde AND opened_on < @hasta
GROUP BY piece_kind WITH ROLLUP;
-- 3 a 5. Activaron, vinieron, compraron (por pieza; mismo criterio de "vino" que el embudo de hoy)
SELECT COALESCE(i.piece_kind, 'sin_pieza') pieza, COUNT(*) activaron,
  SUM(EXISTS(SELECT 1 FROM attendance a WHERE a.member_id = i.invited_user_id
      AND a.session_date BETWEEN i.access_starts_on AND i.access_expires_on
      AND a.attendance_source IN ('qr','manual'))) vinieron,
  SUM(i.converted_at IS NOT NULL) compraron
FROM invitations i
WHERE i.tenant_id = 1 AND i.status = 'active' AND i.activated_at >= @desde AND i.activated_at < @hasta
GROUP BY pieza WITH ROLLUP;
-- 6. Llegaron sin cupo (D-11): reservaron su primera sesion, vinieron, compraron
SELECT f.reason, COUNT(*) llegaron,
  SUM(EXISTS(SELECT 1 FROM bookings b WHERE b.member_id = f.invitee_user_id AND b.is_trial = 1 AND b.status <> 'cancelado')) reservaron,
  SUM(EXISTS(SELECT 1 FROM attendance a WHERE a.member_id = f.invitee_user_id AND a.session_date >= DATE(f.created_at) AND a.attendance_source IN ('qr','manual'))) vinieron,
  SUM(EXISTS(SELECT 1 FROM subscriptions s JOIN subscription_plans sp ON sp.id = s.plan_id
      WHERE s.user_id = f.invitee_user_id AND sp.is_trial = 0 AND s.created_at >= f.created_at)) compraron
FROM invitation_fallbacks f
WHERE f.tenant_id = 1 AND f.created_at >= @desde AND f.created_at < @hasta
GROUP BY f.reason WITH ROLLUP;
-- Linea de base (D-17): el bloque 3 a 5 con @desde = '2026-10-28' y el dia anterior al estreno,
-- sin el GROUP BY por pieza. Comparar por semana (18 activaciones en 6 semanas = 3 por semana).
```

Notas: `share_count` es acumulado, por eso el bloque 1 cuenta alumnos y no veces. Los links de Mis invitados enviados por el camino de respaldo (solo texto) no pasan por `share_pieces`, así que "compartieron" queda corto. Antes de correrla, verificar con `DESCRIBE` los nombres de columnas de `bookings`, `subscriptions` y `attendance` (se tomaron del schema y del SQL de D-17, no de producción).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Landing genérica sin consultar nada (T-194-86) | Dato público mínimo + rate limit + código no adivinable | Fase 224 (D-01) | Cambia el modelo de amenaza de la 194: el T-194-86 se reemplaza por la mitigación del Pattern 2 |
| Código NOMBRE-APELLIDO (223 D-26) | `PREFIJO-XXXX` con sufijo de `crypto.randomInt` | Fase 224 (D-07) | Sin alias ni migración de datos |
| AASA con `paths` | Apple también acepta `components` (iOS 13+) | — | `paths` sigue funcionando y el validador del repo lo exige; no cambiar el formato en esta fase [ASSUMED] |

**Deprecated/outdated:**
- `share_pieces.first_opened_at` como "apertura": no es del invitado (Pitfall 4).
- El supuesto "`/r/trial` = primera clase gratis": falso, es el magic link (Pattern 5).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Tope público de 30 pedidos cada 10 minutos por IP | Pattern 2 | Muy bajo: un visitante con recargas queda frenado; muy alto: ayuda a enumerar |
| A2 | Vista previa sin el número "3" en el texto | Pattern 10 | Franco lo quiere textual (D-05); se agrega fijo |
| A3 | Imagen A (templo terracota con logo) | Pattern 10 | Franco prefiere la foto real (B) u otra |
| A4 | Al invitado se le muestra lo mismo sin cupo que sin membresía del invitador | Pattern 5 | Franco quería otro trato para quien perdió la membresía |
| A5 | Tabla `invitation_fallbacks` en vez de aceptar el hueco | Pattern 5 | Franco prefiere menos superficie y medir con `signup_attributions` |
| A6 | Columnas `piece_kind/piece_ref` en `invitations` | Pattern 4 | Si no se agregan, "qué pieza trajo a quien activó" queda sin dato para quienes no se registran en el navegador |
| A7 | Ex alumno sin prueba disponible: se le ofrecen planes | Pattern 5 | Franco quiere otra salida (WhatsApp de ventas) |
| A8 | Textos de la página, del aviso D-02 y del fallback | Pattern 6 | Ajuste de copy |
| A9 | Corregir `classifyChannel` para `app`/`compartir` | Pitfall 1 | Cambia cómo se ven esas altas en Reportes (es lo correcto, pero es un cambio visible) |
| A10 | `node:crypto.randomInt` es API estándar de Node 22 | Standard Stack | Muy bajo |
| A11 | Algunos escáneres que ejecutan JS pueden sumar aperturas | Pattern 3 | Inflado menor |
| A12 | El efecto lateral de los `og:*` en todos los links de la app es aceptable | Pattern 10 | Franco prefiere el ajuste de nginx por ruta (necesita SSH) |

## Open Questions (RESOLVED)

1. **¿Texto de la vista previa con o sin el "3"?** Se sabe que D-05 lo pone de ejemplo y D-01 dice que el número no va fijo. Recomendación: sin número; Franco lo confirma en la UAT. RESOLVED: sin número. Texto fijado por Franco el 2026-12-10: "Te invitaron a entrenar en El Templo. Tenés sesiones gratis para probar" (plan 14).
2. **¿Imagen A o B?** Recomendación: A. El planner suma un paso de "Franco mira la imagen" antes del commit del JPG, como texto en el resumen y sin bloquear la cadena: se commitea A y se cambia si dice que no. RESOLVED: imagen A (plan 14). Franco la mira en la UAT.
3. **¿Fallback con tabla propia?** Recomendación: sí (Pattern 5). Si el planner quiere achicar, la alternativa (c) queda escrita. RESOLVED: sí, tabla `invitation_fallbacks` (planes 03 y 07).
4. **¿Huella de staging?** Se sabe que el handoff del 11-19 dice "si no la tiene, se saca esa entrada". No está claro si Franco la tiene. Recomendación: checklist con las dos ramas, incluido el ajuste de `REQUIRED_PACKAGES` en `check-well-known.mjs`. RESOLVED: checklist con las dos ramas en `224-UAT.md` (plan 16).
5. **¿El alumno abriendo su propio link cuenta?** Recomendación: no contarlo si la app sabe el código propio sin otra llamada; si no, aceptar el ruido. RESOLVED: se acepta el ruido, la app no conoce su código sin otra llamada (plan 11, T-224-45).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node / pnpm | todo | ✓ | v22.22.0 / 10.28.2 | — |
| `el-templo-api/node_modules` | tsc, tsx (`lint:tenant`), vitest unit | ✓ (symlink al checkout principal) | — | — |
| `@fastify/rate-limit` en ese `node_modules` | typecheck limpio | ✗ (falta en el checkout principal; la base de typecheck ya trae esos errores) | — | Criterio "0 nuevos"; no instalar |
| `el-templo-app/node_modules` | tsc, vitest, eslint | ✓ (propio del worktree) | — | — |
| `el-templo-admin/node_modules` | tsc, eslint | ✓ (symlink); sin vitest | — | Lógica en `.ts`, sin tests ejecutables |
| `vue-tsc` (app y admin) | typecheck de `.vue` | ✗ (no es devDependency) | — | `tsc` sobre `.ts`, eslint, tests de fuente |
| ImageMagick `convert` | generar el JPG de la vista previa | ✓ `/usr/bin/convert` | — | Python PIL 12.1.1 disponible |
| MySQL de test | integración de la API | no se usa local (regla) | — | CI |
| Huella de Play, perfil de Apple, nginx del servidor, build de tiendas | D-06 de punta a punta | ✗ (Franco) | — | Checklist; el código queda listo |
| Teléfonos reales, depurador de Meta | UAT de vista previa y del link | ✗ desde acá | — | `224-UAT.md` |

**Missing dependencies with no fallback:** las de Franco para D-06 (no bloquean la cadena, bloquean la prueba real).
**Missing dependencies with fallback:** `vue-tsc` (lógica en `.ts`), `@fastify/rate-limit` en el typecheck local (criterio "0 nuevos").

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework API | Vitest contra MySQL real (`eltemplo_test`), `test/helpers.ts` (`createTestApp`, `getAuthToken`, `cleanAllTestData`); **la integración corre solo en CI** |
| Unit API | `el-templo-api/vitest.config.unit.ts` (`test/unit/**/*.test.ts`), corre local sin base |
| Framework app | Vitest 4, `environment: 'node'` (`el-templo-app/vitest.config.ts`); no corre en CI, se corre local de a un archivo |
| Framework admin | Sin runner |
| Quick run (API unit) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/<archivo>.test.ts` |
| Quick run (app) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` (primer plano, nunca en segundo plano ni watch) |
| Typecheck | API: `NODE_OPTIONS=--max-old-space-size=6144 pnpm typecheck:tests` y `node_modules/.bin/tsc --noEmit`; app y admin: `node_modules/.bin/tsc --noEmit -p tsconfig.json`. Criterio "0 nuevos" contra una base guardada en el scratchpad antes de cada plan (`check.sh` ya no existe) |
| Tenancy local | `cd el-templo-api && pnpm lint:tenant` (sin entradas nuevas en `tenant-lint-allowlist.json`) |
| Lint | `node_modules/.bin/eslint -c ./eslint.config.js <archivos>` (app, admin); API: `prettier --check` (la API no tiene config de eslint v9) |
| Full suite | CI (lo informa Franco; no se consulta GitHub) |

### Phase Requirements → Test Map

| Req | Behavior | Test Type | Automated Command | File Exists? |
|-----|----------|-----------|-------------------|-------------|
| D-07 | Código `PREFIJO-XXXX`, sin alias; sufijo de `crypto` | integración (CI) + revert | `test/referrals/code-generation.test.ts`, `register.test.ts`, `anti-fraud.test.ts` (vuelven a su base) | ✅ |
| D-07 | Coherencia: no queda `referralCodeLegacy`, `name-code` ni 0382 | estático | `grep -rn "referralCodeLegacy\|name-code\|0382_referral" el-templo-api/src el-templo-api/test` vacío | — |
| D-01/D-02 | GET público: `ok` con nombre de pila, sede por calle, accesos de la config; `unavailable` sin cupo y sin membresía; `not_found`; sin apellido ni id en la respuesta; otro tenant = `not_found` | integración (CI) | `test/referrals/public-invitation.test.ts` | ❌ Wave 0 |
| Seguridad | 429 con el tope (con `remoteAddress` propio) | integración (CI) | mismo archivo | ❌ Wave 0 |
| D-15 | POST de aperturas: suma en el mismo día y pieza, separa piezas, `none` sin utm o con kind inválido, código inexistente sin fila, aislamiento | integración (CI) | `test/referrals/invitation-opens.test.ts` | ❌ Wave 0 |
| D-15 | `kind`/`ref` válidos o null | unit API | `test/unit/referral-piece-from-utm.test.ts` | ❌ Wave 0 |
| D-03 | Activate guarda `piece_kind`/`piece_ref`; sin campos sigue igual; basura → NULL | integración (CI) | `test/invitations/activate.test.ts` (ampliar) | ✅ ampliar |
| D-11 | Fallback: registra una vez por invitado e invitador, con el motivo; 403 staff; aislamiento | integración (CI) + ISO-03 | `test/invitations/fallback.test.ts`, `iso-03-referrals.test.ts` | ❌ Wave 0 |
| D-11 | Texto del invitado sin "no disponible" | integración (CI) | `test/invitations/member-routes.test.ts` (compara contra la constante: ya pasa) | ✅ |
| D-13 | Code-lookup: roles (recepción sí, coach 403), datos, `inviteUrl`, aislamiento | integración (CI) + ISO-03 | `test/referrals/code-lookup.test.ts`, `iso-03-referrals.test.ts` | ❌ Wave 0 |
| D-13 | Buscar por código en `/admin/members/search` (exacto; mayúsculas; sin falsos positivos por `LIKE`) | integración (CI) | `test/members/search.test.ts` (ampliar) | ✅ ampliar |
| Migración | 0385/0386: columnas, índices, FK, sin datos, sin `;` en comentarios (sin afirmar "termina en") | migración (CI) | `test/migrations/0385-*.test.ts`, `0386-*.test.ts` | ❌ Wave 0 |
| Tenancy | 5 conteos, manifiesto, ISO-03, `TABLES_TO_CLEAN` | tenancy (CI) | `tenant-tables`, `0192-0195`, `0196`, `iso-01`, `iso-03-cobertura-analytics-resto` | ✅ actualizar |
| Pitfall 1 | `app`/`compartir` → `referido` (si se adopta) | unit API | `test/unit/marketing-channel.test.ts` | ✅ ampliar |
| D-06 | `resolveDeepLinkRoute`: `/r/trial`, `/invitacion/X` con utm en lista blanca, rechazo de paths raros y de query ajena | unit app | `src/utils/__tests__/deep-link-route.test.ts` | ❌ Wave 0 |
| D-06 | Manifest con `/invitacion/`, AASA con `/invitacion/*`, entitlements todavía comentado (guard contra descomentarlo en la cadena) | fuente app | `src/utils/__tests__/deep-link-files-source.test.ts` + `pnpm check-well-known` | ❌ Wave 0 |
| D-01/D-02/D-11 | Modelo de la landing: estado → textos y botones; sede "El Templo Park" sin duplicar; sin número fijo | unit app | `src/utils/__tests__/invitation-landing.test.ts` | ❌ Wave 0 |
| D-15 | Marca local "ya contada hoy" | unit app | `src/utils/__tests__/invitation-open-mark.test.ts` | ❌ Wave 0 |
| D-03 | Pendiente con pieza, compatible con lo guardado sin pieza | unit app | `src/utils/__tests__/pending-invitation.test.ts` (ampliar) | ✅ ampliar |
| D-04 | Tiendas solo en navegador; URLs iguales a las de la web | unit + fuente app | `src/utils/__tests__/store-links.test.ts` | ❌ Wave 0 |
| D-05 | `index.html` con `og:*` absolutos; el JPG existe, es 1200x630 y pesa menos de 300 KB | fuente app | `src/utils/__tests__/og-meta-source.test.ts` (lee `index.html` y hace `stat` del JPG) | ❌ Wave 0 |
| D-12 | Normalización del diálogo y navegación a Activar | unit app (función pura) | `src/utils/__tests__/invitation-code-entry.test.ts` | ❌ Wave 0 |
| Vista previa real, link que abre la app, flujo completo | — | **manual** (teléfono, depurador de Meta, huella y perfil) | — | `224-UAT.md` |

### Sampling Rate

- **Per task commit:** typecheck del paquete tocado ("0 nuevos") + el test nuevo o tocado de ese paquete si corre local (app y unit API) + `pnpm lint:tenant` si la tarea toca consultas + eslint/prettier de lo tocado.
- **Per wave merge:** el orquestador corre los typechecks de api, app y admin, revisa que el worktree quede limpio y repite el grep de conteos de tenancy.
- **Phase gate:** CI verde en la API (lo informa Franco) + `224-UAT.md` en teléfono, después del checklist de Franco para D-06.

### Wave 0 Gaps

- [ ] `el-templo-api/test/referrals/public-invitation.test.ts`, `invitation-opens.test.ts`, `code-lookup.test.ts`, `test/invitations/fallback.test.ts`
- [ ] `el-templo-api/test/unit/referral-piece-from-utm.test.ts`
- [ ] `el-templo-api/test/migrations/0385-*.test.ts`, `0386-*.test.ts`
- [ ] App: `deep-link-route`, `deep-link-files-source`, `invitation-landing`, `invitation-open-mark`, `store-links`, `og-meta-source`, `invitation-code-entry` (todos en `src/utils/__tests__/`)
- [ ] Sin framework nuevo que instalar.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (sin cambios de login) | `fastify.authenticate` en las de alumno y de admin |
| V3 Session Management | no | — |
| V4 Access Control | sí | Públicas: solo lectura mínima y contador, tenant del servidor. Alumno: userId del token. Admin: `requireRoles(INVITATION_ROLES)` + `assertTenant` |
| V5 Input Validation | sí | JSON-schema: `code` `^[A-Za-z0-9-]{1,24}$`, `kind` validado contra `PIECE_KINDS`, `ref` entero ≥ 0, `additionalProperties:false`; lista blanca en el deep link |
| V6 Cryptography | sí (mínimo) | `node:crypto.randomInt` para el sufijo del código; nunca `Math.random` para algo que no debe adivinarse |
| V11 Business Logic | sí | Rate limit por IP; el contador no se infla con recargas; el cupo se descuenta solo al activar (sin cambios) |
| Privacidad | sí | Sin apellido ni id en lo público; sin IP ni user agent en tablas; la vista previa no dice quién invita |

### Known Threat Patterns for este stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Enumerar códigos por la ruta pública | Information disclosure | Rate limit por IP, sufijo de `crypto`, respuesta mínima (nombre de pila y calle) |
| Gastar el cupo de otro con un código adivinado | DoS de cupo | D-07 (código no adivinable) y el cupo solo se descuenta al activar con cuenta y teléfono |
| Inflar el contador de un alumno | Tampering | Upsert por día, marca local, rate limit; el conteo no da Aura ni premios |
| Redirect abierto por el deep link | Spoofing | Solo paths con forma de código; query en lista blanca |
| Tenant inyectado en la ruta pública | Elevation | `DEFAULT_PUBLIC_TENANT_ID` del servidor, nunca del request |
| Fallback escrito a nombre de otro | Tampering | userId del token; inviter resuelto por código dentro del tenant |
| Staff ajeno al gimnasio consultando códigos | Information disclosure | `assertTenant` + ISO-03 (indistinguible de inexistente) |
| Descomentar Associated Domains sin perfil | Disponibilidad (build roto) | Guard de fuente en test + checklist |

## Project Constraints (from CLAUDE.md y del milestone)

- **Logging:** API con `request.log`/`app.log`; apps con `createLogger()`. Nunca `console.*`.
- **TypeScript:** sin `any`; `unknown` con acotación; `catch (err: unknown)` con `instanceof Error`.
- **Tests de API:** toda ruta nueva lleva integración en `el-templo-api/test/`; **no se corre la suite de integración local** (CI). Sí typecheck, lint y tests unitarios puntuales.
- **Migraciones:** schema en `src/db/schema/` y SQL a mano en el mismo commit; **nunca `drizzle-kit migrate`**; sin `;` en comentarios `--`; sin datos de prueba; numerar desde **0385** re-verificando `origin/master`, `origin/staging` y los worktrees.
- **Variables de entorno:** si se agrega una, `.env.example`. Esta fase no necesita ninguna (`VITE_APP_ENVIRONMENT` ya existe en CI).
- **Dependencias:** **ninguna nueva**. Sin `npx`, sin `cap sync`.
- **Git:** sin push, sin deploy, sin bump de versión de la app; `git add` por ruta explícita; si falla lint-staged, commit nuevo (no `--amend`); no tocar el checkout principal ni `.planning/STATE.md`/`REQUIREMENTS.md`.
- **Patrones:** servicios con fachada; stores Pinia `setup`; composables con `cleanup()` y sin `onUnmounted` adentro.
- **Ejecución:** planes ejecutados por `gsd-executor` sonnet en secuencia; tests solo en primer plano con timeout amplio (prohibido `run_in_background` y loops con `pgrep`); el orquestador verifica después de cada plan.
- **Narrativa y textos:** UI en español con voseo; "sesión", nunca "clase"; nunca "promo"; sedes por calle, sin cantidades fijas de sedes; los textos para el invitado dicen dónde pasa cada cosa (navegador o app).

## Sources

### Primary (HIGH confidence)
- Código del repo leído en esta sesión: `referrals/service.ts` (base `679eebd6e` y HEAD), `invitation-service.ts`, `invitation-rules.ts`, `invitation-types.ts`, `invitation-settings.ts`, `invitation-schemas.ts`, `referral-partners/code-resolver.ts`, `auth/routes.ts`, `marketing/channel.ts`, `marketing/attribution-service.ts`, `web-public/routes.ts`, `modules-boot.ts`, `shared/module-registry.ts`, `shared/rate-limits.ts`, `app.ts`, `scheduling/trials-service.ts`, `members/service.ts`, `shared/member-search.ts`, `share/*`, `db/run-migrations.ts`, `db/tenant-tables.ts`, `test/tenant-manifest.ts`, `test/tenancy/iso-0*`; app: `InvitacionLandingPage.vue`, `ActivarInvitacionPage.vue`, `pending-invitation.ts`, `invitation-code.ts`, `RegisterPage.vue`, `boot/deep-links.ts`, `boot/attribution.ts`, `today-card.ts`, `index.html`, `quasar.config.js`, `.well-known/*`, `AndroidManifest.xml`, `App.entitlements`, `scripts/check-well-known.mjs`; admin: `ReferrerSelect.vue`, `InvitationCreateDialog.vue`, `useMembersApi.ts`; `deploy/nginx/app.eltemplo.org`
- `git fetch origin` + `git ls-tree` (migraciones 0381 en master y staging), `git worktree list` (ninguna rama más allá de 0381 salvo esta), `git diff b66f64086 HEAD` (revert limpio)
- `node_modules/@quasar/app-vite/lib/quasar-config-file.js` (htmlVariables), `@capacitor/app` 8.0.0 (`retainUntilConsumed`)
- Skills del repo: `el-templo-db-migrations`; memorias `reference_gates_tenancy_ruta_job_nueva`, `reference_tabla_gym_owned_nueva_cinco_conteos`, `reminder_ios_deeplinks_associated_domains`, `project_assetlinks_android_huella_2026_11_19`; `.docs/HANDOFF-2026-11-19-assetlinks-android.md`; `docs/guia-195-web-seo-atribucion.md` §9.1-9.2

### Secondary (MEDIUM confidence)
- [WhatsApp link previews (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/): tags obligatorios, imagen menor a 600 KB y al menos 300 px, proporción de hasta 4:1, head en los primeros 300 KB, user agent `WhatsApp/2.x`
- [Foro de Apple: AASA sin firmar con `application/json`](https://developer.apple.com/forums/thread/665392) y [AASA con HTML en el CDN de Apple](https://developer.apple.com/forums/thread/815853)
- [Google Ads: errores comunes de deep linking (AASA `application/json`, menos de 128 KB)](https://support.google.com/google-ads/answer/16434983)

### Tertiary (LOW confidence)
- [Wix: tope de 300 KB para la imagen de WhatsApp](https://support.wix.com/en/article/wix-editor-recommended-ogimage-size), sin fuente oficial; se usa como margen de seguridad

## Metadata

**Confidence breakdown:**
- Revert D-07 y numeración: HIGH (verificado con git sobre la rama y los remotos de hoy)
- API pública, tenancy y gates: HIGH (precedentes `site-data`, `community_list_opens`, `share_pieces` leídos)
- D-11 primera sesión gratis: HIGH sobre lo que existe; MEDIUM sobre el texto y el caso del ex alumno (decisión de Franco)
- D-06: HIGH sobre el inventario del repo; MEDIUM sobre los requisitos de Apple (foros, no la página oficial)
- D-05: MEDIUM (documentación de Meta; el comportamiento real se prueba en teléfono)

**Research date:** 2026-12-10
**Valid until:** 2027-01-09 para el código (re-verificar migraciones y conteos de tenancy al planificar y antes de cada migración); requisitos de WhatsApp y Apple: revisar si la UAT falla
