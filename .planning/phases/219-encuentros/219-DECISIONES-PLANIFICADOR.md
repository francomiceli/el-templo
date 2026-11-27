# Fase 219 — Decisiones que tomó el planificador

Para que Franco las revise. Una línea por decisión: qué se eligió y por qué. Las decisiones de Franco
(D-01 a D-29) están en `219-CONTEXT.md` y las del diseño en `219-UI-SPEC.md` ("Decisiones de Claude para
revisar", 1 a 16); acá no se repiten. En los planes se citan como "DP-n". En todos los casos se eligió lo
más conservador y lo más parecido a lo que ya hace la app.

## Cómo se guardan los encuentros

1. **Tres tablas: grupo, fecha e inscripción.** El grupo guarda lo que no cambia después de publicar (si es con "Asisto" o reservable, el horario, el Aura, quién puede anotarse y si se avisa al publicar). Cada fecha guarda todo lo demás, porque D-29 pide que cada fecha se edite sola, incluso el nombre y la portada.
2. **Cada vez que alguien se anota es una fila nueva; la baja queda marcada, no se borra.** Así "Asisto → baja → Asisto" funciona con el candado del Aura (una acreditación por fila) y queda el historial.
3. **Las sedes convocadas se guardan en cada fecha, como en Novedades, y nunca vacías.** D-11 pide sedes concretas: no existe "vacío = todas".
4. **Cada fecha guarda su zona horaria**: la de la sede del lugar, o la de la primera sede convocada si el lugar es escrito. Ejemplo: "Playa Varese" convocada a las sedes de Mar del Plata usa la hora de Argentina. Así la hora de inicio, la baja y los avisos se calculan siempre igual.
5. **Las horas se guardan como texto "21:00"**, igual que los horarios de Reservas.
6. **Si un horario de Reservas se borrara de verdad, el reservable queda sin horario y no se rompe nada.** Hoy los horarios no se borran (se dan de baja), así que es solo una red de seguridad.

## Aura

7. **El Aura de "Asisto" tiene su propia fuente ("encuentro")**, con migración aparte. Por qué: el detalle de Aura dice "Pusiste "Asisto": Fiesta de fin de año" y no se mezcla con los regalos.
8. **No entra en el tope diario de Aura** (lo recomendado en el CONTEXT): anotarse a la fiesta el mismo día que vas a clase no te achica el Aura de la clase.
9. **No sale en la celebración de Aura de Mi Templo**: al anotarse ya aparece "Vas a {título}. Sumaste 1 de Aura.". Los movimientos en contra tampoco se celebran.
10. **Al darse de baja se resta exactamente lo que se dio por esa inscripción**, leído del movimiento original, no el Aura que tiene hoy el encuentro. Si no se dio nada (Aura 0 o módulo apagado), no se resta nada.
11. **Si el gimnasio tiene apagado el módulo de Aura, anotarse no da Aura** (igual que los regalos).
12. **La fila de configuración de Aura "encuentro" se siembra en 1 como espejo**, igual que la de la foto de perfil. El valor real es el de cada encuentro.

## Anotarse

13. **Tocar "Asisto" con el cupo lleno no te pone solo en la lista de espera**: responde "Se llenó justo. Podés anotarte en la lista de espera." y el alumno elige. Por qué: el UI-SPEC trae ese texto y así nadie queda en una lista que no pidió.
14. **Si alguien pide la lista de espera y justo se liberó un lugar, entra directo** (con su Aura).
15. **"Alumno activo" para anotarse = la definición de Novedades** (`users.status = 'activo'`). Para ver los nombres en "quiénes van" sigue la regla de hoy (plan vigente). Ejemplo: un ex alumno en un encuentro "abierto a toda la comunidad" se anota y ve el número, pero no los nombres.
16. **"Convocado" = la sede del alumno está entre las convocadas.** Un alumno con plan de todas las sedes ve los encuentros de su sede; si se convoca a todas, los ve todos.
17. **Anotarse y darse de baja, hasta la hora de inicio.** La hora de llegada no cuenta.
18. **En una fecha cancelada no se puede anotar ni dar de baja.** El Aura de quien se había anotado queda.
19. **Subir el cupo o quitarlo hace entrar a la lista de espera en orden**, con su Aura y el aviso "¡Conseguiste lugar!". Bajarlo por debajo de los anotados no se permite.
20. **Para que dos alumnos no se pasen del cupo tocando a la vez**, la fecha se bloquea mientras se anota uno (Reservas hoy no lo hace; acá sí).
21. **Reservable con el alumno en la lista de espera de Reservas**: la tarjeta muestra "Sos el N.º en espera", igual que un encuentro propio.
22. **Reservable a más de 31 días**: se ve cuántos van pero no las caras ni "Ver todos", porque la lista de Reservas no acepta fechas tan lejanas.
23. **"Otras fechas" muestra una fecha cancelada solo a quien estaba anotado en ella.** Los demás no la ven.

## Avisos

24. **"Al publicar" y "Último llamado" van solo a alumnos activos de las sedes convocadas, aunque el encuentro esté abierto a toda la comunidad.** Por qué: no mandar avisos a ex alumnos. Quien entra a la app igual lo ve.
25. **Categorías de avisos sin crear una nueva**: "al publicar" y "último llamado" respetan el interruptor "Novedades"; recordatorio, cambio, cancelación y "conseguiste lugar" respetan "Entrenamiento" (el de los recordatorios de clase y la lista de espera de Reservas). Por qué: una categoría nueva pide migración y no aparece en el Perfil de la app vieja.
26. **Último llamado: 3 días antes a las 10:00 de la zona del encuentro**, a los convocados que no se anotaron ni están en espera. No sale si el cupo está lleno, ni si el encuentro se publicó menos de 48 h antes de esa hora (llegaría casi junto al aviso de publicación). En un grupo de varias fechas sale por fecha solo con "pocos anotados": menos de la mitad del cupo, o menos de 10 si no hay cupo.
27. **Recordatorio: el día anterior a las 10:00 de la zona del encuentro**, solo a los anotados (no a la lista de espera). Si el encuentro se publicó después de esa hora, no sale.
28. **Los avisos de cambio y de cancelación van a los anotados y a la lista de espera de esa fecha.** Los dos dijeron que querían ir.
29. **Cambiar la fecha o la hora vuelve a habilitar el recordatorio y el último llamado** de esa fecha, para que salgan con los datos nuevos.
30. **Si en una misma edición cambian dos o más cosas, el aviso dice "Cambiaron los datos: {título}"** con "Revisá la fecha, la hora y el lugar." [BORRADOR, como el texto de la tarjeta].
31. **El aviso sobre la tarjeta junta todos los cambios hasta la hora de inicio.** Ejemplo: si el lunes cambió el lugar y el martes la hora, dice "Cambiaron los datos".
32. **Los avisos de "al publicar", recordatorio y último llamado salen solo a quien tiene la app con avisos** (como Novedades). Los de cambio, cancelación y "conseguiste lugar" quedan además en la bandeja de quien no tiene avisos.
33. **Destino de los avisos: Mi Templo más la ruta del encuentro.** La app vieja (1.9.x) abre Mi Templo y la nueva abre la página del encuentro, sin pedir versión mínima.

## Admin

34. **El admin de sede ve los encuentros que convocan alguna de sus sedes**, sin editar (D-19).
35. **"Sumar fechas": el tope de 6 cuenta solo las fechas no canceladas.** Si se canceló una, se puede sumar otra.
36. **Editar un reservable**: solo nombre, textos, portada, sedes (sumar) y la fecha, que tiene que caer el mismo día de la semana del horario. La hora y el lugar son los del horario.
37. **El calendario pide hasta 62 días por vez** (un mes con sus bordes).
38. **Los anotados de un reservable en el admin salen de la vista de Reservas que ya existe**, sin duplicar la lista.
39. **Portada con foto: solo se aceptan fotos subidas desde el editor** (carpeta `encuentros/portadas` del almacenamiento de El Templo), igual que los logos de patrocinadores.
40. **El dibujo "Templo" es una silueta de templo dibujada (frontón y columnas) al 12 % sobre el marrón oscuro**, no el archivo del logo. Por qué: así la copia de los dibujos de la app y la del admin son idénticas y un test las compara.

## Técnicas (sin efecto para el alumno)

41. **Las rutas nuevas van en `/api/members/encuentros` y `/api/admin/encuentros`**, fuera de Reservas, para no sumar el control extra de las rutas de Reservas.
42. **Tope de pedidos para "Asisto" y "Darme de baja": 30 por minuto por conexión y 20 por alumno.** El Aura no se puede inflar igual: cada baja resta lo que dio el alta.
43. **La línea de base de errores de tipos se rehace al empezar la fase**, y cada test nuevo del admin suma un error esperado porque el admin no tiene instalado el corredor de tests.
44. **El salto a Reservas lleva también la sede del horario (`&sede=`)**, que el encuentro ya conoce. Así Reservas no tiene que averiguar a qué sede pertenece el horario; si la sede no es una de las que el alumno puede elegir, se ignora.
45. **En el calendario del admin, un reservable muestra cuántas reservas tiene su horario ese día** (y cuántos en la lista de espera de Reservas), con el cupo del horario. Por qué: el encuentro reservable no tiene anotados propios (D-07), así que sin esto la barra diría siempre 0.
46. **"Editar esta fecha" usa un calendario de una sola fecha**: se cambia esa fecha por otra, no se suman fechas ahí (para eso está "Sumar fechas"). En un reservable solo deja elegir el día de la semana del horario.
