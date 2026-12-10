# Phase 225: El resumen del año («Mi 2026 en El Templo») - Research

**Researched:** 2026-12-10
**Domain:** función de compartir de la 223 aplicada a un resumen anual de hasta 5 tarjetas (API Fastify + Drizzle, app Quasar/Vue 3, lienzo 1080x1920)
**Confidence:** HIGH en el modelo de piezas, el generador y los gates (leído en el código); MEDIUM en los umbrales (apoyados en el relevamiento, con dos mediciones que faltan)

Marcas: **[VERIFICADO: archivo:línea]** = leído en este worktree (`/home/franco/projects/et-compartir-logros`, rama `feat/compartir-logros`, `HEAD 815b0d386`). **[SUPUESTO]** = no comprobado; está listado en el Assumptions Log. No se corrió nada contra producción ni se hizo `git fetch`.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
(Copiado de `225-CONTEXT.md`. Las de «Cambios posteriores al discuss» D-18 a D-27 mandan sobre las anteriores.)

- **D-01:** El resumen son varias tarjetas, cada una con sus datos y cada una compartible por separado, más una tarjeta general que también se comparte. Máximo 5 tarjetas en total, contando la general (Franco).
- **D-02:** Un dato que no aplica al alumno no aparece. Una tarjeta que queda casi vacía no se muestra. Nadie ve un dato en cero.
- **D-03:** Cada tarjeta se comparte con el botón de la 223 y lleva el código de invitación (con el interruptor para sacarlo), como cualquier pieza.
- **D-04, "Constancia":** sesiones totales como protagonista, semanas en las que vino y su semana récord (la semana con más sesiones). Ejemplo: "35 sesiones · 17 semanas · tu semana más fuerte: 6".
- **D-05, "Tu momento":** horario preferido (franja u hora), día de la semana favorito solo si hay uno claro (a 1 de cada 4 le sale empate), y madrugador o nocturno solo si el número vale la pena. Ejemplo: "Sos de la mañana · tu día es el martes · 22 sesiones antes de las 8".
- **D-06, "Tu camino":** tiempo en El Templo (sale de la fecha de ingreso, así el antiguo luce sus años) y las sedes donde entrenó si fueron más de una. Las sedes se nombran por su calle.
- **D-07, "Más que entrenar":** Aura del año, actividades con Aura (todo lo que el alumno hizo en El Templo además de entrenar y que le dio Aura: Franco pidió tomar "las actividades con Aura" como los eventos especiales), veces que usó el registro del día, y el Aura que dio y que recibió de compañeros y profes (Franco). Claude: se muestran cantidades, sin nombres de otras personas.
- **D-08, la general:** lo principal de las otras cuatro en una sola tarjeta.
- **D-09:** Descartadas por Franco: el profe con el que más entrenó (ex 8) y las rutas más trabajadas con el mapa de músculos (ex 13). Descartadas por Claude sin objeción: racha (el dato guardado está en 0 para 876 de 926), "tu mes más fuerte" (rompe la regla de los meses), comparaciones con otros (es un ranking) y compañeros con los que más coincidió (expone a otros).
- **D-10:** Se llama "Mi año en El Templo" (reemplazado por D-23).
- **D-11:** Sin aclaración del período: los números van a secas, sin "desde mayo".
- **D-12:** Los números no tienen que ser estrictamente exactos. Se usa una sola definición de sesión, la de Mi Templo (`completed_sessions`), por simplicidad.
- **D-13:** Piso de 10 sesiones. Lo reciben unos 700 adultos de 926 activos. Quien no llega ve una sola tarjeta de bienvenida ("Tu camino en El Templo recién empieza"), con su tiempo en El Templo y el botón para invitar.
- **D-14:** Los menores de 18 no tienen piezas (D-20 de la 223). Los alumnos en pausa cuentan como activos y lo reciben (supuesto de Claude).
- **D-15:** Compartir suma +2 de Aura por tarjeta, la primera vez que se comparte cada una (hasta 10 con las 5). En el diseño la suma de Aura tiene que estar bien señalizada.
- **D-16:** La fase lleva sketch antes de planificar (hecho: sketch 057, ganó la C de la ronda 4).
- **D-17:** Sale para todos de una, sin grupo de ensayo. Antes de publicar, Claude hace una revisión liviana de algunos resúmenes generados, sin exigir coincidencia exacta. Reemplaza el criterio 6 del ROADMAP.
- **D-18:** La tarjeta 1 se llama «Mi entrenamiento».
- **D-19:** La foto propia del alumno no es prioridad. Las tarjetas se sostienen con un fondo fijo de El Templo.
- **D-20:** Con el código oculto la línea deja de ser una invitación: dice «Escribí a @eltemplomdp» y ofrece 1 sesión gratis de prueba, no 3. Revisar al planificar si esto también cambia la línea sin código de las piezas de la 223.
- **D-21:** La paleta es la cálida de la app y las TV (carbón, crema, terracota). Sin navy.
- **D-22:** No se espera que nadie comparta más de una tarjeta. Cada tarjeta se diseña para valer sola.
- **D-23:** Se llama «Mi 2026 en El Templo». El sobretítulo de cada tarjeta es «MI 2026 EN EL TEMPLO».
- **D-24:** En la tarjeta del tiempo, MESES o AÑOS va a un tamaño similar al del número («7 MESES», «3 AÑOS»), no como etiqueta chica.
- **D-25:** En la app el resumen abre con una pantalla de presentación y termina con una de cierre que mira al 2027.
- **D-26:** Dirección de arte: la C del sketch 057, ronda 4 (crema con el relieve de las anillas, número y títulos en Montserrat pesada, datos en Geologica, código en franja oscura propia, márgenes de Instagram de 250 y 340 px sobre 1920). Igual para las cinco tarjetas y la de bienvenida. Títulos: Mi entrenamiento · Mi momento · Mi camino · Más que entrenar · Mi 2026 en El Templo.
- **D-27:** Textos de presentación y cierre aprobados: sobretítulo «TU 2026 EN EL TEMPLO», «Este 2026 lograste más de lo que creés.», «Clase a clase fuiste armando tu camino en El Templo. Te presentamos este resumen para que compartas tus logros.»; cierre «Que el 2027 nos encuentre entrenando.», «Por más entrenamientos, más aventuras y más encuentros al aire libre. Gracias por ser parte de esta comunidad.».

### Claude's Discretion
- Umbrales de "dato claro": cuándo hay un día favorito, cuándo vale mostrar madrugador o nocturno, cuántos registros del día justifican la línea, cuándo una tarjeta está "casi vacía".
- Qué tipos de movimiento de Aura cuentan como "actividad" en D-07 y cómo se nombran.
- Cómo se avisa el estreno (el aviso a pantalla completa de la 223) y dónde queda el resumen después.
- Cómo se identifica cada tarjeta para compartir y para el Aura (una pieza por tarjeta).
- Texto de la tarjeta de bienvenida y de cada dato.

### Deferred Ideas (OUT OF SCOPE)
- Fondos por defecto para «Mi semana» (llevar al discuss de la 227).
- Aura por racha de asistencia en la semana (227).
- El profe con el que más entrenó (el sistema no guarda quién dio cada sesión).
- Rutas más trabajadas y mapa de músculos en el resumen del año (227).
- Eventos y encuentros como dato propio (hoy hay un solo encuentro cargado).
- Sin fecha de estreno, sin cronogramas, sin push hasta tener el milestone completo, sin bump de versión dentro de la fase.
</user_constraints>

<phase_requirements>
## Phase Requirements

El ROADMAP dice "Requirements: se definen en el discuss" y el CONTEXT no fijó IDs. Propuesta de IDs de trabajo para el mapa de tests (el planificador puede renombrarlos):

| ID | Descripción | Qué lo habilita |
|----|-------------|-----------------|
| YR-01 | Piezas `year`: una por tarjeta, validadas por el servidor, +2 de Aura la primera vez | §Q1, `piece-kinds.ts`, `service.ts` |
| YR-02 | Cálculo del resumen con una sola definición de sesión y umbrales de "dato claro" | §Q3, §Q4 |
| YR-03 | Piso de 10 sesiones, menores fuera, bienvenida para quien no llega | §Q3, D-13, D-14 |
| YR-04 | Dibujo de las tarjetas en el lienzo 1080x1920 con la dirección C | §Q2 |
| YR-05 | Flujo en la app: aviso, presentación, paginado, cierre, entrada en Mi Templo | §Q5 |
| YR-06 | Línea sin código (D-20) en todas las piezas | §Q6 |
</phase_requirements>

## Summary

La 223 dejó casi todo hecho del lado del servidor: `year` ya existe como tipo de pieza, `share_pieces` guarda una fila por `(alumno, tipo, ref)` y el Aura "una vez por pieza" ya se resuelve con `FOR UPDATE` y el UNIQUE del libro. **No hace falta migración ni tabla nueva**: cada tarjeta es un `piece_ref` entero distinto del mismo tipo `year` (propuesta: `2026*10 + n`, con `n` de 1 a 5, y `n = 0` para la entrada: presentación o bienvenida). Lo que sí hay que tocar es chico pero cruza varios archivos: el monto de Aura hoy depende solo del tipo (`pieceAuraAmount(kind)`), así que la entrada `n = 0` (bienvenida, no suma) obliga a decidirlo también por `ref`; y hay 4 aserciones de tests existentes que dicen "year no está registrado / no suma".

El generador de imagen de la 223 **no sirve tal cual** para el diseño C: tiene un solo número protagonista, rutas con mapa de cuerpo, fondo terracota oscuro y una línea de invitación debajo. Hace falta un segundo "diseño" (layout puro + compositor) para las tarjetas del año, que comparta el lienzo, las funciones de `canvas-compose.ts` y el contrato `PieceSpec`, pero con su propio archivo de medidas. Montserrat 800 y Geologica 400/500/600 ya están cargadas; **Montserrat 900 no**, y el sketch usa 900 (la 223 ya había bajado a 800 por eso).

El cálculo del resumen es barato (un alumno, ≤ ~200 filas) y va **al vuelo** en una ruta nueva `GET /api/members/share/year` más un `validateRef` y un proveedor de aviso que reutilizan la misma función pura. La trampa de rendimiento está en el aviso: `resolveSplashPiece` corre todos los proveedores en cada apertura de la app antes de filtrar lo ya presentado, así que el proveedor de `year` tiene que cortar por una consulta barata antes de calcular nada.

**Primary recommendation:** una pieza `year` por tarjeta con `ref = 2026*10 + n`, sin migración; cálculo al vuelo en `share/year-summary.ts` (consultas) + `share/year-summary-rules.ts` (umbrales puros); la API devuelve hechos, no textos, y la app arma los textos y dibuja con un compositor nuevo `compose-year-card.ts` + `year-layout.ts`; pantalla nueva `/mi-2026` con presentación → tarjetas → cierre que reutiliza `runShare`, `fetchShareContext(key)` y `AuraPickup`, sin pasar por `SharePage`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Qué hechos tiene el alumno (sesiones, semanas, hora, día, sedes, Aura, registros) | API / Backend | — | Salen de `completed_sessions`, `attendance`, `aura_transactions`, `aura_gifts`, `check_in_responses`; el tenant y el alumno salen del token |
| Umbrales ("día claro", piso, tarjeta vacía) | API / Backend | — | Reglas puras, testeables sin base; el cliente no decide qué existe |
| Quién puede compartir una tarjeta y cuánto Aura suma | API / Backend | — | `validateRef` + `recordShareEvent`; el cliente jamás manda monto (T-223-10) |
| Textos de cada dato y de la presentación/cierre | Browser / Client (app) | — | Español de la app, como `build-invite-piece.ts`; el servidor manda números |
| Dibujar la imagen 1080x1920 | Browser / Client (app) | — | Canvas; la foto y la imagen nunca viajan (D-13 de la 223) |
| Aviso a pantalla completa al abrir | API (cola de avisos) | Browser (SharePieceSplash) | El servidor elige cuál; la app lo muestra |
| Dónde queda el resumen después | Browser (Mi Templo → `/mi-2026`) | API (mismo endpoint) | Entrada fija |
| Link que viaja con la tarjeta | API | — | `buildPieceShareUrl` ya arma `utm_content=year-<ref>` |

## Standard Stack

### Core (ya instalado, sin cambios)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Fastify + Drizzle ORM + MySQL | los del repo | ruta, consultas, tests de integración | Stack del proyecto (CLAUDE.md) |
| Vue 3 + Quasar + Pinia | los del repo | pantalla `/mi-2026`, store | Stack del proyecto |
| Canvas 2D propio (`src/utils/canvas-compose.ts`, `modules/share/compose-piece.ts`) | — | dibujar la tarjeta | Ya resuelve carga de imágenes, fuentes (`ensureFonts`), JPEG y liberación de memoria |
| `@fontsource/montserrat` 300/600/700/800 y `@fontsource/geologica` 400/500/600 | ya instalados | tipografías de la tarjeta | `el-templo-app/src/css/app.scss:9-15` [VERIFICADO] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@capacitor/share` vía `runShare`/`sendImage` | ya instalado | menú del teléfono | Cada tarjeta se comparte con el flujo de la 223 (`share-flow.ts:73`) |
| Vitest (api unit, app) | los del repo | pruebas | ver Validation Architecture |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `ref = 2026*10 + n` (mismo tipo `year`) | un tipo nuevo por tarjeta (`year_training`, …) | Obliga a ampliar `PIECE_KINDS` en API y app, el `enum` del esquema JSON y los rankings; el tipo `year` ya existe y `piece_kind` es texto libre |
| Calcular al vuelo | Guardar una foto del resumen en una tabla | Tabla nueva = 5 conteos de tenancy + migración + backfill; D-12 dice que no hace falta exactitud estricta |
| Pantalla `/mi-2026` propia | Reusar `SharePage` por tarjeta | `SharePage` trae foto, interruptor de código y mapa del cuerpo que no aplican (D-19); el paginado con fichas de Aura del sketch no cabe |

**Installation:** ninguna. No se agrega ninguna dependencia (CLAUDE.md y memoria: nunca instalar sin preguntar). Opcional, sin dependencia nueva: `@import '@fontsource/montserrat/900.css'` en `app.scss` (los archivos `montserrat-latin-900-normal.woff2` ya están en `node_modules/@fontsource/montserrat/files/` [VERIFICADO: listado]); decisión del planificador, ver Pitfall 6.

## Package Legitimacy Audit

No se recomienda ningún paquete externo. **Packages removed due to slopcheck [SLOP] verdict:** ninguno. **Packages flagged as suspicious [SUS]:** ninguno. No hubo que correr slopcheck.

## Q1. Modelo de piezas: cómo se representan las 5 tarjetas

**Hechos [VERIFICADO]:**
- `PIECE_KINDS` ya trae `year` (`el-templo-api/src/modules/share/types.ts:6-12`); `PieceKey = {kind, ref}` con `ref` entero (`types.ts:24-27`). Espejo en la app: `el-templo-app/src/modules/share/types.ts:11`.
- `share_pieces.piece_ref` es `int` y el UNIQUE es `(tenant_id, user_id, piece_kind, piece_ref)` (`db/schema/share-pieces.ts:32-33,49-54`). `piece_kind` es `varchar(20)`.
- El JSON schema de las rutas acepta `ref` entero de 0 a 99.999.999 (`share/schemas.ts:13-19`). `20261`..`20265` entran de sobra. `invitations.piece_ref` es `int NULL` (`0386_invitations_piece.sql`), así que `utm_content=year-20261` se anota sin cambios (la landing de la 224 solo lee kind y ref).
- `registerPieceKind` lanza si el tipo ya está registrado (`piece-kinds.ts:107-111`); hoy solo registra `invite` (`piece-kinds.ts:127-131`). El validador recibe `(db, ctx, userId, ref)` y debe devolver `true` solo si el `ref` existe y es del alumno (`piece-kinds.ts:92-98`).
- Todo evento pasa por `assertValidPiece` antes de escribir nada (`service.ts:142-153`) y el Aura se acredita en la transacción con `FOR UPDATE` sobre la fila de `share_pieces` solo cuando `firstSharedAt` es null (`service.ts:330-375`); el segundo candado es el UNIQUE del libro por `referenceId = share_pieces.id` (`service.ts:18`, comentario de cabecera). **Esto ya garantiza D-15 para cualquier `ref`: +2 la primera vez de cada `(year, ref)`.**
- `GET /share/context?kind=year&ref=N` devuelve `auraOffer` por pieza: el monto si `first_shared_at` es null, si no `null` (`service.ts:196-217`). La app puede preguntar por cada tarjeta y mostrar la ficha "+2" o el tilde del sketch sin lógica propia.
- El monto lo decide `pieceAuraAmount(kind)` (`piece-kinds.ts:123-125`) con `SHARE_PIECE_AURA.year = null` (`aura/amounts.ts:54-60`). Se llama en `service.ts:198` y `service.ts:324`, siempre con `def.kind`.

**Respuesta:** alcanza un `piece_ref` compuesto, **sin migración**. Codificación recomendada:

| `ref` | Qué es | ¿Suma Aura? |
|-------|--------|-------------|
| `20260` | La entrada: la presentación (floor alcanzado) o la tarjeta de bienvenida (no alcanzado). Es también la clave de "presentada una vez" del aviso | No (sketch: la bienvenida no suma, su botón es "Invitar a entrenar") |
| `20261` | Mi entrenamiento | +2 |
| `20262` | Mi momento | +2 |
| `20263` | Mi camino | +2 |
| `20264` | Más que entrenar | +2 |
| `20265` | Mi 2026 en El Templo (general) | +2 |

Convención `ref = YEAR*10 + n` con `n` de 0 a 5. No colisiona con `week` (YYYYMMDD) ni `month` (YYYYMM) porque el UNIQUE incluye el tipo. [SUPUESTO] que el equipo prefiere esto a `year*100 + n`; es indiferente técnicamente.

**Cambios mínimos de código:**
1. `piece-kinds.ts`: registrar `year` con `validateRef` que (a) acepta solo `Math.floor(ref/10) === YEAR_SUMMARY_YEAR` y `ref%10` en 0..5, (b) para `n = 0` basta con ser alumno adulto (ya garantizado antes), (c) para `n = 1..5` calcula el resumen del alumno y exige que **esa tarjeta exista** (si no, un alumno podría cobrar +2 compartiendo una tarjeta que la app nunca le mostró: mismo riesgo T-223-10). El registro debe vivir en un módulo que se importe siempre (por ejemplo al pie de `piece-kinds.ts`, como `invite`), no en un archivo que nadie importe. Cuidado con importaciones circulares: `year-summary.ts` no debe importar `service.ts`.
2. Aura por `ref`: agregar a `PieceKindDefinition` un campo opcional `awardsAura?(ref: number): boolean` y que `service.ts:198` y `:324` lo consulten (`def.awardsAura?.(ref) ?? true`). Alternativa más chica: `pieceAuraAmount(kind, ref)`. Elegir una; la primera no cambia la firma pública de `pieceAuraAmount`.
3. `SHARE_PIECE_AURA.year: 2` en `aura/amounts.ts:58` y ajustar el comentario de `:51-53`.
4. `ledgerDescription` hoy es un texto fijo por tipo (`piece-kinds.ts:90`): "Compartiste tu resumen del año" sirve para las cinco; no hace falta nombre por tarjeta.
5. Tests existentes que **van a fallar** y hay que actualizar en el mismo commit: `test/unit/share-piece-kinds.test.ts:33` (afirma que `year` no está registrado), `:86` y `:92` (afirman `pieceAuraAmount("year") === null` y `SHARE_PIECE_AURA.year === null`), y `test/share/events.test.ts:369` (el bucle espera 400 para `year` con `ref: 1`; sigue dando 400 con `ref: 1` porque el año no coincide, así que puede quedar si se deja solo `year`/`ref:1` como caso inválido; verificar al escribir). `unit/share-splash-providers.test.ts:49,89` y `unit/share-url.test.ts:35` usan `year` solo como dato y no se rompen.

## Q2. Generador de imagen: qué hay y qué hay que cambiar

**Qué hay [VERIFICADO]:**
- Lienzo 1080x1920 (`piece-layout.ts:23`), todo en píxeles ya multiplicados por 3 desde el sketch 360x640. `layoutPiece(spec, measure)` es puro (`piece-layout.ts:327`); `composePiece` dibuja (`compose-piece.ts:394-429`): `ensureFonts` → fondo → logo → CTA → datos → mapa → JPEG calidad 0,85 y libera el bitmap en el `finally`.
- Contrato `PieceSpec = {key, content:{kicker, hero:{value,unit}, routes[≤4], messageLead}, invite:{code,handle,accesses,compact}, auraOffer}` (`types.ts:31-57`; `piece-spec.ts:21-40`). **No hay lugar para 2-4 datos secundarios, ni para título, ni para el diseño crema.**
- Fuentes: Montserrat 300/600/700/800 y Geologica 400/500/600 por `@fontsource` (`css/app.scss:9-15`). `ensureFonts(specs)` espera a `document.fonts.load` con tope (`canvas-compose.ts:89-108`). **Montserrat 900 no se importa**; `piece-layout.ts:9` ya anotaba "Montserrat no tiene peso 900 en la app: usa 800". El sketch 057 usa 900 para número y títulos.
- Activos: `public/bars-open.webp` (1536x1024, ya en el repo), `public/desafio-aura/el-templo.png` (958x216 RGBA). El logo completo ya lo dibuja `drawLogo` (`compose-piece.ts:209`).
- Ya hay un precedente de `ctx.filter` con detección de soporte (`compose-piece.ts:185-189`, `NO_PHOTO_FILTER` solo `if (filterable)`).
- Cómo se prueba hoy: `__tests__/compose-piece.test.ts` usa un canvas simulado que anota las llamadas (qué texto, con qué fuente, dónde) y verifica que nada se sale del ancho; `piece-layout.test.ts` prueba el layout puro con una medida falsa; `compose-piece-source.test.ts` mira el código fuente. **Nada prueba cómo se ve**: eso es la UAT en teléfono (`223-UAT.md`).

**El contrato visual a dibujar (sketch 057, ronda 4 `.r2`, factor 3)** [VERIFICADO: `index.html` líneas 172-265]:

| Elemento | CSS 360x640 | Lienzo 1080x1920 |
|----------|------------|------------------|
| Fondo | crema `#f2ede5`; tinta `#3d3732` (`pal-calida`), acento `#96593a`, tan `#c9a57c`, label `#4d463f`, Aura `#b08a35` | igual |
| Relieve `bars-open.webp` | `.rel` alto 200, `background-size:170% auto`, posición `4% 0%`, filtro `grayscale(.6) sepia(.28) brightness(1.06) contrast(.96)`, máscara `linear-gradient(180deg,#000 66%,transparent 100%)` | alto 600, ancho 170% (≈1836 px), recortado por la izquierda ~4%; fundido del 66% al 100% de esa altura |
| Bloque de contenido `.cu` | left/right 24, top 162 | x 72, ancho 936, y 486 |
| Logo completo teñido (`.lk`) | 110x25, color tinta | 330x75, **teñido**: dibujarlo en un canvas auxiliar y `source-in` con la tinta (el PNG es RGBA; confirmar el color de origen) |
| Sobretítulo `.kick` | 800 10,5px, `.2em`, acento, margen superior 11 | 800 31,5px, `.2em` |
| Título `.tit` | 800 24px/1,05, `-.01em` | 800 72px |
| Número `.num` | 900 112px/.8, `-.05em` (92px si 5 dígitos, `l5`) | 900 336px (276 px con 5 caracteres) |
| Unidad `.uni` | 800 13px, `.22em`, mayúsculas, acento | 800 39px |
| Datos `.st` | `border-top 1,5px tan`, gap 24; `b` 900 26px, `span` 600 12px Geologica; con 3 datos gap 16 y span 11px; con 4 datos `b` 22px, span 11px, `max-width` 72/100 por ítem | borde 4,5 px; `b` 78px (66 px con 4); `span` 36 px (33 px con 3 o 4) |
| Franja del código `.cod` | desde `top:449` hasta abajo, fondo tinta, texto crema | desde y 1347 hasta 1920 (alto 573); `i` 800 8,5px tan `.2em`; código 900 27px; derecha `gr` 800 12px tan mayúsculas; `p` Geologica 500 10,5px |
| Tarjeta del tiempo (`.num.tm`) | «7 MESES» al tamaño del número, `font-size` 72/66/56 según el largo de la línea (≤6, 7, más caracteres); `uni` = «en El Templo» | 216/198/168 px, `white-space: nowrap`; medir con `measure` y achicar hasta que entre en 936 px |
| Bienvenida (`.frase`) | título 900 37px «Mi camino recién empieza», 1 dato | título 111 px; usa `.st` de 1 ítem |
| Márgenes de Instagram | 250 px arriba y 340 px abajo sobre 1920 | **no poner texto crítico en y < 250 ni en y > 1580**. Ojo: la franja del código (y 1347-1920) cae en parte dentro de los 340 px de abajo; el sketch lo resolvió dejando el código y la línea arriba de y 1580 |

Contenido de la franja del código [VERIFICADO: `banda()` del sketch]:
- Con código: «USÁ EL CÓDIGO» + `FRAN-7K2Q` a la izquierda, «3 sesiones gratis de prueba» a la derecha (el 3 sale de `accessesPerInvitation`), y debajo «En la app, o envialo a @eltemplomdp».
- Sin código: «ESCRIBÍ A» + `@eltemplomdp` (menor, 19px), a la derecha «1 sesión gratis de prueba», y debajo «Y vení a probar El Templo». Ver Q6.

**Qué cambiar (recomendado):**
1. Tipos (API y app, espejo): extender `PieceContent` con campos **opcionales** que no rompen la invitación ni semana/mes: `design?: 'year'`, `title?: string`, `facts?: { value: string; label: string; aura?: boolean; wide?: boolean }[]` (0 a 4). El servidor del año no necesita llenar `PieceContent` (la API devuelve hechos, ver Q3); el contrato extendido es solo de la app. **No tocar `PieceContent` de la API si el splash del año no lo usa**: el aviso del año es la pantalla de presentación (texto), no una imagen.
2. Archivos nuevos, sin tocar los de la 223: `year-layout.ts` (medidas de la tabla + `layoutYearCard(spec, measure)` puro) y `compose-year-card.ts` (dibujo). Reusan `loadImage`, `releaseImage`, `ensureFonts`, `canvasToJpegBlob` de `utils/canvas-compose.ts` y `makeMeasure`/`drawSpaced` de `compose-piece.ts` (hoy son privadas: exportarlas o moverlas a un archivo común; es el único cambio en el archivo de la 223).
3. Relieve: usar `ctx.filter` solo con la detección que ya existe (`compose-piece.ts:185`); sin soporte, aproximar el tono con una capa crema semitransparente (`globalAlpha`) y una pasada con `'saturation'`/`'multiply'`. El fundido se hace con un canvas auxiliar y `destination-in` con un gradiente. [SUPUESTO] que `ctx.filter` falla en algún iOS; el código existente ya se defiende de eso.
4. Un canvas por vez y soltarlo en el `finally` (memoria en iOS, ya documentado en `compose-piece.ts:422-427`). El paginado no debe tener 6 canvas vivos: componer la tarjeta actual y la siguiente, guardar el JPEG como `Blob`/URL de objeto y revocar al salir.
5. Pruebas de la composición: igual que la 223 (canvas simulado: qué texto, qué fuente, que nada pase de los 1080 px, que el código quede arriba de y 1580, que el número 5 dígitos achique). **El aspecto real solo se mira en teléfono** (UAT).

## Q3. API del resumen

### Dónde y cómo [recomendación]
- **Ruta nueva** `GET /api/members/share/year` dentro de `shareMemberRoutes` (`share/routes.ts:172`), no una ampliación de `/share/context` (ese endpoint es por pieza y devuelve 6 claves fijas exigidas por el esquema, `share/schemas.ts` `shareContextResponseSchema`). Mismo `onRequest` (`authenticate` + `attachCountryScope`), mismo `assertTenant(request.scope, "share.member.year")`, `config.rateLimit` nuevo `RATE_LIMITS.shareYear` en `shared/rate-limits.ts` junto a `shareContext` (`:96`). El alumno sale **siempre** de `request.user` (patrón `routes.ts:193-196`).
- **Cálculo al vuelo, sin guardar.** Es un alumno por pedido, índices existentes (`completed_sessions_user_idx`, `completed_sessions.date` idx; UNIQUE `(tenant_id,user_id,day_id)`: `db/schema/completed-sessions.ts` índices). D-12 acepta que los números no sean estrictamente exactos.
- **Respuesta (hechos, no textos):** `{ year, eligible, reachedFloor, entry:'presentation'|'welcome', tenureMonths|null, cards:[{ n:1..5, ref, facts:{…} }] }`. Los textos los arma la app (como `build-invite-piece.ts`).
- **Una función pura** `buildYearSummary(rows)` en `share/year-summary-rules.ts` recibe filas ya leídas y devuelve qué tarjetas existen y con qué hechos (umbrales de Q4); **una función con consultas** `loadYearSummary(db, ctx, userId, tz)` en `share/year-summary.ts`. La ruta, el `validateRef` y el proveedor del aviso llaman a las dos.

### Definición de sesión y consultas (D-12) [todas con `tenantWhere`]
| Dato | Fuente | Cómo |
|------|--------|------|
| Sesiones, semanas, semana récord, día de la semana, sedes | `completed_sessions` (la fuente de Mi Templo: `progression/routes.ts:87-96,221`) | Una consulta: `date`, `branch_id` donde `user_id = alumno`, `tenant_id`, `date BETWEEN 'YYYY-01-01' AND 'YYYY-12-31'`. Todo el resto se calcula en Node sobre ≤ ~200 filas. `date` ya es la fecha local (texto), así que **el día de la semana y las semanas lunes-domingo no necesitan zona horaria** |
| Hora / franja | `attendance` + `schedules.start_time` | `attendance.session_date` y `schedule_id` (`db/schema/attendance.ts:46-47`), `schedules.start_time` (texto `HH:MM` de la clase en hora de la sede; el relevamiento usó este campo). Deduplicar por fecha (60 días con doble fila). Las sesiones hechas solo con la app no tienen hora y quedan fuera de este dato (no afecta el conteo) |
| Aura del año | `aura_transactions` con `earnedRowsFilter()` (`aura/earned.ts`, mismo filtro que el número del encabezado de Mi Templo) y `created_at` dentro del año | El primer movimiento del libro es del 2026-03-18 [VERIFICADO: relevamiento q4], así que para 2026 coincide con "Aura ganada" de Mi Templo |
| Registros del día | `check_in_responses` (`db/schema/check-in-responses.ts`: 3 preguntas por día, `date` texto) | `COUNT(DISTINCT date)` por alumno y año; datos desde 2026-03-29 |
| Aura que di / recibí | `aura_gifts` (`db/schema/aura-gifts.ts:49-`: `giver_user_id`, `receiver_user_id`, `amount`, `aura_gift_status` `vigente`/`anulado`) | `SUM(amount)` donde el alumno es quien da (o recibe) y `status = 'vigente'`. **Solo sumas, nunca nombres** (criterio de Franco del 12-08, comentario de `olimpo-breakdown.ts:5-8`). Distinto del libro, donde "Aura dada" es el punto que cobra quien regala (`gift-rules.ts:130-141`) |
| Actividades con Aura | libro `aura_transactions` | Ver Q4 y pregunta abierta 3 |
| Tiempo en El Templo | `users.created_at` | Mismo origen que `memberSince` de Mi Templo (`auth/routes.ts:1304`); la app lo formatea con `utils/tenure.ts` (`formatTenure`, `:16`) en el encabezado. Calcular **en meses completos con la misma regla** y no inventar otra |
| Sedes | `branches` por `completed_sessions.branch_id` | Nombre por calle: `COALESCE(branches.public_name, branches.name)` (precedente 224: `public_name` ya trae la calle, mig `0271_seed_branches_web.sql`) |

### Zona horaria, menores y piso
- Zona: la sede del alumno (`resolveShareViewer`, `share/service.ts:101-127`: `branches.timezone`, default `DEFAULT_TENANT_TIMEZONE`). Solo hace falta para "hoy" (año vigente, fin de la ventana). Hora y día salen de textos locales, sin `CONVERT_TZ` (el relevamiento tampoco lo usó).
- Menores y no-alumnos: ya se cortan antes de todo con `resolveEligibleViewer` (`service.ts:130-139`); sin fecha de nacimiento cuenta como adulto. La ruta nueva debe usar esa misma guarda y responder `eligible:false` sin datos (patrón de `getShareContext`, `service.ts:168-169`).
- Piso: `sesiones del año >= 10` (D-13). En pausa cuentan como activos (D-14): no se mira la suscripción.
- **Ventana del año:** `YEAR_SUMMARY_YEAR = 2026` como constante del servidor; fecha desde `2026-01-01` hasta `2026-12-31` (así no crece en 2027). Mi Templo cuenta toda la historia (19 alumnos difieren, relevamiento §1): aceptado por D-12; anotarlo en el UAT.

### Gates de tenancy
- **Tabla nueva: no hay** (sin migración), así que **no se tocan** los 5 conteos fijos (`GYM_OWNED_TABLES` 148, `schemaTables` 153, `gymOwnedChecked` 148: valores al cierre de la 224, re-verificar).
- **Ruta nueva: sí.** Entrada en `test/tenant-manifest.ts` junto a `:1302-1303` (`"GET /api/members/share/year": { categoria: "tenant-scoped" }`) y subir `ENTRADAS_BASELINE` de **656 a 657** en `test/tenancy/iso-01-manifiesto.test.ts:563` [VERIFICADO el 656 actual]. Las rutas de `share` no tienen caso ISO-03 hoy (búsqueda `members/share` en `test/`: solo manifiesto y 3 tests de share), así que no se agrega ISO-03 por analogía [SUPUESTO que la batería no lo exige; si CI lo pide, es un caso más].
- `pnpm lint:tenant` debe dar 0 y no sumar nada a `tenant-lint-allowlist.json`: toda consulta con `tenantWhere`/`tenantValues`.
- Nada nuevo en `test/helpers.ts` `TABLES_TO_CLEAN` (no hay tabla).

## Q4. Umbrales propuestos (a discreción de Claude)

Apoyados en el relevamiento (926 activos; p10/p50/p90 de sesiones 4/35/91; semanas 3/17/30; día favorito: peso mediano 33%, p90 53%, 26% de empates, 541 de 724 con 10+ asistencias tienen un día favorito de menos del 40%; franja: peso mediano 87%, p10 53%, 28 empates; mañana 371, tarde 288, noche 257).

| Dato | Regla propuesta | Por qué |
|------|-----------------|---------|
| Piso | `>= 10` sesiones del año | D-13 |
| Semana récord (tarjeta 1) | mostrar si récord `>= 2` | Un "récord" de 1 sesión no es un logro; con 10+ sesiones casi todos pasan |
| Semanas (tarjeta 1) | mostrar siempre (con 10+ sesiones hay al menos 2 semanas) | |
| **Día favorito claro** | único primer lugar **y** `>= 40%` de las sesiones **y** `>= 6` sesiones ese día **y** ventaja `>= 2` sesiones sobre el segundo | Con el 33% mediano y 26% de empates, un corte más bajo mostraría un día casi azaroso; con 40% lo muestran ~1 de cada 4 de los de 10+ (183 de 724 por la cuenta del relevamiento), y es el que "se siente" verdadero. Alternativa más generosa: 35% [SUPUESTO] |
| **Hora / franja** | Hero = hora de inicio de clase más frecuente si pesa `>= 40%` de las sesiones con horario y `>= 5` veces; si no, franja (mañana antes de las 11, tarde de 11 a 19, noche desde las 19) si pesa `>= 60%`; si no hay ninguna, **no hay tarjeta 2** | Franja pesa 87% de mediana (p10 53%): se sostiene casi para todos; la hora exacta no se midió [SUPUESTO] |
| **Madrugador / nocturno** | línea extra si `>= 10` sesiones y `>= 40%` caen antes de las 8:00 (madrugador) o desde las 20:00 (nocturno) | Evita decir "madrugador" por 3 clases sueltas. No se midió la distribución de horas extremas: **medir en la Wave 0 con `prodq.sh` (solo lectura)** antes de fijar |
| Tarjeta 2 "casi vacía" | existe solo si tiene hero (hora o franja) **y** al menos 1 dato más (día o madrugador/nocturno) | Reproduce el boceto: al alumno justo en el piso (12 sesiones) no le aparece |
| Tarjeta 3 (tiempo) | existe si `tenureMonths >= 2` y `users.created_at` no es el día de importación `2026-03-16`; si el tiempo no se puede decir pero entrenó en más de una sede, no hay hero y **no hay tarjeta** | Cero meses = "dato en cero" (D-02); 5 activos importados el 03-16 mostrarían 9 meses falsos (relevamiento §3) |
| Sedes (tarjeta 3) | línea de sedes solo si `> 1` sede; nombres por calle si son hasta 3, solo el número si son más (máx. observado 6) | 230 de 926 pasaron por más de una sede |
| Tarjeta 3, unidad | `meses` hasta 23; desde 24, `años` (`floor`) | D-24: «7 MESES», «3 AÑOS». Reutilizar la regla de meses de `utils/tenure.ts` |
| Tarjeta 4 "casi vacía" | existe si `actividades + registros del día >= 5` | Es la regla del boceto (`model('mas')`); 338 de 926 usaron el registro del día 5 veces o más. Cada renglón (actividades, registros, dado, recibido) se muestra solo si `> 0` |
| Registros del día | renglón si `>= 1` (la tarjeta exige 5 en total) | |
| Tarjeta 5 general | existe si hay al menos las sesiones + 2 datos más de las otras (semanas, hora, tiempo, Aura) | D-08: "lo principal de las otras cuatro". Con el piso casi siempre hay sesiones, semanas y Aura |
| Bienvenida | `< 10` sesiones: hero «N semanas en El Templo» (o «N meses»), sin ese dato si la antigüedad es de 0 | Edge: alumno recién llegado con 0 semanas → solo la frase y el botón |

Quién cuenta como "actividad con Aura" (D-07): propuesta mínima y explicable — filas netas del libro de tipo `encuentro`, `challenge`, `extra_block`, `stretch`, `goal_plan_completion`, `program_week_completion` (los grupos que `olimpo-breakdown.ts:68-76` ya separa de la asistencia y el entrenamiento en clase), **sin** `attendance`, `training_completion`, `streak_bonus`, `social`, `onboarding_completion`, `tenure_milestone`, `profile_photo`, `referral`, `subscription_discount` ni los ajustes. Nombre en la tarjeta: «actividades con Aura». Franco dijo "como los eventos especiales", pero hoy un solo encuentro está cargado (2026-12-03) y los eventos especiales no tienen un indicador propio en `attendance`: **confirmar con Franco** (pregunta 3).

## Q5. Flujo en la app

**Qué existe [VERIFICADO]:**
- Aviso: la cola del servidor `resolvePrompt` pone la pieza lista después del vencimiento del plan y antes de los avisos del staff (`communications/prompt-service.ts:150-165`, variante `share_piece`). El proveedor se registra con `registerSplashProvider(kind, provider)` (`splash-providers.ts:69-80`); el registro arranca vacío (`:63`); `resolveSplashPiece` corta a menores (`:119-120`), **ejecuta todos los proveedores** (`:122-133`) y recién después descarta los ya presentados (`:136-153`).
- App: `SharePieceSplash.vue` está montado en `layouts/MainLayout.vue:223`; `useAvisosStore` tiene la variante (`stores/useAvisosStore.ts:45,58,108-110`). El splash existente muestra **una imagen compuesta + botón Compartir + `AuraPickup`**, manda `presented` al mostrar y reintenta (`modules/share/present-piece.ts:31-53`).
- Compartir: `runShare` (`share-flow.ts:73`), `fetchShareContext(key)` (`share-api.ts:37`), `postShareEvent` (`:44`), `AuraPickup.vue`, `useSharePieceStore.open(piece)` + ruta `/compartir` (`router/routes.ts:127-131`) → `pages/SharePage.vue` (708 líneas; foto, interruptor de código, mapa).

**Recomendación:**
1. **Aviso:** `registerSplashProvider('year', …)` devuelve `SplashPiece{kind:'year', ref:20260, title, subtitle, content}` solo si el alumno llegó al piso. El `content` puede ir vacío: la app, al ver `kind === 'year'`, **no compone imagen**: muestra la presentación de D-27 («TU 2026 EN EL TEMPLO» / «Este 2026 lograste más de lo que creés.» / «Clase a clase…») con el botón «Ver mi 2026», que navega a `/mi-2026`. Hay que ramificar `SharePieceSplash.vue` por `kind` (hoy asume imagen). El evento `presented` ya hace que salga una sola vez. **Cuidado de rendimiento**: el proveedor debe empezar con 1 consulta barata a `share_pieces` (¿ya presentada `year/20260`?) y 1 `COUNT` de sesiones, y salir antes de calcular nada; si no, se paga el cálculo completo en cada apertura de la app de ~900 alumnos (`splash-providers.ts:122-133`).
2. **Quien no llega al piso:** el sketch le muestra la bienvenida con «Todavía no llegás a las 10 sesiones del resumen» y «Invitar a entrenar». La presentación de D-27 ("lograste más de lo que creés") no le cabe. **Recomendado: sin aviso a pantalla completa; la bienvenida vive en la entrada de Mi Templo** (pregunta 2).
3. **Dónde queda después:** una fila/tarjeta «Mi 2026 en El Templo» en Mi Templo (`modules/progression/pages/MiTemplo.vue`) que abre `/mi-2026`. El lugar exacto dentro de la página lo decide el planificador leyendo `MiTemplo.vue`: [SUPUESTO] que hay sitio sin tocar el encabezado. Debe verse mientras `GET /share/year` diga `eligible:true`; para menores y no-alumnos no se pinta.
4. **Pantalla nueva `pages/Mi2026Page.vue`** (ruta `mi-2026` junto a `compartir`), estados: presentación → tarjetas → cierre (D-25, sketch ronda 4 vista «En la app»). Paginado con barras de avance arriba (el sketch anota «dar contraste a la barrita de avance sobre el relieve claro»), fichas «+2»/tilde por tarjeta, contador «✦ 4 / 10» y línea al pie (copiar los textos de `appScreen()` del sketch). Para cada tarjeta: `fetchShareContext({kind:'year', ref})` da `code`, `shareUrl`, `instagramHandle`, `accessesPerInvitation`, `auraOffer`; `composeYearCard` hace la imagen; `runShare` comparte; `AuraPickup` muestra el +2.
5. **Interruptor «con / sin mi código» (D-03):** no existe fuera de `SharePage`; hay que traerlo a `/mi-2026` (un solo control para todas las tarjetas, apagado/encendido sin guardar, como `withCode` en `SharePage.vue`).
6. **Cierre:** «Que el 2027 nos encuentre entrenando.» con los botones «Compartir mi 2026» (lleva a la tarjeta general) y «Volver a Mi Templo».
7. **Salir/entrar:** al cerrar sesión, `useSharePieceStore.reset()` ya está cableado; la pantalla nueva no guarda nada en el store (soltar las URL de objeto al salir; composables con `cleanup()` y sin `onUnmounted`, CLAUDE.md).

## Q6. D-20: la línea sin código

**Dónde está [VERIFICADO]:** `el-templo-app/src/modules/share/share-copy.ts`: `accessesTail` (`:19`) y `inviteLineSegments(invite)` (`:29`). Con código y cuenta: «Usá el código X en la app o envialo a @cuenta» + cola «para tener N sesiones gratis de prueba» (N = `accessesPerInvitation`, hoy 3). **Sin código y con cuenta**: «Escribile a @cuenta» + (`compact` ? « y vení a probar» : cola de N sesiones). `PieceInvite.compact` es `true` solo para la pieza de invitación, que ya dice las sesiones en el número grande (`build-invite-piece.ts:71-82`, hero `value = accesses`, unidad «sesiones gratis de prueba»). Los tests de la línea están en `__tests__/share-copy.test.ts` (`:33` afirma «para tener 1 sesión gratis de prueba»).

**Qué implica el cambio a «Escribí a @eltemplomdp» + 1 sesión:**
1. `inviteLineSegments` sin código: «Escribí a @cuenta» (voseo correcto, D-20 y sketch: «ESCRIBÍ A», no «Escribile a») y «1 sesión gratis de prueba» **fija**, no `accessesPerInvitation`. Actualizar `share-copy.test.ts`.
2. **Pieza de invitación con el código apagado:** el número grande dice «3 sesiones gratis de prueba» (viene de `accesses`) pero la línea diría «1 sesión». Hay que cambiar el hero a «1» cuando `invite.code === null` (en `buildPieceSpec`, `piece-spec.ts:21-40`, o reconstruyendo el contenido en `SharePage`). **Es una incoherencia visible que el plan tiene que cerrar**; si no, la pieza se contradice a sí misma.
3. Semana y mes (223) llevan la misma línea: con el cambio, sin código ya no ofrecen 3 sesiones. Es lo pedido ("revisar si también cambia"): se recomienda que **cambie en todas** por coherencia con la franja del sketch.
4. **La promesa no tiene respaldo en el sistema:** la carga asistida de la 224 (D-13) crea una invitación con los accesos de la configuración del país (3). Nada entrega "1 sesión" cuando alguien escribe a Instagram. Es proceso del staff, no código: **pregunta 1 a Franco**.
5. El ancho: «Escribí a @eltemplomdp» y la cola caben en la franja crema/oscura del diseño C (izquierda `i` + `b` 19 px, derecha `gr`), ya probado en el sketch.

## Architecture Patterns

### System Architecture Diagram

```
 Abrir la app (alumno adulto, rol member)
        |
        v
 GET /communications/me/prompt?pieces=1
        |  prompt-service.resolvePrompt -> resolveSplashPiece
        |  proveedor 'year': 1 consulta barata (presentada?) + COUNT sesiones >= 10
        v
 SplashPiece{kind:'year', ref:20260} ---> SharePieceSplash: PRESENTACION (D-27)
        |  evento 'presented' (reintenta 3 veces)        |
        |                                                v  boton "Ver mi 2026"
        |                                          /mi-2026  (tambien desde Mi Templo)
        v                                                |
 share_pieces(year,20260).first_presented_at            v
                                          GET /api/members/share/year
                                            resolveEligibleViewer (adulto, member)
                                            loadYearSummary: completed_sessions, attendance+schedules,
                                            aura_transactions, aura_gifts, check_in_responses, branches
                                            buildYearSummary (umbrales puros) -> hechos por tarjeta
                                                         |
                          app: textos (year-copy.ts) + year-layout + compose-year-card (canvas 1080x1920)
                                                         |
              por tarjeta: GET /share/context?kind=year&ref=2026n  -> code, shareUrl, handle, auraOffer
                                                         |
                       runShare -> menu del telefono ; POST /share/events {shared}
                                                         |
                       validateRef('year') -> la tarjeta existe para el alumno
                       transaccion FOR UPDATE: +2 Aura la primera vez (aura_transactions)
                                                         v
                                             pantalla de CIERRE (D-27)
```

### Recommended Project Structure
```
el-templo-api/src/modules/share/
├── year-summary-rules.ts   # umbrales y armado de tarjetas, PURO (sin base)
├── year-summary.ts         # consultas (tenantWhere) + loadYearSummary
├── year-piece.ts           # registerPieceKind('year') y registerSplashProvider('year')
├── piece-kinds.ts          # importa year-piece al pie (como invite); campo awardsAura
├── routes.ts               # + GET /year
└── schemas.ts              # + getShareYearSchema
el-templo-app/src/modules/share/
├── year-layout.ts          # medidas del diseno C, PURO
├── compose-year-card.ts    # canvas
├── year-copy.ts            # textos de datos, presentacion, cierre, bienvenida (PURO)
├── year-api.ts             # fetchYearSummary
└── components/YearCardPager.vue
el-templo-app/src/pages/Mi2026Page.vue
```

### Pattern 1: hechos en el servidor, palabras en la app
Igual que la invitación (`build-invite-piece.ts`): el servidor decide **qué existe** (null = no aparece) y la app decide **cómo se dice** («1 sesión» / «12 sesiones», «mi día», «7 MESES»). Un dato en null no genera renglón (D-02).

### Pattern 2: una validación, tres usos
`buildYearSummary` (puro) alimenta la ruta, el `validateRef` y el proveedor: la tarjeta que no existe en la ruta tampoco es válida para cobrar Aura.

### Anti-Patterns to Avoid
- **Calcular el resumen completo en el proveedor del aviso:** corre en cada apertura (`splash-providers.ts:122-133`).
- **Texto en la API:** duplica el copy y obliga a un deploy de API para cambiar una frase.
- **Contar `attendance` en vez de `completed_sessions`:** 17 alumnos difieren en más de 2 (relevamiento §1).
- **`ctx.filter` sin detección** y **6 canvas vivos a la vez** (iOS).
- **Poner el código o texto crítico dentro de los márgenes de Instagram** (250 arriba, 340 abajo).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Aura "una vez por pieza" | un contador propio | `recordShareEvent` + `share_pieces` + UNIQUE del libro | ya resuelve concurrencia y doble toque (`service.ts:315-375`) |
| Link y utm | armar URL a mano | `buildPieceShareUrl` (`share-url.ts:15`) | ya trae `utm_content=year-<ref>` |
| "Aura ganada" | otra suma del libro | `earnedRowsFilter()` (`aura/earned.ts`) | igual al número del encabezado |
| Menores / rol | otra edad | `resolveEligibleViewer` / `isMinor` (`community-visibility.ts:46`) | fecha local de la sede, sin fecha = adulto |
| Compartir con el menú del teléfono | `@capacitor/share` directo | `runShare` / `sendImage` | maneja descarga, cancelado y archivo temporal |
| Cargar imágenes/fuentes/JPEG | `new Image()` suelto | `loadImage`, `ensureFonts`, `canvasToJpegBlob`, `releaseImage` | timeouts y liberación en iOS |
| Antigüedad | otra cuenta de meses | `utils/tenure.ts` (`formatTenure`) | que «7 meses» coincida con el encabezado |
| Nombre de sede | `branches.name` | `COALESCE(public_name, name)` | sedes siempre por calle |

**Key insight:** casi todo lo difícil (concurrencia, privacidad de menores, Aura única, link) ya está resuelto en la 223. Lo nuevo de verdad es el cálculo, los umbrales y el dibujo.

## Common Pitfalls

### Pitfall 1: la bienvenida (`20260`) sumaría Aura
**What goes wrong:** `pieceAuraAmount` mira solo el tipo; con `year = 2` la entrada también suma +2. **How to avoid:** `awardsAura(ref)` (Q1). **Warning signs:** un test de `shared` sobre `ref 20260` que acredita 2.

### Pitfall 2: un alumno cobra Aura por una tarjeta que no tiene
**What goes wrong:** `validateRef` solo chequea que el año coincida. **How to avoid:** que `validateRef` recalcule la existencia de la tarjeta (Q1.1). **Warning signs:** `POST /share/events {kind:'year', ref:20264, event:'shared'}` devuelve `auraAwarded:2` para alguien sin tarjeta 4.

### Pitfall 3: el proveedor del aviso paga todo el cálculo en cada apertura
Ver Q5.1.

### Pitfall 4: tests que afirman "year no suma / no está registrado"
Cuatro aserciones (Q1.5). Actualizar en el mismo commit; si no, CI rojo.

### Pitfall 5: ENTRADAS_BASELINE
Una ruta nueva exige entrada en `tenant-manifest.ts` y 656 → 657; `tsc` y `lint:tenant` no lo detectan. **Warning signs:** `grep -rn "ENTRADAS_BASELINE" el-templo-api/test`.

### Pitfall 6: Montserrat 900
El sketch está en 900; en la app no se carga. Dos caminos: (a) importar `@fontsource/montserrat/900.css` en `app.scss` (sin dependencia nueva, pero suma un archivo de fuente al bundle de la app y toca el CSS global), o (b) usar 800 como hizo la 223. **Recomendado (b) para el número, salvo que Franco quiera el 900 al mirar la UAT;** si se elige (a), agregar `800 Npx Montserrat` → `900` en `fontSpecs()` para que `ensureFonts` espere el peso. En canvas, una fuente no cargada cae sin avisar a otra y la tarjeta sale con la tipografía equivocada.

### Pitfall 7: los números cambian entre abrir y compartir
El cálculo es al vuelo y el Aura de compartir entra al libro (`manual_adjustment`/`share_piece`, que **sí** cuenta como "ganada" en `earnedRowsFilter`): el número de Aura de la tarjeta 4 puede subir +2 después de compartir otra tarjeta. Aceptable (D-12); si molesta, excluir `reference_type = 'share_piece'` del Aura del año.

### Pitfall 8: la imagen del relieve y el logo
El PNG del logo es RGBA; para teñirlo a tinta hay que usar un canvas auxiliar y `source-in`. Si el PNG original es blanco, el tinte sale parejo; si no, comprobarlo. `bars-open.webp` pesa 1536x1024: decodificar y soltar rápido.

### Pitfall 9: alumnos importados el 2026-03-16 y 3 meses de antigüedad
5 activos con antigüedad falsa de 9 meses: ocultar el tiempo (Q4). 3 con 0 meses entre los de piso: la tarjeta 3 no aparece.

### Pitfall 10: migraciones y numeración (por si se agregara una)
**No se necesita ninguna.** Si el plan cambiara de idea, el número libre es **0387** en este worktree (`el-templo-api/src/db/migrations/0386_invitations_piece.sql` es la última); `origin/master` y `origin/staging` locales llegan a **0381** (sin hacer fetch: re-verificar con `git fetch` + `git ls-tree` antes de escribir) y todos los demás worktrees llegan a 0381 como máximo salvo el tren v6.1 y los de 192.x, cuyas migraciones están en otra numeración reservada [VERIFICADO el barrido de `git worktree list`: ninguno pasa de 0381 salvo este]. Sin `;` en comentarios SQL, SQL y schema en el mismo commit, nunca `drizzle-kit migrate`.

## Code Examples

### Registro del tipo `year` (forma, sigue el de `invite`, `piece-kinds.ts:127-131`)
```typescript
// Source: patrón de el-templo-api/src/modules/share/piece-kinds.ts (invite)
registerPieceKind({
  kind: "year",
  ledgerDescription: "Compartiste tu resumen del año",
  validateRef: async (db, ctx, userId, ref) => {
    const n = ref % 10;
    if (Math.floor(ref / 10) !== YEAR_SUMMARY_YEAR || n > 5) return false;
    if (n === 0) return true; // entrada: presentacion o bienvenida
    const summary = await loadYearSummary(db, ctx, userId);
    return summary.cards.some((card) => card.n === n);
  },
  awardsAura: (ref) => ref % 10 !== 0,
});
```

### Proveedor del aviso con corte barato (forma)
```typescript
// Source: contrato SplashProvider de splash-providers.ts:57-61
registerSplashProvider("year", async (db, ctx, userId) => {
  if (await wasYearEntryPresented(db, ctx, userId)) return null; // 1 consulta
  if ((await countYearSessions(db, ctx, userId)) < YEAR_SUMMARY_FLOOR) return null;
  return { kind: "year", ref: YEAR_ENTRY_REF, title: "", subtitle: "", content: EMPTY_CONTENT };
});
```

### Umbral del día claro (puro, forma)
```typescript
export function clearFavoriteWeekday(counts: readonly number[]): number | null {
  const total = counts.reduce((a, b) => a + b, 0);
  const sorted = [...counts].map((n, day) => ({ n, day })).sort((a, b) => b.n - a.n);
  const [first, second] = sorted;
  if (!first || first.n < 6 || first.n / total < 0.4) return null;
  if (second && first.n - second.n < 2) return null;
  return first.day;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| ROADMAP criterio 2: "dice su período" | Números a secas, sin "desde mayo" | D-11 | Ninguna tarjeta lleva período |
| Criterio 3: "cada número coincide con Mi Templo" | Una definición de sesión, sin exactitud estricta | D-12 | Alcanza `completed_sessions` del año |
| Criterio 6: 30 resúmenes a ojo + grupo chico | Revisión liviana y salida a todos | D-17 | Sin grupo de ensayo ni flag por alumno |
| «Mi año en El Templo» | «Mi 2026 en El Templo» | D-23 | Sobretítulo y título de la general |

**Deprecated/outdated:** `PieceContent.routes` y el mapa del cuerpo no se usan en el resumen del año (227).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `ref = YEAR*10 + n` con `n=0` como entrada sin Aura | Q1 | Si Franco quiere que la presentación también sume o que la bienvenida suba Aura, cambia `awardsAura` |
| A2 | La bienvenida no suma Aura | Q1 | El boceto dice que no ("la invitación simple no suma, supuesto de la 223"); confirmar |
| A3 | Sin aviso a pantalla completa para quien no llega al piso | Q5 | El milestone dice "conoce igual la función de compartir": si Franco quiere aviso también para ellos, la bienvenida pasa a splash |
| A4 | Umbral del día favorito 40% / 6 veces / ventaja 2 | Q4 | Pocos alumnos verán «mi día» (~1 de 4); con 35% lo verían más pero menos verdadero |
| A5 | Hora exacta `>= 40%` y franja `>= 60%`; madrugador `>= 10` sesiones y `>= 40%` antes de las 8 | Q4 | No se midió la distribución de la hora exacta ni de las horas extremas |
| A6 | "Actividades con Aura" = encuentro, challenge, extra_block, stretch, goal_plan_completion, program_week_completion | Q4 | Franco dijo "eventos especiales"; el conteo puede no ser lo que imagina |
| A7 | "Aura que di / recibí" = suma de `aura_gifts.amount` vigentes, no el libro | Q3 | Si Franco quiere el punto que cobra quien regala, es otra cuenta |
| A8 | Hora de la clase (`schedules.start_time`) y no la hora real de llegada | Q3 | "Mi hora de entrenar" sería la de la clase |
| A9 | El texto de la franja y los números salen de la app; el servidor devuelve hechos | Q3 | Si se prefiere texto en el servidor, cambia el contrato |
| A10 | `ctx.filter` puede faltar en algún iOS | Q2 | Si falta y no hay fallback, el relieve sale sin el tono cálido |
| A11 | La entrada a Mi Templo cabe sin tocar el encabezado | Q5 | Puede exigir tocar `MiTemplo.vue` más de lo previsto |
| A12 | Las rutas `share` no requieren caso ISO-03 | Q3 | Si CI lo exige, un caso más de batería |
| A13 | Montserrat 800 para el número (en vez de 900) | Pitfall 6 | La tarjeta se ve algo menos "pesada" que el sketch |
| A14 | El aviso se ofrece hasta fines de enero de 2027; el resumen queda en Mi Templo | Q5 | Sin decisión de Franco sobre hasta cuándo se muestra |
| A15 | Cuántos alumnos pasan cada umbral | Q4 | Hay que medirlo antes de fijar (Wave 0) |

## Open Questions (RESOLVED)

1. **¿"1 sesión gratis de prueba" es una promesa real?**
   - Sabemos: D-20 lo pide; la carga asistida de la 224 usa los accesos de la configuración (3), y el link del código también.
   - No sabemos: quién y cómo entrega esa 1 sesión cuando alguien escribe a @eltemplomdp.
   - Recomendación: preguntar a Franco; si es proceso del staff, anotarlo en el UAT; el código solo cambia el texto.
2. **¿Qué ve quien no llega a 10 sesiones al abrir la app?** Recomendado: nada a pantalla completa; entrada en Mi Templo con la bienvenida. Confirmar.
3. **¿Qué cuenta como "actividad con Aura"?** Propuesta en Q4. Franco habló de "eventos especiales" y hoy casi no hay datos de eso.
4. **¿Hasta cuándo se ofrece el resumen?** Sin fecha de estreno (decisión de Franco), pero conviene saber si en enero de 2027 el aviso sigue y si «Mi 2026» queda para siempre en Mi Templo.
5. **Montserrat 900 sí o no** (Pitfall 6): decide Franco al ver la UAT.
6. **La pieza de invitación con el código apagado** debe decir «1 sesión» (Q6.2): confirmar que es lo que quiere en todos los canales, no solo en el resumen.

## Environment Availability

Fase de código y configuración sin dependencias externas nuevas. Los tests de integración de la API necesitan MySQL y **corren solo en CI** (no en este entorno); no se verificó la disponibilidad local de MySQL porque la regla de la cadena prohíbe correrlos. Las consultas de medición de Wave 0 usan `.docs/tools/prodq.sh` (solo lectura) y las ejecuta quien lo autorice, no esta investigación. `vue-tsc` no está en `el-templo-app/node_modules`: el chequeo de tipos de la app va por `.docs/tools/check.sh app` (usa el de `el-templo-web`).

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework API | Vitest contra MySQL real (`eltemplo_test`), `test/helpers.ts` y `test/share/_helpers.ts`; la integración corre **solo en CI** |
| Unit API | `el-templo-api/vitest.config.unit.ts` (`test/unit/**/*.test.ts`), corre local sin base |
| Framework app | Vitest, `environment: 'node'`; se corre local de a un archivo, en primer plano |
| Quick run (API unit) | `cd /home/franco/projects/et-compartir-logros/el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/<archivo>.test.ts` |
| Quick run (app) | `cd /home/franco/projects/et-compartir-logros/el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/<archivo>` |
| Tipos | `bash /home/franco/projects/et-compartir-logros/.docs/tools/check.sh <api\|app\|admin>` debe terminar en `nuevos 0` (bases 224: api 5, app 21, admin 43; **re-guardar con `--base` antes de empezar**) |
| Tenancy local | `cd el-templo-api && timeout 300 pnpm lint:tenant` = 0, sin entradas nuevas en `tenant-lint-allowlist.json` |
| Lint | app: `node_modules/.bin/eslint -c ./eslint.config.js <archivos>`; API: `prettier --check` (+ script `lint` del `package.json`) |
| Full suite | CI (lo informa Franco; no se consulta GitHub; CI verde no autoriza push) |

### Phase Requirements → Test Map

| Req | Behavior | Test Type | Automated Command | File Exists? |
|-----|----------|-----------|-------------------|-------------|
| YR-02 | `buildYearSummary`: piso 10, día claro (empate, 39% vs 40%, 5 vs 6 veces), hora/franja, madrugador, tarjeta 2/4 "casi vacías", semana récord, sedes, tiempo (0, 1, 2 meses, ≥24 → años, importado 03-16) | unit API | `test/unit/share-year-summary-rules.test.ts` | ❌ Wave 0 |
| YR-02 | Semanas lunes-domingo y récord a partir de fechas, borde de año (31/12, 01/01, semana que cruza) | unit API | mismo archivo | ❌ Wave 0 |
| YR-03 | `GET /share/year`: adulto con 12 sesiones → solo tarjetas válidas; con 9 → `welcome`; menor y no-member → `eligible:false` sin datos; sin fecha de nacimiento = adulto; pausa cuenta; aislamiento entre gimnasios | integración (CI) | `test/share/year.test.ts` | ❌ Wave 0 |
| YR-02 | Una sola definición: las sesiones de la respuesta = `stats.totalSessions` de `GET /progression/stats` en un alumno de ese año; doble check-in el mismo día no suma dos | integración (CI) | `test/share/year.test.ts` | ❌ Wave 0 |
| YR-01 | `validateRef('year')`: año distinto, `n>5`, tarjeta que no existe → 400; `n=0` válido | integración (CI) | `test/share/year-events.test.ts` | ❌ Wave 0 |
| YR-01 | Aura: `shared` en `20261` acredita 2 la primera vez y 0 la segunda; dos pedidos a la vez → un solo movimiento; `20260` no acredita; 5 tarjetas = 10; módulo de gamificación apagado → 0 | integración (CI) | `test/share/year-events.test.ts` | ❌ Wave 0 |
| YR-01 | Aura por `ref`: `awardsAura`, `SHARE_PIECE_AURA.year === 2` | unit API | `test/unit/share-piece-kinds.test.ts` (ampliar) | ✅ ampliar (líneas 33, 86, 92) |
| YR-01 | `events.test.ts:369` sigue en 400 para `year` con `ref:1` | integración (CI) | `test/share/events.test.ts` | ✅ revisar |
| YR-05 | Proveedor `year`: devuelve la entrada solo con piso alcanzado y no presentada; menores no; gana el período más largo; corte barato (no calcula si ya presentada) | unit + integración | `test/unit/share-splash-providers.test.ts` (ampliar), `test/share/splash-prompt.test.ts` (ampliar) | ✅ ampliar |
| Tenancy | Manifiesto: entrada nueva y `ENTRADAS_BASELINE` 657 | tenancy (CI) | `test/tenancy/iso-01-manifiesto.test.ts` | ✅ actualizar |
| YR-04 | `year-layout`: medidas de la tabla, número de 5 caracteres achica, tarjeta del tiempo «7 MESES»/«3 AÑOS» entra en 936 px, nada pasa de 1080 ni queda texto crítico en y > 1580 o < 250 | unit app | `src/modules/share/__tests__/year-layout.test.ts` | ❌ Wave 0 |
| YR-04 | `compose-year-card` con canvas simulado: orden de dibujo, fuentes pedidas a `ensureFonts`, logo teñido, `ctx.filter` solo con soporte, libera el bitmap aun con error | unit app | `src/modules/share/__tests__/compose-year-card.test.ts` | ❌ Wave 0 |
| YR-05 | `year-copy`: singular/plural («1 sesión»), un dato en null no genera renglón, textos de D-27 literales, voseo, sin cantidad fija de sedes | unit app | `src/modules/share/__tests__/year-copy.test.ts` | ❌ Wave 0 |
| YR-05 | Fuente de `Mi2026Page` y de la entrada en Mi Templo (sin `console.*`, sin `onUnmounted` en composables, URLs de objeto liberadas) | fuente app | `src/modules/share/__tests__/mi-2026-page-source.test.ts` | ❌ Wave 0 |
| YR-06 | `inviteLineSegments` sin código: «Escribí a @cuenta» + «1 sesión gratis de prueba» fija; pieza de invitación con código apagado dice 1, no 3 | unit app | `__tests__/share-copy.test.ts`, `piece-spec.test.ts`, `build-invite-piece.test.ts` | ✅ ampliar |
| Aspecto real, márgenes de Instagram, relieve, fuentes cargadas, menú del teléfono, +2 visible | — | **manual** (teléfono real) | — | `225-UAT.md` |
| D-17 revisión liviana de resúmenes generados | — | manual con datos reales (script de lectura a cargo de quien tenga acceso) | — | informe de la fase |

### Sampling Rate
- **Per task commit:** `check.sh` del componente tocado ("nuevos 0") + el test nuevo o tocado (app y unit API) + `pnpm lint:tenant` si toca consultas + eslint/prettier de lo tocado.
- **Per wave merge:** el orquestador corre los tres `check.sh`, revisa que el worktree quede limpio y repite `grep -rn "ENTRADAS_BASELINE" el-templo-api/test`.
- **Phase gate:** CI verde en la API (lo informa Franco) + `225-UAT.md` en teléfono + revisión liviana de D-17.

### Wave 0 Gaps
- [ ] `test/unit/share-year-summary-rules.test.ts`, `test/share/year.test.ts`, `test/share/year-events.test.ts`
- [ ] App: `year-layout.test.ts`, `compose-year-card.test.ts`, `year-copy.test.ts`, `mi-2026-page-source.test.ts`
- [ ] Re-guardar las bases de tipos: `check.sh api --base`, `app --base`, `admin --base` (son de la 224; el HEAD cambió)
- [ ] Medir con `prodq.sh` (solo lectura, por quien lo autorice): distribución de la hora de inicio exacta por alumno (peso de la hora más frecuente) y cuántas sesiones caen antes de las 8:00 y desde las 20:00; cuántos alumnos pasan cada umbral de Q4
- [ ] Sin framework nuevo que instalar

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | sí | `fastify.authenticate` en el `onRequest` de `shareMemberRoutes` |
| V3 Session Management | no | sin cambios |
| V4 Access Control | sí | alumno y rol salen de `request.user`; `resolveEligibleViewer` (member adulto); nunca un id en el payload; `tenantWhere` en toda consulta |
| V5 Input Validation | sí | JSON schema de Fastify (`kind` enum, `ref` entero 0-99.999.999); `validateRef` de `year` |
| V6 Cryptography | no | sin cambios |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cobrar Aura por una tarjeta que no se tiene (ref inventado) | Tampering | `validateRef` recalcula que la tarjeta exista (T-223-10) |
| Doble toque / dos pedidos a la vez | Tampering | `FOR UPDATE` + UNIQUE del libro (ya hecho) |
| Menor que obtiene datos o Aura | Information disclosure | `resolveEligibleViewer` corta antes de consultar (T-223-49) |
| Datos de otra persona en la tarjeta 4 | Information disclosure | Solo sumas de `aura_gifts`, sin nombres ni motivos |
| Fuga entre gimnasios | Information disclosure | `tenantWhere` + manifiesto ISO-01 |
| Abuso de la ruta de cálculo | DoS | `RATE_LIMITS.shareYear` por IP y, si se ve necesario, `perUserRateLimit` como en eventos |
| Nombre o foto en una imagen pública | Information disclosure | La tarjeta no lleva nombre ni foto (D-19, D-34 de la 223) |

## Project Constraints (from CLAUDE.md)

- Logs: API con `request.log`/`app.log`; apps con `createLogger()`. Nunca `console.*`.
- TypeScript sin `any`; `unknown` + narrowing; `catch (err: unknown)`.
- Rutas nuevas de la API con tests de integración en `el-templo-api/test/` (corren en CI).
- Cambios de base: schema Drizzle + SQL a mano; nunca `drizzle-kit migrate`/`push` en trabajo commiteado. (Esta fase no necesita migración.)
- Variables de entorno nuevas: actualizar `.env.example` (esta fase no suma).
- Pinia con `defineStore` + `setup`; composables con `cleanup()` y sin `onUnmounted` adentro.
- Reglas de la cadena (memoria y `.docs/tools/reglas-ejecutor-224.md`): sin push, sin instalar dependencias, sin `git add -A`, tests solo en primer plano con timeout, no correr la integración local, no editar `STATE.md`/`REQUIREMENTS.md`/`ROADMAP.md`, sin bump de versión, sedes siempre por calle y sin cantidades fijas de sedes, sin fechas de estreno, colores cálidos sin azul, sin CDN, commits `tipo(225-NN): …` con la línea `Co-Authored-By`. Hay que **adaptar** `reglas-ejecutor-224.md` y `prompt-ejecutor-224.md` a la 225 (cambian los números de fase y las "lecciones").
- No se leyeron los skills de `.claude/skills/` en esta investigación: no hay migración, así que `el-templo-db-migrations` no aplica; el planificador debería leer `el-templo-change-control` antes de cerrar los planes. [SUPUESTO]

## Sources

### Primary (HIGH confidence) — código leído en este worktree
- `el-templo-api/src/modules/share/{types,piece-kinds,rules,routes,schemas,service,splash-providers,share-url}.ts`
- `el-templo-api/src/db/schema/{share-pieces,completed-sessions,check-in-responses,aura-gifts,attendance,branches}.ts`
- `el-templo-api/src/modules/aura/{amounts,earned,olimpo-breakdown,gift-rules}.ts`, `modules/communications/prompt-service.ts:140-175`, `modules/attendance/service.ts` (espejo de `completed_sessions`), `modules/shared/date-utils.ts`, `modules/scheduling/community-visibility.ts`
- `el-templo-api/test/{tenant-manifest.ts,tenancy/iso-01-manifiesto.test.ts,share/*,unit/share-*.test.ts}`
- `el-templo-app/src/modules/share/*`, `src/utils/canvas-compose.ts`, `src/css/app.scss`, `src/router/routes.ts:118-145`, `src/layouts/MainLayout.vue:223`, `src/stores/{useSharePieceStore,useAvisosStore}.ts`, `src/utils/tenure.ts`
- `.planning/sketches/057-mi-ano-en-el-templo/{README.md,index.html}` (ronda 4)
- `.planning/compartir-logros/{RESEARCH-resumen-del-ano.md,MILESTONE.md}`, `.planning/phases/225-*/225-CONTEXT.md`, `224-RESEARCH.md`, `224-14-SUMMARY.md`, `.docs/tools/{check.sh,reglas-ejecutor-224.md,prompt-ejecutor-224.md}`

### Secondary / Tertiary
- Ninguna fuente externa. No se consultó la web ni Context7: todo es código propio del repo.

## Metadata

**Confidence breakdown:**
- Modelo de piezas y Aura: HIGH — leído en el código con líneas; los cambios necesarios son pocos y acotados.
- Generador de imagen: HIGH en qué falta; MEDIUM en el tono del relieve (`ctx.filter`) y la tipografía 900, que solo se confirman en teléfono.
- Cálculo y gates: HIGH en fuentes y gates; MEDIUM en los umbrales (A4, A5, A15).
- Flujo en la app: MEDIUM — el lugar exacto de la entrada en `MiTemplo.vue` no se leyó.

**Research date:** 2026-12-10
**Valid until:** 2026-12-24 (el HEAD de la rama y la numeración de migraciones se mueven; re-verificar conteos de tenancy, `ENTRADAS_BASELINE` y bases de tipos al planificar)
