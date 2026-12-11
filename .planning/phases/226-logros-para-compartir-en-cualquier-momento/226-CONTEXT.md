# Phase 226: Logros para compartir en cualquier momento - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning (sketch 059 cerrado el 2026-12-11: gana la A · Monedas)

<domain>

## Phase Boundary

El alumno tiene cuatro «medallitas» debajo de su nombre, en la barra de arriba de Mi Templo, y una pantalla propia, «Mis hazañas», donde las ve en grande y comparte las que ganó con la función de compartir de las fases 223 y 225.1.

Entra en la fase:

1. Las cuatro medallitas (antigüedad, sesiones, actividades especiales, podio) con su cálculo en el servidor.
2. Guardar los puestos del Olimpo de cada semana y de cada mes al cerrar el período (hoy no se guardan).
3. La barra de Mi Templo con las medallitas en lugar del sello de veterano y de la línea de antigüedad.
4. La pantalla «Mis hazañas».
5. La pieza de logro (tipo `achievement`, que ya existe como valor sin registrar) con su Aura por compartir.
6. El aviso a pantalla completa al ganar una hazaña nueva.

No entra: que otros alumnos vean las medallitas de un compañero, logros de racha, programas, El comienzo, Conquer, Desafío de la Barra, niveles y escalones de Aura.

</domain>

<decisions>

## Implementation Decisions

Todas son de Franco (2026-12-11) salvo las marcadas como de Claude.

### Qué medallitas hay

- **D-01:** son cuatro, en este orden de izquierda a derecha: **antigüedad, sesiones, actividades especiales, podio**. La antigüedad es la primera que se lee.
- **D-02:** la medallita de Aura NO existe. El Aura sigue en su ficha dorada, sin escalones. (Franco eligió primero escalones 250, 500, 1000 y 2000 y después reemplazó la medallita por la de actividades especiales: los escalones quedan sin uso.)
- **D-03:** fuera del estreno, porque el dato no alcanza: racha (2 alumnos llegaron a 7 días y no cuenta a quien pasa el QR), programas (0), El comienzo (0), Conquer (0), Desafío de la Barra (1) y nivel (no hay historial).

### Qué dice cada medallita

- **D-04 Antigüedad:** muestra el tiempo («2 años»). Escalones: los mismos del sello y del aviso de aniversario que ya existen: 3 meses, 6 meses, 1 año y después cada año. Sale de la fecha de ingreso (`users.created_at`).
- **D-05 Sesiones:** muestra el escalón alcanzado («100»). Escalones: **25, 50, 100, 150, 200**. Se cuenta lo registrado (días distintos con sesión, desde mayo de 2026); no se estima lo anterior. Al tocar la medallita se aclara «desde mayo de 2026».
- **D-06 Actividades especiales:** muestra las veces («x3»). Cuenta una por cada asistencia a una actividad marcada como especial en la grilla (`activities.is_special`), desde mayo de 2026.
- **D-07 Podio:** muestra las veces («x4»). Cuenta los podios (los 3 primeros de la sede) de Aura **sumada**, de la **semana** y del **mes**. El podio de Aura recibida no cuenta.
- **D-08:** hay que **guardar** los puestos del Olimpo semanales y mensuales al cerrar cada período. Los podios pasados **no se recalculan**: se cuenta desde el estreno y todos arrancan en «x0».
- **D-09:** las cuatro medallitas se ven **siempre**. La que no se ganó va medio en gris con «x0» (o sin escalón), «así dan ganas de tenerla», y al tocarla dice qué falta (ejemplo: «te faltan 20 sesiones»).

### Alumnos antiguos

- **D-10:** el día del estreno cada alumno ve lo que ya ganó en antigüedad, sesiones y actividades especiales (todo se calcula con datos guardados). Solo el podio arranca en cero (D-08).
- **D-11:** un alumno con años en El Templo puede figurar con pocas sesiones porque el registro empieza en mayo de 2026: se acepta, y su antigüedad real se ve en la primera medallita.

### El lugar en la app

- **D-12:** las medallitas van en la barra de arriba de Mi Templo (`MiTemploHeader`), debajo del nombre.
- **D-13:** las medallitas **reemplazan** el sello de veterano pegado al nombre (la roseta pasa a ser la medallita de antigüedad) y la línea de texto de antigüedad.
- **D-14:** tocar cualquier medallita abre una **pantalla propia con las cuatro** en grande: qué es cada una, cuánto falta para la próxima y el botón «Compartir» en las ganadas. Ese es el «lugar propio» del roadmap.
- **D-15:** la pantalla se llama **«Mis hazañas»**.

### Compartir y Aura

- **D-16:** de antigüedad y de sesiones se comparte **solo el escalón actual** (con 110 sesiones se comparte «100 sesiones»; los de 25 y 50 quedaron atrás).
- **D-17:** cada **podio** es una pieza propia y se puede compartir cada vez que se gana. Las **actividades especiales** se comparten al llegar a **1, 5, 10 y 25**.
- **D-18:** compartir una hazaña suma **+2 de Aura, una sola vez por escalón o por podio**, igual que el resto de las piezas (mecanismo D-22 a D-24 y D-31 de la 223).
- **D-19:** la invitación simple sigue **sin sumar** Aura al compartirla.
- **D-20:** los **menores de 18** ven las medallitas y «Mis hazañas», pero sin botón «Compartir» y sin avisos de pieza (se mantiene D-20 de la 223).

### Aviso

- **D-21:** al ganar un escalón o un podio nuevo salta un aviso a pantalla completa al abrir la app, con la medallita y «Compartir» (uno por apertura, como hoy: D-09 y D-10 de la 223). El día del estreno **nadie** recibe avisos por lo ya ganado: lo descubren en la barra.

### Sketch

- **D-22:** antes de planificar va un sketch (`/gsd-sketch`) con direcciones de arte distintas para: el ícono y el nombre de cada medallita, la barra con las cuatro (ganadas y en gris), la pantalla «Mis hazañas» y la pieza que se comparte. Los nombres de las cuatro medallitas se eligen ahí, con palabras de la narrativa de El Templo.

### Cierre del sketch 059 (Franco, 2026-12-11)

- **D-23:** dirección de arte **A · Monedas** (`.planning/sketches/059-mis-hazanas/`): monedas acuñadas tipo dracma, con el número en una contramarca oscura sobre el canto; la no ganada es una moneda gris sin acuñar.
- **D-24:** nombres de las medallitas: **«La Histórica»** (antigüedad), **«La Tenaz»** (sesiones), **«La Aventurera»** (actividades especiales) y **«La Olímpica»** (podio).

- **D-25:** la moneda de «La Histórica» NO lleva el búho del sketch: lleva un símbolo de tiempo (reloj de arena o similar).

### Claude's Discretion

- Color de las monedas: el dorado está reservado al Aura; por defecto bronce y cobre, con el oro solo si no compite con la ficha de Aura.
- Que la pieza de un podio puntual («2.º, podio de la semana») no muestre el total «x4» de la medallita.
- Que la cuarta hazaña no quede bajo el pliegue en «Mis hazañas», si se puede sin achicar las otras.

- Cómo se guarda el puesto del Olimpo (tabla nueva o no), el job que cierra la semana y el mes, y los ids numéricos estables de cada hazaña para `share_pieces.piece_ref`.
- Qué pasa con los empates en el tercer puesto del podio: seguir la regla que ya usa la pantalla del Olimpo.
- La sede del podio es la del alumno al cierre del período.
- Los 367 importados sin fecha real de ingreso (5 activos): se usa la fecha guardada, sin trato especial.
- Texto exacto de «qué falta» en cada medallita y de la aclaración «desde mayo de 2026».
- Qué proveedor de aviso se registra y su prioridad frente al resumen del año (hoy gana el período más largo; un logro vale 0).
- Si el aviso de aniversario existente (push y Aura a los 3, 6 y 12 meses) se toca: por defecto no; la medallita convive con él.

</decisions>

<canonical_refs>

## Canonical References

- `.planning/compartir-logros/MILESTONE.md` — objetivo, método y decisiones del milestone; sección «226».
- `.planning/ROADMAP.md` — «Phase 226: Logros para compartir en cualquier momento» (criterios de éxito).
- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md` — D-07, D-09 a D-16, D-20 a D-24, D-29, D-31, D-34 (gesto único, qué lleva la pieza, menores, Aura por pieza, avisos).
- `.planning/phases/225-el-resumen-del-a-o/225-CONTEXT.md` — D-09 (racha descartada), D-15 (+2 por tarjeta), D-26 (dirección de arte), D-29 (la antigüedad salió del resumen del año y queda libre para un logro).
- `.planning/phases/225.1-las-piezas-al-formato-del-resumen/225.1-CONTEXT.md` y `225.1-UAT-RESPUESTAS.md` — formato de la pieza, relieves, foto, «squats», error y «Reintentar».
- `.planning/compartir-logros/RESEARCH-resumen-del-ano.md` y `RESEARCH-que-datos-lleva-la-pieza.md` — qué dato se puede calcular para todos; vitrina de logros de Strava.
- `.planning/sketches/036-*` (sello de antigüedad, roseta con anillos), `045-*` y `046-*` (Aura como pickup), `051-*` (podio de medallones del Olimpo), `057-mi-ano-en-el-templo/README.md` (medallón de logro, ronda 2), `058-fondos-sin-foto/README.md` (formato de pieza vigente).
- Memorias de Franco que aplican: vocabulario de la narrativa (nada de «ranking», «clase», «promo», «Wrapped»), sedes por su calle, sin fechas de estreno, sketches como direcciones de arte distintas.

</canonical_refs>

<code_context>

## Existing Code Insights

### Datos de producción (2026-12-11, 920 alumnos activos, 24 menores)

- Antigüedad: menos de 3 meses 269; 3 a 5 meses 165; 6 a 11 meses 197; 1 año 164; 2 años 72; 3 años 48; 4 años 5.
- Sesiones (días distintos en `completed_sessions`): 0 → 7; 1 a 9 → 189; 10 a 24 → 175; 25 a 49 → 225; 50 a 74 → 161; 75 a 99 → 93; 100 a 149 → 68; 150 a 199 → 2. Con los escalones de D-05, 549 alumnos tienen alguno el día del estreno.
- Actividades especiales (medido el 2026-12-11): las asistencias a actividades con `is_special` existen desde el 2026-07-18, no desde mayo (167 filas). Por alumno: 33 con 1, 16 con 2 a 4, 6 con 5 a 9, 4 con 10 a 16. Total 59 alumnos (48 con membresía vigente). Nadie llega a 25. La aclaración «desde mayo de 2026» vale solo para sesiones.

### Reusable Assets

- API, piezas: `el-templo-api/src/modules/share/types.ts` (`PIECE_KINDS` ya incluye `achievement`; `ref` es entero), `piece-kinds.ts` (`registerPieceKind` con `validateRef` obligatorio), `aura/amounts.ts` (`SHARE_PIECE_AURA.achievement = null`: pasa a 2), `share/service.ts` (`recordShareEvent`, una vez por pieza), `share/splash-providers.ts` (`registerSplashProvider`), `db/schema/share-pieces.ts` (sin migración para un tipo nuevo).
- API, datos: `modules/shared/tenure-milestones.ts` y `jobs/tenure-milestones.ts` (hitos de antigüedad), `progression/routes.ts` (conteo de sesiones de Mi Templo), `attendance/service.ts` + `activities.is_special`, `aura/olimpo-tables.ts`, `olimpo-rank.ts`, `olimpo-period.ts`, `olimpo-push.ts` (tablas, puestos y aviso del lunes; el puesto NO se guarda).
- App, piezas: `modules/share/piece-copy.ts` (`pieceCardOf`: un tipo que no es semana ni mes cae en `plainCard`, sobretítulo + número grande + unidad), `piece-spec.ts`, `compose-piece-card.ts`, `useSharePieceStore.open()` + ruta `compartir`, `SharePieceSplash.vue`, `AuraPickup.vue`.
- App, barra: `components/MiTemploHeader.vue` (solo en `/mi-templo`, montado desde `layouts/MainLayout.vue`), `VeteranSeal.vue`, `utils/veteran-seal.ts`, `utils/tenure.ts`, `utils/mi-templo-header.ts`.
- App, Olimpo: `modules/agora/pages/AgoraOlimpoPage.vue`, `components/OlimpoPodium.vue`.

### Lo que hay que saber antes de planificar

- No existe el concepto «logro» en el código: no hay tabla, ruta ni pantalla. El test `test/unit/share-piece-kinds.test.ts` afirma que `achievement` NO está registrado: cambia.
- `share_pieces.piece_ref` es un entero: cada escalón y cada podio necesita un id numérico estable (ejemplo: familia × 1000 + escalón, o el período del podio).
- Guardar puestos del Olimpo es tabla nueva con `tenant_id`: dispara los conteos fijos de tenancy y los gates de ruta/job nueva. Migración a mano, con el número verificado contra `origin/master`, `origin/staging` y los worktrees con trabajo sin subir.
- El resumen del año no usa `composePieceCard`: no se toca.
- Las reglas de qué Aura cuenta en el Olimpo son una lista cerrada (`olimpo-tables.ts`); el podio guardado debe salir de la misma definición.
- La barra solo aparece en Mi Templo: las medallitas no se ven en otras pantallas.

### Integration Points

- `MiTemploHeader.vue` (fila de medallitas), ruta nueva para «Mis hazañas», registro de `achievement` en `piece-kinds.ts`, proveedor de aviso, job de cierre de semana y de mes del Olimpo.

</code_context>

<specifics>

## Specific Ideas

- Franco lo describió así: «todos estos tienen que aparecer como medallitas en la barra de arriba: está el nombre y abajo ícono de logro 1 x4, ícono de logro 2 x11, y así».
- Del podio: «reconoce como si fuese una racha».
- De la medallita sin ganar: «que figure x0 y medio en gris, así dan ganas de tenerla».

</specifics>

<deferred>

## Deferred Ideas

- Que otros alumnos vean las medallitas de un compañero (perfil en la comunidad, Ágora).
- Medallitas de racha, programas, El comienzo, Conquer, Desafío de la Barra y nivel, cuando haya datos.
- Escalones de Aura (250, 500, 1000, 2000), si alguna vez vuelve una medallita de Aura.
- Recalcular los podios desde mayo de 2026 (se puede, con el libro de Aura): Franco eligió contar desde el estreno.
- Podio de Aura recibida.
- Mostrar juntos los avisos acumulados al abrir la app (hazañas, «Mi semana», «Mi mes») y pasarlos deslizando: Franco lo decidió el 2026-12-11 y va en la fase 227. En la 226 sigue un aviso por apertura (D-21), y queda preparado: el servidor arma la lista ordenada de hazañas pendientes y el aviso de hazaña recibe una hazaña por parámetro.

</deferred>

<assumptions>

## Supuestos sin confirmar por Franco

- El podio cuenta junto semana y mes en un solo número («x4» = 3 semanas + 1 mes). Si los quiere separados, son dos medallitas: verlo en el sketch.
- La medallita de sesiones sin ganar (menos de 25) se muestra en gris sin número de escalón, con «te faltan N».
- El aviso por un podio nuevo convive con el push del lunes del Olimpo.

### Sumados al planificar (2026-12-11), salen de `226-RESEARCH.md` y van como preguntas al UAT

Se planifica con la opción recomendada en cada uno. Ninguno es decisión de Franco todavía.

- Podio sin mínimo de alumnos ni de Aura: si en una sede solo tres alumnos sumaron Aura esa semana, los tres ganan la moneda. Así la moneda coincide con lo que se ve en el Olimpo.
- Quien se ocultó de la comunidad o no tiene plan en vigor no figura en el Olimpo y por lo tanto no gana podio.
- La medallita de sesiones cuenta días distintos con sesión (D-05). Mi Templo muestra las sesiones registradas, que pueden ser unas pocas más.
- Las visitas de Wellhub a una actividad especial cuentan para «La Aventurera».
- La pieza de la hazaña no lleva foto propia: el alumno elige entre los tres relieves.
- En la barra de quien no subió foto, «Subí tu foto y sumá Aura» queda como línea propia entre el nombre y las monedas.
- El aviso de podio sale solo por el último período cerrado (última semana o último mes). Los anteriores se ven y se comparten en «Mis hazañas».
- Monedas en bronce (escalones bajos) y cobre (altos), sin oro. Se confirma en teléfono.
- El primer podio que se guarda es el del período que está en curso el día del estreno (se guarda cuando cierra). Los períodos ya cerrados antes del estreno no se guardan (D-08). Esto corrige la recomendación del research, que arrancaba recién con el primer período que empieza después del estreno.
- Si el servidor está caído durante un período entero, ese podio se pierde. Se acepta.
- Con el Aura apagada en el gimnasio, la moneda del podio no se muestra.

</assumptions>
