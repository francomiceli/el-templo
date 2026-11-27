---
phase: 219
slug: encuentros
status: approved
reviewed_at: 2026-11-27
shadcn_initialized: false
preset: none
created: 2026-11-27
revised: 2026-11-27 (escala del admin, mes de la ficha a 13, textos del paso a paso, aria-label y 44×44 en el admin, cancelado sin opacidad, 12px a la escala)
---

# Phase 219 — UI Design Contract

> Contrato visual y de interacción de los encuentros: la tarjeta de Mi Templo, la página del encuentro y la hoja "Quiénes van" en la app, y la pestaña Encuentros (calendario y paso a paso) en el admin.
> Generado por gsd-ui-researcher, lo valida gsd-ui-checker.

**Fuentes de verdad, en este orden:**

1. `219-CONTEXT.md`. Mandan las decisiones de número más alto: D-29 reemplaza a D-04 y D-26 (no hay "cada semana" ni "cada mes"), D-28 ata los reservables al día del horario y D-23 a D-27 eligen los sketches y los textos.
2. Sketches elegidos: **039 variante A, "La plaza"** (app) y **040 mezcla B + C** (admin: el paso a paso de B para crear y el calendario de C como vista de la pestaña). Este documento transcribe esos sketches. Todo lo que muestran sobre repetición ("Todos los sábados", "Cada semana", "Hasta", "Editar esta y las siguientes", ícono `repeat`) está **obsoleto** y no se construye.
3. Tokens del código: `el-templo-app/src/css/quasar.variables.scss`, `_brand.scss` (`mt-block-title`), `_premium-card.scss` (`$pd-*`, `pd-cta`, `pd-kicker-light`) y `el-templo-admin/src/css/quasar.variables.scss`. Precedentes de formato: `214-UI-SPEC.md` y `199-UI-SPEC.md`.

**Regla de transcripción.** Si el sketch trae un valor puesto a mano y el código ya tiene un token, se usa el token. Cada desvío respecto del sketch lleva la marca **[ajuste]** con su motivo: escala de la fase, contraste, regla de marca o una decisión posterior (D-29).

**Regla de textos.** Todos los textos que ve el alumno salen de un solo archivo por app:

- app: `el-templo-app/src/constants/encuentros-copy.ts`;
- admin: `el-templo-admin/src/constants/encuentros-copy.ts`;
- avisos: las plantillas de `el-templo-api/src/modules/notifications/types.ts`.

Los textos con parámetros son funciones puras de ese archivo (`goingLabel(n)`, `waitPositionLabel(n)`), con test unitario. Ningún componente escribe un texto suelto (D-25: "los textos van en un solo lugar para cambiarlos sin tocar lógica"). Los textos marcados **[BORRADOR]** son nuevos y Franco todavía no los vio. Los que no llevan marca salen del sketch elegido, de D-25 o de un texto que ya existe en la app.

**Regla de vocabulario (milestone D-15).** El alumno nunca lee "evento" ni "ranking". Siempre lee "encuentro". El admin puede decir "encuentro" también, y no usa "evento" en lo que se construye en esta fase.

**Regla de aspecto (D-23).** Franco puede pedir otra variante después de la fase, así que el aspecto no puede quedar mezclado con la lógica:

- la tarjeta, la página y la hoja son componentes que reciben un **modelo de vista ya resuelto**, armado por funciones puras en `src/utils/encuentro-view.ts` (estado del botón, texto del contador, aviso, caras a mostrar);
- cambiar de variante significa cambiar los componentes, no el modelo;
- es el mismo patrón que `resolveTodayCard` → `TodayCard.vue`.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. Quasar 2 + Vue 3, no React: el gate de shadcn no aplica |
| Preset | not applicable |
| Component library | Quasar (`q-dialog position="bottom"`, `q-date`, `q-popup-proxy`, `q-select`, `q-toggle`, `q-skeleton`, `q-tabs`) + componentes propios ya existentes (ver inventario) |
| Icon library | Material Icons, la que ya usan la app y el admin |
| Font | Montserrat (títulos y números, cargada en 600, 700 y 800), Geologica (cuerpo, cargada en 400, 500 y 600, **no en 700**), Cinzel (kicker de la hoja, cargada en 700). Todas por `@fontsource`, ya instaladas |
| Dependencias nuevas | Ninguna. El calendario del admin es una grilla CSS propia y el selector de fechas es `q-date multiple` |

### Componentes que se reusan

| Pieza existente | Dónde se reusa | Cómo |
|---|---|---|
| `MiTemplo.vue` + `utils/mi-templo-slots.ts` + `useCardHadContentStore` | Tarjeta del próximo encuentro | Slot nuevo `encuentro`, debajo de `novedades`. Mismo trato que Novedades: el esqueleto aparece solo si la última vez hubo tarjeta, y si falla la carga no se muestra nada |
| `CardSkeleton.vue` | Esqueleto de la tarjeta | `:height="ENCUENTRO_SKELETON_PX"` (ver Pantalla 1), `:radius="16"`, `label="Cargando el próximo encuentro"` |
| Estilo de `NovedadesCard.vue` (`.nov-card`: blanco, borde `#e5dbcd`, radio 16, sombra `0 6px 18px rgba($primary,.1)`) y mixin `mt-block-title` | Marco y kicker de la tarjeta | Mismo marco y mismo título de bloque. El kicker "PRÓXIMO ENCUENTRO" queda con el mismo estilo que "NOVEDADES" |
| `MemberAvatar.vue` (tamaños 28, 40 y 56 ya existen) | Caras de la tarjeta (28), de la página (40) y de la hoja (56) | Sin cambios. **[ajuste]** La página usa 40 y no 44: 44 no es un `AvatarSize` |
| `AttendeesSheet.vue` + `utils/attendees-view.ts` + `AttendeePhotoDialog.vue` | Hoja "Quiénes van" del encuentro | **Se generaliza, no se copia.** La prop `schedule` pasa a ser `source: { kind: 'slot', … } \| { kind: 'encuentro', … }`. Lo que cambia según `kind`: el endpoint, el título, el subtítulo, el texto del aviso de oculto y el pie. Siguen iguales la grilla, el aviso de primera vez, "Ocultarme", la vista de la foto y el gesto de arrastre |
| `ConfirmDialog.vue` (`confirmDialog()`) con `destructive` | "¿Te das de baja?" y "¿Salís de la lista de espera?" | Sin cambios |
| Mixins `pd-cta`, `pd-cta-secondary-light`, `pd-cta-negative`, `pd-kicker-light` | Botones y kicker de la app | Sin cambios |
| `$q.notify` con los tipos de `boot/notify.ts` (`positive`, `negative`, `info`) | Confirmaciones y errores de la app | Sin cambios. No hay un toast propio como el del sketch |
| Admin `ComunidadPage.vue` (`q-tabs` con permisos por pestaña, `?tab=` en la URL) | Pestaña nueva "Encuentros" | `COMUNIDAD_TABS.encuentros`, ícono `celebration`, roles `COMUNIDAD_ENCUENTROS_ROLES = ['owner', 'admin', 'admin_sede']`. `admin_sede` la ve en solo lectura (D-19) |
| Admin `NovedadSedesSelector.vue` | Paso "Para quiénes" | Tal cual: casillas en tres niveles (todas, por país, por sede) |
| Admin patrón `q-btn` + `q-popup-proxy` + `q-date` (de `HorariosPage.vue`) | Selector desplegable de fechas | Con `multiple`, `first-day-of-week="1"` y `options` |
| Admin patrón de subida de imagen de `SponsorEditorDialog.vue` (`<input type="file">` oculto + `q-btn` "Subir…" + `uploadLogo`) | Portada con foto | Mismo patrón: `accept="image/png,image/jpeg,image/webp"`, botón con `:loading` |
| Admin estilo de `NovedadPreview.vue` (réplica de la tarjeta de la app) | Vista previa en el paso a paso | Componente nuevo `EncuentroCardPreview.vue`, réplica de la Pantalla 1 |

### Componentes nuevos (nombres sugeridos para el planificador)

| Componente | App/Admin | Qué es |
|---|---|---|
| `src/modules/progression/components/EncuentroCard.vue` | App | Tarjeta de Mi Templo (Pantalla 1). La fase 221 la reusa en Ágora: no tiene nada propio de Mi Templo salvo el kicker, que llega por prop |
| `src/pages/EncuentroPage.vue`, ruta `/encuentros/:id` (`name: 'encuentro'`) | App | Página del encuentro (Pantalla 2). `:id` es la fecha (cada fecha es un encuentro, D-29) |
| `src/components/EncuentroCover.vue` | App | Portada: foto (`<img>`) o dibujo de la casa (SVG en línea). La usan la tarjeta (80×80) y la página (ancho completo × 212) |
| `src/stores/useEncuentrosStore.ts` | App | Pinia con `setup`: próximo encuentro, detalle por id, `attend`, `leave`, `cleanup()` |
| `src/utils/encuentro-view.ts` | App | Funciones puras que arman el modelo de vista (ver "Regla de aspecto") |
| `src/constants/encuentros-copy.ts` | App y admin | Todos los textos |
| `src/components/comunidad/EncuentrosTab.vue` | Admin | Calendario y panel lateral (Pantalla 4) |
| `src/components/comunidad/EncuentroWizard.vue` | Admin | Paso a paso (Pantalla 5) |
| `src/components/comunidad/EncuentroAnotadosDialog.vue` | Admin | Anotados y lista de espera de una fecha (Pantalla 6) |
| `src/components/comunidad/EncuentroCardPreview.vue` | Admin | Réplica de la tarjeta y de la portada |
| `src/components/comunidad/encuentro-covers.ts` | Admin | Los mismos dibujos que `EncuentroCover.vue`. Con un test que compara las dos copias, como `test/anatomy/sync-front.test.ts` |

---

## Spacing Scale

Valores declarados, todos múltiplos de 4:

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | gap entre ícono y texto de una línea de dato; gap entre fecha y estado en un chip de "Otras fechas"; padding de las celdas del calendario del admin |
| sm | 8px | gap del pie de la tarjeta; padding vertical de las filas de datos de la página; gap de los chips (etiquetas y "Otras fechas"); margen superior e inferior del título de cada sección; padding vertical del aviso sobre la tarjeta |
| md | 16px | margen lateral de la página y de la tarjeta; padding de las cajas ("Quiénes van") y de las notas; gap entre la tarjeta y la de Novedades (el de la pila de Mi Templo); padding de las opciones grandes del paso a paso; gap entre calendario y panel lateral |
| lg | 24px | margen superior de cada sección de la página ("De qué se trata", "Qué llevar", "Otras fechas"); padding inferior del cuerpo de la página; padding horizontal de la pregunta del paso a paso |
| xl | 32px | aire debajo del último bloque de la página, sobre la barra fija |
| 2xl | 48px | alto mínimo de los botones de ancho completo (`pd-cta`); alto mínimo de los chips de "Otras fechas" |
| 3xl | 64px | alto mínimo del pie de la tarjeta |

**Excepciones:**

| Valor | Dónde | Por qué |
|---|---|---|
| 12px | padding superior del encabezado de la tarjeta (`12px 16px 0`); gap entre portada e información en el cuerpo de la tarjeta; padding derecho e inferior del pie (`8px 12px 12px 16px`); radio de la miniatura | Son los valores de `.nov-card__head` y del sketch 039 A. Con 12 las dos tarjetas quedan alineadas en la pila |
| 20px | padding horizontal de la hoja "Quiénes van" | Valor actual de `AttendeesSheet.vue`, que se reusa |
| 2px | aro blanco de las caras superpuestas (`box-shadow: 0 0 0 2px #fff`) y anillo de resaltado del horario en Reservas | Son bordes, no espaciado |
| −8px | superposición de las caras de 28 en la tarjeta y de 40 en la página | Solapamiento, no espaciado. El sketch usaba −6 en la página: **[ajuste]** a −8, igual en los dos lugares |
| 40px | padding superior del cuerpo de la página (`40px 16px 24px`) | Deja lugar a la ficha de fecha que sobresale 24px de la portada. El sketch usaba 36: **[ajuste]** a 40 |

Las medidas de componentes no son espaciado: portada de la página 212, miniatura 80, ficha de fecha 44 y 60, botón atrás 44, caras 28/40/56, panel del admin 368, celda del calendario 96. Todo lo tocable mide al menos 44×44, en la app y en el admin (ver Accesibilidad).

**Otros 12px del sketch que pasan a la escala** (**[ajuste]**, sin excepción):

| Elemento | Sketch | Queda |
|---|---|---|
| Bandas de aviso de la página (cambio o cancelación) | padding 12 16 | padding 16 |
| Pastilla de Aura de la página | padding 6 12 | padding 8 16 |
| Chips de "Otras fechas" | padding 8 12 | padding 8 16 |
| Barra fija de la página | padding 10 16 12 | padding 8 16 16 |
| Fila de la barra en estado `vas` / `espera` / `reservado` | gap 10 | gap 8 |

---

## Typography

### Escala de la fase: 4 tamaños

| Role | Size | Weight | Line Height | Fuente | Dónde |
|------|------|--------|-------------|--------|-------|
| Label | 13px | 400 | 1.35 | Geologica | fecha y lugar de la tarjeta, "en 23 días", "van" junto al número, "Llegá a las 8:45", dirección, etiquetas ("Abierto a toda la comunidad"), estado de cada fecha en "Otras fechas", nombres de la línea de caras, notas bajo el botón |
| Label fuerte | 13px | 700 | 1.35 | Montserrat | texto de los avisos sobre la tarjeta y la página ("Cambió el lugar", "Se canceló este encuentro"); en mayúsculas, mes de las fichas de fecha y "SÁBADO · 21:00 HS" |
| Body | 15px | 400 | 1.5 | Geologica | filas de datos de la página (fecha, lugar), "De qué se trata", "Qué llevar", texto de diálogos y de los avisos del sistema, pastillas "Vas" y "Sos el 5.º en espera" |
| Body numérico | 15px | 700 | 1.2 | Montserrat | número de "132 van" en la tarjeta, día de la ficha de la miniatura, fecha de cada chip de "Otras fechas" |
| Heading | 18px | 700 | 1.2 | Montserrat | título de la tarjeta (2 renglones como máximo), número de la caja "Quiénes van" de la página, título de la hoja |
| Display | 24px | 700 | 1.15 | Montserrat | título de la página del encuentro y día de la ficha grande sobre la portada |

Cambios respecto del sketch 039 A:

- **[ajuste]** título de la tarjeta de 17 a 18;
- **[ajuste]** título de la página de 25 a 24;
- **[ajuste]** número de la caja "Quiénes van" de 20/800 a 18/700;
- **[ajuste]** día de la ficha grande de 25/800 a 24/700;
- **[ajuste]** día de la miniatura de 15/800 a 15/700;
- **[ajuste]** fecha de los chips de "Otras fechas" de 14 a 15;
- **[ajuste]** etiquetas de 11/600 a 13/400, por legibilidad y porque Geologica 600 queda fuera de la escala;
- **[ajuste]** avisos sobre la tarjeta: de Geologica 13/600 a Montserrat 13/700.

### Pesos

**Declarados: 400 y 700.** 400 es el cuerpo en Geologica. 700 es Montserrat en títulos y números. Geologica nunca va en 700, porque ese peso no está cargado y saldría negrita falsa.

**Excepciones, todas de mixins o clases que ya existen:**

| Peso | Elemento | Motivo |
|---|---|---|
| 600 | texto de los botones (`pd-cta`, Geologica 15) | mixin existente |
| 800 | títulos de bloque "PRÓXIMO ENCUENTRO", "QUIÉNES VAN", "DE QUÉ SE TRATA", "QUÉ LLEVAR", "OTRAS FECHAS" (Montserrat 13, mayúsculas, .08em) | mixin existente `mt-block-title`, el mismo de "NOVEDADES" |

### Excepciones de tamaño

| Tamaño | Elemento | Motivo |
|---|---|---|
| 11px Cinzel 700 | kicker "QUIÉNES VAN" de la hoja | mixin existente `pd-kicker-light`, que se reusa sin cambios (no es texto nuevo de esta fase) |
| 13px Montserrat 700, mayúsculas, .08em | "SÁBADO · 21:00 HS" sobre la portada y mes de las fichas de fecha ("DIC") | Es el rol Label fuerte de la escala, solo que en mayúsculas. **[ajuste]** del 12 del sketch en la línea de la portada, y del 8.5 (miniatura) y 11 (portada) del sketch en el mes. La ficha chica pasa a 44 de ancho para que "DIC" entre |

### Escala del admin: 4 tamaños y 2 pesos

El admin no tenía escala propia para esto. Lo nuevo de la fase usa cuatro clases propias en el `<style scoped>` de los componentes de encuentros (`.enc-caption`, `.enc-body`, `.enc-heading`, `.enc-display`). **No se usan** `text-subtitle1` (16), `text-body2` (14) ni `text-caption` (12) de Quasar, porque caen fuera de la escala.

| Rol | Size | Weight | Line Height | Fuente | Dónde |
|---|---|---|---|---|---|
| Caption | 13px | 400 | 1.4 | Geologica | ayudas bajo los campos y las preguntas cortas, resumen de cada paso en el riel, lista de avisos que salen solos, leyenda del calendario, texto de las barras del calendario, errores de validación, fecha corta de la cabecera del panel |
| Caption fuerte | 13px | 700 | 1.4 | Montserrat | número del día y nombres de los días (en mayúsculas) del calendario, número del círculo del riel, rótulo de la frase "NUEVO ENCUENTRO · …" (mayúsculas), encabezados de las tablas de anotados |
| Body | 15px | 400 | 1.5 | Geologica | ayuda de cada pregunta, nombre de cada paso del riel, ayuda de las opciones grandes, celdas de las tablas de anotados, texto del panel |
| Body fuerte | 15px | 700 | 1.3 | Montserrat | paso actual del riel, título de las opciones grandes, título de la cabecera del panel |
| Heading | 18px | 700 | 1.2 | Montserrat | subtítulo "Encuentros" de la pestaña, mes del calendario ("Diciembre 2026"), valor "✦ 1" del Aura por anotarse |
| Heading de frase | 18px | 400 | 1.5 | Geologica | frase resumen del paso a paso; las partes respondidas van en 700 Montserrat del mismo tamaño |
| Display | 24px | 700 | 1.15 | Montserrat | pregunta del paso a paso, contador grande del panel |

**Mapeo desde el sketch 040** (todos **[ajuste]**):

| Elemento | Sketch | Queda |
|---|---|---|
| Pregunta del paso a paso | 22/700 | 24/700 |
| Frase resumen | 17/400 (partes en 600) | 18/400 (partes en 700) |
| Rótulo de la frase | 11 mayúsculas | 13/700 mayúsculas |
| Contador del panel | 26/700 | 24/700 |
| Valor del Aura | 17/700 | 18/700 |
| Número de día del calendario | 12/600 | 13/700 |
| Nombres de los días | 11/700 mayúsculas | 13/700 mayúsculas |
| Texto de las barras | 11 | 13/400, con la barra a 24 de alto |
| Mes del calendario | 16/700 | 18/700 |
| Título de las opciones grandes | 15/600 | 15/700 |
| Ayudas (`text-caption` y `text-body2`) | 12 y 14 | 13 y 15 |
| Subtítulo "Encuentros" (`text-subtitle1`) | 16/500 | 18/700 |

**Excepciones del admin, todas por reuso:**

- el título de página "Comunidad" (`text-h5`), que ya existe y esta fase no toca;
- los controles de Quasar (`q-btn`, `q-input`, `q-select`, `q-tab`, `q-date`, `q-chip`, `q-toggle`, `q-btn-toggle`), que conservan su tipografía de fábrica, igual que en el resto del admin;
- `EncuentroCardPreview`, que replica la tarjeta de la app y usa la escala de la app.

Los números ("132", "30 de 30") usan `font-variant-numeric: tabular-nums`. Las chispas "✦" toman el tamaño del texto que acompañan y son decorativas (`aria-hidden`).

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#f2ede5` (`$brand-cream`, la página de Mi Templo con su relieve) y `#fbf8f3` (`$pd-light-surface`) | Mi Templo debajo de las tarjetas; fondo de la página del encuentro, de su barra fija y de la hoja |
| Secondary (30%) | `#ffffff` con borde `#e5dbcd` (`$pd-light-line`) para tarjeta y cajas; `#f3ede4` para etiquetas, notas y la pastilla de espera; `#8c806f` (`$pd-light-edge`) de borde de los chips tocables; en el admin, `#faf7f2` para el riel de pasos y el encabezado del calendario, y `#2c2318` para la banda de la frase y la cabecera del panel | Superficies |
| Accent (10%) | terracota: `$primary #96593a` y el degradé del botón `$pd-btn-a #a35f3c → $pd-btn-b #7e4529` | Solo en los elementos de la lista de abajo |
| Aura (dorado) | `$pd-gold-ink #7d6520` (texto) sobre `$pd-gold-tint #f6efdc`, chispa `$pd-aura-spark #c9a227` (decorativa) | Solo en los elementos de Aura de la lista de abajo |
| Hecho | `$pd-sage #3f6a47` sobre `$pd-sage-tint #e9f0e6` (5.4:1) | Pastillas "Vas" y "Reservado" |
| Destructive | `$pd-neg-a #b34a4a → $pd-neg-b #8f3434` (botón), `#a8423f` (`$pd-neg-title`) sobre `#f8e9e7` (aviso, 5.1:1) | Solo en: botón "Darme de baja" del diálogo, aviso "Se canceló", "Cancelar esta fecha" del admin y avisos de validación del paso a paso |

**El terracota (accent) se usa solo en:**

1. el botón primario: "Asisto", "Reservar →" y, en el admin, "Publicar encuentro", "Guardar cambios" y "Siguiente";
2. el borde y el texto del botón secundario "Lista de espera" / "Anotarme en la lista de espera" (`pd-cta-secondary-light`);
3. la franja del mes de las fichas de fecha;
4. el kicker y los títulos de bloque (`mt-block-title`);
5. los íconos de las filas de datos (`schedule`, `place`) y el ícono del reloj de arena de la lista de espera;
6. la barra de cupo de la caja "Quiénes van";
7. los links "Cómo llegar", "Ver todos", "Darme de baja", "Salir de la lista", "Ver en Reservas" y "Cambialo en Perfil";
8. el chip de la fecha actual en "Otras fechas" (relleno);
9. el anillo de resaltado del horario al llegar a Reservas desde un reservable;
10. en el admin: la opción elegida del paso a paso, el paso actual del riel, el día elegido del calendario y la barra de "Fecha única" del calendario.

**El dorado se usa solo en** (regla de marca: dorado = Aura):

1. la pastilla "✦ +1 de Aura por anotarte" de la página;
2. la línea "Sumás ✦ 1 de Aura al anotarte" bajo el botón "Asisto" (solo la chispa y el número);
3. las pastillas de Aura de cada cara en la hoja (ya existen);
4. en el admin: el contador "✦ 1" del Aura por anotarse y la columna de Aura del panel.

**Nunca dorado:** la lista de espera, el aviso "Cambió el lugar" y los botones.

- **[ajuste]** El sketch pintaba la pastilla "Sos el 5.º en espera" con el dorado de Aura (`#f6efdc` / `#7d6520`). Pasa a arena: `#f3ede4` de fondo y `$pd-ink-2 #5f584d` de texto (6.0:1), con el reloj de arena en terracota.
- **[ajuste]** El sketch pintaba el aviso "Cambió el lugar" con `#7d6520` (dorado). Pasa a `$pd-kicker-ink #7e4529` sobre `#fff7ea` (7.1:1), con borde inferior `#ecd9b8`.

**Contrastes (WCAG, texto):**

| Par | Ratio | Uso |
|---|---|---|
| `#7e4529` / `#fff7ea` | 7.1 | aviso "Cambió el lugar" |
| `#a8423f` / `#f8e9e7` | 5.1 | aviso "Se canceló" |
| `#5f584d` / `#f3ede4` | 6.0 | pastilla de espera, etiquetas |
| `#3f6a47` / `#e9f0e6` | 5.4 | "Vas", "Reservado" |
| `#7d6520` / `#f6efdc` | 4.9 | pastilla de Aura |
| blanco / `#96593a` | 5.5 | mes de la ficha |
| `#5f584d` / `#ffffff` | 6.9 | fecha y lugar de la tarjeta |
| blanco sobre la portada | ≥ 4.5 si el degradé inferior llega a `rgba(29,26,23,.55)` | "SÁBADO · 21:00 HS". **[ajuste]** el sketch usaba `.35`. Se suma `text-shadow: 0 1px 6px rgba(0,0,0,.6)` |

Ningún texto lleva color con transparencia. Las transparencias quedan solo en fondos, bordes y degradés.

---

## Foco visual por pantalla

1. **Tarjeta de Mi Templo:** la miniatura con la ficha de fecha, y después el botón de la derecha.
2. **Página del encuentro:** la portada con la fecha. Lo segundo es la caja "Quiénes van" con las caras.
3. **Hoja "Quiénes van":** las caras de la grilla.
4. **Calendario del admin:** las barras de los encuentros sobre el mes.
5. **Paso a paso:** la pregunta del paso actual. La frase de arriba confirma lo que se va a publicar.

---

## Pantalla 1 — Tarjeta "Próximo encuentro" en Mi Templo (EVT-06, D-20, D-25)

**Dónde:** en la pila de `MiTemplo.vue`, inmediatamente debajo de Novedades y antes del Registro del día.

**Qué muestra:** el encuentro más cercano que todavía no empezó, entre los convocados a la sede del alumno. Lo resuelve el servidor.

**Cuándo no aparece:**

- sin encuentros próximos;
- cuando la carga falla (Claude's Discretion: no se muestra un error).

### Estructura (variante A)

```
┌ blanco · borde #e5dbcd · radio 16 · sombra 0 6px 18px rgba(150,89,58,.1) ─────────┐
│ [aviso opcional: Cambió el lugar / Se canceló · padding 8 16 · borde inferior]   │
│ PRÓXIMO ENCUENTRO                                    en 23 días  | 3 fechas      │  padding 12 16 0
│ ┌80×80┐  Fiesta de fin de año            (18/700, máx. 2 renglones)              │  padding 8 16 12 · gap 12
│ │DIC  │  Sábado 19 de diciembre · 21:00 (13, #5f584d)                            │
│ │ 19  │  [place] Salón Arenas           (13, 1 renglón con "…")                  │
│ └─────┘                                                                          │
├──────────────────────────────────────────────────────────── borde #f0e8dc ───────┤
│ (●●●) 132 van                                          [ Asisto ]                │  padding 8 12 12 16 · mín. 64
└──────────────────────────────────────────────────────────────────────────────────┘
```

**Encabezado.**

- Kicker con `mt-block-title`.
- A la derecha, uno de dos:
  - la distancia en 13/400 `$info`: "hoy", "mañana", "en N días" (2 a 13) o "en N semanas" (desde 14). Función pura nueva `relativeFutureLabel(date, now)`, hermana de `relativeDaysLabel`;
  - si la fecha es parte de un grupo de 2 o más, en su lugar va la etiqueta "N fechas" con el ícono `date_range`.

**Miniatura (80×80, radio 12).**

- Dentro va `EncuentroCover` con `object-fit: cover`.
- Arriba a la izquierda, a 8 y 8, la ficha de fecha:
  - 44 de ancho mínimo, radio 8, blanco, sombra `0 2px 6px rgba(0,0,0,.25)`;
  - franja del mes: Label fuerte 13/700 en mayúsculas, blanco sobre `#96593a`;
  - día: 15/700 `$pd-ink`.
- **[ajuste]** El sketch usaba 78 de miniatura y la ficha a 6/6 con 34 de ancho y el mes en 8.5.

**Información.**

- Título en Heading, con `-webkit-line-clamp: 2`.
- Línea de fecha: "Sábado 19 de diciembre · 21:00" (día con mayúscula, hora sin cero inicial, como `displayTime`).
- Línea de lugar: ícono `place` de 16 en terracota y el nombre del lugar. Es el nombre de la sede ("Sede Mario Bravo") o la primera parte del lugar escrito.

**Pie.**

- Caras: `MemberAvatar` de 28 superpuestas (−8), con aro de 2px blanco. Cuántas:
  - 3 si no hay cupo;
  - 2 si hay cupo;
  - 0 si quien mira está oculto, si está en lista de espera o si el cupo está lleno y no se anotó (el botón es más ancho).
- Contador (`aria-live="polite"`):
  - sin cupo: "**132** van";
  - con cupo: "**14** de 20 lugares";
  - lleno con espera: segundo renglón "4 en lista de espera";
  - nadie anotado: "Sé el primero".
- Botón o estado, alineado a la derecha.

**Tocar la tarjeta** fuera del botón abre la página (`role="link"`, `tabindex="0"`, Enter abre). El botón no propaga el toque.

### Estados del botón del pie

Los resuelve `encuentroCtaState()` en `encuentro-view.ts`.

| Estado | Condición | Dibujo | Acción |
|---|---|---|---|
| `asisto` | propio, hay lugar, no anotado | `pd-cta` "Asisto", alto mínimo 44, ancho automático | Anota ahí mismo (ver Interacción) |
| `lleno` | propio, cupo lleno, no anotado | `pd-cta` + `pd-cta-secondary-light`, "Lista de espera" | Lo suma a la lista de espera ahí mismo |
| `vas` | anotado | pastilla sage, alto 44, padding 0 16, radio 10: ícono `check_circle` 18 + "Vas" (Body) | Ninguna (la baja es desde la página) |
| `espera` | en lista de espera | pastilla arena (`#f3ede4` / `#5f584d`), ícono `hourglass_top` 18 terracota + "Sos el 5.º en espera" | Ninguna |
| `reservar` | reservable, sin reserva | `pd-cta` "Reservar" + ícono `arrow_forward` 18 | Lleva a Reservas (ver Pantalla 3) |
| `reservado` | reservable, con reserva en ese horario y esa fecha | pastilla sage "Reservado" | Ninguna |
| `cancelado` | encuentro cancelado (solo lo ve quien había puesto "Asisto") | sin botón. Sin opacidad: el título va tachado y el título, la fecha y el lugar pasan a `#6b6459` sólido (5.8:1 sobre blanco). La miniatura lleva `filter: grayscale(1)` (no es texto) | Ninguna |
| `no_habilitado` | no cumple "quién puede anotarse" (por ejemplo, ex alumno en un encuentro "solo alumnos activos") | No pasa en Mi Templo: el servidor no le manda ese encuentro. Ver Pantalla 2 | — |

### Avisos sobre la tarjeta (solo para quien puso "Asisto")

| Aviso | Fondo / texto / borde | Ícono | Texto |
|---|---|---|---|
| Cambio | `#fff7ea` / `#7e4529` / `#ecd9b8` | `edit_location_alt` (lugar) o `schedule` (fecha u hora) | "Cambió el lugar", "Cambió la hora", "Cambió la fecha" o, si cambió más de una cosa, "Cambiaron los datos" **[BORRADOR para los tres últimos]** |
| Cancelación | `#f8e9e7` / `#a8423f` / `#ecc9c5` | `event_busy` | "Se canceló este encuentro" |

- Con "Cambió el lugar", la línea de lugar muestra el anterior tachado (`#6b6459`, 5.8:1) y después el nuevo, si el servidor manda el anterior.
- El aviso de cambio se ve desde el cambio hasta la hora de inicio.
- El cancelado se ve hasta su hora de inicio original. Mientras tanto ocupa el lugar de la tarjeta, si es el más cercano.

### Esqueleto

```
ENCUENTRO_SKELETON_PX = 2 (borde) + 28 (encabezado: 12 + 16) + 100 (cuerpo: 8 + 80 + 12) + 64 (pie) = 194
```

Si la tarjeta lleva aviso se suman 36, pero el esqueleto no lo reserva.

### Interacción "Asisto" desde la tarjeta

1. El botón pasa a `:loading` (spinner blanco, mismo ancho). No es optimista.
2. Si sale bien, el pie pasa a `vas`, el contador suma uno y las caras se recargan. Sale `notify positive`:
   - con Aura: "Vas a {título}. Sumaste {n} de Aura." **[BORRADOR]**
   - sin Aura: "Vas a {título}."
3. "Lista de espera" sale bien: el pie pasa a `espera` y sale `notify info` con "Quedaste en la lista de espera. Te avisamos si se libera un lugar."
4. Para los errores, ver Copywriting → Errores.

---

## Pantalla 2 — Página del encuentro (EVT-02, EVT-03, EVT-05, D-02, D-25)

Ruta `/encuentros/:id`, dentro de `MainLayout`. La barra de abajo sigue visible.

- **Sin encabezado de la app:** la portada llega hasta arriba, respetando `env(safe-area-inset-top)`.
- **En pantallas anchas:** contenido centrado con `max-width: 630px`, el mismo ancho que el encabezado de Mi Templo en escritorio.

### Estructura

```
┌ Portada · alto 212 + safe-area · EncuentroCover a sangre ───────────────────────┐
│ (←)  botón 44×44 a 16/16, rgba(44,35,24,.6), ícono blanco                       │
│                                                                                  │
│ ┌60┐ SÁBADO · 21:00 HS    (13/700 blanco, a 88 de la izquierda y 8 del borde)   │
└─│DIC│────────────────────────────────────────────────────────────────────────────┘
  │19 │  ← ficha a 16 de la izquierda, sobresale 24 abajo
  └───┘
[Aviso de cambio o cancelación, ancho completo, padding 16]
Cuerpo · padding 40 16 24 · fondo #fbf8f3
  Fiesta de fin de año                          (Display 24/700)
  [groups Abierto a toda la comunidad] [date_range 3 fechas] [event_available Reservable]
  (schedule) Sábado 19 de diciembre, 21:00 hs   (Body)
             Llegá a las 20:45                  (Label, solo si hay hora de llegada)
  (place)    Salón Arenas                       (Body)
             Av. Constitución 5800              (Label: dirección o punto de encuentro)
             Cómo llegar                        (link, Label, terracota, mín. 44 de alto)
  ┌ Caja "Quiénes van" · blanco · borde #e5dbcd · radio 16 · padding 16 ─────────┐
  │ QUIÉNES VAN  132  [de 30 lugares]                             Ver todos     │
  │ [barra de cupo 6px, solo con cupo]                                          │
  │ [Cupo completo · 4 en lista de espera]                                      │
  │ (●●●●●●+126)  caras de 40, superpuestas −8                                  │
  │ Vos, Martina y 130 más                                                      │
  └─────────────────────────────────────────────────────────────────────────────┘
  [✦ +1 de Aura por anotarte]                    (margen superior 16)
  DE QUÉ SE TRATA     texto (Body)
  QUÉ LLEVAR          texto (Body, solo si existe)
  OTRAS FECHAS        [chip][chip][chip] scroll horizontal (solo con grupo de 2 o más)
Barra fija · fondo #fbf8f3 · borde superior #e5dbcd · padding 8 16 16 (+ safe-area si no hay barra de abajo)
```

### Detalle de cada bloque

**Portada.**

- Degradé encima: `linear-gradient(180deg, rgba(29,26,23,.35), transparent 35%, transparent 55%, rgba(29,26,23,.55))`.
- Ficha grande: 60 de ancho, radio 12, sombra `0 6px 16px rgba(44,35,24,.25)`. Mes en Label fuerte 13/700 en mayúsculas, blanco sobre `#96593a` (padding 4 0). Día en Display 24/700.
- Botón atrás: `aria-label="Volver"`. Hace `router.back()`, o va a Mi Templo si no hay historia (llegada desde un aviso).
- **[ajuste]** El sketch usaba 40×40 a 12/12 para el botón.

**Etiquetas.**

- Pastillas: alto 24, padding 0 8, radio 999, fondo `#f3ede4`, texto Label `#5a5347`, ícono 16. Gap 8.
- Siempre va la de a quién está abierto:
  - "Abierto a toda la comunidad" (`who = todos`);
  - "Solo alumnos activos" (`who = activos`);
  - en un reservable: "Con tu plan o con un pase".
- Si es parte de un grupo, va "N fechas".
- **[ajuste]** "Todos los sábados" del sketch queda obsoleto por D-29.

**Filas.**

- Ícono 20 terracota, gap 16, padding 8 0.
- "Cómo llegar" abre el mapa del sistema con la dirección escrita (`https://www.google.com/maps/search/?api=1&query=…`). Con Capacitor se abre afuera con `Browser.open` o `window.open`, el mismo patrón que los links externos de hoy.
- Si no hay dirección ni sede, el link no se muestra.

**Caja "Quiénes van".**

- Título con `mt-block-title`, número en Heading 18/700, "de N lugares" en Label `$info`.
- Barra de cupo: 6 de alto, radio 3, riel `#ece3d6`, relleno `#96593a`. Solo si hay cupo.
- Caras: hasta 6, y después la burbuja "+N" (40×40, `#e9e1d5`, Label fuerte `#5f584d`).
- Línea de nombres:
  - "Vos, Martina y 130 más";
  - "Martina, Lucas y 130 más";
  - con 1 o 2 anotados: "Martina" o "Martina y Lucas".
- Tocar las caras o "Ver todos" abre la hoja (Pantalla 3).
- Quien mira está oculto: no hay caras ni "Ver todos". En su lugar va la nota de la hoja (`#f3ede4`, ícono `visibility_off`): "Estás oculto en las listas, por eso ves solo el número. Cambialo en Perfil". "Cambialo en Perfil" es un link que lleva a Perfil → Ágora, como `goToProfile` de hoy.
- Nadie anotado: "Todavía no se anotó nadie. Sé el primero." **[BORRADOR]**

**Aura.**

- Pastilla: padding 8 16, radio 999, `#f6efdc` / `#7d6520`, Label con la chispa `#c9a227`.
- Texto antes de anotarse: "+{n} de Aura por anotarte". Después: "Sumaste {n} de Aura por anotarte" **[BORRADOR]**.
- No se muestra si el Aura del encuentro es 0 ni en un reservable (D-18).

**Otras fechas (D-29).**

- Chips: alto mínimo 48, padding 8 16, radio 10, borde 1px `#8c806f`, blanco. Fecha en Body numérico ("sáb 5 dic") y estado en Label debajo.
- Estados de cada chip, desde quien mira:
  - "Esta" (la actual; chip relleno `#96593a` con texto blanco);
  - "Vas";
  - "En espera";
  - "Lleno";
  - "Se canceló" (tachado, `#6b6459`, 5.8:1 sobre blanco);
  - "Sin anotarte".
- Tocar otra fecha hace `router.replace` a `/encuentros/{idDeEsaFecha}`.
- Solo se listan fechas que todavía no empezaron.

### Barra fija: estados

Usa el mismo `encuentroCtaState()` que la tarjeta.

| Estado | Contenido |
|---|---|
| `asisto` | `pd-cta` de ancho completo "Asisto". Debajo, Label centrado: "Sumás ✦ {n} de Aura al anotarte" (sin la línea si el Aura es 0) |
| `lleno` | `pd-cta` + secundario, de ancho completo: "Anotarme en la lista de espera". Debajo: "Si alguien se baja, entra el primero de la lista y le avisamos." |
| `vas` | Fila con gap 8: pastilla sage de alto 48 que ocupa el resto ("✓ Vas") + link "Darme de baja" a la derecha (mín. 44 de alto) |
| `espera` | Fila: pastilla arena "En lista de espera · sos el {n}.º" + link "Salir de la lista" |
| `reservar` | `pd-cta` "Reservar →". Debajo: "Te lleva a Reservas, con el horario ya ubicado." |
| `reservado` | Fila: pastilla sage "Reservado" + link "Ver en Reservas" |
| `cancelado` | Solo texto Label centrado, padding 8 0: "Este encuentro se canceló." |
| `empezado` | Solo texto: "Este encuentro ya empezó." **[BORRADOR]** |
| `no_habilitado` | Solo texto: "Este encuentro es solo para alumnos activos." **[BORRADOR]** |

**Darse de baja** (D-17, se permite hasta la hora de inicio): abre `confirmDialog` con `destructive: true` (ver Copywriting).

- Al confirmar, la barra vuelve a `asisto` (o a `lleno`, si entró alguien de la lista) y sale `notify info`:
  - con Aura: "Te diste de baja. Se retiró {n} de Aura.";
  - sin Aura: "Te diste de baja.".
- Salir de la lista de espera usa el diálogo de lista de espera y termina con "Saliste de la lista de espera.".

### Estados de la página

| Estado | Dibujo |
|---|---|
| Cargando | Portada `q-skeleton` rect de 212; título `q-skeleton` text 70 %; 2 filas text; caja con 6 círculos de 40. La barra muestra un `q-skeleton` de 48 de alto |
| Error de red o 5xx | Debajo de la portada vacía (`#7d5d42`, la del dibujo por defecto): ícono `cloud_off` 32 `$info`, "No pudimos cargar el encuentro." y botón secundario "Reintentar" |
| No existe o no tiene acceso (404) | "Este encuentro ya no está disponible." y botón primario "Ir a Mi Templo" **[BORRADOR]** |

### Avisos en la página (solo para quien puso "Asisto")

Banda de ancho completo debajo de la portada, con los mismos colores que en la tarjeta. Ícono 20 y dos renglones:

- cambio: "**Cambió el lugar**", y debajo "Ahora es en {lugar}.". Con otros cambios: "**Cambió la hora**" con "Ahora empieza a las {hora}." o "**Cambió la fecha**" con "Ahora es el {fecha larga}." **[BORRADOR para hora y fecha]**;
- cancelación: "**Este encuentro se canceló**", y debajo "Te avisamos porque habías puesto "Asisto".".

---

## Pantalla 3 — Hoja "Quiénes van" y salto a Reservas (EVT-03, EVT-04)

### Hoja (generalización de `AttendeesSheet.vue`)

Tamaño, agarradera, grilla de 4 columnas con caras de 56, nombre y pastilla de Aura: todo igual que hoy. Cambia lo siguiente:

| Parte | Con `source.kind = 'encuentro'` |
|---|---|
| Kicker | "QUIÉNES VAN" (igual) |
| Título | título del encuentro (Heading 18/700) |
| Subtítulo | sin cupo: "132 van · sábado 19 de diciembre"; con cupo: "30 de 30 lugares · 4 en lista de espera" |
| Oculto | "Estás oculto en las listas, por eso ves solo el número: van {n}." + "Cambialo en Perfil" |
| Sin plan vigente (encuentro abierto a toda la comunidad, mira un ex alumno) | "Van {n}. La lista con nombres la ven los alumnos con plan vigente." (misma regla de hoy) |
| Nadie anotado | "Todavía no se anotó nadie" (Heading) + "Tocá "Asisto" y sé el primero." (Body) **[BORRADOR]** |
| Ocultos de otros | celda final "+N" con "más", como hoy (`hiddenCount`) |
| Aviso de primera vez y "Ocultarme" | iguales y con el mismo indicador `noticeSeen` (218 D-01: un solo "Aparecer en quiénes van" para sesiones y encuentros) |
| Pie | `asisto` → "Asisto"; `lleno` → "Anotarme en la lista de espera"; `reservar` → "Reservar →"; el resto → "Cerrar" (secundario). Las acciones son las mismas que en la barra de la página, y después de una acción la hoja se cierra |
| Reservable | La hoja de un reservable es la de su horario y su fecha, que ya existe (`source.kind = 'slot'`). El encuentro no arma una lista propia (D-07) |

### Salto a Reservas (reservable, D-07, D-28)

- "Reservar →" navega a `/reservas?fecha=YYYY-MM-DD&horario={scheduleId}`. `ReservasPage.vue` hoy no lee la query, así que se suma:
  1. elige la sede del horario, la semana y el día de esa fecha;
  2. hace scroll hasta la card de ese horario;
  3. la resalta con un anillo de 2px `#96593a` (`box-shadow: 0 0 0 2px`) durante 2 s, que se apaga con un fundido de 300 ms (sin animación con `prefers-reduced-motion`).
- No reserva solo: el alumno toca "Reservar" en la card de siempre, y valen el pase, el cupo, la lista de espera y los errores de Reservas.
- Después de leer la query, la página la limpia con `router.replace` para que volver a entrar no repita el salto.
- "Ver en Reservas" (estado `reservado`) usa el mismo salto.

---

## Pantalla 4 — Admin: Gerencia → Comunidad → Encuentros (calendario, D-24)

Pestaña nueva en `ComunidadPage.vue`, después de "Regalos de Aura": `label="Encuentros"`, ícono `celebration`.

### Estructura

```
Encuentros                                                         [+ NUEVO ENCUENTRO]
Tocá un día para crear un encuentro ahí. Tocá uno existente para ver sus anotados o cancelar esa fecha.
┌ Calendario (flex 1) ─────────────────────────────────────┐  ┌ Panel 368 ────────────────┐
│ Diciembre 2026                                  ‹   ›    │  │ (cabecera #2c2318)        │
│ LUN  MAR  MIÉ  JUE  VIE  SÁB  DOM                         │  │ …                         │
│ celdas de 96 de alto mín. · número del día 13/700 Montserrat · barras de encuentro      │
└──────────────────────────────────────────────────────────┘  └───────────────────────────┘
Leyenda: ■ Una fecha  ■ Varias fechas  ■ Reservable  ▭ Cancelada
```

- **Subtítulo** "Encuentros" (Heading 18/700) y ayuda (Caption 13/400, `#6b6459`). Mes del calendario en Heading 18/700; nombres de los días en Caption fuerte 13/700 en mayúsculas. El botón "Nuevo encuentro" (`q-btn color="primary" icon="add"`) solo lo ven `owner` y `admin`.
- **Grilla de 7 columnas**, de lunes a domingo, con domingo incluido.
  - Celdas: padding 4, borde `#efe8dc`.
  - Días de otro mes: `#f7f3ec`, sin acción.
  - Hoy: el número lleva " hoy" en terracota.
  - Días pasados: no se tocan para crear, pero sus encuentros sí abren el panel.
- **Barras de encuentro:** alto 24, radio 4, Caption 13/400 blanco, con "{hora} {título}" truncado con "…", más el contador en `<small>` (".85" de opacidad del contenedor, no del texto: el contador va en `#f2ede5`).
  - Fecha única: `#96593a`.
  - Fecha de un grupo de varias: `#7d5d42`. **[ajuste]** era "Periódico".
  - Reservable: `#5f584d`.
  - Cancelada: `#e7dfd3`, texto `#5f584d` tachado (5.3:1). **[ajuste]** el sketch usaba `#8a8472`, que no llega a 4.5.
  - El contador dice "132 van", "30/30 +4" (lleno, con 4 en espera) o "14/20".
- **Navegación de mes:** `q-btn flat round` con `chevron_left` (`aria-label="Mes anterior"`) y `chevron_right` (`aria-label="Mes siguiente"`), 44×44. **[ajuste]** el sketch usaba 32. Arranca en el mes actual.
- **Ancho:** debajo de 1024 px el panel baja debajo del calendario, a ancho completo.

### Panel lateral

| Situación | Contenido |
|---|---|
| Nada elegido | Cabecera "Encuentros" y el texto "Elegí un encuentro del calendario para ver sus anotados." **[BORRADOR]**. Si hay encuentros en los próximos 30 días, debajo va la lista de los 5 más cercanos (título, fecha y contador), y cada uno abre su panel |
| Encuentro elegido | Cabecera `#2c2318`: ícono `event` + título + fecha corta (en `#c9bba6`). Cuerpo: contador grande (Display 24/700), "Esta fecha tiene sus propios anotados.", y acciones `q-btn flat no-caps` en columna: "Ver anotados" (`groups`), "Editar esta fecha" (`edit`), "Sumar fechas" (`add`, solo si el grupo tiene menos de 6), "Cancelar esta fecha" (`event_busy`, color negative). Debajo: "Al cancelar se avisa a quienes pusieron "Asisto"." (Caption 13/400). En un reservable, "Ver anotados" muestra las reservas de ese horario en esa fecha |
| Fecha cancelada | Cabecera igual, con la etiqueta "Cancelada". Solo "Ver anotados". Sin "Deshacer" (ver Decisiones de Claude) |
| Rol `admin_sede` | Las mismas vistas, sin "Nuevo encuentro", "Editar", "Sumar fechas" ni "Cancelar". En su lugar va el texto "Solo gerencia crea y edita encuentros." |

**Tocar un día vacío** (hoy o después) con rol `owner` o `admin` abre el paso a paso con esa fecha ya tildada (D-24). "Nuevo encuentro" lo abre sin fecha.

**Estados de la pestaña:**

- cargando: `q-skeleton` del tamaño del calendario;
- error: `q-banner` negative con "No pudimos cargar los encuentros." y "Reintentar";
- sin encuentros en el mes: el calendario vacío, con la ayuda de arriba como guía. No hay un estado vacío aparte.

---

## Pantalla 5 — Admin: paso a paso para crear (EVT-01, EVT-04, D-24, D-27, D-28, D-29)

Reemplaza al calendario dentro de la pestaña: no es un diálogo. "Salir" vuelve al calendario y, si hubo cambios, pide confirmación.

### Estructura (del sketch 040 B)

```
┌ blanco · borde #d9cfc1 · radio 12 · alto mín. 610 ───────────────────────────────────────┐
│ Riel 212 #faf7f2      │ Frase (#2c2318, padding 16 24)                                    │
│ ① Qué                 │ NUEVO ENCUENTRO · SE VA ARMANDO MIENTRAS RESPONDÉS (13/700, #c9bba6)│
│   Fiesta de fin…      │ Fiesta de fin de año, el sábado 19 de diciembre a las 21:00, …   │
│ ② Cómo se anotan      ├───────────────────────────────────────────────────────────────────┤
│ ③ Cuándo              │ Pregunta (Display 24/700) + ayuda (Body 15/400 #5f584d)           │
│ ④ Dónde               │ Opciones grandes / campos (padding 24, ancho máx. 760)            │
│ ⑤ Para quiénes        │                                                                   │
│ ⑥ Portada             │                                                                   │
│ ⑦ Avisos y publicar   ├───────────────────────────────────────────────────────────────────┤
│                       │ SALIR                                     ATRÁS   [SIGUIENTE]     │
└───────────────────────┴───────────────────────────────────────────────────────────────────┘
```

**Riel.**

- Cada paso es un botón de alto mínimo 48: número en un círculo de 26 (Caption fuerte 13/700), nombre del paso en Body 15/400 (el actual en Body fuerte 15/700) y el resumen debajo (Caption 13/400).
- Hecho: círculo en `positive` del admin (`#3b7249`, su token de éxito, el mismo `$positive` que la app) con "✓". El admin no usa los tokens `$pd-*` de la app, por eso no se usa `$pd-sage`.
- Actual: fondo `rgba(150,89,58,.1)`, filete izquierdo de 3px `#96593a` y círculo terracota.
- Se puede saltar a cualquier paso ya visitado.

**Frase.** Heading de frase 18/400, `#f0e6d6`. Las partes respondidas van en `#f0d2b4` con subrayado punteado y llevan a su paso. Lo que falta va en `#ff9b94` ("falta la fecha"). Plantillas en Copywriting.

**Opciones grandes.**

- `button.tile`: padding 16, borde 1.5px `#d9cfc1`, radio 12, ícono 26 terracota, título en Body fuerte 15/700 y ayuda en Caption 13/400.
- Elegida: borde y anillo interno `#96593a`, fondo `rgba(150,89,58,.07)`.
- **[ajuste]** el sketch usaba padding 14.

**Campos:** Quasar `dense outlined`, como el editor de Novedades.

**Navegación:**

- "Salir" (flat), "Atrás" (flat, desde el paso 2), "Siguiente" (primary) y, en el paso 7, "Publicar encuentro" (primary, `:loading`). En modo edición el último botón es "Guardar cambios".
- "Siguiente" no se bloquea: si falta algo, deja pasar y el paso queda marcado con un círculo `#b34a4a` y "!".
- "Publicar encuentro" se deshabilita mientras falte un dato obligatorio. Debajo se listan los que faltan, en Caption 13/400 color negative.

### Orden de los pasos

**[ajuste]** El sketch tenía "Cómo se anotan" en el quinto lugar. Pasa al segundo porque D-28 hace que elegir Reservable limite las fechas y el lugar. Si va antes, el paso de fechas ya muestra solo los días posibles y nunca hay que borrar fechas.

| # | Paso (riel) | Pregunta | Contenido |
|---|---|---|---|
| 1 | Qué | ¿Cómo se llama y de qué se trata? | "Nombre del encuentro" (obligatorio, máx. 80, `counter`, placeholder "Ej: Fiesta de fin de año"); "De qué se trata" (textarea de 3 filas, obligatorio, máx. 600, "Lo lee el alumno en la página del encuentro"); "Qué llevar (opcional)" (máx. 200, placeholder "Ej: agua, zapatillas con agarre y abrigo liviano") |
| 2 | Cómo se anotan | ¿Cómo se anotan? | Opciones: **Con "Asisto"** (`front_hand`, "Un toque. Sirve para saber quién quiere venir y que los demás lo vean.") o **Reservable** (`event_available`, "Se anota desde Reservas, con plan o pase. Asistencia y Aura como una clase."). Ver los dos casos abajo |
| 3 | Cuándo | ¿Cuándo es? | Ayuda: "Elegí una o más fechas, cualquier día de la semana." En un reservable: "Solo los {viernes}, el día del horario elegido." Ver "Selector de fechas" |
| 4 | Dónde | ¿Dónde es? | Opciones **En una sede** (`store`) o **En otro lugar** (`park`, "Lo escribís a mano: una playa, un salón, una plaza."). Con sede: `q-select` "Sede". Con otro lugar: "Lugar, como lo va a leer el alumno" (obligatorio, máx. 80, "Ej: Playa Varese"), "Dirección o punto de encuentro (opcional)" (máx. 120, "Ej: bajada de Alem, junto al parador") y la ayuda "Un lugar escrito no crea una sede." En un reservable, las dos opciones se ven deshabilitadas (opacidad .45) con "Es reservable: el lugar es la sede del horario elegido." |
| 5 | Para quiénes | ¿A quiénes convocás? | Ayuda: "Lo ven y se anotan los alumnos de las sedes que marques." `NovedadSedesSelector` (obligatorio: al menos una sede, "Elegí al menos una sede."). Separador. "Quién puede anotarse": `q-btn-toggle` con "Solo alumnos activos" (por defecto, D-10) y "Toda la comunidad". La ayuda cambia: "Alumnos con plan vigente." o "También ex alumnos e invitados con cuenta." |
| 6 | Portada | ¿Qué portada lleva? | Ver "Portada" |
| 7 | Avisos y publicar | Avisos y publicar | Ayuda: "Revisá la frase de arriba: es lo que vas a publicar." `q-toggle` "Avisar al publicar" (prendido por defecto) con "Notificación a los alumnos de las sedes convocadas.". Separador. "Avisos que salen solos" (lista de abajo). Separador. "Así se ve en Mi Templo" con `EncuentroCardPreview` (358 de ancho) |

### Paso 2 en detalle

**Con "Asisto":**

- `q-toggle` "Tiene cupo". Apagado: "Sin cupo: se anota quien quiera.". Prendido: campo "Lugares" (número de 1 a 999, ancho 120) y la ayuda "Cuando se llena, los siguientes quedan en lista de espera y entran solos si alguien se baja."
- Separador. "Aura por anotarse": contador `−` / "✦ {n}" / `+`.
  - Botones de 44×44, con `aria-label="Restar un punto de Aura"` y `aria-label="Sumar un punto de Aura"`. **[ajuste]** el sketch usaba 36×40. El valor va en Heading 18/700 `#7d6520`, con `aria-live="polite"`.
  - Rango de 0 a 5, empieza en 1 (D-27).
  - Ayuda con n > 0: "Se suma al tocar "Asisto" y se retira si se da de baja. No se toma asistencia.". Con 0: "Este encuentro no da Aura."

**Reservable:**

- `q-select` "Horario de Reservas" (obligatorio, con filtro escribiendo). Opciones: "{Actividad} · {Sede} · {día} {hora} · cupo {n}", agrupadas por día de lunes a sábado.
- Nota (`#e9e2d6`): "El botón del alumno dice "Reservar" y lo lleva a Reservas. Pide plan o pase, y el cupo, la lista de espera, la asistencia y el Aura son los de ese horario. "Quiénes van" sale de las reservas."
- No hay cupo ni Aura.
- Si el paso a paso se abrió desde un día del calendario: el selector muestra primero los horarios de ese día de la semana.
  - Si se elige un horario de otro día, la fecha que venía del calendario se quita y aparece la nota "Quitamos el {domingo 6}: no cae {viernes}, el día del horario." **[BORRADOR]**
  - Si la fecha era domingo, la nota (roja, `#f8e9e7` / `#a8423f`) dice "Reservas no abre los domingos. Elegí otro día o hacelo con "Asisto"."

### Selector de fechas (D-29)

- **Campo** `outlined` "Fechas" (obligatorio). Muestra las fechas elegidas como `q-chip` removibles ("sáb 19 dic", con ícono `close`), ordenadas, y a la derecha un `q-btn flat round icon="event"` de 44×44 con `aria-label="Elegir fechas"`.
- **Al tocar el campo o el botón** se abre un `q-popup-proxy` con `q-date`:
  - `multiple`, `minimal`, `first-day-of-week="1"`, `color="primary"`;
  - `options`: desde hoy en adelante; en un reservable, solo el día de la semana del horario;
  - con 6 fechas elegidas, solo se pueden destildar las ya elegidas.
- **Debajo, en Caption 13/400:**
  - con 1 fecha: "Cae {sábado 19 de diciembre}." y, si es domingo, "Los encuentros pueden ser en domingo.";
  - con 2 o más: "{3} fechas: {sáb 5 dic · sáb 12 dic · sáb 19 dic}. Cada fecha es un encuentro aparte: tiene sus anotados y se cancela sola.";
  - con 6: "Llegaste al tope de 6 fechas. Más que eso es una actividad de Horarios." **[BORRADOR]**
- **Debajo del selector**, en una fila:
  - "Empieza" (`type="time"`, obligatorio, ancho 120). En un reservable es de solo lectura con la hora del horario;
  - "Llegá a las (opcional)" (`type="time"`, ancho 160). Tiene que ser anterior a "Empieza"; si no: "La hora de llegada tiene que ser antes de la de inicio." No aparece en un reservable.
- La hora es la misma para todas las fechas del grupo. Para cambiar una sola está "Editar esta fecha".

### Portada (D-23)

- **Dos opciones grandes:**
  - **Un dibujo de la casa** (`palette`): abre debajo una fila de 4 miniaturas de 160×88, radio 8, con borde de elegida igual a las opciones grandes:
    - "Luces" (la fiesta del sketch);
    - "Sierra";
    - "Playa";
    - "Templo" (`#2c2318` con el logo al 12 %, como la card de hoy).
  - **Una foto** (`photo_camera`): botón "Subir foto" (`q-btn outline icon="upload"`, `:loading`), `accept="image/png,image/jpeg,image/webp"`, hasta 5 MB. Con foto: miniatura y "Cambiar foto" / "Quitar foto" (flat).
- **Ayuda:** "Se recorta al centro. Usá una foto horizontal, de 1200×640 o más." **[BORRADOR]**
- **A la derecha** (o debajo, en ventanas angostas): la vista previa de la portada de la página (358×212, con la ficha de fecha y "SÁBADO · 21:00 HS") y la de la tarjeta.
- **Por defecto** queda elegido el dibujo "Luces", así el paso nunca queda vacío (ver Decisiones de Claude).
- **Errores de subida:**
  - "La foto pesa más de 5 MB. Elegí una más liviana.";
  - "No pudimos subir la foto. Probá de nuevo.".

### Avisos que salen solos (paso 7, D-21, D-27)

Lista `ul` sin viñetas, Caption 13/400 `#5f584d`, ícono 16. Prendido: `check_circle` en `positive` (`#3b7249`). Apagado: `remove_circle_outline` `#a89f92`.

1. "Al publicar, a los alumnos de las sedes convocadas" + con varias fechas: " (un solo aviso para todas las fechas)". Sigue al interruptor.
2. Propio: "El día anterior, a quienes pusieron "Asisto"". Reservable (apagado): "Recordatorio: lo manda Reservas, no se duplica".
3. "Si cambia la fecha, la hora o el lugar, o si se cancela: a quienes se anotaron a esa fecha".
4. Propio: "Último llamado unos días antes, a los convocados que no se anotaron" + con varias fechas: " (por fecha, solo si tiene pocos anotados)". Reservable: apagado.
5. Solo con cupo y propio: ""Conseguiste lugar" a quien sale de la lista de espera".

### Publicar encuentro

- Sale bien: vuelve al calendario, en el mes de la primera fecha. Las barras nuevas se ven ahí y sale `notify positive`:
  - "Publicado: ya está en el calendario." (1 fecha);
  - "Publicado: {n} fechas en el calendario."
- Error: `notify negative` "No pudimos publicar el encuentro: {detalle}." El paso a paso queda abierto con todo cargado.

### Editar esta fecha y sumar fechas

- **"Editar esta fecha"** abre el mismo paso a paso con esa sola fecha. Todos los pasos están hechos y se puede saltar entre ellos. El botón final es "Guardar cambios".
- **Se edita solo esa fecha** (D-29).
- **Queda de solo lectura,** con la ayuda "No se puede cambiar después de publicar.":
  - el paso 2 completo (modo, horario, Aura);
  - "Quién puede anotarse".
- **Cupo:** no se puede bajar por debajo de los anotados ("Ya hay {n} anotados: el cupo no puede ser menor.").
- **Sedes:** solo se pueden sumar.
- **En el paso 7,** en vez de "Avisar al publicar" va: "Si cambiás la fecha, la hora o el lugar, avisamos a los {n} anotados de esta fecha." **[BORRADOR]**
- **"Sumar fechas"** abre un `q-popup-proxy` con el mismo `q-date`:
  - no deja elegir las fechas ya cargadas;
  - el tope es 6 en total;
  - se confirma con "Sumar {n} fecha(s)";
  - las fechas nuevas copian los datos de la fecha elegida;
  - no se manda aviso de publicación (ver Decisiones de Claude).

---

## Pantalla 6 — Admin: anotados de una fecha

`q-dialog`, `q-card` de 560 de ancho.

- **Título:** el nombre del encuentro y la fecha.
- **Ayuda:** "Gerencia ve a todos los anotados, también a los que están ocultos para sus compañeros."
- **Tabla "Anotados ({n})":** columnas Nombre (nombre y apellido completos, con `visibility_off` 16 `#8a8472` y tooltip "Oculto para sus compañeros" si corresponde), Sede y Se anotó (fecha corta). Orden: por hora de anotación.
- **Tabla "Lista de espera ({n})":** solo si hay. Columnas Nombre, Sede y Puesto ("1.º").
- **Vacío:** "Todavía no se anotó nadie." **[BORRADOR]**
- **Reservable:** las mismas columnas, a partir de las reservas de ese horario y esa fecha.
- **Acción:** "Cerrar" (flat).

---

## Copywriting Contract

Todos van en `encuentros-copy.ts` (app y admin) o en las plantillas de avisos de la API. Origen: **S** = sketch elegido o D-25; **E** = texto que ya existe; **B** = [BORRADOR], nuevo.

### App: lo principal

| Element | Copy | Origen |
|---------|------|---|
| Primary CTA | "Asisto" | S (D-12, D-25) |
| CTA con cupo lleno | "Lista de espera" (tarjeta) / "Anotarme en la lista de espera" (página y hoja) | S |
| CTA reservable | "Reservar →" (`arrow_forward` como ícono, no como carácter) | S |
| Anotado | "Vas" | S |
| En espera | tarjeta: "Sos el {n}.º en espera"; página: "En lista de espera · sos el {n}.º" | S |
| Reservado | "Reservado" / link "Ver en Reservas" | S |
| Kicker | "Próximo encuentro" (se muestra en mayúsculas por CSS) | S (D-25) |
| Datos de la página | "Llegá a las {hora}", "Cómo llegar", "De qué se trata", "Qué llevar", "Otras fechas", "Quiénes van", "Ver todos" | S (D-25) |
| A quién está abierto | "Abierto a toda la comunidad" / "Solo alumnos activos" / "Con tu plan o con un pase" | S |
| Contador | "{n} van" / "{n} de {cupo} lugares" / "{n} en lista de espera" / "Cupo completo · {n} en lista de espera" / "Sé el primero" | S |
| Nota bajo "Asisto" | "Sumás ✦ {n} de Aura al anotarte" | S |
| Nota bajo lista de espera | "Si alguien se baja, entra el primero de la lista y le avisamos." | S |
| Nota bajo "Reservar →" | "Te lleva a Reservas, con el horario ya ubicado." | S |
| Pastilla de Aura | "+{n} de Aura por anotarte" → ya anotado: "Sumaste {n} de Aura por anotarte" | S / B |
| Varias fechas | etiqueta "{n} fechas"; estados de chip: "Esta", "Vas", "En espera", "Lleno", "Se canceló", "Sin anotarte" | S / B ("En espera", "Lleno", "Se canceló") |
| Anotado con éxito | "Vas a {título}. Sumaste {n} de Aura." / "Vas a {título}." | B / S |
| En la lista de espera | "Quedaste en la lista de espera. Te avisamos si se libera un lugar." | S |
| Baja hecha | "Te diste de baja. Se retiró {n} de Aura." / "Te diste de baja." / "Saliste de la lista de espera." | S |

### App: estados vacíos

| Element | Copy | Origen |
|---------|------|---|
| Empty state heading | "Todavía no se anotó nadie" | B |
| Empty state body | "Tocá "Asisto" y sé el primero." (hoja) / "Todavía no se anotó nadie. Sé el primero." (caja de la página) | B |
| Sin encuentros próximos | La tarjeta no se muestra: no hay texto | Claude's Discretion del CONTEXT |
| Oculto | "Estás oculto en las listas, por eso ves solo el número." + "Cambialo en Perfil" (página) / "…: van {n}." (hoja) | S / E |
| Sin plan vigente | "Van {n}. La lista con nombres la ven los alumnos con plan vigente." | E (adaptado) |

### App: errores (problema + qué hacer)

| Caso | Copy | Origen |
|---|---|---|
| Error state (red al cargar la página) | "No pudimos cargar el encuentro." + "Reintentar" | B (patrón de E) |
| Ya no existe o sin acceso | "Este encuentro ya no está disponible." + "Ir a Mi Templo" | B |
| Falla al anotarse | "No pudimos anotarte. Probá de nuevo." | B |
| Se llenó justo | "Se llenó justo. Podés anotarte en la lista de espera." (la barra pasa a `lleno`) | B |
| No le corresponde | "Este encuentro es solo para alumnos activos." | B |
| Baja fuera de hora | "El encuentro ya empezó: no podés darte de baja." | B |
| Falla al darse de baja | "No pudimos darte de baja. Probá de nuevo." | B |
| Error en la hoja | "No pudimos cargar quiénes van." + "Reintentar" | E |

### App: confirmaciones destructivas

Con `confirmDialog`, `destructive: true`, `persistent`.

| Acción | Título | Mensaje | OK / Cancelar |
|---|---|---|---|
| Darme de baja (Aura 1) | "¿Te das de baja?" | "Tu lugar queda libre y se retira el punto de Aura que sumaste por anotarte. Si volvés a anotarte, lo recuperás." | "Darme de baja" / "Sigo yendo" |
| Darme de baja (Aura > 1) | "¿Te das de baja?" | "Tu lugar queda libre y se retiran los {n} puntos de Aura que sumaste por anotarte. Si volvés a anotarte, los recuperás." | "Darme de baja" / "Sigo yendo" |
| Darme de baja (Aura 0) | "¿Te das de baja?" | "Tu lugar queda libre." | "Darme de baja" / "Sigo yendo" |
| Salir de la lista de espera | "¿Salís de la lista de espera?" | "Perdés tu lugar en la fila." | "Salir de la lista" / "Me quedo" |

Todas salen del sketch, menos la variante plural, que es **[BORRADOR]**. El kicker del sketch con el título del encuentro no va: `ConfirmDialog` no tiene kicker.

### App: avisos sobre la tarjeta y la página

| Aviso | Tarjeta | Página | Origen |
|---|---|---|---|
| Cambió el lugar | "Cambió el lugar" | "Cambió el lugar" / "Ahora es en {lugar}." | S |
| Cambió la hora | "Cambió la hora" | "Cambió la hora" / "Ahora empieza a las {hora}." | B |
| Cambió la fecha | "Cambió la fecha" | "Cambió la fecha" / "Ahora es el {fecha larga}." | B |
| Más de un cambio | "Cambiaron los datos" | "Cambiaron los datos" / "Revisá la fecha, la hora y el lugar." | B |
| Se canceló | "Se canceló este encuentro" | "Este encuentro se canceló" / "Te avisamos porque habías puesto "Asisto"." | S |

### Avisos push y de la bandeja (D-21)

Todos **[BORRADOR]**. Mismo texto en `title` / `titleFemale` y `body` / `bodyFemale` (son neutros). Destino: `/encuentros/{id}`.

| Aviso | Título | Cuerpo |
|---|---|---|
| Al publicar (1 fecha) | "Nuevo encuentro: {título}" | "{Sábado 19 de diciembre}, {21:00} · {lugar}. Mirá quiénes van." |
| Al publicar (grupo) | "Nuevo encuentro: {título}" | "{n} fechas desde el {sáb 5 de diciembre} · {lugar}. Anotate en las que puedas." |
| Recordatorio del día anterior | "Mañana: {título}" | "{21:00} en {lugar}." + si hay hora de llegada: " Llegá a las {20:45}." |
| Cambio | "Cambió {el lugar \| la hora \| la fecha}: {título}" | "Ahora es en {lugar}." / "Ahora empieza a las {hora}." / "Ahora es el {fecha larga}." |
| Cancelación | "Se canceló: {título}" | "El encuentro del {sábado 19 de diciembre} no se hace." |
| Último llamado | "{título}, el {sábado 19}" | "Ya van {n}. ¿Te sumás?" (con 0 anotados: "Todavía hay lugar. ¿Te sumás?") |
| Conseguiste lugar | "¡Conseguiste lugar!" | "Se liberó un lugar en {título} del {sábado 19}. Ya tenés tu lugar." |

**Aura en el detalle de Aura** (texto `label` del movimiento, **[BORRADOR]**): "Pusiste "Asisto": {título}" (+n) y "Te diste de baja: {título}" (−n, con el estilo de los montos negativos que ya existe).

### Admin

| Element | Copy |
|---|---|
| Pestaña / título | "Encuentros" |
| Primary CTA | "Nuevo encuentro" (abre) y "Publicar encuentro" (cierra el alta); en edición, "Guardar cambios" |
| Navegación del paso a paso | "Salir" / "Atrás" / "Siguiente" |
| Ayuda del calendario | "Tocá un día para crear un encuentro ahí. Tocá uno existente para ver sus anotados o cancelar esa fecha." |
| Panel vacío | "Elegí un encuentro del calendario para ver sus anotados." **[BORRADOR]** |
| Solo lectura (`admin_sede`) | "Solo gerencia crea y edita encuentros." |
| Plantillas de la frase | "{Nombre}, el {sábado 19 de diciembre} a las {21:00}, en {lugar}." / "{Nombre}, {3} fechas ({sáb 5 dic, sáb 12 dic y sáb 19 dic}) a las {9:00}, en {lugar}." + "Para {alumnos activos \| toda la comunidad} de {sedes}." + "{Sin cupo \| Cupo de 30, con lista de espera}. Anotarse {da 1 de Aura \| no da Aura}." o "Se anotan por Reservas, con plan o pase: el cupo, la asistencia y el Aura son los de ese horario." Lo que falta: "Falta el nombre", "falta la fecha", "falta el lugar", "faltan las sedes" |
| Errores de validación | "Falta el nombre." / "Elegí al menos una fecha." / "Elegí al menos una sede." / "Elegí el horario de Reservas." / "Escribí el lugar." / "La hora de llegada tiene que ser antes de la de inicio." / "El cupo tiene que ser de al menos 1." |
| Error al publicar | "No pudimos publicar el encuentro: {detalle}." |
| Error al cargar | "No pudimos cargar los encuentros." + "Reintentar" |
| Publicado | "Publicado: ya está en el calendario." / "Publicado: {n} fechas en el calendario." |
| Destructive confirmation | **Cancelar esta fecha:** título "¿Cancelar el encuentro del {sábado 19 de diciembre}?"; mensaje "Se avisa a los {n} que pusieron "Asisto". {Las otras fechas siguen en pie.}" (la segunda frase solo si hay grupo; con 0 anotados: "Nadie se anotó todavía, así que no se avisa a nadie."); botones "Cancelar esta fecha" (negative) / "Volver" **[BORRADOR]** |
| Salir del paso a paso con cambios | título "¿Salir sin publicar?"; mensaje "Se pierde lo que cargaste."; botones "Salir" / "Seguir editando" **[BORRADOR]** |

---

## Accesibilidad e interacción (común)

- Todo lo tocable mide al menos 44×44, **en la app y en el admin**. Los links de texto llevan `min-height: 44px`.
- Admin, botones de solo ícono con su `aria-label`:
  - flechas del calendario: "Mes anterior" y "Mes siguiente";
  - botón del selector de fechas (`event`): "Elegir fechas";
  - `−` y `+` del Aura: "Restar un punto de Aura" y "Sumar un punto de Aura";
  - cruz de cada chip de fecha: "Quitar el {sábado 19 de diciembre}";
  - en el panel, los botones tienen texto y no necesitan `aria-label`.
  Todos miden 44×44 (`q-btn flat round`, con `min-width` y `min-height` de 44).
- El contador de la tarjeta y la barra fija anuncian sus cambios con `aria-live="polite"`.
- Las caras superpuestas son decorativas (`aria-hidden`). El contador lleva el texto.
- La portada lleva `alt=""` (decorativa). El título está en el `h1`.
- Ficha de fecha: `aria-label="{sábado 19 de diciembre}"`, con el contenido visual en `aria-hidden`.
- Con `prefers-reduced-motion: reduce`: sin destello en los botones (ya lo resuelve `pd-cta`) y sin animación del resaltado en Reservas.
- Las fechas y horas se muestran en la zona horaria de la sede del encuentro, o de la sede del alumno si el lugar es escrito. Se usan `parseDateParts` y `displayTime`, como la hoja de hoy.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | ninguno (Quasar + Vue, no aplica) | not applicable |
| terceros | ninguno | not applicable |

---

## Decisiones de Claude para revisar

Tomadas sin preguntar (Franco autorizó seguir sin interrupciones). En cada caso se eligió lo más conservador y lo más parecido a la app y al admin de hoy.

1. **La lista de espera no es dorada.** El sketch la pintaba con el dorado de Aura. Pasa a arena con texto oscuro. "Cambió el lugar" pasa de texto dorado a terracota oscuro. Motivo: el dorado es solo para Aura.
2. **Orden del paso a paso:** "Cómo se anotan" pasa del quinto lugar al segundo. Elegir Reservable limita las fechas al día del horario (D-28) y fija el lugar, así que conviene responderlo antes. Si el paso a paso viene desde un día del calendario y se elige un horario de otro día, esa fecha se quita con una nota.
3. **Portada con un dibujo ya elegido** ("Luces"), para que el paso nunca quede vacío. Se suma un cuarto dibujo, "Templo" (fondo oscuro con el logo), para encuentros en sede que no son ni fiesta ni aire libre. El sketch traía tres dibujos y una foto.
4. **El paso a paso se abre dentro de la pestaña, en lugar del calendario,** y no en un diálogo, como en el sketch B. "Salir" vuelve al calendario.
5. **Qué se puede editar después de publicar:** nombre, textos, portada, fecha, hora, llegada, lugar, cupo (sin bajar de los anotados) y sumar sedes. Quedan fijos el modo (Asisto o Reservable), el horario, el Aura y "quién puede anotarse", para no dejar a nadie afuera ni recalcular Aura ya dada.
6. **Sin "Deshacer la cancelación"** (el sketch C lo tenía). Volver atrás después de avisar a los anotados confunde. Si hace falta, se crea la fecha de nuevo.
7. **Cancelar un encuentro no retira el Aura de "Asisto".** D-17 solo la retira si el alumno se da de baja, y la cancelación no es culpa suya ("premiar, no restar").
8. **"Sumar fechas" a un grupo ya publicado no manda un nuevo aviso de publicación.** El último llamado de cada fecha sí corre.
9. **Encuentro cancelado en Mi Templo:** quien había puesto "Asisto" lo ve con el aviso hasta su hora de inicio original, aunque haya otro encuentro después. El aviso de cambio se ve hasta la hora de inicio.
10. **Hoja "Quiénes van":** se generaliza `AttendeesSheet.vue` con una prop `source`, en vez de copiarla. Quien no tiene plan vigente ve el número sin nombres, igual que hoy, aunque el encuentro esté abierto a toda la comunidad.
11. **Ex alumno en un encuentro "solo alumnos activos":** no se le muestra en Mi Templo. Si entra por un aviso o un link, ve la página sin botón y con "Este encuentro es solo para alumnos activos."
12. **Escala tipográfica:** título de la tarjeta a 18 y de la página a 24, números en 700 en lugar de 800, y etiquetas a 13 en lugar de 11. Quedan dos pesos y cuatro tamaños, como en la 214.
13. **Salto a Reservas:** `/reservas?fecha=…&horario=…` ubica el horario y lo resalta 2 s, pero no reserva solo. Hoy `ReservasPage` no lee la query, así que esto es nuevo en Reservas.
14. **Textos [BORRADOR]:** los avisos push, los errores, los estados vacíos, "Sumaste {n} de Aura por anotarte", las líneas del detalle de Aura y la confirmación de cancelar del admin. Están todos en `encuentros-copy.ts` y en las plantillas de la API, para cambiarlos sin tocar lógica.
15. **Tope de 6 fechas** (de D-29): al llegar, el calendario desplegable bloquea los demás días y muestra "Más que eso es una actividad de Horarios."
16. **Nota para el planificador, versión de la app:** la 1.9.x publicada no conoce `/encuentros/:id`. Un aviso que abra esa ruta en la app vieja cae en la página de error. Hay que mandar los avisos de encuentros solo a dispositivos con la versión nueva, o hacer que la app vieja caiga en Mi Templo. Las fases 218 a 221 salen juntas a tiendas.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-11-27 (gsd-ui-checker, 2.ª pasada)
