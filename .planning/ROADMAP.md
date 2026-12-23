# Roadmap: El Templo

## Milestones

- ✅ **v1.0 Training Module** — Phases 1-12 (shipped 2026-02-03)
- ✅ **v2.0 Admin App** — Phases 13-28 (shipped 2026-02-28)
- ✅ **v3.0 Landing Page** — Phases 29-44 (shipped 2026-03-03)
- ✅ **v4.0 → v4.85 Ecosystem / Admin / Stores / Modelo Financiero** — Phases 45-114
- ✅ **v5.0 → v5.4 Métricas, Entrenamiento, Contable, Reforma del Admin** — Phases 120-156
- ✅ **v5.5 → v5.8 Referidos, Actividades con Aura, Sesiones de Prueba** — Phases 157-165 (archivo: `milestones/v5.8-ROADMAP.md`)
- ✅ **v6.0 Tenancy — El Templo pasa a ser tenant #1** — Phases 166-178 (SHIPPED 2026-08-26 — archivo completo en `milestones/v6.0-ROADMAP.md`)
- ✅ **Fases en vuelo fuera de milestone** — 179 (referidos partners/marcas) y 180 (freemium etapa 2): en master `9ecc1c2e`, migs 0210+0215, cerradas fuera de v6.1. **No se renumeran ni se tocan desde este roadmap.**
- 🚧 **v6.1 Módulo Gimnasio** — Phases 181-192.3: 181 (diseño) en master; 182-192.2 ejecutadas en el tren `feat/v6.1-gimnasio` **SIN PUSH** (UAT pendiente); 192.3 Workout Engine ejecutada en rama aparte, por integrar al tren
- ✅ **Fuera de milestone, en master/prod (2026-10-28)** — 193 Comunicaciones, 194 Invitaciones, 197 Entrenar (tabs/Libre/Desafíos ocultos por flag), 199 Rediseño Mi Templo, 200 Anatomía, 201 Conquer v2 (tab oculta), 202 Conquer tutoriales, 204 Usuarios Wellhub
- ✅ **Fuera de milestone** — 203 Carga sin parpadeos EN MASTER 2026-10-28 (app 1.9.2)
- 📦 **Archivada / en espera** — 196 Personalizados + Conquer v1 (archivada, reemplazada por 201; tag `archive/196-personalizados`); 198 AURA configurable por fuente (en espera, sin planificar)
- 🆕 **Comunidad 2 (fuera de v6.1)** — Phases 218-222: cimientos de visibilidad, Encuentros, barra de abajo con Oráculo, pestaña Ágora con el Olimpo y accionables para el profe. Creado el 2026-11-26, sin discutir. Rama `feat/comunidad-2` (worktree `et-comunidad-2`). Detalle al final de este documento y en `.planning/comunidad-2/`
- 🆕 **Compartir logros y resumen del año (fuera de v6.1)** — Phases 223-227: función de compartir, llegada del invitado, resumen del año, logros compartibles y Mi semana / Mi mes. Creado el 2026-12-09. La 223 está discutida (falta sketch); el resto sin discutir. Rama `feat/compartir-logros` (worktree `et-compartir-logros`). Detalle al final de este documento y en `.planning/compartir-logros/MILESTONE.md`

> El detalle de las fases 1-178 vive en los archivos de milestone (`milestones/v6.0-ROADMAP.md`, `milestones/v5.8-ROADMAP.md`) y en `MILESTONES.md`. Este documento arranca en la fase 181 e incluye las fases 193-204, que corren fuera del milestone v6.1.

---

# 🚧 v6.1 Módulo Gimnasio (Phases 181-192.3) + fases fuera de milestone (193-204)

## Overview

v6.0 dejó a El Templo corriendo como tenant #1 de una plataforma multi-tenant con enforcement en 5 capas y el onboarding del tenant 2 técnicamente desbloqueado. v6.1 construye **el primer módulo de producto para tenants que NO son El Templo** y lo pone a prueba con un gimnasio real.

El recorrido: primero se cierra la **fase de diseño bloqueante** (las 7 definiciones del brief + la superficie member-facing), porque la definición 1 —¿Calistenia y Gimnasio comparten modelo de datos?— condiciona absolutamente todo lo que viene. En paralelo conceptual se levanta la **capa de plataforma super-owner** (rol propio, wizard de alta con aprovisionamiento completo, panel de tenants). Después baja la cadena natural del producto: **catálogo** de ejercicios (global de la plataforma + local por gimnasio, taxonomías cerradas, nada se borra) → **plantillas y rutinas** (se clonan, la asignada es copia y jamás muta) → **ejecución y registro** con fricción mínima, que es el corazón del módulo → **valoración y evolución** del alumno (récord, vez anterior, sesiones del mes) → **panel del profesor** con las señales de alarma servidas sin buscarlas. Cierra con la prueba de fuego: **un gimnasio real dado de alta con el wizard, operando el módulo en producción**.

## Reglas duras del milestone (aplican a TODAS las fases)

1. **Módulo duro (A1):** tablas propias, rutas propias, **cero imports desde/hacia el SPOM en ninguna dirección**. Acople permitido solo por FK a `users`/`branches`/`tenants` + lectura de `subscriptions`. `exercises` del SPOM **no se toca** (A2). Cada tenant ve UN solo sistema de entrenamiento.
2. **Gateado por `module.gimnasio.enabled`** (mecanismo de la fase 176: flag en `tenant_settings` + guard `requireModule` → 404). Toda ruta nueva entra al manifiesto de rutas fail-closed o el CI queda rojo.
3. **Migraciones reservan desde 0216** (prod en 0215 tras el tren 179+180). SQL hand-written junto al schema Drizzle, mismo commit. Nunca `drizzle-kit migrate`. Sin `;` dentro de comentarios `--`.
4. **Staging-first estricto:** todo llega a prod vía `staging`. Push y SSH son gates humanos.
5. **Todo parámetro configurable vive en `tenant_settings`** (autogestión, timeout de abandono, plazo de edición, umbrales del panel del profe) — nunca hardcodeado.
6. **Guardrails del brief:** nada se borra (se desactiva); taxonomías validadas en la carga; aislamiento total entre gimnasios (incluido el buscador); la rutina asignada no muta; privacidad sin toggle (aviso único en onboarding); el registro guarda lo **realizado**, no lo planificado; pesos/reps aceptan cero y parciales.

## Phases

**Phase Numbering:**

- Integer phases (181, 182, …): trabajo planificado del milestone
- Decimal phases (181.1, …): inserciones urgentes (marcadas INSERTED)
- 179-180 están tomadas por fases en vuelo fuera del milestone — este roadmap arranca en 181
- 193-204 son fases fuera del milestone v6.1 (shippean solas desde `origin/master`); sus secciones están intercaladas por número

- [x] **Phase 181: Diseño del módulo Gimnasio (bloqueante)** - Responder las 7 definiciones del brief + la superficie member-facing antes de escribir código de producto
- [ ] **Phase 182: Plataforma — rol super-owner + wizard de alta de tenant** - Crear un gimnasio nuevo con aprovisionamiento completo en un flujo — **[en el tren]**
- [ ] **Phase 183: Plataforma — panel de tenants** - Ver métricas por tenant y gobernar su estado (suspender/archivar) — **[en el tren]**
- [ ] **Phase 184: Catálogo de ejercicios — modelo global/local + taxonomías** - Tablas nuevas, catálogo global de la plataforma y ejercicios propios por gimnasio, taxonomías cerradas validadas — **[en el tren]**
- [ ] **Phase 185: Catálogo — ciclo de vida y buscador** - Copia local automática, promoción local→global, desactivación sin romper historial, búsqueda por nombre/alias/taxonomías — **[en el tren]**
- [ ] **Phase 186: Carga inicial del catálogo** - 40-80 ejercicios publicados, generados con agentes y revisados por humano, con protocolo de migración — **[en el tren]**
- [ ] **Phase 187: Plantillas de rutina** - Plantillas globales y del gimnasio, estructura día→ejercicio con superseries/circuitos, creación desde cero por el profe — **[en el tren]**
- [ ] **Phase 188: Asignación de rutinas al alumno** - Clonar y asignar como copia inmutable, una activa por vez, historial, modificaciones fechadas, autogestión configurable — **[en el tren]**
- [ ] **Phase 188.1: Chasis de Kaia y pantalla Mi rutina (INSERTED)** - Nace la quinta app del monorepo (Kaia, DIS-02) con su chasis de plataforma, y el alumno ve su rutina consumiendo el contrato de la fase 188 sin cambios de API — **[en el tren]**
- [ ] **Phase 189: Ejecución y registro de la sesión** - El corazón: fricción mínima, estados de sesión, registro por serie de lo efectivamente realizado — **[en el tren]**
- [ ] **Phase 190: Valoración, evolución y edición con recálculo** - Fácil/Adecuado/Difícil + molestia, récord de peso, vez anterior, sesiones del mes, y edición dentro de plazo que recalcula — **[en el tren]**
- [ ] **Phase 191: Panel del profesor** - Lista de alumnos con señales servidas sin buscarlas y ficha con planificado vs realizado — **[en el tren]**
- [ ] **Phase 192: Onboarding del tenant 2 (cierre del milestone)** - Un gimnasio real dado de alta con el wizard y operando en producción — **[en el tren, UAT 192-13 en curso]**
- [ ] **Phase 192.1: Asistencia (check-in) para gimnasios** (INSERTED) — código 11/11 ejecutado 2026-09-27, 🔴 UAT `192.1-UAT.md` pendiente - El alumno marca su llegada escaneando el QR de la sede desde Kaia; el gimnasio ve quién vino. Antes del push a staging (192-14) — **[en el tren]**
- [ ] **Phase 192.2: Clases con horario para gimnasios** (INSERTED) — 19/19 planes ejecutados, UAT pendiente (`192.2-UAT.md`) — módulo `clases` elegible al crear el gimnasio + reservas desde Kaia + menú del gimnasio cliente ordenado. Antes del push a staging (192-14) — **[en el tren]**
- [ ] **Phase 192.3: Workout Engine** (INSERTED) — origen del dato, cumplimiento, precarga, métricas del alumno y feedback de rutina (revisión `.docs/saas-mejoras.md`). Antes del primer gimnasio real — **[rama `feat/192.3-workout-engine`, por integrar al tren]**
- [x] **Phase 193: Comunicaciones (fuera del milestone)** - Una sección única "Comunicaciones" en el admin desde la que el staff gobierna todo lo que El Templo le dice al socio y al profe: notificaciones push con **destino** elegido de una lista (sección de la app o WhatsApp de ventas con texto), **avisos pop-up** en la app con vigencia, frecuencia por socio… — **[EN MASTER]**
- [x] **Phase 194: Invitaciones (fuera del milestone)** - Referidos → Invitaciones: 3 accesos gratis en prueba, cupo 2/mes, ventana 90 días, descuento por conversión con flag por plan, leads con origen Invitación — **[EN MASTER]**
- [x] **Phase 195: Web SEO local + AEO + atribución (fuera del milestone)** - eltemplo.org con datos reales desde `branches`, páginas por sede, schema correcto, medición GA4/Meta/Search Console, atribución propia + CAPI, y guía final de pasos en Meta y Google — **[EN MASTER 2026-10-28; integraciones apagadas hasta cargar secrets]**
- [ ] **Phase 196: Personalizados Online (fuera del milestone)** - Plan individual copiado de una plantilla y ajustado por alumno, solicitud con intake editable, cobro por suscripción online_coach, ficha con hitos, estados/banderas y tablero en el admin — **[ARCHIVADA, reemplazada por 201 (tag `archive/196-personalizados`)]**
- [x] **Phase 197: Entrenar en tabs + canasta + bloque libre (fuera del milestone)** - Entrenar con 4 tabs (Semana · Libre · Desafíos · Conquer), canasta de bloques de su subnivel filtrada por figura tocable, bloque libre en el player con +5 AURA (primero del día que llega a 10') — **[EN MASTER (tabs/Libre/Desafíos ocultos por flag)]**
- [ ] **Phase 198: AURA configurable por fuente (fuera del milestone)** - Apartado en Configuración general del admin para definir cuánta AURA da cada fuente (asistencia, bloque extra, rachas…) — **[EN ESPERA, sin planificar]**
- [x] **Phase 199: Rediseño de Mi Templo + patrocinadores (fuera del milestone)** - Jerarquía nueva (card de hoy oscura con turno real, QR solo en la ventana del turno), contraste WCAG 100 %, fondo detrás en toda la app, y carrusel de patrocinadores de plataforma cargados desde Partners — **[EN MASTER]**
- [x] **Phase 200: Anatomía funcional (fuera del milestone)** - Un solo modelo de contenido (archivos) músculo ↔ zona ↔ ruta ↔ rol que reemplaza a `muscle-zones.ts`, con la sección Anatomía del admin para profes, la Guía partida en dos (Empezá acá + Tu cuerpo) y el cuerpo tocable en Entrenar — **[EN MASTER]**
- [x] **Phase 201: Conquer v2 de cero, simple (fuera del milestone)** - Modo Conquer simple según la síntesis de Nacho del 2026-10-21. El coach activa al alumno eligiendo nivel y días. El alumno carga un número por escalón y la app calcula objetivos y cuándo subir. El coach trabaja por excepción con alertas. — **[EN MASTER (tab oculta)]**
- [x] **Phase 202: Conquer — tutoriales y correcciones con video (fuera del milestone)** - Pedidos del profe probando la 201 en staging. Tutoriales: un video por ejercicio y por combo que sube el coach y el alumno ve con "Ver cómo se hace". Correcciones: el alumno manda un video de 30 s como máximo, el coach responde con texto y/o video y puede borrar el del alumno… — **[EN MASTER]**
- [x] **Phase 203: Carga sin parpadeos (fuera del milestone)** - Las pantallas de la app no muestran contenido equivocado mientras llegan los datos: regla única de carga (esperar / reservar lugar / ocultar), pedidos en paralelo, sin pedidos repetidos al arranque y HTTP/2 en la API — **[EN MASTER (app 1.9.2)]**
- [x] **Phase 204: Usuarios Wellhub como tipo de usuario (fuera del milestone)** - Distinguir a quien usa Wellhub en admin, Horarios y métricas — visitantes nuevos, ex-alumnos y socios activos vinculados por email — y que sus reservas no toquen el plan del socio — **[EN MASTER]**
- [ ] **Phase 205: Oficina — central de temas de gestión (fuera del milestone)** - Una sección del admin para owner/admin/gestion con los temas de gestión del templo: manuales (responsable, hilo con menciones, dormir/cerrar) y del sistema (webhook Wellhub con error, jornada sin cerrar, clase de mañana sin profe), con pestaña en la ficha del socio — **[CÓDIGO LISTO en `feat/oficina`, SIN PUSH 2026-11-03]**

## Phase Details

### Phase 181: Diseño del módulo Gimnasio (bloqueante)

**Goal**: Las decisiones que condicionan todo el milestone quedan resueltas y escritas antes de construir — sobre todo la definición 1 (modelo de datos Calistenia vs Gimnasio) y dónde vive la superficie member-facing multi-tenant
**Depends on**: Nothing (primera fase del milestone; bloquea a todas las demás)
**Requirements**: DIS-01, DIS-02
**Success Criteria** (what must be TRUE):

1. Existe un documento de diseño donde las 7 definiciones del brief están respondidas con decisión explícita y fundamento: modelo de datos Calistenia vs Gimnasio (prior A3: NO comparten), alcance global/local + promoción sin romper historial, comportamiento offline, estrategia de recálculo de récords, modelado de superseries/circuitos, esquema e índices para "historial de este alumno en este ejercicio", y el mapa de parámetros configurables en `tenant_settings`
2. La superficie member-facing multi-tenant está decidida y documentada (dónde viven ejecución y registro), con constancia explícita de que `el-templo-app` no se transforma y de si la decisión adelanta o no la discusión del split de repos
3. El diseño de datos respeta la frontera dura A1/A2 de forma verificable: tablas propias, cero imports SPOM en ninguna dirección, `exercises` intacta, y el acople limitado a FK sobre `users`/`branches`/`tenants` + lectura de `subscriptions`
4. Cada decisión del documento queda trazada a los requirements que habilita, de modo que las fases 182-192 puedan planificarse sin re-litigar el addendum A1-A7

**Plans**: 6 plans (6 olas secuenciales — todas escriben sobre el mismo documento)

Plans:

**Wave 1**

- [x] 181-01-PLAN.md — Esqueleto del doc 08, verificador estructural y precondiciones de plataforma (H-1..H-4)

**Wave 2** _(blocked on Wave 1 completion)_

- [x] 181-02-PLAN.md — Definición 1 (modelo de datos Calistenia vs Gimnasio) y Definición 2 (alcance global/local, ciclo de vida del catálogo, taxonomías)

**Wave 3** _(blocked on Wave 2 completion)_

- [x] 181-03-PLAN.md — Definiciones 3, 4 y 5 (offline y sync, recálculo de récords, superseries/circuitos)

**Wave 4** _(blocked on Wave 3 completion)_

- [x] 181-04-PLAN.md — Definición 6 (entidades, FKs, índices, volumen) y Definición 7 (mapa de tenant_settings)

**Wave 5** _(blocked on Wave 4 completion)_

- [x] 181-05-PLAN.md — DIS-02 (superficie member-facing multi-tenant) y seguridad del diseño (STRIDE)

**Wave 6** _(blocked on Wave 5 completion)_

- [x] 181-06-PLAN.md — Frontera A1/A2, trazabilidad REQ, reconciliación del README y firma de Franco

### Phase 182: Plataforma — rol super-owner + wizard de alta de tenant

**Goal**: Existe un actor por encima de los tenants que puede dar de alta un gimnasio nuevo, completamente aprovisionado, sin tocar la base a mano
**Depends on**: Phase 181 (el modelo del rol de plataforma se define ahí)
**Requirements**: PLAT-01, PLAT-02, PLAT-03
**Success Criteria** (what must be TRUE):

1. El super-owner se autentica con un rol de plataforma propio, distinto y separado de owner/admin/coach — un usuario de tenant nunca puede alcanzar sus rutas, y el super-owner no hereda permisos de tenant por accidente
2. El super-owner completa un wizard (identidad del gimnasio, info básica) y al terminar el tenant existe y es utilizable
3. El alta deja el tenant aprovisionado sin pasos manuales: sede virtual propia según receta 07 §1.4, `tenant_settings` con los defaults del milestone, módulos Templo OFF y `module.gimnasio.enabled` ON
4. Un tenant creado con el wizard queda aislado desde el minuto cero: sus datos no aparecen en ninguna consulta de otro tenant y las baterías de aislamiento siguen verdes

**Plans**: 10 plans (7 olas)

Plans:

**Wave 1**

- [ ] 182-01-PLAN.md — Schema `platform_users`/`platform_audit_log`, migración 0216, clasificación en `tenant-tables.ts` y variables de entorno de plataforma

**Wave 2** _(blocked on Wave 1 completion)_

- [ ] 182-02-PLAN.md — Auth de plataforma: segundo JWT con secreto y decorador propios, `POST /auth/login` + `GET /auth/me`, manifiesto y batería de cruce de tokens

**Wave 3** _(blocked on Wave 2 completion)_

- [ ] 182-03-PLAN.md — Rate limit del login de plataforma (checkpoint humano: instalar `@fastify/rate-limit` o limitador en memoria)
- [ ] 182-04-PLAN.md — Resolución de tenant pre-login por `Origin`/`X-Tenant-Slug` (D-18), CORS con regex anclada y no-regresión de El Templo

**Wave 4** _(blocked on Wave 3 completion)_

- [ ] 182-05-PLAN.md — `provisionTenant()` transaccional, `POST /tenants` + `GET /tenants/slug-disponible`, auditoría y batería de alta
- [ ] 182-06-PLAN.md — CLI de bootstrap del super-owner, runbook de infra en `deploy/` y enmienda D-18 en el doc 08 §H-3

**Wave 5** _(blocked on Wave 4 completion)_

- [ ] 182-07-PLAN.md — Batería `iso-04` de aislamiento de plataforma + caso de crons sobre un tenant recién aprovisionado
- [ ] 182-08-PLAN.md — Admin: instancia axios `platformApi`, store `platformAuth`, guard propio, login y home de `/plataforma`

**Wave 6** _(blocked on Wave 5 completion)_

- [ ] 182-09-PLAN.md — Admin: wizard `q-stepper` de 5 pasos, contraseña del owner y pantalla final (checkpoint de verificación humana)

**Wave 7** _(blocked on Wave 6 completion)_

- [ ] 182-10-PLAN.md — Gates humanos: infra en staging y prod (DNS, cert DNS-01, vhost wildcard), bootstrap del super-owner, tenant `demo` staging→prod y UAT de no-regresión

**UI hint**: yes

### Phase 183: Plataforma — panel de tenants

**Goal**: El super-owner puede ver cómo está cada gimnasio de la plataforma y gobernar su estado sin entrar a la base
**Depends on**: Phase 182
**Requirements**: PLAT-04, PLAT-05
**Success Criteria** (what must be TRUE):

1. El super-owner ve un listado de tenants con métricas por tenant (alumnos, clases, actividad) que le permiten distinguir de un vistazo un gimnasio vivo de uno inactivo
2. El super-owner suspende o archiva un tenant desde el panel y el cambio surte efecto inmediato (los usuarios de ese tenant reciben el 403 que ya existe desde v6.0)
3. El super-owner revierte una suspensión desde el mismo panel y el tenant vuelve a operar sin intervención manual
4. Las métricas del panel son agregados por tenant y jamás filtran datos de un gimnasio dentro del recuento de otro

**Plans**: TBD
**UI hint**: yes

### Phase 184: Catálogo de ejercicios — modelo global/local + taxonomías

**Goal**: Todo gimnasio arranca con un catálogo curado de la plataforma y puede sumarle ejercicios propios, con taxonomías que no admiten basura
**Depends on**: Phase 181
**Requirements**: CAT-01, CAT-02, CAT-06
**Success Criteria** (what must be TRUE):

1. Un profe de cualquier gimnasio ve y usa los ejercicios del catálogo global de la plataforma sin que nadie se los haya copiado a su gimnasio
2. Un gimnasio crea ejercicios propios y solo él los ve: no aparecen en el catálogo de otro gimnasio ni en el global
3. Al cargar o editar un ejercicio, un valor fuera de las listas cerradas del §2.3 (14 grupos musculares, 25 equipamientos, 9 patrones) es rechazado con un error entendible
4. La categoría del ejercicio (7 valores) se muestra derivada por el mapeo fijo de A4 y no puede editarse a mano en ninguna superficie
5. Las tablas del catálogo son nuevas y `exercises` del SPOM queda byte a byte intacta

**Plans**: TBD
**UI hint**: yes

### Phase 185: Catálogo — ciclo de vida y buscador

**Goal**: El catálogo evoluciona (se personaliza, se promueve, se retira) sin que ningún registro histórico de ningún alumno quede huérfano
**Depends on**: Phase 184
**Requirements**: CAT-03, CAT-04, CAT-05, CAT-07
**Success Criteria** (what must be TRUE):

1. Un profe edita un ejercicio global, su gimnasio queda con una copia local editada, y el ejercicio global sigue idéntico para el resto de los gimnasios
2. La plataforma promueve un ejercicio local a global y todos los registros históricos y métricas de los alumnos que lo usaban siguen resolviendo al mismo ejercicio, sin duplicados ni récords perdidos
3. Un ejercicio desactivado desaparece del buscador y no puede sumarse a rutinas nuevas, pero todas las sesiones y récords viejos que lo referencian se siguen viendo completos
4. El profe encuentra un ejercicio escribiendo su nombre canónico o un alias, y filtra por grupo muscular, equipamiento y patrón
5. El buscador de un gimnasio nunca devuelve un ejercicio local de otro gimnasio

**Plans**: TBD
**UI hint**: yes

### Phase 186: Carga inicial del catálogo

**Goal**: La plataforma arranca con un catálogo real y usable, no con una tabla vacía
**Depends on**: Phase 185
**Requirements**: CAT-08
**Success Criteria** (what must be TRUE):

1. El catálogo global tiene entre 40 y 80 ejercicios en estado Publicado y los 9 patrones del §2.3 están cubiertos
2. Ningún ejercicio publicado duplica a otro por nombre o sinónimo, y toda taxonomía cargada pasa la validación de la fase 184
3. Todo ejercicio llegó a Publicado después de pasar por Borrador y por una revisión humana explícita — la generación con agentes nunca publica sola
4. La carga se ejecutó contra una base de prueba primero, con backup previo y de forma transaccional reversible, siguiendo el protocolo de migración del brief
5. Un profe de un gimnasio nuevo puede armar una rutina completa usando solo el catálogo inicial

**Plans**: TBD

### Phase 187: Plantillas de rutina

**Goal**: El profe tiene material de partida y herramientas para estructurar el entrenamiento de sus alumnos
**Depends on**: Phase 185 (Phase 186 para contenido real de catálogo)
**Requirements**: RUT-01, RUT-02, RUT-08
**Success Criteria** (what must be TRUE):

1. El profe ve plantillas globales de la plataforma y las plantillas propias de su gimnasio, y puede guardar plantillas nuevas que quedan solo en su gimnasio
2. El profe estructura una plantilla como día → ejercicio con orden, series objetivo, reps (valor o rango), peso sugerido opcional, descanso y observaciones
3. El profe agrupa ejercicios en superserie o circuito y esa agrupación se conserva al guardar, reabrir y clonar la plantilla
4. El profe arma una rutina desde cero eligiendo ejercicios del catálogo y la guarda como plantilla propia del gimnasio
5. Un alumno no puede crear plantillas ni rutinas desde cero en v1 (A5) — la superficie sencillamente no se lo ofrece

**Plans**: TBD
**UI hint**: yes

### Phase 188: Asignación de rutinas al alumno

**Goal**: El alumno tiene una rutina que es suya, estable y trazable — y el gimnasio decide si el alumno puede autoasignarse
**Depends on**: Phase 187
**Requirements**: RUT-03, RUT-04, RUT-05, RUT-06, RUT-07
**Success Criteria** (what must be TRUE):

1. El profe clona una plantilla, la ajusta y la asigna a un alumno con fecha de inicio (y fin opcional); la plantilla original queda sin tocar
2. Editar la plantilla después de asignarla no cambia absolutamente nada de la rutina que el alumno ya tiene
3. El alumno tiene una sola rutina activa a la vez y puede consultar las anteriores en su historial
4. Cuando el profe modifica la rutina en curso, el alumno ve el cambio identificado como modificación con su fecha, no como si siempre hubiera estado ahí
5. Con autogestión apagada (default) el alumno sin rutina ve una invitación a hablar con un profe —nunca una pantalla en blanco—; con autogestión prendida se autoasigna plantillas del catálogo de su gimnasio y quedan marcadas como autoasignadas

**Plans**: TBD
**UI hint**: yes

### Phase 188.1: Chasis de Kaia y pantalla Mi rutina (INSERTED)

**Estado (2026-10-28)**: Ejecutada 15/15 en el tren `feat/v6.1-gimnasio` (SIN PUSH). Pendiente: UAT, `workbox-build` y secrets `KAIA_*`.

**Goal**: Nace la quinta app del monorepo (Kaia, DIS-02) con su chasis de plataforma, y el alumno ve su rutina consumiendo el contrato de la fase 188 sin cambios de API
**Depends on**: Phase 188 (contrato `/api/members/gym/*`) y Phase 182 (dominio de plataforma, CORS)
**Requirements**: RUT-07 (superficie del alumno: invitación / autoasignación), DIS-02 (materialización)
**Success Criteria** (what must be TRUE):

1. Existe la app Kaia como scaffold de Quasar (spa + pwa + capacitor) en el monorepo, sin clonar `el-templo-app`, con logger, token storage, Sentry y branding por tenant en runtime (DIS-02 (c)-(d), (i))
2. Un alumno de un gimnasio entra por el subdominio de su gimnasio (H-3 / D-06) y ve "Mi rutina": rutina activa con días, ejercicios y marcas de modificación con fecha, o la invitación a hablar con un profe si no tiene ninguna
3. Con autogestión prendida, el alumno elige una plantilla publicada de su gimnasio y se la autoasigna desde la app; con autogestión apagada la opción no existe
4. El alumno consulta el historial de rutinas anteriores en solo lectura
5. La 188.1 no toca `el-templo-app`; los gates de CI del monorepo siguen verdes con la app nueva incluida en el pipeline. **ENMENDADO por `188.1-CONTEXT.md` (usuario, 2026-09-10):** la 188.1 SÍ toca `el-templo-api`, acotado a DOS rutas nuevas (login scoped al tenant y branding público) más el contacto del gimnasio en `tenant_settings` — nada más

**Plans**: 15 plans (10 olas; ejecución SECUENCIAL en el worktree compartido `et-182`)

Plans:
**Ola 1**

- [x] 188.1-01-PLAN.md — API: extracción del emisor de tokens + `POST /api/members/auth/login` scoped al tenant
- [x] 188.1-05-PLAN.md — Kaia: esqueleto de `kaia-app/`, toolchain, paleta sin hex y manifest PWA _(incluye checkpoint humano por `workbox-build`)_

**Ola 2** _(bloqueada por la Ola 1)_

- [x] 188.1-02-PLAN.md — API: `GET /api/public/tenant/branding` + namespace `contact.*` + excepción acotada del hook pre-login
- [x] 188.1-06-PLAN.md — Kaia: infraestructura copiada (axios con `X-Tenant-Slug`, token storage, logger, Sentry, tz) + tests

**Ola 3** _(bloqueada por la Ola 2)_

- [x] 188.1-03-PLAN.md — API: contacto en el wizard de alta + `GET/PATCH /api/admin/gym/settings` con contacto y slug
- [x] 188.1-07-PLAN.md — Kaia: proyecto nativo `org.eltemplo.kaia` (Android/iOS) + assets placeholder + `cap sync`
- [x] 188.1-08-PLAN.md — Kaia: branding en runtime (`boot/tenant`, store de tenant, `setCssVar`, slug por hostname)

**Ola 4** _(bloqueada por la Ola 3)_

- [x] 188.1-04-PLAN.md — Admin: campos de contacto en el wizard + tarjeta de código de gimnasio y contacto en Ajustes
- [x] 188.1-09-PLAN.md — Kaia: store de auth, boot de sesión y guard puro del router + rutas

**Ola 5** _(bloqueada por la Ola 4)_

- [x] 188.1-10-PLAN.md — Kaia: shell, picker de gimnasio, login, cambio de contraseña forzado y los 4 estados especiales

**Ola 6** _(bloqueada por la Ola 5)_

- [x] 188.1-11-PLAN.md — Kaia: pelotitas de día, cards de ejercicio, bloques de agrupación y `RoutineView`

**Ola 7** _(bloqueada por la Ola 6)_

- [x] 188.1-12-PLAN.md — Kaia: pantalla Mi rutina con banner descartable, chips, aviso de inicio futuro y empty state con WhatsApp

**Ola 8** _(bloqueada por la Ola 7)_

- [x] 188.1-13-PLAN.md — Kaia: autoasignación de plantillas, historial y detalle en solo lectura

**Ola 9** _(bloqueada por la Ola 8)_

- [x] 188.1-14-PLAN.md — CI/deploy de la quinta app, 4 workflows nativos, runbook del vhost y `CLAUDE.md` de 3 a 5 apps

**Ola 10** _(bloqueada por la Ola 9)_

- [ ] 188.1-15-PLAN.md — Verificación integral + `188.1-UAT.md` + checkpoint humano (no auto-aprobable)

**UI hint**: yes
**Nota**: insertada el 2026-09-07 al discutir la 188 — la 189/190/192 necesitan esta superficie y el roadmap no le había dado fase propia. Planificada el 2026-09-10 sobre `188.1-CONTEXT.md` (D-00..D-27), `188.1-DECISION-SCAFFOLD-HIBRIDO.md`, `188.1-PATTERNS.md` y `188.1-UI-SPEC.md`.

### Phase 189: Ejecución y registro de la sesión

**Goal**: El alumno registra lo que realmente hizo con la menor fricción posible — el corazón del módulo
**Depends on**: Phase 188 (y la superficie member-facing decidida en Phase 181 / DIS-02)
**Requirements**: REG-01, REG-02, REG-03, REG-04
**Success Criteria** (what must be TRUE):

1. El alumno completa una serie de un toque con "hice lo planificado", los valores del profe vienen precargados, la serie siguiente hereda el peso y los valores se ajustan con steppers en vez de teclado libre
2. El alumno puede cargar toda la sesión al final en vez de serie por serie, sin perder ningún dato
3. La sesión pasa por Pendiente / En curso / Completada / Abandonada: solo se marca Completada por cierre manual del alumno, y el timeout parametrizable (default 12h) la abandona conservando lo cargado sin sumarlo a la métrica
4. El registro por serie captura reps, peso, duración, distancia y —en peso corporal— lastre o asistencia; acepta cero y valores parciales; los pesos se guardan en kg con el modelo preparado para libras
5. El alumno (o el profe) reemplaza un ejercicio por una alternativa con un toque y lo que queda registrado es el ejercicio efectivamente realizado, no el planificado

**Plans**: TBD
**UI hint**: yes

### Phase 190: Valoración, evolución y edición con recálculo

**Goal**: El alumno le pone contexto a lo que hizo y ve que su esfuerzo acumula — y corregir un error nunca deja una métrica mintiendo
**Depends on**: Phase 189
**Requirements**: REG-05, VAL-01, VAL-02, EVO-01, EVO-02, EVO-03
**Success Criteria** (what must be TRUE):

1. Al terminar un ejercicio el alumno puede responder "¿Cómo te resultó?" (Fácil / Adecuado / Difícil) y saltearla nunca bloquea ni interrumpe la sesión
2. El alumno puede marcar molestia (Sí/No) indicando dónde y con un comentario libre, también opcional
3. El alumno ve su récord de peso por ejercicio con la fecha en que lo logró
4. Al abrir un ejercicio, el alumno ve qué hizo la última vez que lo entrenó, y ve sus sesiones completadas del mes con el mes anterior al lado
5. El alumno corrige o elimina registros hasta 24h después de finalizada la sesión (plazo parametrizable) y después queda solo-lectura salvo para el profe; toda alta, edición o baja deja los récords recalculados y correctos, sin quedar nunca un récord fantasma de un registro borrado

**Plans**: TBD
**UI hint**: yes

### Phase 191: Panel del profesor

**Goal**: El profe deja de planificar a ciegas: ve la brecha entre lo planificado y lo realizado, y las señales de alarma le saltan a la vista
**Depends on**: Phase 190
**Requirements**: PROF-01, PROF-02, PROF-03
**Success Criteria** (what must be TRUE):

1. El profe abre su panel y ve la lista de sus alumnos con rutina activa y última sesión registrada, sin filtrar ni buscar nada
2. Las señales aparecen destacadas en esa misma lista: molestia registrada con prioridad máxima, ejercicio marcado Difícil N sesiones seguidas (default 3), Fácil repetido, y alumno sin sesiones en N días (default 14)
3. El gimnasio ajusta esos umbrales desde `tenant_settings` y el panel refleja los valores del gimnasio, no constantes de código
4. La ficha del alumno muestra rutina asignada, historial de sesiones, planificado vs realizado por ejercicio y las valoraciones registradas
5. El profe ajusta series, reps y pesos de la rutina en curso desde la ficha, y solo ve alumnos de su propio gimnasio — nada cruza gimnasios

**Plans**: TBD
**UI hint**: yes

### Phase 192: Onboarding del tenant 2 (cierre del milestone)

**Goal**: La prueba de fuego del SaaS — un gimnasio real, que no es El Templo, operando en producción
**Depends on**: Phase 183 y Phase 191 (todo el módulo Gimnasio + toda la capa de plataforma)
**Requirements**: ONB-01
**Success Criteria** (what must be TRUE):

1. Un gimnasio real quedó dado de alta en producción usando el wizard del super-owner, sin ningún paso manual sobre la base
2. Sus profes cargaron ejercicios/plantillas y asignaron rutinas reales a alumnos reales usando el módulo Gimnasio
3. Al menos un alumno real registró sesiones completas y ve su evolución, y su profe ve esas sesiones en el panel
4. Ningún dato de El Templo (tenant 1) es visible desde el tenant 2 ni viceversa, verificado en producción con los verificadores de aislamiento de v6.0
5. El tenant 2 tiene los módulos Templo apagados y solo ve el sistema de entrenamiento del módulo Gimnasio

**Plans**: TBD

### Phase 192.1: Asistencia (check-in) para gimnasios (INSERTED)

**Estado (2026-10-28)**: Código 11/11 en el tren `feat/v6.1-gimnasio` (mig 0250, SIN PUSH). Pendiente: UAT `192.1-UAT.md`.

**Goal**: Un gimnasio cliente registra la asistencia de sus alumnos: el alumno marca su llegada escaneando el QR de la sede desde Kaia (o el staff la marca por él) y el gimnasio ve quién vino, sin ningún efecto propio del Templo
**Depends on**: Phase 188.1 (chasis de Kaia, login por tenant), Phase 191 (ficha de gimnasio del alumno) y 192-13-GAP (menú del admin por tenant)
**Requirements**: CHK-01, CHK-02, CHK-03, CHK-04, CHK-05
**Success Criteria** (what must be TRUE):

1. Un alumno de un gimnasio cliente escanea el QR de su sede desde Kaia (web y nativo) y su llegada queda registrada una sola vez por día; el QR de otro gimnasio es rechazado
2. Sin turno reservado; si no tiene plan vigente (o superó su tope) la llegada se registra igual, el alumno ve "acercate a recepción" y el staff la ve marcada
3. El staff marca manualmente la llegada de un alumno desde el admin
4. El dueño descarga desde el admin el QR de asistencia de cada sede, listo para imprimir
5. Gimnasio → Asistencia muestra las llegadas del día por sede (buscador, alertas "sin plan vigente") y la ficha de gimnasio del alumno muestra su historial de asistencias
6. Una llegada en un gimnasio cliente no genera Aura, sesiones SPOM ni ningún efecto del Templo; El Templo sigue exactamente igual

**Plans**: 11 plans (worktree propio `et-192-1-asistencia`, rama `feat/192.1-asistencia-gimnasios` desde `feat/v6.1-gimnasio`; se integra antes de 192-14). Ejecución secuencial, una ola por plan. Migración única 0250.

Plans:

- [x] 192.1-01-PLAN.md — API: migración 0250 sobre `attendance` + lecturas con estado de plan + gates de Aura/SPOM por módulo (D-09) + regresión del Templo
- [x] 192.1-02-PLAN.md — API: rama gimnasio del check-in sin turno (una por día en tz de la sede, avisos D-04, idempotente, QR de otro gimnasio)
- [x] 192.1-03-PLAN.md — API: 4 rutas del módulo Gimnasio (lista del día, marcado manual, token del QR, "hoy" del alumno) + manifiesto
- [x] 192.1-04-PLAN.md — API: batería ISO-03 (49 → 53) + verificador HTTP de aislamiento + lint de tenant
- [x] 192.1-05-PLAN.md — Kaia: capa de datos de asistencia (API, store, mapeo de estados, regla D-05) + tests
- [x] 192.1-06-PLAN.md — Kaia: FAB + pantalla de escaneo + ruta gateada + permisos de cámara nativos
- [x] 192.1-07-PLAN.md — Kaia: indicador "Llegada registrada hoy" + sugerencia D-05 en Mi rutina
- [x] 192.1-08-PLAN.md — Admin: tipos, API, formato, chip de alerta y fila de llegada
- [x] 192.1-09-PLAN.md — Admin: pantalla Asistencia + marcado manual + descarga del QR de sede + nav/ruta
- [x] 192.1-10-PLAN.md — Admin: tab Asistencias en la ficha de gimnasio del alumno
- [x] 192.1-11-PLAN.md — Cierre: guion de UAT (`192.1-UAT.md`) + verificación integral de gates

**Nota**: insertada el 2026-09-27 durante el UAT 192-13 — Franco decidió que el gimnasio real arranque con asistencia desde el día 1. Discuss en `192.1-CONTEXT.md`.

### Phase 192.2: Clases con horario para gimnasios (INSERTED)

**Estado (2026-10-28)**: 19/19 planes ejecutados, ff al tren `3deb49a24` (migs 0251/0252, SIN PUSH). Pendiente: UAT `192.2-UAT.md`.

**Goal**: Al crear un gimnasio se elige si da clases con horario (módulo `clases`); si las da, sus alumnos ven la grilla y reservan desde Kaia, y el menú del admin de un gimnasio cliente queda ordenado según lo que realmente usa
**Depends on**: Phase 192.1 (asistencia con QR), 192-13-GAP (menú del admin por tenant)
**Requirements**: CLA-01, CLA-02, CLA-03, CLA-04, CLA-05, CLA-06, CLA-07, CLA-08
**Success Criteria** (what must be TRUE):

1. Al crear un gimnasio en el wizard se elige si da clases; se puede cambiar después desde plataforma; si da clases, la sede física es obligatoria
2. Un gimnasio sin clases no ve Horarios (menú oculto, API 404); uno con clases arma su grilla en el admin
3. El alumno de un gimnasio con clases ve la grilla de su sede en Kaia, reserva, cancela, entra en lista de espera y ve sus reservas, con las reglas de anticipación/cancelación que configuró el dueño
4. El QR marca la clase reservada (±20 min) sin doble descuento; sin reserva cuenta como llegada libre
5. El menú del admin de un gimnasio cliente queda ordenado (Mi jornada, Seguimiento, Asistencia en Gestión, Planes sin sección duplicada) y el del Templo queda idéntico
6. Un gimnasio no ve datos ni superficies del Templo en horarios/reservas; El Templo sigue exactamente igual (reservas, cancelación, check-in con reserva, no-show)
7. Un gimnasio híbrido muestra sus horarios libres (actividades "sin reserva") en la grilla de Kaia como información, sin poder reservarlos; la llegada con QR en ese horario cuenta como llegada libre
   **Plans:** 19/19 plans ejecutados (secuenciales, worktree compartido) — UAT pendiente

Plans:

- [x] 192.2-01-PLAN.md — módulo `clases` + migración 0251 (ON para El Templo) + base de dev `eltemplo_192_2`
- [x] 192.2-02-PLAN.md — gate de horarios/reservas por `clases` + inventario de consumidores + manifiesto/ISO
- [x] 192.2-03-PLAN.md — fuga de etiqueta derivada cerrada (sessions por tenant) + sin push del Templo para gimnasios
- [x] 192.2-04-PLAN.md — reglas de reserva por gimnasio (anticipación / límite de cancelación) en el core
- [x] 192.2-05-PLAN.md — horarios libres: `activities.requires_booking` (migración 0252) + rechazo de reservas
- [x] 192.2-06-PLAN.md — QR/marcado manual marcan la clase reservada sin doble descuento
- [x] 192.2-07-PLAN.md — no-show sin doble descuento + semana en tz de sede + clase en lecturas de asistencia
- [x] 192.2-08-PLAN.md — alta de gimnasio con `clases` (sede física obligatoria)
- [x] 192.2-09-PLAN.md — interruptor de `clases` en plataforma (impacto + cancelación de reservas futuras)
- [x] 192.2-10-PLAN.md — admin: menú ordenado del gimnasio cliente + Horarios gateado
- [x] 192.2-11-PLAN.md — admin: Horarios sin superficies del Templo + estado vacío
- [x] 192.2-12-PLAN.md — admin: horarios libres + sin turno fijo sin clases
- [x] 192.2-13-PLAN.md — admin: card "Reservas de clases" + chip de clase en Asistencia
- [x] 192.2-14-PLAN.md — admin plataforma: wizard "¿Da clases?" + interruptor con diálogo
- [x] 192.2-15-PLAN.md — Kaia: capa de datos de Clases (tipos, utilidades, API, store)
- [x] 192.2-16-PLAN.md — Kaia: pestaña Clases (Horarios, reservar, lista de espera)
- [x] 192.2-17-PLAN.md — Kaia: Mis reservas + cancelar / salir de la lista
- [x] 192.2-18-PLAN.md — Kaia: escaneo con clase marcada
- [x] 192.2-19-PLAN.md — verificación integral + 192.2-UAT.md

### Phase 192.3: Workout Engine — origen del dato, cumplimiento, precarga, métricas y feedback de rutina (INSERTED)

**Estado (2026-10-28)**: Ejecutada 19/19 en `feat/192.3-workout-engine` (`6bbf7bcd2`), NO integrada al tren: falta integrar (renumerar la migración 0253) y UAT.

**Goal**: Pulir el corazón de Kaia con las decisiones de la revisión `.docs/saas-mejoras.md` (2026-09-30): cada serie sabe si fue tipeada o confirmada, la sesión dice si se cumplió lo prescripto, la precarga usa la última vez cuando el profe no cargó peso, el alumno ve racha/cumplimiento/progresión y el profe recibe si al alumno le gusta la rutina
**Depends on**: Phase 189 (sesión y series), 190 (valoración/evolución), 191 (panel del profesor)
**Requirements**: WKE-01, WKE-02, WKE-03, WKE-04, WKE-05, WKE-06
**Success Criteria** (what must be TRUE):

1. Cada serie guarda su origen (`registrado` o `confirmado`); los récords cuentan ambos y el dato queda disponible para rankings futuros
2. Al terminar, si quedan ejercicios sin nada cargado, Kaia pregunta una sola vez "¿Hiciste el resto como estaba?"; Sí completa esas series como `confirmado`
3. Cada sesión cerrada tiene cumplimiento calculado (completa / con cambios / incompleta), visible en el resumen del alumno y en el panel del profe
4. La precarga de peso usa el del profe si existe; si no, la última vez del alumno en ese ejercicio
5. El alumno ve su racha semanal, su cumplimiento del mes y un gráfico de progresión por ejercicio
6. En la 4ª sesión con una rutina y al terminarla, Kaia pregunta "¿Te está gustando esta rutina?" y la respuesta llega al profe como señal
7. El Templo no cambia en nada; todo gateado por el módulo gimnasio y aislado por tenant

**Plans:** 0 plans

Plans:

- [x] 19 planes ejecutados en la rama `feat/192.3-workout-engine` (detalle en sus SUMMARY); por integrar al tren

### Phase 193: Comunicaciones (FUERA de v6.1 — se crea y shippea sola)

**Estado (2026-10-28)**: EN MASTER/PROD (fase fuera de v6.1, shippeó sola; app 1.8.0). 16/17 planes: 193-17 con tasks 1-2 hechas (bump + verificación) y el UAT humano final pendiente.

**Goal**: Una sección única "Comunicaciones" en el admin desde la que el staff gobierna todo lo que El Templo le dice al socio y al profe: notificaciones push con **destino** elegido de una lista (sección de la app o WhatsApp de ventas con texto), **avisos pop-up** en la app con vigencia, frecuencia por socio, alcance y métricas (y la calificación de clase baja a una vez por semana para dejarles lugar), **tarjetas de Mi Templo** con contenido editable, y **avisos en TV** que el profe activa desde el control o que reemplazan la flexibilidad inicial/final.
**Depends on**: ninguna fase de v6.1. Rama `feat/193-comunicaciones` desde `origin/master` fresco, staging-first, sin esperar al tren 182-186.
**Requirements**: COM-01, COM-02, COM-03, COM-04
**Success Criteria** (what must be TRUE):

1. En Notificaciones push (plantillas y envío a segmento) el campo de texto libre "Ruta de destino" desaparece: se elige de una lista curada de secciones de la app o "WhatsApp de ventas" con mensaje editable, y la app resuelve el número AR/ES por sede del socio al tocar la push
2. El staff crea un aviso pop-up (título, mensaje, botón, destino, vigencia, frecuencia por socio, alcance por sede/país/segmento) y el socio lo ve en la app respetando "un solo pop-up automático por apertura", con contadores de mostrado/cerrado/clic visibles en el admin
3. La calificación de clase se pide como máximo una vez por semana por socio (regla server-side), y el resto de los días toca el aviso vigente
4. Las tarjetas fijas de Mi Templo (mejoras, referidos, upsell, programa) se editan desde el admin sin deploy, y el staff puede crear tarjetas nuevas con destino que aparecen en el carrusel
5. Un aviso de TV activo aparece como botón nuevo en la tira de bloques del control del profe y, según su modo, reemplaza la pantalla de flexibilidad inicial o final por la sede elegida
6. Versiones viejas de la app no rompen al recibir una push con destino WhatsApp (fallback a Mi Templo)

**Reglas duras de la fase:**

- **Migraciones: numera desde 0216** (tope de prod = 0215). Al pushear el tren v6.1 (182-186, hoy sin push) se renumeran sus 0216/0217 locales después del tope que deje la 193. Sin `;` en comentarios SQL.
- Toca las 3 apps: api (modelo de avisos + destino + regla semanal de rating + estado TV), admin (sección Comunicaciones + control/pantalla TV), app (ruta interna `/contacto-ventas`, pop-up genérico, tarjeta editable) → **bump minor de la app + builds de tiendas**.
- Reusa lo existente, no duplica: `notification_templates.route`, `buildWhatsAppUrl` (AR/ES por país), los 4 diálogos globales de `MainLayout.vue`, `tv_class_state` + poll de 750 ms, velos crema/charcoal de transición.
- Ruta nueva → manifiesto de rutas fail-closed + gates de tenancy (`tenantWhere`), como toda ruta desde v6.0.

**Plans**: 17 planes en 11 waves (planificado 2026-09-02). Ejecución SECUENCIAL con `gsd-executor` sonnet en el worktree `~/projects/et-193`. Migraciones: 0216 (tablas), 0217 (seed de avisos de sistema), 0218 (destino en push).

Plans:

**Wave 1**

- [x] 193-01-PLAN.md — Destinos curados (API + espejos admin/app) y número de ventas en `tenant_settings` (wave 1)

**Wave 2** _(blocked on Wave 1 completion)_

- [x] 193-02-PLAN.md — Schema `avisos`/`aviso_events`/`tv_avisos` + migración 0216 + registros de tenancy (wave 2)

**Wave 3** _(blocked on Wave 2 completion)_

- [x] 193-03-PLAN.md — Avisos de sistema: catálogo, seed reutilizable y migración de datos 0217 (wave 3)

**Wave 4** _(blocked on Wave 3 completion)_

- [x] 193-04-PLAN.md — API de avisos: service, rutas admin, métricas, ver socios, manifiesto e ISO (wave 4)

**Wave 5** _(blocked on Wave 4 completion)_

- [x] 193-05-PLAN.md — Endpoint único "qué pop-up toca hoy", eventos por socio, tarjetas y config (wave 5)

**Wave 6** _(blocked on Wave 5 completion)_

- [x] 193-06-PLAN.md — Push con destino común: migración 0218, validación y payload FCM compatible (wave 6)
- [x] 193-07-PLAN.md — API de avisos de TV, gateada por `templo-training` (wave 6)

**Wave 7** _(blocked on Wave 6 completion)_

- [x] 193-08-PLAN.md — Admin: sección Comunicaciones (menú, ruta, redirect) + pestaña Push con selector (wave 7)
- [x] 193-09-PLAN.md — App: `/contacto-ventas`, tap de push con destino y número del servidor (wave 7)
- [x] 193-10-PLAN.md — TV: `screen: 'aviso'` en el estado + botón AVISO en el control (wave 7)

**Wave 8** _(blocked on Wave 7 completion)_

- [x] 193-11-PLAN.md — Admin: pestaña Avisos en la app (editor, preview, métricas, ver socios) (wave 8)
- [x] 193-12-PLAN.md — App: un solo pop-up por apertura desde el endpoint único (wave 8)
- [x] 193-13-PLAN.md — TV: render de la placa + modo reemplazo de flexibilidad (wave 8)

**Wave 9** _(blocked on Wave 8 completion)_

- [x] 193-14-PLAN.md — Admin: pestaña Tarjetas de Mi Templo + Ajustes (número de ventas) (wave 9)
- [x] 193-15-PLAN.md — App: carrusel con copy del servidor + tarjetas libres (wave 9)

**Wave 10** _(blocked on Wave 9 completion)_

- [x] 193-16-PLAN.md — Admin: pestaña Avisos en TV (CRUD + preview de placa) (wave 10)

**Wave 11** _(blocked on Wave 10 completion)_

- [ ] 193-17-PLAN.md — Bump minor de la app (1.8.0) + UAT humano final (wave 11, checkpoint) — **tasks 1-2 hechas (bump 1.8.0 + verificación), task 3 = UAT humano PENDIENTE**

### Phase 194: Invitaciones (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN MASTER/PROD (2026-10-07, migs 0255-0259, app 1.8.2) + fixes de UX 2026-10-13. Los checkboxes de planes de abajo no se mantuvieron al día: ver los SUMMARY de `.planning/phases/194-invitaciones/`. Pendiente: UAT AR+ES.

**Goal**: El socio invita a alguien a entrenar; el invitado activa, queda en prueba con 3 accesos gratis en 10 días hábiles, entra al pipeline de leads, y si compra se activa el descuento por invitación con reglas anti-abuso
**Depends on**: Fases 157/158/173 (núcleo de referidos, ya en producción)
**Requirements**: brief `.planning/phases/194-invitaciones/194-BRIEF-INVITACIONES.md`; decisiones D-01..D-19 + addendum D-20..D-29 en `194-CONTEXT.md` (todas locked); Success Criteria SC-1..SC-6 (abajo) funcionan como requisitos (sin REQ-IDs formales)
**Success Criteria** (what must be TRUE):

1. Un socio activo comparte su link; el invitado (nuevo o ex socio ≥6 meses) activa la invitación, queda en `prueba` y reserva y hace check-in de hasta 3 clases en cualquier sede de su país durante 10 días hábiles
2. El cupo de 2 por mes y la ventana de 90 días por persona se respetan por ambos canales (app y recepción)
3. Si el invitado compra un plan habilitado (hasta 30 días después de vencer los accesos), ambos reciben el descuento; aplica "gana el mayor" frente a AURA/promos, tope 40% y tope en dinero por país configurable
4. Un plan `is_trial` nunca vuelve "activo" a nadie (status, cobertura, analytics): invariante centralizada en un único helper
5. "Mis invitados" muestra cupo, estados derivados y descuento; el admin muestra el lead con origen Invitación, etapa y accesos x/3, y el reporte del programa
6. Los vínculos existentes conservan su historial y descuentos; el vínculo invertido (Guido/Valentina) queda corregido por migración

**Plans**: 30 plans (ejecución secuencial en un solo worktree; olas = orden de dependencias). Viajan juntos: 194-14..194-18 (árbitro) + 194-23 (admin). La invariante 194-01/03 va en el mismo tren o antes que 194-09.

Plans:

- [ ] 194-01-PLAN.md — Invariante D-03 parte 1: helper `shared/membership.ts` + recomputeUserStatus, active-member, listado de alumnos
- [ ] 194-02-PLAN.md — Caracterización de cobros (4 charge-paths + 3 previews + veredicto D-22), solo tests
- [ ] 194-03-PLAN.md — Invariante D-03 parte 2: cobertura de membresía, descuento, frecuencia, renovaciones + export SEPA con importe (D-25)
- [ ] 194-04-PLAN.md — Tabla `invitations` (mig 0255) + gates de tenancy + fixture del 2.º gimnasio
- [ ] 194-05-PLAN.md — Flag `allows_invitation_discount` (0256, D-23, backfill con guard) + planes Invitación AR/ES (0257) + guard semana de partners
- [ ] 194-06-PLAN.md — D-07 cierre de accesos al comprar + `assignInvitationPlan` interno (plan Invitación no asignable por rutas) + reservas pendientes vs saldo
- [ ] 194-07-PLAN.md — Días hábiles (D-15) + parámetros del programa en tenant_settings + GET/PUT settings
- [ ] 194-08-PLAN.md — InvitationService: cupo (D-10), invitador vigente, elegibilidad D-11/D-12, identidad
- [ ] 194-09-PLAN.md — InvitationService: activación con locks + compensación; anulación; uso real de accesos (SC-1)
- [ ] 194-10-PLAN.md — Rutas app: eligibility + activate (canal self-service)
- [ ] 194-11-PLAN.md — Registro sin vínculo pending (D-26b) + teléfono obligatorio con código + adaptación de 4 tests de referidos
- [ ] 194-12-PLAN.md — Canal asistido (D-16) + "Lo invita" en Nuevo en Prueba (D-24) + D-17 sin cupo
- [ ] 194-13-PLAN.md — Leads: gate de conversión con invitación + conversión atribuida + cron de perdidos (D-18)
- [ ] 194-14-PLAN.md — Árbitro de descuentos (núcleo) + % por lado + vínculo al comprar + AURA por monto
- [ ] 194-15-PLAN.md — Árbitro en assignPlan + getPricingPreview
- [ ] 194-16-PLAN.md — Árbitro en changePlanAfterCurrent
- [ ] 194-17-PLAN.md — Árbitro en changePlanNow + getChangePlanPreview
- [ ] 194-18-PLAN.md — Árbitro en renewSubscription + getRenewalPreview con montos + D-22 (condicional)
- [ ] 194-19-PLAN.md — "Mis invitados" API (cupo, link, estados derivados, invitedBy)
- [ ] 194-20-PLAN.md — Reporte D-19 + bandeja de leads de invitación (etapa en SQL) + filtro origen en alumnos
- [ ] 194-21-PLAN.md — Migraciones de datos de prod: 0258 (vínculo 3, D-28) y 0259 (copy notificación/aviso)
- [ ] 194-22-PLAN.md — Rebrand de copy de la API + segmento `referidos_pendientes` remapeado
- [ ] 194-23-PLAN.md — Admin: previews por monto del servidor (Pitfall 6) — viaja con el árbitro
- [ ] 194-24-PLAN.md — Admin: ficha Invitaciones + crear/anular invitación + altas con "Lo invita"/"Invitado por"
- [ ] 194-25-PLAN.md — Admin: flag en planes + Configuración ▸ Invitaciones (tope en dinero por país)
- [ ] 194-26-PLAN.md — Admin: Reportes ▸ Invitaciones + filtro de alumnos + rebrand restante
- [ ] 194-27-PLAN.md — App: Mis invitados + rebrand + alias `/mis-referidos`
- [ ] 194-28-PLAN.md — App: landing `/invitacion/:code` + Activar invitación + registro/login con código + versión 1.8.2
- [ ] 194-29-PLAN.md — Pre-flight de release: numeración, gates y builds de los 3 paquetes, checklist
- [ ] 194-30-PLAN.md — Checkpoints humanos: feriados ES (D-29), backup + validación, UAT AR+ES, SEPA con Leandro

### Phase 195: Web SEO local + AEO + atribución (fuera del milestone v6.1)

**Estado (2026-10-28)**: 14/14 planes ejecutados. EN MASTER 2026-10-28 (con migs 0270-0274, 0277 y 0278, web armada después de la API). Integraciones (GA4, Pixel, CAPI, gasto Meta, Search Console, GBP) apagadas hasta cargar los secrets: la card "Integraciones apagadas" de Reportes › Origen de altas lo recuerda. Pendiente: pasos manuales de Google/Meta (guía 195-14) y build de tienda (plugin in-app-review).

**Goal**: Que eltemplo.org traiga alumnos nuevos: datos de sedes siempre correctos (fuente única `branches`), páginas por sede/disciplina/profes indexables y citables por buscadores e IA, medición real (GA4, Pixel, Search Console, Bing) y atribución de punta a punta (de dónde vino cada alumno → pagó), automatizando todo lo posible del lado de Meta y Google
**Depends on**: nada bloqueante (web Nuxt 4 SSG en producción). Migración de `branches` se numera al momento de ejecutar (194 usa 0255+).
**Requirements**: decisiones D-01..D-23 en `.planning/phases/195-web-seo-local-aeo-atribucion/195-CONTEXT.md`; investigación y decisiones textuales en `.planning/phases/195-web-seo-local-aeo-atribucion/195-RESEARCH-SEO-AEO.md` (fuente: `.planning/research/seo-aeo-2026-10-05.md`). Todo en UNA fase (Franco 2026-10-06), incluido el fix urgente de la dirección Juan B. Justo 1018.
**Success Criteria** (what must be TRUE):

1. Ninguna dirección, sede o conteo publicado en la web contradice la tabla `branches` (JBJ 1018, sin Chapadmalal, Park como espacio de comunidad); la web se regenera con un botón "solo web" en GitHub
2. Cada sede tiene su página con `ExerciseGym` (`@id`, geo, horarios reales, `parentOrganization`) y la home tiene un `Organization` raíz único; Barcelona vive en `/es/` con hreflang recíproco
3. URLs inexistentes devuelven 404 real, los redirects son 301/302 reales y staging/app/admin no son indexables
4. GA4, Meta Pixel, Search Console y Bing reciben datos de producción; robots.txt permite explícitamente los bots de búsqueda IA y llms.txt se genera desde los datos de sedes
5. Cada alta guarda su origen (utm/promo/referrer, incluido tráfico de IA) y Reportes muestra registros → prueba → pago → facturación por campaña y sede; los eventos de conversión llegan a Meta por CAPI (con consentimiento donde aplique)
6. Existe una guía final paso a paso de lo que Franco/equipo hace en Meta y Google, reducida al mínimo por la automatización

**Plans:** 14 plans (ejecución secuencial, una wave por plan; reglas comunes en `195-EXECUTION-RULES.md`)

Plans:

- [x] 195-01-PLAN.md — Datos de sedes primero: migs 0270/0271 (columnas web + JBJ 1018, Park comunidad, sin Chapadmalal, WhatsApp por país) + parche de la web estática
- [x] 195-02-PLAN.md — Endpoint público GET /api/web/site-data (sedes, horarios regulares fusionados, marca, WhatsApp) + ISO-01
- [x] 195-03-PLAN.md — Pipeline de build web (prebuild desde la API, fixture, robots IA, llms.txt generado, sitemap sin catch, verificador SEO en CI, WhatsApp desde datos)
- [x] 195-04-PLAN.md — Grafo JSON-LD propio (Organization + ExerciseGym por sede) + hub /sedes + páginas por sede AR/ES
- [x] 195-05-PLAN.md — Disciplinas (incl. Aura/Yoga), profes Person (archivo de datos), primera clase gratis, planes sin precios, blog técnico
- [x] 195-06-PLAN.md — /es Barcelona + hreflang + banner RGPD con Consent Mode v2 + captura first-touch + Smart App Banner
- [x] 195-07-PLAN.md — Atribución propia: mig 0272 signup_attributions, clasificador de canal con IA, ganchos en register/alta de prueba, admin y app
- [x] 195-08-PLAN.md — Meta: mig 0273, CAPI como outbox (sin ES ni iOS), gasto diario de campañas, /privacidad reescrita
- [x] 195-09-PLAN.md — Google: mig 0274, job Search Console (JWT propio), sync de Google Business Profile detrás de flag, scripts locales
- [x] 195-10-PLAN.md — Reportes › Origen de altas: embudo por canal/campaña/sede/moneda, costo por alumno pago, IA y Search Console
- [x] 195-11-PLAN.md — CI/CD: botón solo-web, backup/rollback por proyecto, deploy tolerante a falla web, secrets de medición, rollout en 2 pasos
- [x] 195-12-PLAN.md — App: .well-known al artifact, validador, reseña in-app (plugin aprobado por Franco); bump de versión descartado por Franco
- [x] 195-13-PLAN.md — nginx — DESCARTADO por Franco (2026-10-07): sin cambios en el servidor; noindex movido al código
- [x] 195-14-PLAN.md — Guía final para Franco (Meta, Google, bloque C, ASO) + generador de datos exactos de sedes + planilla de prompts IA

### Phase 196: Personalizados Online (fuera del milestone v6.1)

**Estado (2026-10-28)**: ARCHIVADA, reemplazada por la 201 (Conquer v2 de cero). Rama guardada como cantera: tag `archive/196-personalizados`. No se ejecuta; texto conservado como referencia (Personalizados Online + Conquer v1).

**Goal**: Un usuario de la app pide "Entrená con Nacho" con un intake; el staff cobra, arma su plan copiando la plantilla sugerida y lo ajusta a mano; el alumno ve y entrena "Tu plan con Nacho" (solo él), y el admin sigue cada personalizado con hitos, estados y banderas
**Depends on**: Programas/goal plans y editor de sesiones (en producción), fase 193 (aviso `card_program`)
**Requirements**: brief `.planning/phases/196-personalizados-online/196-BRIEF-PERSONALIZADOS.md`; decisiones D-01..D-27 + addendum D-28..D-36 en `196-CONTEXT.md` (todas locked); criterios de éxito 1-5 (abajo)
**Success Criteria** (what must be TRUE):

1. Desde la tarjeta de Mi Templo, un socio presencial o El Templo Online completa el intake (preguntas editables desde el admin sin deploy) y ve el estado de su solicitud
2. El staff marca el pago (suscripción `online_coach`, cobro en caja), arma el plan desde la plantilla sugerida (copia independiente) y lo edita con el editor de sesiones; editar la plantilla no toca planes entregados y viceversa
3. "Entregar plan" arranca el ciclo ese día; el alumno ve solo su plan, con semanas relativas a la entrega, progreso y videos; un plan privado no aparece en ningún catálogo ni bundle
4. El tablero muestra estados derivados (§4.4) y banderas (demorado, en riesgo, contacto pendiente, lesión) calculados con parámetros configurables; la ficha registra hitos y ciclos y nunca borra historial
5. Los permisos respetan la matriz: owner/admin todo, gestión/recepción estado+pago, coach solo sus personalizados sin pagos

**Plans**: 13 plans (ejecución secuencial en un solo worktree `et-196-personalizados`; ola = número de plan). Reglas del ejecutor en `196-EXECUTOR-RULES.md`. Migraciones 0262-0264.

Plans:

- [ ] 196-01-PLAN.md — Esquema (0262), seeds de intake (0263) y planes online_coach inactivos (0264), gates de tenancy, fábricas de test
- [ ] 196-02-PLAN.md — Privacidad del programa privado (D-02, helper único + 14 puntos de exposición) + parseDayId con PZ
- [ ] 196-03-PLAN.md — Suscripción online_coach: D-08, descuentos excluidos (D-29), cobro con chargeDate y sub scheduled, enrollment atado a la cadena de subs
- [ ] 196-04-PLAN.md — Clonado del plan personal desde la plantilla (semanas relativas, extensión, días y semanas)
- [ ] 196-05-PLAN.md — Resolución para el alumno (/weekly, /daily, IDOR de /sessions/:id, progreso y "Tu plan con {responsable}")
- [ ] 196-06-PLAN.md — Aislamiento de filas PZ en la plani compartida + gate del editor por dueño del plan + sets de permisos
- [ ] 196-07-PLAN.md — Parámetros, motor puro de estados/banderas, tablero/ficha por rol e hitos
- [ ] 196-08-PLAN.md — Responsables, ABM del intake y endpoints del socio (snapshot, sugerencia, lesión, dedupe)
- [ ] 196-09-PLAN.md — Acciones: marcar pago (crédito del Online), descartar, armar, entregar, estructura, extensión al renovar
- [ ] 196-10-PLAN.md — Admin: página Personalizados (tablero) + ficha + diálogos de acción
- [ ] 196-11-PLAN.md — Admin: editor del plan (SessionEditPage modo PZ + semanas/días), configuración, ajustes en Planes/venta/programas
- [ ] 196-12-PLAN.md — App: AppSectionKey `personalizado`, flujo intake → confirmación, tarjeta con estados, "Tu plan con {responsable}"
- [ ] 196-13-PLAN.md — E2E de la fase, pre-flight, guía de UAT + checklist de deploy, checkpoint humano

### Phase 197: Entrenar en tabs + canasta de bloques + bloque libre (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN MASTER/PROD (`9964701ba`, 2026-10-21, migs 0285/0286). Tabs, Libre y Desafíos OCULTOS por flag: en prod solo se ve Semana. Pendiente: 197-23 (UAT guiado en teléfono).

**Goal**: Entrenar se ordena en 4 tabs y el socio puede elegir y hacer un bloque de trabajo suelto de las planis aprobadas de su subnivel, buscándolo por zona del cuerpo, en el player, sumando 5 AURA con el primer bloque del día que llega a 10 minutos
**Depends on**: intro TV "recorrido" en master (`tv/muscle-zones.ts`, `25f941f4d`). Independiente de la 196 (D-01: Conquer queda "Próximamente")
**Requirements**: `197-CONTEXT.md` (D-01..D-18), decisiones de Franco 2026-10-20
**Success Criteria** (what must be TRUE):

1. Entrenar muestra 4 tabs (Semana · Libre · Desafíos · Conquer). Semana: tira de días, título + CTA, chips de bloque con figura (Nucleus por defecto) y lista de ejercicios. Desafíos y Conquer: "Próximamente". Sin plan: vidriera desenfocada con "Activá Tu Plan"
2. Libre lista los bloques de trabajo aprobados del subnivel hasta hoy (sin GP, con ROM, sin INITIUM), sin duplicados, de 20 en 20, filtrables por grupo de zona tocando la figura o los chips, con la sugerencia de complemento
3. Un bloque se juega en el player en modo bloque libre. Cuenta y se guarda al terminar sus ejercicios (si abandona, no se guarda nada). Si el formato no declara minutos, el reloj corre libre
4. +5 AURA (fuente nueva `extra_block` en `aura_config`) solo para el primer bloque libre del día (zona de la sede) que llega a 10 minutos
5. El bloque libre se registra en `extra_blocks_completed` y no cambia racha, programa, RPE/evaluación, `todaySession` ni contadores (tests de integración)
6. Contrastes del player y la Guía en sólido (WCAG 2.2) y link "Probá el modo Libre" en la card de hoy de Mi Templo

**Plans**: 23 plans (ejecución secuencial en un solo worktree, una ola por plan; ejecutor sonnet; sin typecheck ni tests locales: los tests se escriben y corren en CI). Reglas del ejecutor: `197-EXECUTOR-RULES.md`.

Plans:

- [x] 197-01-PLAN.md — API: migraciones 0285 (fuente AURA `extra_block` = 5) y 0286 (`extra_blocks_completed`) + schema + AuraSourceType
- [x] 197-02-PLAN.md — API: gates de tenancy de la tabla nueva (gym-owned strict `free-blocks`, conteos 104/109, limpieza de fixtures)
- [x] 197-03-PLAN.md — API: `session-view`/`session-response` fuera de sessions/routes + grupos de zona puros en muscle-zones (D-10)
- [x] 197-04-PLAN.md — API: `zones`/`groups` por bloque en /weekly y /daily + fixtures de la canasta
- [x] 197-05-PLAN.md — API (TDD): ranking puro de la canasta (dedupe, orden, "ya lo trabajaste hoy", página) + weekDayToDate
- [x] 197-06-PLAN.md — API: FreeBlocksService (subnivel, ≤ hoy en tz de la sede, sin GP, roles, contexto de hoy, AURA disponible)
- [x] 197-07-PLAN.md — API: GET /sessions/free-blocks y /free-blocks/:blockId + manifiesto 475 + integración de la canasta
- [x] 197-08-PLAN.md — API: POST /sessions/free-blocks/complete con AURA del día (≥10', primero del día, extra_block_day) + manifiesto 476 + tests
- [x] 197-09-PLAN.md — API: invariante de contadores (D-13) + aislamiento de tenant de las 3 rutas
- [x] 197-10-PLAN.md — App: tokens/mixins del rework + figura anatómica compartida (copia única con cmp, chunk propio, D-07)
- [x] 197-11-PLAN.md — App: utilidades puras (formato D-11, CTA de Semana, rótulos de semana, sugerencia de Libre) + tests
- [x] 197-12-PLAN.md — App: Semana A (useTrainingWeek, rótulo y flechas, tira de días, título + CTA) + DayPlayer abre otras semanas
- [x] 197-13-PLAN.md — App: Semana B (chips apilados, figura con Nucleus por defecto, lista de ejercicios)
- [x] 197-14-PLAN.md — App: tipos, store de la canasta y cierre del bloque libre
- [x] 197-15-PLAN.md — App: player en modo libre (neutraliza NUCLEUS/DEUTEROS, último bloque, barrita dorada, sin ajustes)
- [x] 197-16-PLAN.md — App: pantallas del bloque libre (inicio, celebración, resumen con "Seguir entrenando")
- [x] 197-17-PLAN.md — App: ruta /training/libre/:blockId y FreeBlockPlayer (Session sintética XB, guardado y AURA)
- [x] 197-18-PLAN.md — App: tab Libre (aviso de AURA, sugerencia, figura tocable, chips, lista de 20 en 20, vacío)
- [x] 197-19-PLAN.md — App: Entrenar en 4 tabs "puertas" + Próximamente + ?tab=libre + vidriera sin plan; fin del carrusel viejo
- [x] 197-20-PLAN.md — App: contraste D-16 en player (sesión completa incluida) y Guía
- [x] 197-21-PLAN.md — App: link "Probá el modo Libre" en la card de hoy de Mi Templo (D-17)
- [x] 197-22-PLAN.md — Verificación visual medida (capturas 360/390/412, contraste, viewport, desborde) — checkpoint de build
- [ ] 197-23-PLAN.md — UAT guiado de Franco en staging (checkpoint)

### Phase 198: AURA configurable por fuente (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN ESPERA, sin planificar (falta discuss-phase y `198-CONTEXT.md`).

**Goal**: El owner define desde el admin cuánta AURA da cada fuente, sin deploy
**Depends on**: Phase 197 (fuente nueva "bloque extra")
**Requirements**: pedido de Franco 2026-10-13 ("tenemos mucho que progresar"); hoy `aura_config` es una tabla global sin tenant y sin UI (`settings/routes.ts` ~287). A formalizar en `198-CONTEXT.md` con discuss-phase (incluye decidir si pasa a ser por gimnasio)
**Success Criteria** (what must be TRUE):

1. En Configuración general hay un apartado AURA que lista cada fuente (asistencia, sesión completa, bloque extra, rachas, etc.) con su valor actual
2. El owner cambia un valor y las nuevas acreditaciones usan el valor nuevo; lo ya acreditado no cambia
3. Los cambios quedan auditados (quién, cuándo, valor anterior y nuevo) y solo roles autorizados pueden editarlos

**Plans**: TBD (discuss-phase pendiente)

### Phase 199: Rediseño de Mi Templo + patrocinadores (FUERA de v6.1 — se shippea con Novedades)

**Estado (2026-10-28)**: EN MASTER/PROD (`e2520b47a`, 2026-10-16, migs 0275+0279, app 1.8.3). Planes 01-20 ejecutados; el 21 es el checkpoint de UAT (`199-UAT.md`, `status: partial`). La carpeta tiene 31 PLAN: del 22 en adelante se agregaron durante la ejecución/UAT.

**Goal**: Mi Templo deja de apilar ~12 cards con el mismo peso: en 3 segundos el socio sabe qué le toca hoy y tiene a un toque la acción de este momento. Todos los textos pasan contraste WCAG 2.2 sobre el fondo real, la foto de fondo deja de velar las cards en toda la app, y se suma un carrusel de patrocinadores (de la plataforma) que se carga desde el admin de Partners.
**Depends on**: Novedades (`feat/novedades-mi-templo`, en staging, sin master). Rama `feat/199-mi-templo-rediseno` desde `feat/novedades-mi-templo` (`de257ec70`), worktree `~/projects/et-199-mi-templo`. Sube a staging junto con Novedades y van juntas a master.
**Requirements**: D-01..D-26 (decisiones de `199-CONTEXT.md`)
**Success Criteria** (what must be TRUE):

1. 100 % de los textos de Mi Templo pasan WCAG 2.2 (4.5:1 texto, 3:1 grande/UI) medidos sobre el fondo real, en las 7 variantes de captura
2. La card de hoy entra en el primer viewport de 390×844 en todas las variantes; sin overflow horizontal a 360/390/412
3. El botón QR flotante solo aparece en la ventana ±20 min del turno reservado (misma ventana que el server), extendido con "Marcar asistencia", y desaparece al marcar
4. La card de hoy muestra la ruta del día y el turno real del socio (o "Reservá"); sin plan muestra "Arrancá tu plan" o "Renová tu plan" según si tuvo plan antes
5. La foto de fondo se pinta detrás de las cards en toda la app (capturas antes/después de Mi Templo, Entrenar, Reservas, Planes, Guía y Perfil)
6. El staff de El Templo crea, ordena, activa y programa patrocinadores desde Partners con vista previa; el socio los ve en Mi Templo filtrados por país, abre el detalle y canjea con código o carnet (canje solo con plan activo); vistas/taps/canjes medidos por marca
7. vue-tsc sin errores nuevos (baseline app 18 / admin 21), API tsc 0, lint:tenant limpio, tests nuevos de integración verdes en CI

**Reglas duras de la fase:**

- **Sin bump de versión** (Novedades ya trae 1.8.3).
- **Migraciones desde 0279** (la 196, sin pushear, llega a 0278; la que shippee segunda renumera). Sin `;` en comentarios SQL.
- Tabla de patrocinadores = **de plataforma** (no gym-owned); tabla de métricas = gym-owned (5 conteos de tenancy). Rutas nuevas → 3 gates de tenancy.
- `@fontsource/nunito-sans` aprobada por Franco (única dependencia nueva).
- Tests locales: NO correr vitest local (CI); typecheck y lint sí, tras cada plan.

**Plans**: 21 plans, secuenciales (worktree compartido, una wave por plan)

- [x] 199-01-PLAN.md — DB: migración 0279 + schema sponsor_brands (plataforma) / sponsor_views (gym-owned) + gates de tenancy 103/5/108 (wave 1)
- [x] 199-02-PLAN.md — API: contratos (guard solo El Templo, contraste WCAG, límite en system_settings) + SponsorsService (wave 2)
- [x] 199-03-PLAN.md — API: rutas admin/socio de patrocinadores + logo en R2 + manifiesto (463 -> 472) (wave 3)
- [x] 199-04-PLAN.md — API: tests de integración de patrocinadores (roles, límite, canje con plan, eventos, aislamiento) (wave 4)
- [x] 199-05-PLAN.md — API: GET /me/plan-status (nunca tuvo vs venció) + test + ISO-03 (71 -> 72) + manifiesto (473) (wave 5)
- [x] 199-06-PLAN.md — API: my-bookings con sede/zona/asistencia + branchTimezone en /auth/me + tests (wave 6)
- [x] 199-07-PLAN.md — API+App: avisos pop-up como primera novedad (una sola fuente, D-13) (wave 7)
- [x] 199-08-PLAN.md — Admin: cliente de patrocinadores, contraste y subida de imagen genérica (wave 8)
- [x] 199-09-PLAN.md — Admin: editor de patrocinadores con contraste en vivo y vista previa de card y hoja (wave 9)
- [x] 199-10-PLAN.md — Admin: pestaña Patrocinadores en Partners (orden, límite, métricas) + atajo desde el partner (wave 10)
- [x] 199-11-PLAN.md — App: Nunito Sans + Cinzel, foto de fondo detrás en toda la app, saludo/tab bar sólidos (wave 11)
- [x] 199-12-PLAN.md — App: turno de hoy (store) + FAB QR solo en la ventana ±20 min, extendido (wave 12)
- [x] 199-13-PLAN.md — App: frases activas del TV + frase del día clara palabra por palabra (wave 13)
- [x] 199-14-PLAN.md — App: lógica pura de la card de hoy por gate + estado de plan (wave 14)
- [x] 199-15-PLAN.md — App: TodayCard A' cableada en Mi Templo con zona de la sede (wave 15)
- [x] 199-16-PLAN.md — App: registro del día compacto + Tu semana sin RPE + evaluación con gate (wave 16)
- [x] 199-17-PLAN.md — App: Para vos claro sin dots + Proponer una mejora en Perfil (wave 17)
- [x] 199-18-PLAN.md — App: store y carrusel de patrocinadores (wave 18)
- [x] 199-19-PLAN.md — App: hoja de beneficio + carnet en vivo (canje solo con plan) (wave 19)
- [x] 199-20-PLAN.md — App: pila final de D-02 + borrado de cards reemplazadas (wave 20)
- [ ] 199-21-PLAN.md — Capturas después + contraste/fold + UAT humano (checkpoint) (wave 21)

### Phase 201: Conquer v2 (de cero, simple)

**Estado (2026-10-28)**: EN MASTER/PROD vía `release/conquer-master` (`15097c9b1`, 2026-10-27, migs 0290-0294), con la tab de Conquer OCULTA (`ENTRENAR_TABS_ENABLED=false`). Reemplaza a la 196 (archivada). Los checkboxes de planes no se mantuvieron al día: 34 SUMMARY en `.planning/phases/201-conquer/`. Pendiente: UAT del profe (`201-UAT.md`).

**Goal**: Modo Conquer simple según la síntesis de Nacho del 2026-10-21. El coach activa al alumno eligiendo nivel y días. El alumno carga un número por escalón y la app calcula objetivos y cuándo subir. El coach trabaja por excepción con alertas.
**Depends on**: Phase 197 (tabs de Entrenar, en staging); de cero, la rama 196 queda guardada como cantera
**Requirements**: `.planning/phases/201-conquer/ref/conquer-desarrollo-sintesis.md` + decisiones en `201-CONTEXT.md`. Los criterios de éxito son el §12 de la síntesis.
**Plans**: 35 plans (ejecución secuencial en un solo worktree, una ola por plan; ejecutor sonnet; tests en CI). 201-25..35: hallazgos del UAT local. Los pedidos del UAT en staging (D-25..D-29) pasaron a la Phase 202.

Plans:

- [ ] 201-01-PLAN.md — Schema y DDL de las 10 tablas (0290/0291) + gates de tenancy
- [ ] 201-02-PLAN.md — Semilla del catálogo (0292) + fixture del oráculo
- [ ] 201-03-PLAN.md — Motor puro (§4) + test diferencial contra el oráculo
- [ ] 201-04-PLAN.md — Reglas puras: calendario (D-16), caída, recortes, nivel, encendido muscular
- [ ] 201-05-PLAN.md — Permisos (D-08), settings, carga del catálogo, estado y pedidos de desbloqueo (D-12)
- [ ] 201-06-PLAN.md — Alta del alumno por nivel y días + edición
- [ ] 201-07-PLAN.md — API de Hoy, guardado de la sesión, cambio de escalón, home
- [ ] 201-08-PLAN.md — Progreso, Subir, calibración, base de alertas
- [ ] 201-09-PLAN.md — Alertas (con reapertura), alertas derivadas, tablero
- [ ] 201-10-PLAN.md — Combos de Toro y Sábado (opening opcional)
- [ ] 201-11-PLAN.md — Recortes, paso de nivel, ficha del alumno
- [ ] 201-12-PLAN.md — Control físico con fotos privadas, día 0 (regla de contenido), env vars
- [ ] 201-13-PLAN.md — Permiso de publicación, fotos en el admin, galería
- [ ] 201-14-PLAN.md — API de edición de catálogo y ajustes (D-14)
- [ ] 201-15-PLAN.md — Tabs de Entrenar Semana + Conquer, D-17, destino `conquer` del pop-up
- [ ] 201-16-PLAN.md — App: capa de datos + submarca (tokens, letras, componentes, portada)
- [ ] 201-17-PLAN.md — App: ConquerTab, Bloqueado, Inicio, Niveles
- [ ] 201-18-PLAN.md — App: pantalla Hoy
- [ ] 201-19-PLAN.md — App: Progreso y Sábado
- [ ] 201-20-PLAN.md — App: control físico y Evolución
- [ ] 201-21-PLAN.md — Admin: pedidos, alta, tablero
- [ ] 201-22-PLAN.md — Admin: ficha del alumno y galería
- [ ] 201-23-PLAN.md — Admin: catálogo y ajustes
- [ ] 201-24-PLAN.md — E2E del recorrido + UAT + checkpoint humano (Franco + Nacho)
- [ ] 201-25-PLAN.md — Catálogo del anexo de Nacho, parte datos (0293)
- [ ] 201-26-PLAN.md — Catálogo del anexo: reglas, modos, textos y alertas
- [ ] 201-27-PLAN.md — Guía "¿Cómo funciona?": dato (0294), ruta y contenido
- [ ] 201-28-PLAN.md — Estética variante B del sketch 022: base visual
- [ ] 201-29-PLAN.md — Guía: pantalla, ruta y disparo después del día 0
- [ ] 201-30-PLAN.md — Inicio y camino de niveles con la variante B
- [ ] 201-31-PLAN.md — Hoy, hoja de guardado y Sábado con la variante B
- [ ] 201-32-PLAN.md — Progreso con la variante B
- [ ] 201-33-PLAN.md — Control físico y Evolución con la variante B
- [ ] 201-34-PLAN.md — Fuera el cielo; UAT y CONTEXT al día (D-23, D-24)
- [ ] 201-35-PLAN.md — Barrido final y prueba visual de Franco (checkpoint)

## Progress

**Execution Order (milestone v6.1):** 181 → 182 → 183 → 184 → 185 → 186 → 187 → 188 → 188.1 → 189 → 190 → 191 → 192 → 192.1 → 192.2 → 192.3. Las fases fuera del milestone (193-204) se ejecutaron en paralelo y shippean por su cuenta (staging-first). Estado real al 2026-10-28 en la tabla de abajo.

(182-183 pueden solaparse conceptualmente con 184-186: la capa de plataforma no depende del diseño del catálogo salvo el default de módulos de PLAT-03.)

| Phase                         | Milestone | Plans Complete               | Status                                                   | Completed  |
| ----------------------------- | --------- | ---------------------------- | -------------------------------------------------------- | ---------- |
| 181. Diseño del módulo        | v6.1      | 6/6                          | Complete (en master)                                     | -          |
| 182. Rol plataforma + wizard  | v6.1      | ejecutada                    | En el tren, SIN PUSH                                     | -          |
| 183. Panel de tenants         | v6.1      | ejecutada                    | En el tren, SIN PUSH                                     | -          |
| 184. Catálogo modelo + taxos  | v6.1      | ejecutada                    | En el tren, UAT pendiente                                | -          |
| 185. Catálogo ciclo de vida   | v6.1      | ejecutada                    | En el tren, UAT pendiente                                | -          |
| 186. Carga inicial catálogo   | v6.1      | ejecutada                    | En el tren, SIN PUSH                                     | -          |
| 187. Plantillas de rutina     | v6.1      | ejecutada                    | En el tren, UAT pendiente                                | -          |
| 188. Asignación de rutinas    | v6.1      | ejecutada                    | En el tren, UAT pendiente                                | -          |
| 188.1 Chasis de Kaia          | v6.1      | 15/15                        | En el tren, UAT pendiente                                | -          |
| 189. Ejecución y registro     | v6.1      | 15/15                        | En el tren, UAT 1-7 pendiente                            | -          |
| 190. Valoración y evolución   | v6.1      | 12/12                        | En el tren, UAT pendiente                                | -          |
| 191. Panel del profesor       | v6.1      | 14/14                        | En el tren, UAT pendiente                                | -          |
| 192. Onboarding tenant 2      | v6.1      | en curso                     | En el tren, UAT guiado 192-13 en curso                   | -          |
| 192.1 Asistencia gimnasios    | v6.1      | 11/11                        | En el tren, UAT pendiente                                | -          |
| 192.2 Clases gimnasios        | v6.1      | 19/19                        | En el tren, UAT pendiente                                | -          |
| 192.3 Workout Engine          | v6.1      | 19/19                        | Rama aparte, por integrar al tren                        | -          |
| 193. Comunicaciones           | fuera     | 16/17                        | EN MASTER (UAT pendiente)                                | -          |
| 194. Invitaciones             | fuera     | completa                     | EN MASTER (UAT pendiente)                                | 2026-10-07 |
| 195. Web SEO + atribución     | fuera     | 14/14                        | EN STAGING, no en master (human_needed)                  | -          |
| 196. Personalizados Online    | fuera     | 47 planes (13 en esta lista) | ARCHIVADA (reemplazada por 201)                          | -          |
| 197. Entrenar en tabs + Libre | fuera     | 22/23                        | EN MASTER (tabs/Libre/Desafíos ocultos)                  | 2026-10-21 |
| 198. AURA configurable        | fuera     | 0/TBD                        | En espera, sin planificar                                | -          |
| 199. Rediseño Mi Templo       | fuera     | 20/21                        | EN MASTER (UAT parcial)                                  | 2026-10-16 |
| 200. Anatomía funcional       | fuera     | 23/23                        | EN MASTER                                                | 2026-10-22 |
| 201. Conquer v2               | fuera     | 34/35                        | EN MASTER (tab oculta)                                   | 2026-10-27 |
| 202. Conquer tutoriales       | fuera     | 15/15                        | EN MASTER                                                | 2026-10-27 |
| 203. Carga sin parpadeos      | fuera     | 16/17 (02 cancelado)         | En master                                                | 2026-10-28 |
| 204. Usuarios Wellhub         | fuera     | 16/16                        | EN MASTER                                                | 2026-10-27 |
| 205. Oficina                  | fuera     | 5/5                          | Código en `feat/oficina`, SIN PUSH (CI + UAT pendientes) | -          |

## Coverage

**v1 requirements:** 37 mapeados / 37 totales ✓ — sin huérfanos, sin duplicados.

| Categoría | Requirements                                                     | Fase(s)         |
| --------- | ---------------------------------------------------------------- | --------------- |
| DIS       | DIS-01, DIS-02                                                   | 181             |
| PLAT      | PLAT-01, PLAT-02, PLAT-03 / PLAT-04, PLAT-05                     | 182 / 183       |
| CAT       | CAT-01, CAT-02, CAT-06 / CAT-03, CAT-04, CAT-05, CAT-07 / CAT-08 | 184 / 185 / 186 |
| RUT       | RUT-01, RUT-02, RUT-08 / RUT-03..RUT-07                          | 187 / 188       |
| REG       | REG-01..REG-04 / REG-05                                          | 189 / 190       |
| VAL       | VAL-01, VAL-02                                                   | 190             |
| EVO       | EVO-01, EVO-02, EVO-03                                           | 190             |
| PROF      | PROF-01, PROF-02, PROF-03                                        | 191             |
| ONB       | ONB-01                                                           | 192             |

> **Nota de conteo:** REQUIREMENTS.md declaraba "34 total" en su bloque de coverage; el conteo real de REQ-IDs v1 es **37**. Corregido en REQUIREMENTS.md al crear este roadmap.

---

_Roadmap v6.1 creado 2026-08-27. Fases 181-192. Migraciones reservan desde 0216._

### Phase 202: Conquer — tutoriales y correcciones con video

**Estado (2026-10-28)**: EN MASTER/PROD junto con la 201 (migs 0298/0299; bucket privado `el-templo-privado`). 15/15 SUMMARY. Pendiente: UAT y build de tiendas cuando se defina el Player.

**Goal**: Pedidos del profe probando la 201 en staging. Tutoriales: un video por ejercicio y por combo que sube el coach y el alumno ve con "Ver cómo se hace". Correcciones: el alumno manda un video de 30 s como máximo, el coach responde con texto y/o video y puede borrar el del alumno. Videos de alumnos en el bucket R2 privado con vencimiento a los 60 días.
**Depends on**: Phase 201 (Conquer v2, en staging)
**Requirements**: D-25..D-29 de `.planning/phases/201-conquer/201-CONTEXT.md`; decisiones DA-37..DA-52 en `202-01-PLAN.md`. Retomar desde `202-HANDOFF.md`.
**Plans**: 15 plans (planificados 2026-10-23 como 201-36..50 y renumerados; ejecución secuencial en el worktree de la 201, ejecutor sonnet, tests en CI)

Plans:

- [ ] 202-01-PLAN.md — Tablas de correcciones y tutoriales (0298/0299) + tenancy
- [ ] 202-02-PLAN.md — Reglas de video y almacenamiento privado para videos
- [ ] 202-03-PLAN.md — API alumno: objetivos, URL de subida y alta de la corrección
- [ ] 202-04-PLAN.md — API alumno: ver videos, respuestas vistas y contador en el estado
- [ ] 202-05-PLAN.md — API coach: bandeja, contador, videos y borrar el del alumno
- [ ] 202-06-PLAN.md — API coach: respuesta con texto y/o video
- [ ] 202-07-PLAN.md — API tutoriales (bucket público, admin + alumno)
- [ ] 202-08-PLAN.md — Admin: tutoriales en Catálogo y Ajustes de combos
- [ ] 202-09-PLAN.md — Admin: bandeja de correcciones, contador del menú y borrado
- [ ] 202-10-PLAN.md — Admin: respuesta del coach
- [ ] 202-11-PLAN.md — App: datos, store y validación del video (puros con test)
- [ ] 202-12-PLAN.md — App: "Ver cómo se hace" en Hoy, Progreso y combos
- [ ] 202-13-PLAN.md — App: pantalla de correcciones y contador en Inicio
- [ ] 202-14-PLAN.md — App: mandar un video (grabar/galería) + permiso de micrófono iOS
- [ ] 202-15-PLAN.md — Barrido final y UAT (infra R2, casos D-25..D-29)

### Phase 200: Anatomía funcional — profes, Guía y Entrenar (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN MASTER/PROD (`df84f9392`, 2026-10-22, migs 0287/0288), 23/23. Guía y Tu cuerpo PRENDIDOS en prod por decisión de Franco. Pendiente: builds de tienda 1.8.5, UAT, kinesiólogo.

**Goal**: Profes y socios entienden qué trabaja cada ejercicio: un modelo de contenido único (músculo, zona del dibujo, ruta, rol, ficha) alimenta la sección Anatomía del admin, la vista Tu cuerpo de la Guía y el cuerpo tocable de Entrenar, y reemplaza a `muscle-zones.ts` como fuente de zonas
**Depends on**: fase 197 (pantalla Semana con chips + figura, `BodyFigure.vue`, zonas por bloque). Base `origin/staging` `99152a195`; sale con o después del tren de la 197
**Requirements**: `200-CONTEXT.md` (D1–D20 + P1–P4), investigación `.planning/research/anatomia-profes-2026-10-21.md`, sketches 019 (B2), 020 (síntesis), 021 (A2)
**Success Criteria** (what must be TRUE):

1. El contenido (28 músculos, 30 rutas con roles, fichas de profe y de alumno, glosario) vive en archivos versionados, validados por tests de coherencia contra `routes` y el dibujo, en estado borrador
2. TV, `/weekly`/`/daily` y la canasta pintan zonas desde el modelo nuevo; las diferencias con `muscle-zones.ts` están documentadas como correcciones
3. Admin › Anatomía (celular): cuerpo tocable → hoja con músculos y roles como frase con (i) → ficha completa de la ruta con marcas de evidencia y "Borrador · sin validar"
4. Guía en dos cards (Empezá acá + Tu cuerpo) y Tu cuerpo en tono alumno (qué hace, 3 grupos, ficha corta), detrás de `ANATOMIA_ALUMNOS_ENABLED`
5. Entrenar › Semana: tocar una zona abre la hoja con "Hoy en tu clase", marca los chips de los bloques que la trabajan y no mezcla los dos modos ni recarga la lista
6. Nombres D1 en DB/TV/app y los 5 SISSY SQ OL en SS, por migraciones 0287+

**Plans:** 23 plans (ejecución secuencial, un plan por wave)

Plans:

- [x] 200-01-PLAN.md — Contrato de tipos, 16 regiones, 28 músculos, glosario, grupos de alumno y validador
- [x] 200-02-PLAN.md — Catálogo de banderas (§3.1/§3.2) y citas del Apéndice A con validación
- [x] 200-03-PLAN.md — Relaciones de las 7 rutas PULL + ficha completa de FL
- [x] 200-04-PLAN.md — Relaciones de las 8 rutas PUSH + HR, índice RUTAS y validarRutas
- [x] 200-05-PLAN.md — Relaciones de las 14 rutas LOWER/MOVILIDAD/FLOW + ficha de PS + cobertura de las 30
- [x] 200-06-PLAN.md — Proyección ruta → zonas, hits "Hoy en tu clase" (con fallback ROM), snapshot pre-200 y diferencias aprobadas
- [x] 200-07-PLAN.md — TV, /weekly, /daily y canasta al modelo + zoneHits; adiós al mapeo anterior de zonas
- [x] 200-08-PLAN.md — Tests de integración de canasta, /weekly y TV por ruta
- [x] 200-09-PLAN.md — GET /api/admin/anatomy y GET /api/anatomy con recorte por audiencia, roles R1 y manifiesto
- [x] 200-10-PLAN.md — Migraciones 0287 (nombres D1) y 0288 (SISSY → SS) + route-labels ×3
- [x] 200-11-PLAN.md — Admin: tipos, store, figura por rol, ruta /anatomia y menú
- [x] 200-12-PLAN.md — Admin: hoja desde abajo con roles como frase e (i), profundos y escritorio
- [x] 200-13-PLAN.md — Admin: ficha de ruta a pantalla completa con marcas y glosario
- [x] 200-14-PLAN.md — App: flag ANATOMIA_ALUMNOS_ENABLED, tibialis, BodyFigure extensible, store y hoja de alumno
- [x] 200-15-PLAN.md — App: Guía en dos cards, Tu cuerpo y ficha corta
- [x] 200-16-PLAN.md — App: Semana tocable con Hoy en tu clase y modos sin mezclar
- [x] 200-17-PLAN.md — Fichas FLR, OAP, OAR, MU, TTB
- [x] 200-18-PLAN.md — Fichas MN/RP, BL, HD/ID, OAPU, PL
- [x] 200-19-PLAN.md — Fichas PLPU, HS, HSPU, PHS, HR
- [x] 200-20-PLAN.md — Fichas L, QC, SS, SU, DS
- [x] 200-21-PLAN.md — Fichas HT, NC, REVERSE HYPER, SPAGAT
- [x] 200-22-PLAN.md — Fichas BRIDGE, SIDE PCK, PIKE, AF
- [x] 200-23-PLAN.md — Cierre: coherencia estricta, barrido, UAT y firma de validación

### Phase 203: Carga sin parpadeos (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN MASTER, app 1.9.2. Ejecutada el 2026-10-28: 02 cancelado (HTTP/2 ya activo y la API ya se logueaba en access.log; nginx no se toca), 03 = `203-BASELINE.md` sobre los logs existentes, 04-16 + 7 fixes de code-review. Arranque con plan activo: 16 pedidos (base 19). UAT aprobado por uso en staging; el checklist detallado de `203-UAT.md` no se corrió. Pendiente: builds de tiendas 1.9.2 y repetir la medición del BASELINE.

**Goal**: Ninguna pantalla de la app muestra un texto, card o estado equivocado mientras llegan sus datos ("todavía no sé" nunca se dibuja como "no"), las cards no empujan el contenido al aparecer, y el arranque hace menos pedidos y los hace sin cola
**Depends on**: nada. Base `origin/master` `ab4342b27` (app 1.8.6); rebaseada el 2026-10-28 sobre `1735ef656` y planes reajustados por "Tu plan" (ver Addendum del CONTEXT). (La 202 es Conquer tutoriales, en `feat/201-conquer`.) Sale staging → master como bugfix (patch, bump fuera de la fase)
**Requirements**: `203-HALLAZGOS.md` (métricas del server 2026-10-23, inventario de pedidos BEFORE `f6a4c9ae7` vs NOW `ab4342b27`, 10 candidatos de parpadeo)
**Success Criteria** (what must be TRUE):

1. Planes: nunca muestra "No hay planes disponibles" ni los planes regulares solos antes de "Por Objetivos"; la página aparece completa y sus pedidos van en paralelo
2. Mi Templo: la card de hoy, el estado de socio virtual, las acciones secundarias y las cards de Novedades/patrocinadores/check-in/semana no muestran un estado intermedio equivocado ni empujan el contenido al llegar
3. Entrenar, Perfil y Reservas siguen la misma regla; Entrenar no queda con `/sessions/weekly` pedido con parámetros decididos antes de tiempo
4. El arranque no pide dos veces my-progress, current-program ni enrollments; el total de pedidos al abrir la app con plan activo baja respecto de los 19 actuales (18 + el plan-status de la pelotita de Planes)
5. La API sirve HTTP/2 (`deploy/nginx/api.eltemplo.org` + aplicado en el server con OK de Franco) y la app funciona igual en iOS y Android con CapacitorHttp
6. UAT en teléfono con red limitada: ninguna de las pantallas del inventario parpadea

**Plans:** 17 plans (17 olas secuenciales — worktree compartido; 01-03 infra con checkpoints de Franco, después la app)

Plans:

**Wave 1**

- [x] 203-01-PLAN.md — Script de verificación h2/h1.1 + config viva de nginx al repo + diff http2 explícito y access_log permanente sin la TV

**Wave 2** _(blocked on Wave 1 completion)_

- [x] ~~203-02-PLAN.md~~ (CANCELADO) — Aplicar nginx en staging y prod con OK de Franco, script verde en los dos, playbook apunta al log nuevo

**Wave 3** _(blocked on Wave 2 completion)_

- [x] 203-03-PLAN.md — Checkpoint de 1-2 días: línea base del access_log (203-BASELINE.md)

**Wave 4** _(blocked on Wave 3 completion)_

- [x] 203-04-PLAN.md — useUserStore dueño único del estado del socio: todo en paralelo (D-15), promesa compartida, banderas loaded/failed

**Wave 5** _(blocked on Wave 4 completion)_

- [x] 203-05-PLAN.md — my-bookings ×2 → 1 (parámetro weeks retrocompatible en la API + test) y loadedTz

**Wave 6** _(blocked on Wave 5 completion)_

- [x] 203-06-PLAN.md — Reservas multi-sede pide /weekly una sola vez (R-1)

**Wave 7** _(blocked on Wave 6 completion)_

- [x] 203-07-PLAN.md — Helpers: tope D-07, regla de slot, flag 'tuvo contenido' (D-02) precargado, CardSkeleton

**Wave 8** _(blocked on Wave 7 completion)_

- [x] 203-08-PLAN.md — Planes (con "Tu plan") aparece completa: resumen, planes y catálogo en paralelo, my-progress del store, un esqueleto por sección y sin 'No hay planes' antes de tiempo (D-04)

**Wave 9** _(blocked on Wave 8 completion)_

- [x] 203-09-PLAN.md — /sessions/weekly sin view (el server decide) + loaded + tests de API del default

**Wave 10** _(blocked on Wave 9 completion)_

- [x] 203-10-PLAN.md — Card de hoy: entradas de carga, tope y estado neutral (D-05/D-07/D-18)

**Wave 11** _(blocked on Wave 10 completion)_

- [x] 203-11-PLAN.md — Mi Templo en paralelo y sin duplicados + saludo/turnos esperan el perfil real (D-08)

**Wave 12** _(blocked on Wave 11 completion)_

- [x] 203-12-PLAN.md — Stores de Mi Templo con loaded/lastLoadOk, statsLoaded; toast de stats intacto (D-16)

**Wave 13** _(blocked on Wave 12 completion)_

- [x] 203-13-PLAN.md — Mi Templo reserva el lugar de sus cards, sin loader ni error de página (D-02/D-16)

**Wave 14** _(blocked on Wave 13 completion)_

- [x] 203-14-PLAN.md — Entrenar (TrainingIndex) y Perfil no deciden 'sin plan' antes de tiempo

**Wave 15** _(blocked on Wave 14 completion)_

- [x] 203-15-PLAN.md — CTA de Entrenar sin 'Empezar → Continuar' (C-10)

**Wave 16** _(blocked on Wave 15 completion)_

- [x] 203-16-PLAN.md — Latencia artificial y contador de pedidos solo en dev (VITE_DEV_LATENCY_MS)

**Wave 17** _(blocked on Wave 16 completion)_

- [x] 203-17-PLAN.md — Checklist 203-UAT.md + UAT de Franco con red limitada

### Phase 204: Usuarios Wellhub como tipo de usuario (fuera del milestone v6.1)

**Estado (2026-10-28)**: EN MASTER/PROD (`e74a06874`, 2026-10-27, mig 0300 va a prod ANTES que 0290-0299 de Conquer), 16/16. Pendiente: UAT en prod con Wellhub real y revisar D-22..D-28.

**Goal**: El staff distingue a quien viene por Wellhub (visitante nuevo, ex-alumno o socio activo vinculado por email) en el admin y en Horarios, las métricas separan la actividad Wellhub de la de socios, y una reserva o visita Wellhub nunca afecta el plan de un socio
**Depends on**: integración Wellhub en prod (piloto Moreno, gym 856836, master `66939bec8` 2026-10-27). Base `origin/master` `3bf682d95`
**Requirements**: inventario `204-INVENTARIO.md`; decisiones a tomar en discuss-phase
**Success Criteria** (what must be TRUE):

1. Admin: estado 'wellhub' con label, color y filtro propios (hoy badge vacío, filtro rechazado con 400, export en blanco); la etiqueta "Wellhub" sale de `gympass_id` y es permanente aunque el estado cambie
2. Ex-alumnos y socios activos vinculados por email se ven como tales + Wellhub; los ex-alumnos salen de la campaña `bajas`
3. Horarios: el roster de la clase marca las reservas/asistencias Wellhub antes y después del check-in
4. Métricas de asistencia, no-show, embudo y log de accesos separan Wellhub de socios; existe un reporte Wellhub por sede (visitas/mes, conversión Wellhub → socio)
5. Un no-show o una visita Wellhub no descuenta clases ni consume el límite diario/semanal del plan de un socio activo
6. Tests de integración cubren los tres casos (visitante nuevo, ex-alumno, socio activo)

**Plans:** 16 plans (16 olas secuenciales — ejecutores comparten worktree)

Plans:

- [x] 204-01-PLAN.md — Migración 0300 (attendance_source += wellhub_manual, tabla wellhub_conversions) + gates de tenancy
- [x] 204-02-PLAN.md — Helper wellhub-sources + fixtures de las 3 personas + fugas D-18 de asistencia (no-show, QR, límites)
- [x] 204-03-PLAN.md — Fugas D-18 de reservas (límites semanal/presupuesto/bonus, regla del día) + guards del webhook
- [x] 204-04-PLAN.md — Presente a mano Wellhub (D-19): coachCheckIn/removeCheckIn + upgrade a validada
- [x] 204-05-PLAN.md — Reservas Wellhub no cancelables por staff ni socio; ciclo del plan y baja no las tocan (D-11/D-24/D-25)
- [x] 204-06-PLAN.md — Horarios API: origen de la reserva en ambos rosters (D-10)
- [x] 204-07-PLAN.md — Members API: etiqueta Wellhub, status=wellhub, Solo Wellhub, export, buscador, bajas (D-01..D-12)
- [x] 204-08-PLAN.md — Evento de conversión Wellhub → socio en recomputeUserStatus + embudo entryOrigin wellhub (D-04/D-23/D-15)
- [x] 204-09-PLAN.md — API card Wellhub de la ficha + POST app-access (D-20/D-26) + ISO-01/ISO-03
- [x] 204-10-PLAN.md — API unir duplicado Wellhub (D-05/D-21) transaccional con auditoría + ISO-03
- [x] 204-11-PLAN.md — API reporte Wellhub por sede y mes + categoría Wellhub en log de accesos (D-16/D-14)
- [x] 204-12-PLAN.md — Admin: estado/etiqueta Wellhub, toggle Solo Wellhub, fuentes de asistencia
- [x] 204-13-PLAN.md — Admin: chip y cancelación deshabilitada en Horarios + aviso en Cobros (D-09/D-10/D-11)
- [x] 204-14-PLAN.md — Admin: card Wellhub en la ficha, Asociar al templo, Enviar acceso a la app
- [x] 204-15-PLAN.md — Admin: diálogo Unir con alumno existente (D-21)
- [x] 204-16-PLAN.md — Admin: pestaña Reportes › Wellhub + filtro Wellhub del log de accesos

### Phase 206: Tablero semanal de gerencia (fuera del milestone v6.1)

**Estado (2026-11-03)**: 10/10 planes ejecutados en `feat/tablero-semanal` (worktree `et-tablero`, base `origin/master` `17aad07d0`), mig **0319**, SIN PUSH. Revisión de código: 1 bloqueante + 2 advertencias corregidas (`8811232d7`). Tests de integración SIN CORRER (los corre CI). Pendiente: push a staging (OK de Franco), CI, UAT con gerencia, confirmar D-03/D-10/D-24/D-25/D-27/D-28. Numerada 206 porque la 205 (Oficina) vive en `feat/oficina`.

**Goal**: La gerencia ve en una sola pantalla del admin (`/tablero`), los lunes, los números clave de la semana por sede en columnas (embudo de prueba, renovaciones, caja/deuda, alumnos activos) con la semana anterior y ▲▼, en lugar de cargarlos a mano en la pestaña Tablero de la planilla
**Depends on**: nada. Reusa los cálculos existentes de Reportes › Sesiones de prueba, Reportes › Renovaciones, Caja y Deudas. Decisiones en `206-CONTEXT.md`
**Success Criteria** (what must be TRUE):

1. `/tablero` está en el menú (categoría "Gerencia") para owner/admin/gestion y es la pantalla de inicio de owner y admin (gestion sigue en `/cobros`, D-03); admin_sede ve solo la columna de su sede
2. Selector de semana (lunes a domingo, hora de Argentina): por defecto la semana en curso, con semanas anteriores
3. Columnas: una por sede argentina + Total (solo AR, en pesos) + Semana anterior + ▲▼; Barcelona aparte en euros
4. Bloques: Embudo (leads manuales, reservas, asistieron, compraron, 4 %), Renovaciones (vencimientos, renovaron, no renueva, volvió tarde, sin contactar en rojo si > 0, % renovación, vencen la semana que viene), Caja (cobrado, deuda cobrable, deuda > 10 días, incobrable) y Alumnos (activos y variación)
5. Los números coinciden con las pantallas de origen para la misma semana y sede
6. Cierre automático el domingo a la noche: las semanas pasadas quedan congeladas; los bloques Renovaciones y Embudo se congelan 4 días después (el jueves siguiente, margen de renovación tardía)
7. Los leads se cargan a mano por sede y por semana desde el mismo Tablero
8. Tests de integración cubren el armado por sede, el cierre, el margen de Renovaciones, los leads manuales, los roles y el aislamiento por tenant

**Plans:** 10 plans (secuenciales, una wave cada uno)

Plans:

- [x] 206-01-PLAN.md — Esquema: `weekly_board_snapshots` + `weekly_board_leads`, migración 0319, 5 conteos de tenancy
- [x] 206-02-PLAN.md — Calendario del Tablero (semana AR, cierres lunes/viernes, estados, ventana de leads) + moneda por país (TDD)
- [x] 206-03-PLAN.md — Fuentes por sede 1: Embudo (sede de la clase) y Renovaciones (sede del alumno) + tests de coincidencia
- [x] 206-04-PLAN.md — Fuentes por sede 2: Cobrado, Deuda y Alumnos activos por sede del alumno + tests de coincidencia
- [x] 206-05-PLAN.md — Contrato, armado puro de la matriz (Total por país, Online, %), calculadora y servicio (foto vs vivo, leads)
- [x] 206-06-PLAN.md — Rutas GET/PUT leads, manifiesto ISO-01 y tests de integración (armado, fotos, leads, roles, tenant)
- [x] 206-07-PLAN.md — Cierre automático: `closeDue` + job horario, CON-04 y tests del cierre
- [x] 206-08-PLAN.md — Admin: tipos espejo, composable y util de formato/deltas/semanas
- [x] 206-09-PLAN.md — Admin: pantalla `/tablero` (matriz por país, Online, leads editables, estados de bloque)
- [x] 206-10-PLAN.md — Admin: categoría "Gerencia" en el menú, ruta, landing owner/admin y checklist de UAT

---

### Phase 205: Oficina — central de temas de gestión (fuera del milestone v6.1)

**Estado (2026-11-03)**: código 5/5 ejecutado en `feat/oficina` (worktree `et-oficina`, base `origin/master` `9b5f64784`), SIN PUSH. Pendiente: CI (tests de integración), push a staging, UAT con gerencia.

**Goal**: La gerencia (owner, admin, gestion) tiene un solo lugar en el admin donde ver y conversar los temas de gestión del templo: temas manuales con responsable, hilo de comentarios con menciones, dormir/cerrar, y temas que el sistema abre y cierra solo (webhook Wellhub con error, jornada sin cerrar, clase de mañana sin profe).
**Depends on**: nada (módulo nuevo `office`, mig 0316). Decisiones y contrato de API en `205-CONTEXT.md`.
**Success Criteria** (what must be TRUE):

1. `/oficina` aparece en el menú (Gestión) solo para owner/admin/gestion, con badge de menciones sin leer + temas asignados con novedades
2. Se puede crear un tema (suelto o vinculado a un socio), tomarlo, asignarlo, dormirlo hasta una fecha, cerrarlo con nota y reabrirlo; todo queda en el hilo
3. Comentar con `@Nombre` deja una mención que cuenta en el badge hasta que la persona ve el tema
4. El job cada 30 min abre temas del sistema con dedupe por `source_key` y los cierra solo cuando la condición desaparece; un tema cerrado a mano no se reabre
5. La ficha del socio tiene pestaña Oficina con sus temas y alta prefijada
6. Tests de integración cubren roles, visto propio (D-07), badge (D-08), aislamiento por tenant y los 3 detectores

**Plans:** 5 plans (secuenciales, ejecutores sonnet en worktree compartido)

Plans:

- [x] 205-01-PLAN.md — Migración 0316 (4 tablas office\_\*) + schema + gates de tenancy (121→125)
- [x] 205-02-PLAN.md — Servicio y 8 rutas `/api/admin/office` + manifiesto ISO-01 + tests
- [x] 205-03-PLAN.md — Job `office-auto-topics` (3 detectores, auto-cierre, despertar dormidos) + CON-04 + tests
- [x] 205-04-PLAN.md — Admin: menú con badge, rutas, composable, página lista+detalle, compositor con menciones, diálogo
- [x] 205-05-PLAN.md — Admin: pestaña Oficina en la ficha del socio

### Phase 213: Estiramiento post-clase (fuera del milestone v6.1)

**Estado (2026-11-11)**: fase EJECUTADA 13/13 (11-11) + arreglos de la revisión de código (`213-REVIEW.md`); verificación `human_needed` (`213-VERIFICATION.md`), pendiente UAT de Franco (`213-UAT.md`) y primer CI de los tests de integración. Rama `feat/estiramiento-post-clase` (worktree `et-estiramiento`, base `origin/master` `bc231c4de`), migraciones 0340-0342, SIN PUSH. Spec con datos de producción y 16 decisiones cerradas con Franco en `213-SPEC.md`; contexto para el planificador en `213-CONTEXT.md`. Numerada 213 porque 207-212 viven en `feat/egresos-rendiciones`.

**Goal**: Después de la clase presencial, el alumno puede hacer desde Mi Templo una sesión de estiramiento de 5 a 8 minutos armada con la movilidad de la sesión de ese día, y un push lo invita y lo lleva directo al player
**Depends on**: nada. Reusa el cron de notificaciones, el patrón de `FreeBlockPlayer` y la card `TodayCard`. Decisiones en `213-CONTEXT.md`
**Success Criteria** (what must be TRUE):

1. La regla de selección es una función pura y determinística que, para las 11 sesiones de la tabla de referencia de `213-SPEC.md`, devuelve exactamente los estiramientos esperados, solo con ejercicios de `stretch_catalog`
2. Con la asistencia registrada y la clase terminada, la card de Mi Templo muestra "Estirar" como botón principal; nunca antes ni durante la clase, y nunca en días ROM
3. El player reproduce la rutina del día y, al completarla, no crea fila en `completed_sessions`, no cambia la racha ni el RPE y acredita +5 AURA una sola vez por día
4. `FreeBlockPlayer` y el player de estiramiento usan la misma abstracción, y Libre se comporta igual que antes (tests de caracterización)
5. El push "¿Estiraste?" sale a fin de clase + 60 min con tope 21:30 hora de la sede (o + 30 min según el grupo), respeta el tope de 3 en 7 días, no sale si el alumno ya empezó, y su texto se edita desde Comunicaciones
6. Tocar el push abre el player con la app cerrada, en iOS y en Android, también cuando hay que pasar por el login
7. Cada alumno queda en un grupo fijo (solo card, push +30, push +60) y `stretch_offers` guarda el embudo completo por alumno y día
8. Un gimnasio sin el módulo `templo-training` no recibe ofertas, filas ni pushes
9. Tests de integración con reloj fijo cubren los casos de `213-SPEC.md` §5.2

**Plans:** 13/13 plans executed

Plans:

- [x] 213-01-PLAN.md — node_modules por symlink + tablas `stretch_catalog`/`stretch_offers`, semilla de la lista curada y gates de tenancy
- [x] 213-02-PLAN.md — Regla pura de selección con la tabla de referencia del SPEC (TDD)
- [x] 213-03-PLAN.md — Reglas puras de grupo (crc32), momento del push con tope 21:30, ventana y tope de frecuencia (TDD)
- [x] 213-04-PLAN.md — StretchService (elegibilidad, sesión, rutina congelada) + `GET /api/sessions/stretch/today` + manifiesto + tests
- [x] 213-05-PLAN.md — Fuente AURA `stretch` + `POST /stretch/events` y `/stretch/complete` + invariantes + ISO-03
- [x] 213-06-PLAN.md — Sección curada `estirar` (API + 2 espejos) + plantilla `stretch_followup` (nace apagada) + textos del admin
- [x] 213-07-PLAN.md — Push en el tick de `notification-cron.ts` con motivos, tope, segundo gimnasio y reconciliación + tests §5.2
- [x] 213-08-PLAN.md — Tests de caracterización + `useSingleBlockPlayer` + `FreeBlockPlayer` migrado
- [x] 213-09-PLAN.md — App: tipos, `useStretchStore`, `useStretchCompletion`, Session sintética y reloj puro
- [x] 213-10-PLAN.md — Sketch del reloj (decisión documentada) + reloj elegido + `StretchPlayer` y ruta `training/estirar`
- [x] 213-11-PLAN.md — Card de Mi Templo: "Estirar" como principal + cableado y `card_seen`
- [x] 213-12-PLAN.md — Deep link del push con la app cerrada y sin sesión
- [x] 213-13-PLAN.md — Checklist de UAT + consulta de medición a 4 semanas + gates finales

### Phase 214: Comunidad: anotados en la clase y Aura visible (fuera del milestone v6.1)

**Estado (2026-11-18)**: fase EJECUTADA 32/32 en modo autónomo (pedido de Franco) + arreglos de la revisión de código (`214-REVIEW.md`: 1 alto y 3 medios corregidos, 2 aceptados). Verificación `human_needed` (`214-VERIFICATION.md`): sin gaps bloqueantes; faltan el primer CI de los tests de integración, el UAT de Franco en teléfono real (`214-UAT.md`), las consultas a producción y el segundo deploy del repaso (`deploy-2/`). Rama `feat/comunidad-anotados-aura` (worktree `et-comunidad`), migraciones 0344-0347, SIN PUSH, sin bump. Decisiones tomadas sin consultar en `214-DECISIONES-AUTONOMAS.md`. Lista para las tiendas en `.docs/TIENDAS-fase214-apple-google.md` del checkout principal.

**Goal**: El alumno ve quiénes ya están anotados en la clase, y su Aura deja de ser invisible: puntos y movimientos propios, puntos al lado de cada anotado, encabezado de Mi Templo con nombre, foto, antigüedad y Aura, y foto de perfil subida por él mismo, con los valores de Aura reacomodados antes de mostrarlos
**Depends on**: nada. Límite original "no se toca la economía de Aura", enmendado por Franco en el discuss: se cambian los montos y la escala (una clase = 5) con el historial re-valorizado, se suman 5 puntos por la foto y se apaga el descuento por Aura. Quedan FUERA los niveles de estatus y regalar Aura (fase propia, a continuación). Decisiones en `214-CONTEXT.md`
**Success Criteria** (what must be TRUE):

1. En la lista de anotados (hoja desde abajo con caras en grilla, que se abre desde el número de anotados de cada horario, sin etiquetas de profe ni Wellhub) un alumno con plan vigente ve nombre de pila, inicial del apellido, foto aprobada o iniciales y puntos de Aura de quienes tienen reserva vigente, en orden de reserva; nunca apellido completo, teléfono, sesiones de prueba, cancelados ni lista de espera
2. Quien se oculta desde Perfil cuenta en el número, aparece agrupado como "y otros N más" y deja de ver la lista de los demás; menores y alumnos de sedes fuera de Argentina arrancan ocultos
3. Cada usuario ve sus puntos de Aura y, en un detalle privado, sus últimos movimientos; nadie puede leer los de otro. El staff ve su Aura igual que un alumno
4. Los valores nuevos rigen para todas las fuentes (clase 5, onboarding 5, antigüedad 15/25/50, rachas 5/10/15/25/50, app y plan a medida 3, bloque libre 2, estirar 1, foto 5), el historial está re-valorizado y los puntos que muestra la app coinciden con la suma del ledger por usuario
5. Entrenar en la app da Aura solo si la sesión duró al menos el 80 % del tiempo propuesto y están todos los bloques, y no suma el día que el alumno asistió a clase
6. El admin ya no ofrece el descuento por Aura
7. El alumno sube su propia foto, queda pendiente hasta que el staff la aprueba desde el admin, y el staff puede quitarla; ninguna foto se rechaza por pesada
8. El encabezado de Mi Templo es un solo componente (escritorio y celular) con nombre, foto, antigüedad y puntos de Aura, sin "Hola", sin fecha y sin contador de sesiones. El selector de nivel pasa a la barra de arriba, solo dentro de Entrenar
9. Hay línea de base de 4 semanas antes de lanzar (reservas y asistencias por alumno activo por semana) y la misma medición después
10. Funciona en teléfono real, iOS incluido

**Plans:** sin planificar

### Phase 215: Regalar Aura (fuera del milestone v6.1)

**Estado (2026-11-18)**: fase PLANIFICADA y EJECUTADA 24/24 en modo autónomo (pedido de Franco) + arreglos de la revisión de código (`215-REVIEW.md`: 1 alto y 3 medios corregidos, 1 parcial, 3 pendientes de decisión de Franco). Verificación `human_needed` (`215-VERIFICATION.md`): 8/8 criterios conectados en el código, sin gaps bloqueantes; faltan el primer CI de los tests de integración, el UAT de Franco (`215-UAT.md`), ver las pantallas en un teléfono y probar la push real. Rama `feat/regalar-aura` (worktree `et-comunidad`, sale del tag `fase-214-ejecutada`), migraciones 0349-0351 (la 0348 queda reservada para el repaso de la 214), SIN PUSH, sin bump. Decisiones tomadas sin consultar en `215-DECISIONES-AUTONOMAS.md`.

**Goal**: Una persona le da Aura a otra como reconocimiento (los alumnos a un compañero de su clase, los profes a sus alumnos del día), y quien recibe se entera por push y por una bandeja de notificaciones nueva
**Depends on**: Fase 214 (Aura visible con la escala nueva, lista de anotados, visibilidad, detalle privado). Decisiones en `215-CONTEXT.md`
**Success Criteria** (what must be TRUE):

1. Después de una clase a la que asistió, el alumno puede darle 1 punto de Aura a un solo compañero que también asistió, desde Mi Templo, eligiendo un motivo de una lista, hasta el final del día siguiente
2. Un alumno no puede regalarle a la misma persona más de 2 veces por semana, ni regalarle al profe
3. El profe puede darle Aura (2 puntos, valor editable desde el admin) una vez por día a cada uno de sus alumnos de ese día, desde el panel de asistencia
4. Regalar no le descuenta Aura a quien regala, y lo recibido aparece en el detalle privado de quien recibe
5. Quien se ocultó de las listas no regala ni recibe
6. Quien recibe un regalo recibe una push y lo ve en la bandeja de notificaciones de la barra de arriba, que guarda todos los avisos que la app manda de ahora en más, con marca de sin leer
7. El staff puede anular un regalo desde el admin y el punto se descuenta
8. Los puntos mostrados siguen coincidiendo con la suma del ledger por usuario

**Plans:** 24 planes (cadena secuencial, rama `feat/regalar-aura`)

Plans:

- [ ] 215-01-PLAN.md — Tabla `aura_gifts` (mig 0349) y gates de tenancy
- [ ] 215-02-PLAN.md — Bandeja `member_notifications` (mig 0350), columnas de bandeja en la cola (mig 0351) y gates
- [ ] 215-03-PLAN.md — Reglas puras del regalo (ventana, semana, tope, montos, motivos, textos) con tests unitarios
- [ ] 215-04-PLAN.md — Aura dentro de la transacción del regalo y elegibilidad de quién da y quién recibe
- [ ] 215-05-PLAN.md — Servicio del regalo del alumno (pendientes, candidatos, dar) y errores con código
- [ ] 215-06-PLAN.md — Rutas del alumno, topes, manifiesto, guard del módulo y test de integración
- [ ] 215-07-PLAN.md — Valor del profe por gimnasio y servicio del regalo del profe
- [ ] 215-08-PLAN.md — Rutas de admin del regalo del profe y del valor, y estado en el panel de asistencia
- [ ] 215-09-PLAN.md — Anular regalos (admin y al deshacer una asistencia) con reversa exacta
- [ ] 215-10-PLAN.md — Lista de regalos y medición D-21 para el staff
- [ ] 215-11-PLAN.md — Regalos con nombre y motivo en el detalle privado de Aura
- [ ] 215-12-PLAN.md — Bandeja: reglas puras (cursor, tipo, clave anti-duplicado) y servicio de escritura idempotente
- [ ] 215-13-PLAN.md — Bandeja: enganche en la cola, sin push, Novedades, abrir la push y purga a 90 días, con test
- [ ] 215-14-PLAN.md — Rutas de la bandeja con aislamiento
- [ ] 215-15-PLAN.md — Push del regalo de punta a punta
- [ ] 215-16-PLAN.md — App: datos y textos del regalo
- [ ] 215-17-PLAN.md — App: datos y textos de la bandeja
- [ ] 215-18-PLAN.md — App: pantalla Notificaciones y avatares chicos
- [ ] 215-19-PLAN.md — App: campana en la barra y el riel, contador al día
- [ ] 215-20-PLAN.md — App: hoja Dar Aura
- [ ] 215-21-PLAN.md — App: oferta en la card de hoy y detalle de Aura desde el aviso
- [ ] 215-22-PLAN.md — Admin: regalo del profe desde el panel de asistencia
- [ ] 215-23-PLAN.md — Admin: página Regalos de Aura (valor, medición, anulación)
- [ ] 215-24-PLAN.md — Cierre: consultas, gates finales y UAT

### Phase 216: Pestaña Comunidad (fuera del milestone v6.1)

**Estado (2026-11-26)**: ABSORBIDA por la fase 221 del milestone Comunidad 2. No planificar. La idea original (novedades arriba y movimiento público de regalos de Aura) queda anotada en "Para más adelante" de `.planning/comunidad-2/REQUISITOS.md`. Texto literal en la sección Deferred de `215-CONTEXT.md`.

**Goal**: Provisorio: una pestaña Comunidad con las novedades arriba y, debajo, el movimiento de regalos de Aura ("tal persona le dio Aura a tal alumno", con la sede; "el profe Fran le dio Aura a…")
**Depends on**: Fases 214 y 215

**Plans:** sin planificar

---

_Unificado el 2026-10-28 (rescate de docs del master local): sobre el ROADMAP de origin/master se sumaron las fases 188.1, 192.1-192.3, 193, 195, 196 (archivada), 198 y 199, 203, con su estado real. Textos de fase tomados de master local (193, 199), `origin/staging` (195), `feat/203-carga-sin-parpadeos` (203), `archive/196-personalizados` (196, 198) y el tren `feat/v6.1-gimnasio` / `feat/192.3-workout-engine` (188.1, 192.x)._

---

## Milestone: Egresos y rendiciones (fases 207-212, fuera de v6.1)

Pedido de administración del 2026-11-10. Decisiones D-01..D-24 en `.planning/egresos-rendiciones/DECISIONES.md` (el §20 revoca los centavos y recorta el milestone); método y alcance en `.planning/egresos-rendiciones/MILESTONE.md`. Rama `feat/egresos-rendiciones` (worktree `et-egresos`), fases secuenciales.

### Phase 207: Centavos en el sistema de plata + sede del alumno en cada cobro

> **D-23 (2026-11-11): el cambio a centavos se revirtió en `9a342ad84`.** De esta fase queda solo la sede del alumno guardada en cada cobro (criterios 3 y 4). Los criterios 1, 2 y 5 de centavos ya no aplican. Detalle en `.planning/egresos-rendiciones/SIN-CENTAVOS-SUMMARY.md`.

**Goal**: El ledger y las cajas guardan importes con centavos exactos de punta a punta, y cada cobro guarda la sede del alumno al momento del pago
**Depends on**: nada. Decisiones en `207-CONTEXT.md`
**Success Criteria**:

1. Cobros, traslados, ajustes, retiros, arqueos y saldos aceptan y muestran centavos (hasta 2 decimales) en ARS y EUR
2. Con datos enteros, Caja, Reportes, Analíticas y Tablero dan exactamente lo mismo que antes
3. Cada cobro nuevo guarda la sede del alumno en ese momento; los históricos se completan con la sede actual; cambiar la sede de un alumno no altera los cobros pasados
4. Tablero y Reportes → Cobros usan la sede guardada en el cobro
5. Tests de integración cubren centavos, validación de 2 decimales, snapshot de sede y no-regresión

**Plans:** 12 plans (secuenciales, una wave cada uno)

Plans:

- [x] 207-01-PLAN.md — Base: migraciones 0327 (15 columnas a DECIMAL(14,2) + `member_branch_id`) y 0328 (backfill), schemas Drizzle, helper `shared/money.ts` y keyword Ajv `moneyTwoDecimals`
- [x] 207-02-PLAN.md — Ledger: `TransactionService`/`BalanceService` en centavos y schemas de las rutas de transacciones (body y respuesta)
- [x] 207-03-PLAN.md — Cajas I: saldos, saldo inicial, fondo de cambio, arqueos (gestión y cierre de jornada) y guard de efectivo
- [x] 207-04-PLAN.md — Cajas II: traslados, egresos y retiros (ajustes por conteo al centavo)
- [x] 207-05-PLAN.md — Cobros: PoS del profe y ficha del admin (monto recibido con centavos, precios enteros)
- [x] 207-06-PLAN.md — Sede del alumno: snapshot en `create()`/`correct()` y lectores (Tablero, Reportes → Cobros)
- [x] 207-07-PLAN.md — Lectores: Deudas, Alumnos, Tablero, Oficina y panel del profe sin CAST ni `integer`
- [x] 207-08-PLAN.md — Excel: formato `#,##0.00` en las 7 exportaciones del circuito de caja
- [x] 207-09-PLAN.md — Admin base: `utils/money.ts`, regla de `formatPrice` (admin + app), `MoneyInput.vue`
- [x] 207-10-PLAN.md — Admin: inputs de la PoS y la ficha (Cobros, Asignar plan, Renovar, Registrar pago)
- [x] 207-11-PLAN.md — Admin: inputs de Caja (Cerrar caja, Retiro, Traslado/Egreso, Bandeja, caja efectivo, fondo de cambio)
- [x] 207-12-PLAN.md — Cierre: auditoría de Analíticas, guard estático del contrato de plata y no-regresión con enteros + punta a punta

### Phase 208: Cuentas — USD, Tesoro, cheque, retiro con destino

**Goal**: Las cuentas reflejan dónde está la plata: cuentas en dólares, Tesoro como efectivo sin sede, cheque como medio, y los retiros de sede entran a Caja central o Tesoro
**Depends on**: 207
**Success Criteria**:

1. Se pueden crear cajas/cuentas en USD; los saldos y reportes por moneda incluyen USD
2. Se puede crear el Tesoro (efectivo sin sede, una por moneda) con saldo de apertura
3. Cheque existe como medio; hay una regla única de coherencia medio↔cuenta (efectivo solo desde efectivo/Tesoro; transferencia/débito/tarjeta/cheque solo desde banco)
4. Un retiro nuevo exige destino (Caja central o Tesoro) y se guarda como traslado: la sede baja y el destino sube; se conservan responsable, conteo y resumen; los retiros viejos no cambian
5. Central y Tesoro pueden arrancar con un arqueo de apertura del efectivo real

**Plans:** 11 plans (secuenciales, una wave cada uno)

Plans:

- [x] 208-01-PLAN.md — Base: migración 0329 (`is_treasury` + `cheque`), schemas, lista única de monedas ARS/EUR/USD y regla pura medio↔cuenta
- [x] 208-02-PLAN.md — API: cuentas en USD, alta de Tesoro (owner) con saldo de apertura, `isTreasury` en Saldos/Excel, resolver de caja por moneda
- [x] 208-03-PLAN.md — API: aplicar la regla medio↔cuenta en egresos, traslados, cobros y resolver de caja (cheque → banco)
- [x] 208-04-PLAN.md — API: arqueo de apertura de Caja central y Tesoro con helper `count-adjustment.ts`
- [x] 208-05-PLAN.md — API: lectores de retiros y anulaciones preparados para formato viejo (expense) y nuevo (cash_transfer)
- [x] 208-06-PLAN.md — API: el alta de retiro pasa a traslado con destino obligatorio + ruta de destinos posibles
- [x] 208-07-PLAN.md — Tests: adaptar withdrawals/cash-counts/centavos-traslados-retiros al alta nueva o a retiros viejos sembrados
- [x] 208-08-PLAN.md — Admin base: USD en monedas y `formatPrice` (admin + app), espejo medio↔cuenta, `cheque`, composable de Tesoro/destinos/arqueo
- [x] 208-09-PLAN.md — Admin: Cuentas y Saldos (USD, sección Caja central y Tesoro, grupo Tesoro)
- [x] 208-10-PLAN.md — Admin: Retiros con destino obligatorio, destino en historial y patas del retiro en Mov./Egresos
- [x] 208-11-PLAN.md — Cierre: no-regresión "como prod hoy", inventario con greps, gates y checklist de UAT

### Phase 209: Egresos — gasto, reparto y pagos (recortada por D-24)

**Goal**: Administración registra gastos con reparto entre sedes y Casa Matriz y uno o varios pagos desde distintas cuentas, y ve lo pagado y lo imputado por mes, en una sección propia del admin
**Depends on**: 207 (sede del alumno), 208. Decisiones en `209-CONTEXT.md`. Plata en unidades enteras (D-23)
**Success Criteria**:

1. Sección "Egresos" en Finanzas (Gastos, Por pagar, Resumen, Rubros). "Egreso" sale del diálogo de Caja
2. Gasto: concepto, beneficiario, rubro, mes de imputación, importe entero, moneda, estimado o confirmado con historial de correcciones, links de comprobante, observaciones
3. Reparto directo, en partes iguales entre las sedes del país o por montos. Suma exacta. Casa Matriz como destino
4. Pagos parciales desde varias cuentas, con fecha, medio y tipo de cambio cargado a mano cuando hace falta. Estado pendiente, parcial o pagado y saldo pendiente. Cada pago baja el saldo de su cuenta
5. Resumen por sede: pagado en el mes, costo del mes (incluye estimados y pendientes) y pendiente, con detalle por rubro y concepto y export Excel
6. Permisos: operan owner, admin y gestion. Anulan y administran rubros owner y admin

Fuera de alcance por D-24: tipo de cambio por API, repartos guardados, reparto por porcentajes, cerrar mes, importar planilla.

**Plans:** 17 plans (secuenciales, una wave cada uno)

Plans:

- [x] 209-01-PLAN.md — Base: migración 0331 (3 tablas de gastos, repartos y pagos), schema, los 5 conteos de tenancy, roles de Egresos y acciones de audit
- [x] 209-02-PLAN.md — Contratos (`expense-types.ts`), cálculo puro con test (reparto, estado, tipo de cambio, prorrateos) y helper de sedes operativas
- [x] 209-03-PLAN.md — Service: alta de gasto con reparto, idempotencia y auditoría + detalle con estado e historial
- [x] 209-04-PLAN.md — Service: edición con motivo e historial, anulación de gasto y listado con filtros
- [x] 209-05-PLAN.md — Service: registrar pago (validaciones, tipo de cambio, fila del ledger, idempotencia) y cuentas para pagar sin saldos
- [x] 209-06-PLAN.md — Service: anular pago, guarda de Caja sobre pagos, débito automático saliente y reglas con pagos
- [x] 209-07-PLAN.md — API: 6 rutas de gasto con permisos, país, ISO-01 y batería ISO-03 de Egresos
- [x] 209-08-PLAN.md — API: rutas de registrar y anular pago, ISO-01/ISO-03 y pruebas de roles (gestion paga sin ver saldos)
- [x] 209-09-PLAN.md — Service del Resumen: pagado en el mes, costo del mes y pendiente por destino, con detalle por rubro
- [x] 209-10-PLAN.md — API: rutas del Resumen, detalle y export a Excel, ISO-01/ISO-03
- [x] 209-11-PLAN.md — Admin base: tipos, cálculo puro con test, composable `useExpensesApi`, página Egresos, menú y ruta
- [x] 209-12-PLAN.md — Admin: Rubros se muda a Egresos y "Egreso" sale del diálogo de Caja con acceso a Nuevo gasto
- [x] 209-13-PLAN.md — Admin: pestaña Gastos (filtros, alta y edición con editor de reparto)
- [x] 209-14-PLAN.md — Admin: pestaña Por pagar y diálogo para registrar pagos
- [x] 209-15-PLAN.md — Admin: detalle del gasto con pagos, historial y anulaciones
- [x] 209-16-PLAN.md — Admin: pestaña Resumen con detalle por rubro y export a Excel
- [x] 209-17-PLAN.md — Cierre: identidades del Resumen y casos del brief, no-regresión, inventario con greps y checklist de UAT

### Phase 209.1: Saldo de apertura de los bancos (D-24, punto 5)

**Goal**: El día que arranca Egresos, el dueño deja cada cuenta bancaria en el saldo real del banco con un ajuste trazable, igual que el arqueo de apertura de Caja central y Tesoro
**Depends on**: 209. Decisiones en `209.1-CONTEXT.md`. Sin migración
**Success Criteria**:

1. Caja → Cuentas: acción "Saldo de apertura" en cada banco activo (solo owner), con el saldo de la app y la diferencia antes de confirmar
2. Confirmar deja el saldo exacto con un ajuste interno y rastro en audit, sin tocar historial ni corte
3. Los cobros no cambian (Resumen de cobros, Tablero, Reportes)

**Plans:** 3 plans (secuenciales)

Plans:

- [x] 209.1-01-PLAN.md — API: el arqueo de apertura acepta cuentas banco (saldo según el banco, fecha del país, audit `bank_opening_balance`) + test de saldo exacto, permisos e ingresos intactos
- [x] 209.1-02-PLAN.md — Admin: botón "Saldo de apertura" por banco activo (owner) y `ArqueoAperturaDialog` con modo banco
- [x] 209.1-03-PLAN.md — Cierre: inventario con greps, no-regresión, gates y SUMMARY para Franco con checklist y paso operativo del día de arranque

### Phase 210: Caja — extracto por cuenta, por conciliar y cambio de moneda — EN ESPERA (D-24)

**Estado**: en espera, no planificar. Sin cuentas en USD y con 0 traslados históricos el cambio de moneda no tiene uso, y el extracto no sirve mientras los bancos no tengan saldo real.

**Goal**: Cada cuenta se puede conciliar contra el efectivo o el extracto bancario, y los cambios de moneda quedan registrados con su comisión
**Depends on**: 209
**Success Criteria**:

1. Extracto por cuenta y período: apertura, cobros, pagos, traslados recibidos/enviados, ajustes, saldo final, con drill-down a cada movimiento y quién lo registró/corrigió y por qué
2. "Cobros por conciliar" visible en el extracto y el Resumen, con acceso a la bandeja
3. Cambio de moneda: entregado, recibido, comisión (gasto automático "Gastos bancarios" a Casa Matriz), cotización real a la vista

### Phase 211: Resultado por sede y consolidado (informe chico, D-24)

**Goal**: Owner/admin leen, por mes, el resultado y margen de cada sede y el consolidado argentino
**Depends on**: 209
**Success Criteria**:

1. Por sede: cobros a sus alumnos (sede guardada en el cobro), costos asignados por rubro, resultado, margen ("sin base de cálculo" si no hubo cobros)
2. Casa Matriz con sus costos; consolidado AR descuenta Casa Matriz una vez; Barcelona aparte en EUR
3. Solo owner/admin
4. Excel con los mismos números (D-24: la rendición se sigue armando en planilla a partir de este informe)

Decisiones de implementación en `211-CONTEXT.md` (2026-11-13).

**Plans:** 6 plans (secuenciales, una wave cada uno)

Plans:

- [x] 211-01-PLAN.md — Contratos del Resultado, cálculo puro con test unitario (columnas, consolidado, margen, monedas) y lector nuevo de cobros a alumnos por sede en `TransactionService` (solo agregados) con su test
- [x] 211-02-PLAN.md — API: `ExpenseResultService` sobre `computeMonth`, Excel de una hoja, `EXPENSES_RESULT_ROLES`, schemas, rutas `/expense-records/result` y `/result/export`, manifiesto ISO-01 (+2)
- [x] 211-03-PLAN.md — Tests de la API: ISO-03 (+2 casos con control positivo) y escenario HTTP con literales (qué cobro cuenta, sede, moneda, identidades contra el Resumen y los cobros, Excel = JSON, roles, 400)
- [x] 211-04-PLAN.md — Admin: tipos, llamadas del composable, helpers puros con test (margen, etiquetas, aviso de otra moneda) y textos de incompletos y moneda compartidos con Resumen
- [x] 211-05-PLAN.md — Admin: `ResultadoTab.vue` (matriz, avisos, detalle por columna, Excel) y pestaña "Resultado" solo para owner y admin
- [x] 211-06-PLAN.md — Cierre: no-regresión (208, Resumen, identidades, Tablero, tenancy), inventario con greps, gates y SUMMARY con checklist de prueba manual para Franco

### Phase 212: Rendiciones a inversores — EN ESPERA (D-24)

**Estado**: en espera, no planificar. Son 2 sedes, el criterio de Alberti sigue en revisión y todavía no hay un mes de gastos cargado.

**Goal**: Administración prepara, compara, aprueba y emite la rendición mensual de cada sede con inversores, y registra sus pagos
**Depends on**: 211
**Success Criteria**:

1. Acuerdo por sede con vigencia: participación, beneficiarios, impuestos pactados con fórmula de piezas fijas
2. Borrador mensual con inclusión/exclusión de cada gasto con motivo y variantes comparables
3. Aprobar congela los números (snapshot) y genera la versión breve en PDF
4. Pagos al inversor vinculados a la rendición que cancelan, fuera de la base de la siguiente
5. Solo owner/admin

---

## Milestone: Comunidad 2 (fases 218-222, 219.1 y 220.1, fuera de v6.1)

Sale de la reunión del 2026-11-25 y de la sesión de decisiones con Franco del 2026-11-26. Decisiones D-01..D-15 en `.planning/comunidad-2/DECISIONES.md` (los nombres que ve el alumno están en D-15: Ágora, Olimpo, Encuentros, Oráculo); método, alcance y datos de partida en `.planning/comunidad-2/MILESTONE.md`; requisitos en `.planning/comunidad-2/REQUISITOS.md`. Rama `feat/comunidad-2` (worktree `et-comunidad-2`), fases secuenciales. Las fases 218 a 221 (con la 219.1) salen juntas a tiendas.

### Phase 218: Cimientos — visibilidad por partes y Aura de profes

**Goal**: Cada alumno decide en qué registros de comunidad aparece sin dejar de sumar Aura, y gerencia ve cuándo un profe regala mucha Aura
**Depends on**: nada. Parte de lo construido en las fases 214 y 215
**Requirements**: VIS-01, VIS-02, VIS-03, VIS-04, PROF-01, PROF-02, PROF-03
**Success Criteria**:

1. Desde el Perfil, un alumno se oculta de todo con un interruptor, o solo de la lista de anotados o solo del Olimpo
2. Un alumno oculto sigue recibiendo Aura por sus clases y la ve en su detalle
3. Los alumnos de España y los menores de 18 siguen ocultos por defecto, y nadie que ya eligió cambia de estado con la migración
4. Al intentar el cuarto regalo de Aura de una sesión, el profe ve un aviso y puede regalar igual; gerencia lo ve marcado en Comunidad (admin)
5. Asignar un plan enviando el descuento por Aura viejo es rechazado por el servidor

**Plans:** 15/15 planes ejecutados el 2026-11-26 (`218-01-PLAN.md` a `218-15-PLAN.md`), sin push. Verificación 15/15 por lectura (`218-VERIFICATION.md`, estado `human_needed`). Pendiente: CI de los tests de integración, UAT (`218-UAT.md`) y revisar `218-DECISIONES-PLANIFICADOR.md`

### Phase 219: Encuentros

**Goal**: El Templo puede publicar encuentros propios (los eventos, con el nombre de D-15), los alumnos se anotan y ven quiénes van, y el próximo encuentro aparece en Mi Templo
**Depends on**: Fase 218 (la lista de quiénes van usa la visibilidad)
**Requirements**: EVT-01, EVT-02, EVT-03, EVT-04, EVT-05, EVT-06
**Success Criteria**:

1. Gerencia crea un encuentro de una sola fecha un domingo, y otro que se repite, sin armar un horario semanal ni cortarlo a mano
2. Un alumno se anota con "Asisto", ve quiénes van y puede darse de baja
3. Al anotarse el alumno recibe el Aura fijada para ese encuentro, y la pierde si se da de baja. Un encuentro marcado como reservable lleva a Reservas, donde la asistencia y el Aura son las de siempre
4. Mi Templo muestra el próximo encuentro más cercano con la cantidad de anotados y un botón para anotarse

**Plans:** 19 plans (19 olas secuenciales: los ejecutores comparten el worktree). Planificada el 2026-11-27 sobre `219-CONTEXT.md` (D-01 a D-29), `219-UI-SPEC.md` y `219-PATTERNS.md`; decisiones del planificador en `219-DECISIONES-PLANIFICADOR.md`, reglas y contrato en `219-EJECUTORES.md`

Plans:

- [ ] 219-01-PLAN.md — Línea de base de typecheck, tablas de encuentros (mig 0364) y gates de tenancy
- [ ] 219-02-PLAN.md — Reglas puras, errores con código, textos de avisos y routeOverride
- [ ] 219-03-PLAN.md — Fuente de Aura `encuentro` (mig 0365) y textos del detalle de Aura
- [ ] 219-04-PLAN.md — API del admin: alta y lectura (calendario, horarios, portada)
- [ ] 219-05-PLAN.md — API del alumno: Asisto, baja, lista de espera, Aura y "Conseguiste lugar"
- [ ] 219-06-PLAN.md — API del alumno: próximo encuentro, página y quiénes van
- [ ] 219-07-PLAN.md — API del admin: editar, cancelar y sumar fechas, anotados y avisos
- [ ] 219-08-PLAN.md — Avisos programados en el tick (publicar, recordatorio, último llamado)
- [ ] 219-09-PLAN.md — App: tipos, textos, modelo de vista y store
- [ ] 219-10-PLAN.md — App: portada, acciones y tarjeta en Mi Templo
- [ ] 219-11-PLAN.md — App: hoja "Quiénes van" generalizada
- [ ] 219-12-PLAN.md — App: página del encuentro, ruta y avisos que la abren
- [ ] 219-13-PLAN.md — App: salto a Reservas desde un reservable
- [ ] 219-14-PLAN.md — Admin: tipos, cliente, textos, reglas puras y dibujos espejados
- [ ] 219-15-PLAN.md — Admin: paso a paso, contenedor y pasos 1 a 3 (Qué, Cómo se anotan, Cuándo)
- [ ] 219-16-PLAN.md — Admin: paso a paso, pasos 4 a 7, publicar y guardar
- [ ] 219-17-PLAN.md — Admin: roles, panel lateral del encuentro y anotados
- [ ] 219-18-PLAN.md — Admin: calendario del mes y pestaña Encuentros en Comunidad
- [ ] 219-19-PLAN.md — Verificación final y guía de prueba manual

### Phase 219.1: Consentimiento de la comunidad

**Goal**: Cada alumno elige de forma expresa si aparece en la comunidad, la elección queda registrada y se respeta en todos los lugares donde un alumno ve a otro
**Depends on**: Fases 218 (interruptores) y 219 (encuentros). Insertada el 2026-11-27 (D-16)
**Requirements**: VIS-05, VIS-06, VIS-07, VIS-08
**Success Criteria**:

1. Al abrir la app, todo alumno adulto de cualquier sede responde una vez un pop-up con una sola decisión ("Acepto" o "No acepto", botones grandes abajo, del mismo peso). Con las dos respuestas sigue usando la app. Hasta la fecha de corte (30 días desde que la app está publicada), quien no respondió sigue con la regla por defecto; después queda oculto, salvo quien ya había elegido mostrarse antes de la fase, que sigue como eligió. Los menores de 18 no ven el pop-up y quedan ocultos siempre
2. El pop-up dice en pocas palabras qué ven los demás alumnos, dónde, que quien no acepta tampoco ve a los demás y cómo cambiarlo desde Perfil, con enlace a la política de privacidad
3. Cada respuesta y cada cambio desde Perfil quedan en un historial que no se pisa (qué eligió, cuándo, versión del texto, versión de la app). Si cambia el texto, se vuelve a preguntar
4. Quien eligió no aparecer no se ve en ningún lugar: quiénes van, encuentros, regalos de Aura, referidos, reportar foto y Olimpo. Un alumno de España y uno de Argentina no se ven entre sí en un encuentro
5. Una foto cargada por el staff en la ficha se muestra a los compañeros solo si el alumno tocó "Acepto" y no subió una propia
6. El diseño del pop-up sale de un sketch elegido por Franco. No hay revisión legal del texto (219.1 D-24): se escribe siguiendo las condiciones del informe legal
7. La política de privacidad de la web queda actualizada con los nombres de hoy, el pop-up, el corte, los menores y la parte de España (el responsable de España se identifica con los datos conocidos: El Templo, Av. Diagonal 368, Barcelona y el mail de contacto; la razón social y el NIF se agregan cuando estén y no frenan el build, 219.1 D-27)

**Plans:** 12/12 plans complete

Plans:

- [x] 219.1-01-PLAN.md — API: línea de base, migración 0367 (historial y columnas del perfil) y registro de tenancy
- [x] 219.1-02-PLAN.md — API: consentimiento, corte y menores en la regla de visibilidad y en todas sus lecturas
- [x] 219.1-03-PLAN.md — API: ruta del pop-up, historial desde Perfil, estado en /me y gates
- [x] 219.1-04-PLAN.md — API: encuentros sin cruce de países y tests de exposición en listas, caras y regalos
- [x] 219.1-05-PLAN.md — API: referidos y reportar foto con la regla de la comunidad
- [x] 219.1-06-PLAN.md — API: foto de ficha solo con Acepto, origen de la foto y Quitar
- [x] 219.1-07-PLAN.md — App: textos, reglas puras, cliente y estado del pop-up
- [x] 219.1-08-PLAN.md — App: el pop-up con botones iguales, primero que cualquier otro aviso
- [x] 219.1-09-PLAN.md — App: Perfil → Ágora (menor, leyendas, foto de ficha, política)
- [x] 219.1-10-PLAN.md — App: Mis invitados con alumnos ocultos
- [x] 219.1-11-PLAN.md — Web: política de privacidad con Ágora, consentimiento y España
- [x] 219.1-12-PLAN.md — Verificación final, UAT, plantilla de la fecha de corte y medición

### Phase 220: Barra de abajo — Oráculo (Guía y Planes en una sola sección)

**Goal**: Guía y Planes viven en una sola sección llamada Oráculo, y queda libre un lugar en la barra de abajo para Ágora
**Depends on**: nada. Se publica junto con la 221
**Requirements**: NAV-01, NAV-02, NAV-03, NAV-04
**Success Criteria**:

1. Oráculo muestra tres tarjetas: las dos que hoy tiene Guía y una tercera con los planes
2. Su botón está donde hoy está Planes, y Ágora donde hoy está Guía
3. Las notificaciones, enlaces y la apertura automática de "Empezá acá" siguen llegando a su contenido
4. El diseño sale de un sketch elegido por Franco (el nombre ya está decidido: Oráculo)

**Plans:** 8/8 plans complete (ejecutada el 2026-11-30; el 08 corrió antes del 07). Falta el UAT de Franco (`220-UAT.md`): nadie vio todavía la pantalla en un teléfono. Discuss cerrado 2026-11-30 (`220-CONTEXT.md`). Sketch 042 elegido por Franco el 2026-11-30: variante D (Tu plan en terracota, sin título). UI-SPEC: `220-UI-SPEC.md`. Solo app, sin migración

Plans:

- [x] 220-01-PLAN.md — App: línea de base, textos y resumen del plan compartido (Planes lo usa)
- [x] 220-02-PLAN.md — App: lógica pura de la barra (botones, botón activo, punto unificado, apertura automática) y portada registrada siempre
- [x] 220-03-PLAN.md — App: modelo puro de la tarjeta de planes, un test por estado
- [x] 220-04-PLAN.md — App: tarjeta de planes (variante B provisoria) y portada de Oráculo
- [x] 220-05-PLAN.md — App: Ágora provisoria, volver a Oráculo y textos que nombraban Guía y Planes
- [x] 220-06-PLAN.md — App: barra de abajo y riel con Ágora y Oráculo, punto unificado y primer test del layout
- [x] 220-08-PLAN.md — La tarjeta de planes elegida por Franco: Tu plan en terracota, sin título (va antes del 07)
- [x] 220-07-PLAN.md — Verificación final, trazabilidad y guía de prueba manual

### Phase 220.1: Aura que invita — regalo de 2 con 1 para quien da, y Aura a la vista en "Asisto"

**Goal**: Regalar Aura rinde más para los dos (quien recibe y quien da), y la app muestra a la vista el Aura que suman dos acciones: anotarse a un encuentro y cargar la foto de perfil
**Depends on**: Fase 219 (encuentros) y los regalos de Aura de la fase 215. Insertada el 2026-11-30 (D-17). Va antes de la 221 porque cambia cuánta Aura se suma por semana, que es lo que ordena el Olimpo. Se publica junto con 218-221
**Requirements**: AUR-01, AUR-02, AUR-03, AUR-04
**Success Criteria**:

1. Cuando un alumno le regala Aura a un compañero, el compañero suma 2 (hoy 1) y los textos que nombran la cantidad lo dicen
2. Quien regala suma 1 por regalar, lo ve en sus movimientos, y ese punto no se confunde con un regalo recibido
3. Anular un regalo deja las cuentas como estaban, según lo que se decida para el punto de quien regaló
4. En la tarjeta del encuentro de Mi Templo, la zona del botón "Asisto" muestra de fondo el Aura que suma anotarse; si el encuentro no da Aura, no muestra nada
5. El diseño del fondo sale de un sketch elegido por Franco. El dorado sigue siendo solo para Aura
6. Quien todavía no cargó su foto ve en la zona de la foto el "+5" de Aura que suma cargarla; quien ya la tiene no ve nada (AUR-04, sumado el 2026-12-01)

**Plans:** 7/7 planes ejecutados el 2026-12-01 (00 a 06), sin migración. Regalo de alumno de 2 y 1 para quien regala (referencia `aura_gift_giver`), el Aura real del encuentro de fondo en "Asisto", "+5" de la foto en Mi Templo y Perfil (sketch 044, variante A elegida por Claude). **Plan 07 opcional sin ejecutar**: sacar el límite de 2 regalos por semana a la misma persona espera la respuesta de Franco (el "tope de recibidos" de D-03 no existía). Falta el UAT de Franco (`220.1-UAT.md`): nadie vio la pantalla en un teléfono

### Phase 221: Ágora — Olimpo de la semana y encuentros

**Goal**: Ágora muestra el Olimpo (quiénes más Aura sumaron esta semana) y todos los encuentros próximos
**Depends on**: Fases 218, 219, 220 y 220.1. Absorbe la fase 216
**Requirements**: COM-01, COM-02, COM-03, COM-04, COM-05, COM-07 (COM-06 reemplazado por VIS-05 de la 219.1, D-16)
**Success Criteria**:

1. Un alumno con plan de una sede ve la lista de su sede y la general; uno con plan de todas las sedes puede ver además la de cada sede
2. La lista se reinicia cada semana y los empates se ordenan con una regla que el alumno puede leer
3. No aparece nadie que se haya ocultado del Olimpo ni ningún menor de 18
4. El Olimpo respeta la respuesta del pop-up de consentimiento de la 219.1 y la parte "Olimpo" del Perfil
5. Todos los encuentros próximos se ven en Ágora y el alumno se anota desde ahí

**Plans:** 23/23 planes ejecutados el 2026-12-01 (01 a 23; el 22 y el 23 se sumaron en la ejecución). API y admin: Olimpo con tres tablas ("Aura de la semana", "Aura recibida" y "Aura del mes", D-29), encuentros de todo el país sin sedes convocadas, punto de aviso, aviso del lunes; migraciones 0368, 0369 y 0370; 5 rutas nuevas de alumno. App: Ágora con la fila de encuentros, los pasados y el Olimpo. Revisión independiente en `221-REVIEW.md` (el crítico y el alto, arreglados en el plan 23). Verificación de la app sin defectos nuevos; la corrida final de los tests de API (`221-21-API-RESULTADOS.md`) estaba en curso al cerrar el día. **Falta el UAT de Franco (`221-UAT.md`, 51 pruebas): nadie vio la pantalla en un teléfono.** Para retomar: `221-HANDOFF.md`

### Phase 222: Accionables para el profe

**Fuera del milestone Comunidad 2** (Franco, 2026-12-01, milestone D-18). Se discutió el 2026-12-03, cuando Comunidad 2 ya estaba en producción. Contexto en `phases/222-accionables-para-el-profe/222-CONTEXT.md`. El discuss separó la parte de la app en la 222.1.

**Goal**: En cada clase el profe ve qué hacer y con quién, en lugar de una lista de alumnos con etiquetas sueltas
**Depends on**: nada. Es admin + API y sale con deploy, sin tiendas.
**Requirements**: ACC-01, ACC-02, ACC-03, ACC-04, ACC-05
**Success Criteria**:

1. El detalle de la clase agrupa a los anotados en cinco grupos con su texto (línea de contexto y tres viñetas), en este orden: Sesión de prueba, Para celebrar, Nuevo, Vuelve tras ausencia, Molestia o mal día, y "El resto" al final
2. Una persona de prueba aparece con la indicación de no exigirle el bloque completo y darle ejercicios para que muestre su fuerza
3. Un alumno nuevo se cuenta desde su primera membresía paga (30 días), no desde la creación de la cuenta, y se ve en qué día y en qué clase va
4. Un alumno puede estar en dos grupos a la vez y aparece en los dos
5. Los datos de salud que se muestran son los que cada rol ya puede ver hoy: "Molestia o mal día" solo lo ven profes y dueños
6. Gerencia edita los textos desde el admin y puede volver al original. El profe oculta las viñetas y la preferencia se le guarda

**Plans:** 8/8 plans complete

Plans:
**Wave 1**

- [x] 222-01-PLAN.md — Contrato de tipos, textos por defecto (D-11) y reglas puras de los cinco grupos, con tests unit

**Wave 2** _(blocked on Wave 1 completion)_

- [x] 222-02-PLAN.md — Textos por gimnasio en `tenant_settings` y rutas de gerencia (leer, guardar, volver al original)

**Wave 3** _(blocked on Wave 2 completion)_

- [x] 222-03-PLAN.md — Preferencia "Ocultar viñetas" por profe: migración 0376, `PUT /preference` y campo en `/auth/me`
- [x] 222-04-PLAN.md — Datos de cada alumno en lote (primera paga, Wellhub, pruebas, asistencia anterior, registro del día) y `buildAccionables`

**Wave 4** _(blocked on Wave 3 completion)_

- [x] 222-05-PLAN.md — Grupos en las dos rutas del diálogo (hoy y futura), gate de rol del registro del día y test HTTP

**Wave 5** _(blocked on Wave 4 completion)_

- [x] 222-06-PLAN.md — Admin: tipos, clientes, util puro de los bloques y componente `AccionableGroup.vue`

**Wave 6** _(blocked on Wave 5 completion)_

- [x] 222-07-PLAN.md — Admin: `SlotDetailDialog` por grupos en las dos vistas, botón de viñetas y limpieza de etiquetas

**Wave 7** _(blocked on Wave 6 completion)_

- [x] 222-08-PLAN.md — Admin: pantalla "Accionables del profe" para gerencia y UAT de la fase

### Phase 222.1: El comienzo

**Separada de la 222 en su discuss** (Franco, 2026-12-03). Contexto en `phases/222.1-el-comienzo/222.1-CONTEXT.md`. Diseño: sketch 052 D.

**Goal**: El alumno nuevo aprende lo básico de El Templo de a un paso por clase, desde una tarjeta en Mi Templo que no se va hasta que termina
**Depends on**: el contenido de las secciones nuevas, escrito por Claude y revisado por Franco antes de programar. Sale con build a tiendas. Le suma a la 222 el dato "El comienzo N de 7".
**Success Criteria**:

1. Quien paga su primera membresía ve en Mi Templo la tarjeta "El comienzo" con la sección I lista para leer y el +20 de Aura arriba a la derecha
2. Cada sección se habilita después de una clase más (contada desde la primera paga) y solo si leyó la anterior; nunca hay más de una pendiente
3. Al leer la séptima suma +20 de Aura una sola vez, ve el cierre una vez y la tarjeta desaparece
4. Las secciones nuevas (Tu app, Tu semana, Las rutas, Los formatos, El Aura y la comunidad) están en la Guía para cualquier alumno
5. El día del lanzamiento la ven los nuevos y los que estén en sus primeros 30 días de paga

**Plans:** 10 plans

Plans:
**Wave 1**

- [x] 222.1-01-PLAN.md — Datos de inicio del alumno extraídos de `facts.ts` a `member-start.ts` y reglas puras de El comienzo

**Wave 2** _(blocked on Wave 1 completion)_

- [x] 222.1-02-PLAN.md — Migración 0377 (columnas en `member_profiles`, motivo `comienzo` del Aura, fecha de corte) y montos

**Wave 3** _(blocked on Wave 2 completion)_

- [x] 222.1-03-PLAN.md — Servicio de El comienzo: estado, lectura con +20 en una transacción y cierre, con tests de integración

**Wave 4** _(blocked on Wave 3 completion)_

- [x] 222.1-04-PLAN.md — Rutas `/members/comienzo/*`, límites, manifiesto de tenancy y tests HTTP

**Wave 5** _(blocked on Wave 4 completion)_

- [x] 222.1-05-PLAN.md — Línea del profe "El comienzo N de 7" en los accionables de la 222

**Wave 6** _(blocked on Wave 5 completion)_

- [x] 222.1-06-PLAN.md — Contenido de las secciones (archivo de datos único), secciones y store de la app

**Wave 7** _(blocked on Wave 6 completion)_

- [x] 222.1-07-PLAN.md — Visor de la Guía por sección, la VI desde Tus músculos y la tarjeta del Oráculo

**Wave 8** _(blocked on Wave 7 completion)_

- [x] 222.1-08-PLAN.md — Modelo de vista y tarjeta El comienzo (variante D del sketch 052) e ícono del +20

**Wave 9** _(blocked on Wave 8 completion)_

- [x] 222.1-09-PLAN.md — La tarjeta en Mi Templo: slot con esqueleto, Leer y cierre del terminado

**Wave 10** _(blocked on Wave 9 completion)_

- [x] 222.1-10-PLAN.md — Convivencia con Empezá acá en el layout, verificación final y `222.1-UAT.md`

---

## Milestone: Compartir logros y resumen del año (fases 223-227, fuera de v6.1)

Sale de la conversación con Franco del 2026-12-09. Objetivo, datos de partida de producción, método y la lista de decisiones que resuelve cada discuss en `.planning/compartir-logros/MILESTONE.md`. Rama `feat/compartir-logros` (worktree `et-compartir-logros`), fases secuenciales. Los nombres que ve el alumno se deciden en los discuss. Las cuatro fases salen juntas: el botón de compartir y el resumen del año se estrenan al mismo tiempo. Viaja con la misma versión de la app el mínimo de 5 minutos del estiramiento para sumar Aura (ver `MILESTONE.md`, sección "Viaja con el milestone").

### Phase 223: La función de compartir y sus piezas por canal

**Goal**: El alumno comparte cualquier pieza de El Templo con un mismo gesto, y cada canal recibe la pieza que le sirve
**Depends on**: nada
**Requirements**: se definen en el discuss
**Success Criteria**:

1. Un único generador arma la imagen de cualquier pieza (invitación, semana, mes, año, logro) con el mismo contrato de datos, con foto del alumno o sin foto
2. La imagen lleva el código de invitación legible, con el formato anterior (`FRAN-7K2Q`: el NOMBRE-APELLIDO se deshizo por D-07 de la fase 224), y el alumno lo puede sacar con un interruptor en la pantalla de compartir
3. "Compartir" es un solo botón que abre el menú del teléfono con la imagen y un texto con el link de invitación: sin botones por canal y sin entrada directa a Instagram, verificado en teléfono real (en Android, la imagen en el menú depende del plugin de archivos del plan 223-16, que requiere el OK de Franco; sin el plugin el menú se abre con el texto y el link, así que nadie pierde la posibilidad de invitar que tiene hoy)
4. Queda registrado que el alumno abrió la pieza y que tocó Compartir, sabiendo qué pieza era (la app no sabe qué canal eligió)
5. Un menor de 18 no tiene piezas para compartir y sigue invitando con el link de texto; un adulto oculto de la comunidad comparte como cualquiera; la imagen no lleva el nombre del alumno y la foto no sale del teléfono

Criterios reescritos al planificar (2026-12-09) para que coincidan con las decisiones D-29 a D-36 del CONTEXT (un solo botón, menú del teléfono, sin canal obligatorio). La vista previa del link al pegarlo en WhatsApp (ex criterio 3, D-32) no se construye en esta fase: pasa a la 224. El video queda fuera de la fase.

Sin fecha de estreno: Franco decidió en el discuss (2026-12-09) que sale cuando esté listo. Los datos de cada pieza se cuentan hasta el momento en que se arma.

**Plans:** 17 plans

Plans:

- [ ] 223-01-PLAN.md — API: columna del código ensanchada, alias del código anterior (mig 0382) y regla pura NOMBRE-APELLIDO
- [ ] 223-02-PLAN.md — API: código legible con cambio perezoso, el código anterior sigue resolviendo, el alumno primero cuando hay guion
- [ ] 223-03-PLAN.md — API: tabla `share_pieces` (mig 0383) con sus gates de tenancy
- [ ] 223-03b-PLAN.md — API: tipos de pieza con validación, Aura por tipo de pieza y texto del movimiento
- [ ] 223-04-PLAN.md — API: cuenta de Instagram por sede (mig 0384) y rutas de admin
- [ ] 223-05-PLAN.md — Admin: "Instagram de cada sede" en Comunicaciones, Ajustes
- [ ] 223-06-PLAN.md — API: contexto de compartir y eventos del alumno, con Aura una sola vez por pieza
- [ ] 223-07-PLAN.md — API: pieza lista para compartir en la cola de pop-ups (splash), solo para apps que la piden
- [ ] 223-08-PLAN.md — App: contrato de la pieza, textos y medidas (archivos puros)
- [ ] 223-09-PLAN.md — App: generador único de la imagen en canvas, con foto o sin foto, y mapa de músculos
- [ ] 223-10-PLAN.md — App: única función que entrega la imagen al menú del teléfono; si el teléfono la rechaza, sale el texto con el link, y recién después descarga
- [ ] 223-11-PLAN.md — App: foto en memoria, cliente de la API, armado del contrato y store de la pieza
- [ ] 223-12-PLAN.md — App: pantalla "Compartir" (sketch 056, variante A) con un solo botón y pickup de Aura
- [ ] 223-13-PLAN.md — App: "Invitar a alguien" abre la pantalla con la pieza de invitación; pieza de ejemplo en desarrollo
- [ ] 223-14-PLAN.md — App: splash de una pieza lista, dentro de la cola de un pop-up por arranque
- [ ] 223-15-PLAN.md — Verificación del conjunto y hoja de prueba en teléfono real (`223-UAT.md`)
- [ ] 223-16-PLAN.md — Plugin de archivos `@capacitor/filesystem@8.1.6` para compartir la imagen en Android (NO autónomo: empieza con el OK de Franco)

### Phase 224: La llegada del invitado

**Goal**: El desconocido que toca una pieza compartida llega a un lugar que entiende en segundos y puede activar su invitación
**Depends on**: 223
**Requirements**: se definen en el discuss
**Success Criteria**:

1. La página de llegada muestra de quién viene la invitación; qué pieza la trajo queda registrado, no se muestra (D-03)
2. El link abre la app en Android y en iPhone cuando está instalada, incluido `/invitacion/*`
3. Queda registrado cada apertura del link, de qué alumno y con qué pieza (sin canal ni datos del visitante, D-15), y si después activó, vino y compró
4. El cupo de invitaciones se comporta como decida el discuss cuando una misma pieza la abren muchas personas
5. Está medido el embudo de Invitaciones de hoy (compartió, activó, primera sesión, primera compra), como número a superar

Heredado del discuss de la 223 (2026-12-09), a resolver en el discuss de esta fase: el invitado puede escribir el código a mano en la app; qué responde el staff a quien escribe a la cuenta de Instagram de la sede con un código; botones de descarga de la app en la página de llegada; los códigos NOMBRE-APELLIDO se pueden adivinar y gastan el cupo de otro. Heredado de la planificación de la 223 (2026-12-09): la vista previa del link al pegarlo en WhatsApp (D-32, ex criterio 3 de la 223), que necesita una página con metatags por link porque hoy `app.eltemplo.org` no muestra imagen en ningún link. Detalle en `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md`.

Discutida el 2026-12-10 (`224-CONTEXT.md`, 17 decisiones). Ejecución secuencial: un plan por ola, los ejecutores comparten worktree.

**Plans:** 16 plans, ejecutados los 16 el 2026-12-10. Falta la prueba en teléfono (`224-UAT.md`) y lo que depende de Franco para que el link abra la app.

Plans:

- [x] 224-01-PLAN.md — Deshacer el código NOMBRE-APELLIDO de la 223 (5 reverts) y alinear los docs de la 223
- [x] 224-02-PLAN.md — API: sufijo del código con `crypto.randomInt` y canal `referido` para las altas que vienen de una pieza
- [x] 224-03-PLAN.md — API: migraciones 0385 (`invitation_link_opens`, `invitation_fallbacks`) y 0386 (pieza en `invitations`), con los conteos de tenancy
- [x] 224-04-PLAN.md — API: reglas y servicio público de la invitación (quién invita, sede por calle, accesos, conteo de aperturas)
- [x] 224-05-PLAN.md — API: rutas públicas `GET /:code` y `POST /:code/opens`, con límite de pedidos
- [x] 224-06-PLAN.md — API: la activación guarda la pieza; texto nuevo cuando quien invita no tiene cupo
- [x] 224-07-PLAN.md — API: registro de quien llega sin cupo (`POST /invitations/fallback`)
- [x] 224-08-PLAN.md — API: búsqueda por código para el staff, con el link listo
- [x] 224-09-PLAN.md — App: el link de invitación abre la app (manifest de Android, archivo de iOS, nginx), sin tocar el entitlement de iOS
- [x] 224-10-PLAN.md — App: funciones puras (pieza del link, marca de "ya contada hoy", invitación pendiente con pieza, cliente público)
- [x] 224-11-PLAN.md — App: página de llegada nueva (quién invita, código inexistente, sin cupo, conteo de apertura)
- [x] 224-12-PLAN.md — App: Activar con el camino sin cupo (primera sesión gratis o planes) y botones de tiendas solo en el navegador
- [x] 224-13-PLAN.md — App: "Tengo un código de invitación" en Mi Templo y Planes
- [x] 224-14-PLAN.md — App: vista previa fija del link (metatags e imagen)
- [x] 224-15-PLAN.md — Admin: "Buscar código" con "Copiar link"
- [x] 224-16-PLAN.md — Verificación del conjunto, `224-VERIFICATION.md` y `224-UAT.md`

### Phase 225: El resumen del año

**Goal**: Cada alumno que supere el piso recibe un resumen de su año en El Templo, verdadero y que dan ganas de publicar
**Depends on**: 223
**Requirements**: se definen en el discuss
**Success Criteria**:

1. Ningún alumno anterior a mayo de 2026 ve datos por meses
2. La pieza dice su período de forma que no parece un año incompleto
3. Cada número del resumen coincide con lo que el alumno ve en Mi Templo, con una sola definición de "sesión"
4. Quien no llega al piso ve lo que decida el discuss, y conoce igual la función de compartir
5. El resumen se comparte con la función de la fase 223 y lleva el código de invitación del alumno
6. Antes de enviarlo a todos se revisaron a ojo 30 resúmenes generados, incluidos casos raros, y lo recibió primero un grupo chico de alumnos reales

**Plans:** 12 planes (225-01 a 225-12), secuenciales, planificados el 2026-12-10. Sin ejecutar.

### Phase 225.1: Las piezas al formato del resumen (INSERTED)

Sumada el 2026-12-10 al cerrar el sketch 058 (`.planning/sketches/058-fondos-sin-foto/`). Va antes de la 226 para que los logros y la 227 hereden el formato.

**Goal**: Las piezas de la fase 223 se ven como las tarjetas del resumen del año: la invitación queda rediseñada y funcionando, el diseño de «Mi semana» y «Mi mes» queda construido, y el servidor calcula los ejercicios de una semana o de un mes reutilizando el cálculo del año
**Depends on**: 223, 225
**Requirements**: D-01 a D-22 de `225.1-CONTEXT.md`
**Success Criteria**:

1. Sin foto, la pieza de invitación es crema con relieve y franja oscura, y el alumno elige entre tres relieves (las anillas, la barra, el atleta) en la pantalla «Compartir»
2. Con foto, la foto del alumno ocupa toda la pieza, los datos se leen sobre una foto clara y sobre una oscura, y el código va sobre un fundido oscuro
3. La pieza de semana y de mes muestra logo y título, las sesiones como dato grande y la fila de ejercicios que llegan al mínimo; si ninguno llega, solo las sesiones. Se ve en la pantalla de prueba de desarrollo
4. Ninguna pieza dibuja el mapa de músculos ni las rutas, y el código que los dibujaba ya no existe
5. El servidor devuelve los ejercicios de una ventana de fechas (semana o mes) con la escala fina (desde 10 repeticiones o 1 minuto), usando la misma función que el resumen del año, que no cambia ningún número
6. Las tarjetas del resumen del año se ven igual que antes de la fase

No entra (queda en la 227): registrar `week` y `month` como piezas, la ruta que entrega sus datos a la app, el aviso a pantalla completa, la tarjeta en Ágora y el Aura por compartirlas.

**Plans:** 13 planes, planificados y verificados el 2026-12-10. Sin ejecutar. Ejecución secuencial: un plan por ola, los ejecutores comparten worktree.

Plans:

- [ ] 225.1-01-PLAN.md — API: cálculo de ejercicios por ventana de fechas, reutilizando el del año, con la escala fina
- [ ] 225.1-02-PLAN.md — API: contrato de la pieza sin rutas y con ejercicios; test de integración del período
- [ ] 225.1-03-PLAN.md — App: base compartida con las tarjetas del año (foto del layout del año, franja del código, paleta)
- [ ] 225.1-04-PLAN.md — App: palabras de la pieza y layout sin foto (tres relieves)
- [ ] 225.1-04b-PLAN.md — App: layout con foto (velo, fundido, código a 255 px del borde)
- [ ] 225.1-05-PLAN.md — App: compositor de la pieza en canvas
- [ ] 225.1-06-PLAN.md — App: «Compartir» y el aviso a pantalla completa pasan al generador nuevo
- [ ] 225.1-07-PLAN.md — App: rescate de tests y borrado del generador de la 223 (mapa de músculos, fondo anterior)
- [ ] 225.1-07b-PLAN.md — App: contrato final sin rutas y test que lo fija
- [ ] 225.1-08-PLAN.md — App: selector de los tres relieves en «Compartir»
- [ ] 225.1-09-PLAN.md — App: pantalla de prueba de desarrollo con semana y mes de ejemplo
- [ ] 225.1-10-PLAN.md — Capturas, revisión una por una y comparación con las del año
- [ ] 225.1-10b-PLAN.md — `225.1-VERIFICATION.md` y `225.1-UAT.md`

### Phase 226: Logros para compartir en cualquier momento

**Goal**: Además del resumen del año, el alumno puede compartir sus logros cuando quiera, desde un lugar propio en la app
**Depends on**: 223
**Requirements**: se definen en el discuss
**Success Criteria**:

1. Los logros elegidos en el discuss se ven en un lugar propio de la app y cada uno se comparte con la función de la fase 223
2. Los alumnos antiguos ven desde el primer día lo que ya ganaron, según decida el discuss
3. Está disponible el mismo día que el resumen del año

**Plans:** 19 plans (01-18 con 17b), uno por ola, en cadena

Plans:
**Wave 1**

- [ ] 226-01-PLAN.md — Reglas puras de las hazañas: escalones, refs, medallitas, compartible y lista ordenada de avisos

**Wave 2** _(blocked on Wave 1 completion)_

- [ ] 226-02-PLAN.md — Migración 0387 `olimpo_podiums` + los seis lugares de tenancy

**Wave 3** _(blocked on Wave 2 completion)_

- [ ] 226-03-PLAN.md — Cierre de podios en el tick del servidor y fecha de estreno (un solo escritor)

**Wave 4** _(blocked on Wave 3 completion)_

- [ ] 226-04-PLAN.md — Integración del cierre de podios (corre en CI)

**Wave 5** _(blocked on Wave 4 completion)_

- [ ] 226-05-PLAN.md — Cargador de los hechos de un alumno (sesiones, especiales, antigüedad, podios)

**Wave 6** _(blocked on Wave 5 completion)_

- [ ] 226-06-PLAN.md — Ruta GET /api/members/share/achievements + manifiesto + integración

**Wave 7** _(blocked on Wave 6 completion)_

- [ ] 226-07-PLAN.md — Pieza `achievement` con su validador y +2 de Aura + integración

**Wave 8** _(blocked on Wave 7 completion)_

- [ ] 226-08-PLAN.md — Proveedor del aviso de hazaña nueva (toma el primero de la lista) + integración

**Wave 9** _(blocked on Wave 8 completion)_

- [ ] 226-09-PLAN.md — App: contrato de las hazañas y moneda en SVG (una sola fuente)

**Wave 10** _(blocked on Wave 9 completion)_

- [ ] 226-10-PLAN.md — App: palabras de las hazañas, cliente y store

**Wave 11** _(blocked on Wave 10 completion)_

- [ ] 226-11-PLAN.md — App: pantalla «Mis hazañas» con las cuatro tarjetas

**Wave 12** _(blocked on Wave 11 completion)_

- [ ] 226-12-PLAN.md — App: monedas en la barra de Mi Templo en lugar del sello y la antigüedad

**Wave 13** _(blocked on Wave 12 completion)_

- [ ] 226-13-PLAN.md — App: tarjeta y layout de la pieza de hazaña

**Wave 14** _(blocked on Wave 13 completion)_

- [ ] 226-14-PLAN.md — App: el compositor dibuja la moneda; compartir una hazaña sin foto

**Wave 15** _(blocked on Wave 14 completion)_

- [ ] 226-15-PLAN.md — App: aviso a pantalla completa de la hazaña nueva (una hazaña por props)

**Wave 16** _(blocked on Wave 15 completion)_

- [ ] 226-16-PLAN.md — App: pantallas de prueba (solo desarrollo) de hazañas y piezas

**Wave 17** _(blocked on Wave 16 completion)_

- [ ] 226-17-PLAN.md — Suite local completa y capturas reales

**Wave 18** _(blocked on Wave 17 completion)_

- [ ] 226-17b-PLAN.md — Revisión de las capturas una por una y ajustes

**Wave 19** _(blocked on Wave 18 completion)_

- [ ] 226-18-PLAN.md — Verificación y hoja de prueba para Franco

### Phase 227: Mi semana y Mi mes en El Templo

Sumada el 2026-12-09 en el discuss de la 223, a pedido de Franco. "Mi semana en El Templo" y "Mi mes en El Templo" son los nombres que usó él.

**Goal**: Al cerrar cada semana y cada mes, el alumno ve un resumen de lo que entrenó en El Templo y lo comparte con una foto suya
**Depends on**: 223
**Requirements**: se definen en el discuss
**Success Criteria**:

1. Al abrir la app después del cierre de la semana o del mes, el alumno ve su resumen a pantalla completa, una sola vez por período
2. El resumen también se encuentra en una tarjeta arriba de todo en Ágora, con la opción semanal y la mensual
3. Cada dato que se muestra (sesiones, minutos entrenados, ejercicios más realizados, zonas entrenadas) es verdadero también para quien solo pasa el QR en la sede, según decida el discuss
4. El alumno puede poner una foto propia con los datos encima y compartirla con la función de la fase 223
5. Compartir suma +2 de Aura una sola vez por cada semana o mes compartido, mostrado con un ícono tipo pickup
6. Cuando al abrir la app hay varios avisos pendientes (hazañas de la 226, semana, mes), se muestran juntos en una sola pantalla y se pasan deslizando en horizontal. El resumen del año queda afuera y va solo (decisión de Franco, 2026-12-11; detalle en `compartir-logros/MILESTONE.md`)

A resolver en el discuss: en qué momento salta la pantalla para que cada alumno la vea al menos una vez por semana, y la idea de Franco ("tal vez") de que el resumen compartido lo vean otros alumnos dentro de Ágora.

**Plans:** sin planificar

### Phase 228: Primer mes — splash del primer login y Tu camino en ping pongs

Sumada el 2026-12-15, fuera del milestone, standalone api+app+admin. Sale del diagnóstico del primer mes (`.docs/primer-mes-2026-12-14/`) y de los sketches 063 a 069, aprobados por Franco el 15-12. Reemplaza, para el alumno nuevo, el cuestionario obligatorio del primer login y las láminas de El comienzo (fase 222.1).

**Goal**: El alumno nuevo entra a la app sin ningún paso obligatorio: ve un splash que puede saltear y, clase a clase, siete ping pongs que completan Tu camino, sin que nada de eso pueda dejarlo afuera de Mi Templo
**Depends on**: 222.1
**Requirements**: REQ-01 a REQ-22, en `228-CONTEXT.md` (tabla decisión → requisito → test)
**Success Criteria**:

1. Con esto encendido, quien abre la app por primera vez ve el splash (sketch 063) y lo puede saltear en cualquier pantalla; ante cualquier error entra a Mi Templo y el ping pong I queda en la tarjeta
2. La app vieja (1.9.10 a 1.10.2) sigue funcionando exactamente como hoy contra la API nueva: el contrato fijado en `test/entrada/contrato-app-vieja.test.ts` pasa sin cambios
3. Los tests de cada puerta de entrada fijados antes de la fase (`228-PUERTAS.md`) pasan antes y después, y cada puerta se recorre de punta a punta en la app real
4. Cada clase habilita el ping pong siguiente, salta solo una vez al abrir la app, nunca dos el mismo día y cede ante calificar la clase; los salteados quedan en la tarjeta
5. El contenido de la app sale de un solo archivo y un test lo compara contra los 7 HTML aprobados; las capturas coinciden con las aprobadas
6. Se enciende por gimnasio con una clave en `tenant_settings` y se apaga sin build; los alumnos actuales no ven cambios salvo El método nuevo
7. Queda registro por pantalla (mostrado, salteado, respondido, error), una consulta diaria que lista a quien entró y no llegó a Mi Templo, y Sentry filtrable por alumno nuevo
8. El método del Oráculo muestra los 7 capítulos sin preguntas, las rutas y los formatos usados en clase
9. El CI corre los tests de la app

**Plans:** 29 planes en cadena (228-01 a 228-29), un ejecutor por vez. E0 red de seguridad (01-02) → E1 API (03-09) → E2 contenido (10-11) → E3 reproductor (12-14) → E4 entrada (15-18) → E5 tarjeta y salto solo (19-20) → E6 registro y consulta diaria (21-22) → E7 admin (23-24) → E8 El método (25-28) → cierre (29). Restricción transversal: los 5 archivos de caracterización de `228-PUERTAS.md` pasan después de cada plan.
**Estado:** EJECUTADA el 2026-12-16 en `feat/primer-mes` (worktree `et-primer-mes`), SIN PUSH. 29 planes más dos cambios pedidos por Franco el 16-12: el plan extra 228-30 (Aura del camino nuevo: +1 por ping pong y +5 por los siete, moneda del cierre con el monto real) y el cambio de Ágora (Encuentros baja al final si no hay ninguno a futuro). Criterios: 2 cumplidos y 7 con salvedad (sin teléfono ni servidor real, Sentry sin evento real, CI de la app sin estrenar). Espera la revisión de Franco con `228-UAT.md` y su OK para el push a staging.

## Milestone: Comunidad en el admin para decidir (fases 230 y 231, fuera de v6.1)

Sumado el 2026-12-21, standalone. Franco pidió rehacer Comunidad y Analíticas → Comunidad del admin para decidir dónde poner el esfuerzo de comunidad: cada bloque responde una de cinco preguntas (quiénes son el núcleo, quiénes están a un paso, qué función hace volver, en qué paso se pierden, si cambia por plataforma, sede, antigüedad y plan) y lo que no responde ninguna queda afuera. Sale de la auditoría y el análisis sobre filas crudas de prod del 21-12 (`.docs/comunidad-2026-12-21/`). Son dos fases por decisión de Franco (tres era demasiado): llenar los "sin medir" cuando haya datos no es una fase, es un pendiente anotado al final de `231-CONTEXT.md`. El número 229 está tomado por `et-compartir-video`. Fuera de alcance en las dos: el desafío de la barra, Aura para las primeras clases de los nuevos, niveles o premios nuevos y cualquier cosa que vea el alumno.

### Phase 230: Medición de comunidad — uso por día, solo desde la API

**Goal**: Queda registro permanente, por alumno, día, función y plataforma, de entrar a Ágora, usar Olimpo por dentro (cambiar de sede o pestaña, mirar un desglose), abrir un encuentro y abrir la hoja de regalar Aura, sin tocar la app ni pedir build a tiendas
**Depends on**: nada
**Requirements**: REQ-01 a REQ-14, en `230-CONTEXT.md` (tabla decisión → requisito → test)
**Success Criteria**:

1. Entrar a Ágora, cambiar de sede o pestaña en Olimpo, mirar un desglose de Olimpo, abrir un encuentro y abrir la hoja de regalar dejan cada uno su fila del día, con contador. Abrir Olimpo desde la portada de Ágora no le pide nada al servidor (confirmado al planificar, 21-12): queda "sin medir" hasta el próximo build a tiendas
2. Regalar, abrir una lista, anotarse o darse de baja de un encuentro y cada paso de compartir quedan también en esa tabla
3. Cada fila dice si vino de Android, iPhone o web según el último arranque de esa persona; quien usa una app anterior a la 1.11.0 queda como "sin dato"
4. La fase no cambia ningún archivo de la app: mide a todos desde el día del deploy, sin build ni espera de actualización
5. Si el registro falla, la función sigue andando, y las respuestas de las rutas tocadas son idénticas a las de hoy
6. Hay una consulta de solo lectura que muestra, por día, que el registro sigue vivo

**Plans:** 4/4 plans complete

- [x] 230-01-PLAN.md — tabla `community_usage_days` (migración 0395), gates de tenancy y `recordCommunityUse` con plataforma
- [x] 230-02-PLAN.md — cinco eventos nuevos: `agora_open`, `olimpo_detail`, `olimpo_breakdown`, `encuentro_open`, `gift_sheet_open`
- [x] 230-03-PLAN.md — siete eventos copiados: `list_open`, `gift_given`, los tres de compartir, `encuentro_signup`, `encuentro_leave`
- [x] 230-04-PLAN.md — consulta de control diaria y cierre

**Estado:** planificada el 2026-12-21, verificador sin bloqueos. Solo API. Va primero: cada día sin ella es un día de datos que no se junta. Abrir Olimpo desde la portada y el clic en el enlace de un encuentro quedan para el próximo build a tiendas que se haga por otro motivo.

### Phase 231: Comunidad en el admin — grupos, personas y embudos

**Goal**: Analíticas → Comunidad responde las cinco preguntas con los datos que ya existen: cuatro grupos por quincena, quién cambió de grupo, quiénes están a un paso, qué función hace volver, dónde se pierde la gente y qué cambia por plataforma, sede, antigüedad y plan, con la lista de personas detrás de cada número
**Depends on**: nada (no espera a la 230)
**Requirements**: REQ-01 a REQ-17, en `231-CONTEXT.md` (tabla decisión → requisito → test)
**Success Criteria**:

1. Cada alumno que asistió en la quincena está en uno solo de los cuatro grupos (Da, Mira, Con app sin comunidad, Sin app) y la pantalla muestra cuántos cambiaron de grupo respecto de la quincena anterior
2. Cada número de grupo abre la lista de esas personas con nombre y sede por calle, y la cantidad de filas es el número
3. Lo que no se mide dice "sin medir" con su razón, nunca cero, y cada porcentaje dice sobre cuántos
4. Toda comparación entre grupos se hace dentro de la misma franja de asistencia y antigüedad, y una diferencia que no se repite en las dos quincenas aparece marcada como "no se sostiene"
5. No hay gráficos y no queda ningún bloque de los de hoy
6. Cada número de pantalla coincide exacto con una consulta independiente corrida sobre prod, y tiene test de integración
7. La pantalla respeta la maqueta con datos reales del 22-12 en orden, textos y tablas, y cada lista se puede buscar por nombre

**Plans:** 11 plans, uno por ola, en cadena

Plans:

- [x] 231-01-PLAN.md — Definiciones de grupos, franjas, quincenas y comparación, contrato de la respuesta y tabla de sin medir
- [x] 231-02-PLAN.md — Lectura de las dos quincenas y ficha de cada alumno, con la siembra compartida de los tests
- [x] 231-03-PLAN.md — Rutas de números y de personas, con grupos, movimiento, listas, permisos y aislamiento
- [x] 231-04-PLAN.md — Quiénes están a un paso, rasgos de los que dan y cortes por sede, antigüedad, plan y teléfono
- [x] 231-05-PLAN.md — Qué función hace volver y embudos de Aura y de la lista
- [x] 231-06-PLAN.md — Embudos de compartir y de encuentros
- [x] 231-07-PLAN.md — Verificación independiente: comparador y consultas de grupos, movimiento, a un paso y vuelta
- [x] 231-08-PLAN.md — Verificación independiente: consultas de rasgos, cortes y embudos, con cero diferencias en la base de test
- [x] 231-09-PLAN.md — Admin: tipos, pedidos, panel de personas y las cinco secciones de la maqueta
- [x] 231-10-PLAN.md — Pantalla nueva montada en Analíticas y retiro de los bloques y la ruta de antes
- [x] 231-11-PLAN.md — Retiro de «Cómo se está usando» de la página Comunidad, cierre y verificaciones humanas

**Estado:** ejecutada en local (2026-12-22), 11 de 11 planes, sin subir. Falta: OK de Franco para staging y los seis puntos de `231-HUMAN-UAT.md`. No se cierra hasta que la comparación contra producción dé cero diferencias.

### Phase 232: Compartir — una sola decisión, sticker y hazañas con foto

**Goal**: En Compartir, poner una foto, un video o un fondo es una sola decisión; la foto queda menos tapada, las hazañas también aceptan foto o video y el alumno puede guardar un sticker para Instagram.
**Depends on**: 229 (video con el sticker encima), ya en master
**Requirements**: D-01 a D-09, en `232-CONTEXT.md`
**Success Criteria**:

1. Al entrar, lo primero que se ve es «Poné tu foto o video», y una sola galería ofrece fotos y videos
2. La pieza ocupa al menos el 47 % de la pantalla en 360×640 y el 70 % en 390×844, y no se achica al elegir foto o video
3. Las cuatro clases de hazaña se comparten con foto y con video, con la medalla abajo a la derecha
4. «Sticker» guarda un PNG transparente en las fotos del teléfono, y en una app instalada que no puede hacerlo el botón no aparece
5. «Mi 2026» solo cambia el color de la cinta de etiquetar
6. Si el teléfono reinicia la app mientras se elige la foto o el video, el alumno vuelve a su pieza con lo que eligió

**Plans:** 5 planes, en cadena (uno por ola)

- [x] 232-01-PLAN.md — diseño de la pieza: placa, degradé, hazañas con foto y PNG del sticker
- [x] 232-02-PLAN.md — nativo Android y iPhone: galería única y guardar en las fotos
- [x] 232-03-PLAN.md — lógica de la app: elegir, guardar, piezas para deslizar y vuelta tras el reinicio
- [x] 232-04-PLAN.md — pantalla de Compartir y cinta crema
- [x] 232-05-PLAN.md — capturas, verificación y pruebas en teléfono
