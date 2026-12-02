# Encargo: implementar la portada de Ágora (sketch 048, variante D)

Este texto es para el agente que programa en `/home/franco/projects/et-comunidad-2` (rama `feat/comunidad-2`).

---

Vas a implementar la **portada de Ágora** en la app de alumnos (`el-templo-app`) y un cambio chico en la API (`el-templo-api`). El diseño ya está elegido por Franco: es la **variante D** del sketch 048.

## Por qué existe este trabajo

Franco vio Ágora en su teléfono y dijo: "se ven muchos botones y pills, le falta diseño como lo que tiene ahora el Oráculo, una presentación que invite a entrar". Hoy la primera pantalla tiene 10 controles (8 son selectores del Olimpo: flechas de período, pestañas de tabla, pills de sede, la "i"), y lo que el alumno viene a ver (quién va arriba y dónde está él) casi no se ve: en un teléfono de 360 px entran 2 filas del Olimpo y su propia fila queda fuera de la pantalla.

La solución es separar en dos niveles. Una **portada** que responde "¿cuánta Aura sumé este mes, dónde estoy y quiénes van arriba en mi sede?" con 4 controles como mucho, y el **detalle de hoy** (lista de 10, tablas, sedes, períodos, encuentros pasados) a un toque. No se inventa ninguna función: se reordena lo que ya existe.

## Qué leer antes de escribir código

Todo está en `.planning/sketches/048-portada-de-agora/`:

1. `index.html`: abrilo y mirá la variante **D** en los 9 estados y los 3 anchos. En el código, la D es la función `pageD` (con `dOne` y `encCardMT`) y el bloque de CSS "D · EL MARCADOR ELEGIDO". Los valores de ahí son los de la app; usá los mixins y tokens reales, no copies hex.
2. `README.md`: la sección "Rondas 2 y 3" (qué es la D y qué quedó decidido), la sección 3 (textos de "tu lugar", privacidad, empates, decisiones de la fase 221 que cambian) y la sección 6 (mini spec).
3. `capturas/D-360-*.webp`, `D-390-*.webp`, `D-412-*.webp`: cómo tiene que verse cada estado.

Del código actual: `modules/agora/pages/AgoraPage.vue`, `modules/agora/components/` (sobre todo `OlimpoPanel.vue`), `stores/useAgoraStore`, `utils/olimpo-view.ts`, `constants/agora-copy.ts`, `modules/progression/components/EncuentroCard.vue`, y como referencia de estilo `modules/anatomy/pages/GuiaHomePage.vue` y `modules/plan/components/OraculoPlanCard.vue`.

## Qué construir

### 1. La portada (`/agora`)

Dos piezas, en este orden:

**a) La tarjeta del Olimpo.** Material terracota premium, el mismo de la tarjeta de planes de Oráculo (`pd-frame` + `pd-frame-terracota`, `pd-card` + `pd-card-terracota`, `pd-line` + `pd-line-terracota`). Adentro, de arriba abajo:

- rótulo "OLIMPO" y título "Tu Aura de {mes}", con los tamaños y pesos del rótulo y el título de las tarjetas de Oráculo;
- el Aura del mes del alumno en un número grande dorado (el dorado se usa solo para Aura);
- un texto con su lugar: "**Vas 34.º en Mario Bravo.** Estás a **2 de Aura** del puesto de arriba.";
- el rótulo "PRIMEROS EN {sede}" y los tres primeros del mes (foto, puesto, nombre, Aura);
- el botón "Ver más", con el estilo del botón de la tarjeta de planes.

Toda la tarjeta es **un solo botón** que abre el detalle del Olimpo; "Ver más" es un dibujo adentro, igual que en `GuiaHomePage.vue`.

**b) El próximo encuentro.** Es `EncuentroCard` tal como se ve en Mi Templo (rótulo "Próximo encuentro", cuánto falta a la derecha, botón de anotarse con su ficha de Aura), más la marca "Nuevo" cuando corresponde. No es un componente nuevo. Debajo, un enlace "Ver los N encuentros" si hay más de uno, o "Encuentros que ya pasaron" si no hay próximos pero sí pasados. Sin encuentros próximos va el aviso de hoy ("No hay encuentros próximos").

### 2. Las dos pantallas de detalle

- **Olimpo:** aloja `OlimpoPanel` sin rediseñarlo. Al llegar desde la portada abre en la tabla del mes, la sede del alumno y el período actual, con la pestaña elegida a la vista (hoy "Aura del mes" queda fuera de pantalla en 360).
- **Encuentros:** todos los próximos y `AgoraPastEncuentros`.

Las dos tienen que dejar marcado el botón Ágora de la barra de abajo y permitir volver a la portada.

### 3. El dato que falta en la API

`GET /api/members/aura/olimpo?tabla=mes&periodo=esta` ya trae casi todo (los tres primeros en `board.rows`, el lugar del alumno en `board.me`, los empates, el acceso). Falta poder decir "estás a X de Aura del puesto de arriba" cuando el alumno está fuera de los 10 que se muestran.

Agregá `board.me.above: { rank, aura } | null`: el puesto distinto inmediatamente superior al del alumno, `null` si va primero o no tiene Aura. Se calcula en `rankOlimpo` (`el-templo-api/src/modules/aura/olimpo-rank.ts`), que ya tiene la lista completa. Hay que declararlo en el tipo de `me` del servicio y en `meSchema` (`olimpo-schemas.ts` rechaza campos no declarados), con casos nuevos en el test de `olimpo-rank` y en la prueba de integración de la ruta. No hace falta migración.

### 4. Los estados

Dibujá y probá los 9 del sketch: fuera de los 10, primera visita, día 2 del mes (casi sin datos, con empates), sede sin nadie, va 1.º, oculto del Olimpo, sin encuentros, encuentro "Nuevo", movimiento reducido. Los textos de cada uno están en el README (sección 3 y "Rondas 2 y 3"). Van todos a `agora-copy.ts`; los que son borrador llevan la marca `[BORRADOR]` como los demás.

## Reglas que no se negocian

- **Privacidad:** la portada muestra solo lo que el servidor ya le manda a ese alumno. "A cuánto estás" es un número: nunca se nombra a quien está arriba. El alumno oculto, el menor y el que no tiene plan no ven nombres ni puestos.
- **Empates:** no inventes un orden. Usá `board.rows[0..2]` como llegan. Si un puesto lo comparte más gente de la que se muestra, ese lugar dice "N alumnos" con tres caras (mirá el estado "Día 2 del mes").
- **Lo que hoy funciona tiene que seguir igual:** el punto del botón Ágora se apaga al entrar a la portada con las mismas condiciones de hoy (`shouldMarkAgoraSeen`); el aviso del lunes (`parseAgoraDeepLink`) abre directo el detalle del Olimpo en la semana pasada y todas las sedes; anotarse a un encuentro refresca solo esa tarjeta.
- **Una sola llamada para la portada.** El store ya guarda cada combinación de tabla, sede y período, así que el detalle debería abrir sin esperar. Ojo: `OlimpoPanel` llama a `resetOlimpo()` al montarse y borra esa memoria; resolvelo sin romper el comportamiento actual de "cada entrada arranca en lo que elige el servidor".
- **Nada de medir la pantalla con código para acomodar piezas.** En iPhone eso puede colgar la app (trampa conocida del proyecto). Los tamaños salen del CSS.
- **Movimiento:** solo el destello del botón y la entrada del número, y todo detrás de `prefers-reduced-motion: no-preference`.
- La palabra "ranking" no aparece en nada que vea el alumno. Las sedes se nombran por su calle. Sin azul.
- Las del proyecto (`CLAUDE.md`): sin `console.log` (usar el logger), sin `any`, `git add` con rutas explícitas, sin push ni instalar dependencias sin preguntar, sin subir la versión.

## Puntos abiertos: avisá, no decidas solo

1. **El número del alumno oculto.** En el sketch el oculto ve su Aura del mes y "Tu Aura sigue sumando". La API hoy le devuelve la respuesta vacía, así que ese número necesita un dato más (solo el Aura propia, nunca la de otros). Proponé cómo mandarlo; si resulta caro o riesgoso, dejá ese estado sin número y decilo.
2. **360 px con un encuentro "Nuevo":** el encabezado de la tarjeta ("Próximo encuentro", "Nuevo" y "En 3 días") entra justo. Verificalo y, si no entra, proponé la salida.
3. **Alumnos sin foto:** el círculo con iniciales es del mismo terracota que la tarjeta y se pierde. Hay que darle contraste sobre este fondo sin cambiar el avatar en el resto de la app.
4. **Qué encuentro va en la portada** cuando hay varios: el sketch asume el primero que manda el servidor, y si hay uno "Nuevo", ese.
5. Este trabajo cambia cinco decisiones de la fase 221 (D-15, D-17, D-20, D-25 y D-28; el detalle está en la sección 3 del README). Dejalo anotado donde la fase registra sus decisiones.

## Cómo sé que está terminado

- En 360, 390 y 412 px, la portada tiene **4 controles como mucho y ningún selector**, y en el estado común (alumno con puesto y un encuentro con título de un renglón) **entra entera sin desplazar**. Si el contenido no entra, la página se desplaza: nunca se corta.
- Los 9 estados se ven como en las capturas `D-*`.
- Tocar la tarjeta abre el Olimpo en la tabla del mes; el aviso del lunes sigue cayendo en la semana pasada; el punto de la barra se apaga igual que hoy.
- La lógica que arma la portada a partir de la respuesta vive en una función pura con un test por estado. Los cambios de la API tienen sus tests.
- Typecheck y lint pasan en la app y en la API.

Al terminar, contá: qué quedó hecho, qué decidiste en los puntos abiertos y por qué, qué verificaste mirándolo y qué no pudiste verificar, y qué necesita que Franco pruebe en su teléfono.

## Respuestas de Franco a los puntos abiertos (2026-12-02)

1. **Oculto:** SIN número. La tarjeta del oculto no muestra su Aura (no se agrega ningún dato a la API para eso).
2. **360 px con "Nuevo":** verificarlo midiendo en las capturas. Si no entra, "Nuevo" pasa al lado del título del encuentro (propuesta de Claude, avisar si se aplicó).
3. **Sin foto:** círculo marfil con las iniciales en terracota, solo dentro de la tarjeta del Olimpo.
4. **Qué encuentro:** SIEMPRE el más cercano en fecha (como Mi Templo), aunque haya uno "Nuevo" más adelante.
5. Anotar en la fase 221 las cinco decisiones que cambian (D-15, D-17, D-20, D-25, D-28).

Ejecutar con `gsd-executor`/agente `model: sonnet`, en secuencia (ningún otro ejecutor en la copia al mismo tiempo).
