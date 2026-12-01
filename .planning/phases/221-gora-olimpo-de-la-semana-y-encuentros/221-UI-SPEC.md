---
phase: 221
slug: gora-olimpo-de-la-semana-y-encuentros
status: draft
shadcn_initialized: false
preset: none
created: 2026-12-01
---

# Phase 221 — UI Design Contract

> Contrato visual y de interacción de Ágora: la fila de encuentros próximos, el Olimpo (semana, tablas, sedes, regla, lista y fila propia), los encuentros que ya pasaron, el punto de aviso del botón Ágora y la notificación del lunes.
> Generado por gsd-ui-researcher, lo valida gsd-ui-checker.

## Ajustes del orquestador (2026-12-01, MANDAN sobre el resto del documento)

1. **La etiqueta "+N ✦" de la primera línea de la tarjeta no se implementa.** La fase 220.1, que se ejecuta antes, pone el Aura del encuentro de fondo en la zona del botón "Asisto" de `EncuentroCard.vue` (`220.1-UI-SPEC.md` sección 1, 220.1 D-11). La tarjeta de Ágora hereda ese fondo tal cual. En "La tarjeta: qué cambia en la primera línea" quedan solo el rótulo de la distancia y "Nuevo"; la fila "Etiqueta de Aura" y "Cuándo va la etiqueta de Aura" se ignoran, igual que la Propuesta 9 y el `min-height: 24px` del encabezado pensado para alinear tarjetas con y sin etiqueta.
2. **Las propuestas 1 a 26 valen como decisión para planificar y ejecutar.** Franco dejó la fase corriendo sin estar disponible. Quedan listadas para que las revise en el UAT.
3. **Qué Aura cuenta en cada tabla después de la 220.1:** el punto que gana quien regala cuenta en "Aura de la semana" y no en "Aura recibida" (220.1 D-08). El planificador toma de los planes y del código de la 220.1 cómo quedó marcado en el libro de Aura.
4. **D-29, tercera tabla mensual "Aura del mes" (sumada el 2026-12-01 con la fase en ejecución; MANDA sobre las secciones de abajo que hablan de "semana" como único período).** Lo que cambia de la Pantalla 3, y nada más:
   - **El "Selector de semana" pasa a ser un selector de período por tabla.** El tipo de período lo dice cada tabla (`period`: `week` o `month`, llega de la API junto con sus fechas). Las tablas semanales se ven como están dibujadas. Con la mensual el centro dice "Este mes" o "Mes pasado" en el renglón de arriba y, abajo, el nombre del mes con el año ("diciembre de 2026"), y las flechas se mueven por mes. Mismas medidas y colores (flechas de 44×44, la sin destino deshabilitada). `aria`: "Mes del Olimpo", "Mes anterior", "Mes siguiente". Cambiar de tabla conserva el período elegido (esta o pasada) y la sede; hasta que llegan las fechas de una tabla recién tocada se ve el título y las flechas, con las fechas en blanco.
   - **Tercer botón en el control de tablas: "Aura del mes"** (12 caracteres, entra en el máximo de 18). Con tres tablas el control pasa solo al modo "3 o más" de este documento (se desliza), sin tocar nada. Cuenta de ancho a 360 (Geologica 13/600 ≈ 7,3 px por carácter + 32 de relleno): ≈ 156 + 127 + 120 = 403 px contra 328 útiles: no entran juntas, se desliza y el tercer botón asoma ≈ 60 px (≈ 20 px a 320). No se achican nombres ni el mínimo de 120 para que entren. Es una cuenta, no una medida: se mira en el UAT.
   - **Textos nuevos** (en `agora-copy.ts`, por tipo de período): "Este mes", "Mes pasado", "Mes del Olimpo", "Mes anterior", "Mes siguiente"; lista vacía: "Este mes todavía no hay nadie" con el enlace "Ver el mes pasado", y "El mes pasado no hubo nadie en esta tabla."; fila propia sin Aura: "sin Aura todavía" (este mes) y "sin Aura ese mes" (mes pasado), y "Todavía no tenés puesto este mes" para lector de pantalla; anuncio al cambiar: "Aura del mes, Mario Bravo, este mes" / "mes pasado". Del tooltip, la última frase común depende del período: "Se reinicia cada lunes." (semanales, igual que antes) o "Se reinicia el día 1 de cada mes." (mensual). **[BORRADOR]** todos.
   - **Textos que llegan de la API para la tabla `mes`:** nombre "Aura del mes"; bajada "Clases, entrenamientos, encuentros y regalos" (la misma de "Aura de la semana"); regla "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan." **[BORRADOR]**.
   - **No cambia:** la lista, los empates, el corte en 10, la fila propia y sus casos, los carteles, el punto de aviso y la notificación del lunes (Pantalla 6: sigue siendo de "Aura de la semana", "Semana pasada" y "Todas las sedes"; la mensual no tiene aviso). La palabra "ranking" tampoco aparece en nada de esto.
   - **A confirmar por Franco en el UAT** (no es una de las 26 propuestas): el nombre "Aura del mes", elegido por Claude porque D-29 lo dejó a su criterio.

**Fuentes de verdad, en este orden:**

1. `221-CONTEXT.md` (D-01 a D-29). Manda sobre todo lo demás. Las ajustadas al final pisan lo que el sketch dibuja: **D-14** (10 alumnos en total), **D-14b** (quién entra de un empate y la línea "y N más"), **D-09** (nombres "Aura de la semana" y "Aura recibida"), **D-22** (no hay sedes convocadas) y **D-28** (variante D).
2. Sketch **043**, variante **D** (`viewD`, clases `vC vB vD`): armado de la C y Olimpo de la B. Sus valores CSS son la referencia visual. **El sketch dibuja la regla vieja del corte** (todos los empatados, resumidos de a tres): no se transcribe.
3. `219-UI-SPEC.md`: la tarjeta "La plaza", sus estados y la regla del dorado. `220-UI-SPEC.md`: la barra, el punto de aviso y el formato de este documento.
4. Tokens y piezas del código: `src/css/_premium-card.scss` (`$pd-*`, mixins), `src/css/_brand.scss` (`mt-block-title`), `src/css/quasar.variables.scss` (`$primary`, `$info`), `EncuentroCard.vue`, `MemberAvatar.vue`, `NoveltyDot.vue`, `nav-tabs.ts`, `encuentro-view.ts`, `attendees-view.ts`.

**Regla de transcripción.** Si el sketch trae un valor puesto a mano y el código ya tiene un token o un componente, se usa el del código. Cada desvío respecto del sketch lleva la marca **[ajuste]** con su motivo.

**Regla de textos.** Los textos nuevos de la app viven en un archivo nuevo, `el-templo-app/src/constants/agora-copy.ts`. Los de la tarjeta del encuentro siguen en `encuentros-copy.ts` y no se copian. El nombre, la bajada y la regla de cada tabla del Olimpo llegan en la lista de tablas de la API (D-10, Propuesta 18). El aviso del lunes va en las plantillas de `el-templo-api/src/modules/notifications/types.ts`. Ningún componente escribe un texto suelto. Los marcados **[BORRADOR]** son nuevos y Franco no los vio.

**Regla de vocabulario (milestone D-15).** El alumno lee "Ágora", "Olimpo" y "encuentros". La palabra "ranking" no aparece en ningún texto, tampoco en la notificación ni en los textos para lector de pantalla. Las sedes van por su calle (Mario Bravo, Moreno, Juan B. Justo, Constitución, Jujuy, Alberti). La lista general se llama "Todas las sedes".

**Regla de una sola regla.** La pantalla dibuja lo que manda el servidor, en su orden: no calcula puestos, no ordena, no decide quién entra de un empate ni cuándo empieza la semana. La tarjeta del encuentro usa las mismas funciones de `encuentro-view.ts` que Mi Templo.

**Regla de medidas.** Todo el armado es CSS. Ningún componente mide el layout para escribir estado (trampa de WebKit que cuelga iOS).

---

## Lo que el sketch no resuelve o contradice (leer primero)

| # | Qué | Cómo queda en este contrato |
|---|---|---|
| 1 | El sketch muestra todos los empatados del corte, resumidos ("y 15 más con 6 de Aura" a mitad de tabla) | D-14: la lista tiene **como máximo 10 filas**, una por alumno. La línea "y N más con X de Aura" aparece **una sola vez**, después de la última fila, y solo si el corte cayó dentro de un empate (D-14b) |
| 2 | D-19 habla de "los 10 primeros puestos" para la notificación y se escribió antes del ajuste de D-14 | No queda dicho si reciben el aviso los 10 que se ven o todos los que comparten un puesto hasta el 10.º. Propuesta 13 |
| 3 | D-15 pone de ejemplo "Vos · puesto 34 · 15 de Aura"; el sketch elegido dibuja "14.º · Vos · con 1 más · 15 ✦" | Se usa el formato del sketch, que es el que Franco vio |
| 4 | El sketch pone la etiqueta "+2 ✦" en un encuentro con el cupo lleno. La regla de la 219 (`auraPill`) no muestra Aura cuando está lleno o en espera | Manda la regla de la 219. Propuesta 9 |
| 5 | El sketch dibuja "Nuevo" como una pastilla oscura con texto. La consigna pide reusar `NoveltyDot` | "Nuevo" es el punto de `NoveltyDot` más la palabra. Propuesta 7 |
| 6 | El sketch usa el ícono `info_outline`. No figura en el set de íconos que la app empaqueta (`@quasar/extras/material-icons/icons.json` trae solo `info`) | Se usa `info`, que la app ya usa en cinco lugares |
| 7 | `EncuentroCard.vue` dice que es reusable en la 221, pero su primera línea está armada para Mi Templo (rótulo fijo a la izquierda, distancia o "N fechas" a la derecha) | La tarjeta suma dos props (ver Pantalla 2). Nada más cambia |
| 8 | `useEncuentroActions.attend()` recarga solo el próximo encuentro de Mi Templo cuando el cupo se llena justo (`store.load()`, línea 56) | En Ágora tiene que refrescar la lista. Es trabajo del planificador; el contrato de pantalla está en Pantalla 2 |
| 9 | `olimpoAccess` (API) devuelve tres motivos para no ver el Olimpo: `oculto`, `menor` y `sin_plan`. D-17 solo define el cartel de `oculto` | Tres carteles, uno por motivo (ver Estados). Propuesta 17 |
| 10 | `MemberAvatar` no tiene tamaño 36 (el del sketch). Sí 32 y 40 | Se usa 40 |
| 11 | `OLIMPO_CAPTION` (`community-switches.ts:23`) dice "en tu sede y entre todas las sedes" | Coincide con D-11. **No se cambia** |
| 12 | El cartel lleva a `/profile#comunidad`. Ese aterrizaje resalta "Aparecer en quiénes van" (o el general si está apagado), no "Aparecer en el Olimpo" (`ProfilePage.vue:630-660`) | Perfil no se toca en esta fase. Propuesta 20 |

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. Quasar 2 + Vue 3, no React: el gate de shadcn no aplica |
| Preset | not applicable |
| Component library | Quasar (`q-page`, `q-icon`, `q-btn`, `q-skeleton`) + componentes propios ya existentes |
| Icon library | Material Icons, fuente web de `@quasar/extras`. Usados en esta fase: `info`, `chevron_left`, `chevron_right`, `groups`, `cloud_off`, más los que ya trae la tarjeta (`place`, `check_circle`, `hourglass_top`, `arrow_forward`, `date_range`). Todos están hoy en uso en la app |
| Font | Montserrat (cargada en 300, 600, 700 y 800) y Geologica (400, 500 y 600), por `@fontsource` desde `src/css/app.scss`. **Sin CDN**: el sketch carga Google Fonts solo porque es un sketch. Cinzel no se usa en esta fase |
| Dependencias nuevas | Ninguna |

### Componentes que se reusan

| Pieza existente | Dónde | Cómo |
|---|---|---|
| `EncuentroCard.vue` (`modules/progression/components/`) | Fila de encuentros próximos | Con dos props nuevas (Pantalla 2). Estados, pie, avisos y textos: los de la 219, sin cambios |
| `useEncuentroActions` (`attend`, `goToReservas`, `openEncuentro`, `busyId`) | Acciones de cada tarjeta | Sin cambios de comportamiento. El refresco de la lista después de una acción lo resuelve el planificador (hallazgo 8) |
| `encuentro-view.ts`: `relativeFutureLabel`, `encuentroCtaState`, `auraPill`, `longDateEs` | Primera línea de la tarjeta y filas de pasados | `relativeFutureLabel` da "hoy", "mañana", "en 7 días", "en 2 semanas" |
| `EncuentroCover.vue` | Miniatura de los encuentros pasados | Sin cambios |
| `CardSkeleton.vue` (`inline`, `width`, `animation="none"`) | Esqueleto de la fila de encuentros | Ya tiene modo para riel horizontal |
| `MemberAvatar.vue`, tamaño 40 | Foto o iniciales de cada fila del Olimpo y de la fila propia | Sin cambios. Las iniciales son la del nombre y la del apellido, blancas sobre el degradé terracota |
| `attendeeName()` de `attendees-view.ts` | Nombre de cada fila | Da "Sofía M.", "Sofía" (sin inicial) o "Vos". Es la misma regla de "quiénes van" |
| `formatAura()` de `aura-format.ts` | Números de Aura | Sin cambios |
| `weekRangeLabel(monday)` de `modules/training/utils/weekLabels.ts` | Fechas de la semana | Da "30 de noviembre al 6 de diciembre". Hoy vive en el módulo de Entrenar: si se importa desde ahí o se sube a `src/utils` lo decide el planificador |
| `NoveltyDot.vue` | "Nuevo" en la tarjeta | Sin cambios |
| `.tab-dot` de `MainLayout.vue` + `navTabDot()` de `nav-tabs.ts` | Punto en el botón Ágora | Cambia la regla de `agora` (hoy devuelve `null`). El aspecto no cambia |
| Mixins `pd-cta`, `pd-cta-secondary-light`, `pd-surface-light`, `pd-hit-44`, `mt-block-title` | Botones, superficies, áreas de toque y rótulos | Sin cambios |
| `prefersReducedMotion()` (`utils/reduced-motion.ts`) | Salto a Olimpo desde la notificación | Sin cambios |

### Componentes y archivos nuevos (nombres sugeridos para el planificador)

| Archivo | Qué es |
|---|---|
| `src/modules/agora/pages/AgoraPage.vue` | Se reescribe: deja de ser la pantalla provisoria. Arma las tres secciones y nada más |
| `src/modules/agora/components/AgoraEncuentrosRail.vue` | Encabezado "Encuentros", fila deslizable, vacío, esqueleto y error |
| `src/modules/agora/components/AgoraPastEncuentros.vue` | Lista de encuentros que ya pasaron |
| `src/modules/agora/components/OlimpoPanel.vue` | Encabezado "Olimpo" y, según el acceso, el cartel o los controles con la lista |
| `src/modules/agora/components/OlimpoPeriodBar.vue` (D-29: era `OlimpoWeekBar.vue`), `OlimpoTables.vue`, `OlimpoScopes.vue`, `OlimpoRuleTip.vue`, `OlimpoBoard.vue`, `OlimpoGate.vue` | Semana, control de tablas, sedes, regla, lista con fila propia y cartel |
| `src/utils/olimpo-view.ts` | Funciones puras que arman el modelo de vista: filas con su marca de empate, línea de corte, fila propia, texto para lector de pantalla. Con test. Mismo patrón que `encuentro-view.ts` |
| `src/constants/agora-copy.ts` | Textos nuevos de la fase |
| Store de Ágora (Pinia con `setup`) | Próximos, pasados, tablas del Olimpo por combinación de tabla, sede y semana, y los encuentros sin ver |

`AGORA_PLACEHOLDER_COPY` de `oraculo-copy.ts` se borra junto con la pantalla provisoria. `AGORA_TAB_LABEL` se queda donde está: lo usan la barra y sus tests.

---

## Spacing Scale

Valores que define esta fase, todos múltiplos de 4:

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | número de Aura → ✦; punto → "Nuevo"; padding interno de la pista del control de tablas; aire arriba de la fila deslizable (lugar para el aro de foco); sedes → línea de la tabla; línea de la tabla → lista |
| sm | 8px | título de sección → su contenido; separación entre columnas de una fila del Olimpo; separación entre sedes; semana → control de tablas; control de tablas → sedes; padding izquierdo de las filas; ícono → título → texto del cartel; cuadro vacío → fila propia; rótulo de pasados → su caja |
| md | 16px | margen lateral de la pantalla; padding de arriba de la pantalla; separación entre tarjetas de la fila; padding de abajo de la fila; padding derecho de las filas; padding del tooltip; padding horizontal de sedes y del cuadro vacío; texto → botón del cartel |
| lg | 24px | padding de abajo de la pantalla; lista del Olimpo → "Encuentros que ya pasaron"; padding vertical del cuadro vacío y horizontal del cartel |
| xl | 32px | padding vertical del cartel |
| 2xl | 48px | no se usa en esta fase |
| 3xl | 64px | no se usa en esta fase |

**Heredados (no se pisan):** todo el interior de `EncuentroCard` (los 12 px de su encabezado, de su cuerpo y de su pie vienen de la 219) y el `0 20px` de `pd-cta`.

**[ajuste]** respecto del sketch, para llevar todo a múltiplos de 4: separación entre tarjetas 12 → 16; título → contenido 10 → 8; filas `0 14px 0 6px` → `0 16px 0 8px`; columnas de la fila 10 → 8; sedes entre sí 6 → 8 y padding 12 → 16; pista del control 3 → 4; tooltip `12px 14px` → 16; cartel `28px 22px` → `32px 24px`; cuadro vacío `22px 18px` → `24px 16px`; caja de pasados `4px 14px` → `0 16px`; sedes → línea 10 → 4 y línea → lista 6 → 4 (la línea mide 44 de alto por el botón de la regla, así que el aire visible sigue siendo de unos 16).

**Excepciones:**

| Valor | Dónde | Por qué |
|---|---|---|
| 1.5px | aro de la tabla elegida y borde del cuadro vacío | Son bordes |
| 2px | aro de foco (`outline: 2px`, `outline-offset: 2px`) | Es un borde |
| 3px | filete izquierdo de la fila propia | Es un borde |
| −8px | márgenes laterales de la barra de semana | Compensan los 44 de las flechas para que el dibujo quede alineado con el borde de la lista |
| −16px | márgenes laterales de la fila de sedes y del control de tablas con tres o más | Hacen que la fila deslizable llegue al borde de la pantalla |
| 40px | lo que asoma la tarjeta siguiente en la fila de encuentros | Es resultado del ancho de la tarjeta, no un espaciado |

Las medidas de componentes no son espaciado:

- tarjeta de la fila: ancho `min(340px, 100% − 40px)`;
- fila del Olimpo y fila propia: alto mínimo 56; línea "y N más": 40;
- columna del puesto: 40 de ancho; foto: 40;
- barra de semana: 44 de alto, flechas de 44×44;
- control de tablas: botones de 44 de alto mínimo, pista de 52;
- sedes: 36 de alto, con área de toque de 44;
- botón de la regla: 44×44 con ícono de 20;
- miniatura de un encuentro pasado: 48×48; fila de pasado: 64 de alto mínimo;
- etiqueta de Aura de la tarjeta: 24 de alto.

Todo lo tocable mide al menos 44×44.

---

## Typography

### Tamaños: cuatro

Es la escala de la 219, que ya usa la tarjeta del encuentro, más el 22 de los títulos de sección.

| Role | Size | Weight | Line Height | Fuente | Dónde |
|------|------|--------|-------------|--------|-------|
| Label | 13px | 400 | 1.4 | Geologica | "3 próximos"; fechas de la semana; línea que describe la tabla; "y 14 más con 2 de Aura"; "· con 1 más" y "· sin Aura todavía"; fecha y "anotados" o "fueron" de un pasado; cuerpo del tooltip (con 1.5) |
| Label fuerte | 13px | 700 | 1.2 | Montserrat | "Nuevo"; "+1" de la etiqueta de Aura; "Cómo se arma." del tooltip |
| Body | 15px | 400 | 1.5 | Geologica | nombre de cada alumno (una línea); texto del cuadro vacío, de los carteles y del error |
| Body fuerte | 15px | 700 | 1.2 | Montserrat | puesto; número de Aura; "Esta semana" y "Semana pasada"; "Vos"; título y número de un encuentro pasado; título del cuadro vacío |
| Heading | 18px | 700 | 1.2 | Montserrat | número del primer puesto; título de los carteles |
| Display | 22px | 700 | 1.2 | Montserrat, `-0.01em` | títulos de sección "Encuentros" y "Olimpo" |

**[ajuste]** respecto del sketch:

- títulos de sección de 19/800 a 22/700. Con 18 quedaban del mismo tamaño que el título de la tarjeta que tienen debajo. El 22/700 con `-0.01em` ya existe en la app (título de "Tu plan");
- "Esta semana" de 14.5 a 15; fechas, bajada y pasados de 12.5 a 13;
- nombre de 14.5/500 a 15/400; puesto y Aura de 15/800 a 15/700; primer puesto de 17/800 a 18/700;
- "Nuevo" de 11/600 a 13/700; etiqueta de Aura de 12/700 a 13/700;
- cartel: título 18/700 (igual), texto de 14 a 15; cuadro vacío de 14 a 15;
- tooltip de 13/1.45 a 13/1.5.

Los números (puesto, Aura, anotados) usan `font-variant-numeric: tabular-nums`.

### Pesos: 400 y 700

400 es Geologica y 700 es Montserrat. Geologica nunca va en 700 (ese peso no está cargado).

**Excepciones, todas heredadas:**

| Peso | Elemento | Motivo |
|---|---|---|
| 600 | texto de los botones `pd-cta` (Geologica 15) y de los dos controles de la fase, tablas y sedes (Geologica 13, line-height 1.2) | Es la tipografía de botón de la app. Los controles llevan el mismo peso elegidos o sin elegir: así una sede no cambia de ancho al tocarla |
| 800 | rótulo de la tarjeta ("EN 7 DÍAS") y "ENCUENTROS QUE YA PASARON" (Montserrat 13, mayúsculas, `.08em`) | Mixin existente `mt-block-title` |

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | la página crema del layout (`$brand-cream #f2ede5` con su fondo; para el contraste se toma el punto más oscuro medido en la app, `#e4dfd7`) | Fondo de Ágora. `q-page` transparente, como hoy |
| Secondary (30%) | blanco con borde `$pd-light-line #e5dbcd` (tarjetas de encuentro, lista del Olimpo, caja de pasados, carteles); arena `#f3ede4` (fila propia); `#e6dccb` (pista del control de tablas); `$pd-surface #2c2318` (sede elegida y tooltip) | Superficies |
| Accent (10%) | terracota: `$pd-terra-ink #96593a`, `$pd-kicker-ink #7e4529` y el degradé de `pd-cta` (`$pd-btn-a #a35f3c → $pd-btn-b #7e4529`) | Solo en la lista de abajo |
| Aura (dorado) | `$pd-gold-ink #7d6520` sobre `$pd-gold-tint #f6efdc`; chispa `$pd-aura-spark #c9a227` (decorativa) | Solo en la lista de abajo |
| Hecho | `$pd-sage #3f6a47` sobre `$pd-sage-tint #e9f0e6` | Pastillas "Vas" y "Reservado" de la tarjeta (heredado) |
| Destructive | ninguno nuevo | Ágora no suma acciones destructivas. Darse de baja sigue en la página del encuentro. El aviso "Se canceló" de la tarjeta se hereda de la 219 |

**El terracota se usa solo en:**

1. los botones primarios: "Asisto" y "Reservar" de la tarjeta (heredados), "Ir a mi Perfil" y "Ver planes" de los carteles;
2. el borde y el texto de los botones secundarios: "Lista de espera" (heredado) y "Reintentar";
3. lo que ya trae la tarjeta: su rótulo, la franja del mes y el ícono del lugar;
4. el número del primer puesto (`$pd-terra-ink`);
5. el aro y el texto de la tabla elegida (`$pd-kicker-ink`);
6. el filete de la fila propia (`$pd-terra-ink`) y su puesto (`$pd-kicker-ink`);
7. las flechas de la semana, el ícono de la regla y el enlace "Ver la semana pasada" (`$pd-kicker-ink`);
8. el rótulo "Encuentros que ya pasaron" (`$pd-kicker-ink`);
9. el ícono de los carteles (`$pd-terra-ink`);
10. el aro de foco (`$pd-terra-ink`).

**El dorado se usa solo en** (regla de marca: dorado = Aura):

1. la chispa ✦ al lado de cada número de Aura, en las filas y en la fila propia;
2. la etiqueta "+1 ✦" de la tarjeta del encuentro.

**Nunca dorado:** el primer puesto, la fila propia, "Nuevo", la sede elegida. **Nunca azul.** No hay medallas, copas ni premios.

### Tokens nuevos

| Token | Valor | Dónde se declara | Uso |
|---|---|---|---|
| `$pd-sand` | `#f3ede4` | `_premium-card.scss`. Hoy es la variable local `$wait-bg` de `EncuentroCard.vue`: se sube para no repetir el valor | Fondo de la fila propia y de la fila "Vos" dentro de la lista |
| `$pd-light-line-soft` | `#f0e8dc` | `_premium-card.scss`. Hoy es la variable local `$foot-line` de `EncuentroCard.vue` | Separador entre filas del Olimpo y entre pasados |
| `$pd-seg-track` | `#e6dccb` | `_premium-card.scss` | Pista del control de tablas |

El gris del puesto repetido es `$info #6b6459`, que ya existe en `quasar.variables.scss`. Las sombras son las que ya existen: `0 6px 18px rgba($primary, 0.1)` en la tarjeta del encuentro, la de `pd-surface-light` (`0 6px 18px rgba(150, 89, 58, 0.06)`) en la lista, los pasados y los carteles, y dos nuevas sin token: `0 2px 6px rgba(44, 35, 24, 0.14)` en el botón de la tabla elegida y `0 10px 26px rgba(0, 0, 0, 0.35)` en el tooltip.

**Radios:** 16 en tarjetas, lista, caja de pasados, carteles y cuadro vacío; 12 en la pista del control, el tooltip y la miniatura de un pasado; 8 en el botón de tabla; 10 en los botones (`pd-cta`); 999 en sedes y etiquetas.

### Pares del sketch que no llegan a AA y cómo se corrigen

| Par del sketch | Ratio | Corrección | Ratio nuevo |
|---|---|---|---|
| puesto repetido `#b9ab95` sobre blanco | 2.25 | `$info #6b6459`. Sigue viéndose atenuado frente al puesto normal (`#2c2318`, 15.43) | 5.85 |
| "Encuentros que ya pasaron" `#8a7f70` sobre la página | 2.96 | `$pd-kicker-ink #7e4529` con `mt-block-title` | 5.72 |
| bajada de la tabla, fechas de la semana y "3 próximos" `#6b6459` sobre la página | 4.41 | `$pd-ink-2 #5f584d` | 5.30 |
| pista del control `#e6dccb` contra la página | 1.02 (no es texto) | El elegido ya no depende de la pista: lleva un aro de 1.5px `$pd-kicker-ink` y el texto en el mismo color. La pista queda como adorno, con borde `1px solid $pd-light-line` | aro 5.58 contra la pista y 7.58 contra el blanco |
| sede elegida: tinte `#f3e3cf` contra el blanco de las otras | 1.26 (no es texto) | La elegida pasa a `$pd-surface` con texto `$pd-cream`, como en las variantes A y C del mismo sketch. Propuesta 5 | 12.49 el texto; 15.43 el relleno contra las otras |
| borde del cuadro vacío `#cdbfa9` | 1.36 (no es texto) | `1.5px dashed $pd-light-edge #8c806f` | 2.91 a 3.32 según el punto de la página; es adorno, no un control |

El fondo de la fila propia del sketch (`#fbf3e2`) sí llegaba a AA. Se cambia por otra razón: es un crema amarillento del mismo tono que el tinte de Aura, y el dorado es solo para Aura. Pasa a arena `$pd-sand`. Es lo mismo que hizo la 219 con la pastilla de lista de espera. Propuesta 6.

### Contrastes (WCAG), calculados

Fórmula: `(L1 + 0.05) / (L2 + 0.05)` con la luminancia relativa de sRGB. La página se toma en `#e4dfd7`, su punto más oscuro (peor caso para texto oscuro).

| Par | Ratio | Uso |
|---|---|---|
| `#2c2318` / `#e4dfd7` | 11.64 | títulos de sección; "Esta semana"; título del cuadro vacío |
| `#5f584d` / `#e4dfd7` | 5.30 | "3 próximos"; fechas de la semana; bajada de la tabla; texto del cuadro vacío |
| `#7e4529` / `#e4dfd7` | 5.72 | "Encuentros que ya pasaron"; "Ver la semana pasada"; flechas e ícono de la regla (no texto, ≥ 3) |
| `#5f584d` / `#e6dccb` | 5.17 | tabla sin elegir, sobre la pista |
| `#7e4529` / `#ffffff` | 7.58 | tabla elegida |
| `#5f584d` / `#ffffff` | 7.02 | sede sin elegir; "y N más"; fecha y "anotados" de un pasado; texto de los carteles |
| `#f0e6d6` / `#2c2318` | 12.49 | sede elegida; cuerpo del tooltip |
| `#ffffff` / `#2c2318` | 15.43 | "Cómo se arma." del tooltip |
| `#2c2318` / `#ffffff` | 15.43 | puesto, nombre y Aura de una fila; "Nuevo"; título de un pasado |
| `#6b6459` / `#ffffff` | 5.85 | puesto repetido |
| `#6b6459` / `#f3ede4` | 5.02 | puesto repetido en la fila "Vos" de la lista |
| `#96593a` / `#ffffff` | 5.55 | primer puesto; ícono de los carteles; rótulo de la tarjeta |
| `#7e4529` / `#f3ede4` | 6.51 | puesto de la fila propia |
| `#2c2318` / `#f3ede4` | 13.26 | "Vos" y Aura de la fila propia |
| `#5f584d` / `#f3ede4` | 6.04 | "· con 1 más" de la fila propia |
| `#96593a` / `#f3ede4` | 4.77 | filete de la fila propia (no texto, ≥ 3) |
| `#7d6520` / `#f6efdc` | 4.87 | "+1" de la etiqueta de Aura |
| `#ffffff` / `#a35f3c` | 4.93 | texto de `pd-cta`, en su punto más claro (7.58 en el más oscuro) |
| `#7e4529` / `#ffffff` | 7.58 | aro del punto de "Nuevo" sobre la tarjeta (no texto, ≥ 3) |
| `#f0e6d6` / `#96593a` | 4.49 | punto sobre la barra (no texto, ≥ 3; es el par de hoy) |
| `#96593a` / `#e4dfd7` | 4.18 | aro de foco contra la página (no texto, ≥ 3) |
| `#8c806f` / `#ffffff` | 3.87 | borde de una sede sin elegir contra su relleno (no texto, ≥ 3) |
| `#8c806f` / `#e4dfd7` | 2.91 | el mismo borde contra el punto más oscuro de la página (3.32 contra `#f2ede5`). Es el token que la app ya usa para controles sobre la página. La sede se identifica por su texto (7.02), así que no depende de este borde |
| `#c9a227` / `#ffffff` | 2.42 | chispa ✦: decorativa, con `aria-hidden`. El texto para lector de pantalla dice "de Aura" |

Ningún texto lleva color con transparencia. Las transparencias quedan en las sombras.

---

## Pantalla 1 — Estructura de Ágora (D-28)

```
┌ encabezado de la app (sin cambios) ──────────────────────────────┐
│ (h1 "Ágora", solo para lector de pantalla)                       │
│ Encuentros   3 próximos                        h2 Display + Label│
│ ┌ tarjeta "La plaza" ──────────────────┐ ┌ la siguiente         │
│ │ EN 7 DÍAS ● Nuevo            [+1 ✦]  │ │ asoma 40 px           │  ← se desliza
│ │ [mini] Taller de movilidad           │ │                       │
│ │ (●●●) 14 de 20 lugares    [Reservar] │ │                       │
│ └──────────────────────────────────────┘ └                       │
│ Olimpo                                         h2 Display        │
│  ‹        Esta semana                    ›                       │
│      30 de noviembre al 6 de diciembre                           │
│ ┌ [ Aura de la semana ]  Aura recibida  ┐      control de tablas │
│ (Mario Bravo) (Todas las sedes)                sedes             │
│ Clases, entrenamientos, encuentros y regalos            (i)      │
│ ┌ lista ───────────────────────────────────────────────────────┐ │
│ │ 1.º (foto) Martina G.                              45 ✦      │ │
│ │ 2.º (foto) Lucas P.                                40 ✦      │ │
│ │ 2.º (foto) Sofía R.                                40 ✦      │ │
│ │ …  hasta 10 filas                                            │ │
│ │       y 14 más con 20 de Aura                                │ │
│ │▌14.º (foto) Vos · con 1 más                        15 ✦      │ │
│ └──────────────────────────────────────────────────────────────┘ │
│ ENCUENTROS QUE YA PASARON                                        │
│ ┌ [mini] Entrenamiento en la playa            18 anotados      ┐ │
│ │ [mini] Clase abierta de parada de manos     16 fueron        │ │
│ └──────────────────────────────────────────────────────────────┘ │
└ barra de abajo: Mi Templo · Ágora ● · Entrenar · Reservas · Oráculo ┘
```

- **Orden fijo:** Encuentros, Olimpo, Encuentros que ya pasaron. No se reordena según la situación del alumno.
- **Sin título visible de pantalla.** Como en el sketch, y como quedó Oráculo. El `<h1>` "Ágora" (`AGORA_TAB_LABEL`) existe solo para lector de pantalla. Los títulos visibles son los de sección, cada uno un `<h2>`.
- **Página:** `q-page` transparente, `padding: 16px 0 24px`. Cada sección lleva `padding: 0 16px`, menos la fila de encuentros, que llega a los bordes.
- **Scroll:** el normal de `q-page`, vertical, como Mi Templo. La pantalla siempre scrollea: la lista del Olimpo no entra entera en ningún teléfono. Las únicas filas que se deslizan de costado son la de encuentros y la de sedes (y el control de tablas con tres o más).
- **Nada queda fijo** sobre la barra. La fila propia es la última fila de la lista, no una barra pegada (D-28).
- **Títulos de sección:** `<h2>`, Display 22/700, `$pd-ink`, `margin: 0`. El de Encuentros lleva al lado el contador en Label `$pd-ink-2`, alineado a la línea de base (`display: flex; align-items: baseline; gap: 8px`). Debajo de cada título, 8 px. Entre el final de la fila de encuentros y "Olimpo", 8 px más los 16 de padding de la fila.

### Anchos y zona segura

| Ancho | Qué pasa |
|---|---|
| 390 (el del sketch) | tarjeta de 318, asoma 40 de la siguiente. Dos sedes entran sin deslizar. Las dos tablas en mitades de 174 |
| 360 | tarjeta de 288. Las mitades del control miden 159: "Aura de la semana" entra en una línea. El nombre del alumno se corta con "…" si no entra (le quedan unos 150 px en la fila propia) |
| 320 | tarjeta de 248. Mitades de 139. Con plan de una sede, las dos sedes siguen entrando sin deslizar |
| Escritorio (riel lateral) | la regla de hoy: página de 630 de ancho máximo, centrada. Las tarjetas de la fila miden 340 y se ve una y casi toda la segunda. El tooltip mide 320 |

- **A 360 o menos, el pie de la tarjeta puede pasar a dos renglones** ("14 de 20 / lugares") o crecer en alto con el cupo lleno y gente en espera. No se recorta ningún texto: el pie tiene alto mínimo, no alto fijo, y todas las tarjetas de la fila toman el alto de la más alta. Son anchos de letra estimados: **el ejecutor lo verifica a 360 y a 320** con los estados `lleno` (con lista de espera), `reservar` y `espera`.
- **Zona segura:** la página no suma `env(safe-area-inset-*)`. Arriba lo resuelve el encabezado y abajo la barra (`.mobile-footer { padding-bottom: env(safe-area-inset-bottom) }`, verificado en `MainLayout.vue`). El marco del sketch (390×844 con barra de estado de 47, encabezado de 56, barra de 56 y franja de 34) deja 651 de alto útil: al entrar se ven el encuentro más cercano, los controles del Olimpo y los primeros puestos. Es una estimación, no una medida en dispositivo.
- **Letra grande** (el tamaño de letra del sistema escala el WebView): las filas crecen en alto, los nombres se cortan con "…" y los textos de los controles pueden pasar a dos renglones. Nada se superpone.

---

## Pantalla 2 — Encuentros (COM-07, D-21 a D-25)

### Fila que se desliza

| Pieza | Estilo |
|---|---|
| Contenedor | `role="list"`, `aria-label="Próximos encuentros"`. `display: flex; align-items: stretch; gap: 16px; padding: 4px 16px 16px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-left: 16px; overscroll-behavior-x: contain`. Sin barra de scroll a la vista (`scrollbar-width: none` y `::-webkit-scrollbar { display: none }`) |
| Cada tarjeta | envuelta en un `role="listitem"` con `flex: none; width: min(340px, calc(100% - 40px)); scroll-snap-align: start` |
| Asomo | 40 px de la tarjeta siguiente: avisa solo que hay más. No hay flechas ni puntitos |
| Un solo encuentro | la tarjeta ocupa todo el ancho (`width: 100%`) y la fila no se desliza |
| Ninguno | el cuadro vacío, a todo el ancho (ver Estados) |

- **[ajuste]** `scroll-snap-align: start` con `scroll-padding-left: 16px` en lugar de `center`: cada tarjeta frena alineada con el margen de la pantalla, igual que los títulos.
- **[ajuste]** `align-items: stretch` en lugar de `flex-start`: todas las tarjetas miden lo mismo de alto aunque una tenga el título en dos renglones.
- **Orden:** por fecha y hora, la más cercana primero. Lo manda el servidor.
- **Qué entra:** todos los encuentros del país del alumno que todavía no empezaron, de cualquier sede (D-21). Cada fecha es un encuentro y una tarjeta (219 D-29), también cuando son varias fechas del mismo grupo (Propuesta 10).
- **Contador del título:** "1 próximo" o "{n} próximos". Sin encuentros no se muestra.
- **Con teclado:** cada tarjeta ya es enfocable. Al recibir el foco, el navegador la trae a la vista. La fila no necesita teclas propias.

### La tarjeta: qué cambia en la primera línea

`EncuentroCard.vue` suma dos props y nada más:

| Prop (nombre sugerido) | Valor en Mi Templo | Valor en Ágora |
|---|---|---|
| `context` | `'mi-templo'` (por defecto) | `'agora'` |
| `isNew` | `false` (por defecto) | `true` si el alumno todavía no lo vio (Pantalla 5) |

Con `context="agora"`:

```
EN 7 DÍAS  ● Nuevo                                   [ +1 ✦ ]
└ rótulo    └ punto + palabra, si es nuevo            └ etiqueta de Aura, a la derecha
```

| Pieza | Regla |
|---|---|
| Rótulo (izquierda) | la distancia, con el mismo estilo `mt-block-title` de "PRÓXIMO ENCUENTRO". La página le pasa `relativeFutureLabel(date, now, timezone)` en la prop `kicker`: "HOY", "MAÑANA", "EN 7 DÍAS", "EN 2 SEMANAS" (el CSS lo pasa a mayúsculas). **[ajuste]**: desde 14 días la función dice semanas, así que el "En 16 días" del sketch se lee "EN 2 SEMANAS" |
| "Nuevo" | solo con `isNew`. `NoveltyDot` (trae 8 px de margen a la izquierda y la palabra "Novedad" para lector de pantalla) y, a 4 px, la palabra "Nuevo" en Label fuerte 13/700 `$pd-ink`, con `aria-hidden="true"` para que no se lea dos veces |
| Etiqueta de Aura (derecha, `margin-left: auto`) | `display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 999px`, fondo `$pd-gold-tint`, texto `$pd-gold-ink` en Label fuerte 13/700: "+{n}" y la chispa ✦ en `$pd-aura-spark` con `aria-hidden`. Para lector de pantalla suma "de Aura al anotarte". **[ajuste]** del 22 de alto, `0 9px` y 12/700 del sketch |
| Cuándo va la etiqueta de Aura | la misma condición de la pastilla de la página (`auraPill()` de la 219): el encuentro no es reservable, da Aura y el botón dice "Asisto"; o el alumno ya va y sumó Aura. Con cupo lleno, en espera, cancelado o empezado **no va** |
| Lo que deja de ir a la derecha | la distancia ("en 23 días") y "N fechas": en Ágora la distancia es el rótulo y cada fecha tiene su tarjeta |
| Alto del encabezado | `min-height: 24px` en este contexto, para que las tarjetas con etiqueta y sin etiqueta queden alineadas |

Además, para que las tarjetas de la fila midan lo mismo: la raíz de la tarjeta pasa a `display: flex; flex-direction: column` y su cuerpo a `flex: 1`. En Mi Templo no cambia nada a la vista.

### Estados que se heredan de la 219 sin cambios

| Estado | Pie de la tarjeta |
|---|---|
| `asisto` | botón "Asisto". Anota ahí mismo |
| `lleno` | botón secundario "Lista de espera" |
| `vas` | pastilla salvia "Vas" |
| `espera` | pastilla arena "Sos el 5.º en espera" |
| `reservar` | botón "Reservar" con flecha. Lleva a Reservas con el horario ubicado |
| `reservado` | pastilla salvia "Reservado" |
| `cancelado` | sin botón, título tachado y aviso "Se canceló este encuentro". Solo lo ve quien había puesto "Asisto", hasta la hora de inicio original |
| Avisos de cambio | "Cambió el lugar", "Cambió la hora", "Cambió la fecha", "Cambiaron los datos": iguales |

- Contador, caras, tocar la tarjeta para abrir la página del encuentro, `:loading` en el botón y los avisos (`$q.notify`) de anotarse: los de la 219.
- **Después de "Asisto" o "Lista de espera",** esa tarjeta cambia en su lugar. La fila no se reordena ni vuelve al principio.
- **La app no muestra "dirigido a" ni sedes convocadas** (D-22). Hoy no hay ningún texto así en la app (verificado buscando "convocad" y "dirigido" en `el-templo-app/src`): no hay nada que sacar.
- Un encuentro al que el alumno no puede anotarse (solo alumnos activos, y él no tiene plan) no llega a la fila: el servidor no lo manda, como hoy en Mi Templo (Propuesta 24).

### Encuentros que ya pasaron (D-25)

Tercera sección, debajo del Olimpo, a 24 px de la lista.

| Pieza | Estilo |
|---|---|
| Rótulo | `<h2>` "Encuentros que ya pasaron" con `mt-block-title` y `color: $pd-kicker-ink`. `margin: 0 0 8px` |
| Caja | `pd-surface-light` (blanco, borde `$pd-light-line`, radio 16), `padding: 0 16px`. **[ajuste]** del blanco al 75% del sketch: blanco sólido, para que el contraste no dependa del fondo |
| Fila | `display: flex; align-items: center; gap: 16px; min-height: 64px; padding: 8px 0`. Entre filas, `border-top: 1px solid $pd-light-line-soft` |
| Miniatura | 48×48, radio 12, `EncuentroCover` con `filter: saturate(0.55)`. Decorativa. **[ajuste]** del 46 con radio 10 y opacidad .85 |
| Título | `<h3>`, Body fuerte 15/700 `$pd-ink`, hasta 2 renglones |
| Fecha | Label `$pd-ink-2`, 4 px debajo: "Sábado 28 de noviembre" (`longDateEs` con mayúscula inicial) |
| Cuántos (derecha, `margin-left: auto`, sin partir) | número en Body fuerte 15/700 `$pd-ink` y la palabra en Label `$pd-ink-2` |

**El texto dice la verdad en cada caso:**

| Encuentro | Qué número es | Texto |
|---|---|---|
| Con "Asisto" (no se toma asistencia, EVT-04) | los anotados al empezar | "**18** anotados" · "**1** anotado" · "Nadie se anotó" |
| Reservable con la asistencia tomada | los presentes de Reservas | "**16** fueron" · "**1** fue" · "Nadie fue" |
| Reservable sin asistencia tomada | las reservas | "**12** anotados" (Propuesta 12) |

El servidor manda el número y cuál de los dos es (`anotados` o `fueron`); la app solo elige la palabra.

- **Cuáles:** los que empezaron en los últimos 30 días, del país del alumno, hasta 5, del más reciente al más viejo. Los cancelados no aparecen (Propuesta 11).
- **No se tocan:** las filas no son enlaces ni botones (Propuesta 11).
- **Sin pasados:** la sección entera no se dibuja, tampoco el rótulo.
- **Si la carga falla:** la sección no se dibuja. No hay cartel de error para esta lista.

---

## Pantalla 3 — Olimpo (COM-01 a COM-05, D-06 a D-18)

Todo lo de esta pantalla se dibuja solo si el alumno puede ver el Olimpo. Si no, debajo del título va un cartel (ver Estados).

### Selector de semana (D-16)

```
 ‹            Esta semana              ›
      30 de noviembre al 6 de diciembre
```

| Pieza | Estilo |
|---|---|
| Contenedor | `role="group"`, `aria-label="Semana del Olimpo"`. `display: flex; align-items: center; justify-content: space-between; min-height: 44px; margin: 0 -8px` |
| Flechas | `<button type="button">` de 44×44, sin fondo, ícono `chevron_left` / `chevron_right` de 24 en `$pd-kicker-ink`. `aria-label`: "Semana anterior" y "Semana siguiente" (los mismos de `WeekHeader.vue`). **[ajuste]** del 44×40 del sketch |
| Flecha sin destino | atributo `disabled` y color `$pd-light-edge`. En "Esta semana" no hay siguiente; en "Semana pasada" no hay anterior |
| Centro | dos renglones centrados, dentro de un `aria-live="polite"`: "Esta semana" o "Semana pasada" en Body fuerte 15/700 `$pd-ink`, y las fechas en Label `$pd-ink-2` |
| Fechas | `weekRangeLabel(lunes)`: "30 de noviembre al 6 de diciembre"; si no cruza de mes, "23 al 29 de noviembre". **[ajuste]**: el sketch escribía "lunes 30 de noviembre al domingo 6", que a 360 no entra en un renglón |

- Hay dos semanas. El lunes de cada una lo manda el servidor (D-05: la semana es la del país del alumno). La app no calcula la semana.
- Cambiar de semana conserva la tabla y la sede elegidas.

### Control de tablas (D-09, D-10)

| Cantidad de tablas | Cómo se ve |
|---|---|
| 2 (esta fase) | control de dos botones del mismo ancho, dentro de una pista |
| 3 o más | **el mismo control, que pasa a deslizarse de costado**: cada botón toma el ancho de su texto y la pista llega al borde de la pantalla, con el siguiente botón asomando |
| 1 | el control no se dibuja; el nombre de la tabla va al principio de la línea que la describe, en Label fuerte |

| Pieza | Estilo |
|---|---|
| Pista | `role="tablist"`, `aria-label="Tablas del Olimpo"`. `display: flex; padding: 4px; border-radius: 12px; background: $pd-seg-track; border: 1px solid $pd-light-line`. A 8 px de la semana |
| Botón | `role="tab"`, `flex: 1; min-height: 44px; padding: 0 8px; border: 0; border-radius: 8px; background: none`. Texto Geologica 13/600 `$pd-ink-2`, centrado |
| Elegido | `background: #fff; color: $pd-kicker-ink; box-shadow: 0 0 0 1.5px $pd-kicker-ink, 0 2px 6px rgba(44, 35, 24, 0.14)`. **[ajuste]**: el aro es nuevo; en el sketch el elegido era solo un blanco sobre la pista (1.36:1) |
| Con 3 o más | la pista suma `overflow-x: auto; margin: 0 -16px; padding: 4px 16px; border-radius: 0; border-left: 0; border-right: 0`, sin barra de scroll a la vista. Cada botón: `flex: none; min-width: 120px; padding: 0 16px`. Al elegir uno se lo trae a la vista (`scrollIntoView({ inline: 'nearest', block: 'nearest' })`) |

- **Cómo crece (D-10).** La lista de tablas llega de la API: cada una con su clave, su nombre, su bajada y su regla. El componente recibe la lista y decide el modo solo por la cantidad. **Sumar la tercera tabla es sumar un elemento a esa lista: no se toca la pantalla.**
- Para que dos nombres entren en mitades a 320 px, el nombre de una tabla no pasa de 18 caracteres.
- Teclado: un solo punto de tabulación. Flecha izquierda y derecha mueven y eligen; Inicio y Fin van a la primera y a la última. Es el patrón de `EntrenarTabs.vue`.
- Cada botón apunta con `aria-controls` al bloque de abajo (sedes, línea y lista), que lleva `role="tabpanel"` y `aria-labelledby` de la tabla elegida.
- Cambiar de tabla conserva la semana y la sede.

### Fila de sedes (D-11, D-12)

| Plan del alumno | Botones, en este orden |
|---|---|
| De una sede | su sede y "Todas las sedes". Entran sin deslizar |
| De todas las sedes | "Todas las sedes", su sede y después cada una de las demás sedes de su país, por orden alfabético de calle. La fila se desliza |
| Sede virtual o sin lista propia | solo existe "Todas las sedes": con una sola opción la fila no se dibuja |

| Pieza | Estilo |
|---|---|
| Contenedor | `role="radiogroup"`, `aria-label="Sede"`. `display: flex; gap: 8px; overflow-x: auto; margin: 8px -16px 0; padding: 4px 16px`, sin barra de scroll a la vista |
| Botón | `role="radio"`, `aria-checked`. `flex: none; height: 36px; padding: 0 16px; border-radius: 999px; background: #fff; border: 1px solid $pd-light-edge`. Texto Geologica 13/600 `$pd-ink-2`, en un renglón. Área de toque de 44 con `pd-hit-44`. **[ajuste]** del 32 de alto del sketch |
| Elegido | `background: $pd-surface; border-color: $pd-surface; color: $pd-cream`. **[ajuste]** del tinte terracota de la B (Propuesta 5) |

- **Nombres:** la calle de la sede, sin "Sede" ni "El Templo" adelante: "Mario Bravo", "Juan B. Justo". La general, "Todas las sedes". Los manda el servidor, que también dice cuál es la del alumno. Las sedes son las del país del alumno: Argentina y España no se mezclan (D-11).
- **Al entrar** queda elegida la sede del alumno (COM-01). Si no tiene lista propia, "Todas las sedes".
- Con la fila deslizable, la sede elegida se trae a la vista al entrar.
- Teclado: un solo punto de tabulación; las flechas mueven y eligen.

### Línea que describe la tabla y la regla (D-18, COM-04)

```
Clases, entrenamientos, encuentros y regalos                (i)
```

- Fila con `position: relative; display: flex; align-items: center; min-height: 44px`, a 4 px de las sedes.
- A la izquierda, la bajada de la tabla en Label `$pd-ink-2` (hasta 2 renglones).
- A la derecha (`margin-left: auto; margin-right: -12px`), el botón de la regla: `<button type="button">` de 44×44 sin fondo, con el ícono `info` de 20 en `$pd-kicker-ink`. **[ajuste]**: en el sketch iba pegado al texto; a la derecha el tooltip tiene siempre la misma posición y no hay que medir nada.

**El tooltip**

| Aspecto | Contrato |
|---|---|
| Qué es | un globo que se abre y se cierra al tocar el botón. **No es `q-tooltip`**: ese abre al pasar el mouse o al mantener apretado, y no con un toque ni con el teclado |
| Dónde | debajo de la línea, pegado a la derecha: `position: absolute; top: 100%; right: 0; z-index: 5; width: min(320px, 100%)`. Queda encima de las primeras filas de la lista |
| Aspecto | `padding: 16px; border-radius: 12px; background: $pd-surface; color: $pd-cream; box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35)`. Texto Label 13/1.5. Piquito: un rombo de 12 px del mismo color, arriba, a 16 px del borde derecho (debajo del ícono) |
| Se abre | tocando el botón, o con Enter o Espacio con el foco en él |
| Se cierra | tocando el botón otra vez; tocando fuera; con Escape (el foco se queda en el botón); cuando el foco sale del botón; al cambiar de tabla, de sede o de semana |
| Lector de pantalla | el botón lleva `aria-label="Cómo se arma esta tabla"`, `aria-expanded` y `aria-controls`. El globo es un contenedor con `role="status"` que está siempre en la página, vacío cuando está cerrado: al abrirse, el texto se anuncia solo |
| Adentro | solo texto. No lleva botones ni enlaces, así que no atrapa el foco |
| Movimiento | aparece y desaparece sin transición |

**Texto exacto.** Primero "Cómo se arma." en Label fuerte blanco, y después cuatro frases seguidas:

| Tabla | Frase propia (llega de la API, **[BORRADOR]**) | Frases comunes (en `agora-copy.ts`) |
|---|---|---|
| Aura de la semana | "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan." | "Si dos tienen la misma Aura, comparten el puesto. La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura. Se reinicia cada lunes." |
| Aura recibida | "Suma el Aura que te regalaron tus profes y tus compañeros en la semana." | las mismas |

La primera frase y "Se reinicia cada lunes" salen del sketch. "Los premios de una sola vez no cuentan" (D-02) y la frase del corte (D-14b) son nuevas: **[BORRADOR]**, Propuestas 1 y 26.

### La lista (D-06 a D-08, D-14, D-14b)

Contenedor: `pd-surface-light` con `overflow: hidden`, a 4 px de la línea. Adentro, en este orden: las filas (hasta 10), la línea del corte si corresponde y la fila propia.

**Fila de un alumno**

```
[ puesto 40 ] [ foto 40 ] [ nombre, ocupa el resto ]      [ Aura ✦ ]
```

| Pieza | Estilo |
|---|---|
| Fila | `display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 0 16px 0 8px`. No es tocable: sin cursor de mano ni efecto al tocar |
| Puesto | `flex: none; width: 40px; text-align: center`. "1.º", "2.º", … Body fuerte 15/700 `$pd-ink` |
| Foto | `MemberAvatar` de 40: la foto, o las iniciales si no hay foto o falla |
| Nombre | `attendeeName()`: nombre de pila e inicial del apellido ("Martina G."). Body 15/400 `$pd-ink`, un renglón, con "…" si no entra |
| Aura | `flex: none`. Número con `formatAura()` en Body fuerte 15/700 `$pd-ink`; a 4 px, la chispa ✦ en `$pd-aura-spark`, con `aria-hidden` |
| Separador | `border-top: 1px solid $pd-light-line-soft` entre filas de **distinto** puesto. Entre empatados no hay línea: se leen como un grupo |

**[ajuste]**: foto de 40 (36 no existe en `MemberAvatar`) y fila de 56 en lugar de 52, para que la foto tenga 8 px arriba y abajo.

**Reglas de la lista**

| Regla | Cómo se ve |
|---|---|
| 10 alumnos en total (D-14) | nunca más de 10 filas, una por alumno. No hay "Ver más" |
| Los empatados comparten el puesto (D-06) | todas las filas del grupo muestran el mismo número |
| Número repetido atenuado (D-28) | la primera fila del grupo lleva el número en `$pd-ink`; las siguientes, en `$info #6b6459` |
| La numeración salta (D-07) | con dos 2.º, el que sigue es 4.º. Lo manda el servidor |
| Primer puesto destacado | el número va en Heading 18/700 `$pd-terra-ink`. Si varios comparten el 1.º, todos van así: ninguno se atenúa |
| Orden dentro de un empate (D-08) | el que manda el servidor. La app no reordena |
| Corte dentro de un empate (D-14b) | entran los que caben hasta completar 10; cuáles, lo decide el servidor (quien llegó antes a esa Aura). Después de la última fila va la línea del corte |
| Línea del corte | "y 14 más con 2 de Aura" (uno solo: "y 1 más con 2 de Aura"). `min-height: 40px; padding: 0 16px 0 56px` (queda alineada con los nombres), Label `$pd-ink-2`, con `border-top: 1px solid $pd-light-line-soft`. Va **una sola vez**, y solo si quedaron afuera alumnos con la misma Aura que la última fila |
| Menos de 10 alumnos con Aura | se muestran los que hay. Sin filas de relleno ni texto extra |
| El alumno está entre los 10 | su fila dice "Vos" en Body fuerte y lleva fondo `$pd-sand`. Además sigue la fila propia al final (Propuesta 3) |
| Tocar a alguien | no hace nada en esta fase |

**Ejemplo con la regla vigente** ("Aura recibida", todas las sedes): un alumno con 8, tres con 6, cuatro con 4 y diecisiete con 2.

```
 1.º  Martina G.     8 ✦     ← terracota, 18
 2.º  Lucas P.       6 ✦
 2.º  Sofía R.       6 ✦     ← número en gris
 2.º  Tomás D.       6 ✦     ← número en gris
 5.º  Camila F.      4 ✦
 5.º  Nicolás B.     4 ✦     ← gris
 5.º  Julieta S.     4 ✦     ← gris
 5.º  Agustín L.     4 ✦     ← gris
 9.º  Rocío M.       2 ✦
 9.º  Bruno A.       2 ✦     ← gris
      y 15 más con 2 de Aura
▌9.º  Vos · con 16 más   2 ✦
```

### Fila propia (D-15)

Es la última fila de la lista. Solo la ve el alumno. Nunca dice cuánto le falta para subir.

| Pieza | Estilo |
|---|---|
| Fila | la misma grilla de las demás (`gap: 8px; min-height: 56px; padding: 0 16px 0 8px`), con `background: $pd-sand; border-top: 1px solid $pd-light-line; box-shadow: inset 3px 0 0 $pd-terra-ink` |
| Puesto | `min-width: 40px`, sin partir, Body fuerte 15/700 `$pd-kicker-ink`. Puede ser largo ("134.º"): la columna crece |
| Foto | `MemberAvatar` de 40 con la foto del alumno (`profile.photoUrl`) o sus iniciales |
| Texto | "Vos" en Body fuerte 15/700 `$pd-ink`; lo que sigue, en Label `$pd-ink-2` |
| Aura | igual que en las filas |

| Caso | Puesto | Texto | Aura |
|---|---|---|---|
| Fuera de los 10 | "34.º" | "Vos" | "15 ✦" |
| Dentro de los 10 | "3.º" | "Vos" | "25 ✦" (además de su fila resaltada en la lista) |
| Empatado, se vea o no en la lista | "14.º" | "Vos · con 1 más" / "Vos · con 16 más" | "15 ✦" |
| Sin Aura, esta semana | "—" | "Vos · sin Aura todavía" | nada |
| Sin Aura, semana pasada | "—" | "Vos · sin Aura esa semana" | nada |
| Mirando la tabla de una sede que no es la suya (plan de todas las sedes) | sin puesto ni foto | "Tu Aura suma en Mario Bravo." en Label `$pd-ink-2`, con `padding: 0 16px` | nada (Propuesta 4) |
| Quien mira es del equipo (no es alumno) | — | la fila no se dibuja | — |

"con N más" cuenta a todos los que tienen su misma Aura menos él, se vean o no en la lista.

---

## Pantalla 4 — Estados

### Encuentros

| Estado | Qué se ve |
|---|---|
| Cargando | el título "Encuentros" sin contador y, en la fila, dos `CardSkeleton` (`inline`, radio 16, alto 202, el ancho de una tarjeta), quietos. `label="Cargando los encuentros"`. 202 = borde 2 + encabezado 36 + cuerpo 100 + pie 64 |
| Error | cuadro a todo el ancho con el aspecto del vacío: ícono `cloud_off` de 32 en `$info`, "No pudimos cargar los encuentros." y el botón secundario "Reintentar" (`pd-cta(44px)` con `pd-cta-secondary-light`, ancho automático). `role="alert"` |
| Sin encuentros próximos | cuadro a todo el ancho: `padding: 24px 16px; border: 1.5px dashed $pd-light-edge; border-radius: 16px; text-align: center`. Título "No hay encuentros próximos" (Body fuerte `$pd-ink`) y, a 4 px, "Cuando se publique uno lo vas a ver acá." (Body `$pd-ink-2`) |
| Un solo encuentro | una tarjeta a todo el ancho |
| Sin encuentros pasados | la tercera sección no se dibuja |

### Olimpo

| Estado | Qué se ve |
|---|---|
| Cargando, al entrar | el título "Olimpo"; la barra de semana, el control y las sedes como barras de esqueleto del mismo alto (44, 52 y 36); la lista con 10 filas de esqueleto (un círculo de 40 y dos barras) y una más para la fila propia. Todo `q-skeleton` con `animation="none"`. El bloque lleva `aria-busy="true"` y "Cargando el Olimpo" para lector de pantalla |
| Cargando, al cambiar de tabla, sede o semana | los controles siguen vivos y ya marcan lo elegido. Las filas se reemplazan por filas de esqueleto: tantas como tenía la lista anterior (mínimo 3). Lo que ya se pidió en esta visita se guarda y vuelve al instante |
| Error | dentro del contenedor de la lista: ícono `cloud_off` de 32 en `$info`, "No pudimos cargar el Olimpo." (Body `$pd-ink-2`) y "Reintentar", con `padding: 24px 16px` y centrado. `role="alert"`. Los controles siguen funcionando |
| Semana vacía (típico del lunes) | en lugar de las filas, el cuadro vacío: "Esta semana todavía no hay nadie" y "Sumá Aura y subí al Olimpo." Debajo, el enlace "Ver la semana pasada" (Geologica 13/600 `$pd-kicker-ink`, alto mínimo 44), que cambia la semana. A 8 px, el contenedor de la lista con solo la fila propia ("— · Vos · sin Aura todavía") |
| "Semana pasada" | la misma pantalla. La flecha izquierda queda sin destino. La fila propia dice "sin Aura esa semana" si no sumó |
| "Semana pasada" vacía | cuadro con "La semana pasada no hubo nadie en esta tabla.", sin enlace |
| Sede con menos de 10 alumnos | las filas que haya, sin relleno, y la fila propia |
| No participa de la comunidad (`oculto`, D-17) | cartel con botón a Perfil |
| Menor de 18 (`menor`) | cartel sin botón |
| Sin plan vigente (`sin_plan`) | cartel con botón a Planes |

**Sin movimiento.** Los esqueletos no laten ni brillan, con o sin `prefers-reduced-motion`. La fase no agrega ninguna animación.

### Los tres carteles

Van debajo del título "Olimpo", en lugar de la semana, los controles y la lista. El motivo lo manda el servidor (`olimpoAccess`): la app no lo deduce. Mientras carga se ve el esqueleto de arriba.

Aspecto común: `pd-surface-light`, `padding: 32px 24px`, centrado. Ícono `groups` de 40 en `$pd-terra-ink` (`aria-hidden`); a 8 px el título, `<h3>` en Heading 18/700 `$pd-ink`; a 8 px el texto, Body `$pd-ink-2`, `max-width: 320px`; a 16 px el botón, `pd-cta(48px)` con ancho automático y `min-width: 160px`.

| Motivo | Título | Texto | Botón |
|---|---|---|---|
| `oculto`: apagó "Mostrarme a mis compañeros" o "Aparecer en el Olimpo", respondió "No acepto" o no respondió | "El Olimpo de la semana" | "Para verlo y ser parte, participá de la comunidad de El Templo. Lo activás desde tu Perfil." **[BORRADOR]** | "Ir a mi Perfil" → `router.push({ path: '/profile', hash: '#comunidad' })`, el camino que ya usan la hoja "Quiénes van" y la página del encuentro |
| `menor` | "El Olimpo es para mayores de 18" **[BORRADOR]** | "Tu Aura sigue sumando igual." **[BORRADOR]** | ninguno: no se le ofrece mostrarse (219.1 D-13) |
| `sin_plan` | "El Olimpo es para alumnos con plan vigente" **[BORRADOR]** | "Con un plan activo vas a poder verlo y ser parte." **[BORRADOR]** | "Ver planes" (`PLAN_CARD_COPY.ctaView`) → `router.push({ name: 'planes' })` |

- El cartel de `oculto` **nunca dice "quienes eligieron aparecer"** ni señala que el alumno se ocultó (D-17). En Ágora no hay interruptor: el cambio se hace en Perfil, donde queda en el historial (VIS-06).
- Los encuentros, de arriba y de abajo, se ven igual en los tres casos.

---

## Pantalla 5 — Punto de aviso y "Nuevo" (D-24)

| Regla | Contrato |
|---|---|
| Cuándo se prende | hay al menos un encuentro próximo del país del alumno, de cualquier sede, que todavía no vio |
| Qué es "no lo vio" | se publicó después de la última vez que el alumno entró a Ágora. Si nunca entró, cuentan todos los próximos. No cuentan los cancelados, los que ya empezaron ni aquellos en los que ya está anotado, en espera o con reserva (Propuesta 8) |
| Cuándo se apaga | al entrar a Ágora, cuando la lista de encuentros cargó bien y no hay un pop-up de consentimiento encima (`consentStore.gate === 'clear'`). Si la carga falla, no se marca nada |
| Estando en Ágora | el punto no se dibuja (la misma idea que el punto de plan dentro de Planes) |
| El Olimpo | nunca prende el punto: ni el lunes, ni por subir o bajar un puesto |
| "Nuevo" en la tarjeta | lo llevan los encuentros que no había visto. Se queda mientras el alumno sigue en Ágora y ya no está la próxima vez que entra (como "NUEVO" de Novedades) |
| Una sola fuente | el punto del botón y los "Nuevo" salen del mismo dato |

**Aspecto**

- **En el botón Ágora** (barra y riel): el `.tab-dot` de hoy, en el lugar de hoy (`.mobile-tab__badge`, `.desktop-rail__badge`). `navTabDot('agora', …)` deja de devolver siempre `null` y devuelve el punto con su texto. Cambia 220 D-16; los tests que afirman "Ágora nunca lleva punto" cambian con esto.
- **En la tarjeta:** `NoveltyDot` al lado del rótulo, más la palabra "Nuevo" (Pantalla 2).
- Sin animación.

**Texto accesible del punto del botón** (`role="status"` con `aria-label`, el patrón de hoy): "Novedad: encuentro nuevo" con uno; "Novedades: {n} encuentros nuevos" con más. **[BORRADOR]**

---

## Pantalla 6 — Notificación del lunes (D-19, D-20)

| Aspecto | Contrato |
|---|---|
| A quién | a los alumnos que terminaron la semana en un puesto del 1.º al 10.º de **"Aura de la semana", en todas las sedes de su país** (Propuesta 13 sobre los empatados). Nunca a ocultos ni a menores |
| Cuándo | los lunes a las 10:00, hora del país del alumno. Una vez por semana **[BORRADOR]** |
| Título | "Llegaste al Olimpo" **[BORRADOR]** |
| Cuerpo | "Terminaste la semana en el puesto {n} entre todas las sedes, con {aura} de Aura. Mirá cómo quedó." **[BORRADOR]** |
| Ejemplo | "Terminaste la semana en el puesto 3 entre todas las sedes, con 45 de Aura. Mirá cómo quedó." |
| Género | el mismo texto en `title` / `titleFemale` y `body` / `bodyFemale` |
| Qué no dice | no nombra a otros alumnos, no dice "ranking", no promete premios y no dice cuánto faltó para subir |
| A dónde lleva | `/agora?semana=pasada&sedes=todas` |

**Al llegar por la notificación,** Ágora:

1. deja elegidas "Semana pasada", la tabla "Aura de la semana" y "Todas las sedes", que es donde vale el puesto del aviso;
2. baja hasta el título "Olimpo" (`scrollIntoView({ block: 'start' })`, con `behavior: 'auto'` si hay `prefers-reduced-motion`) y le pasa el foco;
3. limpia la query con `router.replace`, para que volver a entrar no repita el salto (el patrón de Reservas).

Si el alumno ya no puede ver el Olimpo (se ocultó entre el domingo y el lunes), ve el cartel que le toque.

**Para el planificador:**

- La app publicada (1.9.x) no conoce `/agora`. Hay que resolverlo como en la 219: destino `mi_templo` para la app vieja y la ruta nueva para la que la reconoce (`resolveTapRoute` en `boot/push-notifications.ts`, que hoy solo deja pasar `/encuentros/<n>`).
- La categoría del aviso, entre las que ya existen, queda a su criterio.

---

## Copywriting Contract

### Resumen para el checker

| Element | Copy |
|---------|------|
| Primary CTA | "Asisto" (heredado de la 219) en cada tarjeta de encuentro |
| Empty state heading | "No hay encuentros próximos" / "Esta semana todavía no hay nadie" |
| Empty state body | "Cuando se publique uno lo vas a ver acá." / "Sumá Aura y subí al Olimpo." + "Ver la semana pasada" |
| Error state | "No pudimos cargar los encuentros." + "Reintentar" / "No pudimos cargar el Olimpo." + "Reintentar" |
| Destructive confirmation | No hay acciones destructivas en esta fase |

### Textos de la app (`src/constants/agora-copy.ts`)

Origen: **S** = sketch 043 (Franco lo vio); **E** = texto que ya existe en la app; **B** = [BORRADOR], nuevo.

| Clave sugerida | Texto | Dónde aparece | Origen |
|---|---|---|---|
| `AGORA_TAB_LABEL` (ya existe) | "Ágora" | `<h1>` para lector de pantalla | E |
| `encuentrosTitle` | "Encuentros" | título de la primera sección | S |
| `upcomingCount(n)` | "1 próximo" · "{n} próximos" | al lado del título | S |
| `upcomingListAria` | "Próximos encuentros" | nombre accesible de la fila | B |
| `encuentrosLoading` | "Cargando los encuentros" | esqueleto, lector de pantalla | B |
| `noUpcomingTitle` | "No hay encuentros próximos" | cuadro vacío | S |
| `noUpcomingBody` | "Cuando se publique uno lo vas a ver acá." | cuadro vacío | S |
| `encuentrosLoadError` | "No pudimos cargar los encuentros." | error de la fila | B |
| `ENCUENTROS_COPY.retry` (ya existe) | "Reintentar" | los dos errores | E |
| `newLabel` | "Nuevo" | primera línea de la tarjeta | S |
| `cardAura(n)` | "+{n}" (más ✦) | etiqueta de Aura de la tarjeta | S |
| `cardAuraAria` | "de Aura al anotarte" | la misma etiqueta, lector de pantalla | B |
| `pastTitle` | "Encuentros que ya pasaron" | rótulo de la tercera sección | S |
| `pastCount('anotados', n)` | "{n} anotados" · "1 anotado" · "Nadie se anotó" | fila de un pasado | S / B |
| `pastCount('fueron', n)` | "{n} fueron" · "1 fue" · "Nadie fue" | fila de un pasado | S / B |
| `olimpoTitle` | "Olimpo" | título de la segunda sección | S |
| `weekLabel.esta` · `.pasada` | "Esta semana" · "Semana pasada" | selector de semana | S (D-16) |
| `weekGroupAria` | "Semana del Olimpo" | nombre accesible del selector | B |
| `weekPrevAria` · `weekNextAria` | "Semana anterior" · "Semana siguiente" | flechas | E |
| `tablesAria` | "Tablas del Olimpo" | nombre accesible del control | B |
| `scopesAria` | "Sede" | nombre accesible de la fila de sedes | B |
| `ruleButtonAria` | "Cómo se arma esta tabla" | botón de la regla | B |
| `ruleLead` | "Cómo se arma." | principio del tooltip | S |
| `ruleTie` | "Si dos tienen la misma Aura, comparten el puesto." | tooltip | S |
| `ruleCut` | "La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura." | tooltip | B |
| `ruleReset` | "Se reinicia cada lunes." | tooltip | S |
| `moreTied(n, aura)` | "y {n} más con {aura} de Aura" | línea del corte | S |
| `rank(n)` | "{n}.º" | puesto | S |
| `rowAria` | "Puesto {n}: {nombre}, {aura} de Aura" · con empate: "Puesto {n}, compartido: {nombre}, {aura} de Aura" | cada fila, lector de pantalla | B |
| `me` | "Vos" | fila propia y su fila en la lista | E |
| `meTied(n)` | "con {n} más" | fila propia | S |
| `meNoAura.esta` · `.pasada` | "sin Aura todavía" · "sin Aura esa semana" | fila propia | S / B |
| `meOtherBranch(sede)` | "Tu Aura suma en {sede}." | fila propia, mirando otra sede | B |
| `meAria` | "Tu puesto: {n}, {aura} de Aura" · "Tu puesto: {n}, compartido con {m} más, {aura} de Aura" · "Todavía no tenés puesto esta semana" | fila propia, lector de pantalla | B |
| `emptyWeekTitle` | "Esta semana todavía no hay nadie" | lista vacía | B |
| `emptyWeekBody` | "Sumá Aura y subí al Olimpo." | lista vacía | S |
| `seeLastWeek` | "Ver la semana pasada" | lista vacía | B |
| `emptyLastWeek` | "La semana pasada no hubo nadie en esta tabla." | lista vacía de la semana pasada | B |
| `olimpoLoading` | "Cargando el Olimpo" | esqueleto, lector de pantalla | B |
| `olimpoLoadError` | "No pudimos cargar el Olimpo." | error de la lista | B |
| `boardAnnounce` | "{tabla}, {sede}, {semana}" (por ejemplo "Aura de la semana, Mario Bravo, esta semana") | anuncio al cargar una tabla y nombre de la lista | B |
| `gate.oculto.title` · `.body` · `.cta` | "El Olimpo de la semana" · "Para verlo y ser parte, participá de la comunidad de El Templo. Lo activás desde tu Perfil." · "Ir a mi Perfil" | cartel de D-17 | B (el botón es S) |
| `gate.menor.title` · `.body` | "El Olimpo es para mayores de 18" · "Tu Aura sigue sumando igual." | cartel del menor | B |
| `gate.sinPlan.title` · `.body` | "El Olimpo es para alumnos con plan vigente" · "Con un plan activo vas a poder verlo y ser parte." | cartel sin plan | B |
| `PLAN_CARD_COPY.ctaView` (ya existe) | "Ver planes" | botón del cartel sin plan | E |
| `dotLabel(n)` | "Novedad: encuentro nuevo" · "Novedades: {n} encuentros nuevos" | punto del botón Ágora, lector de pantalla | B |

### Textos que llegan de la API

| Qué | Texto | Dónde aparece | Origen |
|---|---|---|---|
| Tabla `semana`: nombre | "Aura de la semana" | control de tablas | D-09 |
| Tabla `semana`: bajada | "Clases, entrenamientos, encuentros y regalos" | línea que describe la tabla | S |
| Tabla `semana`: regla | "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan." | tooltip | S + B |
| Tabla `recibida`: nombre | "Aura recibida" | control de tablas | D-09 |
| Tabla `recibida`: bajada | "La que te dieron profes y compañeros" | línea que describe la tabla | S |
| Tabla `recibida`: regla | "Suma el Aura que te regalaron tus profes y tus compañeros en la semana." | tooltip | S (adaptado) |
| Lista general | "Todas las sedes" | fila de sedes | S |
| Cada sede | su calle: "Mario Bravo", "Moreno", "Juan B. Justo", "Constitución", "Jujuy", "Alberti" | fila de sedes y `meOtherBranch` | regla del proyecto |
| Aviso del lunes: título | "Llegaste al Olimpo" | notificación y bandeja | B |
| Aviso del lunes: cuerpo | "Terminaste la semana en el puesto {n} entre todas las sedes, con {aura} de Aura. Mirá cómo quedó." | notificación y bandeja | B |

### Textos que no cambian

Todos los de la tarjeta del encuentro y sus avisos (`encuentros-copy.ts`), los de Perfil (`community-switches.ts`, incluido `OLIMPO_CAPTION`), los del pop-up de consentimiento y la política de privacidad (D-11).

### Texto que se propone sumar fuera de Ágora

`empeza-aca-content.ts`, historia "Todo en tu bolsillo": hoy nombra Reservas, Dar el presente, Entrenar y Oráculo, y no nombra Ágora (la 220 lo dejó para esta fase). Punto nuevo, antes de Oráculo: **Ágora** "— el Olimpo de la semana y los encuentros de la comunidad." **[BORRADOR]**, Propuesta 21.

---

## Accesibilidad e interacción

**Encabezados.** `<h1>` "Ágora" (solo lector de pantalla); `<h2>` "Encuentros", "Olimpo" y "Encuentros que ya pasaron"; `<h3>` en el título de cada tarjeta (ya lo es), de cada pasado y de los carteles. La app no tiene una clase global para "solo lector de pantalla": se usa el mismo bloque de reglas que `.novelty-dot__sr`.

**Roles y nombres**

| Pieza | Rol | Nombre accesible |
|---|---|---|
| Fila de encuentros | `list` con `listitem` | "Próximos encuentros" |
| Tarjeta | `link` (como hoy) | su contenido, en orden: distancia, "Novedad" si es nueva, "+1 de Aura al anotarte", título, fecha, lugar, contador |
| Selector de semana | `group` | "Semana del Olimpo". Las flechas: "Semana anterior" y "Semana siguiente". El centro anuncia el cambio (`aria-live="polite"`) |
| Control de tablas | `tablist` con `tab` (`aria-selected`, `aria-controls`) | "Tablas del Olimpo". Cada botón, el nombre de su tabla |
| Bloque de abajo | `tabpanel` (`aria-labelledby` de la tabla elegida) | el nombre de la tabla |
| Sedes | `radiogroup` con `radio` (`aria-checked`) | "Sede". Cada botón, su calle o "Todas las sedes" |
| Botón de la regla | `button` con `aria-expanded` y `aria-controls` | "Cómo se arma esta tabla" |
| Tooltip | `status` | su texto, anunciado al abrir |
| Lista del Olimpo | `<ul role="list">` con `<li>` | "Aura de la semana, Mario Bravo, esta semana". No es `<ol>`: los puestos se repiten y saltan, y la numeración del lector los contradiría |
| Fila de un alumno | `listitem` con `aria-label` (el patrón de "Quiénes van") | "Puesto 2, compartido: Sofía R., 40 de Aura". Lo visible va con `aria-hidden` |
| Línea del corte | `listitem` | "y 14 más con 2 de Aura" |
| Fila propia | un `<p>` después de la lista, fuera de ella | "Tu puesto: 14, compartido con 1 más, 15 de Aura" |
| Carteles | `<section>` con `aria-labelledby` de su título | el título |
| Esqueletos | `role="status"`, `aria-busy="true"` | "Cargando los encuentros" / "Cargando el Olimpo" |
| Errores | `role="alert"` | el texto del error |

- **Nada depende solo del color.** La tabla elegida suma un aro; la sede elegida pasa de clara a oscura; el empate se lee en el número repetido y en el texto para lector de pantalla; el primer puesto es más grande; la fila propia dice "Vos" y lleva filete; "Nuevo" es una palabra y el punto del botón tiene texto.
- **Anuncio al cambiar** de tabla, de sede o de semana: cuando llega la lista, un `role="status"` solo para lector de pantalla dice "{tabla}, {sede}, {semana}".
- **Caras y chispas** son decorativas (`alt=""`, `aria-hidden`). El nombre y "de Aura" están en el texto.

**Tamaño de toque (mínimo 44×44)**

| Control | Medida |
|---|---|
| Botones de la tarjeta | 44 de alto, 96 de ancho mínimo (heredado) |
| Flechas de la semana | 44×44 |
| Botones del control de tablas | 44 de alto mínimo; 139 de ancho a 320 px |
| Sedes | 36 a la vista, 44 de área de toque (`pd-hit-44`); 8 px entre una y otra |
| Botón de la regla | 44×44 |
| "Ver la semana pasada", "Reintentar" | 44 de alto |
| Botón de los carteles | 48 de alto |

Las áreas de toque no se pisan: entre el control de tablas y las sedes hay 8 px, y el área de las sedes sobresale 4.

**Orden de foco** (el mismo del documento, sin `tabindex` positivos):

1. cada tarjeta de la fila y, dentro de ella, su botón;
2. flecha "Semana anterior" y flecha "Semana siguiente" (las que no tienen destino se saltean);
3. control de tablas (un punto de tabulación; las flechas mueven);
4. sedes (un punto de tabulación; las flechas mueven);
5. botón de la regla;
6. "Reintentar" o "Ver la semana pasada", si están;
7. la barra de abajo.

Las filas del Olimpo y los encuentros pasados no reciben foco: no hacen nada. Con un cartel, después de las tarjetas viene el botón del cartel.

**Foco visible:** `outline: 2px solid $pd-terra-ink; outline-offset: 2px` con `:focus-visible` en todos los controles nuevos. En las flechas y en el botón de la regla, `outline-offset: -4px` con `border-radius: 12px`, como `WeekHeader.vue`.

**Movimiento:** la fase no agrega animaciones ni transiciones. Lo que ya se mueve respeta `prefers-reduced-motion` y no se toca (el destello de `pd-cta` y la píldora del botón activo de la barra). El deslizamiento de las filas es el scroll del sistema.

**Verificación:** 320×568, 360×800, 390×844 y 430×932 al 100%; 390×844 con la letra al 200%; escritorio a 768 y a 1280. En cada una: con tres encuentros, con uno y con ninguno; con plan de una sede y de todas; con el ejemplo de empates de la Pantalla 3; lunes vacío; cada uno de los tres carteles; y con una tercera tabla de prueba para ver el control deslizándose.

---

## Admin: lo que arrastra D-22

Las sedes convocadas dejan de existir. El alta de encuentros del admin cambia lo mínimo. Las cadenas se verificaron buscándolas en `el-templo-admin/src/constants/encuentros-copy.ts`; el paso a paso no se leyó entero.

| Dónde | Hoy | Queda |
|---|---|---|
| Paso 5 "Para quiénes" | `NovedadSedesSelector` más "Quién puede anotarse" | Solo "Quién puede anotarse" (219 D-10, sin cambios). El selector de sedes sale |
| Ayuda del paso 5 | "Lo ven y se anotan los alumnos de las sedes que marques." | "Lo ven los alumnos de todas las sedes de {país}." **[BORRADOR]** |
| Edición | "Las sedes convocadas solo se pueden sumar." | se borra |
| Paso 7, interruptor | "Notificación a los alumnos de las sedes convocadas." | "Notificación a los alumnos de todas las sedes de {país}." **[BORRADOR]** |
| Avisos que salen solos, 1 | "Al publicar, a los alumnos de las sedes convocadas" | "Al publicar, a los alumnos de todas las sedes de {país}" **[BORRADOR]** |
| Avisos que salen solos, 4 | "Último llamado unos días antes, a los convocados que no se anotaron" | "Último llamado unos días antes, a quienes no se anotaron" **[BORRADOR]** |
| Frase resumen | "Para {alumnos activos / toda la comunidad} de {sedes}." | "Para {alumnos activos / toda la comunidad} de {país}." |
| Faltantes | "faltan las sedes" y "Elegí al menos una sede." | se borran |

El país del encuentro sale del lugar: de la sede elegida, o de la sede del horario en un reservable. Con "En otro lugar" no hay sede de donde sacarlo: Propuesta 22.

---

## Qué NO cambia

El planificador no toca nada de esto:

- **La página del encuentro** (`EncuentroPage.vue`, `/encuentros/:id`): portada, datos, caja "Quiénes van", barra fija, baja con confirmación. Su flecha "Volver" hace `router.back()`, así que desde Ágora vuelve a Ágora sola.
- **La hoja "Quiénes van"** (`AttendeesSheet.vue`) y la vista de una foto.
- **El pop-up de consentimiento** y su texto, y la política de privacidad (D-11).
- **Perfil:** la sección Ágora, los tres interruptores, sus leyendas (`OLIMPO_CAPTION` incluida) y el aterrizaje en `#comunidad`.
- **Novedades** sigue en Mi Templo (D-27). El movimiento público de regalos no entra.
- **La tarjeta "Próximo encuentro" de Mi Templo:** no cambia a la vista. Cambia solo qué encuentro le manda el servidor (D-23).
- **La barra de abajo:** orden, íconos, etiquetas y aspecto del botón activo. Cambia solo la regla del punto de Ágora y, si se aprueba la Propuesta 15, qué direcciones la marcan.
- **Reservas** y el salto con `?fecha=&horario=&sede=`.
- **El interior de la tarjeta del encuentro:** miniatura, ficha de fecha, título, pie, estados, avisos y textos.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | ninguno (Quasar + Vue, no aplica) | not applicable |
| terceros | ninguno | not applicable |

---

## Propuestas a confirmar por Franco

Tomadas sin preguntar (no había a quién). El plan puede avanzar con la propuesta; cada una dice qué cambia si Franco elige la alternativa.

| # | Propuesta, a confirmar por Franco | Alternativa |
|---|---|---|
| 1 | El tooltip cuenta la regla del corte: "La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura." | No decirlo en el tooltip y dejar solo la línea "y N más con X de Aura" |
| 2 | Cartel de quien no participa: "El Olimpo de la semana" / "Para verlo y ser parte, participá de la comunidad de El Templo. Lo activás desde tu Perfil." / "Ir a mi Perfil" | El texto del sketch: "El Olimpo de El Templo" / "Para verlo y ser parte, sumate a la comunidad de El Templo desde tu Perfil." |
| 3 | La fila propia va siempre al final, también cuando el alumno ya está entre los 10 (se ve dos veces: resaltado en la lista y abajo) | Si ya está entre los 10, no repetirla abajo |
| 4 | Con plan de todas las sedes, mirando la tabla de una sede que no es la suya, la fila propia dice "Tu Aura suma en Mario Bravo." | No mostrar fila propia en esas tablas |
| 5 | La sede elegida se ve oscura (como en las variantes A y C), no con el tinte terracota de la B: el tinte se distinguía solo por un cambio leve de color | El tinte de la B, sumándole una tilde adelante del nombre |
| 6 | El fondo de la fila propia es arena, no el crema amarillento del sketch, porque se confunde con el tinte dorado de Aura. Suma un filete terracota a la izquierda | El fondo del sketch (`#fbf3e2`) |
| 7 | "Nuevo" en la tarjeta es el mismo punto del botón Ágora más la palabra "Nuevo" | La pastilla oscura con texto del sketch |
| 8 | Un encuentro es "nuevo" si se publicó después de la última vez que el alumno entró a Ágora. La primera vez, todos los próximos son nuevos y el botón lleva punto. No cuentan los que ya tiene anotados | Contar como nuevos solo los publicados en los últimos 7 días |
| 9 | La etiqueta "+1 ✦" de la tarjeta sale solo cuando el alumno puede sumar esa Aura o ya la sumó. Con cupo lleno o en lista de espera no sale (regla de la 219) | Mostrarla siempre que el encuentro dé Aura, como en el sketch |
| 10 | Un encuentro con varias fechas ocupa una tarjeta por fecha en la fila, y no lleva la etiqueta "N fechas" | Una sola tarjeta por grupo, con la fecha más cercana y "3 fechas" |
| 11 | Encuentros pasados: los del último mes, hasta 5, del más reciente al más viejo. Sin cancelados. Las filas no se tocan | Que cada fila abra la página del encuentro; otra cantidad u otro plazo |
| 12 | Un reservable al que no se le tomó asistencia dice "N anotados" (las reservas), no "0 fueron" | No listarlo entre los pasados |
| 13 | La notificación del lunes le llega a todos los que comparten un puesto del 1.º al 10.º en la lista general, aunque por un empate no se vean entre los 10 de la tabla. Texto: "Llegaste al Olimpo" / "Terminaste la semana en el puesto {n} entre todas las sedes, con {aura} de Aura. Mirá cómo quedó." A las 10:00 | Avisar solo a los 10 que se ven en la tabla; otra hora; otro texto |
| 14 | Al tocar la notificación, Ágora abre en "Semana pasada", "Aura de la semana" y "Todas las sedes", y baja hasta el Olimpo | Abrir en la sede del alumno (ahí el puesto puede ser otro que el del aviso) |
| 15 | La página de un encuentro (`/encuentros/:id`) pasa a marcar el botón Ágora en la barra, llegue de donde llegue el alumno (era el Propuesto 14 de la 220) | Que siga sin marcar ningún botón |
| 16 | Lista vacía: "Esta semana todavía no hay nadie" / "Sumá Aura y subí al Olimpo." y el enlace "Ver la semana pasada". Vale para cualquier día y para las dos tablas | El texto del sketch: "La semana recién empieza. Sumá Aura y subí al Olimpo.", que un jueves en una sede chica no es cierto |
| 17 | Menor de 18: cartel "El Olimpo es para mayores de 18" / "Tu Aura sigue sumando igual.", sin botón. Sin plan vigente: "El Olimpo es para alumnos con plan vigente" / "Con un plan activo vas a poder verlo y ser parte." / "Ver planes" | Que el Olimpo directamente no aparezca para ellos (verían solo los encuentros) |
| 18 | El nombre, la bajada y la regla de cada tabla llegan de la API. Sumar una tabla no pide publicar la app en las tiendas | Tenerlos en la app: cada tabla nueva espera una versión |
| 19 | Sin título general de pantalla. "Encuentros" y "Olimpo" van en 22 px (en el sketch, 19) para que no queden del tamaño del título de la tarjeta | 18 px, igual que el título de la tarjeta |
| 20 | "Ir a mi Perfil" usa el camino de hoy (`/profile#comunidad`), que baja a la sección Ágora y resalta "Aparecer en quiénes van" o el general. El interruptor del Olimpo queda una fila más abajo, sin resaltar | Que al venir de Ágora resalte "Aparecer en el Olimpo". Es un cambio chico en Perfil, que esta fase no tocaba |
| 21 | Sumar a la historia "Todo en tu bolsillo" el punto **Ágora** "— el Olimpo de la semana y los encuentros de la comunidad." | No tocar la historia |
| 22 | Admin: sale el selector de sedes del paso "Para quiénes" y cambian seis textos (tabla de arriba). Con "En otro lugar", el paso suma la pregunta "¿En qué país?" (Argentina o España), solo si gerencia maneja los dos | Tomar siempre el país de quien crea el encuentro |
| 23 | Ágora siempre abre en "Esta semana", la primera tabla y la sede del alumno. No recuerda lo que eligió la vez anterior | Recordar la última tabla y la última sede |
| 24 | Un encuentro al que el alumno no puede anotarse (solo alumnos activos, y él no tiene plan) no aparece en la fila, como hoy en Mi Templo | Mostrarlo sin botón, con "Este encuentro es solo para alumnos activos." |
| 25 | Con plan de todas las sedes, el orden es "Todas las sedes", la sede del alumno y las demás por orden alfabético de calle. Arranca elegida la suya | Arrancar en "Todas las sedes" |
| 26 | Regla de "Aura de la semana": suma al texto del sketch "Los premios de una sola vez no cuentan." (D-02) | No aclararlo |

**[ajuste] respecto del sketch, para revisar de un vistazo:**

- la lista muestra 10 filas y una sola línea "y N más" (D-14 y D-14b); el sketch dibuja la regla anterior;
- colores llevados a AA: puesto repetido, rótulo de pasados, bajada, fechas y contador; aro en la tabla elegida; sede elegida oscura;
- fila propia en arena con filete; "Nuevo" como punto y palabra; etiqueta de Aura con la regla de la 219;
- ícono `info` en lugar de `info_outline`, a la derecha de la línea;
- foto de 40 y filas de 56; flechas de 44×44; sedes de 36 con área de 44;
- fechas de la semana sin el nombre del día, para que entren a 360;
- la distancia del encuentro pasa a semanas desde los 14 días ("EN 2 SEMANAS");
- la fila frena al principio de cada tarjeta y todas miden lo mismo de alto;
- tamaños llevados a la escala (13, 15, 18 y 22) y espaciados a múltiplos de 4.

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: pending
- [ ] Dimension 2 Visuals: pending
- [ ] Dimension 3 Color: pending
- [ ] Dimension 4 Typography: pending
- [ ] Dimension 5 Spacing: pending
- [ ] Dimension 6 Registry Safety: pending

**Approval:** pending
