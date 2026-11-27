---
phase: 219-encuentros
plan: 11
subsystem: app
tags: [vue, quasar, encuentros, attendees-sheet, community]
requires:
  - phase: 219-10
    provides: useEncuentroActions, EncuentroCard, ENCUENTROS_COPY
provides:
  - AttendeesSheetSource (slot | encuentro)
  - encuentroSheetSubtitle, encuentroSheetFooter, encuentroHiddenNotice
  - useCommunityApi().getEncuentroAttendees
  - AttendeesSheet generalizada (prop source, evento attend)
affects: [219-12, 219-13]
tech-stack:
  added: []
  patterns: [prop discriminada por kind en vez de copiar el componente]
key-files:
  modified:
    - el-templo-app/src/utils/attendees-view.ts
    - el-templo-app/src/utils/__tests__/attendees-view.test.ts
    - el-templo-app/src/utils/encuentro-view.ts
    - el-templo-app/src/composables/useCommunityApi.ts
    - el-templo-app/src/components/AttendeesSheet.vue
    - el-templo-app/src/pages/ReservasPage.vue
key-decisions:
  - "encuentroSheetSubtitle delega en attendeesSubtitle (encuentro-view) para no duplicar la regla del subtítulo"
  - "La lista de un encuentro se normaliza al tipo de la hoja (lastInitial null pasa a '') para reusar AttendeePhotoDialog y MemberAvatar"
requirements-completed: [EVT-03]
duration: 20min
completed: 2026-11-27
---

# Phase 219 Plan 11: Hoja "Quiénes van" generalizada Summary

Una sola hoja `AttendeesSheet` sirve a Reservas (`kind: 'slot'`, igual que siempre) y a los encuentros en modo "Asisto" (`kind: 'encuentro'`), con textos, pie y estados vacíos propios del encuentro.

## Tareas

| Tarea | Commit | Qué |
| --- | --- | --- |
| 1 | `b6124ab68` | `AttendeesSheetSource`, `encuentroSheetSubtitle`, `encuentroSheetFooter`, `encuentroHiddenNotice`, `getEncuentroAttendees` + 15 casos de test (RED primero: 15 fallaban) |
| 2 | `af52cfefd` | `AttendeesSheet.vue` con prop `source` y emit `attend`; `ReservasPage.vue` pasa `kind: 'slot'` |

## Verificación

- `attendees-view`, `day-faces` y `encuentro-view`: 139 tests en verde; los casos viejos de `attendees-view` quedaron intactos (el diff del test son 67 líneas agregadas, 0 borradas).
- vue-tsc de la app: 20 errores, los mismos de la línea de base (comparado por archivo y código).
- eslint 0 y Prettier sobre los 6 archivos tocados.

## Comportamiento de la hoja con `kind: 'encuentro'`

- Título = título del encuentro; subtítulo con la respuesta del servidor (`capacity`, `waitlistCount`); mientras carga, esqueleto en el número.
- Oculto / sin plan: `encuentroHiddenNotice`; el link "Cambialo en Perfil" y el aviso de primera vez con "Ocultarme" son los mismos (`noticeSeen` compartido).
- Pie según `ctaState`: `attend` emite `attend(false)`, `waitlist` emite `attend(true)`, `reserve` emite `reserve`; después de cualquier acción la hoja se cierra. 404 del servidor: texto `ENCUENTROS_COPY.unavailable` y pie "Cerrar".
- El botón "Asisto" y "Reservar →" son primarios; "Anotarme en la lista de espera" y "Cerrar" son secundarios (igual que el slot).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - DRY] encuentroSheetSubtitle reusa attendeesSubtitle**
- **Found during:** Task 1
- **Issue:** `attendeesSubtitle(view)` ya existía en `encuentro-view.ts` (plan 09) con los mismos textos y test; copiar la regla la duplicaba.
- **Fix:** `encuentroSheetSubtitle` delega en ella y `attendeesSubtitle` ahora acepta un `Pick` de los cuatro campos que lee. Esto crea un import circular `attendees-view` <-> `encuentro-view` (solo funciones, nada se evalúa al cargar el módulo): funciona en vitest y vue-tsc.
- **Files modified:** `src/utils/attendees-view.ts`, `src/utils/encuentro-view.ts`
- **Commit:** `b6124ab68`

**2. [Rule 1 - Tipos] Inicial de apellido null**
- **Issue:** `EncuentroAttendee.lastInitial` es `string | null` y `Attendee` (hoja y diálogo de foto) pide `string`.
- **Fix:** `fromEncuentro()` en la hoja mapea `null` a `''` (`attendeeName` y `MemberAvatar` ya tratan `''` como ausente).

## Decisiones propias

- Mientras carga o si falla, el subtítulo de un encuentro sin cupo es `van · {fecha larga}` / `{fecha larga}` y con cupo `de N lugares` / `N lugares`; el plan solo define el estado con respuesta.
- `kind: 'waitlist'` en una hoja de slot sigue emitiendo `reserve` (como hoy); solo en encuentros emite `attend(true)`.

## Known Stubs

Ninguno. La hoja todavía no se monta desde la página del encuentro: eso es el plan 12 (ahí se conecta `@attend` a `useEncuentroActions().attend(e, waitlist)` y `@reserve` a `goToReservas`).

## Self-Check: PASSED

Commits `b6124ab68` y `af52cfefd` presentes; los 6 archivos existen; worktree limpio salvo este SUMMARY.
