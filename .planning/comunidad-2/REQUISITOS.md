# Requisitos del milestone Comunidad 2

Cada requisito pertenece a una sola fase. Los detalles abiertos se cierran en el discuss de su fase.

Nombres que ve el alumno (D-15): la pestaña de comunidad es **Ágora**, la lista de la semana es el **Olimpo**, los eventos son **encuentros** y la sección de Guía y Planes es **Oráculo**. Los identificadores (COM, EVT, NAV) no cambian. "Comunidad" a secas queda para la pantalla del admin (Gerencia → Comunidad).

## Visibilidad (VIS)

- [ ] **VIS-01**: El alumno puede mostrarse u ocultarse de todos los registros de comunidad con un solo interruptor desde su Perfil
- [ ] **VIS-02**: El alumno puede mostrarse u ocultarse por separado en cada registro (lista de anotados, Olimpo)
- [ ] **VIS-03**: El alumno que se oculta sigue sumando Aura y viendo la suya
- [ ] **VIS-04**: Los valores por defecto actuales se conservan: los alumnos de España y los menores de 18 arrancan ocultos
- [ ] **VIS-05**: Al abrir la app, cada alumno adulto responde una vez un pop-up de consentimiento con una sola decisión para toda la comunidad ("Acepto" o "No acepto", botones grandes abajo) que no se puede cerrar sin elegir pero no bloquea la app; quien no respondió al vencer la fecha de corte (30 días desde que la app está publicada) queda oculto. Los menores de 18 no ven el pop-up y quedan ocultos siempre (D-16; 219.1 D-11, D-13)
- [ ] **VIS-06**: Cada respuesta al pop-up y cada cambio de visibilidad desde Perfil quedan en un historial que no se pisa: qué eligió, cuándo, versión del texto y de la app. Si cambia el texto, se vuelve a preguntar (D-16)
- [ ] **VIS-07**: Quien eligió no aparecer no se ve en ningún lugar donde un alumno ve a otro (quiénes van, encuentros, regalos de Aura, referidos, reportar foto, Olimpo), y en un encuentro no se ven entre sí alumnos de Argentina y de España
- [ ] **VIS-08**: La foto que el staff carga en la ficha se muestra a los compañeros solo si el alumno tocó "Acepto" en el pop-up y no subió una propia (al 2026-11-27 eran 2 casos; sentido cambiado en 219.1 D-16)

## Aura de profes (PROF)

- [ ] **PROF-01**: El Aura que regalan los profes no tiene tope ni bloqueo, y el profe ve un aviso cuando intenta el cuarto regalo de una misma sesión, y puede seguir
- [ ] **PROF-02**: Gerencia ve en Comunidad (admin) qué profes pasaron de 3 regalos en una sesión
- [ ] **PROF-03**: El servidor rechaza el descuento por Aura viejo aunque alguien lo envíe

## Encuentros (EVT)

Redacción ajustada en el discuss de la fase 219 (2026-11-26, `219-CONTEXT.md`): EVT-04 y EVT-05 cambiaron de sentido.

- [ ] **EVT-01**: Gerencia puede crear un encuentro con una o varias fechas elegidas a mano en un selector de fechas (hasta 6; más que eso es una actividad de Horarios), en cualquier día de la semana incluido el domingo, en una sede o en un lugar escrito, con cupo opcional y con las sedes convocadas
- [ ] **EVT-02**: El alumno puede anotarse a un encuentro con "Asisto" y darse de baja; si hay cupo y está lleno, queda en lista de espera
- [ ] **EVT-03**: El alumno puede ver quiénes van a un encuentro, respetando la visibilidad de cada uno
- [ ] **EVT-04**: Gerencia puede marcar un encuentro como reservable y vincularlo a un horario de Reservas; en ese caso la inscripción y la asistencia (QR o a mano) son las de Reservas. En los demás encuentros no se toma asistencia
- [ ] **EVT-05**: Anotarse a un encuentro da el Aura que gerencia le fijó a ese encuentro (1 por defecto), una sola vez, y se retira si el alumno se da de baja. En un encuentro reservable el Aura es la de la asistencia de Reservas
- [ ] **EVT-06**: El alumno ve en Mi Templo el próximo encuentro más cercano, con cuántos van, y puede anotarse desde ahí

## Aura que invita (AUR)

Sumado por Franco el 2026-11-30 (D-17); AUR-04 el 2026-12-01. Van en la fase 220.1.

- [ ] **AUR-01**: El regalo de Aura de un alumno a un compañero vale 2 puntos (hoy vale 1)
- [ ] **AUR-02**: El alumno que regala Aura suma 1 punto por regalar (hoy no suma nada)
- [ ] **AUR-03**: En la tarjeta del encuentro de Mi Templo, la zona del botón "Asisto" muestra de fondo el Aura que suma anotarse (un "+N" grande), para invitar a tocarlo
- [ ] **AUR-04**: El alumno que todavía no cargó su foto ve en la zona de la foto el Aura que suma cargarla (un "+5" de fondo, igual que en "Asisto"), para invitarlo a subirla

## Barra de abajo (NAV)

- [ ] **NAV-01**: El alumno encuentra en una sola sección, Oráculo, lo que hoy está en Guía (dos tarjetas) y en Planes (una tercera tarjeta)
- [ ] **NAV-02**: Oráculo ocupa en la barra de abajo el lugar que hoy tiene Planes
- [ ] **NAV-03**: Ágora ocupa en la barra de abajo el lugar que hoy tiene Guía
- [ ] **NAV-04**: Los enlaces y avisos que hoy llevan a Guía o a Planes siguen llegando al contenido correcto

## Ágora (COM)

- [ ] **COM-01**: El alumno ve el Olimpo: la lista de quienes más Aura sumaron esta semana en su sede
- [ ] **COM-02**: El alumno con plan de todas las sedes puede ver la lista de cada sede
- [ ] **COM-03**: El alumno puede ver la lista general
- [ ] **COM-04**: Los empates se resuelven con una regla escrita y visible
- [ ] **COM-05**: La lista no muestra a quien se ocultó del Olimpo ni a menores de 18
- ~~**COM-06**: El alumno de Barcelona que está oculto ve un aviso que lo invita a mostrarse~~ Reemplazado por VIS-05 (D-16)
- [ ] **COM-07**: El alumno ve en Ágora todos los encuentros próximos y puede anotarse desde ahí

## Accionables para el profe (ACC)

- [ ] **ACC-01**: El profe ve, en el detalle de la clase, a los anotados agrupados por accionable
- [ ] **ACC-02**: Cada grupo muestra una indicación concreta de qué hacer
- [ ] **ACC-03**: Un alumno puede aparecer en más de un grupo
- [ ] **ACC-04**: La primera versión incluye los grupos: sesión de prueba, nuevo en su primer mes de membresía, molestia o mal día (registro del día; sin registrar lesiones, 222 D-08), vuelve tras ausencia (14 días o más), cumpleaños o aniversario
- [ ] **ACC-05**: Gerencia puede editar el texto de la indicación de cada grupo (confirmado en el discuss de la 222, 2026-12-03)

## Para más adelante

- Hitos por cantidad de clases y racha por semanas (D-10)
- Niveles en el perfil y premios (D-11)
- Filtros del Olimpo por ciudad y país, y "leyenda del horario"
- Movimiento público de regalos de Aura dentro de Ágora (idea de la fase 216)
- Lista de nuevos que no vinieron en su primera semana (pasa a "Tu primer mes")

## Fuera de alcance

| Qué | Por qué |
|---|---|
| Restar Aura como castigo | D-02. Ningún producto revisado lo hace |
| Diferenciar QR de asistencia a mano | D-02 |
| Tickets, créditos y precio por horario | D-13. No hay horarios llenos |
| Muro con publicaciones libres | Pide moderación |
| Compra desde la app | No hay pasarela de pago |

## Trazabilidad

| Requisito | Fase |
|---|---|
| VIS-01 a VIS-04 | 218 |
| VIS-05 a VIS-08 | 219.1 |
| PROF-01 a PROF-03 | 218 |
| EVT-01 a EVT-06 | 219 |
| NAV-01 a NAV-04 | 220 |
| AUR-01 a AUR-04 | 220.1 |
| COM-01 a COM-07 (COM-06 reemplazado por VIS-05) | 221 |
| ACC-01 a ACC-05 | 222 |

33 requisitos, 33 con fase.
