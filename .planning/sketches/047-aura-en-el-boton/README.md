---
sketch: 047
name: aura-en-el-boton
question: "¿Cómo se ve y cómo responde el botón de anotarse a un encuentro cuando el Aura está EMBEBIDA en el botón (su material, su borde, su luz, su etiqueta) y no flotando encima? ¿Y qué palabra lleva?"
winner: "A"
tags: [app, aura, encuentros, mi-templo, agora, boton-asisto, animacion, microcopy, accesibilidad, uat-comunidad-2]
---

# Sketch 047: El Aura en el botón

Franco, tras ver el 045 y el 046: "buenas ideas, pero tendrían que estar como EMBEBIDAS EN EL BOTÓN, no sobre él". Este sketch toma eso como regla: el Aura es parte del botón. Son tres direcciones, no diez, y cada una está resuelta como una secuencia de estados completa y medida.

## Ronda 2 (2026-12-02): "Sumaste" en vez de "Vas"

Pedido de Franco: la pastilla de confirmado dice **"Sumaste ✦5"** en vez de "Vas ✦5". Ya está en el sketch, en las tres direcciones y en la barra de la página.

- **Sin Aura** puse "Te sumaste": "Sumaste" sin número queda cortado (¿sumaste qué?). Decisión mía, para confirmar.
- **El botón no puede ser más angosto que "Sumaste ✦5"**: 139 px con letra normal. "Me sumo" no cambia en A ni en C (152 y 157 px); en B pasa de 133 a 139. Con "Voy" el botón pasa de 111 a 139. Medido otra vez: las 36 combinaciones por dirección entran, con 44 px de alto.
- **A favor**: con "Me sumo" el botón conjuga solo ("Me sumo" y después "Sumaste") y es la misma palabra del Aura en toda la app.
- **Para mirar en la prueba de 5 segundos**: "Sumaste ✦5" dice lo que ganaste, pero no dice tan directo "estás anotado" como "Vas". La segunda parte de la prueba pregunta justo eso ("¿quedaste anotado?"): si no contestan que sí los 5, hay que volver a "Vas" o probar "Te sumaste ✦5".

## Ronda 3 (2026-12-02): "Yo también" en la tarjeta, palabra directa en el encuentro

Idea de Franco: le gusta "Yo también", pero dentro del encuentro pondría otro texto, tipo "Asisto". Está en el sketch y es lo que se ve al abrir (controles "Palabra en la tarjeta" y "En la página (y sin anotados)").

- **Tarjeta** (Mi Templo y Ágora), con anotados: "Yo también". El botón está pegado a las caras y al "132 van": ahí se entiende.
- **Página del encuentro** (botón ancho, solo, al pie): la palabra directa. Es también el respaldo de la tarjeta cuando todavía no hay anotados: así son dos palabras y no tres.
- **Confirmado**, igual en los dos lugares: "Sumaste ✦5".
- **Nombre para el lector de pantalla** en la tarjeta: "Yo también voy. Sumás 5 de Aura" (la palabra sola no dice qué hace).

Las cuatro palabras, a favor y en contra:

| Palabra | A favor | En contra |
| --- | --- | --- |
| Asisto | Dice sola qué pasa al tocar. Igual en Argentina y España. Sirve en cualquier lugar | Suena a planilla: nadie lo dice hablando. No se apoya ni en la gente ni en el Aura |
| Me sumo | Pertenencia. Es el verbo del Aura y conjuga con "Sumaste ✦5". Se entiende sola | Puede sonar a adherir más que a ir en persona. El doble sentido (me uno / sumo puntos) puede confundir a algunos |
| Voy | La más corta y la que la gente dice. Es una promesa. Conjuga con "132 van" | Es la palabra de cualquier app. No conjuga con "Sumaste" |
| Yo también | La única que usa a los demás como motivo: se lee junto con las caras y el contador | Sola no dice qué hace. No existe sin anotados. La más larga. Cambia el día que se anota el primero |

Lo que la idea resuelve: el contexto (la palabra corta va donde hay caras al lado) y la medición (ver "Plan de prueba": queda una sola diferencia entre los grupos).

Lo que queda en contra, medido: a 360 px "Yo también" no entra al lado del contador en A (170 px) ni en C (174 px) y el botón baja a un renglón propio; la tarjeta crece unos 36 px. En B entra (151 px). A 390 y 412 px entra en las tres. Y la misma acción tiene dos nombres según la pantalla.

Palabra directa: "Asisto" mientras dure la prueba (deja una sola diferencia entre los grupos); después se puede probar "Me sumo" en ese lugar.

## Ronda 4 (2026-12-02): el "+5" de la punta, más grande

De un análisis externo que Franco trajo (elige A, igual que acá) se tomó un solo ajuste: el "+N" de la punta de A pasa de 15 a 18 px. La punta sigue midiendo 39 px, así que el botón no se ensancha (medido otra vez: mismas medidas, todo entra). El color ya era el del número de la ficha (`$pd-aura-deep`, 6,46 : 1 sobre el marfil).

Descartado de ese análisis: el botón oscuro como estado confirmado (decisión de Franco: la app ya usa la pastilla salvia para "hecho") y que el "+5" vuele a la ficha (sería un objeto aparte del botón, lo contrario del pedido). Pendiente si algún día se elige B: en reposo muestra "✦5" sin el "+", igual que la marca de confirmado, y por eso puede leerse como "ya hecho".

## Ronda 8 (2026-12-02): elegida A, con más aire en la ficha

**Franco eligió A (la ficha que te llevás).** Ajustes pedidos, ya en el sketch:

- La ficha pasa de 32 a 34 px de alto y de 8 a 10 px de aire a cada lado del número.
- El "+5" pasa de 18 a 19 px. La palabra sigue en 15 px y ocupa tres veces más ancho: el número se lee primero como premio, pero no le gana a "Yo también".
- El marco de terracota alrededor de la ficha queda parejo: 5 px arriba, abajo y a la derecha en la tarjeta; 7 px en el botón ancho de la página.
- Medidas nuevas: "Yo también" 177 px (antes 172), "Me sumo" 160 px, "Voy" 139 px. A 390 y 412 px entra al lado del contador; a 360 px "Yo también" baja de renglón, igual que antes.

Lo elegido hasta acá: dirección A con ficha, sin espera del servidor; "Yo también" en la tarjeta cuando hay anotados; palabra directa ("Asisto" durante la prueba) en la página y sin anotados; "Sumaste ✦N" al confirmar ("Te sumaste" sin Aura).

## Ronda 7 (2026-12-02): A′, el degradé

Idea de Franco: un degradé del terracota al blanco, sin "un botón dentro de otro botón". Está en el sketch como **A′**, al lado de A (son cuatro teléfonos; en pantallas angostas el cuarto baja de fila).

- El terracota se funde en el marfil del Aura hacia la derecha y el "+5 ✦" va escrito sobre esa luz. Un filete dorado fino aparece junto con el marfil y le da borde al extremo claro contra el blanco de la tarjeta.
- **El degradé es corto: 22 px**, lo que hay entre la palabra y el número. No puede ser más largo: el blanco de la palabra deja de leerse apenas el terracota se aclara (tolera menos de un 5 % de marfil), y el número necesita al menos un 80 % de marfil detrás. Por eso la palabra queda entera sobre terracota (4,93 : 1) y el número entero sobre marfil (6,46 : 1).
- Mismo comportamiento que A: sin espera; al soltar, el número sale por arriba, baja la cortina salvia con "Sumaste" y entra "✦5". Si el servidor falla, vuelve.
- Medidas: 10 px más ancho que A con ficha ("Yo también" 182 px contra 172; "Me sumo" 164 contra 155), por el espacio que ocupa el degradé. Todo entra; a 360 px "Yo también" baja de renglón igual que en A.
- Verificado: reposo, tira del toque, baja, secuencia en vivo con éxito y con falla, solo `transform` y `opacity`. El degradé usa una máscara fija (`mask-image`, con prefijo `-webkit-` para iPhone): falta verla en un iPhone.

A favor de A′: es una sola pieza, más limpia, y no hay riesgo de que se lea como dos botones. En contra: el premio deja de ser un objeto y pasa a ser una zona iluminada del botón; al tocar "sale un número", no "te llevás una ficha". Y el parecido con el contador de Aura es menor (comparten el color, no la forma).

## Ronda 6 (2026-12-02): sin el aro oscuro de la ficha

Pedido de Franco. La ficha de A ya no lleva el aro oscuro alrededor (el "hueco" de la ronda 5). Queda el filete dorado fino, que es el mismo del contador de Aura, y una sombra suave que la asienta sobre el terracota. Así la ficha y el contador se ven como el mismo objeto. Mirado en reposo y en la tira del toque.

## Ronda 5 (2026-12-02): la ficha que te llevás, sin espera

Dos criterios de Franco que cambian el peso de todo lo anterior:

1. **La intención primaria es antes del toque**: que el premio se vea como un objeto que te llevás. Lo posterior importa menos, porque una vez que alguien se anota es raro que se baje.
2. **No complicarlo esperando la respuesta del servidor.**

Con eso, la variante nueva de A (control "Punta de A: Ficha que te llevás", es lo que se ve al abrir; la anterior sigue en "En diagonal (la carga)"):

- **Reposo**: el premio es una ficha de marfil con borde dorado, del mismo material que el contador de Aura, puesta dentro del botón (en la ronda 6 se le sacó el aro oscuro del hueco). Sigue embebida, pero se lee como un objeto. El terracota la rodea por los cuatro lados, así que no parece un botón partido en dos.
- **Invitación**: la ficha da un saltito en su engarce (3 px, 350 ms), la chispa titila y un reflejo la cruza. 1, 2 o 3 veces según el Aura, y se calma.
- **Presión**: el botón baja y la ficha se despega 3 px, con sombra: anticipa que te la llevás.
- **Al soltar**, sin esperar al servidor: la ficha sale por arriba (340 ms, sube 38 px y se desvanece), baja la cortina salvia con "Sumaste" (260 ms, a los 200) y entra la marca "✦5" (a los 560). Todo termina en unos 800 ms.
- **El contador de Mi Templo** late y cuenta cuando el servidor confirma (con su animación de siempre). Es lo único que espera al servidor, y no hay que diseñar nada para esa espera.
- **Si el servidor falla** (raro): la cortina sube, la ficha vuelve a su engarce y sale el cartel de error de siempre. El contador nunca se movió.
- **Baja**: igual que antes (la marca cae, la cortina sube) y la ficha vuelve a su lugar.

Lo que hay que saber: el botón dice "Sumaste" unas décimas antes de que el servidor confirme. Hoy la app no hace eso en ningún lugar de encuentros ("nada es optimista"). El caso feo es el cupo que se llena justo en ese instante: el alumno ve "Sumaste" y enseguida el botón vuelve con el aviso. Es raro y se entiende, pero es un cambio de regla.

Verificado: tira de cuadros del toque, la baja y la invitación mirada cuadro por cuadro; secuencia en vivo con red normal y con falla; solo `transform` y `opacity`; contraste igual que A (blanco sobre terracota 4,93; número de la ficha 6,46; con el reflejo 4,97). Medidas: "Yo también" 172 px, "Me sumo" 155 px (2 o 3 px más que la punta en diagonal); a 360 px "Yo también" sigue bajando de renglón.

**Para implementarla es bastante más simple que "la carga"**: la palabra va escrita una sola vez, no hay capa de oro que avance ni estado de espera. Cambia el mini spec de abajo en esto:

- Capas: `mat--terra`, `face--rest` (palabra + hueco con una copia invisible de la ficha, para el ancho), `curtain` (salvia, con "Sumaste ✦N"), y la ficha fuera de la caja recortada para que pueda salir por arriba.
- Fases: `press`, `reward`, `leave`. No hay `charge` ni `hold`. `reward` arranca al soltar; si `attend` devuelve error, `leave`.
- Animaciones: `tokHop` (invitación), `tokLift` 100 ms `ease-out`, `tokTake` 340 ms `cubic-bezier(.3, 0, .6, 1)` con 40 de retraso, `curtainIn` 260 ms `cubic-bezier(.2, .8, .2, 1)` con 200 de retraso, `rollIn` de la marca 240 ms con 560 de retraso, `tokBack` 240 ms con 300 de retraso. Golpe y anillo, los mismos.
- `ctaMove` se achica: ya no hace falta distinguir "pedido en curso"; alcanza con "el usuario tocó" (reward) y "volvió el error" (leave).

## Cómo verlo

Desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/047-aura-en-el-boton/index.html`

- **Navegar los estados**: tres teléfonos (A, B, C). Tocá cualquier botón para ver la secuencia entera. La fila "Estado" deja los tres quietos en un estado. Controles: Aura 0/1/2/5, palabra, caso (abierto, con cupo, sin anotados, cupo lleno, reservable), ancho 360/390/412, letra normal o grande, red (rápida, normal, lenta, falla) y movimiento completo o reducido.
- **Tira de cuadros**: el toque cuadro por cuadro (cada 70 ms), la baja y la invitación. Cada cuadro es el botón real pausado en ese instante, no un dibujo.
- **Medidas**: el contraste de cada letra en cada estado, qué propiedades se animan y cuánto mide el botón en cada ancho. Las tres tablas las calcula la página al abrirse.
- **La palabra y la prueba**: las candidatas y el resumen de la prueba.

## Lo que encontré en el código y condiciona el diseño

1. **Hay una espera real entre el toque y la confirmación.** Nada es optimista (`useEncuentroActions.ts:27`): el botón queda cargando hasta que el servidor contesta, y son dos viajes, no uno: anotar y volver a pedir la tarjeta (`useEncuentrosStore.ts:113-117`). El diseño usa esa espera como anticipación en vez de taparla con una ruedita.
2. **Hoy la ruedita borra la palabra.** `:loading` de Quasar reemplaza el texto del botón por un indicador. Con la regla "la etiqueta legible en todo momento" eso no sirve: en las tres direcciones la espera se muestra con el propio material del botón y la palabra sigue a la vista.
3. **Anotarse a un encuentro hoy NO mueve la ficha de Aura de Mi Templo.** El servidor excluye a propósito los encuentros del festejo de Aura (`celebration-service.ts:70-76`, decisión DP-9 de la fase 219) y la ficha solo cambia si se vuelve a pedir el perfil. Para que "el Aura entre a tu contador" hace falta un cable chico nuevo (está en el mini spec). El sketch reusa la animación que la ficha ya tiene: latido de 1,1 s, "+N" que sube 1,4 s y conteo (`AuraChip.vue:73-162`, `useAuraCelebration.ts:25-38`).
4. **Ya existe un botón dorado**: "Dale Aura a un compañero" (`TodayCard.vue:454-482`), con un comentario que dice que es "la ÚNICA excepción a nunca dorado en botones". Este diseño sería la segunda excepción. Es coherente (los dos son botones que mueven Aura), pero es una regla escrita que hay que cambiar a conciencia.
5. **El destello actual de los botones baja el contraste de la palabra.** `pd-cta` pasa una banda blanca al 28 % por detrás del texto cada 5 segundos, para siempre: en ese instante el blanco sobre terracota cae a 2,93 : 1 (menos de 4,5). Además anima `left`, que obliga al navegador a recalcular posiciones. No lo toco (es de toda la app), pero las tres direcciones lo reemplazan en este botón por una luz que nunca pasa por detrás de la palabra.
6. **La vibración está a medio instalar.** `@capacitor/haptics` figura en `el-templo-app/package.json:29` pero no en `src-capacitor/package.json`, y no se usa en ningún archivo. Para usarla hay que sumarla al proyecto nativo, sincronizar y sacar builds nuevos de tienda. La propongo, no la instalé.
7. **No hay línea de base.** Los encuentros no están en producción: `origin/master` no tiene el módulo (`git ls-tree origin/master` da 0 archivos en `modules/encuentros/`); viven en `origin/staging` desde el 2026-12-02. No hay vía local de lectura de datos reales, así que abajo queda la consulta.

## Las tres direcciones

| | A · La carga | B · Filo de luz | C · El relieve |
| --- | --- | --- | --- |
| Material | Terracota de siempre + punta de marfil y oro (el material de la ficha de Aura) | Placa de bronce oscuro con filete dorado | Terracota con un nicho tallado y el número dorado, grande |
| Dónde vive el Aura | En el relleno: la punta es la parte visible de una capa de oro que llena el botón | En la luz que recorre el borde | En el relieve: el "+N" de fondo de la 220.1, metido adentro del botón |
| Invitación | La chispa titila y un reflejo cruza solo la punta | La luz da una vuelta al borde | Una luz roza el nicho y el número se enciende mientras pasa |
| Espera | El oro avanza de derecha a izquierda (320 ms) y queda lleno; la palabra se lee en tinta donde ya hay oro y en blanco donde no | La luz gira sin parar y la placa entra en calor | El número queda a media luz y respira |
| Recompensa | Golpe de luz, el "+N" sube y sale, la palabra rueda a "Sumaste" | Todo el filete se enciende, el número salta y la placa se da vuelta | El número se enciende del todo, salta, sube, y baja una cortina salvia |
| Riesgo | La más trabajosa de implementar (dos copias de la palabra) | Botón oscuro: distinto a todos los demás botones de la app | Con poca luz el nicho puede leerse como un segundo botón |

**Recomendada: A · La carga.** Por cuatro razones que se pueden comprobar en el sketch:

1. Es la única donde la espera del servidor tiene sentido propio: el oro "viaja". Si el servidor falla, el oro vuelve a la punta y no hay premio: la falla se entiende sin leer el cartel.
2. Con Aura 0, cupo lleno o reservable, el botón es el terracota de siempre, sin cambios: la familia de botones no se rompe.
3. El contraste se cumple por construcción: cada letra está, entera o partida por la mitad, en blanco sobre terracota (4,93) o en tinta sobre marfil (6,46). No hay ningún instante de mezcla.
4. La punta es la pastilla "+N ✦" que el festejo de Aura ya usa (`AuraCelebrationCard.vue:199-215`) y el marfil de la ficha: el alumno ve el mismo objeto en el botón y en su contador.

B es la más vistosa y la de mejor contraste (10,7 : 1), pero cambia el color del botón principal. C es la más barata de construir y la más fiel a lo que Franco ya aprobó en el 044 (el número de fondo).

## La secuencia de estados

Los tiempos son los del sketch, en milisegundos. "Curva" es cómo acelera y frena el movimiento.

| Estado | Qué pasa (dirección A) | Duración | Curva |
| --- | --- | --- | --- |
| Reposo | Nada se mueve | | |
| Invitación | La chispa titila (crece 1,5 veces y gira) y un reflejo cruza la punta. Empieza 1,2 s después de que la tarjeta entra en pantalla, se repite cada 5 s y se calma: 1 vez con Aura 1, 2 veces con Aura 2 o 3, 3 veces con Aura 4 o 5 | 500 ms la chispa, 700 ms el reflejo | chispa `cubic-bezier(.3, 1.6, .5, 1)` (la del sello de antigüedad) |
| Presión | El botón se achica a 0,97 | 100 | `ease-out` |
| Carga | El oro avanza hasta llenar el botón. Dura siempre lo mismo aunque el servidor conteste antes | 320 | `cubic-bezier(.3, 0, .2, 1)` |
| Espera | Botón lleno de oro; un reflejo lo cruza cada 1,1 s y la chispa respira. Dura lo que tarde el servidor | | `ease-in-out` |
| Impacto | Golpe de escala (1,02 con Aura 1; 1,05 con Aura 5), destello blanco y un anillo dorado que se abre | 400 el golpe, 240 el destello, 520 el anillo | golpe `cubic-bezier(.2, 1.3, .4, 1)` (la de la tarjeta de festejo) |
| El "+N" sale | Sube y desaparece por arriba, recortado (no se funde) | 300, empieza a los 60 | `cubic-bezier(.5, 0, .8, .4)` |
| Cambio de palabra | "Me sumo" sale por arriba y "Sumaste" entra por abajo, con el mismo reloj | 200, empieza a los 200 | `cubic-bezier(.4, 0, .2, 1)` |
| Marfil a salvia | El fondo pasa a la pastilla salvia de "Sumaste" y la sombra se va | 220, empieza a los 400 | lineal |
| La ficha de Mi Templo | Late, le sube el "+N" y cuenta. Es la animación que ya existe | arranca a los 450; 1.100 el latido | la que ya tiene |
| Marca ganada | "✦5" entra en la pastilla y la chispa titila una vez | 240, empieza a los 560 | `cubic-bezier(.2, .8, .2, 1)` |
| Confirmado | Pastilla salvia "Sumaste ✦5", quieta, del mismo ancho que el botón (nada salta de lugar) | | |
| Baja | La marca "✦5" cae y desaparece; a los 240 ms el botón vuelve de un corte y se asienta. La ficha resta sin festejo | 240 + 220 | caída `cubic-bezier(.5, 0, .8, .4)` |
| Falla | El oro vuelve a la punta y aparece el cartel de error de siempre | 240 | `cubic-bezier(.5, 0, .8, .4)` |

Del toque a "Sumaste" con la marca puesta: unos 800 ms después de la respuesta del servidor. La ficha termina de contar más tarde (hasta 1,5 s con Aura 5), cuando el botón ya está quieto.

### Los casos

- **Aura 0**: el botón de siempre, sin dorado, igual en las tres direcciones. En la espera se oscurece un 16 % y respira; al confirmar baja la cortina salvia con "Te sumaste" (sin número, "Sumaste" solo queda cortado). Sin anillo, sin golpe, sin ficha.
- **Aura 1 contra Aura 5**: cambia el número y cambia cuánto festeja. Con 1: una sola invitación, golpe de 1,02, anillo al 35 %, destello al 15 %, un paso de conteo. Con 5: tres invitaciones, golpe de 1,05, anillo al 95 %, destello al 75 %, cinco pasos. Un +1 no promete de más.
- **Cupo lleno**: botón secundario "Lista de espera", sin Aura (el Aura llega recién al conseguir lugar, como hoy). Al anotarse baja una cortina arena con "Sos el 4.º en espera".
- **Reservable**: "Reservar →", sin Aura y sin secuencia: lleva a Reservas, como hoy.
- **Sin anotados**: el pie queda solo con el botón, a la derecha.
- **Movimiento reducido**: no se mueve nada. Cada estado tiene su pose quieta: en la espera el botón queda lleno de oro, al confirmar aparece "Sumaste ✦5" y la ficha salta al total (lo mismo que ya hace el festejo de Mi Templo).
- **Letra del sistema grande**: el botón crece con la letra; si no entra al lado del contador, baja solo al renglón siguiente, alineado a la derecha. Medido: con "Me sumo" a 360 px y letra ×1,3 baja de renglón y sigue midiendo 44 px de alto.

## Las reglas y cómo se cumplen

| Regla | Cómo |
| --- | --- |
| Un solo brillo por pantalla | El "+N" grande y el degradé dorado del pie se van: el único dorado de la tarjeta es el del botón. La ficha de Mi Templo late recién a los 450 ms, cuando el anillo del botón ya se apagó (se ve en la tira) |
| Atención por cambio, no por movimiento perpetuo | La invitación se repite 1, 2 o 3 veces y se queda quieta. En la app: además, una vez por encuentro y por sesión |
| Solo `transform` y `opacity` | Lo comprueba la pestaña Medidas: lista las animaciones de cada estado y sus propiedades. No hizo falta `@property` |
| Contraste 4,5 : 1 o más | Pestaña Medidas, calculado. Los cambios entre un fondo oscuro y uno claro son barridos, giros o cortinas, nunca fundidos: en un fundido hay un instante en que la letra no se lee |
| Área táctil de 44 px | Pestaña Medidas: 44 px de alto en la tarjeta (48 en la página) y más de 100 de ancho en todos los casos |
| Sin dependencias nuevas | Ninguna. La vibración queda propuesta (ver punto 6 de arriba) |

## Referencias de juegos y apps

Aviso honesto: no tengo cómo bajar y medir videos cuadro por cuadro en esta sesión. Lo que sigue separa lo que tiene fuente de lo que es de memoria.

| Referencia | Anticipación | Impacto | Seguimiento | Qué tomé |
| --- | --- | --- | --- | --- |
| Corazón de "me gusta" de Twitter | Ninguna: responde en el acto | El corazón gris se achica, se abre un círculo de color y el corazón rojo salta | Motas que salen en ronda; el número rueda al nuevo | Con fuente: era una tira de 29 dibujos pasada en 0,8 s (`steps(28)`), o sea un cuadro cada 29 ms. Tomé la duración total (unos 800 ms) y el número que rueda |
| Bloque de monedas de Mario (NES) | Ninguna | El bloque salta y el contador suma en el mismo cuadro | La moneda sube girando y cae | Con fuente parcial: la animación del bloque dura 16 cuadros (unos 270 ms). Tomé que el contador responde enseguida y que el objeto sale HACIA ARRIBA del bloque |
| Rupias de Zelda | Larga solo para premios grandes (el cofre) | Sonido corto | El contador sube de a uno: cuanto más vale, más dura | De memoria, sin medir. Tomé el conteo de a uno: es lo que hace que 5 se sienta más que 1, y es lo que la ficha de Mi Templo ya hace |
| Recompensas de Hades | El premio espera en el piso con un haz | Pausa de 2 o 3 cuadros y destello | Los íconos vuelan al contador, que late | De memoria, sin medir. Tomé el orden (primero el golpe en el lugar, después el contador) y descarté el vuelo: es un objeto aparte, justo lo que Franco no quiere |
| Botón de Duolingo | El botón tiene un canto abajo: al apretar "baja" | El canto desaparece | El XP cuenta hacia arriba | De memoria, sin medir. Tomé que la presión tiene que sentirse como recorrido físico (acá, la escala a 0,97 y el nicho que se hunde en C) |

Fuentes: [How did they do that: the Twitter "like" animation](https://medium.com/@chrismabry/how-did-they-do-that-the-twitter-like-animation-2a473b658e43), [Twitter's "fave" animation](https://cssanimation.rocks/twitter-fave/), [Sprites on the web](https://www.joshwcomeau.com/animation/sprites/), [Kotaku sobre los bloques de monedas de Super Mario Bros.](https://kotaku.com/super-mario-bros-nintendo-nes-coin-block-kosmic-frame-r-1848800370).

## La palabra

Tres candidatas, las tres iguales en Argentina y en España (ninguna necesita resolverse por país):

| Palabra | Qué mueve | Por qué |
| --- | --- | --- |
| **Me sumo** (recomendada) | Pertenencia | Es sumarse a algo que ya está pasando. Y es el verbo que la app ya usa para el Aura ("Sumás 5 de Aura", "Sumaste 5 de Aura"): con el número al lado se lee de una. Mide 152 px en A: entra a 360 px sin bajar de renglón |
| **Voy** (retadora) | Compromiso | La más corta. Conjuga con lo que la tarjeta ya dice: "132 van", "Voy". El botón igual mide 139 px, porque tiene que entrar "Sumaste ✦5" al confirmar |
| **Asisto** (la de hoy) | Trámite | Correcta, pero suena a planilla. Es el punto de comparación |

**"Yo también"**: en la primera ronda la dejé afuera de la prueba. La ronda 3 (arriba) la retoma con la idea de Franco, que resuelve casi todas las objeciones. Una la retiro: dije que ensuciaba la medición y no es así, porque los dos grupos ven los mismos encuentros con la misma gente anotada.

Nota aparte: "Me prendo" y "Me apunto" quedaron afuera porque cada una sirve en un solo país. La app ya le habla de vos a todos ("Sumás", "Llegá"), también en España: no es tema de este sketch, pero conviene saberlo.

### Plan de prueba

- **Qué se compara** (actualizado en la ronda 3): "Asisto" en todos lados contra "Yo también" en la tarjeta cuando hay anotados (y "Asisto" en la página del encuentro y cuando no hay anotados). El mismo botón nuevo en los dos grupos: así se mide la palabra y no el diseño. La única diferencia entre los grupos es una palabra en un lugar.
- **Quién ve qué**: mitad y mitad, por alumno y fijo (el mismo alumno ve siempre la misma palabra). El grupo sale de una cuenta sobre el número de alumno hecha en el servidor, con el mismo método que ya usa el experimento de Estirar (`stretch-timing.ts:66`). El servidor manda la palabra junto con el encuentro.
- **Qué se mide**: de los alumnos que podían anotarse a un encuentro (mismo país, habilitados), qué proporción quedó anotada cuando empezó. Se cuenta el primer encuentro que le tocó a cada alumno durante la prueba (una medición por alumno). De control: la proporción de bajas no tiene que subir (una palabra que anota más gente que después se baja no ganó).
- **Contra qué línea de base**: no hay, porque los encuentros no salieron a producción. La línea de base es el grupo "Asisto" de la propia prueba. La consulta de abajo sirve para tenerla si se lanza antes sin prueba.
- **Cuánta gente hace falta** (alumnos por grupo, para detectar la diferencia 8 de cada 10 veces con un margen de error del 5 %):

  | Si "Asisto" anota al… | para notar +5 puntos | +8 puntos | +10 puntos | +15 puntos |
  | --- | --- | --- | --- | --- |
  | 10 % | 686 | 295 | 199 | 100 |
  | 20 % | 1.094 | 447 | 294 | 138 |
  | 30 % | 1.377 | 550 | 356 | 163 |
  | 40 % | 1.534 | 604 | 388 | 173 |

  Ejemplo: si con "Asisto" se anota 1 de cada 5 y hay 600 alumnos que pueden anotarse (300 por grupo), la prueba solo distingue una mejora de 10 puntos o más (de 20 % a 30 %). Una mejora de 5 puntos necesitaría unos 2.200 alumnos. Con una sola palabra retadora alcanza la gente; con tres grupos no.
- **Cuánto dura**: hasta juntar la cantidad de la tabla o 8 semanas, lo que pase primero. Se mira una sola vez, al final.
- **Cómo se apaga**: la palabra la decide el servidor con una clave de configuración del gimnasio (el mismo lugar donde viven los interruptores de módulos, `tenant_settings`), con tres valores: prueba, "Asisto" o "Me sumo". Apagar es cambiar ese valor: no hace falta sacar una versión nueva de la app. Las versiones viejas de la app ignoran el dato y siguen mostrando "Asisto".

### Consulta para la línea de base (solo lectura)

Para correr cuando haya encuentros terminados. Da, por Aura y por país, cuántos alumnos quedaron anotados sobre cuántos podían anotarse. Límite conocido: "podían anotarse" se cuenta con los alumnos de hoy, no con los del día del encuentro.

```sql
SELECT
  g.aura_amount AS aura,
  e.country AS pais,
  COUNT(*) AS encuentros,
  SUM(COALESCE(i.anotados, 0)) AS anotados,
  SUM(COALESCE(i.se_bajaron, 0)) AS se_bajaron,
  SUM(CASE WHEN g.who_can_join = 'todos' THEN p.todos ELSE p.activos END) AS podian_anotarse,
  ROUND(100 * SUM(COALESCE(i.anotados, 0))
    / NULLIF(SUM(CASE WHEN g.who_can_join = 'todos' THEN p.todos ELSE p.activos END), 0), 1) AS pct_anotados,
  ROUND(100 * SUM(COALESCE(i.se_bajaron, 0))
    / NULLIF(SUM(COALESCE(i.anotados, 0)) + SUM(COALESCE(i.se_bajaron, 0)), 0), 1) AS pct_bajas
FROM encuentros e
JOIN encuentro_grupos g
  ON g.id = e.group_id AND g.tenant_id = e.tenant_id
JOIN (
  SELECT u.tenant_id, b.country, COUNT(*) AS todos, SUM(u.status = 'activo') AS activos
  FROM users u
  JOIN branches b ON b.id = u.branch_id AND b.tenant_id = u.tenant_id
  WHERE u.role = 'member' AND u.deleted_at IS NULL
  GROUP BY u.tenant_id, b.country
) p ON p.tenant_id = e.tenant_id AND p.country = e.country
LEFT JOIN (
  SELECT x.encuentro_id,
         COUNT(DISTINCT CASE WHEN x.status = 'asiste' THEN x.user_id END) AS anotados,
         COUNT(DISTINCT CASE WHEN x.status = 'baja' AND NOT EXISTS (
           SELECT 1 FROM encuentro_inscripciones v
           WHERE v.encuentro_id = x.encuentro_id AND v.user_id = x.user_id AND v.status IN ('asiste', 'espera')
         ) THEN x.user_id END) AS se_bajaron
  FROM encuentro_inscripciones x
  GROUP BY x.encuentro_id
) i ON i.encuentro_id = e.id
WHERE g.signup_mode = 'asisto'
  AND e.status = 'activo'
  AND e.encuentro_date < CURDATE()
GROUP BY g.aura_amount, e.country
ORDER BY e.country, g.aura_amount;
```

No la corrí: no hay vía local a datos reales y en producción todavía no existen las tablas.

## Qué se verificó

Hecho de verdad en esta sesión, con el Chrome de Windows sin ventana:

- **Tiras de cuadros** de las tres direcciones (toque, baja e invitación) con Aura 5, y de A con Aura 1. Las miré una por una. Lo que apareció y se corrigió antes de entregar: (1) en A el filete dorado quedaba corrido 12 px durante la carga; (2) en A el botón quedaba unos 150 ms sin ninguna palabra entre "Me sumo" y la palabra de confirmado; (3) al arreglar eso las dos palabras se pisaban un cuadro: ahora ruedan con el mismo reloj; (4) en B la luz del borde casi no se veía: se engrosó el filete y se sumó un resplandor que asoma 6 px hacia adentro sin llegar a la letra; (5) en C el número "encendido" se distinguía poco del apagado: se aclaró.
- **Contraste**: 23 pares calculados, todos en 4,5 : 1 o más. El más justo es "✦5" sobre la pastilla salvia (4,81) y el número de B con la placa en calor (4,92).
- **Propiedades animadas**: en los 28 casos (4 botones por 7 estados) el navegador informa solo `transform` y `opacity` en el botón. La ficha de Mi Templo anima además su sombra (`box-shadow`): es la animación que ya existe hoy y no la toqué.
- **Tamaño**: 36 combinaciones por dirección (3 anchos, 2 tamaños de letra, 2 contadores, 3 palabras). Todas miden 44 px de alto, ninguna se sale del pie ni corta la palabra. Ojo: la primera versión de esta tabla medía antes de que cargaran las tipografías y daba un número falso; ahora espera a las tipografías reales.
- **Secuencias en vivo**: recompensa, falla y baja terminan en el estado correcto en los tres teléfonos.

No verificado:

- **Rendimiento con el procesador frenado** (abajo queda el procedimiento).
- **Un teléfono real**, sobre todo iPhone. La dirección B usa una máscara (`mask-composite`) que en iPhone lleva prefijo. A y C usan solo recorte fijo y movimientos.
- **La vibración**.

### Rendimiento: procedimiento para Franco (5 minutos)

1. Abrir el sketch en Chrome, pestaña "Navegar los estados", ancho 360, Aura 5, red "Normal".
2. F12, pestaña **Performance**. En el engranaje: **CPU: 6x slowdown**. Tildar **Screenshots**.
3. En el menú de tres puntos de esas mismas herramientas: **More tools → Rendering**. Tildar **Paint flashing** (pinta de verde lo que se vuelve a dibujar) y **Layout Shift Regions**.
4. Apretar grabar, tocar el botón de A, esperar a "Sumaste ✦5", tocar "Darme de baja", parar.
5. Qué tiene que dar:
   - En la fila **Frames** no hay cuadros en rojo (perdidos) durante la carga ni la recompensa. Con el freno de 6 veces se toleran cuadros amarillos sueltos.
   - En **Main**, durante la animación no aparecen bloques violetas de **Layout** ni **Recalculate Style** repetidos: solo al cambiar de estado (4 o 5 veces en toda la secuencia).
   - Con Paint flashing, el verde aparece solo sobre el botón y sobre la ficha. El pie de la tarjeta (caras y contador) no parpadea, salvo una vez cuando "132 van" pasa a "133 van".
   - No aparece ningún rectángulo azul de Layout Shift.
6. Repetir con B y C. Si B pierde cuadros en la espera, el sospechoso es el resplandor difuso del borde (es lo único con desenfoque).

### Prueba de 5 segundos (5 alumnos)

- **Qué se muestra**: una captura quieta de Mi Templo con la tarjeta del encuentro en reposo, dirección A, Aura 5, palabra "Me sumo", en el teléfono del alumno, durante 5 segundos. Después se tapa.
- **Qué se pregunta**, en este orden y sin ayudar:
  1. "¿Qué podías hacer en esa pantalla?"
  2. "¿Qué pasaba si tocabas el botón?"
  3. "¿Te daba algo?" y, si dice que sí, "¿cuánto?"
- **Qué cuenta como éxito**: 4 de 5 nombran anotarse o ir al encuentro en la pregunta 1 o 2; 4 de 5 dicen "Aura" o "puntos" en la 3; 3 de 5 dicen "5". Si alguien dice que había dos botones, es un fracaso de la punta (se lee como botón aparte) y hay que achicarla o probar C.
- **Segunda parte** (10 segundos más, ahora con el teléfono en la mano): que toque. Se pregunta "¿quedaste anotado?" y "¿dónde quedó el Aura?". Éxito: 5 de 5 dicen que sí quedaron anotados; 3 de 5 señalan la ficha de arriba.
- Hacer la mitad con "Me sumo" y la mitad con "Voy" no sirve con 5 personas: la palabra se decide con la prueba grande.

## Mini spec de implementación (dirección A)

> **Reemplazado.** Este mini spec describe la variante anterior ("la carga", con espera del servidor). Lo que se construye está en [`IMPLEMENTACION.md`](IMPLEMENTACION.md): la ficha que te llevás, sin espera. Lo de abajo queda como historia.

Sin tocar código en este sketch. Lo que cambiaría:

### Estructura

- **Componente nuevo `EncuentroCta.vue`** (presentacional) que usan `EncuentroCard.vue` y `EncuentroActionBar.vue`: hoy los dos repiten el botón y la pastilla. Recibe `label`, `aura` (número o null), `phase`, `wide` y `earned`; emite `attend`.
- **En `EncuentroCard.vue`**:
  - Se van el bloque `enc-card__aura` (líneas 84-88), el modificador `enc-card__foot--aura` (línea 64) y sus estilos (líneas 459-539).
  - El `q-btn` de "asisto" (90-99) y la pastilla de "vas" (118-121) pasan a ser un solo `<EncuentroCta>`: el mismo elemento cambia de material, por eso no salta de ancho.
  - No se usa `:loading` (borra la palabra): va `:aria-busy="busy"` y la fase.
  - El pie suma `flex-wrap: wrap` y el contador `min-width: 4.6em`.
- **Capas del botón** (clases del sketch): `sq` (lo que se achica y rebota) con `shadow`, `ring` y `body`; adentro de `body`: `mat--terra`, `face--rest` (palabra en blanco y lugar de la punta), `fill` con `fill__in` (la capa de oro y, adentro, quieta, la copia de la palabra en tinta, el filete, el reflejo y el destello), `mat--sage` y `face--vas`. Todas las capas decorativas con `aria-hidden`; el nombre del botón sale de `attendWithAura`.
- **Truco de la carga**: `fill` se mueve con `translateX(calc(100% - var(--capw)))` y `fill__in` con el valor opuesto, las dos con la misma curva y duración: el contenido queda quieto y el oro lo va destapando. El borde inclinado es un `clip-path` fijo.

### Fases

Función pura nueva en `encuentro-view.ts`:

```ts
export type CtaMove = 'reward' | 'leave' | 'fail' | null
export function ctaMove(prev: EncuentroCtaState, next: EncuentroCtaState, wasBusy: boolean): CtaMove
```

- `asisto → vas` con pedido en curso: `reward`.
- `vas → asisto`: `leave`.
- `asisto → asisto` cuando el pedido terminó, o `asisto → lleno` (se llenó justo): `fail`.
- Cualquier otro caso, incluida la primera vez que se dibuja ya en "vas": `null` (nunca se festeja al abrir la pantalla).

La tarjeta mira `state` y `busy`: al empezar el pedido entra en `charge` (320 ms fijos) y después en `hold`; `reward` arranca cuando se cumplieron las dos cosas, el cambio de estado y el fin de la carga. Sin medir nada desde JavaScript.

`inviteTimes(aura)`: 1 → 1; 2 y 3 → 2; 4 y 5 → 3. La invitación arranca con un `IntersectionObserver` (la tarjeta entró en pantalla) y se recuerda por encuentro durante la sesión para no repetirla.

### Animaciones, duraciones y curvas

Las de la tabla "La secuencia de estados", copiadas de `index.html` (bloques "Comunes" y "A · LA CARGA"): `pressIn` 100 ms `ease-out`; `aCharge` y `aChargeIn` 320 ms `cubic-bezier(.3, 0, .2, 1)`; `bump` 400 ms `cubic-bezier(.2, 1.3, .4, 1)`; `ring` 520 ms `ease-out`; `flash` 240 ms `ease-out`; `rollOutUp` del "+N" 300 ms con 60 de retraso `cubic-bezier(.5, 0, .8, .4)`; cambio de palabra 200 ms con 200 de retraso `cubic-bezier(.4, 0, .2, 1)`; `fadeIn` de la salvia 220 ms con 400 de retraso, lineal; `rollIn` de la marca 240 ms con 560 de retraso `cubic-bezier(.2, .8, .2, 1)`; `twinkle` 450 ms con 780 de retraso `cubic-bezier(.3, 1.6, .5, 1)`; baja: `drop` 240 ms y `settle` 460 ms. Todo dentro de `@media (prefers-reduced-motion: no-preference)`, como el resto de la app. La intensidad sale de una sola variable `--n` (el Aura): `--bump: calc(1.012 + .008 * var(--n))`, `--ro: calc(.2 + .15 * var(--n))`, `--fo: calc(.15 * var(--n))`.

### La ficha de Mi Templo (pieza aparte, chica)

- `useAuraCelebration` suma un método `bump(amount)` que reusa lo que ya tiene (`chipPulse`, `plusAmount`, el conteo con `countUpSteps`) sin abrir la tarjeta de festejo, con los mismos 450 ms de retraso (`CELEBRATION_COUNT_DELAY_MS`). `MiTemploHeader` lo expone y `MiTemplo.vue` lo llama cuando `attend` vuelve con Aura.
- En la baja: `userStore.setAuraEarned(actual - retirada)`, sin latido.
- Textos: `ENCUENTROS_COPY` suma `joinedWithAura: 'Sumaste'` y `joined: 'Te sumaste'` para la pastilla de confirmado de la tarjeta y de la barra de la página. `going: 'Vas'` hoy solo se usa en esas dos pastillas (comprobado), así que se puede borrar. El cartel ("Vas a… Sumaste 5 de Aura") repite "sumaste": conviene acortarlo a "Vas a… ✦ 5 de Aura" o dejar solo "Vas a…".
- En Ágora y en la página del encuentro no hay ficha a la vista: la recompensa termina en el botón y el cartel de siempre ("Vas a… Sumaste 5 de Aura") sigue saliendo. El cartel se mantiene en todos los casos: es lo que lee un lector de pantalla.

### Vibración (propuesta, no instalada)

Un toque corto al confirmar: liviano con Aura 0 a 2, medio con Aura 3 a 5. Ninguno en la baja ni en la falla. Requiere sumar `@capacitor/haptics` a `src-capacitor/package.json`, sincronizar y builds nuevos.

### Cómo se prueba

En `el-templo-app/src/utils/__tests__/encuentro-view.test.ts`:

- `describe('ctaMove')`: tabla de al menos 12 filas con los cuatro resultados, incluidas "primera vez ya en vas: null", "lleno → espera: null", "reservar → reservado: null", "cancelado: null" y "asisto → lleno: fail".
- `describe('inviteTimes')`: 0, 1, 2, 3, 4, 5, negativo y `NaN` (0 y los inválidos: 0 veces).
- `asistoAuraBackdrop` no cambia de regla (es el número que ahora va en la punta): sus 16 filas siguen valiendo. Conviene renombrarla a `ctaAura` en el mismo cambio.
- `attendWithAura`: las expectativas pasan a la palabra nueva ("Me sumo. Sumás 3 de Aura") y se mantiene el test de que arranca con lo que se ve escrito.
- La prueba de textos D-15 sigue cubriendo `ENCUENTROS_COPY.attend`.

Además hay que rehacer `components/__tests__/encuentro-card-source.test.ts`, que hoy afirma que existe el Aura de fondo y que no hay animaciones, y actualizar la copia del admin (`EncuentroCardPreview.vue`).

## Pendiente para Franco

- Elegir dirección (recomendada: A) y palabra (recomendada: "Me sumo").
- Confirmar que se levanta la regla "nunca dorado en botones" para este segundo caso.
- Correr el procedimiento de rendimiento y mirar el sketch en un iPhone.
- Decidir si se lanza con la prueba de la palabra desde el primer día (lo recomendado, porque no hay línea de base) o con una sola palabra.
- Decidir si la vibración vale un build nuevo de tienda.
