# Phase 225: El resumen del año - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning (sketch 057 cerrado: ver D-18 a D-27)

<domain>

## Phase Boundary

Cada alumno adulto que llega al piso recibe "Mi año en El Templo": hasta 5 tarjetas con datos verdaderos de su año, cada una compartible por separado con la función de la fase 223, más una tarjeta general. Quien no llega al piso ve una tarjeta de bienvenida y conoce igual la función de compartir.

No entra: datos por meses, rutas más trabajadas y mapa de músculos (son de la 227), el profe con el que más entrenó, rachas, comparaciones entre alumnos, ni una fecha de estreno.

Sin push hasta que el milestone esté completo. Sin bump de versión dentro de la fase.

</domain>

<decisions>

## Implementation Decisions

### Formato

- **D-01:** El resumen son varias tarjetas, cada una con sus datos y cada una compartible por separado, más una tarjeta general que también se comparte. Máximo 5 tarjetas en total, contando la general (Franco).
- **D-02:** Un dato que no aplica al alumno no aparece. Una tarjeta que queda casi vacía no se muestra. Nadie ve un dato en cero.
- **D-03:** Cada tarjeta se comparte con el botón de la 223 y lleva el código de invitación (con el interruptor para sacarlo), como cualquier pieza.

### Las tarjetas (títulos de trabajo: los definitivos salen del sketch)

- **D-04, "Constancia":** sesiones totales como protagonista, semanas en las que vino y su semana récord (la semana con más sesiones). Ejemplo: "35 sesiones · 17 semanas · tu semana más fuerte: 6".
- **D-05, "Tu momento":** horario preferido (franja u hora), día de la semana favorito solo si hay uno claro (a 1 de cada 4 le sale empate), y madrugador o nocturno solo si el número vale la pena. Ejemplo: "Sos de la mañana · tu día es el martes · 22 sesiones antes de las 8".
- **D-06, "Tu camino":** tiempo en El Templo (sale de la fecha de ingreso, así el antiguo luce sus años) y las sedes donde entrenó si fueron más de una. Las sedes se nombran por su calle.
- **D-07, "Más que entrenar":** Aura del año, actividades con Aura (todo lo que el alumno hizo en El Templo además de entrenar y que le dio Aura: Franco pidió tomar "las actividades con Aura" como los eventos especiales), veces que usó el registro del día, y el Aura que dio y que recibió de compañeros y profes (Franco). Claude: se muestran cantidades, sin nombres de otras personas.
- **D-08, la general:** lo principal de las otras cuatro en una sola tarjeta.
- **D-09:** Descartadas por Franco: el profe con el que más entrenó (ex 8) y las rutas más trabajadas con el mapa de músculos (ex 13). Descartadas por Claude sin objeción: racha (el dato guardado está en 0 para 876 de 926), "tu mes más fuerte" (rompe la regla de los meses), comparaciones con otros (es un ranking) y compañeros con los que más coincidió (expone a otros).

### Nombre y período

- **D-10:** Se llama "Mi año en El Templo", en línea con "Mi semana en El Templo" y "Mi mes en El Templo".
- **D-11:** Sin aclaración del período: los números van a secas, sin "desde mayo". Franco eligió la opción más limpia sabiendo que la app cuenta desde el 4 de mayo de 2026.
- **D-12:** Los números no tienen que ser estrictamente exactos (Franco: "si los números no son estrictamente exactos no pasa nada"). Se usa una sola definición de sesión, la de Mi Templo (`completed_sessions`), por simplicidad.

### Quién lo recibe

- **D-13:** Piso de 10 sesiones. Lo reciben unos 700 adultos de 926 activos. Quien no llega ve una sola tarjeta de bienvenida ("Tu camino en El Templo recién empieza"), con su tiempo en El Templo y el botón para invitar.
- **D-14:** Los menores de 18 no tienen piezas (D-20 de la 223). Los alumnos en pausa cuentan como activos y lo reciben (supuesto de Claude).

### Aura y estreno

- **D-15:** Compartir suma +2 de Aura por tarjeta, la primera vez que se comparte cada una (hasta 10 con las 5). Franco: en el diseño la suma de Aura tiene que estar bien señalizada.
- **D-16:** La fase lleva sketch antes de planificar (método del milestone): direcciones de arte distintas, vistas en el marco real de una historia, con los títulos definitivos de las tarjetas y la señal del Aura bien visible.
- **D-17:** Sale para todos de una, sin grupo de ensayo. Antes de publicar, Claude hace una revisión liviana de algunos resúmenes generados, sin exigir coincidencia exacta. Reemplaza el criterio 6 del ROADMAP (30 resúmenes a ojo y un grupo chico primero). Franco preguntó por qué se insistía con el ensayo y decidió que no hace falta.

### Claude's Discretion

- Umbrales de "dato claro": cuándo hay un día favorito, cuándo vale mostrar madrugador o nocturno, cuántos registros del día justifican la línea, cuándo una tarjeta está "casi vacía".
- Qué tipos de movimiento de Aura cuentan como "actividad" en D-07 y cómo se nombran.
- Cómo se avisa el estreno (el aviso a pantalla completa de la 223) y dónde queda el resumen después.
- Cómo se identifica cada tarjeta para compartir y para el Aura (una pieza por tarjeta).
- Texto de la tarjeta de bienvenida y de cada dato.

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/compartir-logros/RESEARCH-resumen-del-ano.md` — relevamiento del 2026-12-10: definición de sesión, datos candidatos con p10/p50/p90, casos raros, tres resúmenes de ejemplo, qué reutiliza de la 223 y las consultas SQL
- `.planning/compartir-logros/MILESTONE.md` — objetivo, método y datos de partida
- `.planning/ROADMAP.md` §"Phase 225: El resumen del año" — criterios (el 2 queda ajustado por D-11, el 3 por D-12 y el 6 por D-17)
- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md` — la función de compartir, Aura por pieza, privacidad, splash
- `.planning/phases/224-la-llegada-del-invitado/224-CONTEXT.md` — código de invitación y llegada del invitado
- `.planning/sketches/055-pieza-en-una-historia/` y `.planning/sketches/056-pantalla-de-compartir/` — dirección de arte ya elegida para la pieza y la pantalla de compartir

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `year` ya está en `PIECE_KINDS` y la tabla `share_pieces` no necesita migración para un tipo nuevo. Ver si varias tarjetas del mismo año entran como `piece_ref` distintos o hace falta otro tipo.
- `registerPieceKind`, `registerSplashProvider` (hoy vacío), el lienzo de 1080x1920, `SharePage.vue` y el flujo de compartir de la 223.
- Mi Templo cuenta todas las filas de `completed_sessions` (`progression/routes.ts:87-96,221`). Cada check-in crea una fila espejo (`attendance/service.ts:433`).
- `check_in_responses` (registro del día): 572 de 926 alumnos lo usaron, 338 cinco veces o más, datos desde el 2026-03-29.

### Established Patterns

- `PieceContent` tiene un solo número grande: hay que ampliarlo para 2 o 3 datos secundarios por tarjeta.
- Tabla o ruta nueva dispara los gates de tenancy y los conteos fijos (ver SUMMARYs de la 224).
- Herramientas de la cadena en el worktree: `.docs/tools/check.sh`, `reglas-ejecutor-224.md`, `prompt-ejecutor-224.md` (adaptar para la 225) y `prodq.sh` (consultas de solo lectura a producción).

### Integration Points

- Datos medidos: sesiones p10/p50/p90 = 4 / 35 / 91. Semanas 3 / 17 / 30. Antigüedad 0 / 6 / 28 meses. 230 alumnos entrenaron en más de una sede. 202 tienen menos de 10 sesiones.
- Rarezas: 60 días con doble fila de asistencia, 17 alumnos con conteos que difieren en más de 2, 20 con pausa desde mayo, 5 importados el 2026-03-16 sin fecha real de ingreso, las visitas de Wellhub no generan sesión.
- El Aura es casi 5 por sesión (90% del total): en D-07 interesa lo que NO es de sesiones.

</code_context>

<specifics>

## Specific Ideas

- Franco listó los datos que imaginaba: sesiones totales, eventos especiales, profes, horario preferido y veces que usó el registro del día, y pidió más ideas "así". De la preselección de 13 salió el agrupado en 4 tarjetas más la general.
- "No digo que vayan a quedar todas pero para preseleccionar, que todas sean compartibles y que haya una más general también compartible."
- La suma de Aura tiene que estar bien señalizada en el diseño.

</specifics>

<deferred>

## Deferred Ideas

- **Fondos por defecto para «Mi semana»** (idea de Franco, 2026-12-10): si el alumno quiere compartir sin foto propia, ofrecerle algunos fondos de El Templo para elegir, por ejemplo los templos de la ronda 1 del sketch 057 adaptados. Llevarla al discuss de la 227.
- **Aura por racha de asistencia en la semana** (idea de Franco, 2026-12-10): función nueva. Llevarla al discuss de la 227 ("Mi semana"). Hoy la racha solo la mueve completar una sesión en la app y el QR no cuenta: una racha por asistencia arreglaría eso.
- El profe con el que más entrenó: el sistema no guarda quién dio cada sesión, solo las puntuaciones (desde julio, 572 alumnos).
- Rutas más trabajadas y mapa de músculos en el resumen del año: depende del cálculo de la 227.
- Eventos y encuentros como dato propio: hoy hay un solo encuentro cargado (2026-12-03).

</deferred>

<post_discuss>

## Cambios posteriores al discuss (sketch 057, 2026-12-10)

- **D-18:** La tarjeta 1 se llama «Mi entrenamiento» (Franco cambió «Mi constancia»).
- **D-19:** En el resumen del año la foto propia del alumno no es prioridad (Franco: "lo de la foto no nos importa tanto"). Las tarjetas se sostienen con un fondo fijo de El Templo.
- **D-20:** Con el código oculto la línea deja de ser una invitación: dice «Escribí a @eltemplomdp» y ofrece 1 sesión gratis de prueba, no 3 (Franco). Revisar al planificar si esto también cambia la línea sin código de las piezas de la 223.
- **D-21:** La paleta es la cálida de la app y las TV (carbón, crema, terracota). El navy que pedía un brief externo no es de la marca (Franco).
- **D-22:** No se espera que nadie comparta más de una tarjeta (Franco). Cada tarjeta se diseña para valer sola; no hace falta que se distingan entre sí.
- **D-23:** Se llama «Mi 2026 en El Templo» (Franco). Reemplaza el nombre de D-10. El sobretítulo de cada tarjeta es «MI 2026 EN EL TEMPLO».
- **D-24:** En la tarjeta del tiempo, la palabra MESES o AÑOS va a un tamaño similar al del número («7 MESES», «3 AÑOS»), no como etiqueta chica (Franco).
- **D-25:** En la app el resumen abre con una pantalla de presentación y termina con una de cierre que mira al 2027: más aventuras, entrenamientos y encuentros al aire libre (Franco). Textos propuestos por Claude en el sketch 057, ronda 4, sin confirmar.
- **D-26:** Dirección de arte: la C del sketch 057 en su versión de la ronda 4 (crema con el relieve de las anillas, número y títulos en Montserrat pesada, datos en Geologica, código en franja oscura propia, márgenes de Instagram de 250 y 340 px sobre 1920). Igual para las cinco tarjetas y la de bienvenida. Títulos: Mi entrenamiento · Mi momento · Mi camino · Más que entrenar · Mi 2026 en El Templo.
- **D-27:** Textos de presentación y cierre aprobados por Franco: sobretítulo «TU 2026 EN EL TEMPLO», «Este 2026 lograste más de lo que creés.», «Clase a clase fuiste armando tu camino en El Templo. Te presentamos este resumen para que compartas tus logros.»; cierre «Que el 2027 nos encuentre entrenando.», «Por más entrenamientos, más aventuras y más encuentros al aire libre. Gracias por ser parte de esta comunidad.». Referencia visual: `.planning/sketches/057-mi-ano-en-el-templo/` (ronda 4).

- **D-28 (Franco, 2026-12-10, antes de ejecutar):** «Mi momento» se muestra a todo el que tenga hora clara o franja, y suma el dato «sesiones a esa hora» (ej. «142 sesiones a las 19»; con franja, «sesiones a la noche»). Medido en prod (solo lectura): con la regla anterior (hora + día claro o madrugador/nocturno) la veían 352 de 998 alumnos con 10+ sesiones; así la ven ~920. Si la hora grande ya es antes de las 8 o desde las 20, no se repite la línea de madrugador/nocturno (daría el mismo número). Medición de cortes: las clases empiezan en punto (7 a 10 y 17 a 20); hora exacta pasa el 40% en 885 de 998; madrugador (antes de las 8 = la de las 7) 77; nocturno (desde las 20) 114: los cortes de `YEAR_SUMMARY_RULES` quedan como estaban.

- **D-29 (Franco, 2026-12-10, después de ejecutar la 225):** sale la tarjeta 3 «Mi camino» (meses/años en El Templo) y la antigüedad sale también de la tarjeta general. Las sedes, si hacen falta, pasan a la tarjeta del porcentaje.
- **D-30 (Franco):** tarjeta nueva del porcentaje: «Estás dentro del X% que más entrenó en <sede por calle> · y del Y% de todas las sedes». Sesiones = días distintos de 2026 (como la tarjeta 1); sede = donde más entrenó; se compara contra TODOS los que entrenaron al menos una vez en 2026 en el gimnasio (2.391 al 10-12). Porcentaje redondeado hacia ARRIBA a 1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50 (nunca dice más de lo que es). Sin la palabra «ranking» ni puestos.
- **D-31 (Franco):** tarjeta nueva de ejercicios, UNA sola con hasta cuatro líneas «+ de N»: dominadas (negativas incluidas), minutos de vertical, minutos de plancha y sentadillas (ruta pistol + sentadillas). Sale de cruzar cada asistencia con la plani de su nivel ese día; es un piso (mínimo prescripto, una pasada). Detalle, clasificación y cobertura (100%) en `.planning/compartir-logros/RESEARCH-ejercicios-y-porcentaje-del-ano.md`.
- **D-32 (Franco):** el circuito cooperativo del cierre cuenta a la MITAD (sus filas parecen metas del grupo).
- **D-33 (propuesta de Claude, aceptada en bloque):** redondeo con escala fina (repeticiones 50…5000; minutos 5…120, ver el relevamiento §7); una línea aparece desde 50 repeticiones o 5 minutos; la tarjeta aparece con al menos 2 líneas. Clases especiales (Verticales, Yoga, Open Gym) no cuentan; días sin plani cargada se saltean.
- **D-34 (Franco):** «Más que entrenar» aparece siempre que haya Aura ganada en el año: Aura como número grande, el resto solo si existe (reemplaza el mínimo de 5 actividades + registros del día).
- **D-35:** quedan 6 tarjetas posibles: Mi entrenamiento · Mi momento · porcentaje · ejercicios · Más que entrenar · general. El Aura por compartir llega hasta 12 (+2 por tarjeta, D-15). Los `ref` siguen siendo `2026*10+n`: hay que decidir al planificar si se renumeran o si la 3 queda libre (nada salió a producción, se puede renumerar).
- **D-36:** la tarjeta 4 «Lo que entrené» deja la lista de filas y pasa a una grilla de dos columnas: dos celdas arriba y dos abajo, cada una con «+ DE» chico en terracota, el número grande y la etiqueta debajo («DOMINADAS», «MINUTOS DE VERTICAL»), en el estilo de la crema del sketch 057 C. Con 3 líneas, dos arriba y una abajo a la izquierda; con 2, una fila de dos. El título «Lo que entrené» se queda. Los números se achican para entrar en su media columna y nada pisa la franja del código (fin del contenido a 24 px o más de y 1347).
- **D-37:** la tarjeta 3 del porcentaje no lleva título en la imagen (el sobretítulo «MI 2026 EN EL TEMPLO» se queda). De arriba hacia abajo: «DENTRO DEL» / número / «QUE MÁS ENTRENÓ EN SU SEDE» (sin el nombre de la calle; la API puede seguir mandando `branch.name`, la app lo ignora en la imagen). El dato chico «X% / de todas las sedes» se queda y con el espacio que libera el título queda a 24 px o más de la franja. «Mi constancia» queda solo como nombre de la tarjeta en la pantalla (fichas, «Mi constancia · 3 de 6», presentación): `YearCardSpec.hideTitle` separa el nombre de pantalla del título de la imagen.
</post_discuss>

---

_Phase: 225-El resumen del año_
_Context gathered: 2026-12-10_
