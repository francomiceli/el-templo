---
sketch: 054
name: lo-nuevo-222-y-222-1
question: "¿Cómo se ve, tal como quedó programado, lo nuevo de la fase 222 (la lista de la clase por grupos de accionables con «Ocultar viñetas» y la pantalla Configuración → Accionables del profe, en el admin) y de la 222.1 (la tarjeta «Tu camino empieza acá» de Mi Templo en sus cuatro estados, el visor de la guía —completa y por capítulo— y la tarjeta «El método» del Oráculo, en la app del alumno)?"
tags: [app, admin, fase-222, fase-222.1]
---

# Sketch 054: lo nuevo de la 222 y la 222.1, como quedó programado

No es una propuesta: es una vista fiel de lo ya programado, para mirarla antes de probarlo en staging. Actualizado con la 222.1-11 (guía única: «El método» en el Oráculo y «Tu camino empieza acá» en Mi Templo) y la 222.1-12 (etiqueta «+20 ✦» y encabezado en la misma fila, título de «El método» en dos renglones, «Tu plan» de Planes en terracota). Cada pantalla copia la estructura, las clases y el CSS de su `.vue` (el SCSS pasado a CSS plano, con los valores de `src/css/` de cada app) y usa los textos de los archivos de datos reales.

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-222-1-comienzo/.planning/sketches/054-lo-nuevo-222-y-222-1/index.html`

El estado se lee de `location.hash`: `#p=<pantalla>`. Con `&cap=1` se esconde el índice (así se sacaron las capturas), con `&alto=real` la lista de la clase muestra el alto real del diálogo (400 px con scroll interno) con `&w=360` el teléfono mide 360 px en lugar de 390 (para ver el encabezado de Mi Templo en el ancho más chico) y con `&med=1` la pantalla escribe, en un `<pre id="med">` al final de la página, las medidas de la tarjeta de Mi Templo (`getBoundingClientRect` del texto del encabezado y de la etiqueta, alto de la tarjeta, ancho natural del texto en una línea y cuántas líneas ocupa); se lee con `chrome --headless --dump-dom`.

## Qué pantalla corresponde a qué archivo

| `#p=` | Pantalla | Archivos reales |
|---|---|---|
| `lista-grupos` | Lista de la clase por grupos (Sesión de prueba, Para celebrar, Nuevo, Vuelve tras ausencia, Molestia o mal día, El resto) | `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue`, `AccionableGroup.vue`, `MemberTags.vue`, `src/utils/accionables-view.ts` |
| `lista-ocultas` | La misma lista con las viñetas ocultas | ídem |
| `config-textos` | Configuración → Accionables del profe (un grupo en edición y uno con el texto original) | `el-templo-admin/src/pages/AccionablesTextosPage.vue`, `components/settings/AccionableTextEditor.vue` |
| `comienzo-listo` | Mi Templo, recién pagó (paso I listo); encabezado «Tu camino empieza acá» a 15 px en la misma fila que la etiqueta «+20 ✦» | `el-templo-app/src/modules/progression/components/ComienzoCard.vue`, `pages/MiTemplo.vue`, `src/utils/comienzo-view.ts` |
| `comienzo-paso4` | Mi Templo, paso IV listo («Niveles y rutas») | ídem |
| `comienzo-espera` | Mi Templo, esperando la próxima clase (candado) | ídem |
| `comienzo-terminado` | Mi Templo, terminado | ídem |
| `visor-guia` | Visor de la guía completa (ruta `guia` sin `?seccion=`), lámina 8 de 24: una cta del medio con «Tocá para seguir» y el botón «Ir a Entrenar» | `GuiaPage.vue`, `src/modules/guia/guia-tap.ts`, `comienzo-sections.ts` (`GUIA_COMPLETA`) |
| `visor-lamina` | Visor en modo capítulo, lámina de día del capítulo IV «Niveles y rutas» (4 de 5) | `el-templo-app/src/modules/training/pages/GuiaPage.vue`, `src/modules/guia/comienzo-content.ts` |
| `visor-ultima` | Visor en modo capítulo, última lámina (5 de 5; botón «Volver», sin «Tocá para seguir») | ídem |
| `planes` | Planes con «Tu plan» en terracota, estado «Sin plan activo»: lleva el botón de WhatsApp (claro, como «Ver planes» de Oráculo); debajo «Planes anteriores» y «Planes regulares» | `el-templo-app/src/modules/plan/pages/PlanesPage.vue`, `components/TuPlanCard.vue` (`tone="terracota"`), `PlanHistoryCard.vue` |
| `planes-vigente` | Lo mismo con un plan vigente y la próxima ya cargada (la línea de tiempo, sin botón de WhatsApp) | ídem |
| `oraculo` | El Oráculo con la tarjeta oscura «El método» (índice I a VII y «Ver la guía completa»), sin cuarta tarjeta; el título va en dos renglones y la frase de apoyo es «Conceptos para entrenar en El Templo» | `el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue`, `COMIENZO_METODO_COPY` |

Textos: admin desde `el-templo-api/src/modules/accionables/texts.ts` (por defecto) y `rules.ts` (el detalle de cada alumno: «día 12 · 4.ª clase · Tu camino 3/7 · último: Tu semana» (o «… · Tu camino completo ✓» y «… · Tu camino 0/7»), «volvió después de 18 días», etc.); app desde `comienzo-content.ts`, `comienzo-sections.ts` y `comienzo-view.ts`.

Datos de ejemplo: viernes 4 de diciembre de 2026, clase de las 19:00 en Mario Bravo, alumnos con nombre de pila e inicial. Juan P. está en «Nuevo» y en «Molestia o mal día» y sale en los dos. «Molestia o mal día» se ve porque el que mira es profe o dueño.

## Archivos del sketch

- `index.html`: las trece pantallas.
- `datos-accionables.js`: los textos por defecto de los accionables, leídos de `texts.ts` (con «El Templo» en lugar de `{gimnasio}`).
- `figura-frente.js`: la geometría real de la figura (hombre, de frente) sacada de `el-templo-app/src/components/anatomy/anatomia.json`, para la tarjeta «Tus músculos» del Oráculo.

## Capturas (`capturas/`)

- `lista-grupos.png`
- `lista-ocultas.png`
- `config-textos.png`
- `comienzo-listo.png`
- `comienzo-listo-360.png` (el mismo estado a 360 px: el encabezado entra en una línea, junto a la etiqueta)
- `comienzo-terminado-360.png` (el estado «terminado» a 360 px: la etiqueta con la tilde es la más ancha y el encabezado igual entra en una línea)
- `comienzo-paso4.png`
- `comienzo-espera.png`
- `comienzo-terminado.png`
- `visor-guia.png`
- `visor-lamina.png`
- `visor-ultima.png`
- `planes.png`
- `planes-vigente.png`
- `oraculo.png`

## Qué no es fiel, y por qué

- **Quasar imitado a mano.** `q-dialog`, `q-btn`, `q-badge`, `q-item`, `q-input` (outlined, dense, con contador), `q-card`, `q-icon` están dibujados con HTML y CSS a partir de lo que hace Quasar con los tamaños y colores que usan los `.vue`; las medidas finas (alto de los botones, rótulo flotante de los campos, sombras) pueden diferir unos píxeles.
- **El alto del diálogo.** El de verdad corta la lista a 400 px y la desliza por dentro; acá se muestra entera para ver todos los grupos (`&alto=real` lo pone como es).
- **Lo que rodea a lo nuevo está resumido:** la grilla de Horarios detrás del diálogo; en el diálogo, el lápiz de actividad/hora/profe y la zona de «Agregar sesión de prueba» (solo se muestra el buscador); el menú lateral del admin (solo la categoría Configuración); la tarjeta de hoy y la del encuentro en Mi Templo; el encabezado de Mi Templo y la barra de la app. En la pantalla de Configuración se dibujan dos de los cinco editores (los otros tres son iguales, con su color).
- **La figura de «Tus músculos»** usa la geometría y los colores reales, pero está dibujada de nuevo (sin el componente `BodyFigure.vue`); los músculos se pintan por el mismo reparto de roles (`HUB_ROLES`).
- **«El método»** no dibuja el punto de novedad (`NoveltyDot`) del kicker ni el caso sin la VI (interruptor de anatomía apagado). Las filas del índice y el botón son los reales; el alto de la tarjeta sale de su contenido.
- **El Oráculo** se muestra estirado (sin el corte de la pantalla) para verlo entero. La tarjeta «Tu plan» es un plan vigente de ejemplo y no cubre los otros estados (por vencer, sin plan, cargando, error).
- **Planes** dibuja la tarjeta «Tu plan» (sin plan activo y con plan vigente), el pliegue «Planes anteriores» (cerrado) y dos planes regulares de ejemplo inventados; no dibuja «Planes por objetivos», los otros estados (por vencer, en pausa, bienvenida, carga, error) ni el «Nuevo» de la próxima.
- **El visor** solo dibuja las láminas de texto y cta que se ven en las capturas (no las de niveles, bloques ni «avanzar»: en el capítulo IV solo cuentan en la barra de progreso). No tiene animaciones (palabras y viñetas que entran, destello del botón, «Tocá para seguir» que se mueve) ni los toques.
- **Fuentes:** Montserrat, Geologica y Cinzel son las de `@fontsource` (copias ya versionadas en `../052-el-comienzo/assets/fonts/`; las de `node_modules` no cargan desde `file://` por el symlink); Material Icons es la de `@quasar/extras` (misma copia); Nunito Sans se lee de `el-templo-app/src/assets/fonts/`. Las imágenes salen de `el-templo-app/public/`. Sin CDN. El admin usa Geologica como en `app.scss`.
- **Emojis** (🎂, 🎉) con la tipografía del sistema donde se abre.

## Medidas del encabezado de Mi Templo (222.1-12, `&med=1`, Chrome de Windows, fuentes reales)

Texto del encabezado «TU CAMINO EMPIEZA ACÁ» (Cinzel 700, 15 px, tracking 0,04em, a 14 px del borde de arriba y con 8 px hasta el subtítulo desde el UAT visual del 2026-12-04; antes estaba a 7 px y quedaba pegado) y etiqueta «+20 ✦», en px respecto de la tarjeta:

| Teléfono | Estado | Tarjeta (ancho × alto) | Texto del encabezado (de–a, ancho) | Etiqueta (de–a, ancho × alto) | Libre entre texto y etiqueta | Líneas |
|---|---|---|---|---|---|---|
| 360 | listo / paso IV / espera | 328 × 275,5 / 292,4 / 258,6 | 16–233, 217 | 266–328, 61,7 × 30 | 33,3 (27,3 sin el relleno de 6) | 1 |
| 360 | terminado (con tilde) | 328 × 276,5 | 16–233, 217 | 247–328, 80,7 × 31 | 14,3 (8,3 sin el relleno de 6) | 1 |
| 390 | listo / paso IV | 358 × 275,5 | 16–233, 217 | 296–358, 61,7 × 30 | 63,3 | 1 |
| 390 | espera | 358 × 258,6 | 16–233, 217 | 296–358, 61,7 × 30 | 63,3 | 1 |
| 390 | terminado | 358 × 276,5 | 16–233, 217 | 277–358, 80,7 × 31 | 44,3 | 1 |

A 16 px el texto mide 231,4 px con tracking 0,04em: con la tilde a 360 px solo sobraba el ancho si la etiqueta bajaba a unos 74 px (relleno de 8 px, tilde de 14), sin margen. Probado: 16 px / 0,04em / relleno 14-12: 2 líneas; 16 px / 0,04em / relleno 10-8 y tilde de 14: 2 líneas (falta 0,4 px); 15 px / 0,04em con el relleno de antes (14-12): entra con 0,3 px de sobra; 15 px / 0,06em y relleno 12-10: 2 líneas. Se eligió 15 px / 0,04em con relleno 10-10 en la etiqueta: sobran 8,3 px con la tilde.

## Detalle de «Nuevo» en la lista de la clase (222.1-13, Chrome de Windows, fuentes reales, `lista-grupos` / `lista-ocultas`)

Juan P. lleva «día 12 · 4.ª clase · Tu camino 3/7 · último: Tu semana» y Camila D. «día 21 · 9.ª clase · Tu camino completo ✓». La columna de texto de la fila mide 311 px (diálogo de 468 px): el detalle de Juan mide 326,5 px en una línea, así que **se parte en dos renglones** (alto 31,3 px contra 15,6; sobran 15,5 px: baja «semana»); el de Camila mide 252 px y entra en uno. La fila crece y no se rompe, igual que el de «Sesión de prueba» de Lucía (479,5 px, dos renglones). Un detalle con «último: Cómo es una clase» tendría unos 360 px y también se parte en dos.
