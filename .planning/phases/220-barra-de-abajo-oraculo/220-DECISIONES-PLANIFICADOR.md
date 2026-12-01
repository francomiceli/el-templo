# Fase 220 — Decisiones que tomó el planificador

Para que Franco las revise. Las decisiones de Franco (D-01 a D-20) están en `220-CONTEXT.md` y el diseño en
`220-UI-SPEC.md`; acá no se repiten. En los planes se citan como "DP-n". Franco estaba ausente y pidió plan y
ejecución sin frenar: en cada duda se eligió lo más conservador y lo más parecido a lo que la app ya hace.

**Las que conviene mirar primero** (cambian algo que el alumno ve o el orden del trabajo): DP-11, DP-17, DP-18,
DP-20, DP-27, DP-31, y la tabla de las 20 propuestas del UI-SPEC al final.

## Tomadas por el orquestador antes de planificar

1. **La fase toca solo la app de alumnos (`el-templo-app`).** Sin cambios en la API ni en el admin, y sin
   migración. Opciones: (a) solo app; (b) sumar además un destino de avisos "Oráculo" para que el staff pueda
   mandar un aviso a la portada. Se eligió (a): el destino nuevo toca tres archivos espejo y cuatro tests de
   la API, y una app ya publicada que reciba ese destino no lo conoce. Queda como idea (propuesta 13 del
   UI-SPEC), no entra.
2. **No se renombra ninguna dirección.** La portada de Oráculo es la que ya existe
   (`/training/guia/inicio`, nombre `guia-inicio`). `/planes`, `/training/guia`, `/training/guia/cuerpo` y
   `/empeza-aca` siguen igual. Por qué: hay avisos ya enviados, plantillas, la bandeja histórica y apps
   publicadas que apuntan a esas direcciones. Ejemplo: un aviso "te cargaron un plan" de hace un mes sigue
   abriendo Planes. Ágora estrena `/agora`.
3. **El botón Oráculo queda marcado en la portada, en las historias, en Tus músculos y en Planes.** Entrenar
   conserva su excepción (no se marca dentro de la guía).
4. **Los datos de la tarjeta de planes salen de un lugar compartido (`usePlanSummaryStore`)** que usan la
   tarjeta y la pantalla de Planes. La tarjeta nunca marca "visto" (D-13): eso lo sigue haciendo Planes al
   abrirse. El punto de la tarjeta sale de la misma fuente que el del botón (`planStatus.hasUnseenPlanUpdate`),
   así nunca se contradicen.
5. **Tests sin instalar nada.** La app no tiene con qué montar un componente en un test, así que la lógica se
   saca a funciones puras con test (barra, punto, apertura automática, modelo de la tarjeta) y lo que haya que
   fijar de un `.vue` se prueba leyéndolo como texto (el método de la 219.1). Sumar `@vue/test-utils` sigue
   siendo decisión de Franco.
6. **Interruptor `ANATOMIA_ALUMNOS_ENABLED`.** La portada existe siempre, porque lleva la tarjeta de planes.
   Apagado, se oculta solo la tarjeta "Tus músculos" (y sus pantallas siguen sin existir, como hoy). Hoy está
   prendido en todos los entornos, así que para el alumno no cambia nada.
7. **La elección provisoria queda aislada.** Franco todavía no eligió variante del sketch 042. La tarjeta de
   planes es un solo componente (`OraculoPlanCard.vue`), el título es un bloque aparte en la página y los dos
   íconos son dos nombres en la lista de botones. Cambiar cualquiera de las tres cosas es tocar un solo lugar.
8. **Todos los textos nuevos viven en `src/constants/oraculo-copy.ts`**, incluidos los que cambian por nombrar
   las pestañas viejas (salvo los dos de las historias, que viven en el archivo de contenido de las historias,
   como dice el UI-SPEC).
9. **La línea de base de errores de tipos se rehace al empezar** (`220-TYPECHECK-BASELINE.md`). Cada plan
   compara contra esa lista por archivo y código de error, no por número de línea.
10. **Sin subir la versión de la app, sin push, sin instalar y sin SSH.**
11. **La portada scrollea.** Con la variante B y el título, la portada no entra en una pantalla en casi ningún
    teléfono (hoy la portada de Guía entra entera). Se implementa así, con las dos tarjetas de hoy enteras.
    La comprobación en un teléfono angosto (360 px) queda en el UAT de Franco: no se le pide a un ejecutor que
    levante un navegador. **Franco: es lo primero que conviene mirar.** Si no va, las salidas son sacar el
    título o pasar a la variante A.

## Tomadas por el planificador

### La tarjeta de planes

12. **Para que la tarjeta diga lo mismo que "Tu plan", el modelo de "Tu plan" suma datos y la tarjeta solo los
    lee.** El UI-SPEC dejaba dos caminos: (a) exportar tres funciones privadas del modelo y que la tarjeta
    vuelva a calcular días y saldos con ellas; (b) que el modelo de "Tu plan" exponga datos nuevos (el rango
    de fechas solo, los días que quedan, el saldo de clases, si está en pausa o por vencer, y la fecha en que
    venció el último plan). Se eligió (b): con (a) quedaban dos archivos calculando lo mismo. Con (b) la
    tarjeta no puede conocer el "3" de "por vencer" ni armar una fecha aunque quiera. Los datos nuevos se
    suman sin tocar los que ya había: la pantalla de Planes no cambia.
13. **La pantalla de Planes pide el resumen a través del lugar compartido, pero se sigue dibujando igual que
    hoy.** Opciones: (a) Planes pide por su cuenta y además copia el resultado al lugar compartido; (b) Planes
    lee todo del lugar compartido y pierde su estado propio; (c) Planes pide a través del lugar compartido y
    conserva su estado de pantalla. Se eligió (c): hay un solo camino para pedir el resumen, y no se toca la
    regla que decide qué muestra Planes (`resolvePlanesView`, con sus tests). Si la portada ya tiene un pedido
    en camino y el alumno toca la tarjeta, Planes espera ese mismo pedido en lugar de mandar otro.
14. **Una falla al cargar el resumen se sigue reportando como hoy desde Planes** (queda en el registro de
    errores). Desde la portada queda solo como advertencia: la tarjeta lleva a Planes, y si ahí también falla,
    Planes lo reporta. Por qué: una mala señal en la portada no debería duplicar los reportes.
15. **Si la carga falla y había un resumen anterior en memoria, la tarjeta lo sigue mostrando.** Solo dice "No
    pudimos cargar tu plan" cuando no hay nada que mostrar. Si falla y además todavía no llegó el perfil, se
    muestra el error (no el esqueleto).
16. **La tarjeta solo dibuja: recibe lo que tiene que mostrar y avisa cuando la tocan.** La página es la que
    pide los datos, calcula el modelo y navega. Así, pasar a la variante A o C es reescribir un archivo sin
    tocar datos ni navegación.
17. **El punto de "plan cargado" se ve en la tarjeta en todos sus estados**, también mientras carga, con error
    o sin plan activo. Por qué: si el botón Oráculo tiene el punto y adentro ninguna tarjeta lo muestra, el
    alumno no sabe a dónde ir (D-12). El texto "Te cargamos un plan nuevo" sale solo cuando hay un plan actual
    o uno próximo que mostrar. **Franco: mirar.**
18. **Al entrar a Oráculo la app vuelve a pedir el estado del alumno si tiene más de 15 segundos**, igual que
    hace al entrar a Mi Templo, Entrenar y Perfil. Por qué: el punto sale de ese estado. Ejemplo: recepción
    carga un plan mientras el alumno tiene la app abierta en Reservas; al pasar a Oráculo, el punto aparece.
    Sin esto aparecería recién al pasar por Mi Templo. Costo: un pedido más al entrar a Oráculo, compartido
    con el resto de la app. **Franco: mirar.**

### La barra

19. **Un botón se marca por dirección completa o por lo que cuelga de ella** (`/planes` y `/planes/algo`), no
    por comienzo de texto (hoy `/planesXYZ` también marcaría Planes). No hay ninguna dirección real a la que le
    cambie el resultado; es para que el caso borde quede explícito y con test.
20. **Ágora se construye antes de cambiar la barra.** El orquestador sugería barra primero y Ágora después.
    Se invirtió: si la barra cambia primero, entre un plan y el siguiente el botón Ágora lleva a "página no
    encontrada". Con este orden, cada plan deja la app usable. El orden queda: datos y textos, lógica de la
    barra, modelo de la tarjeta, tarjeta y portada, Ágora y caminos de vuelta, barra, verificación.
    **Franco: es solo orden de trabajo, no cambia el resultado.**
21. **El archivo de la portada conserva su nombre (`GuiaHomePage.vue`)** y sus clases de estilo. Lo nuevo usa
    clases `oraculo__*`. Por qué: renombrar el archivo ensucia la revisión del cambio y no le cambia nada al
    alumno. Queda como limpieza posible junto con la 221.
22. **La regla "alumno nuevo que todavía no abrió Empezá acá" se escribe una sola vez** (`isIntroPending`) y la
    usan el punto (D-14) y la apertura automática.
23. **El punto dentro de las tarjetas es un componente chico (`NoveltyDot.vue`)** con el punto y la palabra
    "Novedad" para lector de pantalla. El aspecto del punto vive en un solo estilo compartido
    (`pd-novelty-dot`), que también usa la barra.
24. **El caso "interruptor apagado" se prueba con las rutas reales y el interruptor simulado en el test**, más
    un test que lee la portada y comprueba que solo "Tus músculos" depende del interruptor. No se inventó una
    función para envolver un sí/no.
25. **El botón marcado de la barra y del riel lleva `aria-current="page"`** (propuesta 20) y cada botón se
    identifica por un nombre fijo (`key`), no por su dirección.
26. **El punto de "plan cargado" no mira el rol**, igual que hoy. El de "Empezá acá" sí: solo alumnos.

### Ágora, vueltas y textos

27. **El botón del último slide de las historias pasa a "Ir a Oráculo" y lleva a la portada** (propuesta 9).
    Hoy dice "Ver la Guía" y reinicia las historias. El código que reiniciaba queda como guarda (por si algún
    slide futuro apunta a la pantalla en la que ya se está) con su comentario actualizado. **Franco: mirar el
    texto.**
28. **El módulo de Planes no cambia de nombre interno** (`label: 'Planes'` en su manifiesto, que nadie lee).
    El módulo nuevo de Ágora toma su ícono de la lista de botones, no lo repite.
29. **En el último plan se corre una vez la suite completa de tests de la app.** Son tests puros (sin base de
    datos) y tardan poco; no son los de integración de la API, que siguen quedando para CI.
30. **Los dos textos de las historias que cambian quedan escritos en el archivo de contenido de las
    historias**, como pide el UI-SPEC, y un test comprueba que el nombre coincide con el de la barra.

### Agregada al escribir el plan de la portada

31. **A las dos tarjetas de hoy se les toca una cosa más de estilos, sin cambio de aspecto buscado.** Hoy su
    contenido ocupa todo el alto porque la portada tiene un alto definido (entra en una pantalla). Cuando la
    portada scrollea, el alto de cada tarjeta sale de su mínimo (248) y esa cuenta deja de funcionar: el botón
    "Ver la guía" o "Explorar" podía quedar despegado del borde de abajo. Opciones: (a) dejarlo como está y
    verlo en el UAT; (b) cambiar cómo se reparte el alto adentro de la tarjeta para que no dependa de eso. Se
    eligió (b), porque un ejecutor no puede abrir un navegador para comprobar (a). Es la cuarta y última
    excepción al "no se tocan" de D-07; las otras tres son el alto mínimo, el punto al lado de "Empezá acá" y
    ocultar "Tus músculos" con el interruptor apagado. **Franco: mirar en el UAT que las dos tarjetas se vean
    como antes.**

### Agregada en la revisión del plan

32. **Un pase con saldo de clases que vence hoy dice "Vence hoy" y muestra el saldo en el reloj.** El UI-SPEC
    no fijaba ese cruce. Opciones: (a) que la línea diga el saldo ("Te quedan 3 de 8 clases") y "vence hoy" no
    aparezca; (b) que la línea diga "Vence hoy" y el reloj muestre las 3 clases. Se eligió (b): es lo que sale
    de aplicar las reglas del UI-SPEC tal cual, y coincide con la tarjeta "Tu plan" de adentro, que para ese
    caso muestra las dos cosas (el saldo y, en el período, "vence hoy"). El botón dice "Ver planes", porque un
    pase especial nunca dice "Renovar". Tiene su test.

## Las 20 propuestas del UI-SPEC

Todas entran tal cual salvo la 13. Los textos marcados [BORRADOR] son nuevos y Franco no los vio.

| # | Propuesta | Estado | Dónde |
|---|---|---|---|
| 1 | La portada scrollea, con las dos tarjetas de hoy enteras (alto mínimo 248) | Se implementa tal cual. Verificación en 360 px: UAT (DP-11) | Plan 04 |
| 2 | Textos de la tarjeta por estado (nombre del plan como título, "3 clases por semana", días en el reloj) | Se implementa tal cual | Planes 03 y 04 |
| 3 | "Te cargamos un plan nuevo" [BORRADOR] | Se implementa tal cual | Planes 01 y 03 |
| 4 | "Renovar" solo con "Vence pronto" sin próxima cargada, o sin plan activo | Se implementa tal cual | Plan 03 |
| 5 | Estados que el sketch no dibujó (pausa, sin fecha de fin, hoy sin plan con próxima, pase con saldo, vence hoy, cargando, error) y sus íconos | Se implementa tal cual | Planes 03 y 04 |
| 6 | Plan vencido: tarjeta oscura con ícono, sin "0 días" | Se implementa tal cual | Planes 03 y 04 |
| 7 | Colores de la tarjeta llevados a contraste AA | Se implementa tal cual | Plan 04 |
| 8 | Bajada "Tu plan, la guía y tus músculos." [BORRADOR] | Se implementa tal cual | Planes 01 y 04 |
| 9 | Último slide: "Ir a Oráculo" [BORRADOR], lleva a la portada | Se implementa tal cual (DP-27) | Plan 05 |
| 10 | Historia "Todo en tu bolsillo": el punto "Planes" pasa a "Oráculo" [BORRADOR], sin punto para Ágora | Se implementa tal cual | Plan 05 |
| 11 | "Ver en Planes" de Perfil pasa a "Ver planes" | Se implementa tal cual | Plan 05 |
| 12 | Rótulo "Tu plan" fijo, también para quien nunca tuvo plan | Se implementa tal cual | Plan 03 |
| 13 | Destinos de avisos del admin: sin cambios | **No entra nada**: ni etiquetas nuevas ni destino "Oráculo" (DP-1). Queda como idea | — |
| 14 | La página de un encuentro sigue sin marcar ningún botón | Se implementa tal cual (con test). Lo decide la 221 | Plan 02 |
| 15 | El enlace "Oráculo" de Planes va siempre a la portada | Se implementa tal cual | Plan 05 |
| 16 | Punto con dos novedades: "Novedades: plan cargado y Empezá acá" [BORRADOR] | Se implementa tal cual | Planes 01 y 02 |
| 17 | Error de carga sin reintento propio (la tarjeta lleva a Planes) | Se implementa tal cual | Planes 03 y 04 |
| 18 | Íconos de la barra a 24 px | Se implementa tal cual | Plan 02 |
| 19 | Textos de Ágora provisoria (los del sketch) | Se implementa tal cual | Planes 01 y 05 |
| 20 | `aria-current="page"` en el botón marcado | Se implementa tal cual (DP-25) | Plan 06 |
