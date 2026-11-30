# Phase 220: Barra de abajo — Oráculo (Guía y Planes en una sola sección) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-11-30
**Phase:** 220-barra-de-abajo-oraculo
**Areas discussed:** La tarjeta de planes, Los puntitos rojos de aviso, Ágora antes de la 221, Qué entra en el sketch 042

---

## La tarjeta de planes

### Qué muestra antes de tocarla

| Option | Description | Selected |
|--------|-------------|----------|
| Tu situación en vivo (Recomendada) | Una línea que cambia según el alumno: "3 veces por semana · vence el 12/12", "Tu plan vence en 5 días" o "Todavía no tenés plan" | ✓ |
| Fija, como las otras dos | Título "Planes", texto que no cambia y botón "Ver planes" | |
| Que lo muestre el sketch | El sketch 042 trae variantes con las dos ideas | |

**User's choice:** Texto libre: "si hoy guia tiene dos secciones, la idea es que oráculo sea lo mismo que guía pero con una tercera seccion que es planes, entonces lo unico nuevo sería esta tercer sección donde un puede clickear ver planes; entonces si, esta tercera tarjeta tendria tu situacion en vivo"
**Notes:** De acá sale además que las dos tarjetas de hoy no se rediseñan.

### A dónde va al tocarla

| Option | Description | Selected |
|--------|-------------|----------|
| A la pantalla de Planes de hoy (Recomendada) | La misma pantalla completa, con forma de volver a Oráculo | ✓ |
| Se despliega dentro de Oráculo | La tarjeta se abre en el lugar; hay que rehacer la pantalla de Planes | |

**User's choice:** A la pantalla de Planes de hoy

### Lugar y aspecto según la situación del alumno

| Option | Description | Selected |
|--------|-------------|----------|
| Mismo lugar, pero se destaca (Recomendada) | Siempre tercera; cambia de aspecto si el plan está por vencer o no hay plan | |
| Sube al primer lugar | Con plan vencido, por vencer o sin plan, pasa arriba de todo | ✓ (después reemplazada) |
| Siempre igual | Tercera y con el mismo aspecto para todos | |

**User's choice:** Primero "Sube al primer lugar". Al preguntarle desde cuántos días antes del vencimiento debía subir (opciones: 3 días, 7 días, 7 días en los dos lugares), respondió en texto libre: "la tarjeta de planes va siempre en el primer lugar".
**Notes:** Queda fija en el primer lugar para todos. No hace falta regla de días.

---

## Los puntitos rojos de aviso

### Cómo queda el punto con un solo botón

| Option | Description | Selected |
|--------|-------------|----------|
| Uno solo, y adentro se ve cuál (Recomendada) | Punto en Oráculo por cualquiera de los dos avisos; la tarjeta que lo causó lleva el mismo punto; se apaga al entrar a esa tarjeta | ✓ |
| Uno solo, se apaga al abrir Oráculo | Más simple, pero el alumno puede no llegar a ver su plan nuevo | |
| Solo por plan cargado | "Empezá acá" deja de tener punto | |

**User's choice:** Uno solo, y adentro se ve cuál

### El punto de "Empezá acá" para veteranos

| Option | Description | Selected |
|--------|-------------|----------|
| Punto solo para alumnos nuevos (Recomendada) | Menos de 60 días, la misma regla de la apertura automática | ✓ |
| Dejarlo como está | Todos los que no vieron las historias siguen con el punto | |

**User's choice:** Punto solo para alumnos nuevos

### El vencimiento y el punto

| Option | Description | Selected |
|--------|-------------|----------|
| No, el punto es solo para novedades (Recomendada) | El vencimiento ya se avisa con el pop-up y con Mi Templo | ✓ |
| Sí, también prende el punto | El punto queda prendido mientras el plan esté vencido o por vencer | |

**User's choice:** No, el punto es solo para novedades

---

## Ágora antes de la 221

| Option | Description | Selected |
|--------|-------------|----------|
| Botón visible con pantalla provisoria (Recomendada) | Barra final de 5 botones; pantalla simple que la 221 reemplaza | ✓ |
| Sin botón hasta la 221 | Barra de 4 botones durante la prueba de la 220 | |
| Botón con los encuentros de la 219 | Adelanta un pedazo de la 221 | |

**User's choice:** Botón visible con pantalla provisoria

---

## Qué entra en el sketch 042

### Íconos de la barra

| Option | Description | Selected |
|--------|-------------|----------|
| El sketch 042 trae alternativas (Recomendada) | Cada variante propone su par de íconos | ✓ |
| Quedan libro abierto y grupo de personas | Se confirman los del decorado de los sketches 039 y 041 | |

**User's choice:** El sketch 042 trae alternativas

### Título de la pantalla

| Option | Description | Selected |
|--------|-------------|----------|
| Que el sketch lo pruebe con y sin (Recomendada) | Algunas variantes con "Oráculo" arriba, otras directo con las tarjetas | ✓ |
| Con título visible | "Oráculo" arriba en todas las variantes | |
| Sin título, como hoy | El nombre se ve solo en la barra | |

**User's choice:** Que el sketch lo pruebe con y sin

---

## Claude's Discretion

- Direcciones internas: las de hoy siguen funcionando; nombre y dirección de la portada de Oráculo y de la pantalla provisoria de Ágora
- Lógica del botón activo
- Textos que nombran las pestañas viejas y textos de la tarjeta de planes (UI-SPEC)
- Destinos de avisos del admin (claves sin cambios; etiquetas y eventual destino "Oráculo")
- Qué hacer con el interruptor `ANATOMIA_ALUMNOS_ENABLED`
- Cuánta lógica de la barra se saca del layout para poder probarla

## Deferred Ideas

- Mostrar los encuentros próximos en Ágora ya en esta fase (es de la 221)
- Cambiar a 7 días la regla de "por vencer" de la tarjeta "Tu plan" (quedó sin efecto)
