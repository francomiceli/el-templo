# Phase 218: Cimientos — visibilidad por partes y Aura de profes - Context

**Gathered:** 2026-11-26
**Status:** Ready for planning

Las decisiones del milestone se citan como "milestone D-xx" (`.planning/comunidad-2/DECISIONES.md`). Las de este documento son D-01 a D-14 de la fase 218.

<domain>
## Phase Boundary

Tres cosas, todas sobre lo que ya construyeron las fases 214 y 215:

1. **Visibilidad por partes.** El alumno decide desde su Perfil en qué registros de comunidad aparece: un interruptor general y dos por partes (Quiénes van y Olimpo). Ocultarse nunca le quita Aura.
2. **Aviso sobre el Aura que regalan los profes.** Sin tope ni bloqueo. Gerencia ve cuándo un profe regala más de 3 veces en una misma sesión.
3. **Cierre del descuento por Aura viejo.** El servidor rechaza `auraSpend` al asignar un plan.

Fuera de esta fase: la pantalla del Olimpo (fase 221), los encuentros (fase 219) y la barra de abajo (fase 220). La 218 deja listo el dato y el interruptor del Olimpo, que la 221 consume.

</domain>

<decisions>
## Implementation Decisions

### Interruptores de visibilidad

- **D-01:** En el Perfil hay un interruptor general y dos por partes: **"Aparecer en quiénes van"** (vale para las sesiones y para los encuentros de la fase 219, un solo interruptor para las dos listas) y **"Aparecer en el Olimpo"**. Franco descartó separar sesiones y encuentros.
- **D-02:** El general manda. Apagado, el alumno no aparece en nada y los dos de abajo se muestran deshabilitados. Al prenderlo, los de abajo vuelven como el alumno los había dejado (el estado de cada parte se guarda aparte, no se pisa). Ejemplo: general prendido + Olimpo apagado = aparece en quiénes van pero no en el Olimpo.
- **D-03:** Reciprocidad también en el Olimpo: quien está oculto del Olimpo no lo ve hasta que se muestra, igual que hoy con la lista de quiénes van (`listAccess`). Franco eligió esto contra la recomendación de dejarlo ver. Consecuencia que la 221 tiene que resolver: en Barcelona casi nadie ve el Olimpo al principio (97 de 110 arrancan ocultos), y en su lugar va la invitación a mostrarse (COM-06).
- **D-04:** Los nombres que ve el alumno siguen milestone D-15: "Olimpo", nunca "ranking"; "Ágora" para la pestaña de comunidad; "encuentros" para los eventos. No se barren "clase" ni "sesión" en los textos que ya existen.

### Oculto y Aura

- **D-05:** Quien se oculta sigue sumando Aura por asistir y por lo que hace en la app, y la ve en su detalle (milestone D-03). Hoy ya funciona así: la fase lo cubre con tests para que no se rompa.
- **D-06:** Un alumno oculto de "quiénes van" **puede recibir Aura del profe**. El profe ya ve a todos en su lista, ocultos incluidos. Cambia la regla actual, donde quien se oculta no recibe de nadie.
- **D-07:** Entre compañeros sigue como hoy: quien está oculto de "quiénes van" no regala ni recibe de otros alumnos, porque el regalo se elige desde esa lista. Estar oculto solo del Olimpo no afecta los regalos.

### Los que ya eligieron (migración)

- **D-08:** Nadie cambia de estado en las listas que ya existen. Los alumnos que eligieron ocultarse (6 en producción al 2026-11-26) quedan con el general apagado. Los que eligieron mostrarse quedan con el general prendido y "quiénes van" prendido. Quien nunca eligió sigue con la regla por defecto.
- **D-09:** Los valores por defecto se conservan (VIS-04, milestone D-08): sedes de España y menores de 18 arrancan ocultos, también del Olimpo. Los adultos de sedes de Argentina arrancan visibles, también en el Olimpo.
- **D-10:** Barcelona: la elección de mostrarse en las listas **no vale** para el Olimpo. Los alumnos de España que eligieron mostrarse en quiénes van (10 al 2026-11-26) arrancan fuera del Olimpo y se les pregunta de nuevo con la invitación de la fase 221. Motivo: el Olimpo general los muestra a alumnos de todas las sedes, que es más exposición que la que aceptaron.

### Aura que regalan los profes

- **D-11:** **Sin tope y sin bloqueo.** Palabras de Franco: "no poner límites pero que haya un aviso de que están dando muchos puntos de aura pasado los 3 por sesión". Reemplaza la idea de "cupo por período" de PROF-01.
- **D-12:** El aviso es **para el profe**: "es para que lo vea el profe, puede ser un pop up que salga cuando quiere dar el 4to regalo de la clase". Sale cuando intenta el cuarto regalo de una misma sesión (mismo horario y mismo día), con la opción de regalar igual o cancelar. No bloquea: "puede seguir, y gerencia lo ve".
- **D-13:** Gerencia lo ve en el admin, en Gerencia → Comunidad → Regalos de Aura. Sobre la forma, Franco dijo "no importa": queda a criterio de Claude.

### Descuento por Aura viejo

- **D-14:** El servidor rechaza la asignación de un plan que envíe `auraSpend` (milestone D-05). Hoy el descuento está apagado solo en la pantalla del admin y la API lo sigue aceptando.

### Claude's Discretion

- **Texto del pop-up de D-12 y si se repite.** Recomendado: que salga en cada regalo a partir del cuarto de esa sesión, con un texto corto (por ejemplo "Ya regalaste Aura a 3 alumnos en esta sesión. ¿Regalar igual?"). Nunca un bloqueo.
- **Forma de la marca para gerencia (D-13).** Recomendado: resaltar en la tabla que ya existe (conteo por profe y semana) las sesiones o semanas donde se pasó de 3. Sin notificaciones push ni mails.
- **El número 3.** Recomendado: guardarlo como ajuste junto a `aura.gift_coach_amount`, con 3 por defecto, editable por dueño y admin.
- **Dónde se guarda el estado de cada interruptor** (columnas nuevas o reutilizar `community_visible` como general), respetando D-02 y D-08.
- **Menores de 18 y el Olimpo.** COM-05 dice que el Olimpo nunca muestra menores. Queda a criterio si el interruptor del Olimpo se le oculta o se le deshabilita a un menor. No puede dejarlo prenderlo y después no aparecer sin explicación.
- **Rechazar o ignorar `auraSpend`** (D-14): el criterio de éxito pide rechazo. Queda a criterio si además se elimina el código de tramos o se deja apagado.
- **Título de la sección del Perfil** donde viven los interruptores (hoy "Comunidad", ancla `#comunidad`): mantener el ancla; el texto visible sigue milestone D-15.
- **Textos de cada interruptor** y de su explicación, en lenguaje de El Templo.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone
- `.planning/comunidad-2/DECISIONES.md` — Decisiones D-01..D-15 con las palabras de Franco. Para esta fase: D-03 (oculto sigue sumando, interruptor general y por partes), D-04 (Aura de profes), D-05 (descuento viejo), D-08 (Barcelona), D-15 (nombres)
- `.planning/comunidad-2/REQUISITOS.md` — VIS-01..04 y PROF-01..03
- `.planning/comunidad-2/MILESTONE.md` — Método: migraciones desde la 0363 (re-verificar), ejecutores sonnet secuenciales, sin push sin OK, sin bump de versión
- `.planning/ROADMAP.md` — Sección "Milestone: Comunidad 2", Phase 218 (goal y criterios de éxito)

### Código existente
- `.planning/comunidad-2/research/inventario-comunidad-aura.md` §1 (regalos de Aura), §2 (descuento por Aura), §3 (privacidad), §8 (superficies) — inventario con archivo y línea
- `.planning/comunidad-2/BRIEF.md` §3 — Datos de producción del 2026-11-26

### Fases anteriores
- `.planning/phases/214-comunidad-anotados-aura/214-CONTEXT.md` — Decisiones de visibilidad que esta fase extiende (214 D-11: valores por defecto por país y edad; D-22: descuento por Aura apagado en pantalla)
- `.planning/phases/215-regalar-aura/215-CONTEXT.md` — Reglas de los regalos de Aura que D-06 modifica

### Reglas del repo
- `.claude/skills/el-templo-db-migrations/SKILL.md` — Migraciones escritas a mano, runner propio
- `.claude/skills/el-templo-change-control/SKILL.md` — Staging-first, `git add` por ruta explícita

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `member_profiles.community_visible` (boolean, NULL = regla por defecto): la preferencia de hoy. Base para el general o para "quiénes van".
- `community-visibility.ts` (`effectiveVisible`, `listAccess`): única regla de visibilidad. Todos los caminos pasan por ahí (lista de anotados, caras del día, estado propio, `hiddenCommunityUserIds`, elegibilidad de regalos, `GET /auth/me`).
- `PUT /api/members/scheduling/attendees/visibility`: ruta actual del interruptor, usada desde Perfil → sección Comunidad (`ProfilePage.vue`, ancla `#comunidad`).
- `aura_gifts`: guarda dador, receptor, tipo de dador, sede, horario y fecha. Alcanza para contar regalos por profe y por sesión sin tabla nueva.
- Admin → Gerencia → Comunidad → Regalos de Aura (`ComunidadPage.vue`): ya tiene conteo por profe y semana (`/api/admin/aura/gifts/by-coach`) y el valor del regalo del profe (`/gift-settings`, clave `aura.gift_coach_amount` en `tenant_settings`).

### Established Patterns
- La regla por defecto se calcula, no se guarda: adulto + sede de país `AR` = visible. Las partes nuevas tienen que seguir el mismo criterio para no congelar valores por defecto en la migración.
- Tablas y rutas nuevas disparan los gates de tenancy (ISO-01, CON-04, CON-06).
- Tests de integración contra MySQL real para toda ruta nueva o modificada.

### Integration Points
- `gift-eligibility.ts` (`:259`, `:395`): hoy quien se oculta no regala ni recibe. D-06 abre solo el camino profe → alumno oculto.
- `gift-label-inputs.ts` e `inbox-service.ts`: textos de regalos que usan `hiddenCommunityUserIds`. Revisar cómo se nombra al profe y al alumno cuando el receptor está oculto.
- `aura/pricing-benefits.ts` y `subscriptions/types.ts` (tramos): el descuento viejo. `AssignPlanDialog.vue` ya manda `auraSpend` en null.
- La fase 221 lee el estado "visible en el Olimpo" que deja esta fase, y la 219 usa "quiénes van" para los encuentros.

</code_context>

<specifics>
## Specific Ideas

- Franco sobre los interruptores: "así como no aparece en la lista de reservas, tiene que haber una especie de toggle maestro y/o por partes, que le permita mostrarse o no en los distintos registros".
- Franco sobre los profes: "no poner límites pero que haya un aviso de que están dando muchos puntos de aura pasado los 3 por sesión".
- Franco sobre el aviso: "es para que lo vea el profe, puede ser un pop up que salga cuando quiere dar el 4to regalo de la clase".
- Dato de partida: en la primera semana de regalos un profe dio 116 y los otros cuatro sumaron 37.

</specifics>

<deferred>
## Deferred Ideas

- **Si el Aura regalada por profes cuenta para el Olimpo.** Sin tope, un regalo de 2 puntos puede decidir un puesto. Se define en el discuss de la fase 221.
- **Interruptor separado para encuentros.** Descartado por ahora (D-01).
- **Notificación a gerencia cuando un profe se despega del resto.** Descartada por ahora (D-13).
- **Dejar ver el Olimpo a quien está oculto.** Descartado (D-03). Revisar si en Barcelona la invitación no alcanza.

</deferred>

---

*Phase: 218-Cimientos — visibilidad por partes y Aura de profes*
*Context gathered: 2026-11-26*
