---
phase: 219-encuentros
plan: 18
subsystem: admin
tags: [admin, quasar, vue3, calendario, encuentros, comunidad]
requires:
  - phase: 219-17
    provides: EncuentroPanel, roles de la pestaña, COMUNIDAD_TABS.encuentros
  - phase: 219-15/16
    provides: EncuentroWizard (alta y edición de una fecha)
  - phase: 219-14
    provides: encuentro-calendar.ts, useEncuentrosApi, ENCUENTROS_ADMIN_COPY
provides:
  - Pestaña Gerencia → Comunidad → Encuentros con calendario del mes, panel y paso a paso montados
affects: [219-verificacion-final]
tech-stack:
  added: []
  patterns: [vista calendario/wizard dentro de la misma pestaña, loadSeq para descartar respuestas viejas]
key-files:
  created:
    - el-templo-admin/src/components/comunidad/EncuentrosTab.vue
  modified:
    - el-templo-admin/src/pages/ComunidadPage.vue
    - el-templo-admin/src/constants/encuentros-copy.ts
key-decisions:
  - "Solo un día SIN encuentros abre el alta al tocarlo; un día con barras no (se tocan las barras)"
  - "'Hoy' = día local de la primera sede real con zona horaria; Buenos Aires si no carga ninguna"
patterns-established:
  - "load(selectId?) re-pide el mes y reemplaza selected por el del mismo id (o null)"
requirements-completed: [EVT-01, EVT-04]
duration: ~25min
completed: 2026-11-27
---

# Fase 219 Plan 18: Calendario del mes y pestaña Encuentros Summary

**Pestaña Encuentros en Gerencia → Comunidad: grilla del mes (lunes a domingo) con barras por tipo, panel lateral y paso a paso montados en la misma pestaña.**

## Tareas

1. `68dbbdf77` feat(219-18): calendario de encuentros en el admin (`EncuentrosTab.vue`, textos nuevos en `encuentros-copy.ts`).
2. `17a5c52dd` feat(219-18): pestaña Encuentros en Comunidad (`ComunidadPage.vue`: `canSeeEncuentros`, `q-tab` con `icon="celebration"`, `q-tab-panel`, `visibleTabs`).

## Qué quedó

- Vista `calendar` / `wizard` en `EncuentrosTab.vue`. El paso a paso reemplaza al calendario (no es diálogo). `@exit` vuelve; `@published` salta al mes de `firstDate` y recarga; `@saved` salta al mes de la fecha guardada, recarga y deja elegido ese encuentro.
- Grilla CSS de 7 columnas (`repeat(7, ...)`), domingo incluido. Barras con `BAR_COLORS[barKind(e)]` y contador `barCounter` (el del servidor: en reservables sale de las reservas del horario, DP-45). Cancelada: fondo `#e7dfd3`, texto tachado.
- `canWrite` (roles `COMUNIDAD_ENCUENTROS_WRITE_ROLES`) gobierna "Nuevo encuentro" y tocar un día vacío; admin_sede solo mira. Pasados: las barras abren el panel, el día no crea.
- Estados: skeleton, banner negative con "Reintentar", mes vacío = calendario vacío. Panel a ancho completo bajo 1024 px.
- `ComunidadPage`: Fotos y Regalos sin cambios; la pestaña nueva solo aparece para owner, admin y admin_sede.

## Verificación

- eslint 0 sobre los 3 archivos tocados; Prettier aplicado antes del `git add`.
- vue-tsc del admin: 38 errores = línea de base (36 + 2 TS2307 de tests del plan 14); ninguno en los archivos tocados.
- Greps de aceptación: `repeat(7`, `aria-label` (5), `canWrite` (5), `icon="celebration"`, `canSeeEncuentros` (q-tab, q-tab-panel, visibleTabs).
- Sin tests nuevos (el plan no los pide; el admin no tiene vitest). Sin prueba en navegador: queda para el UAT.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Textos de accesibilidad en la constante de copy**
- **Found during:** Task 1
- **Issue:** el día vacío (botón sin texto) y las barras necesitan nombre accesible; D-25 exige que el texto viva en `encuentros-copy.ts`, que no figura en `files_modified`.
- **Fix:** se sumaron `createOnDayAria`, `barAria` y `calendarAria`.
- **Files modified:** `el-templo-admin/src/constants/encuentros-copy.ts`
- **Commit:** `68dbbdf77`

Por lo demás, el plan se ejecutó como estaba escrito.

## Decisions Made

- Un día que ya tiene alguna barra (aunque sea cancelada) no abre el alta al tocarlo: se pide crear en un día vacío. Opción conservadora que evita altas accidentales al errar una barra.
- `load()` siempre reemplaza `selected` por el del mismo id de la lista nueva (también al cambiar de mes): el panel nunca muestra un contador viejo.
- `today` arranca con Buenos Aires y se corrige al cargar las sedes; si el mes difiere, se salta al mes correcto.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay superficie nueva. T-219-61 y T-219-62 quedan mitigadas como dice el plan (`canWrite` en la UI; el servidor responde 403 y filtra por sedes).

## Self-Check: PASSED

- `EncuentrosTab.vue` existe; commits `68dbbdf77` y `17a5c52dd` presentes.
