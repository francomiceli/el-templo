---
phase: 219-encuentros
plan: 10
subsystem: app
tags: [vue, quasar, mi-templo, encuentros, portada, esqueleto]
requires:
  - phase: 219-09
    provides: useEncuentrosStore, encuentro-view.ts, encuentros-copy.ts, tipos de src/types/encuentros.ts
provides:
  - EncuentroCard (tarjeta "Próximo encuentro", reusable por la fase 221)
  - EncuentroCover y ENCUENTRO_COVERS (portada: foto o dibujo de la casa)
  - useEncuentroActions (attend, leave, goToReservas, openEncuentro, cleanup)
  - slot 'encuentro' de Mi Templo con esqueleto de 194 px
affects: [219-11, 219-12, 219-13, 221]
tech-stack:
  added: []
  patterns:
    - "Tarjeta presentacional que emite eventos; la página decide la acción"
    - "Dibujos de portada como SVG en constante, mostrados con data URI en un img (nunca v-html)"
key-files:
  created:
    - el-templo-app/src/constants/encuentro-covers.ts
    - el-templo-app/src/components/EncuentroCover.vue
    - el-templo-app/src/composables/useEncuentroActions.ts
    - el-templo-app/src/modules/progression/components/EncuentroCard.vue
  modified:
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/modules/progression/utils/mi-templo-slots.ts
    - el-templo-app/src/modules/progression/utils/__tests__/mi-templo-slots.test.ts
    - el-templo-app/src/composables/useCardHadContentStorage.ts
key-decisions:
  - "El esqueleto del encuentro solo aparece si la última vez hubo tarjeta (reserve if-had-content)"
  - "Una carga fallida deja la tarjeta oculta y no pisa el flag guardado"
requirements-completed: [EVT-06, EVT-02, EVT-05]
duration: 40min
completed: 2026-11-27
---

# Phase 219 Plan 10: Tarjeta del próximo encuentro Summary

La tarjeta "Próximo encuentro" aparece en Mi Templo debajo de Novedades con portada, ficha de fecha, caras, contador y un botón "Asisto" que anota de un toque; el resto de la tarjeta abre `/encuentros/:id`.

## Tareas

| Tarea | Commit | Contenido |
|---|---|---|
| 1 | `81e3d3d64` | Dibujos de portada, `EncuentroCover`, `useEncuentroActions` |
| 2 | `cd6ec2cf6` | `EncuentroCard`, slot de Mi Templo, clave `encuentro` en los flags, 7 tests de slots |

## Decisiones de diseño

- **Acciones.** `attend(e, waitlist)` devuelve `'ok' | 'lleno' | 'error'`. Con `ENCUENTRO_LLENO` avisa "Se llenó justo…", recarga el próximo encuentro (`store.load()`) y devuelve `'lleno'`. `leave(e)` devuelve `'ok' | 'cancelled' | 'error'` y siempre pide confirmación destructiva (la de lista de espera si `viewer.state === 'espera'`, si no `leaveConfirm(auraEarned)`).
- **Doble toque.** Si ya hay una acción en curso (`busyId !== null`) `attend` y `leave` devuelven `'error'` sin avisar: el botón ya está en `:loading`.
- **Tarjeta.** Recibe `encuentro`, `kicker`, `now` y `busy`; emite `open`, `attend(waitlist)` y `reserve`. Los estados `empezado` y `no_habilitado` no dibujan botón (el servidor no los manda a Mi Templo). El lugar anterior tachado solo sale junto a un aviso de cambio.
- **Mi Templo.** La página lee `encuentrosStore.next` en el momento del toque (`onOpenEncuentro`, `onAttendEncuentro`, `onReserveEncuentro`) en vez de capturarlo en la plantilla; así no actúa sobre un encuentro que cambió mientras tanto. `now` es `todayBookingStore.now`.

## Verificación

- vue-tsc de la app: 20 errores, idénticos por archivo y código a la línea de base (0 en archivos de encuentros).
- eslint: 0 en los 8 archivos; Prettier aplicado antes de cada `git add`.
- vitest: `mi-templo-slots` 44/44 (7 nuevos), más los 23 de `useCardHadContentStorage` y `card-had-content-store`: 67/67 en total.
- Greps de aceptación: 4 `<svg`, 0 colores azules, sin `onUnmounted` en el composable, `destructive: true` presente, la rama `ENCUENTRO_LLENO` llama `store.load()`, `ENCUENTRO_SKELETON_PX = 194`, bloque de la tarjeta después de `NovedadesCard`, `role="link"`, ningún texto de botón escrito suelto en la plantilla.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `ENCUENTROS_COPY.loadingNext` no existe**
- **Found during:** Task 2
- **Issue:** el plan cita `loadingNext`; la constante del plan 09 se llama `loadingCard`.
- **Fix:** se usa `ENCUENTROS_COPY.loadingCard` ("Cargando el próximo encuentro").
- **Files modified:** `MiTemplo.vue`
- **Commit:** `cd6ec2cf6`

**2. [Rule 3 - Blocking] Narrowing en la plantilla**
- **Found during:** Task 2
- **Issue:** el plan arma los handlers como flechas que usan `encuentrosStore.next.id`; TypeScript no conserva el narrowing de una propiedad dentro de una flecha.
- **Fix:** tres funciones en el script (`onOpenEncuentro`, `onAttendEncuentro`, `onReserveEncuentro`) que leen `next` con chequeo de null.
- **Files modified:** `MiTemplo.vue`
- **Commit:** `cd6ec2cf6`

Fuera de eso, el plan se ejecutó como estaba escrito.

## Known Stubs

Ninguno.

## Hallazgos para planes siguientes

- La ruta `encuentro` (nombre) todavía no existe: `openEncuentro` hace `router.push({ name: 'encuentro', ... })` y falla en runtime hasta que el plan de la página la registre. Reservas tampoco lee todavía `?fecha=&horario=` (plan 11).
- `EncuentroCard.vue` tiene `encuentroCtaState` en 2 líneas (import y uso), no en una.

## Threat Flags

Ninguno: no hay superficie nueva de red ni de archivos. T-219-40 (portada sin `v-html`), T-219-41 (caras solo las del servidor) y T-219-42 (`:loading` más guarda `busyId`) quedan mitigados.

## Self-Check: PASSED

Los 4 archivos creados existen y los commits `81e3d3d64` y `cd6ec2cf6` están en `feat/comunidad-2`.
