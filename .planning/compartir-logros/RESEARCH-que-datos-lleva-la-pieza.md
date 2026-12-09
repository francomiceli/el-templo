# Qué datos lleva la pieza compartible

Investigación pedida por Franco el 2026-12-09, al elegir la dirección B del sketch 055. Sirve al discuss de la fase 227 (Mi semana y Mi mes) y al de la 225 (resumen del año). Hecha con búsqueda web por un subagente; lo que no está en una fuente va marcado como criterio.

## Qué llevan las piezas de otras apps (verificado en fuentes)

- **Strava, entrenamiento de fuerza:** cinco piezas. La principal lleva 3 cifras (tiempo, pulso medio, volumen total) y un mapa muscular de frente y de espalda. Otra lleva solo volumen y un mapa chico. Dos son solo el mapa muscular, en versión transparente para poner sobre una foto o historia. <https://support.strava.com/hc/en-us/articles/45450432871693-Strength-Training>
- **Strava, resumen del mes:** cada tarjeta se comparte por separado. La de totales trae días, horas, distancia, desnivel, deporte principal y cantidad de actividades. Hay una de "días activos" y una vitrina de hasta 4 logros, entre ellos la racha. Pide 3 actividades en el mes. <https://support.strava.com/hc/en-us/articles/360057807412-Month-in-Sport>
- **Hevy (fuerza):** comparte el entrenamiento, los récords, un ejercicio y la constancia del mes. El reporte mensual trae récords, volumen, series, duración, calendario de constancia, racha activa, distribución muscular y los ejercicios más hechos. Versión clara, oscura o transparente; no pone foto propia de fondo. <https://www.hevyapp.com/features/shareable/>
- **Peloton:** sticker con las métricas sobre un fondo de video. Más de 500.000 historias de 89.000 miembros (caso publicado por Meta). <https://developers.facebook.com/success-stories/peloton/>
- **Hevy con el envío directo a historias:** +12% de instalaciones (caso publicado por Meta, tomarlo con cuidado). <https://developers.facebook.com/success-stories/hevy/>
- **Nike Run Club:** foto o póster con stickers y datos de la carrera. <https://www.nike.com/help/a/nrc-share>

Sin datos citables: Nike Training Club, Whoop, resumen mensual de Apple, Fitbod, ClassPass, F45, Wodify, Freeletics, Orangetheory.

## Qué hace que se comparta (verificado, con sus límites)

- Duolingo (dato propio): quien llega a 7 días de racha vuelve al día siguiente 2,4 veces más. No prueba que compartir la racha traiga gente. <https://blog.duolingo.com/how-duolingo-streak-builds-habit>
- Quien rompe una racha tiende a abandonar. <https://thedecisionlab.com/fr-CA/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification>
- Wrapped funciona por identidad: mostrarse único y parte de algo (comentario de marketing, no estudio). <https://news.clemson.edu/the-marketing-genius-of-spotify-wrapped/>

No se encontró evidencia directa de que "un dato protagonista y pocos secundarios" rinda más, ni de que la constancia le gane al volumen en clases grupales, ni de que una pieza de estas funcione como invitación para quien la ve.

## Video en Instagram (documentación de Meta)

<https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/>

- El fondo puede ser imagen (JPG o PNG, mínimo 720x1280) o video (H.264, H.265 o WebM, 1080p, hasta 20 segundos; en iPhone recomiendan menos de 50 MB).
- Encima va un sticker en JPG o PNG.
- Hace falta un Facebook App ID desde enero de 2023.
- La documentación no confirma dos cosas, que hay que probar en teléfono real: la transparencia del sticker sobre un video y la clave de video en iPhone.
- Strava y Hevy no mandan el video: guardan un sticker transparente y la persona lo pega en Instagram sobre su foto o video.

## Lo que hay en el sistema (código, sin medir producción)

- Sesiones: se cuentan para todos.
- Minutos, ejercicios más realizados y zonas: solo para quien hace la sesión con la app abierta. Quien pasa el QR tiene 0 minutos y ningún ejercicio. Se puede completar con lo que se dio en la sesión a la que fue.
- "Semanas seguidas viniendo" no existe como dato, pero se calcula de las sesiones para todos. La racha que existe hoy es de días.
- Medido en producción el 2026-12-09 (ver abajo): casi nadie registra ejercicios propios.

## Medición en producción (solo lectura, 2026-12-09, con OK de Franco)

Ventana: lunes 2026-11-09 a domingo 2026-12-06. Base `eltemplo`, tenant 1.

- De 7.134 sesiones contadas, 7.130 son el registro del check-in en la sede y 4 se hicieron con la app marcando ejercicios.
- Por semana entrenan entre 743 y 820 alumnos (1.100 distintos en las 4 semanas). Con ejercicios propios: entre 0 y 2 por semana.
- Días con sesión por alumno y semana: 1 día 921, 2 días 1.164, 3 días 533, 4 días 383, 5 días 128, 6 o más 19. Dos de cada tres tienen 1 o 2.
- Ningún alumno tiene el mismo día un check-in y una sesión de app: las sesiones no se cuentan doble.
- Todos los check-in por QR (5.040) y manuales (2.097) tienen el horario asociado. Wellhub: 93 filas, que no generan sesión.
- El check-in no guarda qué se dio ese día. La planificación está por semana, día y nivel (`sessions.day_id`, por ejemplo `W43-sabado-delta`), no por horario. Para saber qué rutas y músculos le tocaron a un alumno hay que cruzar su check-in con la planificación de su nivel para ese día; ese cruce no está guardado en la base y hay que construirlo.

Consecuencia: "Rutas que entrené" y el mapa de músculos no pueden salir de lo que cada alumno registró. Tienen que salir de lo que se dio en las sesiones a las que fue.

## Recomendación (criterio de Claude)

- Protagonista: sesiones del período. Es lo que un extraño entiende de un vistazo y vale para todos los alumnos.
- Hasta dos secundarios. El primero, constancia (semanas seguidas). El segundo, el cuerpo: zonas entrenadas, que es lo que Strava y Hevy muestran en fuerza.
- Afuera: minutos (en sesiones de horario fijo son casi iguales para todos), Aura, nivel y puesto en el Olimpo (un extraño no los entiende).
- Opciones dibujadas en el sketch 055, ronda 2: B1 constancia, B2 constancia y cuerpo, B3 todo.
