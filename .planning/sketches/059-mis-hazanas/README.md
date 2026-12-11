---
sketch: 059
name: mis-hazanas
question: "¿Qué dirección de arte tienen las cuatro medallitas de la fase 226 (antigüedad, sesiones, actividades especiales, podio) en la barra de Mi Templo, en «Mis hazañas», en la pieza que se comparte y en el aviso al ganar una, y cómo se llaman?"
winner: null
tags: [app, mi-templo, hazanas, medallitas, compartir, historia, instagram, aura, fase-226]
---

# Sketch 059: Mis hazañas

## Design Question

La fase 226 le da al alumno cuatro medallitas debajo de su nombre, en la barra de Mi Templo, en este orden: **antigüedad** («2 años»), **sesiones** («100»), **actividades especiales** («×3») y **podio** («×4»). Reemplazan al sello de veterano y a la línea de antigüedad; la ficha dorada de Aura sigue en la barra. La que no se ganó se ve medio en gris con «×0». Al tocarlas se abre «Mis hazañas».

¿Qué forma, material y tipografía tienen las medallitas para que **a tamaño de barra** (unos 30 px de alto, cuatro en fila junto a la ficha de Aura, en 390 px de ancho) se lean el símbolo y el número? ¿Y qué nombres llevan, con palabras de El Templo?

Una sola ronda, tres direcciones de arte. Las tres muestran las mismas cuatro superficies con los mismos datos de ejemplo.

## How to View

Abrir `.planning/sketches/059-mis-hazanas/index.html` en el navegador. No necesita conexión: las tipografías están copiadas en `assets/fonts/` (de `@fontsource` de la app), el relieve y el logo salen de `el-templo-app/public/` con rutas relativas.

Botones de arriba:

- **Superficie:** S1 · La barra (Mi Templo entero, en un teléfono de 390 px), S1 · Las barras de cerca (las nueve barras juntas: tres direcciones por tres alumnos), S2 · Mis hazañas, S3 · La pieza (dentro de una historia de Instagram), S4 · El aviso.
- **Dirección:** las tres juntas o una sola.
- **Alumno** (S1 y S2): alumna con todo (2 años · 100 · ×3 · ×4), alumno intermedio (6 meses · 50 · ×0 en gris · ×1) y alumno nuevo (las cuatro en gris).
- **Pieza** (S3): 100 sesiones, 2 años en El Templo y podio de la semana. Con o sin el marco de Instagram.

También se abre una vista directa con la dirección: `index.html?sup=cerca`, `?sup=hazanas&est=inter`, `?sup=pieza&pie=pod&dir=C`.

Sin abrir el navegador, las capturas están en `capturas/`:

| Captura | Qué se ve |
|---|---|
| `01-barra-alumna-con-todo.png` | Mi Templo con la barra de la alumna con todo, en las tres direcciones |
| `02-barra-alumno-intermedio.png` | Ídem, alumno intermedio (las especiales en gris) |
| `03-barra-alumno-nuevo.png` | Ídem, alumno nuevo (las cuatro en gris) |
| `04-barras-de-cerca.png` | Las nueve barras a 2x: la comparación clave del tamaño de barra |
| `05` a `07-mis-hazanas-*.png` | «Mis hazañas» para los tres alumnos, con la línea de lo que entra sin desplazar |
| `08-pieza-100-sesiones.png` | La pieza de sesiones en una historia, las tres direcciones |
| `09-pieza-2-anos.png` | La pieza de antigüedad |
| `10-pieza-podio-de-la-semana.png` | La pieza de podio |
| `11-aviso-100-sesiones.png` | El aviso a pantalla completa al llegar a 100 sesiones |

## Variants

- **A · Monedas**: dracmas acuñadas con borde irregular y gráfila de puntos, en bronce los primeros escalones y en oro viejo los altos (antigüedad desde 1 año, sesiones desde 100, especiales y podio desde 5). Llevan el símbolo en relieve: la lechuza de Atenas, las anillas, la antorcha y el podio con estrella. El número va en una **contramarca**, un sello oscuro troquelado sobre el canto (como las contramarcas de las monedas antiguas), en Montserrat 900. La no ganada es un cospel gris, gastado y sin acuñar, con el símbolo apenas insinuado y una contramarca clara «×0».
  - Nombres: **La Histórica · La Tenaz · La Aventurera · La Olímpica** (son monedas: femeninas).
- **B · Laureles**: coronas dibujadas a línea, cada una de la planta de un juego griego: **pino** (antigüedad), **laurel** (sesiones), **mirto con bayas** (especiales) y **olivo** (podio, el de Olimpia). Adentro, el símbolo a trazo: reloj de arena, barra con discos, llama sobre la copa y el monte con estrella. El número va **al lado**, en Cormorant Garamond (serif clásica, «×» en cursiva), tal como lo dijo Franco: «ícono x4». Crema sobre el terracota de la barra, tinta terracota sobre la crema y dorado apagado sobre el oscuro del aviso. La no ganada es la corona punteada, sin hojas, con el símbolo punteado.
  - Nombres: **Veteranía · Atleta · Ofrenda · Olimpo**.
- **C · Piedra tallada**: en la barra, las cuatro forman **un solo friso**: metopas de piedra crema separadas por triglifos, el lenguaje de los relieves de las piezas y de la roseta del sello actual. Cada metopa lleva su figura en bajorrelieve dentro de un rebaje (columna, escalinata, altar con llama, frontón con tres figuras) y el número grabado abajo en Cinzel. En grande, cada una es una estela suelta. La no ganada es la piedra lisa y gris, con el contorno marcado a lápiz y «×0» apenas rayado.
  - Nombres: **La Columna · La Escalinata · El Altar · El Frontón** (las partes del templo, de la base a la cima: el podio es el frontón).

## What to Look For

- **El tamaño de barra (captura 04).** Es la pregunta principal. Mirar si a 30 px se reconoce cada símbolo y si el número se lee sin esfuerzo. Mirarlo también en un celular real.
- **El gris.** Si dan ganas de tenerla o si parece rota. A deja una moneda gastada, B una corona punteada y C la piedra sin tallar.
- **«2 años» y «6 meses».** Son los números más largos. En A van en la contramarca, en B uno arriba del otro, en C en versalitas.
- **Convivencia con la ficha de Aura.** A trae metal dorado al lado de la ficha dorada (ver la nota). B es la más liviana. C es un bloque de piedra que pesa como la ficha.
- **La pieza.** Que la medallita se reconozca sobre el relieve y que la pieza siga siendo de la misma familia que «Mi semana» (logo, número grande, franja del código).
- **Los nombres.** Cada dirección trae su juego. Se pueden mezclar.

## Notas

- **Qué dirección resuelve mejor la barra (lectura de Claude, sin confirmar):** **C** y **A** se leen mejor que **B**. La C tiene la figura más grande (24 px), con contraste propio porque la piedra crema contrasta con el terracota, y el número va abajo, sin competir con la figura. La A tiene el número más legible (contramarca oscura con letra blanca, el mismo recurso que una notificación), pero la lechuza y la antorcha a 34 px quedan chicas. La B es la más elegante en grande y la más débil en chico: las cuatro coronas se parecen entre sí, el símbolo de adentro mide unos 12 px y la fila llega justo hasta la ficha de Aura en la alumna con todo.
- **Dorado.** El theme de sketches reserva el dorado para el Aura. La A usa oro viejo para los escalones altos, como pedía la dirección. Si gana la A, conviene pasar a bronce y cobre (o bronce y plata cálida) para no competir con la ficha de Aura.
- **El ancho.** Las tres entran en el lugar que deja la barra de hoy (foto de 52 px, ficha de 80 px y la columna del nombre de unos 194 px), sin tocar márgenes. La B es la más justa.
- **El podio cuenta semana y mes juntos** en un solo número (supuesto de la 226). La pieza del podio es de un podio puntual («2.º, podio de la semana») y la medallita muestra el total (×4): ver si confunde. Si se quieren separados, son dos medallitas y la fila no entra en la barra.
- **Sesiones sin escalón.** Se muestran con «×0» como las demás (la frase de Franco). En «Mis hazañas» se aclara «te faltan 18 sesiones para las 25».
- **La pieza** no lleva el nombre del alumno. Lleva «MI HAZAÑA», el número grande, el nombre de la hazaña y, en el podio, el período. La sede no aparece.
- **«Ya sumaste el +2»**: en «Mis hazañas» se muestra una ya compartida (sin pickup) junto a las que todavía dan +2.
- **Datos de ejemplo** inventados («te faltan 7 meses para los 3 años», «esta semana vas 5.º en tu sede»).
- La línea punteada de «Mis hazañas» marca los 844 px de alto de pantalla: la cuarta medallita queda debajo del pliegue en las tres.

## Cierre del sketch (Franco, 2026-12-11)

- **Gana la A · Monedas.**
- **Nombres de las cuatro medallitas:** «La Histórica» (antigüedad), «La Tenaz» (sesiones), «La Aventurera» (actividades especiales) y «La Olímpica» (podio). Los tres primeros los dictó Franco en reemplazo de «La Antigua», «La Constante» y «La Festiva»; para sesiones dijo «tenaz o tenacidad» y queda «La Tenaz» por seguir la forma de las otras.
- Las capturas de `capturas/` son anteriores al cambio de nombres: muestran los nombres viejos de la A.
- Quedan abiertos para el planificador (sin decidir por Franco): el dorado de las monedas frente al dorado del Aura (propuesta: bronce y cobre, el oro reservado al Aura), que la pieza de un podio puntual no muestre el total «x4», y que la cuarta hazaña queda bajo el pliegue en «Mis hazañas».
- **«La Histórica» sin búho (Franco, 2026-12-11):** en lugar de la lechuza, la moneda de antigüedad lleva algo de tiempo: un reloj (de arena o similar).
