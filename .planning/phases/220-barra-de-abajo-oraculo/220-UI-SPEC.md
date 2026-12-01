---
phase: 220
slug: barra-de-abajo-oraculo
status: draft
shadcn_initialized: false
preset: none
created: 2026-11-30
---

# Phase 220 — UI Design Contract

> Contrato visual y de interacción de Oráculo: la portada (título, tarjeta de planes y las dos tarjetas de hoy), el punto de aviso unificado, la barra de abajo con sus cinco botones, la pantalla provisoria de Ágora y los caminos de vuelta desde Planes y desde Tus músculos.
> Generado por gsd-ui-researcher, lo valida gsd-ui-checker.

**Fuentes de verdad, en este orden:**

1. `220-CONTEXT.md` (D-01 a D-20). Manda sobre todo lo demás.
2. Sketch **042** (`.planning/sketches/042-oraculo-y-barra/`), con la **elección provisoria de Claude**: tarjeta de planes variante **B "La puerta"** (CSS `.oB .plan`), título "Oráculo" con el estilo `.ot--left`, íconos `auto_stories` (Oráculo) y `groups` (Ágora). **Franco todavía no miró el sketch**: ver "Elección provisoria y cómo cambiarla".
3. El modelo de la tarjeta "Tu plan": `el-templo-app/src/modules/plan/utils/plan-timeline.ts` (`buildPlanTimeline`, `EXPIRING_SOON_DAYS = 3`) y lo que devuelve `GET /members/subscription/me/plan-summary` (`modules/plan/types.ts`).
4. Tokens y estilos del código: `src/css/_brand.scss` (`$brand-*`), `src/css/_premium-card.scss` (`$pd-*`, mixins `pd-cta`, `pd-role-label`, `pd-hit-44`), `GuiaHomePage.vue` (las dos tarjetas de hoy) y `MainLayout.vue` (barra, riel y `.tab-dot`).
5. `220-PATTERNS.md` (mapa de patrones de la fase): nombres de archivos sugeridos y de dónde salen los datos.

El modelo de formato es `219.1-UI-SPEC.md`.

**Regla de transcripción.** Si el sketch trae un valor puesto a mano y el código ya tiene un token o un estilo compartido, se usa el del código. Cada desvío respecto del sketch lleva la marca **[ajuste]** con su motivo.

**Regla de textos.** Todos los textos nuevos viven en un archivo nuevo, `el-templo-app/src/constants/oraculo-copy.ts`. Los textos que la tarjeta de planes comparte con "Tu plan" **no se copian**: salen de `plan-timeline.ts` (ver Pantalla 2). Ningún componente escribe un texto suelto. Los textos marcados **[BORRADOR]** son nuevos y Franco no los vio.

**Regla de vocabulario (milestone D-15).** El alumno lee "Oráculo", "Ágora", "Olimpo" y "encuentros". Nunca "ranking". "Guía" y "Planes" dejan de ser nombres de pestaña: "la guía" sigue siendo el nombre de las historias de "Empezá acá" y "planes" el de lo que se ve al tocar la tarjeta.

**Regla de una sola regla.** La tarjeta de planes no decide nada por su cuenta: qué es "por vencer", qué es un pase con saldo, qué fecha se muestra y cómo se escribe salen del mismo modelo que usa "Tu plan". Si hace falta un dato que el modelo hoy no expone, se exporta o se agrega al modelo; no se recalcula en otro archivo.

---

## Elección de Franco del 2026-11-30 (MANDA sobre lo que sigue)

Franco eligió sobre el sketch 042 (CONTEXT D-21 a D-23). Lo que cambia en este contrato:

- **Tarjeta de planes:** ya no es la tarjeta con reloj de días. Es la tarjeta premium "Tu plan" existente (`TuPlanCard.vue`) en tono terracota, con el botón "Ver planes". Las secciones "Pantalla 2 — Tarjeta de planes" (anatomía, reloj, tabla de estados) quedan REEMPLAZADAS por el contrato de `220-08-PLAN.md` y por la variante D del sketch 042. Los estados son los de `buildPlanTimeline` (línea de tiempo, sin plan, bienvenida) más cargando y error.
- **Título:** la pantalla no lleva título visible. La sección "Bloque del título" queda sin efecto; el `<h1>` es solo para lectores de pantalla.
- **Botón:** siempre "Ver planes". "Renovar" no se usa.
- **Sin cambios:** el punto de aviso, la barra y el riel, Ágora provisoria, las vueltas a Oráculo, los textos que nombraban pestañas viejas, accesibilidad, y el alto mínimo de 248 de las dos tarjetas de hoy.

## Hallazgo de medidas que condiciona la pantalla (leer primero)

El marco del sketch mide 390×844 **sin barra de estado ni áreas seguras**: le quedan 732 px entre el encabezado y la barra de abajo. En un teléfono real quedan menos (estimado, no medido en dispositivo: alto de pantalla menos encabezado de 50, barra de 56 y áreas seguras):

| Teléfono (referencia) | Alto útil estimado | Lo que ocupa la portada | Resultado |
|---|---|---|---|
| Marco del sketch | 732 | — | en el sketch las dos tarjetas de hoy se comprimen a ~220 cada una y el texto entra justo |
| 430×932 | ~733 | 791 | scrollea ~58; "Tus músculos" asoma ~204 de 248 |
| 390×844 | ~657 | 791 | scrollea ~134; "Tus músculos" asoma ~128 |
| 360×800 | ~622 | 791 | scrollea ~169; "Tus músculos" asoma ~93 |
| 320×568 | ~442 | 791 | scrollea ~349; se ven el título, la tarjeta de planes y parte de "Empezá acá" |
| Tablet y escritorio (≥ 791 de alto útil) | — | — | sin scroll, las dos tarjetas de hoy se reparten el resto |

Con la variante B y el título, **la portada deja de entrar en una sola pantalla en casi todos los teléfonos**. Hoy la portada de Guía no scrollea. Este contrato elige que la pantalla scrollee y que ninguna tarjeta pierda contenido (D-07: las dos tarjetas de hoy no se rediseñan). Es la primera decisión de "Propuesto, a confirmar".

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. Quasar 2 + Vue 3, no React: el gate de shadcn no aplica |
| Preset | not applicable |
| Component library | Quasar (`q-page`, `q-icon`, `q-skeleton`) + componentes propios ya existentes |
| Icon library | Material Icons, fuente web de `@quasar/extras` 1.17.0 (`extras: ['material-icons']`). Verificado en la fuente instalada: existen `auto_stories`, `groups`, `event_busy`, `all_inclusive`, `add_circle_outline`, `error_outline`, `pause`, `schedule` y `chevron_left`. `groups` ya se usa en producción (`EncuentroPage.vue`); `auto_stories` todavía no se usa en ningún lado |
| Font | Montserrat (300, 600, 700, 800), Geologica (400, 500, 600) y Cinzel (700, 900), por `@fontsource` desde `src/css/app.scss`. **Sin CDN**: el sketch carga Google Fonts solo porque es un sketch |
| Dependencias nuevas | Ninguna |

### Componentes que se reusan

| Pieza existente | Dónde se reusa | Cómo |
|---|---|---|
| `GuiaHomePage.vue` (`.guia-home__hub`, `.guia-home__card`, `--guia`, `--cuerpo`) | La portada de Oráculo | Es la base. Las dos tarjetas conservan plantilla, textos y estilos. Cambian cuatro cosas: se suma el bloque del título, se suma la tarjeta de planes arriba, las dos tarjetas pasan de `min-height: 0` a `min-height: 248px` (Pantalla 1) y "Empezá acá" puede llevar el punto al lado de su rótulo (Pantalla 3) |
| `buildPlanTimeline()` y sus textos (`plan-timeline.ts`) | Modelo de la tarjeta de planes | Fuente única de reglas y textos (Pantalla 2) |
| `fetchPlanSummary()` (`modules/plan/api.ts`) | Datos de la tarjeta | Sin cambios. La tarjeta **nunca** llama a `markPlanSummarySeen()` (D-13) |
| `todayInTz(profile.branchTimezone ?? DEFAULT_BRANCH_TZ)` (`PlanesPage.vue:187-189`) | "Hoy" de la tarjeta | Igual que en Planes: sin perfil no hay "hoy" y la tarjeta queda en esqueleto |
| `.tab-dot` de `MainLayout.vue:985-991` | Punto de aviso en el botón y en las tarjetas | El aspecto se saca a un mixin compartido (Pantalla 3) |
| `mobileTabs`, `dotFor`, `isTabActive` de `MainLayout.vue:594-639` | Barra y riel | Misma lista para los dos. Cambian las entradas y las reglas (Pantalla 4) |
| `PlanesPage.vue` | Destino de la tarjeta | Sin rediseño. Solo se suma el enlace de vuelta arriba (Pantalla 6) |
| Botón de volver de `TuCuerpoPage.vue:22-30` | Volver desde Tus músculos | Sin cambio de aspecto. Cambia el texto accesible (Pantalla 6) |

### Componentes y archivos nuevos (nombres sugeridos para el planificador)

| Archivo | Qué es |
|---|---|
| `src/modules/plan/components/OraculoPlanCard.vue` | La tarjeta de planes, variante B. **Todo el aspecto de la variante vive acá** |
| `src/modules/plan/utils/plan-card.ts` | Función pura `buildPlanCard()`: del resumen, "hoy" y el aviso sale lo que la tarjeta dibuja. No sabe de variantes. Con test: una prueba por fila de la tabla de estados |
| `src/utils/nav-tabs.ts` | Funciones puras: la lista de botones, el punto de cada uno y cuál está activo. Con test |
| `src/constants/oraculo-copy.ts` | Textos nuevos de la fase |
| Página provisoria de Ágora (`AgoraPage.vue`) | Pantalla 5. La fase 221 la reemplaza |

---

## Spacing Scale

Valores que **define esta fase**, todos múltiplos de 4:

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | rótulo → título y título → línea de situación en la tarjeta de planes; número → leyenda del reloj; "Oráculo" → bajada; padding horizontal del bloque del título |
| sm | 8px | punto → rótulo (margen izquierdo del punto); espacio mínimo antes del botón de la tarjeta; título → texto en Ágora |
| md | 16px | padding de arriba y de abajo de la tarjeta de planes; distancia del reloj al borde derecho; texto → "Muy pronto" en Ágora |
| lg | 24px | ícono → título en Ágora |
| xl | 32px | padding de la pantalla de Ágora |
| 2xl | 48px | no se usa en esta fase |
| 3xl | 64px | no se usa en esta fase |

**Heredados (no se pisan):**

| Valor | Dónde | De dónde sale |
|---|---|---|
| 14px y 12px | padding y separación de la portada | `.guia-home__hub` (`padding: 14px; gap: 12px`). El título y la tarjeta de planes son hijos del mismo contenedor y heredan los 12 de separación |
| 18px | padding horizontal de la tarjeta de planes | `.guia-home__in` (`padding: 20px 18px 18px`). Se usa el mismo 18 para que el texto de las tres tarjetas arranque en la misma línea vertical |
| `0 20px` | padding del botón de la tarjeta | `pd-cta` |
| `16px 16px 28px` y 16px | padding y separación de Planes | `.planes-wrap`. El enlace de vuelta se acomoda con márgenes negativos (Pantalla 6) |

**[ajuste]** respecto del sketch: padding de la tarjeta `18px 18px 16px` → `16px 18px`; márgenes de 5 → 4; espacio mínimo antes del botón 6 → 8; padding del título `2px 4px` → `0 4px`; margen de la bajada 3 → 4; Ágora 30/34 → 32, 22 → 24, 10 → 8 y 18 → 16.

**Excepciones:**

| Valor | Dónde | Por qué |
|---|---|---|
| 2px | aro de foco (`outline: 2px`, `outline-offset: 2px`) y aro del punto | Es un borde, no espaciado |
| `-8px` | márgenes negativos del enlace "Oráculo" en Planes | Compensan el área tocable de 44 para no agrandar el hueco |

Las medidas de componentes no son espaciado:

- tarjeta de planes: alto mínimo 176, radio 20;
- reloj: 104 de lado, radio del círculo 44, trazo 7;
- botón de la tarjeta: alto mínimo 40, radio 10;
- las dos tarjetas de hoy: alto mínimo 248;
- punto: 10;
- Ágora: círculo de 92 con ícono de 44, pastilla de 28 de alto.

Todo lo tocable mide al menos 44×44.

---

## Typography

### Tamaños: cuatro que fija esta fase, más el del botón heredado

| Role | Size | Weight | Line Height | Fuente | Dónde | Origen |
|------|------|--------|-------------|--------|-------|--------|
| Label | 12px, mayúsculas, `.1em` | rótulo (800) | 1.2 | Montserrat | rótulo "Tu plan" | Heredado: `pd-role-label` con el 12/`.1em` de `.guia-home__kicker` |
| Label | 12px | fuerte (600) | 1.2 | Geologica | leyenda del reloj ("días", "clases"); "Muy pronto" (`.04em`) | **[ajuste]** del 11.5/500 y del 12.5 del sketch |
| Body | 14px | normal (400) | 1.4 | Geologica | línea de situación; bajada del título; texto de Ágora (1.5) | **[ajuste]** del 13.5 de la bajada y del 15 de Ágora |
| Body | 14px | fuerte (600) | 1.4 | Geologica | enlace "Oráculo" de Planes | Mismo estilo que `.pc__cta` de Planes. **[ajuste]** del 15 del sketch |
| Botón | 15px, `.3px` | fuerte (600) | 1.2 | Geologica | "Ver planes" / "Renovar" | **Heredado de `pd-cta`**: es la tipografía de "Ver la guía" y "Explorar", así los tres botones de la portada son iguales. **[ajuste]** del 14.5 del sketch |
| Heading | 22px, `-0.01em` | fuerte (700) | 1.2 | Montserrat | título de la tarjeta de planes | Heredado: `.guia-home__ttl` y `.tp-now-name`. **[ajuste]** del 21/1.18 del sketch |
| Display | 28px | fuerte (700) | 1.1 | Cinzel | "Oráculo" (`.04em`) y "Ágora" (`.08em`) | **[ajuste]** del 25 del sketch en "Oráculo": un solo tamaño para los dos títulos de pantalla |
| Display | 28px | fuerte (700) | 1 | Montserrat | número del reloj | **[ajuste]** del 30/800 del sketch |

- **Por qué el 15 del botón no es un quinto tamaño.** No lo define esta fase: es el de `pd-cta`, que ya está en la misma pantalla en las otras dos tarjetas.
- La etiqueta de los botones de la barra (Geologica 10/500, 700 activa) es la de hoy y no se toca.

### Pesos: dos roles, "normal" y "fuerte"

| Rol | Montserrat | Cinzel | Geologica |
|---|---|---|---|
| Normal | (no se usa en esta fase) | (no se usa) | 400 |
| Fuerte | 700 | 700 | 600 |

Único peso fuera de esos dos: el 800 del rótulo, que viene del mixin `pd-role-label` y es el mismo de "Empezá acá" y "Tus músculos". No se agrega ningún otro uso de 800.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | la página crema (`$brand-cream #f2ede5` con la foto de fondo del layout) | Fondo de Oráculo, de Planes y de Ágora |
| Secondary (30%) | las dos tarjetas de hoy, sin cambios: `$pd-surface #2c2318` ("Empezá acá") y blanco con borde `$pd-light-line` ("Tus músculos"). En Ágora, el círculo blanco | Superficies |
| Accent (10%) | terracota: `linear-gradient(135deg, $brand-terracotta #96593a 0%, $pd-btn-b #7e4529 100%)` en la tarjeta de planes; `$pd-kicker-ink #7e4529` en el enlace "Oráculo"; `$pd-terra-ink #96593a` en el ícono de Ágora y en el aro de foco | Solo en los elementos de la lista de abajo |
| Texto sobre la tarjeta de planes | `#fff` (título y número del reloj) y `$brand-cream #f2ede5` (rótulo, línea de situación, leyenda del reloj) | Tarjeta de planes |
| Botón de la tarjeta | relleno `$brand-cream #f2ede5`, texto `$pd-btn-b #7e4529` | "Ver planes" / "Renovar" |
| Tarjeta sin plan activo | `linear-gradient(135deg, #5a3a2a 0%, #33241a 100%)`, línea de situación `#f1c1b2` | Solo el estado "Sin plan activo". Son valores del sketch sin token equivalente: van como variables locales del componente |
| Punto de aviso | `$pd-cream #f0e6d6` con aro `0 0 0 2px $pd-btn-b` | El `.tab-dot` de hoy |
| Destructive | ninguno | La fase no tiene acciones destructivas |

**El reparto 60/30/10 es nominal.** En la portada la tarjeta de planes es un bloque terracota grande: la tabla dice qué color cumple cada rol, no cuánta área ocupa.

**El terracota se usa solo en:**

1. el relleno de la tarjeta de planes;
2. el texto del botón de esa tarjeta;
3. el enlace "Oráculo" de Planes;
4. el ícono de la pantalla provisoria de Ágora;
5. el aro de foco de las tarjetas y del enlace (`$pd-terra-ink`, como hoy en las otras dos);
6. lo que ya lo usa y no cambia: encabezado, barra, riel y los botones `pd-cta` de las dos tarjetas de hoy.

**Nunca dorado:** el dorado es solo de Aura y no aparece en esta fase. **Nunca azul.**

**[ajuste] El degradé del sketch no llega a AA.** El sketch arranca en `#a9653f`: ahí el rótulo (`#f3d9bd`) da 3.35:1 y la línea de situación (`#f6e6d3`) 3.72:1, y los dos son texto chico. Se corrige con tres cambios:

- el degradé arranca en `$brand-terracotta #96593a` (termina en `#7e4529`, como en el sketch, que es `$pd-btn-b`);
- los textos pasan a `#fff` y `$brand-cream` (el crema que la barra ya usa sobre terracota);
- el brillo de la esquina (`::before`) se achica a `radial-gradient(60% 90% at 100% 0%, rgba(255, 231, 200, 0.22) 0%, transparent 55%)`. Así se apaga al 33% del ancho desde la derecha y **no pasa por detrás de la columna de texto**, que ocupa el 66% de la izquierda. Con el del sketch (`120% 90%`) el brillo llegaba a aclarar el fondo del título.

**[ajuste] Enlace "Oráculo".** El sketch lo pinta en `#96593a`, que sobre la página real (`#e4dfd7` a `#e9e3db`) da 4.18 a 4.35:1. Pasa a `$pd-kicker-ink #7e4529`. Planes ya tiene esa regla: sobre la página no va terracota claro (`PlanesPage.vue:410`).

**Contrastes (WCAG), calculados:**

| Par | Ratio | Uso |
|---|---|---|
| `#fff` / `#96593a` | 5.55 | título y número del reloj, en el punto más claro de la tarjeta (7.58 en el más oscuro) |
| `#f2ede5` / `#96593a` | 4.76 | rótulo, línea de situación y leyenda del reloj, en el punto más claro (6.50 en el más oscuro) |
| `#7e4529` / `#f2ede5` | 6.50 | texto del botón crema |
| `#f2ede5` / `#96593a` | 4.76 | borde del botón crema contra la tarjeta (no texto, ≥ 3:1) |
| `#f2ede5` / pista del reloj | 3.18 a 3.99 | arco contra su pista (no texto, ≥ 3:1) |
| `#fff` / `#5a3a2a` | 10.13 | título, tarjeta sin plan activo |
| `#f2ede5` / `#5a3a2a` | 8.69 | rótulo, tarjeta sin plan activo |
| `#f1c1b2` / `#5a3a2a` | 6.28 | línea de situación, tarjeta sin plan activo |
| `#f0e6d6` / `#96593a` | 4.49 | punto sobre la tarjeta de planes (no texto, ≥ 3:1) |
| `#f0e6d6` / `#2c2318` | 12.49 | punto sobre "Empezá acá"; pastilla "Muy pronto" |
| `#2c2318` / `#e4dfd7` | 11.64 | "Oráculo" y "Ágora" sobre la página |
| `#5f584d` / `#e4dfd7` | 5.30 | bajada del título y texto de Ágora |
| `#7e4529` / `#e4dfd7` | 5.72 | enlace "Oráculo" de Planes |
| `#96593a` / `#fff` | 5.55 | ícono de Ágora sobre el círculo blanco |
| `#96593a` / `#e4dfd7` | 4.18 | aro de foco contra la página (no texto, ≥ 3:1) |

Ningún texto lleva color con transparencia. Las transparencias quedan en la pista del reloj, el brillo y las sombras.

---

## Pantalla 1 — Oráculo (NAV-01, D-07, D-08, D-19)

### Estructura

```
┌ encabezado de la app (sin cambios) ──────────────────┐
│ ORÁCULO                              (h1, Display)   │
│ Tu plan, la guía y tus músculos.     (bajada)        │
│ ┌ tarjeta de planes (terracota, 176 mín.) ─────────┐ │
│ │ TU PLAN ●                            ╭───────╮   │ │
│ │ Foundation 3                         │  12   │   │ │
│ │ 3 clases por semana                  │ días  │   │ │
│ │ [ Ver planes ]                       ╰───────╯   │ │
│ └──────────────────────────────────────────────────┘ │
│ ┌ "Empezá acá" (oscura, sin cambios, 248 mín.) ────┐ │
│ │ EMPEZÁ ACÁ ●                                     │ │
│ │ Cómo es entrenar en El Templo …   [ Ver la guía ]│ │
│ └──────────────────────────────────────────────────┘ │
│ ┌ "Tus músculos" (blanca, sin cambios, 248 mín.) ──┐ │
│ │ TUS MÚSCULOS …                       [ Explorar ]│ │
│ └──────────────────────────────────────────────────┘ │
└ barra de abajo: Mi Templo · Ágora · Entrenar · Reservas · Oráculo ┘
```

Orden fijo para todos los alumnos (D-08): título, tarjeta de planes, "Empezá acá", "Tus músculos". No se reordena según la situación.

### Bloque del título

- Un solo bloque en la plantilla de la página: `<header class="oraculo__title">` con el `<h1>` "Oráculo" y un `<p>` con la bajada.
- `h1`: Cinzel 700, 28/1.1, `letter-spacing: .04em`, `$pd-ink`, sin margen.
- Bajada: Geologica 400, 14/1.4, `$pd-ink-2`, `margin-top: 4px`.
- Padding del bloque `0 4px`. `flex: none`.
- Este `<h1>` reemplaza al `<h1>` oculto "Guía" de hoy (`GuiaHomePage.vue:3`). La pantalla tiene un solo `h1`.

### Reparto de alturas

| Pieza | Regla |
|---|---|
| Título | `flex: none`, su alto natural (~55) |
| Tarjeta de planes | `flex: none`, `min-height: 176px`. **[ajuste]** El sketch fija `height: 176px`; con alto mínimo, un texto más largo o la letra grande hacen crecer la tarjeta en lugar de cortarla |
| "Empezá acá" y "Tus músculos" | `flex: 1 1 0` como hoy, y `min-height: 248px` en lugar de `min-height: 0`. Siempre miden lo mismo entre sí |

- **Con alto de sobra** (tablet, escritorio): las dos tarjetas de hoy se reparten todo lo que queda, por partes iguales, como hoy.
- **Con alto justo o corto** (casi todos los teléfonos, ver el hallazgo de arriba): las dos tarjetas quedan en 248 y **la página scrollea** con el scroll normal de `q-page`, como Planes o Mi Templo. La tarjeta de planes queda siempre entera arriba; "Tus músculos" asoma y avisa sola que hay más.
- **Qué se recorta primero: nada por falta de alto.** Los únicos recortes son los de hoy y dependen del ancho y del tamaño de letra, no del alto: el título de cada tarjeta a 3 líneas y su texto a 2 (`-webkit-line-clamp`).
- **De dónde sale 248.** Es lo que necesita la tarjeta más alta con todo su contenido a 360 px de ancho: padding 38, rótulo 18, título de 3 líneas 85, texto de 2 líneas 50, espacio 8 y botón 46. Es un cálculo con anchos de letra estimados: **el ejecutor lo verifica a 360 px de ancho y, si algo se corta, sube el número de a 4.**
- **Sin medir desde JavaScript.** Todo el reparto es CSS. No se mide el layout para escribir estado (trampa de WebKit que cuelga iOS).
- **Sin "Tus músculos"** (si el plan deja esa tarjeta atada al interruptor `ANATOMIA_ALUMNOS_ENABLED` y está apagado): "Empezá acá" conserva `flex: 1 1 0` y ocupa el resto.

### Escritorio (riel lateral)

- La regla de hoy no cambia: `.with-desktop-rail .q-page { max-width: 630px }`, centrada. Sin barra de abajo y sin encabezado.
- La tarjeta de planes mide 602 de ancho. La columna de texto sigue al 66% y el reloj a 16 del borde derecho: no se estira ni se centra.
- Las dos tarjetas de hoy se reparten el alto, como hoy.

### Carga

Las dos tarjetas de hoy y el título se dibujan al instante. La tarjeta de planes aparece en su lugar, con su alto, en estado "cargando" (Pantalla 2): cuando llega el dato **nada se mueve**.

---

## Pantalla 2 — Tarjeta de planes (D-09, D-10, D-20)

### Anatomía (variante B)

```
<button type="button" class="oraculo-plan [oraculo-plan--sin-plan]">
  <span class="oraculo-plan__in">             columna de texto, 66% del ancho
    <span class="…__kicker">Tu plan [punto]</span>
    <span class="…__ttl">{título}</span>
    <span class="…__sit">{línea de situación}</span>
    <span class="…__grow" />
    <span class="…__cta">{botón}</span>        es un span: toda la tarjeta es el botón
  </span>
  <span class="oraculo-plan__dial" aria-hidden="true">  reloj, a la derecha
</button>
```

Toda la tarjeta es **un solo botón** (como las otras dos). Adentro no hay ningún otro control. Al tocarla va a la pantalla de Planes de hoy (`router.push({ name: 'planes' })`, D-10).

| Pieza | Estilo |
|---|---|
| Tarjeta | `position: relative; display: block; flex: none; width: 100%; min-height: 176px; padding: 0; border: 0; border-radius: 20px; overflow: hidden; text-align: left`. Fondo: el degradé de Color. `box-shadow: 0 10px 26px rgba($pd-btn-b, 0.34)`. `-webkit-tap-highlight-color: transparent`. Foco de teclado: `outline: 2px solid $pd-terra-ink; outline-offset: 2px` (igual que las otras dos) |
| Brillo | `::before`, `inset: 0`, el `radial-gradient` de Color, `pointer-events: none` |
| Columna de texto | `position: relative; z-index: 2; display: flex; flex-direction: column; box-sizing: border-box; min-height: 176px; max-width: 66%; padding: 16px 18px` |
| Rótulo | `pd-role-label`, 12px, `.1em`, `line-height: 1.2`, `$brand-cream` |
| Título | Heading 22/1.2, `#fff`, `margin-top: 4px`, hasta 2 líneas (`-webkit-line-clamp: 2`), `overflow-wrap: anywhere` |
| Línea de situación | Body 14/1.4, `$brand-cream`, `margin-top: 4px`, hasta 2 líneas |
| Espacio | `flex: 1; min-height: 8px` |
| Botón | `align-self: flex-start; display: inline-flex; align-items: center; min-height: 40px; padding: 0 20px; border-radius: 10px`. Relleno `$brand-cream`, texto `$pd-btn-b`, tipografía de `pd-cta`. `box-shadow: 0 3px 10px rgba(60, 28, 12, 0.28)`. Sin destello: no es `pd-cta`, solo toma su tipografía |
| Reloj | `position: absolute; z-index: 2; right: 16px; top: 50%; transform: translateY(-50%); width: 104px; height: 104px`. Sigue centrado si la tarjeta crece |

Con título de 1 línea y situación de 2, o título de 2 y situación de 1, la tarjeta mide 176. Con 2 y 2 crece a ~194.

### El reloj

Tiene dos formas. **Nunca se anima.**

| Forma | Qué dibuja |
|---|---|
| Aro con número | SVG de 104 con `viewBox="0 0 104 104"`, girado -90°. Pista: círculo de radio 44, trazo 7, `rgba($brand-cream, 0.22)`. Arco: mismo círculo, trazo 7, `$brand-cream`, puntas redondas, con `stroke-dasharray` = `276.46 × progreso / 100` seguido de `276.46`. Con progreso 0 **el arco no se dibuja** (con puntas redondas dejaría un punto). Encima, centrados: el número (Display 28, `#fff`) y, a 4 px, la leyenda (Label 12 fuerte, `$brand-cream`, una línea) |
| Ícono | Un `q-icon` de 40 px en `$brand-cream`, centrado en el mismo cuadro de 104. Sin aro |

El **progreso** es el `progress` del nodo actual del modelo: lo que queda, de 0 a 100. Es el mismo número que dibuja la barra de "Tu plan".

### De dónde sale cada dato

`buildPlanCard()` recibe el resumen, "hoy" en la sede y el aviso de plan cargado, llama a `buildPlanTimeline()` y arma la tarjeta con lo que ese modelo devuelve:

| Dato de la tarjeta | Sale de |
|---|---|
| Rótulo | "Tu plan", fijo en todos los estados. Es el nombre de la tarjeta, como "Empezá acá" y "Tus músculos" (en bienvenida, "Tu plan" de adentro dice "Bienvenido": es el único punto donde difieren, ver Propuesto 12) |
| Título | `current.name`; sin plan hoy, `gap.title`; sin plan activo o bienvenida, `model.title` |
| "Vence pronto", "En pausa", "En pausa hasta el …" | `current.pill.text` |
| "3 clases por semana", "Te quedan 3 de 8 clases" | `current.meta` |
| "Del 12 nov al 12 dic", "Desde el 1 nov" | el rango de `current.period` (la función `periodRange`) |
| "Después sigue" / "Después cambia a" y el plan que sigue | `next.label` y `next.name` |
| Días que quedan y clases que quedan | los mismos cálculos de `buildCurrent` (`daysBetween(today, endDate)`, `classesRemaining`) |
| Si es un pase con saldo de clases | `hasClassBalance` |
| Fecha en que venció el último plan | `history[0].endDate` con `formatShortDateEs` |

**Para el planificador.** Hoy `periodRange`, `daysLeftText` y `hasClassBalance` son privadas, y el nodo actual no expone los días ni el rango por separado. Se resuelve de una de dos formas, a elección: exportar esas funciones, o sumarle al nodo actual campos nuevos (por ejemplo `range`, `daysLeft`, `classesLeft`) sin tocar los que ya tiene. Lo que no puede pasar: que `plan-card.ts` vuelva a escribir el 3 de "por vencer", mire `planCategory` o arme una fecha por su cuenta.

Las fechas van en el formato corto de "Tu plan" ("12 dic", con año solo si no es el año en curso). **[ajuste]** del "12 de diciembre" del sketch. La tarjeta nunca dice "veces por semana": el modelo dice "clases por semana".

### Tabla de estados

"Novedad" (fila 13) se cruza con las filas 3 a 10. Los ejemplos están calculados al 30/11/2026.

| # | Estado | Cuándo (según el modelo) | Título | Línea de situación | Reloj | Botón | Clase |
|---|---|---|---|---|---|---|---|
| 1 | Cargando | el resumen no llegó, o no hay perfil (sin "hoy" de la sede) | barra de esqueleto | barra de esqueleto | aro: solo la pista | "Ver planes" | base |
| 2 | Error de carga | la carga falló y no hay un resumen anterior | "No pudimos cargar tu plan" | "Entrá a Planes para probar de nuevo." **[BORRADOR]** | ícono `error_outline` | "Ver planes" | base |
| 3 | Plan vigente | hay plan actual, sin pill, sin próxima, quedan 1 día o más | nombre del plan | `meta` ("3 clases por semana"); si el plan no trae `meta`, el rango ("Del 12 nov al 12 dic") | aro: "12" / "días" ("1" / "día") | "Ver planes" | base |
| 4 | Por vencer | pill "Vence pronto" (plan regular, quedan 1 a 3 días), sin próxima | nombre del plan | "Vence pronto" | aro: "3" / "días" | "Renovar" | base |
| 5 | Vence hoy | quedan 0 días, sin próxima | nombre del plan | "Vence hoy" | aro: "Hoy", sin leyenda y sin arco | "Renovar" (plan regular) / "Ver planes" (pase especial) | base |
| 6 | Vigente con próxima membresía cargada | hay plan actual y hay próxima | nombre del plan | "Después sigue Foundation 3" / "Después cambia a Flex+" | el que le toque al plan actual (filas 3, 5, 7, 8 o 9) | "Ver planes" (nunca "Renovar") | base |
| 7 | Pase especial con saldo de clases | plan actual especial con tope y saldo (`hasClassBalance`) | nombre del pase | `meta` ("Te quedan 3 de 8 clases") | aro: "3" / "clases" ("1" / "clase"); el arco es el saldo | "Ver planes" | base |
| 8 | En pausa | plan actual en pausa | nombre del plan | "En pausa hasta el 15 dic" / "En pausa" | ícono `pause` | "Ver planes" | base |
| 9 | Sin fecha de fin | plan actual con `endDate` nulo | nombre del plan | `meta`; si no hay, "Desde el 1 nov" | ícono `all_inclusive` | "Ver planes" | base |
| 10 | Hoy sin plan, con próxima cargada | no hay plan actual y sí próxima (nodo `gap`) | "Hoy no tenés plan" | "Después sigue Foundation 3" | ícono `schedule` | "Ver planes" | base |
| 11 | Vencido (sin plan activo) | `kind: 'no-plan'`: sin actual ni próxima, con historial | "Sin plan activo" | "Venció el 26 nov"; si el último plan no tiene fecha, "Tu último plan venció" **[BORRADOR]** | ícono `event_busy` | "Renovar" | `--sin-plan` (oscura) |
| 12 | Bienvenida | `kind: 'welcome'`: nunca tuvo plan | "Elegí tu plan" | "Todavía no tenés plan" | ícono `add_circle_outline` | "Ver planes" | base |
| 13 | Novedad: plan cargado sin ver | el aviso de plan cargado está prendido (Pantalla 3) | el de su fila | si hay plan actual o próxima: "Te cargamos un plan nuevo" **[BORRADOR]**; si no, la de su fila | el de su fila | el de su fila | la de su fila, con el punto al lado del rótulo |

**Orden de la línea de situación** (gana la primera que se cumple):

1. novedad, con plan actual o próxima → "Te cargamos un plan nuevo";
2. plan actual en pausa → el texto de la pill;
3. hay próxima → "{Después sigue / Después cambia a} {plan}";
4. quedan 0 días → "Vence hoy";
5. pill "Vence pronto" → "Vence pronto";
6. el `meta`; si no hay, el rango.

**Orden del reloj:** en pausa → `pause`; pase con saldo → clases; sin fecha de fin → `all_inclusive`; 0 días → "Hoy"; 1 día o más → días. Si los días dan negativo (solo puede pasar con una pausa de fecha vieja, que ya entra por la primera regla), no se dibuja número: ícono `schedule`.

**Botón "Renovar":** solo en la fila 11, o cuando el plan actual tiene la pill "Vence pronto" y no hay próxima. Es la misma regla de 3 días de "Tu plan" (el contexto dejó diferido cambiarla a 7). "Renovar" y "Ver planes" llevan a la misma pantalla de Planes.

**El plan vencido no prende ningún punto** (D-15). La fila 11 se distingue por la tarjeta oscura, el ícono y el botón.

### Estados de carga y de error

- **Cargando.** Misma tarjeta terracota, mismo alto. El rótulo "Tu plan" y el botón "Ver planes" ya son reales. El título es una barra de 62% × 22 y la situación una de 44% × 14, las dos en `rgba($brand-cream, 0.22)`, radio 4, **quietas** (`animation="none"`, como los esqueletos de Planes). El reloj dibuja solo la pista. La tarjeta **ya se puede tocar** y lleva a Planes: nunca se le corta el camino a Planes.
- **Error.** La tarjeta sigue llevando a Planes, que carga de nuevo y tiene su propio "Reintentar". **No hay botón de reintento adentro** (toda la tarjeta es un solo botón). La carga se vuelve a intentar cada vez que el alumno entra a la portada. Una falla nunca se dibuja como "Todavía no tenés plan".
- **Volver de Planes.** Si hay un resumen en memoria, la tarjeta lo muestra al instante y lo actualiza en el lugar cuando llega el nuevo: no vuelve al esqueleto. (Dónde se guarda lo decide el plan; `220-PATTERNS.md` propone un store chico.)
- **Sin reintento automático en bucle** y sin tope propio: si el dato tarda, la tarjeta sigue en "cargando".

---

## Pantalla 3 — El punto de aviso (D-11 a D-15)

### Reglas

| Aviso | Cuándo está prendido | Punto en el botón Oráculo | Punto en la tarjeta | Cuándo se apaga |
|---|---|---|---|---|
| Plan cargado | `userStore.planStatus.hasUnseenPlanUpdate === true` (la fuente de hoy) | sí, salvo estando dentro de Planes (regla de hoy) | en la de planes, al lado de "Tu plan" | al entrar a Planes, que ya marca "visto" (D-13). **No** por abrir Oráculo ni por ver la tarjeta |
| "Empezá acá" sin ver | alumno (`role === 'member'`), sin `introStoriesSeenAt`, **y con menos de 60 días de alta** (`isNewMember(memberSince)`, D-14) | sí | en "Empezá acá", al lado del rótulo | al abrir las historias, que ya marcan "visto" (D-13) |
| Los dos a la vez | — | **un solo punto** (D-11) | uno en cada tarjeta (D-12) | cada uno por su lado |
| Plan vencido o por vencer | — | no (D-15) | no | — |

- **Una sola fuente.** El punto del botón y los de las tarjetas salen de la misma función pura (en `nav-tabs.ts`), con las mismas entradas. La tarjeta de planes **no** usa `summary.hasUnseen` para el punto: así el botón y la tarjeta nunca se contradicen.
- Si el resumen llega con `hasUnseen` en falso, la portada apaga el aviso en memoria (`userStore.clearPlanUpdateUnseen()`), igual que hace Planes hoy. No manda nada al servidor.
- "Tus músculos" nunca lleva punto. Ágora, Entrenar y Reservas tampoco (D-16). El punto de evaluación de Mi Templo no cambia.
- D-14 cambia lo de hoy: un alumno con más de 60 días que nunca abrió las historias **deja de ver el punto**, en el botón y en la tarjeta.

### Aspecto

- Es el `.tab-dot` real: 10×10, redondo, `$pd-cream`, aro `box-shadow: 0 0 0 2px $pd-btn-b`.
- Hoy la clase es `scoped` en el layout y las tarjetas no la heredan. El aspecto se saca a **un solo lugar**: un mixin `pd-novelty-dot` en `_premium-card.scss`, que usan `.tab-dot` del layout y el punto de las tarjetas.
- **En el botón de la barra y en el riel:** donde está hoy (`.mobile-tab__badge`: `top: 4px; right: calc(50% - 16px)`; `.desktop-rail__badge`: `top: 8px; left: 38px`).
- **En las tarjetas:** al lado del rótulo, no en una esquina. `display: inline-block; margin-left: 8px; vertical-align: 0`, dentro del mismo `<span>` del rótulo ("Tu plan ●", "Empezá acá ●").
- Sin animación: aparece y desaparece sin transición.

### Texto accesible

| Dónde | Texto |
|---|---|
| Botón Oráculo, solo plan | "Novedad: plan cargado" (el de hoy) |
| Botón Oráculo, solo guía | "Novedad: Empezá acá" (el de hoy) |
| Botón Oráculo, los dos | "Novedades: plan cargado y Empezá acá" **[BORRADOR]** |
| Dentro de una tarjeta | el punto va `aria-hidden`; al lado, un texto solo para lector de pantalla: "Novedad" |

En el botón sigue el patrón de hoy (`role="status"` con `aria-label`).

---

## Pantalla 4 — La barra de abajo y el riel (NAV-02, NAV-03, D-02, D-16, D-18)

Barra y riel usan **la misma lista**, en este orden. Los cinco botones salen siempre, para todos.

| # | Etiqueta | Ícono | Tamaño | Va a | Se marca activo en | Punto |
|---|---|---|---|---|---|---|
| 1 | Mi Templo | `account_balance` | 24 | `/mi-templo` | `/mi-templo` (sin cambios) | el de evaluación, sin cambios |
| 2 | Ágora | `groups` | 24 | la pantalla provisoria de Ágora | la pantalla de Ágora | nunca en esta fase |
| 3 | Entrenar | `img:/icons/entrenar.svg` | 26 | `/training` | `/training` y lo que cuelga, **menos** `/training/guia…` (la excepción de hoy) | — |
| 4 | Reservas | `event_available` | 24 | `/reservas` | `/reservas` (sin cambios) | — |
| 5 | Oráculo | `auto_stories` | 24 | la portada de Oráculo | la portada; las historias (`/training/guia`); Tus músculos y sus fichas (`/training/guia/cuerpo…`); Planes (`/planes`) | el punto único de la Pantalla 3 |

- **Oráculo queda marcado en todo lo que es suyo.** Estando en Planes, en las historias o en una ficha de músculo, el botón marcado es Oráculo. Tocarlo desde ahí lleva a la portada.
- **Entrenar no se marca dentro de la guía.** La excepción ya existe (`isTabActive`, `MainLayout.vue:629-639`) y se conserva.
- **Avisos y enlaces no pasan por la portada** (D-03): el aviso de plan cargado abre Planes y la apertura automática abre las historias. En los dos casos el botón marcado es Oráculo.
- **Aspecto del botón activo y del inactivo: el de hoy**, sin tocar (píldora translúcida, blanco y etiqueta en 700; inactivo en `#f2ede5`). En el riel, la franja con filete.
- **Íconos.** Los dos nombres existen en la fuente instalada (ver Design System). Van a 24 px, como en el sketch y como Mi Templo y Reservas. **[ajuste]**: Guía usaba 26.
- Las etiquetas viven en `oraculo-copy.ts`. Los dos nombres de ícono viven **en la lista de botones y en ningún otro lado**: la pantalla de Ágora toma el suyo de ahí.
- **Página de un encuentro (`/encuentros/:id`):** hoy no marca ningún botón y en esta fase sigue así. Si pasa a marcar Ágora lo decide la 221 (Propuesto 14).

---

## Pantalla 5 — Ágora provisoria (D-16)

> **La fase 221 la reemplaza entera** por el Olimpo y los encuentros. Nunca llega a las tiendas así (D-05: las fases 218 a 221 se publican juntas). No lleva lógica, datos ni estados.

```
              ( ícono groups )        círculo blanco de 92
                  ÁGORA               h1, Display 28
   La comunidad de El Templo. Acá vas a encontrar
     el Olimpo de la semana y los encuentros.
                [ Muy pronto ]        pastilla oscura
```

- `q-page` transparente (se ve el fondo del layout). Contenido centrado en los dos ejes, `text-align: center`, `padding: 32px`.
- **Círculo:** 92×92, blanco, borde `1px solid $pd-light-line`, `box-shadow: 0 8px 22px rgba(150, 89, 58, 0.14)`. Adentro, el ícono del botón Ágora (el de la lista) a 44 px en `$pd-terra-ink`, `aria-hidden`.
- **Título:** `<h1>` "Ágora", Cinzel 700, 28, `letter-spacing: .08em`, `$pd-ink`, `margin-top: 24px`.
- **Texto:** Body 14/1.5, `$pd-ink-2`, `margin-top: 8px`, `max-width: 320px`.
- **Pastilla "Muy pronto":** `margin-top: 16px; min-height: 28px; padding: 0 12px; border-radius: 999px`, fondo `$pd-surface`, texto `$pd-cream`, Label 12 fuerte, `.04em`. Es un texto, no un botón.
- No hay nada tocable. No lleva punto. No muestra encuentros (diferido en el contexto).

---

## Pantalla 6 — Volver a Oráculo

### Desde Planes (D-10)

- Un enlace arriba de todo, antes de "Tu plan": ícono `chevron_left` de 24 px y la palabra "Oráculo".
- Es lo **único** que cambia en la pantalla de Planes. No lleva título ni encabezado nuevo.
- Es un `router-link` a la portada de Oráculo. **Va siempre a la portada**, venga de donde venga el alumno (aviso, Perfil, Mi Templo): dice a dónde lleva, no "atrás".
- Estilo: Body 14 fuerte, `$pd-kicker-ink`, `display: inline-flex; align-items: center; align-self: flex-start; min-height: 44px; padding: 0 8px 0 0; margin: -8px 0 -8px -8px`. Con esos márgenes suma 44 px de alto a la pantalla y la flecha queda alineada con el borde de las tarjetas.
- Foco de teclado: `outline: 2px solid $pd-terra-ink; outline-offset: 2px`.
- Se ve también en escritorio y mientras la pantalla carga (está fuera de los esqueletos).
- El botón Oráculo de la barra sigue marcado.

### Desde Tus músculos

- El botón redondo con la flecha (`TuCuerpoPage.vue:22-30`) no cambia de aspecto ni de destino: sigue yendo a la portada, que ahora es Oráculo.
- Cambia su texto accesible: "Volver a la Guía" → "Volver a Oráculo".
- `TuCuerpoPage.vue:160-162` no es un texto: es la función `volverALaGuia()`. Se renombra a `volverAOraculo()` y, si el plan le cambia el nombre a la ruta de la portada, se actualiza ahí.

### Desde las historias

- No se agrega ningún control. El alumno sale con la barra, como hoy.
- El botón secundario del último slide pasa a llevar a la portada (tabla de textos, Propuesto 9).

---

## Copywriting Contract

### Resumen para el checker

| Element | Copy |
|---------|------|
| Primary CTA | "Ver planes" (y "Renovar" con el plan por vencer o sin plan activo) |
| Empty state | Bienvenida: "Elegí tu plan" / "Todavía no tenés plan" / "Ver planes" |
| Error state | "No pudimos cargar tu plan" / "Entrá a Planes para probar de nuevo." **[BORRADOR]** / "Ver planes" (lleva a Planes, que tiene "Reintentar") |
| Destructive confirmation | No hay acciones destructivas en esta fase |

### Textos nuevos (en `src/constants/oraculo-copy.ts`)

| Elemento | Texto | Constante sugerida |
|---|---|---|
| Etiqueta del botón, título de la pantalla y enlace de Planes | "Oráculo" | `ORACULO_TAB_LABEL` |
| Etiqueta del botón y título de la pantalla provisoria | "Ágora" | `AGORA_TAB_LABEL` |
| Bajada del título | "Tu plan, la guía y tus músculos." **[BORRADOR]** | `ORACULO_SUBTITLE` |
| Rótulo de la tarjeta de planes | "Tu plan" | `PLAN_CARD_COPY.label` |
| Botón de la tarjeta | "Ver planes" · "Renovar" | `PLAN_CARD_COPY.ctaView` · `.ctaRenew` |
| Novedad | "Te cargamos un plan nuevo" **[BORRADOR]** | `PLAN_CARD_COPY.newPlan` |
| Vence hoy | "Vence hoy" | `PLAN_CARD_COPY.endsToday` |
| Vencido | "Venció el {fecha}" · "Tu último plan venció" **[BORRADOR]** | `PLAN_CARD_COPY.expiredOn` · `.expired` |
| Bienvenida | "Todavía no tenés plan" | `PLAN_CARD_COPY.noPlanYet` |
| Error | "No pudimos cargar tu plan" · "Entrá a Planes para probar de nuevo." **[BORRADOR]** | `PLAN_CARD_COPY.errorTitle` · `.errorHint` |
| Reloj | "día" · "días" · "clase" · "clases" · "Hoy" | `PLAN_CARD_COPY.dial` |
| Cargando (lector de pantalla) | "Cargando tu plan" | `PLAN_CARD_COPY.loading` |
| Punto del botón | "Novedad: plan cargado" · "Novedad: Empezá acá" · "Novedades: plan cargado y Empezá acá" **[BORRADOR]** | `ORACULO_DOT_LABELS` |
| Punto dentro de una tarjeta (lector de pantalla) | "Novedad" | `ORACULO_DOT_LABELS.card` |
| Volver (texto accesible) | "Volver a Oráculo" | `ORACULO_BACK_ARIA` |
| Ágora provisoria | "La comunidad de El Templo. Acá vas a encontrar el Olimpo de la semana y los encuentros." · "Muy pronto" | `AGORA_PLACEHOLDER_COPY` |

**Textos que la tarjeta toma de `plan-timeline.ts` y no se copian:** el nombre del plan, "N clases por semana", "Te quedan N de M clases", "Del … al …", "Desde el …", "Vence pronto", "En pausa", "En pausa hasta el …", "Después sigue", "Después cambia a", "Hoy no tenés plan", "Sin plan activo" y "Elegí tu plan".

### Textos que cambian por nombrar las pestañas viejas

| Dónde | Texto actual | Texto nuevo | Dónde vive |
|---|---|---|---|
| `MainLayout.vue:603` (etiqueta del botón 2) | "Guía" | "Ágora" | `AGORA_TAB_LABEL` |
| `MainLayout.vue:610` (etiqueta del botón 5) | "Planes" | "Oráculo" | `ORACULO_TAB_LABEL` |
| `GuiaHomePage.vue:3` (`<h1>` oculto) | "Guía" | "Oráculo", y pasa a ser el título visible | `ORACULO_TAB_LABEL` |
| `TuCuerpoPage.vue:26` (`aria-label` de la flecha) | "Volver a la Guía" | "Volver a Oráculo" | `ORACULO_BACK_ARIA` |
| `TuCuerpoPage.vue:160-162` | función `volverALaGuia()` | `volverAOraculo()` (no es texto) | — |
| `ProfilePage.vue:107` (enlace de la fila "Tu plan") | "Ver en Planes" | "Ver planes" | `PLAN_CARD_COPY.ctaView`: la misma constante del botón de la tarjeta |
| `empeza-aca-content.ts:211-213` (historia "Todo en tu bolsillo", cuarto punto) | **Planes** — nuestra oferta de suscripciones para entrenar presencialmente o desde donde te encuentres. | **Oráculo** — tu plan, nuestra oferta de suscripciones para entrenar presencialmente o desde donde te encuentres, esta guía y tus músculos. **[BORRADOR]** | el mismo archivo (es el archivo de contenido de las historias) |
| `empeza-aca-content.ts:225` (botón secundario del último slide) | "Ver la Guía" (hoy reinicia las historias) | "Ir a Oráculo" **[BORRADOR]**, y lleva a la portada | el mismo archivo: `label` y `routeName` |
| `MainLayout.vue:622-623` (texto del punto) | uno por botón | los tres de arriba | `ORACULO_DOT_LABELS` |

**No cambian:**

- los textos de las dos tarjetas de hoy, incluido "Ver la guía" (D-07; ahí "la guía" son las historias, no la pestaña);
- los títulos de adentro de Planes ("Planes por objetivos", "Planes regulares", "Planes anteriores");
- la categoría "Planes" de las preferencias de avisos (`notification-categories.ts:28`), que no es una pestaña;
- "Ver planes" y "Renovar" de la tarjeta de Mi Templo (`today-card.ts`), que ya dicen lo mismo que la tarjeta nueva;
- las etiquetas de los destinos de avisos del admin ("Guía", "Mi plan", "Empezá acá"): son del staff (Propuesto 13).

---

## Accesibilidad e interacción

- **Encabezados:** un `<h1>` por pantalla ("Oráculo", "Ágora"). Planes sigue sin `h1` propio, como hoy.
- **Tarjeta de planes:** `<button type="button">` con solo `<span>` adentro (como las otras dos). Su nombre sale del contenido, en este orden: rótulo, "Novedad" si hay punto, título, línea de situación, lo que dice el reloj y el texto del botón. No lleva `aria-label`: así el nombre nunca queda distinto de lo que se ve.
- **El reloj va `aria-hidden`.** Lo que muestra se repite en un texto solo para lector de pantalla, con las palabras del modelo: "quedan 12 días" o "queda 1 día" (`daysLeftText`). Se omite cuando la línea de situación ya lo dice ("Vence hoy", "Te quedan 3 de 8 clases").
- **Cargando:** la tarjeta lleva `aria-busy="true"` y las barras del esqueleto van `aria-hidden`, con "Cargando tu plan" para lector de pantalla.
- **Error:** el texto es parte del nombre del botón. No lleva `role="alert"`: no interrumpe.
- **El punto no depende solo del color:** en el botón tiene `role="status"` y texto; en las tarjetas, la palabra "Novedad".
- **Botón activo de la barra y del riel:** además del aspecto de hoy (color, píldora y peso, no solo color), lleva `aria-current="page"` cuando está marcado, también en las pantallas de adentro (Planes, historias, fichas). El riel ya lo hace con Notificaciones.
- **Foco de teclado:** aro de 2 px en `$pd-terra-ink` con 2 px de separación en las tres tarjetas y en el enlace "Oráculo". Con foco por toque no se dibuja nada (`:focus-visible`).
- **Orden de tabulación en la portada:** tarjeta de planes → "Empezá acá" → "Tus músculos" → barra. En Planes, el enlace "Oráculo" es lo primero.
- **Tamaños de toque:** las tarjetas miden al menos 176 de alto; los botones de la barra, 56 de alto y al menos 62 de ancho a 320 px; el enlace "Oráculo", 44 de alto; la flecha de Tus músculos ya usa `pd-hit-44`. El botón crema de 40 de alto no es un control aparte: es parte de la tarjeta.
- **Contraste:** tabla de la sección Color. Todo el texto llega a 4.5:1 y todo lo que no es texto a 3:1.
- **Letra grande** (el tamaño de letra del sistema en Android escala el WebView): la tarjeta de planes crece en alto y la página scrollea; nada se superpone. La columna de texto (66%) y el reloj (104 fijos) no se pisan desde 320 px de ancho. La leyenda del reloj va en una sola línea (`white-space: nowrap`).
- **Verificación:** 320×568, 360×800, 390×844 y 430×932 al 100%; 390×844 al 200%; escritorio a 768 y a 1280 de ancho. En cada una, con las filas 3, 5, 7, 11 y 12 de la tabla de estados y con un nombre de plan de dos líneas.
- **Movimiento:** esta fase no agrega ninguna animación (la tarjeta, el reloj y el punto son estáticos). Lo que ya se mueve respeta `prefers-reduced-motion: reduce` y no se toca: el destello de los botones `pd-cta` de las dos tarjetas de hoy y la píldora del botón activo.

---

## Elección provisoria y cómo cambiarla

**La variante de la tarjeta (B), el título y el par de íconos son elección provisoria de Claude.** Franco pidió avanzar sin frenar y todavía no miró el sketch 042 (`README.md`, "Elección provisoria"). La implementación tiene que dejar cada una de las tres cosas cambiable **tocando un solo lugar**:

| Qué | Elección provisoria | El único lugar que se toca | Lo que NO se toca al cambiarla |
|---|---|---|---|
| Tarjeta de planes | Variante B, "La puerta" | `OraculoPlanCard.vue` (plantilla y estilos). Pasar a la A ("La fila") o a la C ("La tablilla") es reescribir ese componente | La página, `buildPlanCard()` y sus tests, los textos, el punto, la barra |
| Título de la pantalla | Con título, estilo `.ot--left` ("Oráculo" + bajada) | El bloque `<header class="oraculo__title">` de la página y su bloque de estilos. Sacar el título es ponerle la clase de "solo lector de pantalla" (el `h1` se conserva); pasar al friso de la C es cambiar ese bloque de estilos | Las tarjetas y el reparto de alturas |
| Íconos de la barra | `auto_stories` (Oráculo) y `groups` (Ágora) | Los dos nombres de ícono en la lista de botones (`nav-tabs.ts`) | La pantalla de Ágora (toma el ícono de la lista), el riel (usa la misma lista), los tests de la barra (no fijan nombres de ícono) |

Condiciones para que eso sea cierto:

1. `buildPlanCard()` no sabe de variantes: devuelve rótulo, título, situación, reloj, botón, tono y si lleva punto. Sus tests no miran clases ni estilos.
2. La página no conoce el aspecto de la tarjeta: la monta y nada más. El alto mínimo de 176 vive en el componente.
3. Ningún otro archivo repite `auto_stories` ni `groups` como texto.
4. Los tests de estructura de la portada y de la barra no fijan la variante, el título ni los íconos.

**Si Franco elige otra variante,** cambian con ella el alto de la tarjeta y cuánto scrollea la portada: la A mide 104 y no lleva título. La C necesitaría dos datos más del modelo (las fechas de inicio y de fin por separado).

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | ninguno (Quasar + Vue, no aplica) | not applicable |
| terceros | ninguno | not applicable |

---

## Propuesto por el UI-SPEC, a confirmar por Franco

Tomadas sin preguntar (consigna: no bloquear). En cada caso va la opción más conservadora, y el plan puede avanzar con ella.

1. **La portada scrollea.** Con la B y el título no entra en una pantalla en casi ningún teléfono (ver el hallazgo de arriba). Se eligió scroll con las dos tarjetas de hoy enteras (alto mínimo 248) antes que recortarles texto. Alternativas, si Franco prefiere que no scrollee: sacar el título, pasar a la variante A, o aceptar que las dos tarjetas de hoy pierdan su texto de descripción.
2. **Textos de la tarjeta por estado** (tabla de estados). Se cambió lo que proponía el sketch para decir lo mismo que "Tu plan": el título es el nombre del plan (el sketch ponía "3 veces por semana"), la línea es "3 clases por semana" y los días van en el reloj. La fecha exacta de vencimiento no se ve en la portada: está adentro.
3. **"Te cargamos un plan nuevo"** en lugar de "Te cargaron un plan nuevo" del sketch: El Templo habla en primera persona ("Ya cargamos tu membresía", "Te lo cargamos en recepción").
4. **"Renovar"** aparece solo con "Vence pronto" (3 días o menos) sin próxima cargada, o sin plan activo. Con la próxima ya cargada dice "Ver planes".
5. **Estados que el sketch no dibujó:** en pausa, sin fecha de fin, hoy sin plan con próxima cargada, pase con saldo, vence hoy, cargando y error. Los íconos del reloj para esos casos (`pause`, `all_inclusive`, `schedule`, `error_outline`) y el "Hoy" son propuesta de este contrato.
6. **Plan vencido:** tarjeta oscura con el ícono `event_busy` en lugar del "0 días" del sketch. En el modelo real un plan vencido deja de ser el plan actual, así que no hay días que contar. Sigue en pie lo que avisaba el sketch: quedan dos tarjetas oscuras seguidas.
7. **Colores de la tarjeta llevados a AA:** degradé desde `#96593a` (no `#a9653f`), textos en blanco y crema de marca, y el brillo de la esquina achicado. El sketch tal como está no llega a 4.5:1 en el rótulo ni en la línea de situación.
8. **Bajada del título:** "Tu plan, la guía y tus músculos." El sketch decía "…y tu cuerpo", pero la tarjeta se llama "Tus músculos".
9. **Último slide de las historias:** "Ver la Guía" pasa a "Ir a Oráculo" y lleva a la portada. Hoy ese botón reinicia las historias; deja de hacerlo.
10. **Historia "Todo en tu bolsillo":** el punto "Planes" pasa a "Oráculo" con texto nuevo. No se suma un punto para Ágora: si va, lo decide la 221.
11. **"Ver en Planes" de Perfil** pasa a "Ver planes".
12. **Rótulo "Tu plan" fijo**, también para quien nunca tuvo plan (adentro, esa tarjeta dice "Bienvenido").
13. **Destinos de avisos del admin:** no se cambia ninguna etiqueta ni se suma un destino "Oráculo" desde este contrato. Si el plan lo suma, va en los tres espejos a la vez y con la precaución de `220-PATTERNS.md` (hallazgo 4) para las apps ya publicadas.
14. **Página de un encuentro:** sigue sin marcar ningún botón de la barra. Si marca Ágora lo decide la 221.
15. **El enlace "Oráculo" de Planes va siempre a la portada**, no a la pantalla anterior.
16. **Texto del punto con dos novedades:** "Novedades: plan cargado y Empezá acá".
17. **Error de carga sin reintento propio:** la tarjeta lleva a Planes, que tiene "Reintentar".
18. **Íconos de la barra a 24 px** (Guía usaba 26).
19. **Ágora provisoria:** los textos son los del sketch, que el propio sketch deja a confirmar.
20. **`aria-current="page"`** en el botón marcado de la barra y del riel. Hoy solo lo tiene Notificaciones.

**[ajuste] respecto del sketch, para revisar de un vistazo:**

- alto mínimo de 176 en lugar de alto fijo, y 248 de mínimo en las dos tarjetas de hoy (la página scrollea);
- degradé, colores de texto y brillo de la tarjeta de planes (contraste);
- enlace "Oráculo" en `$pd-kicker-ink`;
- tamaños llevados a la familia: título de tarjeta 22, títulos de pantalla y número del reloj 28, cuerpo 14, botón 15, rótulos 12;
- espaciados llevados a múltiplos de 4;
- fechas en formato corto ("12 dic") y "clases por semana", como en "Tu plan";
- reloj con ícono en los estados sin número;
- "Te cargamos" y "tus músculos" en los textos.

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: pending
- [ ] Dimension 2 Visuals: pending
- [ ] Dimension 3 Color: pending
- [ ] Dimension 4 Typography: pending
- [ ] Dimension 5 Spacing: pending
- [ ] Dimension 6 Registry Safety: pending

**Approval:** pending
