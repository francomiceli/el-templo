---
sketch: 050
name: agora-titulos-y-contexto
question: "¿Cómo se le da contexto a la portada de Ágora y se separa bien el Olimpo de los Encuentros sin nombrar nada dos veces: sacando los nombres de las tarjetas a la página con un filete (A · Rótulo y filete), sumando frases que explican (B · La voz) o cambiando el suelo donde pisan los encuentros, sin una palabra nueva (C · Dos suelos)?"
winner: "pendiente. Recomendada: A · Rótulo y filete (los nombres salen a la página, una sola vez; el enlace sube al rótulo; entra a 360 con 19 px de sobra, hoy se pasa 13). Plan en IMPLEMENTACION.md"
tags: [app, agora, olimpo, encuentros, portada, titulos, microcopy, uat-comunidad-2]
---

# Sketch 050: títulos y contexto en la portada de Ágora

Franco (prueba del 2026-12-02): "en general siento que está todo bueno, tal vez le faltaría un poco de títulos o de contexto dentro de Ágora, algo que divida bien entre Olimpo y Encuentros".

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/050-agora-titulos-y-contexto/index.html`

> El pedido me llegó cortado entre el punto 1(c) y la lista de entregables. No sé cuántas direcciones pedía ni qué más decía ese tramo. Hice tres y lo dejo anotado para que lo corrijas si faltaba algo.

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
| A 360, con 2 encuentros | **entra, sobran 19 px** | hay que desplazar 101 px | hay que desplazar 29 px |
| Archivos de la app | 5 | 2 | 1 |
| Lo que cuesta | Cambia dos decisiones del mismo día (ver abajo) | La pantalla más larga; frases que se leen una vez y después estorban | Separa, pero no nombra: no contesta "faltan títulos" |

En **B** las frases son mías ("Así viene tu sede", "Para vernos las caras") y habría que validarlas. En **C** la franja usa el arena de la pista del control de tablas (`$pd-seg-track`), un tono más oscuro para que se note contra la página.

## 4. La recomendada: A · Rótulo y filete

Porque es la única que mueve los nombres al nivel donde faltan, y lo paga sola:

- **Cada mitad tiene su nombre afuera, una vez, con el mismo estilo.** Son los nombres de las pantallas que se abren: "Olimpo" y "Encuentros".
- **No inventa nada.** El título es el de Perfil y Planes (`mt-block-title` en tinta). El filete es el de "ESTE MES EN MARIO BRAVO", en terracota. Los textos ya existen en `agora-copy.ts` (`olimpoTitle`, `encuentrosTitle`).
- **El enlace encuentra su lugar**: "Ver los 2" en el renglón de ENCUENTROS, en vez de colgar al final.
- **Es la única que deja la pantalla más corta que hoy**: 32 px menos a 360.

Lo que cambia de decisiones anteriores, para que lo decidas:

1. **La tarjeta del Olimpo ya no dice "OLIMPO" adentro.** Sigue con título, texto y botón como en Oráculo; el rótulo es lo que sale.
2. **La tarjeta del encuentro, en Ágora, no lleva "PRÓXIMO ENCUENTRO" ni la flecha** (la flecha vivía en esa fila). En Mi Templo queda igual. Si querés la flecha, vuelve al lado del título y en 390 y 412 los títulos medianos pasan a dos renglones.
3. **Sin encuentros**, el aviso dice "Ninguno por ahora" (para no repetir "encuentros" debajo del rótulo) y el enlace dice "Ya pasaron". Las dos son borradores míos.

Lo que A no resuelve:

- **No explica qué es Ágora.** Da nombres, no contexto. Si querés la frase de la sección 1(a), mi propuesta es mostrarla una sola vez, en la primera visita, y no dejarla fija.
- Quien no participa sigue viendo "OLIMPO" y "El Olimpo de El Templo". Ese texto es del cartel compartido con el detalle; no lo toqué.
- "Aura", "la sede" y "el mes" se siguen diciendo dos veces adentro de la tarjeta del Olimpo. Son los textos que ajustaste hoy ("Este mes en…") y no los toqué.

## 5. Comparación con Mi Templo y Oráculo

`capturas/titulos-mi-templo-oraculo-agora.webp`: cuatro columnas al mismo tamaño (Mi Templo, Oráculo, títulos sobre la página, y Ágora hoy con las tres direcciones). Son recortes armados con los valores del código, no fotos del teléfono.

## 6. Inventario de rótulos, antes y después (A)

| Nivel | Hoy | A |
|-------|-----|---|
| Pantalla | Ágora (barra de abajo) | Ágora (barra de abajo) |
| Sección | Ver los 2 **encuentros** (enlace suelto) | **OLIMPO** · **ENCUENTROS** · Ver los 2 |
| Tarjeta del Olimpo | OLIMPO · Tu Aura de diciembre · la frase · ESTE MES EN MARIO BRAVO · Ver más | Tu Aura de diciembre · la frase · ESTE MES EN MARIO BRAVO · Ver más |
| Tarjeta del encuentro | PRÓXIMO **ENCUENTRO** · Nuevo · Yo también | Nuevo · Yo también |
| Total | 10: 1 + 1 + 8 | 10: 1 + 3 + 6 |
| Repetidas | **encuentro ×2**, Aura ×2, la sede ×2, el mes ×2 | Aura ×2, la sede ×2, el mes ×2 |

Por estado (ancho 360, contado por la página):

| Estado | Hoy | A |
|--------|-----|---|
| Con puesto, 2 encuentros | 10 rótulos, 4 repetidas | 10 rótulos, 3 repetidas |
| 1 encuentro | 8 rótulos, 3 repetidas | 8 rótulos, 3 repetidas |
| Sin encuentros | 8 rótulos, 4 repetidas | 9 rótulos, 3 repetidas |
| Sin Aura todavía | 10 rótulos, 4 repetidas (Olimpo ×2) | 10 rótulos, 3 repetidas (Olimpo ×2) |
| No participa | 8 rótulos, 2 repetidas (Olimpo ×2, encuentro ×2) | 8 rótulos, 1 repetida (Olimpo ×2) |

En "Sin Aura todavía" el segundo Olimpo es el de la frase "entrás al Olimpo", que es texto corrido y está bien.

## 7. Cuánto entra sin desplazar

Medido en el sketch, con el teléfono del 048 (360 × 800, 650 px útiles entre las dos barras). Positivo: sobran px. Negativo: hay que desplazar.

| Estado, a 360 | Hoy | A | B | C |
|---------------|-----|---|---|---|
| Con puesto, 2 encuentros, título de 2 renglones | **−13** | **+19** | −101 | −29 |
| 1 encuentro, título de 2 renglones | +31 | +19 | −65 | +13 |
| Sin encuentros | +85 | +85 | −12 | +67 |
| Sin Aura todavía, 2 encuentros | −13 | +19 | −101 | −29 |
| No participa | +138 | +162 | +49 | +120 |

A 390: hoy +16, A +44, B −93, C −10. A 412: hoy +54, A +78, B −68, C +34 (los cuatro con puesto y 2 encuentros).

- **La A entra entera en los 15 teléfonos medidos** (5 estados × 3 anchos), sin textos cortados ni piezas fuera del ancho.
- **Hoy se pasa 13 px a 360** cuando hay dos encuentros y el título del primero ocupa dos renglones (con "Nuevo" al lado, cualquier título de más de unas 14 letras). Con un título de un renglón, hoy entra.
- Con un solo encuentro la A deja menos aire que hoy (19 contra 31): suma dos rótulos y no tiene enlace que ahorrar. Igual entra.

Medición completa de los 60 teléfonos: `medicion.json`.

## 8. Prueba de 5 segundos (5 alumnos)

**Para qué:** saber si, de un vistazo, el alumno se lleva que Ágora tiene dos cosas y cómo se llaman.

**A quién:** 5 alumnos que todavía no abrieron Ágora (no salió a producción, así que sirve cualquiera). En la sede, antes o después de la clase.

**Qué se muestra:** `capturas/prueba-5s-A-360.webp` a pantalla completa en un teléfono, 5 segundos contados, y se da vuelta el teléfono. Si se puede, otros 5 alumnos con `capturas/prueba-5s-hoy-360.webp` para comparar. A cada alumno, una sola de las dos.

**Qué se dice antes:** "Te muestro una pantalla de la app cinco segundos. No es una prueba para vos, es para la pantalla."

**Qué se pregunta, en este orden y sin ayudar:**

1. "¿Qué había en esa pantalla?"
2. "¿Cuántas partes tenía? ¿Cómo se llamaba cada una?"
3. "¿Para qué te parece que sirve?"

**Qué cuenta como éxito:** al menos **4 de 5** nombran las dos partes con sus palabras, **"Olimpo"** y **"encuentros"** (vale "el Olimpo", "los encuentros"; vale "el asado" si además dicen "encuentro"), entre las preguntas 1 y 2.

**Qué anotar aparte:** las palabras que usan en lugar de las nuestras ("puntos", "tabla", "eventos" y la que no usamos). Si 3 o más dicen "Aura" o "mi puesto" pero no "Olimpo", la palabra Olimpo necesita una explicación además del título, y ahí entra la frase de la primera visita.

**Qué cuenta como fracaso de la A:** que no mejore a la de hoy en cuántos nombran las dos partes. En ese caso el problema no era el nivel de los títulos.

## 9. Qué verifiqué y qué no

Verificado:

- Los valores de cada pieza salen del código de la rama `feat/comunidad-2` (tamaños, pesos, colores, márgenes por ancho), con las tipografías reales y la foto de Sunión.
- Miré las capturas de las cuatro versiones a 360 en los cinco estados, a 412 en el estado principal, la lámina de títulos y la A al doble de tamaño.
- La página mide sola los 60 teléfonos: px que sobran o faltan, rótulos por nivel, palabras repetidas, textos cortados y piezas fuera del ancho.
- Que el título de página en tinta y el filete ya existen en la app.

No verificado (queda para Franco):

- **Nada de esto corrió en la app ni en un teléfono.** Es una réplica en HTML. La tarjeta del Olimpo de la réplica mide 363 px a 360; el código reserva 372 para su esqueleto, así que puede haber unos px de diferencia con la app real.
- No miré una por una las capturas de 390, ni las de 412 en los estados secundarios: ahí me apoyo en la medición.
- La prueba de 5 segundos está escrita, no hecha.
- Los textos nuevos ("Ver los 2", "Ya pasaron", "Ninguno por ahora") y si la tarjeta del encuentro puede perder la flecha.

## 10. Archivos

- `index.html`: las cuatro versiones, tres anchos, cinco estados y la lámina de títulos. Debajo de cada teléfono, la cuenta de rótulos y lo que sobra o falta.
- `IMPLEMENTACION.md`: el plan para la A (archivos, textos, estilos, tests). No toca código.
- `capturas/`: `antes-despues-360`, `portada-360-…` (cinco estados), `portada-390-…`, `portada-412-…`, `A-360-detalle-2x`, `titulos-mi-templo-oraculo-agora` y las dos de la prueba.
- `medicion.json`: los 60 teléfonos.
