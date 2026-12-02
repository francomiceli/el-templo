---
sketch: 050
name: agora-titulos-y-contexto
question: "¿Cómo se le da contexto a la portada de Ágora y se separa bien el Olimpo de los Encuentros sin nombrar nada dos veces: sacando los nombres de las tarjetas a la página con un filete (A · Rótulo y filete), sumando frases que explican (B · La voz) o cambiando el suelo donde pisan los encuentros, sin una palabra nueva (C · Dos suelos)?"
winner: "Elegida por Franco en cinco rondas (2026-12-02): la A (los nombres salen a la página, con filete, a la izquierda) con la línea «Ágora · la plaza de El Templo» centrada sobre una banda terracota que sigue la barra de arriba y se deshace hacia la página; Encuentros primero y Olimpo después; en el encuentro, solo el punto de novedad y el pie en un renglón con «23 irán» y «Voy». «Asisto» también pasa a «Voy». Aprobada (\"vamos con esta versión final\"): falta implementarla y verla en el teléfono. Plan en IMPLEMENTACION.md"
tags: [app, agora, olimpo, encuentros, portada, titulos, microcopy, uat-comunidad-2]
---

# Sketch 050: títulos y contexto en la portada de Ágora

Franco (prueba del 2026-12-02): "en general siento que está todo bueno, tal vez le faltaría un poco de títulos o de contexto dentro de Ágora, algo que divida bien entre Olimpo y Encuentros".

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/050-agora-titulos-y-contexto/index.html`

> El pedido me llegó cortado entre el punto 1(c) y la lista de entregables. No sé cuántas direcciones pedía ni qué más decía ese tramo. Hice tres y lo dejo anotado para que lo corrijas si faltaba algo.

## Cómo quedó (después de cinco rondas con Franco, 2026-12-02)

Es lo que abre por defecto en el HTML, tercera columna. Captura: `capturas/prueba-5s-final-360.webp`; antes y después: `capturas/antes-despues-360.webp`.

1. Arriba, centrada, **"Ágora · la plaza de El Templo"** sobre el mismo terracota de la barra, que se deshace hacia la página. Pegada a la barra, sin espacio claro en el medio.
2. **Primero ENCUENTROS** (con "Ver los 2" en su renglón) **y después OLIMPO**. Los dos títulos sobre la página, a la izquierda, con filete. Las tarjetas ya no repiten su nombre adentro.
3. En la tarjeta del encuentro: sin flecha, la novedad es **solo el punto**, y el pie va en **un renglón**: caras, **"23 irán"** y el botón **"Voy"**.
4. A 360 entra entera con 32 px de aire (hoy se tapan 5).

Franco la aprobó ("vamos con esta versión final") y sumó que "Asisto" también pase a "Voy". Lo que se programa con la opción recomendada, sin respuesta suya todavía, está en `IMPLEMENTACION.md`, "Decisiones".

## Rondas 2 a 5 (2026-12-02): lo que pidió Franco después de ver las tres

**Ronda 2.** Franco: "probemos el A con el título ÁGORA - LA PLAZA DE EL TEMPLO arriba" y "que esté centrado". En el HTML es el botón "Ágora arriba, entre filetes". Captura: la mitad izquierda de `capturas/ronda4-360-filetes-o-banda.webp`.

- La línea va en Cinzel 700, 12 px, mayúsculas, terracota oscuro, centrada entre dos filetes cortos. Es otra letra y otro color que OLIMPO y ENCUENTROS, para que se lea como el cartel de la pantalla y no como un rótulo más. (Alineada a la izquierda parecía un tercer rótulo apilado; la descarté antes de que Franco pidiera centrarla.)
- Resuelve lo que la A sola no hacía: decir qué es Ágora.
- **Cuesta 26 px de alto.** A 390 y 412 entra sin problema. **A 360 quedaba justo** (1 px de aire, con la palabra "Nuevo" todavía en la tarjeta). Las rondas 4 y 5 lo resolvieron: ver abajo.
- Rótulos: 11 en ese momento (uno más que hoy); 10 después de sacar la palabra "Nuevo". "Ágora" pasa a decirse dos veces en la pantalla (la línea de arriba y el botón de la barra de abajo), que es lo normal para el título de una pantalla.
- Ágora pasa a ser la única de las pantallas principales con título a la vista: Oráculo decidió no tenerlo (D-22). Si gusta acá, queda la pregunta de si Oráculo quiere su línea.

**Ronda 3.** Franco: "¿qué pasa si ponemos los títulos a la derecha del filete?". Lo dibujé con el enlace en sus dos lugares posibles (botón "Ronda 3" del HTML, `capturas/ronda3-360-titulos-a-la-derecha.webp`). Pasa esto:

1. **El nombre queda donde el ojo llega último.** Todo lo demás se lee desde la izquierda (el título de la tarjeta, el 38, el nombre del encuentro). Con el título a la derecha, lo primero que se encuentra es una línea, y hay que cruzar la pantalla para saber de qué es.
2. **"Ver los 2" se queda sin lugar.** Pegado al título se lee como una sola frase ("ENCUENTROS Ver los 2"); mandado a la izquierda queda al revés de donde uno busca un enlace para avanzar.
3. **Tres alineaciones en 60 px**: la línea de Ágora centrada, los títulos a la derecha y las tarjetas a la izquierda.

En OLIMPO solo, sin enlace, a la derecha se ve prolijo. El problema aparece en ENCUENTROS. **Recomiendo dejarlos a la izquierda.** No cambia el alto. Franco: "dejá el título a la izquierda ahora que lo de arriba está centrado".

**Ronda 4.** Franco: "eso que dice nuevo dentro de la tarjeta del encuentro, sacarlo, que solo esté el punto" y "siento que la línea de Ágora debería tener el background terracota del header y terminar con un degradé hacia el color claro del resto de la página". Captura: `capturas/ronda4-360-filetes-o-banda.webp` (izquierda entre filetes, derecha en banda).

- **Solo el punto.** El título del encuentro gana lugar: "Asado de fin de año" pasa de dos renglones a uno a 360. Para lector de pantalla no se pierde nada: el punto ya trae su palabra ("Novedad").
- **La banda funciona mejor que los filetes.** Sobre el terracota la línea se lee como el nombre de la pantalla (parte de la barra) y no como un tercer rótulo; es lo mismo que hace Mi Templo, donde el saludo sigue el color de la barra. El degradé evita que parezca una segunda barra.
- **El cuidado:** en la primera versión quedó un espacio claro entre la barra y la banda (un margen de la página que pisaba al de la banda). Franco lo vio. Corregido en el sketch, y en `IMPLEMENTACION.md` están las cuatro causas posibles y cómo se evita cada una.
- En la app pide un cambio fuera de Ágora: la barra de arriba no lleva sombra en esta pantalla (como en Mi Templo).
- Con el orden viejo (Olimpo primero) la banda quedaba pegada a otra superficie terracota, con el título OLIMPO apretado en el medio. La ronda 5 lo resolvió sin proponérselo.

**Ronda 5.** Franco: "cambiemos el orden, primero encuentros y luego olimpo", "el botón de yo también tiene que estar en la misma línea que 23 van" y "para todas las vistas de encuentros: en vez de 23 van / Yo también: 23 irán / Voy".

- **Encuentros primero.** Debajo de la banda terracota queda la tarjeta blanca y después la terracota del Olimpo: tres superficies que se alternan, mejor que banda y Olimpo seguidos. Lo que tiene fecha (el encuentro) queda arriba, y lo que se mira todo el mes, abajo. Sin encuentros, la pantalla abre con el aviso "Ninguno por ahora" y el Olimpo crece debajo: se ve bien, y queda anotado como decisión.
- **Un renglón.** Hoy, a 360, el botón baja a un renglón propio por 5 px (mide 177 con "Yo también"). Con "Voy" mide unos 118 y entra solo, sin tocar estilos. La tarjeta pasa de 207 a 171 px de alto.
- **"23 irán" / "Voy".** Es un cambio de dos textos (`encuentros-copy.ts`) que llega solo a Mi Templo, la portada, la lista y la página del encuentro. "Asisto" (el botón cuando todavía no hay anotados, y el de la página) **también pasa a "Voy"**: Franco lo confirmó. Arrastra un texto de la API (el movimiento de Aura) y los del admin que citan el botón. "Quiénes van" no se toca.
- Al replicar el pie encontré que el sketch dibujaba 3 caras donde la app muestra 2 (cuando el botón lleva Aura, `cardFaceCount` da 2). Corregido en todas las versiones; no cambia ninguna medida.

## 1. Entender antes de dibujar

### a) Qué es Ágora para un alumno

> **Ágora es la plaza de El Templo: donde ves cómo viene tu sede este mes y dónde nos vemos fuera del entrenamiento.**

La frase tiene las dos mitades de la pantalla, en orden, y no usa ningún nombre técnico. De dónde sale cada palabra:

- **"la plaza"**: es lo que significa ágora, y es la palabra que usaba el documento Ágora de 2025 para el muro de la sede (`.docs/brand-landing/agora-prd.md`, 4.2 "La plaza"). La tarjeta del encuentro también se llama así desde el sketch 039.
- **Olimpo, Aura, encuentro, sede por su calle**: las palabras que ya usa la app.
- **"cómo viene tu sede"** y **"nos vemos"** son mías. No salen de ninguna fuente de la marca.

### b) Inventario de rótulos de la portada de hoy

Leído de `AgoraPage.vue`, `AgoraCoverOlimpo.vue`, `EncuentroCard.vue`, `agora-copy.ts` y `encuentros-copy.ts`. Estado: alumno con puesto y dos encuentros. Los datos (el 38, los nombres, la fecha) no son rótulos y no se cuentan.

| # | Texto | Qué es | Nivel | Cómo se ve | Se repite |
|---|-------|--------|-------|------------|-----------|
| 1 | Ágora | botón de la barra de abajo | pantalla | 10 px. El título de la pantalla existe solo para el lector de pantalla | no |
| 2 | OLIMPO | rótulo de la tarjeta | tarjeta | 12 px, mayúsculas, crema sobre la foto | no |
| 3 | Tu Aura de diciembre | título de la tarjeta | tarjeta | 22 px | **Aura** (con 4), **el mes** (con 5) |
| 4 | Vas 34.º en Mario Bravo. Estás a 2 de Aura del puesto de arriba. | frase | tarjeta | 14,5 px | **la sede** (con 5), **Aura** (con 3) |
| 5 | ESTE MES EN MARIO BRAVO | subrótulo con filete | tarjeta | 11 px, mayúsculas | **el mes** (con 3), **la sede** (con 4) |
| 6 | Ver más | botón dibujado | tarjeta | 15 px | no |
| 7 | PRÓXIMO ENCUENTRO | rótulo de la tarjeta | tarjeta | 13 px, mayúsculas, terracota | **encuentro** (con 10) |
| 8 | Nuevo | marca | tarjeta | 13 px | no |
| 9 | Yo también | botón | tarjeta | 15 px | no |
| 10 | Ver los 2 encuentros | enlace | sección | 13 px, suelto al final | **encuentro** (con 7) |

**10 rótulos: 1 de pantalla, 1 de sección y 8 de tarjeta. Cuatro palabras dichas dos veces** (encuentro, Aura, la sede, el mes). La página del sketch cuenta esto sola, leyendo los textos dibujados, y coincide.

Lo que muestra el inventario:

1. **No hay ningún nombre a nivel de sección.** Los dos nombres que Franco usa para las mitades ("Olimpo" y "Encuentros") están en el renglón más chico de cada tarjeta. Lo grande es "Tu Aura de diciembre", el 38 y el título del encuentro. En cinco segundos se lee "Tu Aura de diciembre, 38, Asado de fin de año": ni Olimpo ni Encuentros.
2. **Dos maneras de titular en la misma pantalla.** La tarjeta de arriba titula como Oráculo (12 px, crema, sobre la foto) y la de abajo como Mi Templo (13 px, terracota). No se leen como dos hermanas.
3. **Los nombres no son parejos.** "Olimpo" es un lugar; "Próximo encuentro" es una cosa. Las pantallas que se abren al tocar se llaman "Olimpo" y "Encuentros".
4. **El único rótulo que habla de la sección Encuentros es el enlace del final**, que cuelga debajo de la tarjeta sin nada que lo sostenga.
5. **Ya hoy un nombre se dice dos veces:** quien no participa de la comunidad ve "OLIMPO" y debajo "El Olimpo de El Templo".
6. "Ver más" es el único botón de las portadas que no dice qué abre (en Oráculo: "Ver la guía", "Explorar", "Ver planes"). Lo eligió Franco en el 048 y no lo toco.

### c) Cómo titulan Mi Templo y Oráculo

Leído de `MiTemplo.vue` y sus componentes, `GuiaHomePage.vue`, `_brand.scss` y `_premium-card.scss`. Lámina: `capturas/titulos-mi-templo-oraculo-agora.webp`.

| Pantalla | Pieza | Estilo | Tamaño y forma | Dónde | Filete |
|----------|-------|--------|----------------|-------|--------|
| Mi Templo | Novedades, Próximo encuentro, Registro del día, Tus sesiones | mixin `mt-block-title` | Montserrat 800, 13 px, mayúsculas, espaciado 0,08 em, terracota #96593a | adentro de la tarjeta | no |
| Mi Templo | Tarjeta de hoy (`TodayCard`) | propio | rótulo Cinzel 700, 12 px, mayúsculas, 0,14 em, crema; título Montserrat 700, 28 px | adentro | no |
| Mi Templo | Para vos, patrocinadores | sin título visible | | | |
| Oráculo | Empezá acá, Tus músculos (`guia-home__kicker`) | `pd-role-label` subido a 12 px | Montserrat 800, mayúsculas, 0,1 em; título 22 px; texto 14,5 px | adentro | no |
| Oráculo | Tarjeta de planes (`tp-kicker`) | propio | Cinzel 700, 11 px, mayúsculas, 0,14 em | adentro | no |
| Oráculo | La pantalla | sin título visible (D-22) | | | |
| Perfil, Planes | `profile-title`, `planes-title` | `mt-block-title` **en tinta** #2c2318 | 13 px, mayúsculas | **afuera**, a 8 px de su tarjeta | no |
| Ágora, detalle | `olimpo-panel__title`, `agora-rail__title` | propio | Montserrat 700, 22 px, sin mayúsculas, tinta | afuera | no |
| Ágora, pasados | `agora-past__title` | `mt-block-title` en terracota oscuro #7e4529 | 13 px, mayúsculas | afuera | no |
| Ágora, portada | `agora-cover__lbl` ("Este mes en…") | propio | Montserrat 800, 11 px, mayúsculas, 0,1 em | adentro | **sí**: 1 px que se apaga a la derecha |

Lo que sale de acá:

- **Mi Templo y Oráculo titulan adentro de la tarjeta, nunca encima.** Por eso la portada de Ágora, que junta una tarjeta de cada familia, no tiene un lugar común para los nombres.
- **La app ya tiene una forma de titular sobre la página**: Perfil y Planes usan `mt-block-title` en tinta, a 8 px de la tarjeta. El comentario del código lo explica: "sobre la PÁGINA va en tinta (terracota no llega a AA ahí)".
- **El único rótulo con filete que encontré es el de la tarjeta del Olimpo.** (En Entrenar hay una línea con una "o" entre dos opciones, que no titula nada.)
- Cinzel a 11 px ya fue descartada para rótulos en Oráculo ("se leía finito", comentario de `GuiaHomePage.vue`).
- Detalle suelto: "Encuentros que ya pasaron" es el único título de página que no va en tinta.

## 2. El diagnóstico

No faltan títulos: **están en el nivel equivocado**. Cada mitad tiene su nombre, pero adentro de la tarjeta y en el renglón más chico. Sumar títulos encima los diría dos veces (OLIMPO arriba y OLIMPO adentro). Las tres direcciones responden distinto a la misma pregunta: **¿dónde vive el nombre de cada mitad?**

Descartadas antes de dibujar:

- **Un título de pantalla "Ágora".** La barra de abajo ya lo dice, Oráculo decidió no tenerlo (D-22), cuesta unos 40 px y no separa nada.
- **Títulos encima dejando los rótulos de adentro.** Es exactamente nombrar dos veces.

## 3. Las tres direcciones

| | A · Rótulo y filete | B · La voz | C · Dos suelos |
|---|---|---|---|
| La idea | Los nombres salen de las tarjetas a la página, una sola vez | Frases que explican, afuera; los nombres siguen adentro | Ni una palabra nueva: los encuentros pisan otra superficie |
| Qué se ve | "OLIMPO" y "ENCUENTROS" en tinta, cada uno con su filete. "Ver los 2" sube al renglón de Encuentros | "Ágora · la plaza de El Templo" arriba, "Así viene tu sede" y "Para vernos las caras" sobre cada tarjeta | Una franja arena con borde redondeado desde los encuentros hasta la barra de abajo |
| Tarjetas | La del Olimpo pierde su rótulo; la del encuentro pierde su fila de rótulo y la flecha | No se tocan | No se tocan |
| Rótulos | 10 (igual que hoy) | 13 (+3) | 10 (igual que hoy) |
| Palabras repetidas | 3 (se va "encuentro") | 5 (suma "Ágora" y otra vez la sede) | 4 (igual que hoy) |
| A 360, con 2 encuentros | **entra, quedan 19 px de aire** | se tapan 93 px | se tapan 23 px |
| Archivos de la app | 5 | 2 | 1 |
| Lo que cuesta | Cambia dos decisiones del mismo día (ver abajo) | La pantalla más larga; frases que se leen una vez y después estorban | Separa, pero no nombra: no contesta "faltan títulos" |

En **B** las frases son mías ("Así viene tu sede", "Para vernos las caras") y habría que validarlas. En **C** la franja usa el arena de la pista del control de tablas (`$pd-seg-track`), un tono más oscuro para que se note contra la página.

## 4. La recomendada: A · Rótulo y filete

Porque es la única que mueve los nombres al nivel donde faltan, y lo paga sola:

- **Cada mitad tiene su nombre afuera, una vez, con el mismo estilo.** Son los nombres de las pantallas que se abren: "Olimpo" y "Encuentros".
- **No inventa nada.** El título es el de Perfil y Planes (`mt-block-title` en tinta). El filete es el de "ESTE MES EN MARIO BRAVO", en terracota. Los textos ya existen en `agora-copy.ts` (`olimpoTitle`, `encuentrosTitle`).
- **El enlace encuentra su lugar**: "Ver los 2" en el renglón de ENCUENTROS, en vez de colgar al final.
- **Es la única que deja la pantalla más corta que hoy**: 24 px menos de contenido a 360.

Lo que cambia de decisiones anteriores, para que lo decidas:

1. **La tarjeta del Olimpo ya no dice "OLIMPO" adentro.** Sigue con título, texto y botón como en Oráculo; el rótulo es lo que sale.
2. **La tarjeta del encuentro, en Ágora, no lleva "PRÓXIMO ENCUENTRO" ni la flecha** (la flecha vivía en esa fila). En Mi Templo queda igual. Si querés la flecha, vuelve al lado del título y en 390 y 412 los títulos medianos pasan a dos renglones.
3. **Sin encuentros**, el aviso dice "Ninguno por ahora" (para no repetir "encuentros" debajo del rótulo) y el enlace dice "Ya pasaron". Las dos son borradores míos.

Lo que A no resuelve:

- **No explica qué es Ágora.** Da nombres, no contexto. La ronda 2 lo resuelve con la línea de arriba. La frase larga de la sección 1(a) sigue sirviendo para la primera visita, si se quiere.
- Quien no participa sigue viendo "OLIMPO" y "El Olimpo de El Templo". Ese texto es del cartel compartido con el detalle; no lo toqué.
- "Aura", "la sede" y "el mes" se siguen diciendo dos veces adentro de la tarjeta del Olimpo. Son los textos que ajustaste hoy ("Este mes en…") y no los toqué.

## 5. Comparación con Mi Templo y Oráculo

`capturas/titulos-mi-templo-oraculo-agora.webp`: cuatro columnas al mismo tamaño (Mi Templo, Oráculo, títulos sobre la página, y Ágora hoy con las tres direcciones). Son recortes armados con los valores del código, no fotos del teléfono.

## 6. Inventario de rótulos, antes y después (A)

| Nivel | Hoy | A | Final |
|-------|-----|---|-------|
| Pantalla | Ágora (barra de abajo) | Ágora (barra de abajo) | **Ágora · la plaza de El Templo** · Ágora (barra de abajo) |
| Sección | Ver los 2 **encuentros** (enlace suelto) | **OLIMPO** · **ENCUENTROS** · Ver los 2 | **ENCUENTROS** · Ver los 2 · **OLIMPO** |
| Tarjeta del Olimpo | OLIMPO · Tu Aura de diciembre · la frase · ESTE MES EN MARIO BRAVO · Ver más | Tu Aura de diciembre · la frase · ESTE MES EN MARIO BRAVO · Ver más | igual que la A |
| Tarjeta del encuentro | PRÓXIMO **ENCUENTRO** · Nuevo · Yo también | Nuevo · Yo también | Voy |
| Total | 10: 1 + 1 + 8 | 10: 1 + 3 + 6 | 10: 2 + 3 + 5 |
| Repetidas | **encuentro ×2**, Aura ×2, la sede ×2, el mes ×2 | Aura ×2, la sede ×2, el mes ×2 | Aura ×2, la sede ×2, el mes ×2, Ágora ×2 |

En la final "Ágora" se dice dos veces (la línea de arriba y el botón de la barra de abajo), que es lo normal para el título de una pantalla. La misma cantidad de rótulos que hoy, con uno que dice qué es la pantalla y dos que nombran las partes.

Por estado (ancho 360, contado por la página; la final tiene los mismos que la A más la línea de arriba y menos la palabra "Nuevo"):

| Estado | Hoy | A |
|--------|-----|---|
| Con puesto, 2 encuentros | 10 rótulos, 4 repetidas | 10 rótulos, 3 repetidas |
| 1 encuentro | 8 rótulos, 3 repetidas | 8 rótulos, 3 repetidas |
| Sin encuentros | 8 rótulos, 4 repetidas | 9 rótulos, 3 repetidas |
| Sin Aura todavía | 10 rótulos, 4 repetidas (Olimpo ×2) | 10 rótulos, 3 repetidas (Olimpo ×2) |
| No participa | 8 rótulos, 2 repetidas (Olimpo ×2, encuentro ×2) | 8 rótulos, 1 repetida (Olimpo ×2) |

En "Sin Aura todavía" el segundo Olimpo es el de la frase "entrás al Olimpo", que es texto corrido y está bien.

## 7. Cuánto entra sin desplazar

Medido en el sketch, con el teléfono del 048 (360 × 800, 650 px útiles entre las dos barras). El número es el **aire entre lo último de la pantalla y la barra de abajo**. Positivo: sobra. Negativo: esos px quedan tapados y hay que desplazar.

| Estado, a 360 | Hoy | A | **Final** | B | C |
|---------------|-----|---|-----------|---|---|
| Con puesto, 2 encuentros | **−5** | **+19** | **+32** | −93 | −23 |
| 1 encuentro, título de 2 renglones | +31 | +19 | +25 | −57 | +13 |
| Sin encuentros | +85 | +85 | +55 | −4 | +67 |
| Sin Aura todavía, 2 encuentros | −5 | +19 | +32 | −93 | −23 |
| No participa | +138 | +162 | +175 | +49 | +120 |

Con puesto y 2 encuentros, a 390: hoy +16, A +44, final +16, B −79, C −2. A 412: hoy +54, A +78, final +50, B −52, C +34.

(B y C quedaron como en la ronda 1: no llevan los cambios de las rondas siguientes.)

- **La A entra entera en los 15 teléfonos medidos** (5 estados × 3 anchos), sin textos cortados ni piezas fuera del ancho.
- **La final no tapa nada en ninguno de los 15** y en 14 no se mueve. El que se mueve: un solo encuentro con título de dos renglones a 390, 5 px del margen de abajo (queda 9 de aire y el margen es de 14).
- La banda de Ágora ocupa 30 px; el pie del encuentro en un renglón devuelve 36 a 360. Por eso la final tiene más aire que hoy a 360 y casi el mismo a 390 y 412, donde el botón ya entraba en el renglón.
- Con la banda y el orden viejo (ronda 4, antes de "Voy") a 360 quedaban 2 px de aire.
- **Hoy se tapan 5 px a 360** cuando hay dos encuentros y el título del primero ocupa dos renglones (con "Nuevo" al lado, cualquier título de más de unas 14 letras). Contando el margen de abajo, hay que desplazar 13 px. Con un título de un renglón, hoy entra.
- Con un solo encuentro la A deja menos aire que hoy (19 contra 31): suma dos rótulos y no tiene enlace que ahorrar. Igual entra.

Corrección: en la primera versión de este documento comparé "hoy se pasa 13" con "la A sobra 19" como si fueran la misma medida. No lo eran (una contaba el margen de abajo y la otra no). Con una sola medida, la A es 24 px más corta que hoy, no 32.

Medición completa de los 105 teléfonos (7 versiones × 5 estados × 3 anchos): `medicion.json`. La final es `A7`; la banda con el orden viejo, `A6`; entre filetes, `A2`.

## 8. Prueba de 5 segundos (5 alumnos)

**Para qué:** saber si, de un vistazo, el alumno se lleva que Ágora tiene dos cosas y cómo se llaman.

**A quién:** 5 alumnos que todavía no abrieron Ágora (no salió a producción, así que sirve cualquiera). En la sede, antes o después de la clase.

**Qué se muestra:** `capturas/prueba-5s-final-360.webp` (la versión final) a pantalla completa en un teléfono, 5 segundos contados, y se da vuelta el teléfono. Si se puede, otros 5 alumnos con `capturas/prueba-5s-hoy-360.webp` para comparar. A cada alumno, una sola de las dos.

**Qué se dice antes:** "Te muestro una pantalla de la app cinco segundos. No es una prueba para vos, es para la pantalla."

**Qué se pregunta, en este orden y sin ayudar:**

1. "¿Qué había en esa pantalla?"
2. "¿Cuántas partes tenía? ¿Cómo se llamaba cada una?"
3. "¿Para qué te parece que sirve?"

**Qué cuenta como éxito:** al menos **4 de 5** nombran las dos partes con sus palabras, **"Olimpo"** y **"encuentros"** (vale "el Olimpo", "los encuentros"; vale "el asado" si además dicen "encuentro"), entre las preguntas 1 y 2.

**Qué anotar aparte:** las palabras que usan en lugar de las nuestras ("puntos", "tabla", "eventos" y la que no usamos). Si 3 o más dicen "Aura" o "mi puesto" pero no "Olimpo", la palabra Olimpo necesita una explicación además del título, y ahí entra la frase de la primera visita.

**Qué cuenta como fracaso:** que no mejore a la de hoy en cuántos nombran las dos partes. En ese caso el problema no era el nivel de los títulos.

## 9. Qué verifiqué y qué no

Verificado:

- Los valores de cada pieza salen del código de la rama `feat/comunidad-2` (tamaños, pesos, colores, márgenes por ancho), con las tipografías reales y la foto de Sunión.
- Miré las capturas de las cuatro versiones a 360 en los cinco estados, a 412 en el estado principal, la lámina de títulos y la A al doble de tamaño. De las rondas 2 y 3 miré la A con Ágora arriba a 360 (entera y al doble) y los títulos a la derecha a 360, con dos encuentros y con uno. De las rondas 4 y 5 miré la banda al doble de tamaño al lado de los filetes (ahí vi y corregí el espacio claro), y la final a 360 en los cinco estados y al doble.
- La página mide sola los 105 teléfonos: px que sobran o faltan, rótulos por nivel, palabras repetidas, textos cortados y piezas fuera del ancho.
- Que el título de página en tinta y el filete ya existen en la app.
- Leí en el código de dónde salen "van", "Yo también" y "Asisto" (app, API y admin), cuántas caras muestra el pie y cómo une Mi Templo su barra con el saludo.

No verificado (queda para Franco):

- **Nada de esto corrió en la app ni en un teléfono.** Es una réplica en HTML. La tarjeta del Olimpo de la réplica mide 363 px a 360; el código reserva 372 para su esqueleto, así que puede haber unos px de diferencia con la app real.
- No miré una por una las capturas de 390, ni las de 412 en los estados secundarios, ni la final a 390 y 412: ahí me apoyo en la medición.
- **El empalme de la banda con la barra está resuelto en el sketch, no en la app.** La barra real tiene su degradé a 135° y la banda usa los colores de su borde de abajo: hay que mirarlo en un teléfono.
- El pie en un renglón con cupo ("23 de 40 lugares") o con letra grande del sistema.
- La prueba de 5 segundos está escrita, no hecha.
- Los textos nuevos ("la plaza de El Templo", "Ver los 2", "Ya pasaron", "Ninguno por ahora"), y si la tarjeta del encuentro puede perder la flecha.

## 10. Archivos

- `index.html`: abre en "Lo último" (hoy, la banda con el orden viejo y la final). También la ronda 3, las cuatro versiones de la ronda 1, cada versión suelta, tres anchos, cinco estados y la lámina de títulos. Debajo de cada teléfono, la cuenta de rótulos y lo que sobra o falta.
- `IMPLEMENTACION.md`: el plan de la versión final (archivos, textos, estilos, tests, cómo evitar el espacio claro). No toca código.
- `capturas/`: `antes-despues-360` (hoy y la final), `final-360-…` (cinco estados: hoy, banda, final), `final-390-…`, `final-412-…`, `ronda4-360-filetes-o-banda`, `ronda3-360-titulos-a-la-derecha`, `portada-360-…` (ronda 1, cinco estados), `portada-390-…`, `portada-412-…`, `A-360-detalle-2x`, `titulos-mi-templo-oraculo-agora` y las tres de la prueba (`prueba-5s-hoy-360`, `prueba-5s-A-360`, `prueba-5s-final-360`).
- `medicion.json`: los 105 teléfonos.
