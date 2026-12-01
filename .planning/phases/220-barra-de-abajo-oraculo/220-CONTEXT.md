# Phase 220: Barra de abajo — Oráculo (Guía y Planes en una sola sección) - Context

**Gathered:** 2026-11-30
**Status:** Discuss cerrado, sketch 042 elegido por Franco (D-21 a D-23), planes 01 a 06 ejecutados. Sigue el plan 08 (tarjeta elegida) y el 07 (verificación final)

Las decisiones del milestone se citan como "milestone D-xx" (`.planning/comunidad-2/DECISIONES.md`). Las de la 219.1 como "219.1 D-xx". Las de este documento son D-01 a D-23 de la fase 220.

<domain>
## Phase Boundary

En la app de alumnos, Guía y Planes pasan a vivir en una sola sección llamada Oráculo. Oráculo es la portada de Guía de hoy con una tarjeta más, la de planes. Su botón queda en la barra de abajo donde hoy está Planes, y el lugar donde hoy está Guía pasa a ser el botón de Ágora.

La barra queda: **Mi Templo, Ágora, Entrenar, Reservas, Oráculo** (milestone D-15). El riel lateral de escritorio usa la misma lista y cambia igual.

La fase incluye además:

- que avisos, enlaces, bandeja y la apertura automática de "Empezá acá" sigan llegando a su contenido (NAV-04);
- unificar los dos puntitos de aviso (el de Guía y el de Planes) en el botón Oráculo;
- una pantalla provisoria para Ágora, que la 221 reemplaza;
- tests de la barra y de la apertura automática, que hoy no tienen ninguno.

Fuera de esta fase: el contenido de Ágora (Olimpo y encuentros, fase 221), rediseñar las dos tarjetas que Guía ya tiene, rediseñar la pantalla de Planes, cambiar la regla de "por vencer" de la tarjeta "Tu plan", y cualquier cambio en la app Kaia (es otra app, con su propia barra).

Requisitos: NAV-01 a NAV-04 (`.planning/comunidad-2/REQUISITOS.md:37-40`). Ojo: los NAV-01..04 de `.planning/REQUIREMENTS-v5.4.md` son otros (el menú del admin de la fase 149) y no tienen relación.

</domain>

<decisions>
## Implementation Decisions

### Ya decidido antes del discuss (no se reabre)

- **D-01:** La sección se llama **Oráculo** y la pestaña de comunidad **Ágora** (milestone D-15). "Tu camino" quedó descartado.
- **D-02:** El botón de Oráculo va donde hoy está Planes (quinto lugar) y Ágora donde hoy está Guía (segundo lugar) (milestone D-06 y D-15, NAV-02 y NAV-03).
- **D-03:** Avisos, enlaces y la apertura automática de "Empezá acá" siguen llegando directo a su contenido, no a la portada de Oráculo (NAV-04, criterio 3 del ROADMAP). Ejemplo: el aviso "te cargaron un plan" abre la pantalla de Planes, y la apertura automática abre las historias.
- **D-04:** La apertura automática de "Empezá acá" sigue esperando al pop-up de consentimiento de la 219.1: si el pop-up se respondió en esa apertura, las historias no se abren y vuelve a intentarse en la apertura siguiente (`219.1-UI-SPEC.md:271`, `219.1-08-PLAN.md:134`). Toda acción automática nueva espera `consentStore.gate === 'clear'`.
- **D-05:** La app sale a tiendas una sola vez con las fases 218 a 221 juntas: la pestaña Ágora no se publica vacía (`.planning/comunidad-2/MILESTONE.md:22`).
- **D-06:** La fase lleva sketch propio y UI-SPEC (`MILESTONE.md:16`, criterio 4 del ROADMAP). Franco: "Hacer buenos sketch".

### La pantalla Oráculo

- **D-07:** Oráculo es la portada de Guía de hoy más una tarjeta de planes. Franco: "la idea es que oráculo sea lo mismo que guía pero con una tercera sección que es planes, entonces lo único nuevo sería esta tercer sección donde uno puede clickear ver planes". Las dos tarjetas que ya existen ("Empezá acá" y "Tus músculos", ganadora del sketch 020) **no se rediseñan**.
- **D-08:** La tarjeta de planes va **siempre en el primer lugar**, para todos los alumnos. Franco: "la tarjeta de planes va siempre en el primer lugar". El orden queda: Planes, "Empezá acá", "Tus músculos" (las dos de hoy conservan su orden entre sí). No hay reordenamiento según la situación del alumno, y por eso no hace falta ninguna regla nueva de "por vencer". Esto reemplaza la idea inicial de milestone D-06 de que fuera "una tercera" en posición: sigue siendo la tercera en cantidad, pero va primera.
- **D-09:** La tarjeta de planes muestra **la situación del alumno en vivo**, no un texto fijo. Ejemplos: "3 veces por semana · vence el 12/12", "Tu plan vence en 5 días", "Todavía no tenés plan". Lleva un botón para ver los planes.
- **D-10:** Al tocar la tarjeta, el alumno va a **la pantalla de Planes de hoy**, completa y sin rehacer (tu plan, planes por objetivos y planes regulares), con una forma de volver a Oráculo. No se despliega dentro de Oráculo.

### Los puntitos de aviso

- **D-11:** El botón Oráculo muestra **un solo punto**, que se prende si hay cualquiera de los dos avisos: "Empezá acá" sin ver, o plan cargado sin ver.
- **D-12:** Adentro de Oráculo, **la tarjeta que causó el aviso lleva el mismo punto**, para que el alumno sepa a dónde ir.
- **D-13:** El punto se apaga **cuando el alumno entra a esa tarjeta**, no por abrir Oráculo. Es lo que ya pasa hoy: las historias marcan "visto" al abrirse y la pantalla de Planes marca "visto" al abrirse.
- **D-14:** El punto de "Empezá acá" lo ven **solo los alumnos nuevos** (menos de 60 días de alta), la misma regla que ya usa la apertura automática. Hoy lo ve cualquier alumno que nunca abrió las historias, incluso uno con años en el gimnasio, y le queda prendido para siempre: compartiendo botón, ese punto fijo taparía el aviso de plan cargado. La regla vale para el punto del botón y para el de la tarjeta.
- **D-15:** El plan vencido o por vencer **no prende el punto**. El punto es solo para novedades. El vencimiento ya se avisa con el pop-up y con la tarjeta de Mi Templo.

### Ágora antes de la 221

- **D-16:** El botón de Ágora queda **visible** en la barra desde esta fase, y al tocarlo abre una **pantalla provisoria** simple que la 221 reemplaza por el contenido real. Así la barra final de cinco botones se prueba en la 220 (espacios, íconos, botón activo). No hay nada que apagar después: la 221 pisa la pantalla. Ágora no lleva punto en esta fase.

### El sketch 042

- **D-17:** La fase necesita su propio sketch, el **042**. El "Sketch elegido: 041 variante A" que decía el ROADMAP en la 220 y en la 221 era un error de copia: el 041 es el pop-up de consentimiento de la 219.1. Ya está corregido en el ROADMAP.
- **D-18:** Los íconos de los dos botones nuevos **salen del sketch**: cada variante propone su par y Franco elige viéndolos en la barra real, al lado de Mi Templo, Entrenar y Reservas. El libro abierto (`auto_stories`) y el grupo de personas (`groups`) que aparecen de decorado en los sketches 039 y 041 son una alternativa más, no una decisión.
- **D-19:** El título de la pantalla lo define el sketch: algunas variantes llevan "Oráculo" arriba (con o sin una línea que explique qué hay) y otras arrancan directo con las tarjetas, como hoy la portada de Guía.
- **D-20:** El sketch tiene que mostrar la tarjeta de planes en sus situaciones: con plan vigente, por vencer, vencido, sin plan, y con el punto de "plan cargado". Y la barra con Oráculo activo y con Ágora activo.

### Elección de Franco sobre el sketch 042 (2026-11-30, después de ejecutar los planes 01 a 06)

Franco: "del sketch 42 iría con la B, tal vez podés usar la tarjeta premium que ya está ahí para eso, sumarle el botón de ver planes, y usar el color este terracota para la card en este caso (por eso la elección B); y que no tenga título de oráculo".

- **D-21:** La tarjeta de planes de Oráculo es **la tarjeta premium "Tu plan" que ya existe en Planes** (`TuPlanCard.vue`: marco degradé, línea luminosa y línea de tiempo), con la superficie en **terracota** y un botón **"Ver planes"**. Eligió la B por el color, no por el reloj de días: el reloj no va. La tarjeta dice exactamente lo mismo que "Tu plan" porque es el mismo componente y el mismo modelo. Dibujada en el sketch 042 como variante D. **Ajuste de Franco del 2026-12-01:** confirmó la D y pidió que el botón "Ver planes" no ocupe todo el ancho: mide lo mismo que "Ver la guía" y "Explorar" de las otras dos tarjetas (46 de alto, ancho según el texto, a la izquierda).
- **D-22:** La pantalla **no lleva título "Oráculo"** visible. Reemplaza a D-19. El `<h1>` queda solo para lectores de pantalla, como estaba antes de la fase.
- **D-23:** Íconos de la barra: quedan el libro abierto (Oráculo) y el grupo de personas (Ágora). Franco respondió sobre la propuesta que los incluía y no los objetó; se confirman en el UAT. Cierra D-18.
- Interpretación de Claude, a confirmar en el UAT: en la tarjeta de Oráculo el botón es siempre "Ver planes" y no se muestra el botón de WhatsApp que "Tu plan" tiene dentro de Planes cuando no hay plan (está a un toque). Se muestra la línea de tiempo completa, igual que en Planes (con la próxima membresía si está cargada); el sketch deja ver la alternativa "solo el plan actual", que es más baja.

### Claude's Discretion

- **Direcciones internas.** Las de hoy siguen funcionando tal cual (`/planes`, `/training/guia`, `/training/guia/inicio`, `/training/guia/cuerpo`, `/empeza-aca`). Así no se rompe ningún aviso ya enviado, ni la bandeja histórica, ni las versiones de la app ya publicadas, y no hace falta ninguna migración. Qué dirección y qué nombre de ruta lleva la portada de Oráculo, y cuál la pantalla provisoria de Ágora, lo decide el plan.
- **Botón activo.** Oráculo tiene que quedar marcado estando en la portada, en las historias, en "Tus músculos" y en Planes. Entrenar no se marca dentro de la Guía (la excepción ya existe).
- **Textos que nombran las pestañas viejas.** Se actualizan a los nombres nuevos: "Volver a la Guía" (`TuCuerpoPage.vue:26` y `:161`), "Ver en Planes" (`ProfilePage.vue:107`), la historia "Todo en tu bolsillo", que nombra la pestaña Planes (`empeza-aca-content.ts:211-213`), y el botón "Ver la Guía" del último slide (`:225`). Los textos exactos van en el UI-SPEC y viven en constantes.
- **Textos de la tarjeta de planes** en cada situación y de la pantalla provisoria de Ágora: UI-SPEC. La tarjeta tiene que decir lo mismo que la tarjeta "Tu plan" de adentro (mismo modelo de datos, misma regla de "por vencer" de 3 días), para que el alumno no lea dos cosas distintas.
- **Destinos de avisos que elige el staff en el admin.** Las claves guardadas no cambian. Si se suma un destino "Oráculo" (la portada) o se retoca alguna etiqueta, va en los tres espejos a la vez.
- **Interruptor `ANATOMIA_ALUMNOS_ENABLED`.** Hoy, apagado, el botón Guía abre directo las historias. Con Oráculo la portada existe siempre (tiene la tarjeta de planes). Qué se hace con ese interruptor lo decide el plan.
- **Tests.** Cuánta lógica de la barra se saca del layout para poder probarla (lista de botones, punto, botón activo, apertura automática).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone Comunidad 2

- `.planning/comunidad-2/REQUISITOS.md` §NAV (líneas 37-40, trazabilidad en 86) — texto literal de NAV-01 a NAV-04
- `.planning/comunidad-2/DECISIONES.md` — D-06 (Guía y Planes en un mismo espacio, línea 47) y D-15 (nombres Ágora y Oráculo, orden de la barra, líneas 68-75). Donde difiera de otro documento, manda este
- `.planning/comunidad-2/MILESTONE.md` — líneas 16-22: sketch y UI-SPEC obligatorios, método de ejecución, publicación conjunta 218-221
- `.planning/comunidad-2/BRIEF.md` — líneas 206-208 y 315: origen del pedido (anterior a los nombres; dice "Comunidad" por Ágora)
- `.planning/ROADMAP.md` — entrada "Phase 220" (meta y cuatro criterios de éxito)

### Sketches

- `.planning/sketches/MANIFEST.md` — índice. El próximo número libre es el 042 (verificar de nuevo antes de crear: cada worktree tiene su propia carpeta de sketches, y el 029 existe solo sin commitear en el checkout principal)
- `.planning/sketches/020-guia-anatomia-app/README.md` — las dos tarjetas de hoy, que Oráculo hereda sin cambios. Incluye la regla de que los enlaces "¿Qué es Nucleus?" van directo a la historia, no a la portada
- `.planning/sketches/028-planes-tu-plan/README.md` — la pantalla de Planes de hoy (ganadora D), destino de la tarjeta de planes
- `.planning/sketches/009-barra-activa/README.md` — estilo del botón activo de la barra (ganadora A, píldora translúcida)
- `.planning/sketches/014-mensajes-flash/README.md` — mensajes sobre la barra (ganadora B)
- `.planning/sketches/039-encuentros-app/index.html` (línea 613) y `.planning/sketches/041-consentimiento-comunidad/index.html` (línea 312) — barra de decorado con los nombres nuevos y los íconos provisorios

### Fase 219.1 (cola de pop-ups y método)

- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-UI-SPEC.md` — líneas 271 y 554: el pop-up de consentimiento sale antes que cualquier otra cosa automática
- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-08-PLAN.md` — línea 134: qué pasa con la apertura de la Guía si se respondió el pop-up
- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-EJECUTORES.md` — reglas y lecciones para los ejecutores. Valen tal cual leyendo "220" donde dice "219.1"
- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-TYPECHECK-BASELINE.md` — base de errores de `vue-tsc` contra la que se compara

### Inventarios previos

- `.planning/research/inventario-comunidad-aura.md` — línea 175: barra actual
- `.planning/research/inventario-planes-cupos-primer-mes.md` — líneas 247-253: cómo funciona "Empezá acá"

</canonical_refs>

<code_context>
## Existing Code Insights

Todas las rutas son de `el-templo-app/` salvo que diga otra cosa.

### Reusable Assets

- `src/modules/anatomy/pages/GuiaHomePage.vue` — la portada de Guía con sus dos tarjetas. Es la base de Oráculo: se le suma la tarjeta de planes arriba
- `src/modules/plan/pages/PlanesPage.vue` — la pantalla de Planes completa. No se rehace. Ya marca "visto" al abrirse (`POST .../plan-summary/seen`)
- `src/modules/plan/utils/plan-timeline.ts` — modelo de la tarjeta "Tu plan" (`timeline`, `no-plan`, `welcome`, pases especiales, `EXPIRING_SOON_DAYS = 3`). La tarjeta nueva tiene que salir de acá para decir lo mismo
- `src/modules/plan/api.ts` y `GET /members/subscription/me/plan-summary` — los datos de la situación del alumno ya existen. `planStatus.hasUnseenPlanUpdate` ya alimenta el punto de Planes
- `src/modules/guia/new-member.ts:10-17` — `isNewMember` (menos de 60 días), la regla que D-14 reusa para el punto
- `src/modules/training/pages/GuiaPage.vue` — las historias. Ya marcan "visto" al montarse (`POST /auth/me/intro-stories`)

### Established Patterns

- La barra vive en un solo archivo, `src/layouts/MainLayout.vue` (1225 líneas): lista de botones en `:595-611`, punto por botón en `dotFor` `:620-625` (admite un solo punto por botón), botón activo en `isTabActive` `:629-639` (por prefijo de dirección, con la excepción de `/training/guia` para Entrenar), apertura automática en `:451-485`. La barra móvil (`:180-199`) y el riel de escritorio (`:78-104`) usan la misma lista
- Los cinco botones salen siempre para todos: no hay condición por rol, gimnasio ni tipo de plan
- Punto de Guía hoy: `role === 'member' && !introStoriesSeenAt` (`MainLayout.vue:535-538`), sin límite de antigüedad. Es lo que D-14 cambia
- Punto de Planes hoy: `hasUnseenPlanUpdate === true && !route.path.startsWith('/planes')` (`MainLayout.vue:544-546`)
- La apertura automática navega a las historias (`name: 'guia'`), no a la portada, una sola vez por sesión
- Destinos de avisos: la fuente es `el-templo-api/src/modules/communications/destinations.ts`, con dos espejos (`el-templo-admin/src/config/destinations.ts` y `el-templo-app/src/config/destinations.ts`). El test `el-templo-api/test/communications/destinations-sync.test.ts` falla si divergen. Hoy `guia` y `empeza_aca` van a `/training/guia`, y `programas` y `mi_plan` van a `/planes`
- Hay direcciones guardadas en la base que seguirán apuntando a las de hoy: plantillas de avisos, avisos, novedades y la bandeja histórica (`member_notifications.route`). Por eso las direcciones no se renombran
- `/empeza-aca` ya es una redirección que se conserva para enlaces viejos (`src/router/routes.ts:42-45`): hay precedente
- Sentry arma los nombres de transacción con las direcciones; si no se renombran, no cambia nada

### Integration Points

- Enlaces a las historias desde otras pantallas (con `?slide=`): `BlockChoiceCard.vue:116`, `BlockCard.vue:132`, `semana/BlockExercisesCard.vue:76`, `player/SummaryBlockCard.vue:109`
- Enlaces a "Tus músculos": `semana/SemanaTab.vue:296` y `:301`. `TuCuerpoPage.vue:161` vuelve a la portada
- Enlaces directos a `/planes`: `pages/ProfilePage.vue:77`, `modules/progression/components/SponsorSheet.vue:156`, `modules/progression/utils/today-card.ts:301,348,349`. Siguen yendo directo a Planes
- Tap de aviso push y bandeja: `src/boot/push-notifications.ts:31-53` (`resolveTapRoute`), `src/utils/aviso-navigation.ts:13-20`
- Plantilla `plan_loaded` del API: `el-templo-api/src/modules/notifications/types.ts:339-351` con `route: "/planes"`
- Los enlaces de la app que abren desde afuera cubren solo `/r/trial`: no hay ninguno hacia Guía ni Planes
- Tests que fijan `/planes`: `today-card.test.ts:594,673,702,703`, `boot/__tests__/push-destination.test.ts:82`, `el-templo-api/test/communications/destinations.test.ts:114`, `test/subscriptions/plan-loaded-notification.test.ts:292-294`
- **No hay ningún test de la barra, de `MainLayout` ni de la apertura automática**, y la app no tiene pruebas de punta a punta. Esta fase los suma
- Ágora: no existe ruta ni botón. Solo hay comentarios `// agoraManifest` en `src/boot/modules.ts:33,46`. La ruta `encuentros/:id` de la 219 ya existe

### Reglas de trabajo que la fase hereda

- Ejecutores `gsd-executor` en sonnet, de a uno y en secuencia, con el método de `219.1-EJECUTORES.md`. El orquestador verifica después de cada plan
- En local, los tests de integración del API necesitan `--hookTimeout=480000` hasta que el arreglo de la base plantilla (`fix/test-db-reuse`) llegue a esta rama
- Sin push, sin bump de versión de la app, sin instalar nada. Paleta cálida sin azul. Textos del alumno con las palabras de El Templo
- No se espera ninguna migración de base en esta fase

</code_context>

<specifics>
## Specific Ideas

- Franco, sobre qué es Oráculo: "si hoy guía tiene dos secciones, la idea es que oráculo sea lo mismo que guía pero con una tercera sección que es planes, entonces lo único nuevo sería esta tercer sección donde uno puede clickear ver planes".
- Franco, sobre el orden: "la tarjeta de planes va siempre en el primer lugar". Lo dijo al preguntarle desde cuántos días antes del vencimiento debía subir: no quiere una regla, quiere que esté siempre arriba.
- Dato que pesó: hoy Planes está a un toque en la barra y con Oráculo pasa a dos. La tarjeta en vivo y en primer lugar es la forma de compensarlo.
- Milestone D-06: "Hacer buenos sketch". Las variantes del 042 tienen que ser propuestas distintas de verdad para la tarjeta de planes, el encabezado y los íconos, no reacomodos de una misma idea. Las dos tarjetas de hoy quedan como están en todas.

</specifics>

<deferred>
## Deferred Ideas

- **Mostrar los encuentros próximos en Ágora ya en esta fase.** Se ofreció como opción para no dejar la pantalla provisoria y no se eligió: es contenido de la 221 (criterio 5 de esa fase).
- **Cambiar a 7 días la regla de "por vencer" de la tarjeta "Tu plan".** Salió al discutir el orden y quedó sin efecto cuando Franco decidió que la tarjeta va siempre primera. La regla de 3 días no se toca.

</deferred>

---

*Phase: 220-barra-de-abajo-oraculo*
*Context gathered: 2026-11-30*
