---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 14
subsystem: admin
tags: [aura, regalos, profes, admin, quasar]
requires: ["218-13"]
provides:
  - "Pop-up 'Muchos regalos en esta sesión' en el admin (D-11, D-12)"
affects: ["218-15"]
key-files:
  modified:
    - el-templo-admin/src/utils/coach-gift-view.ts
    - el-templo-admin/src/utils/__tests__/coach-gift-view.test.ts
    - el-templo-admin/src/composables/useAttendanceApi.ts
    - el-templo-admin/src/composables/useAuraGiftsApi.ts
    - el-templo-admin/src/components/CoachGiftDialog.vue
    - el-templo-admin/src/components/scheduling/SlotDetailDialog.vue
requirements-completed: [PROF-01]
duration: ~15 min
completed: 2026-11-26
---

# Phase 218 Plan 14: pop-up "¿Regalar igual?" del profe Summary

Cuando el profe intenta un regalo de Aura y ya lleva tantos como el umbral en esa sesión (con 3: al intentar el cuarto, y en cada uno siguiente), el admin muestra "Muchos regalos en esta sesión / Ya regalaste Aura a N alumnos en esta sesión. ¿Regalar igual?" con "Cancelar" y "Regalar igual". Nunca bloquea.

## Qué se hizo

- **Tarea 1** (`082591b77`): en `coach-gift-view.ts` quedaron `coachGiftNeedsWarning` (`warnAfter !== null && n >= warnAfter`, misma regla que la API), `coachGiftWarningMessage` (singular "1 alumno" y plural) y las constantes `COACH_GIFT_WARNING_TITLE` y `COACH_GIFT_WARNING_OK_LABEL`. Se corrigió el comentario de cabecera (`no_participa` ya no dice "oculto"). Tests escritos en `coach-gift-view.test.ts` (no se corren: el admin no tiene vitest). `getSlotAttendance` suma `coachGiftWarnAfter` y `coachGiftsInSession`; `giveAsCoach` devuelve `giftsInSession` opcional.
- **Tarea 2** (`ed7189169`): `CoachGiftDialog` recibe `giftsInSession` y `warnAfter`; en `onGive`, tras el guard y antes de `giving = true`, si hay que avisar abre `$q.dialog` (patrón de PlanesPage, `color: 'primary'`, `persistent`). "Cancelar" (y cerrar el pop-up) vuelve sin llamar al servidor y deja el diálogo con el motivo elegido; "Regalar igual" sigue como hoy. `given` ahora emite `giftsInSession: number | null`. `SlotDetailDialog` guarda el umbral y el conteo del panel, los pasa como props y actualiza el conteo con el valor que devuelve el servidor (si viene null y el local no es null, suma 1).

## Verificación (evidencia)

- `vue-tsc` admin: 36 errores, igual a la línea de base; ninguno en los 6 archivos del plan.
- ESLint en los 6 archivos: 0 errores. Prettier aplicado antes de `git add`.
- Criterios: `¿Regalar igual?` aparece 2 veces en `coach-gift-view.ts`; solo imports relativos en ese util; `coachGiftNeedsWarning(` (L119) está antes de `giftsApi.giveAsCoach(` (L130) en `CoachGiftDialog.vue`; `giftsInSession` 3 veces en `SlotDetailDialog.vue`; sin `color: 'negative'` en `CoachGiftDialog.vue`.
- Tests: el del admin no se corre (sin vitest). No se tocó la API.

## Desvíos respecto del plan

Ninguno de fondo. Detalles menores:
- Prettier reformateó sin querer todo `coach-gift-view.test.ts` (comas finales de los `expect` existentes, según la config del admin): ruido de formato, sin cambio de lógica.
- Los textos largos viven en el util (constantes y función), así el grep de los criterios no depende de cómo Prettier parta el template.

## Decisiones propias

- Guard `confirming` en `CoachGiftDialog`: mientras el pop-up está abierto, un segundo toque en "Dar Aura" no abre otro. No estaba en el plan; es la opción conservadora.
- `:gifts-in-session="coachGiftsInSession ?? 0"` (como pedía el plan): si el servidor no manda conteo pero sí umbral, no hay aviso hasta que el conteo local suba.
- `onGiftAlreadyGiven` (regalo ya dado desde otro dispositivo) no recarga el conteo: a lo sumo falta un aviso hasta recargar el panel. No se tocó para no salir del plan.

## Pasos para el UAT de Franco (4 a 6)

1. Entrar al admin como profe de una sede con Aura prendido y abrir una clase de hoy con asistencia marcada de 5 o más alumnos.
2. Dar Aura a 3 alumnos: no sale ningún pop-up.
3. Intentar el cuarto: sale "Muchos regalos en esta sesión" con "Ya regalaste Aura a 3 alumnos en esta sesión. ¿Regalar igual?". Tocar "Cancelar": no se da el regalo y el diálogo "Dar Aura" queda abierto con el motivo.
4. Volver a tocar "Dar Aura" y esta vez "Regalar igual": el regalo se da con el aviso verde normal.
5. Intentar un quinto: el pop-up sale otra vez, ahora con "4 alumnos".
6. Entrar como gerente o recepción (no regala como profe) y confirmar que el botón gris sigue igual y no aparece ningún pop-up.

## Lecciones para los ejecutores siguientes

- (plan 14) Contrato en el admin: `CoachGiftDialog` ahora pide las props `giftsInSession` y `warnAfter`, y `given` emite `giftsInSession`. El plan 15 (ajuste "Aviso al profe" y marca de gerencia) no las necesita.
- (plan 14) Correr `prettier --write` sobre un test del admin reformatea todo el archivo (comas finales distintas de las del archivo original): esperarlo en el diff.
- (plan 14) La shell rechaza `git status --short` encadenado con `;` o `&&` tras otros comandos en un mismo Bash cuando mezcla `cd` y git: separar en llamadas simples.

## Self-Check: PASSED

- Archivos modificados existen; commits `082591b77` y `ed7189169` presentes en `feat/comunidad-2`.
