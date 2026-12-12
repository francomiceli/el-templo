# Phase 223: La función de compartir y sus piezas por canal - Context

**Gathered:** 2026-12-09
**Status:** Ready for planning (sketches 055 y 056 hechos; leer la sección de cambios posteriores al final)

<domain>

## Phase Boundary

Un mismo gesto para compartir cualquier pieza de El Templo desde la app de alumnos. Esta fase entrega la función y su primera pieza (la invitación simple); las demás piezas las traen otras fases y usan esta función:

- 225: el resumen del año
- 226: los logros
- 227: "Mi semana en El Templo" y "Mi mes en El Templo"

Entra en esta fase:

- La pantalla de compartir, con la pieza en grande y un botón por canal.
- El generador de imagen único (historia de Instagram y vista previa del link).
- El formato "foto propia con los datos encima".
- El mecanismo para presentar una pieza a pantalla completa al abrir la app.
- El registro de qué pieza se abrió, se compartió y por qué canal.
- El Aura por compartir.
- El código de invitación nuevo, legible.
- La cuenta de Instagram de cada sede, configurable.

No entra: qué datos lleva cada pieza y cuándo aparece (fases 225, 226, 227), ni lo que le pasa al desconocido después de tocar o escribir (fase 224).

</domain>

<decisions>

## Implementation Decisions

### Fecha de estreno

- **D-01:** No hay fecha de estreno ni fecha de corte de datos. Franco: "lo vamos a ir haciendo y cuando esté listo estará listo". No armar cronogramas ni preguntar por fechas. Reemplaza al criterio 6 original del ROADMAP.
- **D-02:** Consecuencia de D-01 (Claude): los datos de una pieza se cuentan hasta el momento en que se arma; ningún diseño depende de una fecha fija.

### El gesto

- **D-03:** Tocar "compartir" en cualquier pieza abre una pantalla propia: la pieza en grande y debajo tres botones, "Historia de Instagram", "WhatsApp" y "Más". Cada botón manda lo que le sirve a ese canal. No se abre directo la hoja del teléfono.
- **D-04:** La app registra qué canal eligió el alumno (el botón que tocó). "Más" abre la hoja del teléfono con la imagen.
- **D-05:** El botón directo a historias de Instagram necesita una pieza nativa nueva en la app. Pedir OK a Franco antes de instalar cualquier dependencia.
- **D-06:** Nombre de la función para el alumno: "Compartir", a secas, en el botón y en el título de la pantalla. La narrativa de El Templo la lleva el nombre de cada pieza.

### Dónde vive

- **D-07:** El botón está dentro de cada pieza. No se agrega un lugar nuevo al menú por esta fase.
- **D-08:** "Invitar a alguien" en Mis invitados pasa a abrir la misma pantalla de compartir, con una pieza de invitación simple (imagen con el código). Toda forma de invitar usa el mismo gesto. Los menores quedan como hoy (ver D-20).
- **D-09:** Una pieza puede presentarse a pantalla completa al abrir la app (el "splash" que pidió Franco), para incentivar el uso. Cada pieza salta una sola vez. Nunca más de una por apertura de la app: si coinciden dos, salta la de período más largo y la otra queda en su lugar fijo.
- **D-10:** Esta fase construye el mecanismo de D-09. Qué piezas saltan y en qué momento lo decide la fase de cada pieza. Franco quiere que el alumno se encuentre con el resumen semanal al menos una vez por semana (fase 227).

### Qué lleva la pieza

- **D-11:** La pieza lleva solo el nombre de pila del alumno.
- **D-12:** La foto es opcional y la elige el alumno al compartir, de la cámara o de la galería, como en el Desafío de la Barra. Los datos van encima de la foto, al estilo de Strava. Sin foto, la pieza sale con el diseño de El Templo. No se usa la foto de perfil.
- **D-13:** La foto no se sube al servidor: queda en el teléfono. No hay moderación ni almacenamiento de fotos por esta función.
- **D-14:** Mostrar el código de invitación en la imagen es opcional y viene activado. En la pantalla de compartir hay un interruptor para sacarlo. Lectura de Claude: el interruptor saca el código de la imagen; el link de WhatsApp sigue siendo el de invitación.
- **D-15:** La imagen lleva una sola línea de llamada, con este texto de Franco: "Usá el código FRANCO-MICELI en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba". Sin dirección web y sin QR. El "3" sale de la configuración de Invitaciones (`accessesPerInvitation`), no va fijo.
- **D-16:** La cuenta de Instagram es la de la sede del alumno y se carga en el admin. Hoy existen @eltemplomdp y @eltemplobcn, que ya reciben mensajes para convertir. Nada de cuentas fijas en el código ni cantidad fija de sedes.

### Por canal

- **D-17:** Historia de Instagram: recibe la imagen. Al abrir Instagram, la app muestra un solo aviso corto que sugiere etiquetar la cuenta de la sede ("Etiquetá a @eltemplomdp"). No se copia ningún link ni se habla del sticker de enlace. La app no puede poner la etiqueta sola.
- **D-18:** WhatsApp: recibe un mensaje corto que el alumno puede editar, con el link de invitación. Propuesta de texto (Claude, sin corregir por Franco): "Mirá mi semana en El Templo. Te invito a probar 3 sesiones gratis: [link]". La vista previa del link muestra la pieza del alumno, con sus números y su nombre de pila, sin foto.
- **D-19:** No se agregan links de descarga de la app (App Store / Google Play) al mensaje ni a la imagen: el link de invitación es el único. Los botones de descarga van en la página de llegada (fase 224). Franco lo preguntó ("¿se puede o es demasiado?") y esta es la respuesta de Claude, sin confirmar por él.

### Privacidad

- **D-20:** Los menores de 18 no tienen piezas para compartir: no ven el botón en el resumen ni en los logros, y no les salta ninguna pieza al abrir la app. Siguen invitando con el link de texto de hoy. Se usa `isMinor` de `el-templo-api/src/modules/scheduling/community-visibility.ts`; sin fecha de nacimiento cuenta como adulto, igual que en la comunidad.
- **D-21:** Los adultos ocultos de la comunidad comparten como cualquiera. Publicar en su propia red es decisión suya cada vez; el consentimiento de la 219.1 cubre lo que se ve dentro de la app. (Parte de la opción elegida por Franco en "Menores".)

### Aura por compartir

- **D-22:** Esta fase construye el mecanismo: una pieza puede sumar Aura al compartirla, una sola vez por pieza, con un monto propio de cada tipo de pieza. No hay un monto único para todas.
- **D-23:** Montos fijados por Franco: +2 por compartir la semana y +2 por compartir el mes. Cuánto suman el resumen del año y los logros, y si la invitación simple suma algo, se decide en el discuss de cada una (fases 225 y 226). Franco corrigió la lectura inicial de Claude, que aplicaba +2 a todas las piezas. Referencia de escala (`el-templo-api/src/modules/aura/amounts.ts`): una sesión da 5, un regalo recibido da 2.
- **D-24:** El Aura por compartir se muestra con un ícono tipo "pickup" de videojuego. Referencia: sketches 045 y 046 (aura-pickup) y fase 220.1.
- **D-25:** El Aura se acredita cuando el alumno toca el botón de un canal, porque Instagram y WhatsApp no avisan si se publicó. Se acepta que alguien toque y cancele.

### Código de invitación

- **D-26:** El código pasa a ser NOMBRE-APELLIDO, con -2, -3 si se repite (ej. FRANCO-MICELI, FRANCO-MICELI-2). Reemplaza al formato actual `PREFIJO-XXXX` para todos los alumnos, incluidos los que ya tienen código.
  > Deshecho el 2026-12-10 por D-07 de la fase 224: vuelve el código PREFIJO-XXXX.
- **D-27:** Las invitaciones ya activadas no se tocan: se atan al alumno por `invitations.inviter_id`, no por el texto del código (verificado en `el-templo-api/src/db/schema/invitations.ts:43`).
  > Deshecho el 2026-12-10 por D-07 de la fase 224: vuelve el código PREFIJO-XXXX.
- **D-28:** El código viejo se guarda por detrás para que un link ya enviado y todavía sin abrir siga entrando. Franco preguntó si se podía reemplazar sin más; esto es lo único que se conserva y no lo ve nadie.
  > Deshecho el 2026-12-10 por D-07 de la fase 224: vuelve el código PREFIJO-XXXX.

### Claude's Discretion

- Nombres compuestos: primer nombre y primer apellido, sin tildes ni ñ (MUÑOZ → MUNOZ), sin espacios. Ajustar el largo máximo que acepta el servidor (hoy 24 caracteres, `el-templo-app/src/utils/invitation-code.ts`).
- Los menores conservan el código actual, para que su nombre completo no viaje en un link público. Franco fue avisado y no objetó.
- Cómo se genera la imagen de la vista previa en el servidor, dado que la foto no sale del teléfono.
- Forma del link por pieza para que el registro sepa qué pieza era.
- Qué eventos exactos se registran (abrió, compartió, canal, pieza) y dónde.
- Orden de prioridad entre el splash de una pieza y los otros avisos a pantalla completa que ya existen (consentimiento de comunidad, celebraciones).
- Qué hace la pantalla en el navegador (`app.eltemplo.org`), donde no hay app nativa.

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone

- `.planning/compartir-logros/MILESTONE.md` — objetivo, datos de producción, método, decisiones de Franco y lista de decisiones por fase
- `.planning/ROADMAP.md` §"Milestone: Compartir logros y resumen del año" — goal y criterios de las fases 223 a 227

### Invitaciones (fase 194)

- `.planning/phases/194-invitaciones/194-CONTEXT.md` — D-06 (link → registro → activar), D-10 (cupo de 2 por mes, se consume al activar), D-16 (canal asistido de recepción, el más usado)

### Privacidad y comunidad

- `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-CONTEXT.md` — D-05 (qué cubre el consentimiento), D-13 (menores siempre ocultos)
- `.planning/phases/218-cimientos-visibilidad-por-partes-y-aura-de-profes/218-CONTEXT.md` — D-04 (vocabulario: Olimpo, Ágora, encuentros), D-09 (menores)

### Aura que invita

- `.planning/phases/220.1-aura-que-invita/220.1-CONTEXT.md` — D-12 y D-13 (cómo se muestra el Aura que se puede ganar)
- `.planning/sketches/MANIFEST.md` — sketches 045 y 046 (aura-pickup), 036 (sellos), 033 (pantalla completa de celebración)

### Vocabulario

- `.docs/brand-landing/spec*.md` — reglas de marca ("sesión", nunca "clase"; nunca "promo")

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `el-templo-app/src/modules/bar-challenge/composables/useImageComposer.ts`: canvas 2D de 1080x1920, foto de cámara de fondo en modo cover, franja segura inferior de 240 px para historias, espera de fuentes, JPEG 0.85. Es la base del generador.
- `el-templo-app/src/modules/bar-challenge/pages/Resultado.vue:207-233`: comparte con `@capacitor/share` pasando un data URL como `url`, con descarga como alternativa. No está validado como historia de Instagram en teléfono real.
- `el-templo-app/src/pages/MisInvitadosPage.vue:341-356`: el "Invitar a alguien" de hoy (texto + link, copia como alternativa). Es lo que D-08 reemplaza.
- `el-templo-app/src/utils/invitation-view.ts:152` (`shareMessage`): texto actual del mensaje de invitación.
- `el-templo-api/src/modules/referrals/service.ts:139-183`: generación del código (lazy, `PREFIJO-XXXX`, 10 reintentos). Es lo que D-26 cambia.
- `el-templo-api/src/modules/referrals/invitation-overview.ts:65-74` (`buildInviteUrl`) e `invitation-settings.ts` (`accessesPerInvitation`, `monthlyQuota`).
- `el-templo-api/src/modules/scheduling/community-visibility.ts:34,46`: `isMinor` y `ADULT_AGE`.
- `sharp` ya está en el API (`el-templo-api/package.json:51`), usado solo para la foto de perfil.

### Established Patterns

- `app.eltemplo.org` es una SPA estática: nginx hace `try_files` a `index.html` (`deploy/nginx/app.eltemplo.org:9-17`). `el-templo-app/index.html` no tiene `og:*` y lleva `robots noindex`. Hoy ningún link de la app muestra imagen en WhatsApp. La vista previa de D-18 necesita HTML con metatags por link, que no existe.
- La app nativa lleva el código embebido: un cambio llega con un build de tiendas. No hay versión mínima ni aviso de actualización.
- Plugins de Capacitor instalados: share 8.0.1, camera 8.2.0, app, preferences, push. No están `filesystem` ni `browser`, ni nada de historias de Instagram.
- El Aura que se gana queda como asiento en `aura_transactions`; los hitos no tienen tabla propia.

### Integration Points

- Pantalla nueva de compartir: la abren Mis invitados (D-08) y las piezas de las fases 225, 226 y 227.
- Splash al abrir la app (D-09): convive con el pop-up de consentimiento y con `AuraCelebrationCard.vue`.
- `users.referral_code` (único por tenant): migración de datos para D-26 y columna o tabla para el código viejo (D-28). Las migraciones de `origin/master` y `origin/staging` llegan a la 0381 al 2026-12-09; re-verificar antes de escribir.
- Admin: campo de cuenta de Instagram por sede (D-16).
- `referral_cta_clicks` mide el tap en la tarjeta de Mi Templo; no hay evento de "compartió" ni de "abrió el link".

</code_context>

<specifics>

## Specific Ideas

- Franco pidió mirar Strava. Lo que hace (ayuda oficial, 2026-12-09): al compartir una actividad ofrece una galería de plantillas; una es el "sticker de estadísticas" con fondo transparente, y la foto de fondo la pone la persona dentro de Instagram. Tiene resumen mensual (pide 3 actividades en el mes, vive en una sección fija y se elige qué parte compartir) y resumen anual; no tiene resumen semanal compartible. Lo que pidió Franco va un paso más allá: la foto se elige dentro de la app.
- Texto exacto de la línea de la imagen, dicho por Franco: "Usá el código MICELI en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba".
- "+2 de aura por compartir con un ícono tipo pickup de videojuego".
- Franco sintió que la pieza se estaba cargando ("ya estamos cargando demasiado todo"). Regla que salió de ahí: un solo camino por canal. Instagram pasa por la cuenta de El Templo; WhatsApp pasa por el link. Aplicarla ante cualquier agregado.
- Material pendiente de Franco: capturas de lo que los alumnos ya publican por su cuenta. Es insumo del sketch.

</specifics>

<deferred>

## Deferred Ideas

### Para la fase 224 (la llegada del invitado)

- El invitado tiene que poder escribir el código a mano en la app (la línea de D-15 lo promete). Hoy el código entra solo por el link.
- Qué responde el staff a quien escribe a la cuenta de Instagram con un código y cómo carga esa invitación con el código.
- Botones de descarga de la app en la página de llegada, según el teléfono, sin perder el código.
- Un código NOMBRE-APELLIDO se puede adivinar: alguien puede usar el de un alumno que no conoce y gastarle el cupo del mes. Se resuelve junto con la decisión del cupo.

### Para la fase 227 (Mi semana y Mi mes)

- Tarjeta arriba de todo en Ágora, con la opción semanal y la mensual.
- En qué momento se ofrece el splash, para que cada alumno lo vea al menos una vez por semana.
- Idea de Franco ("tal vez"): que el resumen compartido sea visible para otros alumnos dentro de Ágora. Cruza con el consentimiento de la comunidad.

### Reviewed Todos (not folded)

- "Rollout de datos v5.1 — poblar milestone_exercise_id": coincidió por palabras sueltas, no tiene relación con la fase.

</deferred>

<post_discuss>

## Cambios posteriores al discuss (2026-12-09, tras los sketches 055 y 056)

Estas decisiones de Franco son posteriores y mandan sobre las de arriba cuando se contradicen.

- **D-29 (reemplaza D-03, D-04, D-05 y D-17):** no hay botones por canal ni entrada directa a Instagram. Al tocar "Compartir" se abre el menú clásico de compartir de Android o iOS con la imagen armada, y el alumno elige ahí Instagram, WhatsApp o lo que quiera. Franco: "me parece peligroso poner lo de entrada directa sin saber bien qué vamos a necesitar". No se registra la app en Meta ni se suma ninguna pieza nativa. Es el camino que ya usa el Desafío de la Barra (`@capacitor/share`).
- **D-30 (consecuencia de D-29, Claude):** la app no sabe qué app eligió el alumno. Se registra que abrió el menú de compartir y qué pieza era, no el canal. El criterio 4 del ROADMAP queda sin "por qué canal".
- **D-31 (ajusta D-25):** el Aura se acredita al tocar "Compartir", una vez por pieza.
  > Reemplazado el 2026-12-12 (Franco, probando en local: «me tomó como si lo hubiese compartido cuando en realidad no sucedió»): el Aura y el «ya compartido» cuentan SOLO si el menú del teléfono termina en compartido. Cerrarlo sin elegir nada, la descarga de respaldo o un fallo no cuentan. El menú se sigue abriendo primero, dentro del gesto. Ver `share-flow.ts`.
- **D-32 (ajusta D-18, Claude, sin confirmar por Franco):** por el menú del teléfono todas las apps reciben lo mismo: la imagen y un texto con el link de invitación. La vista previa del link en WhatsApp deja de ser el camino principal de la pieza; decidir al planificar si se construye igual para cuando el link viaja solo.
- **D-33:** la foto o el video se eligen dentro de la app de El Templo, antes de abrir el menú de compartir. Confirmado por Franco. La pantalla arranca con la pieza sin foto y un botón visible para sumarla (recomendación de Claude, sin confirmar).
- **D-34 (sketch 055, dirección B, ronda 3):** la pieza va sobre la foto, sin panel. "Mi semana de entrenamiento" lleva: título, sesiones como protagonista, "RUTAS QUE ENTRENÉ" con la lista, el mapa de músculos contra el margen derecho con lo más entrenado resaltado, y la línea de invitación. Sin nombre, sin período, sin minutos, sin "lo que más hice". Sin foto, el fondo es el templo de Sunión en terracota. Esto ajusta D-11: el nombre de pila no va en la imagen.
- **D-35 (sketch 056, variante A):** pantalla de compartir oscura a pantalla completa, con la pieza grande. Por D-29, los tres círculos de canal del boceto pasan a ser un solo botón "Compartir". El aviso de etiquetar a la cuenta de la sede se muestra antes de abrir el menú.
- **Video:** Franco lo quiere. Por el menú del teléfono se comparte un archivo, así que la app tendría que entregar el video ya con los datos encima. Investigar al planificar si es viable; si no, el video queda fuera de esta fase.
- **Datos de la pieza semanal (fase 227):** en producción casi nadie marca ejercicios (4 de 7.134 sesiones en 4 semanas). Rutas y mapa de músculos salen de lo que se dio en las sesiones a las que fue el alumno. Falta la confirmación de Franco. Ver `.planning/compartir-logros/RESEARCH-que-datos-lleva-la-pieza.md`.

- **D-36 (Franco, 2026-12-09, ajusta D-34):** el rótulo "RUTAS QUE ENTRENÉ" pasa a ser "CON MAYOR INTENSIDAD". Lista las 3 o 4 rutas más trabajadas en la semana o el mes del alumno, nunca más de 4. El mapa de músculos resalta lo que trabajan esas rutas listadas, no otra cosa. La fuente es lo que se dio en las sesiones a las que fue (confirmado: "todo el resto ok"). El cálculo es de la fase 227; en la 223 la pieza solo tiene que poder recibir hasta 4 rutas y sus zonas.
- **Confirmado por Franco ("todo el resto ok"):** la pantalla arranca sin foto con el botón para sumarla (D-33), los textos propuestos del sketch 056 y D-32.

Referencias: `.planning/sketches/055-pieza-en-una-historia/` y `.planning/sketches/056-pantalla-de-compartir/`.

</post_discuss>

---

_Phase: 223-La función de compartir y sus piezas por canal_
_Context gathered: 2026-12-09_
