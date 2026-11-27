---
phase: 219-encuentros
plan: 15
subsystem: admin
tags: [vue, quasar, admin, encuentros, wizard]
requires:
  - phase: 219-14
    provides: "WizardForm, WIZARD_STEPS, isDateSelectable, reconcileDatesWithSchedule, stepErrors, summaryPhrase, datesHelpText, ENCUENTROS_ADMIN_COPY, useEncuentrosApi().listSchedules()"
provides:
  - "EncuentroWizard.vue: contenedor del paso a paso (estado, riel, frase, navegación, pasos 1 a 3)"
  - "wizard/WizardStepQue.vue, WizardStepComo.vue, WizardStepCuando.vue"
  - "src/css/_encuentros.scss: escala del admin (mixins enc-caption/body/heading/display) y paleta"
affects: [219-16, 219-18]
tech-stack:
  added: []
  patterns:
    - "Paso hijo: props form + editing, emit patch, sin mutar; el contenedor hace Object.assign(form, patch)"
    - "Escala de encuentros como mixins SCSS importados con @import 'src/css/encuentros' en cada <style scoped>"
key-files:
  created:
    - el-templo-admin/src/components/comunidad/EncuentroWizard.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepQue.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepComo.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepCuando.vue
    - el-templo-admin/src/css/_encuentros.scss
  modified:
    - el-templo-admin/src/constants/encuentros-copy.ts
key-decisions:
  - "Escala y paleta en un parcial SCSS con mixins (DRY entre 4 componentes y los de los planes 16 y 17) en vez de repetir las clases .enc-* a mano"
  - "Los horarios de Reservas también se cargan al editar un reservable (para mostrar el horario y nombrar la sede en la frase)"
  - "El selector de horario no agrupa con encabezados: va ordenado lunes a sábado (con los del día de la fecha inicial primero) y el día va en cada etiqueta"
patterns-established:
  - "Un paso no mostrado todavía (4 a 7) no dibuja nada: el plan 16 completa el v-else-if y los botones finales"
requirements-completed: [EVT-01, EVT-04, EVT-05]
duration: 40min
completed: 2026-11-27
---

# Fase 219 Plan 15: paso a paso de alta (contenedor y pasos 1 a 3) Resumen

**Contenedor del paso a paso de encuentros del admin (riel de 7 pasos, frase que se arma, Salir/Atrás/Siguiente) con los pasos Qué, Cómo se anotan y Cuándo como componentes hijos que emiten parches.**

## Qué se hizo

- **Tarea 1, `EncuentroWizard.vue`:** estado (`form` reactive, `step`, `visited`, `left`, `dirty`, `schedules`), riel de 212 con estados hecho/actual/con error ("!"), banda de la frase renderizada por partes (las respondidas y las que faltan llevan a su paso), pregunta + ayuda, pie con Salir (confirma solo si `dirty`), Atrás y Siguiente (no bloquea). En edición todos los pasos arrancan visitados y hechos. Los pasos 4 a 7 y los botones Publicar/Guardar quedan para el plan 16 (marcado con un comentario).
- **Tarea 2, pasos hijos:**
  - `WizardStepQue`: nombre (80), de qué se trata (600, 3 filas), qué llevar (200).
  - `WizardStepComo`: dos opciones grandes (Asisto / Reservable). Asisto: "Tiene cupo" + "Lugares", contador de Aura 0 a 5 con botones de 44×44 y `aria-label`. Reservable: `q-select` con filtro, opciones ordenadas, nota y notas de fechas quitadas (la roja si era domingo). En edición, todo de solo lectura salvo el cupo, que no baja de los anotados.
  - `WizardStepCuando`: campo "Fechas" con chips removibles y `q-popup-proxy` + `q-date` (`:multiple="!editing"`, una sola fecha con `no-unset` en edición, `isDateSelectable`), ayuda `datesHelpText`, "Empieza" (solo lectura en reservable) y "Llegá a las" (no aparece en reservable) con el error de llegada.

## Verificación

- `eslint` 0 en los 4 componentes y `encuentros-copy.ts`; Prettier aplicado.
- `vue-tsc` del admin: 38 errores = línea de base (36 + 2 TS2307 de tests del plan 14); ningún archivo nuevo de este plan aparece.
- El SCSS de los tres componentes compila con `sass` (comprobado fuera de Vite con `--load-path`).
- Greps de aceptación: `Object.assign(form`, `WIZARD_STEPS`, sin `console.`, `first-day-of-week="1"`, `:multiple="!editing"`, 5 `aria-label`, sin mutación de props, sin "cada semana/cada mes/repeat".
- Sin tests nuevos: el plan no los pide y el admin no tiene vitest ni test-utils (la lógica pura ya está probada en el plan 14).

## Desvíos respecto del plan

1. **[Regla 3] Parcial SCSS nuevo `src/css/_encuentros.scss`** (no estaba en `files_modified`): el UI-SPEC pide las clases `.enc-*` en el `<style scoped>` de cada componente; para no repetir tamaños y colores en 4 archivos (y los de los planes 16/17) se definieron mixins y las clases se declaran en cada componente con `@include`. Mismo precedente que `@import 'src/css/anatomia'`.
2. **[Regla 2] Texto nuevo en `encuentros-copy.ts`:** `signup.schedulesLoadError` ("No pudimos cargar los horarios de Reservas."), para no reusar `loadError` (que habla de encuentros).
3. **Horarios también al editar un reservable:** el plan los carga solo en el alta; sin ellos la frase mostraría "falta el horario" en rojo y el paso 2 no podría mostrar el horario elegido.
4. **Corrección a la lección del plan 14:** la nota de fecha quitada usa el día del HORARIO (`scheduleWeekdayName(dayOfWeek)`), no el de la fecha quitada: `COPY.removedDateNote(longDateEs(iso), scheduleWeekdayName(dow))` da "Quitamos el domingo 6 de diciembre: no cae viernes, el día del horario." (como pide el UI-SPEC).

## Decisiones propias (opción conservadora)

- Cambiar el modo (Asisto/Reservable) limpia `scheduleId`, `scheduleDayOfWeek` y `startTime` (la hora de un reservable es la de su horario) y las notas de fechas quitadas; no toca cupo ni Aura.
- Al elegir un horario se vacía `arrivalTime` (un reservable no tiene llegada).
- Horarios sin encabezados de grupo: `q-select` no los soporta sin fragmentos en el slot de opciones (riesgo con el scroll virtual); queda ordenado lunes a sábado con el día en cada etiqueta.
- En edición con cupo apagado se permite (quita el límite); el servidor valida.
- "Siguiente" nunca bloquea; los errores del paso (salvo el de la hora de llegada, que muestra el propio campo) se listan debajo del contenido una vez que se pasó por él.
- Partes de la frase tocables con área de 44 de alto vía `::after` sin mover el texto.

## Known Stubs

Los pasos 4 a 7 no se dibujan todavía y no hay botón Publicar/Guardar (plan 16); el componente no se monta en ninguna pantalla hasta el plan 18. Es intencional y está resuelto en los planes 16 y 18.

## Para los planes siguientes

- Agregar al contenedor: `v-else-if="step === 3"` ... `=== 6` en `.enc-step-area`, el botón final en `.enc-foot` (hoy `Siguiente` tiene `v-if="step < WIZARD_STEPS.length - 1"`), y emitir `published` / `saved`. Para el PATCH hace falta guardar el formulario inicial (`formFromDetail(detail)`) para `toUpdateBody(initial, form)`.
- Un paso nuevo usa las mismas props (`form`, `editing`) y `emit('patch', ...)`; estilos con `@import 'src/css/encuentros';` y los mixins.
- `ctx` (`WizardContext`) del contenedor ya tiene `editing`, `goingCount`, `branches` y `schedules`.

## Self-Check: PASSED

- Archivos creados presentes (4 componentes y el parcial SCSS); commit `c236e1714` existe; worktree limpio salvo este SUMMARY.
