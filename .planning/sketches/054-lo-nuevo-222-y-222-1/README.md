---
sketch: 054
name: lo-nuevo-222-y-222-1
question: "¿Cómo se ve, tal como quedó programado, lo nuevo de la fase 222 (la lista de la clase por grupos de accionables con «Ocultar viñetas» y la pantalla Configuración → Accionables del profe, en el admin) y de la 222.1 (la tarjeta «El comienzo» de Mi Templo en sus cuatro estados, el visor de la Guía en modo sección y la tarjeta nueva del Oráculo, en la app del alumno)?"
tags: [app, admin, fase-222, fase-222.1]
---

# Sketch 054: lo nuevo de la 222 y la 222.1, como quedó programado

No es una propuesta: es una vista fiel de lo ya programado, para mirarla antes de probarlo en staging. Cada pantalla copia la estructura, las clases y el CSS de su `.vue` (el SCSS pasado a CSS plano, con los valores de `src/css/` de cada app) y usa los textos de los archivos de datos reales.

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-222-1-comienzo/.planning/sketches/054-lo-nuevo-222-y-222-1/index.html`

El estado se lee de `location.hash`: `#p=<pantalla>`. Con `&cap=1` se esconde el índice (así se sacaron las capturas) y con `&alto=real` la lista de la clase muestra el alto real del diálogo (400 px con scroll interno).

## Qué pantalla corresponde a qué archivo

| `#p=` | Pantalla | Archivos reales |
|---|---|---|
| `lista-grupos` | Lista de la clase por grupos (Sesión de prueba, Para celebrar, Nuevo, Vuelve tras ausencia, Molestia o mal día, El resto) | `el-templo-admin/src/components/scheduling/SlotDetailDialog.vue`, `AccionableGroup.vue`, `MemberTags.vue`, `src/utils/accionables-view.ts` |
| `lista-ocultas` | La misma lista con las viñetas ocultas | ídem |
| `config-textos` | Configuración → Accionables del profe (un grupo en edición y uno con el texto original) | `el-templo-admin/src/pages/AccionablesTextosPage.vue`, `components/settings/AccionableTextEditor.vue` |
| `comienzo-listo` | Mi Templo, recién pagó (paso I listo) | `el-templo-app/src/modules/progression/components/ComienzoCard.vue`, `pages/MiTemplo.vue`, `src/utils/comienzo-view.ts` |
| `comienzo-paso4` | Mi Templo, paso IV listo | ídem |
| `comienzo-espera` | Mi Templo, esperando la próxima clase (candado) | ídem |
| `comienzo-terminado` | Mi Templo, terminado | ídem |
| `visor-lamina` | Visor de la Guía, lámina de día de la sección IV «Las rutas» | `el-templo-app/src/modules/training/pages/GuiaPage.vue`, `src/modules/guia/comienzo-content.ts` |
| `visor-ultima` | Visor de la Guía, última lámina (botón «Volver», sin «Tocá para seguir») | ídem |
| `oraculo` | El Oráculo con la tarjeta nueva y el índice de las 7 secciones | `el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue` |

Textos: admin desde `el-templo-api/src/modules/accionables/texts.ts` (por defecto) y `rules.ts` (el detalle de cada alumno: «día 12 · 4.ª clase · El comienzo 3 de 7», «volvió después de 18 días», etc.); app desde `comienzo-content.ts`, `comienzo-sections.ts` y `comienzo-view.ts`.

Datos de ejemplo: viernes 4 de diciembre de 2026, clase de las 19:00 en Mario Bravo, alumnos con nombre de pila e inicial. Juan P. está en «Nuevo» y en «Molestia o mal día» y sale en los dos. «Molestia o mal día» se ve porque el que mira es profe o dueño.

## Archivos del sketch

- `index.html`: las diez pantallas.
- `datos-accionables.js`: los textos por defecto de los accionables, generados leyendo `texts.ts` (con «El Templo» en lugar de `{gimnasio}`).
- `figura-frente.js`: la geometría real de la figura (hombre, de frente) sacada de `el-templo-app/src/components/anatomy/anatomia.json`, para la tarjeta «Tus músculos» del Oráculo.

## Capturas (`capturas/`)

- `lista-grupos.png`
- `lista-ocultas.png`
- `config-textos.png`
- `comienzo-listo.png`
- `comienzo-paso4.png`
- `comienzo-espera.png`
- `comienzo-terminado.png`
- `visor-lamina.png`
- `visor-ultima.png`
- `oraculo.png`

## Qué no es fiel, y por qué

- **Quasar imitado a mano.** `q-dialog`, `q-btn`, `q-badge`, `q-item`, `q-input` (outlined, dense, con contador), `q-card`, `q-icon` están dibujados con HTML y CSS a partir de lo que hace Quasar con los tamaños y colores que usan los `.vue`; las medidas finas (alto de los botones, rótulo flotante de los campos, sombras) pueden diferir unos píxeles.
- **El alto del diálogo.** El de verdad corta la lista a 400 px y la desliza por dentro; acá se muestra entera para ver todos los grupos (`&alto=real` lo pone como es).
- **Lo que rodea a lo nuevo está resumido:** la grilla de Horarios detrás del diálogo; en el diálogo, el lápiz de actividad/hora/profe y la zona de «Agregar sesión de prueba» (solo se muestra el buscador); el menú lateral del admin (solo la categoría Configuración); la tarjeta de hoy y la del encuentro en Mi Templo; el encabezado de Mi Templo y la barra de la app. En la pantalla de Configuración se dibujan dos de los cinco editores (los otros tres son iguales, con su color).
- **La figura de «Tus músculos»** usa la geometría y los colores reales, pero está dibujada de nuevo (sin el componente `BodyFigure.vue`); los músculos se pintan por el mismo reparto de roles (`HUB_ROLES`).
- **El Oráculo** se muestra estirado (sin el corte de la pantalla) para verlo entero. La tarjeta «Tu plan» es un plan vigente de ejemplo y no cubre los otros estados (por vencer, sin plan, cargando, error).
- **El visor** no tiene animaciones (palabras y viñetas que entran, destello del botón, «Tocá para seguir» que se mueve) ni los toques.
- **Fuentes:** Montserrat, Geologica y Cinzel son las de `@fontsource` (copias ya versionadas en `../052-el-comienzo/assets/fonts/`; las de `node_modules` no cargan desde `file://` por el symlink); Material Icons es la de `@quasar/extras` (misma copia); Nunito Sans se lee de `el-templo-app/src/assets/fonts/`. Las imágenes salen de `el-templo-app/public/`. Sin CDN. El admin usa Geologica como en `app.scss`.
- **Emojis** (🎂, 🎉) con la tipografía del sistema donde se abre.
