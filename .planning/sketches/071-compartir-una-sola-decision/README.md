---
sketch: 071
name: compartir-una-sola-decision
question: "¿Dónde se elige qué va detrás de los datos (foto, video o fondo) en Compartir, y con cuántos controles a la vista: A · Sobre la pieza (3), B · Una puerta (2) o C · Todo a la vista (7)?"
winner: "A"
tags: [app, compartir, foto, video, fondos]
---

# Sketch 071: Compartir, una sola decisión

Abrir `index.html` con un servidor de archivos (o la página publicada). Rutas: `#a`, `#b`, `#c` y sus estados (`#a-elegir`, `-foto`, `-video`, `-armando`, `-error`, `-red`, `-hazana`, `-clara`, `-ruido`).
La comparación, la justificación de cada control, el cambio nativo y el guion de la prueba están en la página. La consulta de antes y después, en `consulta-abiertos-compartidos.sql`.

## Base

`origin/master` 590a8f415 (app 1.12.0), 2026-12-22. La pieza sale del generador real, con datos de mentira. Láminas de todos los estados en `capturas/*-todos-*.jpg`.

## Estados de hoy: botones visibles (con Cerrar y Compartir) · pieza a 360×640 · a 390×844

| Estado                | Botones | 360       | 390       |
| --------------------- | ------- | --------- | --------- |
| Entrada               | 9       | 21 %      | 42 %      |
| Elegir foto           | 11      | 15 %      | 35 %      |
| Elegir video          | 11      | 12 %      | 31 %      |
| Con foto / con video  | 7       | 28 %      | 50 %      |
| Armando               | 8       | 12 %      | 31 %      |
| Error de video        | 8       | 21 %      | 42 %      |
| Sin permiso de cámara | 9       | 13 %      | 35 %      |
| Sin conexión          | 2       | sin pieza | sin pieza |
| Hazaña                | 7       | 27 %      | 50 %      |

Toques hasta compartir, sin contar los de la galería o la cámara: 1 con el fondo puesto, 3 con foto, 3 con video.

## Cambio nativo de la galería única

`TemploVideo` suma `pickMedia`: en Android `PickVisualMedia.ImageAndVideo` (hoy `VideoOnly`), en iPhone `PHPickerFilter.any(of: [.images, .videos])` (hoy `.videos`). Si vuelve una foto: enderezar, achicar a 1920 px, JPEG en la caché y devolver la ruta. `share-resume.ts` tiene que reconocer `pickMedia` y la foto que vuelve por ese camino. La cámara no cambia.

## Ronda 2 (2026-12-22): ★ A con más énfasis y placa más despejada

Franco eligió la A y pidió dos cosas: que el botón de la foto sea lo primero que llama la atención, y reducir bastante el oscuro que queda debajo del código para que no tape la foto o el video.

- Botón terracota de 70 px con borde blanco, entra con un rebote y tres pulsos (nada de eso con movimiento reducido). La piedra se apaga detrás, solo en pantalla. «Compartir» queda oscuro con borde hasta que hay foto o video, siempre habilitado.
- Placa (semana, mes e invitación): `PIECE_CARD.photo.codeBottomGap` 255 → 84, el fundido al oscuro baja a 0,78 de opacidad, y sin foto la franja empieza en 1630 (hoy `YEAR_LAYOUT.band.top` 1347). Ese valor lo comparten «Mi 2026» y las hazañas, que no cambian: hay que separarlo. El sticker del video sale del mismo diseño.
- Sin probar: los 255 px se habían reservado para la barra de respuesta de Instagram (D-08 de la 225.1). Subir una placa a una historia y mirarla en dos teléfonos.
- Las láminas de B y C son de la ronda 1, con la placa anterior.

## Ronda 3 (2026-12-22): placa intermedia y cinta en crema

A Franco le gustó la dirección de la ronda 2 y pidió dos ajustes. Estos valores reemplazan a los de la ronda 2:

- Placa en el punto medio entre la original y la ronda 2: `codeBottomGap` 170, fundido a 0,89, y sin foto la franja empieza en 1488.
- La cinta «Etiquetá o mencioná» toma el color que tenía el botón de la ronda 1: fondo `#fbf3e6`, texto y arroba `#7e4529`.
- Consecuencia agregada por Claude, a confirmar: con foto o video (y en hazañas) «Compartir» pasa a terracota `#a8481f` con texto blanco, porque en crema se confundía con la cinta.
- `ShareTagBand.vue` también se usa en «Mi 2026»: falta decidir si ahí cambia de color.

## Ronda 4 (2026-12-22): hazañas con foto o video

- Franco confirmó: la cinta va en crema también en «Mi 2026».
- Pidió poder compartir las hazañas con foto y video, con la medalla en otro lugar. Hoy `layoutPieceCard` ignora la foto si la pieza es una hazaña.
- Boceto: sin foto queda igual (medalla de 450 px al centro). Con foto o video la medalla pasa a 270 px, abajo a la derecha, apoyada sobre los renglones de la unidad, sin halo, con el cartelito a la misma escala. Los datos bajan hasta la franja con los valores de la ronda 3. Se probó arriba a la derecha y se descartó: puede caer sobre la cara. Probado con sesiones, años, actividad especial y podio.
- En la pantalla de hazaña sin foto, el botón va arriba de todo para no tapar la medalla.

## Ronda 5 (2026-12-22): degradé más bajo y descargar el sticker

- Degradé (los textos no se mueven): fundido a 0,82 con `reach` 200, velo 500/250 a 0,50, sombra del título 0,42 con 120 arriba. Sobre blanco puro, el título queda en 3,7:1 (antes 7,1). La variante más suave daba 2,5 y se descartó.
- Pedido de Franco: descargar el sticker en todas las compartidas. Boceto: botón «Sticker» al lado de «Compartir» (no suma fila; son 4 controles al entrar en vez de 3). PNG transparente recortado a los datos, sobre una placa redondeada `#2e2925` al 82 %. Respeta el código mostrado u oculto.
- En la app hace falta guardar un PNG en la galería (plugin propio, build de tiendas). Pasarlo directo a Instagram pide un App ID de Facebook: queda afuera.
- Sin decidir: si descargar suma Aura (recomendación: no). Sin probar: que Instagram respete la transparencia en Android y iPhone.
- La página se rehízo con solo lo vigente (12-22, Franco la encontró confusa). La versión con las tres direcciones y las tablas quedó en `historial-rondas-1-a-5.html`.

## Ronda 6 (2026-12-22): el sticker va en la fila de la cinta

Pedido de Franco: el botón «Sticker» a la derecha de «Etiquetá o mencioná», no al lado de «Compartir». Mide 68 px de ancho, en crema como la cinta; «Compartir» recupera todo el ancho y el «✦ +2» va adentro. Hasta 429 px de ancho la cinta pierde el círculo con la arroba para que los renglones no se partan.

## Ronda 7 (2026-12-22): cinta angosta

Pedido de Franco: simplificar «Copiar» y achicar la cinta a lo ancho. Reemplaza las medidas de la ronda 6: copiar es solo el ícono (zona de toque de 48 px, tilde al copiar, etiqueta para lector de pantalla), la cinta ocupa lo que mide su texto y «Sticker» usa el resto de la fila. Sin círculo de arroba ni reglas por tamaño de pantalla.

## Ronda 8 (2026-12-22): Compartir más grande

A Franco le pareció chico al lado de la fila nueva: 66 px de alto (antes 52), texto de 20 px e ícono de 27. «Sticker» baja a 14 px para no competir.

## Ronda 9 (2026-12-22): Sticker proporcionado

Texto de 17 px e ícono de 25; el botón mide su contenido y la cinta toma el resto de la fila (reemplaza el reparto de la ronda 7).

## ✅ Diseño aprobado por Franco (2026-12-22)

Dirección A con los ajustes de las rondas 2 a 9: vale la última medida de cada cosa. Sigue sin probar: el PNG del sticker y la placa dentro de una historia de Instagram, en teléfono real.
