---
phase: 227
slug: mi-semana-y-mi-mes-en-el-templo
status: approved
reviewed_at: 2026-12-11
shadcn_initialized: false
preset: none
created: 2026-12-11
---

# Phase 227 — UI Design Contract

> Contrato visual y de interacción de la fase 227. Generado por gsd-ui-researcher, lo verifica gsd-ui-checker.
>
> **Esta fase no inventa un lenguaje visual: conecta lo que ya existe.** Todos los valores salen del código
> construido en las fases 223, 225, 225.1 y 226 (rutas al lado de cada valor) y de los sketches cerrados
> 056 (A), 057 (C), 058 (A) y 059 (A). Las direcciones de arte de esos sketches son decisiones de Franco y
> no se reabren. Donde el CONTEXT dejó algo «a criterio de Claude», la elección está tomada acá y listada al
> final, en «Elecciones de diseño para revisar en el UAT» (D-19: Franco revisa los diseños con capturas en
> el UAT, no antes).

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (Vue 3 + Quasar; la compuerta de shadcn no aplica: no es React) |
| Preset | not applicable |
| Component library | Quasar (`q-dialog`, `q-icon`, `q-select`, `q-toggle`, `q-card`, `q-banner`) + componentes propios de la app |
| Icon library | Material Icons por `q-icon` (`close`, `ios_share`, `chevron_left`, `chevron_right`); el ícono de compartir en SVG de línea de `HazanaCards.vue` donde ya se usa |
| Font | Montserrat (títulos, rótulos, números, botones) y Geologica (texto), por `@fontsource` en `el-templo-app/src/css/app.scss:9-16`. Sin CDN |

Fuentes de los tokens (no se crean tokens nuevos; si un valor de abajo no existe como variable, se usa el valor literal con un comentario que diga de dónde sale):

- `el-templo-app/src/css/quasar.variables.scss` (paleta cálida, «no blue anywhere», carbón y no navy)
- `el-templo-app/src/css/_brand.scss` (`$brand-terracotta`, `$brand-cream`, `mt-block-title`)
- `el-templo-app/src/css/_premium-card.scss` (`$pd-*`, `pd-frame-light`, `pd-cta`, `pd-cta-secondary-light`, `pd-kicker-light`)
- `el-templo-app/src/modules/share/components/SharePieceSplash.vue` (aviso oscuro de la 223: fondo, marco de la pieza, botón crema)
- `.planning/sketches/059-mis-hazanas/index.html:166-182` (S4, el aviso de hazaña que construye `HazanaSplash.vue` en 226-15)
- `el-templo-app/src/modules/share/components/YearIntroScreen.vue` (barras de avance y relieve de cabecera)
- `el-templo-app/src/modules/share/components/AuraPickup.vue` (la ficha +2 / «✓ sumado»)
- `el-templo-app/src/modules/agora/pages/AgoraPage.vue` y `components/OlimpoTables.vue` (secciones y control de dos opciones de Ágora)
- `el-templo-admin/src/css/quasar.variables.scss`, `components/comunicaciones/AjustesInstagram.vue` y `components/comunidad/DarAuraCard.vue` (admin)

---

## Spacing Scale

Valores declarados para todo lo nuevo de esta fase (múltiplos de 4):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Separación entre barras de la tanda; número y unidad de sesiones; rótulo y número en la tarjeta de Ágora |
| sm | 8px | Entre el botón «Compartir» y «Ahora no»; entre el período y la línea de ejercicios; entre chips del admin |
| md | 16px | Relleno interno de la tarjeta de Ágora; relleno del pie de la tanda (más el área segura) |
| lg | 24px | Relleno lateral de cada aviso de la tanda |
| xl | 32px | Aire entre el bloque de texto y el pie en el aviso de semana y mes (mínimo) |
| 2xl | 48px | Altura reservada arriba de cada aviso para barras y «×» (más el área segura) |
| 3xl | 64px | Alto de la franja de relieve de la tarjeta de Ágora |

Exceptions (heredadas, no se cambian en esta fase):

- Áreas tocables de 44 × 44 px en «×», flechas, «Ahora no» (alto 40 px de botón + área extendida) y opciones del control Semana/Mes.
- Botón crema de los avisos: 50 px de alto, radio 12 (`SharePieceSplash.vue` `.splash__go`). Se usa igual en todos los avisos de la tanda.
- La ficha de Aura se posa a `top: -13px; right: 14px` del botón (`SharePieceSplash.vue` `.splash__pickup`, `SharePage.vue` `.share__pickup`).
- «×» del aviso: `top: calc(26px + env(safe-area-inset-top))`, `left: 6px` (`SharePieceSplash.vue` `.splash__x`).
- Barras de avance de 3 px de alto (`YearIntroScreen.vue` `.yi__step`).
- Pila de Ágora: relleno 14 px y separación 22 px entre secciones debajo de 412 px de ancho; 16 y 24 desde 412 (`AgoraPage.vue` `.agora-page__stack`). La tarjeta nueva se suma a esa pila sin tocar sus medidas.
- Bordes de 1.5 px de los marcos (`pd-frame-light`) y radios 17/16 de la tarjeta de Ágora.
- Pista del control Semana/Mes: relleno de 3 px y radio 11, los mismos del control de ejes del Olimpo (`OlimpoAxes.vue`, líneas 105-106).
- Separación de 10 px entre el título de sección «TU RESUMEN» y la tarjeta desde 412 px de ancho, igual que las demás secciones de Ágora.

---

## Typography

Roles para el texto NUEVO de esta fase (tarjeta de Ágora y aviso de semana y mes dentro de la tanda). Dos pesos: 400 (Geologica) y 800 (Montserrat).

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 14px (Geologica) | 400 | 1.5 |
| Label | 12px (Montserrat, mayúsculas, `letter-spacing: 0.2em`) | 800 | 1.2 |
| Heading | 20px (Montserrat) | 800 | 1.2 |
| Display | 40px (Montserrat) | 800 | 1.0 |

Dónde va cada rol:

- **Display 40/800:** el número de sesiones de la tarjeta de Ágora («4»), en tinta `$pd-ink`.
- **Label 12/800:** «MI SEMANA» / «MI MES» y «SESIONES» / «SESIÓN» en la tarjeta de Ágora; las dos opciones «SEMANA» / «MES» del control; el título de sección «TU RESUMEN» usa el mixin heredado `mt-block-title` (13/800, ver excepciones).
- **Heading 20/800:** título del aviso de semana o mes en la tanda («Tu semana está lista»). Es el valor que ya tiene `.splash__title`.
- **Body 14/400:** período («Del 7 al 13 de diciembre»), línea de ejercicios y «Ya sumaste el +2» en la tarjeta; texto del aviso de semana o mes (sube de 13.5 a 14).

Excepciones heredadas (componentes que ya existen y se reutilizan tal cual; esta fase no los redefine):

- Botón crema de los avisos: Montserrat 700 16px (`.splash__go`). El aviso de hazaña de la 226 usa el mismo botón dentro de la tanda (ver Superficie A).
- Botón terracota de la tarjeta de Ágora: mixin `pd-cta` (Geologica 600 15px).
- Título de sección de Ágora: mixin `mt-block-title` (Montserrat 800 13px, 0.08em).
- `AuraPickup.vue`: Montserrat 800 12px.
- Aviso de hazaña (`HazanaSplash.vue`, S4 del sketch 059): rótulo 11/800, título 32/800, nombre 12/700, texto 14/400, nota 12/400. Es de la 226.
- Admin: clases tipográficas de Quasar (`text-subtitle1`, `text-body2`, `text-caption`), igual que `AjustesInstagram.vue`.
- Estiramiento: solo cambian textos; tipografía de `StretchPlayer.vue` sin tocar.

---

## Color

Hay dos superficies con contrato propio: la tanda (oscura, como los avisos de la 223 y la 226) y la tarjeta de Ágora (clara, sobre la página crema). Sin azul ni navy en ninguna.

### Tanda de avisos (oscura)

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `radial-gradient(ellipse at 50% 34%, #4a3826 0, #241d17 55%, #16120e 100%)` | Fondo único de la tanda entera (S4 del sketch 059, `index.html:168`) |
| Secondary (30%) | `#fbf3e6` (botón) y la pieza crema dentro de su marco | Botón «Compartir», la imagen de la pieza de semana o mes |
| Accent (10%) | `#c9a57c` (tan) | Solo: rótulo «NUEVA HAZAÑA» y nombre de la moneda (S4); nada más en la tanda |
| Destructive | no aplica | No hay acciones destructivas en la tanda |

Textos sobre el oscuro: títulos `#f2ede5`; texto `#e3d8c8`; nota `#a99c8a`; «Ahora no» `#cbbfae` (todos del S4). Texto del botón crema: `#7e4529` (`.splash__go`). Barras de avance: apagada `rgba(242, 237, 229, 0.28)`, encendida `#f2ede5`.

### Tarjeta «Tu resumen» en Ágora (clara)

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#f2ede5` (`$brand-cream`) | Página de Ágora (no cambia) |
| Secondary (30%) | `#fbf8f3` (`$pd-light-surface`) con marco `pd-frame-light` | Cuerpo de la tarjeta |
| Accent (10%) | `#96593a` (`$pd-terra-ink`) y el degradé `#a35f3c → #7e4529` de `pd-cta` | Ver lista de abajo |
| Destructive | no aplica | No hay acciones destructivas en la tarjeta |

Accent reserved for (tarjeta de Ágora): el rótulo «MI SEMANA» / «MI MES», la unidad «SESIONES», el botón «Compartir» (`pd-cta`), la opción elegida del control Semana/Mes y el contorno de foco. Nada más: el número va en tinta `$pd-ink` (`#2c2318`), el período, los ejercicios y «Ya sumaste el +2» en `$pd-ink-2` (`#5f584d`), el filete en `$pd-light-line` (`#e5dbcd`).

Accent reserved for (tanda): rótulo y nombre de la hazaña en `#c9a57c`. El botón es crema, no terracota.

**Dorado = solo Aura**, en las dos superficies: el único dorado es `AuraPickup.vue` (`$pd-aura-ivory-a`, `$pd-gold-tint`, filete `#d9bf74`, chispa `$pd-aura-spark`). Las monedas de las hazañas van en bronce y cobre (226).

### Admin

Paleta de `el-templo-admin/src/css/quasar.variables.scss`: `$primary #96593a` para el interruptor prendido, el botón «Guardar grupo» y los chips de alumnos (patrón de `DarAuraCard.vue`); `bg-grey-2 text-grey-9` para el banner de ayuda (patrón de `AjustesInstagram.vue`); `$negative #b34a4a` solo para mensajes de error.

---

## Superficies

### A. La tanda de avisos (D-05 a D-08)

Una sola pantalla a pantalla completa (`q-dialog maximized`, la misma cola de avisos de `useAvisosStore`) con todos los avisos pendientes, que se pasan deslizando en horizontal.

**Orden (D-06):** primero las hazañas, en el orden que ya arma la 226 (`pendingAchievementNotices`: podios, sesiones, especiales, antigüedad); después «Mi mes»; al final «Mi semana». Sin tope (D-05). El resumen del año nunca entra: va solo, en su propia apertura.

**Armado de la pantalla (390 × 844 de referencia):**

1. **Fondo:** uno solo para toda la tanda (el degradé del S4). Los avisos son transparentes y se deslizan sobre ese fondo. Si `HazanaSplash.vue` trae su propio fondo, dentro de la tanda no lo pinta (prop o clase de la tanda).
2. **Barras de avance** (solo con 2 avisos o más): arriba de todo, `top: calc(16px + env(safe-area-inset-top))`, de borde a borde con 12 px a cada lado, una barra por aviso, 3 px de alto, radio 2, separación 4 px. Encendidas la del aviso actual y las anteriores (como las historias y como `YearIntroScreen`). Son decorativas (`aria-hidden`); al lector de pantalla se le anuncia «Aviso 2 de 3».
3. **«×»** arriba a la izquierda, 44 × 44, ícono `close` 24 px, color `#f2ede5`, en la posición del aviso de la 223. Fija: no se desliza con los avisos.
4. **Los avisos:** cada uno ocupa el ancho completo. Contenido con 24 px de relleno lateral.
5. **Pie de cada aviso** (igual en todos, así el botón no se mueve al deslizar): botón «Compartir» de 50 px (ancho completo hasta 480 px, centrado), con la ficha de Aura en su esquina; 8 px abajo, «Ahora no» (40 px de alto, Geologica 600 14px, `#cbbfae`). El pie termina a `16px + env(safe-area-inset-bottom)` del borde. Si `HazanaSplash.vue` quedó con otra medida de botón (el S4 dibuja 58 px), se iguala a esta en la 227: un solo botón para toda la tanda.

**Aviso de hazaña:** el `HazanaSplash.vue` de la 226 (S4 del sketch 059), sin cambios de contenido: «NUEVA HAZAÑA», moneda con rayos, título, nombre, texto, nota y el pie de arriba.

**Aviso de «Mi semana» y de «Mi mes»:** el armado del aviso de la 223 (`SharePieceSplash.vue`, rama de imagen) dentro de la tanda:

- Arriba, debajo de la zona de barras y «×» (48 px más el área segura), la pieza ya compuesta con el último relieve que eligió el alumno (`useShareReliefStorage`, UAT 3 de la 225.1), en su marco 9:16, radio 14, sombra `0 10px 30px rgba(0,0,0,0.55)`, alto máximo `58vh` (era 62vh: se cede lugar a las barras). El tamaño lo resuelve solo CSS.
- Debajo, con al menos 32 px hasta el pie: título (Heading 20/800, `#f2ede5`) y texto (Body 14/400, `#e3d8c8`), centrados. Textos en el Copywriting Contract.

**Gesto y navegación:**

- Deslizar en horizontal con el dedo: la tanda sigue al dedo y suelta hacia el aviso siguiente o anterior si el desplazamiento pasa los 40 px (`SWIPE_MIN_PX` de `NovedadesCard.vue`); si no, vuelve. En el primero y en el último, el arrastre hacia afuera se frena (un tercio del recorrido). El índice es estado; la posición se escribe con `transform: translateX(calc(-N * 100% + dx px))`, **sin medir el layout desde JavaScript** (riesgo de bucle en WebKit). `touch-action: pan-y`.
- Transición al soltar: 250 ms `ease-out`. Con `prefers-reduced-motion: reduce`, cambio sin animación.
- Pista de deslizar (solo con 2 o más, solo la primera vez que se abre esa tanda): un empujón de 24 px hacia la izquierda y de vuelta, 600 ms, 400 ms después de aparecer. Sin él con movimiento reducido.
- Teclado: flechas izquierda y derecha. Desde 768 px de ancho, flechas visibles a los costados (44 × 44, `chevron_left` / `chevron_right` 28 px, `#f2ede5` al 80 %), como `Mi2026Page.vue` `.m26__arrow`; ocultas en el primero (anterior) y el último (siguiente).
- Los avisos que no están a la vista quedan `inert` y `aria-hidden="true"`.

**Cerrar (D-07):** «×», «Ahora no» y el botón atrás del teléfono cierran la tanda ENTERA, en cualquier aviso. Todos quedan vistos, también los que no llegó a deslizar. No vuelven a saltar.

**Compartir y volver (D-08):**

- «Compartir» en un aviso lleva a la pantalla de compartir (`useSharePieceStore.open` + ruta `compartir`) con esa pieza.
- Si el alumno tocó «Compartir» en esa pantalla y vuelve: la tanda reaparece **parada en el aviso siguiente**, sin animación de entrada ni pista de deslizar. El compartido queda marcado.
- Si era el último aviso de la tanda: vuelve parada en ese mismo, ya marcado, y puede deslizar hacia atrás o cerrar.
- Si salió de la pantalla de compartir sin tocar «Compartir»: vuelve parada en el mismo aviso, sin cambios.
- Con un solo aviso: al volver de compartir, la tanda no reaparece (queda la confirmación «✓ sumado» que ya da la pantalla de compartir).

**Estado «ya compartido»** (en el aviso, al volver): el botón pasa a la versión de contorno — fondo transparente, borde 1.5 px `#fbf3e6`, texto `#fbf3e6`, misma etiqueta «Compartir» (se puede compartir de nuevo, sin Aura) — y la ficha de la esquina pasa a `AuraPickup` con `got: true` («✓ sumado», quieta). Si la pieza no daba Aura (`auraOffer` 0 o el Aura apagada en el gimnasio), solo cambia el botón.

**Un solo aviso pendiente:** sin barras, sin pista de deslizar, sin flechas. Se ve igual que el aviso de hoy, con el pie de arriba.

**Preparación:** se preparan todos los avisos antes de mostrar la tanda (las imágenes de semana y mes se componen antes; tope 8 s, `PREPARE_TIMEOUT_MS`). Un aviso que no se pudo preparar se omite en silencio (se registra con `createLogger().error` y queda visto); si no queda ninguno, no se muestra nada. Nunca una tanda con un aviso en blanco o con un spinner.

**Quién no la ve:** menores, y mientras dura la prueba, quien no es alumno de prueba (D-13): para ellos no hay tanda.

### B. Tarjeta «Tu resumen» arriba de todo en Ágora (D-09 a D-11)

Lugar: en `AgoraPage.vue`, primera sección de `.agora-page__stack`, antes de ENCUENTROS (debajo de la línea «Ágora · la plaza de El Templo»). Misma forma de sección que ENCUENTROS y OLIMPO: encabezado con `mt-block-title` en tinta y el filete que se apaga a la derecha (`.agora-page__head`), y la tarjeta a 8 px (10 desde 412).

**Qué muestra:** la última semana cerrada y el último mes cerrado (los mismos del aviso). La semana cambia cada lunes; el mes, cada día 1. Nunca la semana ni el mes en curso.

**Armado de la tarjeta (de arriba abajo):**

1. **Marco:** `pd-frame-light` (radio 17, borde degradé 1.5 px) y cuerpo `#fbf8f3`, radio 16, `overflow: hidden`.
2. **Franja de relieve de 64 px:** el mismo relieve que el alumno eligió la última vez (`useShareReliefStorage`; «Las anillas» si no eligió ninguno), como fondo CSS con el encuadre de `PIECE_RELIEFS` y el tratamiento de la cabecera de `YearIntroScreen.vue` (`filter: grayscale(0.6) sepia(0.28) brightness(1.06) contrast(0.96)`, máscara que se funde hacia el crema). Decorativa (`aria-hidden`). Así la tarjeta se lee como la pieza en chico, sin componer ninguna imagen.
   - Abajo a la izquierda de la franja, a 16 px del borde: rótulo «MI SEMANA» o «MI MES» (Label 12/800, `$pd-terra-ink`).
   - Arriba a la derecha de la franja, a 8 px de los bordes, **solo si hay semana Y mes:** el control Semana/Mes (ver abajo).
3. **Cuerpo**, relleno 16 px:
   - Fila del número: «4» (Display 40/800, `$pd-ink`) y a 4 px «SESIONES» / «SESIÓN» (Label 12/800, `$pd-terra-ink`), alineados por la línea de base.
   - 4 px abajo, el período (Body 14/400, `$pd-ink-2`): «Del 7 al 13 de diciembre» o «Noviembre de 2026».
   - Si hay ejercicios: filete de 1 px `$pd-light-line` a 8 px, y 8 px abajo la línea de ejercicios (Body 14/400, `$pd-ink-2`, hasta 2 renglones), en el orden de la pieza (dominadas, vertical, plancha, squats) y solo los que llegan al mínimo (225.1 D-13). Sin ejercicios, no hay filete ni línea.
   - 16 px abajo, el botón «Compartir» (`pd-cta` de 44 px, ancho completo, ícono `ios_share` 20 px a la izquierda del texto) con `AuraPickup` (+2, flotando) en su esquina, posada igual que en los avisos.
4. **Ya compartido** (la pieza de la opción elegida): el botón pasa a `pd-cta-secondary-light` (blanco, borde y texto terracota), misma etiqueta «Compartir», sin ficha; 8 px abajo, centrado, «Ya sumaste el +2» (Body 14/400, `$pd-ink-2`; texto de `sharedNote()` de `achievement-copy.ts`). Sin Aura en el gimnasio: solo cambia el botón y no hay línea.

**Control Semana/Mes** (solo con las dos):

- `role="radiogroup"` con dos `role="radio"`, como `OlimpoAxes.vue` (flechas del teclado incluidas).
- Pastilla sobre el relieve: pista `rgba(251, 248, 243, 0.88)` con radio 11 y 3 px de relleno; cada opción de 32 px de alto visible (44 px tocables con un pseudo-elemento), 12 px de relleno lateral, Label 12/800. Elegida: fondo `$pd-terra-ink`, texto `#fff`. La otra: fondo transparente, texto `$pd-ink-2`.
- Elegida al entrar: la primera que todavía no se compartió, en el orden semana, mes; si las dos ya se compartieron, la semana. No se recuerda entre visitas.
- Cambiar de opción cambia rótulo, número, período, ejercicios y estado del botón; la franja de relieve no cambia. Sin animación.

**Solo una de las dos:** sin control; el rótulo de la franja dice cuál es («MI MES»).

**Ninguna de las dos (D-11):** la tarjeta y su encabezado no se dibujan. ENCUENTROS queda primero, como hoy.

**Carga:** esqueleto (`CardSkeleton`, alto 296 px, radio 16, etiqueta «Cargando tu resumen») **solo si la última vez que el alumno abrió Ágora la tarjeta tenía contenido** (patrón de `useCardHadContentStorage`, el de Mi Templo). Si la última vez no hubo tarjeta, no se reserva lugar y aparece al llegar el dato.

**Error al cargar:** la tarjeta no se dibuja (es optativa: no se muestra un cuadro de error encima de ENCUENTROS) y se registra con `createLogger().error`. Si había esqueleto, se va.

**Volver de compartir:** al volver a Ágora la tarjeta se vuelve a pedir y muestra el estado «ya compartido».

**Quién no la ve:** menores y, durante la prueba, quien no es de prueba (D-13; supuesto 2 del CONTEXT).

### C. Mi Templo sin «Tus sesiones» (D-12)

- Se borran `WeekStrip.vue`, su `CardSkeleton` («Cargando tus sesiones», `WEEKSTRIP_SKELETON_PX`) y el slot `weekStrip`. **No queda nada en su lugar**: la pila de Mi Templo tiene `gap` de CSS, así que lo de abajo (la evaluación de nivel, «Mi 2026 en El Templo», «Para vos») sube sin dejar hueco.
- El esqueleto de carga pierde ese bloque: la secuencia de esqueletos queda comienzo, encuentro, novedades, registro del día, patrocinadores, evaluación.
- El comentario de `Mi2026Entry` que dice «debajo de Tus sesiones» pasa a nombrar lo que tiene arriba ahora.
- Nada visual nuevo en Mi Templo: la semana vive en Ágora y en el aviso.

### D. Admin › Comunicaciones › Ajustes: grupo de prueba (D-13 a D-17)

Bloque nuevo en `AjustesDialog.vue`, debajo de «Instagram de cada sede», separado con `q-separator` y en su propio `q-card-section`, con el mismo patrón de `AjustesInstagram.vue` (`q-card flat bordered`, título `text-subtitle1 text-weight-medium`, banner de ayuda `bg-grey-2 text-grey-9` con ícono `info` en `primary`).

Contenido, en este orden:

1. **Título:** «Compartir: grupo de prueba».
2. **Banner de ayuda** (texto en el Copywriting Contract).
3. **Interruptor «Abrir compartir a todos los alumnos»** (`q-toggle`, `color="primary"`), con su leyenda debajo (`text-caption text-grey-8`) que cambia según el estado. Va arriba de la lista porque es lo que manda: con el interruptor prendido la lista no cambia nada.
   - Tocarlo abre una confirmación (`$q.dialog`, botón OK `primary`, Cancelar `flat`). Al confirmar se guarda en el momento (el interruptor es su propio guardado), con el interruptor en estado de carga mientras tanto. Si falla, vuelve a su posición anterior y avisa con `notify` negativo.
   - Se puede apagar de nuevo (supuesto 5 del CONTEXT), también con confirmación.
4. **Lista de alumnos de prueba:** `q-select` múltiple con buscador, chips quitables en `primary` y búsqueda con `input-debounce="300"`, igual que «Alumnos» de `DarAuraCard.vue`. Solo busca alumnos (no staff; supuesto 7).
   - Sin alumnos elegidos: debajo, «Todavía no hay alumnos de prueba.» (`text-grey-7`).
   - Con el interruptor prendido: la lista se puede seguir editando, y su leyenda dice que hoy no cambia nada.
   - **Botón «Guardar grupo»** (`color="primary" unelevated`), alineado a la derecha, habilitado solo si la lista cambió respecto de la guardada; con `:loading` mientras guarda. Quitar un chip no pide confirmación (se deshace volviéndolo a sumar y no se guarda hasta tocar el botón).
5. **Carga y error:** mientras carga, `q-spinner` 18 px y «Cargando…» (patrón de `AjustesInstagram.vue`); si falla, el mensaje en `text-negative` y un botón plano «Reintentar».
6. Solo dueño o admin guardan: el servidor responde 403 al resto y el motivo se muestra con `notify` negativo.

Los ajustes son por gimnasio (supuesto 8). Ancho del diálogo sin cambios (`min-width: 480px; max-width: 640px`).

### E. Estiramiento: de 3 a 5 minutos (D-18)

Solo textos en `StretchPlayer.vue` (y el número en `stretchSession.ts` junto con el servidor). Sin cambios de diseño.

- Indicador debajo de «Terminar» (`.stretch-player__hint`):
  - antes de los 5 minutos: «Con 5 minutos sumás AURA»
  - pasados los 5 minutos: «Ya sumás AURA al terminar» (estilo `--ok`, como hoy)
  - **ya llegó al tope del mes:** «Este mes ya sumaste AURA en 10 estiramientos», en el estilo neutro (sin `--ok`) desde que abre y durante todo el estiramiento. Nunca dice «Ya sumás AURA al terminar». El dato de «llegó al tope» tiene que venir del servidor con la oferta del estiramiento (hoy no viene: la 227 lo suma). El 10 sale de `STRETCH_AURA_MONTHLY_CAP` del servidor, no se escribe fijo en la app.
- Confirmación al terminar antes de tiempo: título «Todavía no llegaste a los 5 minutos», texto «Si terminás ahora no sumás AURA.», botones «Terminar igual» / «Seguir estirando» (iguales). **Con el tope alcanzado no se pide confirmación**: no hay Aura que perder, «Terminar» termina directo.
- Pantalla final (`StretchDone.vue`): sin cambios (muestra Aura solo si el servidor la acreditó).

---

## Copywriting Contract

Español rioplatense con voseo. «sesión», nunca «clase». «squats», nunca «sentadillas». Nunca «ranking». Sin fechas de estreno. Los números y el Aura salen del servidor; las palabras, de la app (patrón de `piece-copy.ts` y `achievement-copy.ts`).

### Tanda de avisos

| Element | Copy |
|---------|------|
| Primary CTA | «Compartir» (`SHARE_COPY.splashCta`) |
| Cerrar la tanda | «Ahora no» (`SHARE_COPY.splashDismiss`) y «×» con `aria-label` «Cerrar» |
| Título del aviso de la semana | «Tu semana está lista» |
| Texto del aviso de la semana | «Del 7 al 13 de diciembre. Ponele una foto tuya, compartila y sumá Aura.» |
| Título del aviso del mes | «Tu mes está listo» |
| Texto del aviso del mes | «Noviembre de 2026. Ponele una foto tuya, compartila y sumá Aura.» |
| Texto sin Aura (Aura apagada en el gimnasio) | El período y «Ponele una foto tuya y compartila.» (`SHARE_COPY.splashSubtitle`) |
| Aviso de hazaña | Los textos de `noticeCopy()` de la 226 («NUEVA HAZAÑA», «100 sesiones», «La Tenaz», «Llegaste a 100 sesiones en El Templo. Compartila y sumá Aura.», «Contamos desde mayo de 2026.») |
| Ficha de Aura | «+2» con ✦; ya compartido: «✓ sumado» (`AuraPickup.vue`) |
| Nombre accesible de la tanda | «Tus avisos» |
| Nombre accesible de cada aviso | «Aviso 2 de 3» |
| Flechas (escritorio) | «Anterior» / «Siguiente» |
| Empty state | No hay: sin avisos pendientes la tanda no se abre |
| Error state | No hay texto: un aviso que no se pudo preparar se omite y queda visto (nunca un aviso roto en pantalla) |

Formato del período: semana «Del {día} de {mes} al {día} de {mes}» con el mes siempre escrito («Del 30 de noviembre al 6 de diciembre», «Del 28 de diciembre al 3 de enero»), con el mismo armado de fechas que `podiumPeriodText()`; mes «{Mes} de {año}» con mayúscula inicial.

### Tarjeta «Tu resumen» en Ágora

| Element | Copy |
|---------|------|
| Título de la sección | «TU RESUMEN» |
| Control | «SEMANA» / «MES»; `aria-label` del grupo «Elegí semana o mes» |
| Rótulo | «MI SEMANA» / «MI MES» (`PERIOD_TITLES`) |
| Número y unidad | «4 SESIONES»; con una, «1 SESIÓN» (`sessionsUnit()`) |
| Período | «Del 7 al 13 de diciembre» / «Noviembre de 2026» |
| Ejercicios | «+ de 15 dominadas · + de 1 min de vertical · + de 1 min de plancha · + de 75 squats» (solo los que llegan al mínimo) |
| Primary CTA | «Compartir» |
| Ya compartido | «Ya sumaste el +2» (`sharedNote()`) |
| Esqueleto | «Cargando tu resumen» (etiqueta accesible) |
| Empty state heading | No hay: sin semana ni mes para compartir la tarjeta no aparece (D-11, Franco descartó la tarjeta de aliento) |
| Empty state body | No hay (ídem) |
| Error state | No hay texto en pantalla: la tarjeta no aparece y el error se registra |

### Admin › Comunicaciones › Ajustes

| Element | Copy |
|---------|------|
| Título del bloque | «Compartir: grupo de prueba» |
| Banner de ayuda | «Mientras compartir esté en prueba, solo los alumnos de esta lista ven el botón «Compartir», los avisos al abrir la app, «Mi semana» y «Mi mes» en Ágora y el resumen del año. El resto ve sus hazañas, sin compartir. La invitación a un amigo funciona para todos. Sumá también la cuenta con la que Apple y Google revisan la app.» |
| Interruptor | «Abrir compartir a todos los alumnos» |
| Leyenda, apagado | «Apagado: solo el grupo de prueba ve compartir.» |
| Leyenda, prendido | «Prendido: todos los alumnos mayores de 18 ven compartir. La lista de prueba hoy no cambia nada.» |
| Confirmación al prender | Título «¿Abrir compartir a todos?» · Texto «Todos los alumnos mayores de 18 van a ver «Compartir», «Mi semana» y «Mi mes» en Ágora y los avisos al abrir la app. Las hazañas ganadas antes de hoy no avisan: se ven en «Mis hazañas».» · Botones «Abrir a todos» / «Cancelar» |
| Confirmación al apagar | Título «¿Volver al grupo de prueba?» · Texto «Los alumnos que no son de prueba dejan de ver compartir. El Aura que ya sumaron no se toca.» · Botones «Volver a prueba» / «Cancelar» |
| Aviso al prender / apagar | «Compartir quedó abierto a todos» / «Compartir volvió al grupo de prueba» |
| Lista | Etiqueta «Alumnos de prueba» · ayuda «Buscá por nombre o DNI (al menos 2 letras)» · sin resultados «No se encontró ningún alumno» |
| Lista vacía | «Todavía no hay alumnos de prueba.» |
| Primary CTA | «Guardar grupo» |
| Guardado | «Grupo de prueba guardado» |
| Error al guardar | «No se pudo guardar el grupo de prueba» (o el motivo del servidor) |
| Error al cargar | «No se pudieron cargar los ajustes de compartir» + «Reintentar» |

### Estiramiento

| Element | Copy |
|---------|------|
| Indicador antes de llegar | «Con 5 minutos sumás AURA» |
| Indicador al llegar | «Ya sumás AURA al terminar» |
| Indicador con el tope del mes | «Este mes ya sumaste AURA en 10 estiramientos» |
| Confirmación al terminar antes | «Todavía no llegaste a los 5 minutos» · «Si terminás ahora no sumás AURA.» · «Terminar igual» / «Seguir estirando» |

### Acciones destructivas de la fase

| Acción | Confirmación |
|--------|--------------|
| Apagar «Abrir compartir a todos» (admin) | «¿Volver al grupo de prueba?» (arriba). No es destructiva en datos pero cambia lo que ven todos: se confirma con botón `primary`, no rojo |
| Prender «Abrir compartir a todos» (admin) | «¿Abrir compartir a todos?» (arriba) |
| Quitar un alumno del grupo de prueba | Sin confirmación: es reversible y no se guarda hasta «Guardar grupo» |
| Cerrar la tanda con avisos sin ver | Sin confirmación (D-07): siguen en Ágora y en «Mis hazañas» |

No hay ninguna acción destructiva en la app del alumno.

---

## Accesibilidad e interacción

- Contraste: los pares de color de esta fase ya están medidos en los tokens que se reutilizan (`_premium-card.scss`: tinta 14.6:1 y tinta-2 6.8:1 sobre `#fbf8f3`, terracota 5.2:1 sobre crema; texto `#7e4529` sobre `#fbf3e6` del botón crema). El blanco sobre `$pd-terra-ink` de la opción elegida del control da 5.5:1. El rótulo «MI SEMANA» sobre el relieve se apoya en la máscara que funde el relieve al crema: debajo del rótulo la franja ya es crema.
- Áreas tocables de 44 px en todo lo nuevo.
- Foco visible: contorno 2 px (`#fbf3e6` sobre oscuro, `$pd-terra-ink` sobre claro), desplazamiento 2 px.
- Nada se mide desde JavaScript (tanda, tarjeta y control): tamaños con CSS, índice como estado (`reference_webkit_layout_measure_loops`).
- Sin `v-html` en ningún texto: todo interpolado.
- Movimiento reducido: sin pista de deslizar, sin transición entre avisos, ficha de Aura quieta (`AuraPickup` ya lo respeta).

---

## Capturas que tiene que traer el UAT (D-19)

Teléfono de 390 × 844, las de la app con datos de mentira donde haga falta (`/compartir-demo` o equivalente):

1. Tanda con 3 avisos (podio de la semana, «Mi mes», «Mi semana»), parada en el primero, con las barras.
2. La misma tanda en «Mi mes».
3. La misma tanda al volver de compartir «Mi mes»: parada en «Mi semana»; y deslizando atrás, «Mi mes» con el botón de contorno y «✓ sumado».
4. Tanda de un solo aviso («Mi semana»): sin barras.
5. Tarjeta de Ágora con semana y mes (control a la vista), semana elegida, con ejercicios.
6. Tarjeta de Ágora con solo el mes, sin ejercicios.
7. Tarjeta de Ágora con la semana ya compartida («Ya sumaste el +2»).
8. Ágora sin tarjeta (alumno con 1 sesión en la semana).
9. Mi Templo sin «Tus sesiones», arriba y abajo del pliegue.
10. Admin › Ajustes con el bloque del grupo de prueba (lista con 2 alumnos, interruptor apagado) y la confirmación al prender.
11. Estiramiento con «Con 5 minutos sumás AURA» y con el tope del mes.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | ninguno (no es un proyecto React) | not applicable |
| terceros | ninguno | not applicable |

No se instalan dependencias en esta fase.

---

## Elecciones de diseño para revisar en el UAT

Son de Claude, tomadas donde el CONTEXT dejó libertad («Claude's Discretion») o donde hacía falta un detalle para construir. Cada una se mira en las capturas de arriba y se aprueba o se corrige.

1. **La señal de cuántos avisos hay son barritas arriba, como las historias de Instagram.** Ejemplo: con 3 avisos se ven 3 rayitas finas arriba de todo; estás en el segundo y las dos primeras están encendidas. Es el mismo recurso que ya tiene la presentación de «Mi 2026». Con un solo aviso no hay rayitas. (Captura 1.)
2. **Al abrir una tanda de 2 o más, la pantalla hace un pequeño amague hacia la izquierda**, para que se note que se puede deslizar. Una sola vez por tanda. Ejemplo: abrís la app un lunes 1, aparece el podio y a la media hora de segundo se corre apenas y vuelve, como diciendo «hay más». (Captura 1, en video si se puede.)
3. **El botón «Compartir» y «Ahora no» quedan en el mismo lugar en todos los avisos**, así al deslizar no saltan. Para eso el botón del aviso de hazaña se iguala al del aviso de la semana (50 px de alto, el de la pantalla de compartir) en lugar de los 58 px que dibujaba el sketch 059. (Capturas 1 y 2.)
4. **Al volver de compartir el último aviso de la tanda, la tanda vuelve parada en ese mismo**, ya marcado, para que puedas ir hacia atrás a compartir otro. Con un solo aviso, al volver de compartir la tanda no reaparece. Ejemplo: compartís «Mi semana» (la última de tres) y al volver la ves con «✓ sumado»; deslizás a la izquierda y está el podio todavía para compartir. (Captura 3.)
5. **Un aviso ya compartido sigue dejando compartir**, con el botón en contorno y la ficha «✓ sumado». Compartirlo de nuevo no da más Aura. (Captura 3.)
6. **Textos del aviso de semana y mes:** «Tu semana está lista» / «Tu mes está listo», y abajo el período con «Ponele una foto tuya, compartila y sumá Aura.». El primero ya lo viste en la 223. Ejemplo: «Tu mes está listo · Noviembre de 2026. Ponele una foto tuya, compartila y sumá Aura.» (Capturas 1 a 4.)
7. **La sección de Ágora se llama «TU RESUMEN»**, con el mismo encabezado que ENCUENTROS y OLIMPO. (Captura 5.)
8. **Entre semana y mes se elige con un control de dos opciones «SEMANA | MES» sobre la franja de arriba de la tarjeta**, como el de las tablas del Olimpo. Abre en la que todavía no compartiste, empezando por la semana. Ejemplo: el 3 de diciembre ya compartiste tu semana pero no noviembre: la tarjeta abre en «MES». (Capturas 5 y 7.)
9. **La tarjeta de Ágora lleva arriba una franja con el mismo relieve que elegiste para tus piezas** (las anillas, la barra o el atleta), para que se reconozca como tu pieza en chico sin armar la imagen. Debajo: el número de sesiones grande, el período y la línea de ejercicios. Ejemplo: «MI SEMANA · 4 SESIONES · Del 7 al 13 de diciembre · + de 15 dominadas · + de 75 squats». (Captura 5.)
10. **Mientras carga, la tarjeta de Ágora solo reserva lugar si la última vez la tuviste**; si no, aparece cuando llega el dato. Si la carga falla, la tarjeta no aparece y no se muestra ningún error (es optativa). (Sin captura: se prueba entrando a Ágora con la red cortada.)
11. **En el admin, el interruptor «Abrir compartir a todos» va arriba de la lista de alumnos de prueba**, porque cuando está prendido la lista no cambia nada; prender y apagar piden confirmación. La lista se guarda con un botón «Guardar grupo» (como el Instagram de cada sede) y el buscador es el mismo de «Dar Aura». El banner recuerda sumar la cuenta con la que Apple y Google revisan la app. (Captura 10.)
12. **Con el tope de 10 estiramientos del mes, el reproductor dice «Este mes ya sumaste AURA en 10 estiramientos»** desde que abre, y «Terminar» ya no pide confirmación (no hay Aura que perder). (Captura 11.)

## Notas del verificador (2026-12-11, aprobado sin bloqueos)

- El plan no suma tamaños ni pesos de letra nuevos: los que exceden la tabla de tipografía son de componentes que ya existen y se reutilizan.
- En la tarjeta de Ágora, el número de sesiones es el ancla visual.
- Estiramiento: que la oferta le diga a la app si el alumno ya llegó al tope del mes es un cambio de API chico que D-18 implica; el plan lo incluye. El tope de 10 por mes está en `origin/master` (`ee09975df`) y todavía no en esta rama: traer master antes de ejecutar.
- Para mirar en el UAT: la diferencia de tamaño entre el título del aviso de hazaña (32) y el de semana o mes (20) dentro de la misma tanda, y el contraste del rótulo «MI SEMANA» sobre el relieve (captura 5).
- `HazanaSplash.vue` no existía al escribir este contrato (plan 226-15 sin ejecutar): al planificar, leer el componente real e igualar el alto del botón «Compartir» a 50 px si quedó en 58.
