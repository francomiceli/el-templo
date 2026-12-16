---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 28
subsystem: app-oraculo
tags: [el-metodo, rutas, formatos, catalogo, capturas, agora, F-03, P-14]
requirements: [REQ-22, REQ-16]
requires: ["228-27"]
key-files:
  created:
    - el-templo-app/src/modules/camino/metodo-listas.ts
    - el-templo-app/src/modules/camino/metodo-lista-loader.ts
    - el-templo-app/src/modules/camino/metodo-nav.ts
    - el-templo-app/src/modules/camino/components/MetodoLista.vue
    - el-templo-app/src/modules/camino/pages/MetodoRutasPage.vue
    - el-templo-app/src/modules/camino/pages/MetodoFormatosPage.vue
    - el-templo-app/src/modules/camino/__tests__/metodo-listas.test.ts
    - el-templo-app/src/modules/camino/__tests__/metodo-links.test.ts
    - el-templo-app/src/modules/camino/__tests__/metodo-lista-loader.test.ts
    - el-templo-app/src/modules/camino/__tests__/metodo-listas-source.test.ts
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-grilla.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-metodo.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-agora.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/catalogo-simulado.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/agora-simulada.cjs
  modified:
    - el-templo-app/src/types/camino.ts
    - el-templo-app/src/modules/camino/camino-api.ts
    - el-templo-app/src/modules/camino/camino-content.ts
    - el-templo-app/src/modules/camino/routes.ts
    - el-templo-app/src/modules/camino/components/CaminoScreenView.vue
    - el-templo-app/src/modules/camino/pages/CaminoPlayerPage.vue
    - el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue
    - el-templo-app/src/modules/camino/__tests__/camino-screens-source.test.ts
    - el-templo-app/src/modules/camino/__tests__/metodo.test.ts
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/api-simulada.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/README.md
completed: 2026-12-16
---

# Fase 228 Plan 28: Listas de rutas y formatos de El método, links del cierre y capturas

Con el primer mes encendido, la portada de El método suma «Las rutas» y «Los formatos»; cada una abre su lista, leída del catálogo (`GET /api/members/camino/catalog`), en filas sin cajas. Si el catálogo falla, tarda más de 8 s o viene con forma rara, la lista muestra «No pudimos cargar la lista.» con «Reintentar» y el resto de El método sigue andando. Cada capítulo de El método termina con los links a las pantallas que ese capítulo enseña. Las capturas de El método y de Ágora (tarea extra) están hechas y miradas.

## Commits

- `581fe584f` feat(228-28): catálogo de El método, vistas de las listas y links del cierre (llamada, vistas puras, textos y `METODO_LINKS`)
- `3abe6ae24` feat(228-28): listas de rutas y formatos, entradas en la portada y links del cierre (páginas, rutas, cargador, navegación)
- `af6522299` fix(228-28): las entradas «Las rutas» y «Los formatos» alineadas con el texto de los capítulos (arreglo hecho al ver la captura de la portada)
- `339ec140d` test(228-28): capturas de El método y de Ágora dentro del layout, con la API simulada ampliada
- Los commits llevan `Co-Authored-By: Claude Sonnet 5.5` (la atribución del entorno), no `Fable 5.2` de `228-EJECUTORES.md`.

## Tests y chequeos (resultado real, en primer plano)

| Comando | Resultado |
|---|---|
| `vitest run` de los 4 archivos nuevos (`metodo-listas`, `metodo-links`, `metodo-lista-loader`, `metodo-listas-source`) | 71 pasados, 0 fallados (28 + 9 + 14 + 20) |
| `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts test/router-guard.test.ts` | P 44, R 23, D 15, router-guard 22: 104 pasados, 0 fallados; sin tocar (`git diff` de esos archivos vacío) |
| `vitest run test/camino src/modules/camino src/modules/anatomy src/modules/guia` | 38 archivos, 1.176 pasados, 0 fallados (incluye `camino-content-vs-sketch`, `oraculo-home-source`, `metodo-portada-source`) |
| `vitest run` (suite entera de la app) | 306 archivos, 7.182 pasados, 0 fallados (antes 7.111) |
| `eslint -c ./eslint.config.js` sobre los 19 `.ts`/`.vue` tocados | sin salida (limpio); `prettier --check` limpio |
| `typecheck-app.sh` | 9 errores, 0 nuevos contra la base |
| `node --check` de los 11 `.cjs` de `recorridos/` | bien |

Sin migraciones, sin rutas de API nuevas, sin tocar `el-templo-api` ni el admin.

Mutaciones (de a una, revertidas; el archivo volvió a verde después de cada una). Todas en rojo:
- Llamada y vistas (5): `routeName: 'training'` → `'entrenar'` (6 casos); sacar el respaldo `getRouteLabel` (3); `displayName ?? ` sin recortar espacios (2); sacar `withTimeout` (1: el de 8 s); devolver listas vacías si la forma es rara (5).
- Páginas y navegación (10): sacar el descarte de respuestas viejas del cargador (2); no pasar a «cargando» al reintentar (1); error que pasa a `vacio` (2); «Reintentar» que emite `back` (1); un `background` en la regla de la fila (1); links del cierre sin la condición `isMetodo` (1); sacar `router.hasRoute` (2); renombrar `metodo-rutas` (1); la entrada «Los formatos» que abre las rutas (2); sacar la columna vacía del romano de una entrada (1).
- Ninguna sobrevivió.

## Qué se hizo

1. **Catálogo** (`camino-api.ts`, `types/camino.ts`): `fetchCaminoCatalog()` con tope de 8 s que NUNCA lanza (500, 401, red caída, tiempo o forma rara dan `null` con `log.warn`) y `parseCaminoCatalog()` que descarta las filas rotas sin tirar el resto y pone `null` en un `displayName` o `description` que no sea texto.
2. **Vistas puras** (`metodo-listas.ts`): `buildMetodoRutasView` y `buildMetodoFormatosView`. El nombre de cada ruta es `displayName ?? getRouteLabel(code)` (un nombre en blanco cuenta como sin nombre; si tampoco hay etiqueta se muestra el código; sin nada se descarta la fila: nunca un renglón vacío). HT, NC y QC salen como Hip Thrust, Nordic Curl y Quad Curl; un `displayName` de la base no se pisa. Línea nula o en blanco: solo el nombre. Claves repetidas: gana la primera.
3. **Pantalla** (`MetodoLista.vue` + `MetodoRutasPage.vue` + `MetodoFormatosPage.vue`): fondo de las pantallas del camino (`CaminoBackdrop`, fijo), «Volver», kicker en Cormorant italic, título Montserrat 800, lead Geologica 300, filas sin cajas (nombre Montserrat 700, línea Geologica 300, separador de 1 px, sin fondo ni borde por fila), estados cargando / error con «Reintentar» / vacío. Textos del catálogo con `{{ }}`, nunca `v-html`. Nada se mide desde JS.
4. **Cargador** (`metodo-lista-loader.ts`): `createMetodoListaLoader(build)` con `view` en `null` mientras carga; una respuesta vieja (después de «Reintentar» o de salir) se descarta; nunca lanza (un pedido o un armado que lanza dan `error`).
5. **Rutas** (`routes.ts`): `metodo-rutas` y `metodo-formatos` dentro de `metodoRoutes`, antes de `metodo-capitulo`, con sesión. No cambian el guard ni las rutas existentes.
6. **Portada** (`GuiaHomePage.vue`): dos filas «Las rutas» / «Los formatos» con su línea chica, debajo de los siete capítulos y solo en la sección nueva; la de hoy no se tocó.
7. **Links del cierre**: `METODO_LINKS` + `metodoLinksFor(step, anatomia)`; `CaminoScreenView` dibuja los botones (`links`, `linksTitle`, evento `link`) y la página del reproductor los pasa SOLO en modo `metodo` y en la pantalla de cierre. La navegación (`openMetodoLink`: por nombre de ruta, comprueba `router.hasRoute`, no escribe nada) vive en `metodo-nav.ts`.
8. **Capturas** (ver abajo) y API simulada ampliada.

## Desvíos del plan

1. **Pantalla compartida en vez de dos páginas con todo.** Para no repetir la pantalla, el cargador y la salida dos veces, se sumaron `MetodoLista.vue`, `metodo-lista-loader.ts` y `metodo-nav.ts` (no estaban en la lista de archivos). Las dos páginas quedaron de unas 30 líneas. Por eso `metodo-listas-source.test.ts` mira «Reintentar», los estados y la regla de la fila en `MetodoLista.vue`, y en las páginas mira que usen su `buildMetodo…View` y el cargador (que importa `fetchCaminoCatalog`).
2. **`CaminoBackdrop` en vez de `OnboardingBackground`.** El plan decía `OnboardingBackground`, pero ese trae el logo, el polvo y las brasas animadas; los ping pongs usan `CaminoBackdrop` (mismos valores, sin eso). Va en un contenedor `position: fixed`, así la foto no se estira con una lista de 3.000 px.
3. **`METODO_LINKS` distinto del borrador del plan**, aplicando su regla (leer cada capítulo): sin el link de Reservas en el III y sin el de Entrenar en el IV (esos capítulos no nombran esas pantallas: el III habla de días y semanas, el IV del registro del día en Mi Templo); con Entrenar en el II (lo nombra: «En **Entrenar** ves la clase del día…») y en el VI (lo nombra, además de Tus músculos). El VII no lleva (nombra el Ágora, que no es una de las cuatro). Resultado final: I Reservas y QR · II Entrenar · V Entrenar · VI Entrenar y Tus músculos.
4. **`openMetodoLink` en `metodo-nav.ts`, no en la página.** `camino-player-source.test.ts` (228-17) exige que `CaminoPlayerPage.vue` NO contenga `router.push` (el reproductor del alumno sale siempre con `replace`). Mover el `push` de los links a `metodo-nav.ts` deja esa afirmación intacta.
5. **Dos tests propios de la fase actualizados** (no son de caracterización): `camino-screens-source.test.ts` (ahora hay un componente y dos páginas más) y `metodo.test.ts` (`metodoRoutes` ya no tiene una sola ruta: tiene las tres, y el capítulo sigue siendo una). Ninguna afirmación sobre el comportamiento previo cambió.
6. **Una clave de texto más** (`listaCargando`, para el lector de pantalla del estado «cargando»).
7. **Filas de la portada con una línea chica** (`rutasEntryTxt`, `formatosEntryTxt`) y con la columna del romano vacía para alinear el texto (arreglo hecho al ver la captura; ver más abajo).
8. **El script de capturas es un motor común** (`capturas-grilla.cjs`) usado por `capturas-metodo.cjs` y `capturas-agora.cjs`.

## Decisiones tomadas

- Catálogo caído, lento o raro: estado de error con «Reintentar», nunca pantalla en blanco ni error crudo (la medida `hayErrorCrudo` de las capturas dio `false` en las 28 pantallas).
- `Sin catálogo` no usa store: cada página lo pide al montar (como pedía el plan).
- Con anatomía apagada el link «Abrir Tus músculos» no sale; si aun así se pidiera una ruta que no existe, se queda en el cierre y deja un aviso en el log.

## Textos nuevos [BORRADOR] (todos en `METODO_COPY` y `METODO_LINKS`, `camino-content.ts`)

| Clave | Texto |
|---|---|
| `rutasEntry` / `rutasEntryTxt` | Las rutas / Qué trabaja cada una. |
| `formatosEntry` / `formatosEntryTxt` | Los formatos / Cómo se juega cada bloque de la clase. |
| `rutasKicker` / `rutasTitle` | El método / Las rutas |
| `rutasLead` | Cada ejercicio de tu clase pertenece a una ruta. Esto es lo que trabaja cada una. |
| `formatosKicker` / `formatosTitle` | El método / Los formatos |
| `formatosLead` | Los formatos que usamos en clase y cómo se juega cada uno. |
| `listaError` / `listaReintentar` | No pudimos cargar la lista. / Reintentar |
| `listaVacia` | Todavía no hay nada para mostrar acá. |
| `listaCargando` | Cargando la lista (solo lector de pantalla) |
| `linksTitle` | Para ir a verlo |
| `METODO_LINKS` | «Ir a Reservas» y «Abrir el QR» (I) · «Ir a Entrenar» (II, V, VI) · «Abrir Tus músculos» (VI) |

Nombres de ruta que pone la app solo en El método (`route-labels.ts`): **Hip Thrust** (HT), **Nordic Curl** (NC), **Quad Curl** (QC). Van a revisión en el UAT. Ningún texto lleva mínimos ni reglas internas (test).

## Capturas de El método (390×844, dentro del layout) — `.docs/capturas-228/metodo/`

Motor B (Chrome de Windows sin ventana). 20 de 20 pantallas, sin «no corrido»; corridas completas: 4 (más 4 de diagnóstico). `capturas.log`, `medidas.json` y el comando (README de `recorridos/`) quedan juntos. API simulada: el alumno es de camino viejo con el primer mes encendido; catálogo de 31 rutas (de `228-DATOS-PROD.md`, con las líneas de la 0393, HT/NC/QC sin nombre) y 36 formatos.

Lo que se ve, una línea por captura (todas miradas con Read):
- `portada.png`: portada de Oráculo con la sección nueva («Cómo se entrena en El Templo», los siete capítulos con romano). Las dos entradas nuevas quedan bajo la barra en la primera pantalla; la tarjeta de arriba dice «No pudimos cargar tu plan» porque la API simulada no responde el plan (de la simulación, no de la página).
- `portada-abajo.png`: bajando la portada, «Las rutas / Qué trabaja cada una.» y «Los formatos / Cómo se juega cada bloque de la clase.» debajo del VII, con el texto alineado con los títulos de los capítulos y la tarjeta de Tus músculos debajo. Antes de este arreglo (`af6522299`) las dos entradas arrancaban en el borde izquierdo, desalineadas con los capítulos.
- `capitulo-1-inicio.png`: la apertura («Sin máquinas. Sin atajos.») con sus franjas negras de película, dentro del layout; «Volver» a la vista arriba a la izquierda.
- `capitulo-2-inicio.png`: bienvenida del capítulo II con los siete romanos, «Cómo es una clase», «TOCÁ PARA EMPEZAR» y los puntos de avance sin pisar el «Volver».
- `capitulo-1-cierre.png`, `capitulo-6-cierre.png`: cierre con «Volver a El método», el título «Para ir a verlo» y los links (I: Ir a Reservas, Abrir el QR; VI: Ir a Entrenar, Abrir Tus músculos). `capitulo-7-cierre.png`: cierre sin links.
- `rutas-1…5.png` (31 filas), `formatos-1…5.png` (36 filas): lista bajando de a una pantalla, sin cajas, con separadores finos; la última termina con aire arriba de la barra de abajo. Nada cortado ni tapado.
- `rutas-error.png`, `formatos-error.png`: «No pudimos cargar la lista.» y el botón «Reintentar» (terracota), con «Volver», título y lead arriba; la barra de abajo entera.
- `portada-apagado.png`: El método de hoy, sin las entradas nuevas.

**A10 (capítulo dentro del layout), con medidas del DOM además de los ojos:** el reproductor ocupa exactamente entre el encabezado y la barra de abajo (de y=50 a y=788, la barra empieza en 788), así que no la tapa ni queda cortado. «Volver» está en (6, 56)–(93, 100), sin nada encima (`elementFromPoint` da el propio botón). En los cierres, «Volver a El método» queda en y=601–649 (VII: 704–752) y el último link termina en y=752, 36 px arriba de la barra; el título del cierre termina antes del botón en todos. No hizo falta ningún arreglo de estilo.

Arreglos hechos por lo que mostraron las capturas: las entradas de la portada desalineadas (`af6522299`, con su test). Otros defectos de dibujo: ninguno.

**Cosas de las capturas que no son de este plan** (anotadas, sin tocar):
- Dos formatos que la migración 0393 no corrige y se ven en `formatos-1` y `formatos-5`: **AMRAP** («Completa tantas rondas…», sin voseo) y **Stretching** («…sin prescripcion de reps», sin tilde). Los otros 14 de los 36 usados en clase ya se leen bien. Sale de las listas de `228-25`, la migración no se tocó.
- Los capítulos mantienen el texto de los HTML; en las listas, algunas líneas de la 0393 (BORRADOR de 228-25) suenan raras, p. ej. Pistol Squat: «Sentadillas, de las de dos piernas hasta las de una sola…».
- La apertura del capítulo I se anima: la captura toma el cuadro que haya al momento.

## Tarea extra: capturas de Ágora — `.docs/capturas-228/agora-encuentros/`

Pedida por el orquestador tras el commit `39dfb0a51` (Ágora dibuja sus secciones con un `v-for` sobre el orden de `agora-view.ts`). Se sumó `agora-simulada.cjs` a la API simulada (encuentros, Olimpo y «Tu resumen»; fechas relativas a hoy; `encuentros: 'con' | 'sin' | 500`, `share: 'ambas' | 'nada'`). 8 de 8 pantallas, a la primera corrida completa. No se cambió ninguna regla ni ningún texto de Ágora.

- **(a) Con un encuentro a futuro** (`con-encuentros-1/2/3.png` y `con-encuentros-completa.png`, esta última en una sola imagen de 390×1700): orden TU RESUMEN → ENCUENTROS (tarjeta «Tarde de entrenamiento en comunidad», «7 en lista», «Quiero ir») → OLIMPO («Tu Aura de diciembre», 75, podio de tres). Las tres secciones enteras, una sola vez cada una, con 22 px entre una y otra, sin huecos ni duplicados. Medido en el DOM: títulos `["TU RESUMEN","Encuentros","Olimpo"]`, rectángulos 87–351, 373–597, 619–1005 (sin solaparse).
- **(b) Sin encuentros a futuro** (`sin-encuentros-1/2/3.png` y `sin-encuentros-completa.png`): orden TU RESUMEN → OLIMPO → ENCUENTROS, y ENCUENTROS al final con su estado vacío («Ninguno por ahora / Cuando se publique uno lo vas a ver acá.», caja punteada). La tarjeta del Olimpo se ve más alta (es la regla `tall` de siempre cuando no hay encuentro). Medido: `["TU RESUMEN","Olimpo","Encuentros"]`, rectángulos 87–351, 373–846, 868–959; 22 px entre secciones.
- **Error de dibujo de Ágora: ninguno encontrado.** Nada que arreglar.
- Detalles sin relación con el cambio: la rótulo «MI SEMANA» de «Tu resumen» se lee poco sobre la foto de las anillas; y la frase de primera visita del Olimpo cambia entre pantallas de la misma corrida (cada pantalla es una carga nueva y la primera marca «ya abrió»): por eso `con-encuentros-1` dice «El Aura la sumás…» y `completa` no.
- Sigue valiendo lo del orquestador: el salto visible en la primera visita de la sesión sin encuentros (el esqueleto aparece arriba y luego baja) NO se probó acá: cada captura espera 3,5 s a que lleguen los datos.

## Cómo se capturó (y lo que enseñó)

- Mismo método que 228-14: iframes de 390 px del mismo origen, un PNG de Chrome por grupo, `execFile` asíncrono, sesión de mentira (JWT) y `OK-apagado` al final. Cada pantalla abre su ruta, espera su selector, toca hasta el cierre cuando hace falta, baja el scroll y mide rectángulos.
- **Defecto de Chrome headless (nuevo):** si un iframe queda pegado al borde de abajo de la ventana, el PNG no trae la barra de abajo del layout (`position: fixed`) aunque esté en el DOM y visible (`formatos-5` y `portada-apagado`; los rectángulos medidos estaban bien y el PNG no). Solución: 200 px libres debajo de la última fila, más un chequeo automático del color de la barra en cada PNG (si no está pintada la pantalla cuenta como falla y se reintenta, tope de 3). Dos intentos con un iframe «de relleno» no sirvieron y se sacaron. Con todo esto, las 20 + 8 salieron con barra.
- Al terminar: sin `chrome.exe` del perfil, sin servidores en 9228/9229, sin `__capturas-228.html` en `el-templo-app/public/`, `git status --short` limpio.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: el plan no abre superficie nueva (el catálogo ya existía y es del gimnasio; los textos se interpolan escapados; los links van por nombre de ruta interna, con test).

## Para Franco

- Mirar en el UAT: los textos [BORRADOR] de arriba, los nombres Hip Thrust / Nordic Curl / Quad Curl, y los 4 links del cierre (I, II, V, VI: ver «Desvíos» 3 si prefiere otros).
- Corregir en el catálogo de formatos: AMRAP («Completá…») y Stretching («prescripción»), que la 0393 no cambió.
- Las capturas están en `.docs/capturas-228/metodo/` y `.docs/capturas-228/agora-encuentros/` (fuera del repo, no se commitean); los comandos están en `recorridos/README.md`.

## Self-Check: PASSED

- Archivos creados existen (`metodo-listas.ts`, `metodo-lista-loader.ts`, `metodo-nav.ts`, `MetodoLista.vue`, las dos páginas, los cuatro tests y los cinco `.cjs`); commits `581fe584f`, `3abe6ae24`, `af6522299` y `339ec140d` presentes en `feat/primer-mes`.
- P, R, D y router-guard sin cambios en sus archivos.
