---
phase: 219-encuentros
plan: 09
subsystem: app
tags: [encuentros, app, pinia, vue, view-model, copy]
requires: ["219-06"]
provides:
  - "Tipos del contrato MemberEncuentro en la app"
  - "ENCUENTROS_COPY y funciones de texto (D-25)"
  - "Modelo de vista puro encuentro-view.ts (D-23)"
  - "useEncuentrosStore con reset al desloguear"
affects: [219-10, 219-11, 219-12, 219-13]
tech-stack:
  added: []
  patterns:
    - "Modelo de vista puro con reloj inyectado (hermano de resolveTodayCard y relativeDaysLabel)"
    - "Store Pinia con setup y generation para descartar respuestas viejas"
key-files:
  created:
    - el-templo-app/src/types/encuentros.ts
    - el-templo-app/src/constants/encuentros-copy.ts
    - el-templo-app/src/utils/encuentro-view.ts
    - el-templo-app/src/utils/__tests__/encuentro-view.test.ts
    - el-templo-app/src/stores/useEncuentrosStore.ts
    - el-templo-app/src/stores/__tests__/encuentros-store.test.ts
  modified:
    - el-templo-app/src/utils/attendees-view.ts
    - el-templo-app/src/layouts/MainLayout.vue
key-decisions:
  - "Concordancia en singular: '1 va' y 'de 1 lugar' (el UI-SPEC solo da el plural)"
  - "La pastilla de Aura no se muestra en la espera, en 'lleno', cancelado ni empezado: la Aura llega al conseguir lugar"
  - "attend y leave refrescan la tarjeta en silencio: una falla del refresco no borra la tarjeta ni invalida la acción"
requirements-completed: [EVT-02, EVT-03, EVT-05, EVT-06]
duration: 25min
completed: 2026-11-27
---

# Phase 219 Plan 09: Base de la app para los encuentros Summary

Tipos del contrato, textos centralizados, modelo de vista puro con 95 tests y un store que no rompe Mi Templo si falla; ningún componente todavía.

## Tareas

| Tarea | Commit | Qué |
|---|---|---|
| 1 (RED) | `86bfcc20b` | `test(219-09)`: tests del modelo de vista |
| 1 (GREEN) | `6cb38425d` | `feat(219-09)`: tipos, textos y modelo de vista |
| 2 | `c2fd4792d` | `feat(219-09)`: store y reset en MainLayout |

## API que dejan para los planes 10 a 13

`src/utils/encuentro-view.ts` (todas puras):

- `encuentroCtaState(e)` -> `EncuentroCtaState`; `goingCounter(e)` -> `{ main, suffix, waitLine }`; `cardFaceCount(e, state)`.
- `relativeFutureLabel(date, now, tz?)` (con `tz` "hoy" sale de la zona de la sede), `cardDateLine`, `longDateLine`, `longDateEs`, `dateBadge` (`{ month: 'DIC', day }`), `pageKicker` ('SÁBADO · 21:00 HS').
- `namesLine(faces, total)`, `changeNotice(e)` -> `{ kind, icon, title, detail } | null`, `auraPill(e)`, `whoLabel(e)`.
- `otherDateChip(chip, currentId)` y `allDateChips(e)` (suma la fecha actual, ordena; vacío si no hay grupo), `attendeesSubtitle(view)`.
- `mapsUrl(query)` y `mapsUrlFor(e)` (dirección escrita; si no, nombre de la sede; si no, null), `errorMessageForCode(code, 'attend' | 'leave')`.

`src/constants/encuentros-copy.ts`: `ENCUENTROS_COPY` (incluye `leaveWaitlistConfirm`), `goingLabel`, `capacityLabel`, `waitlistCountLabel`, `waitPositionLabel`, `pageWaitLabel`, `auraNoteLabel`, `auraPillBefore/After`, `datesCountLabel`, `attendSuccess`, `leaveSuccess`, `leaveConfirm(auraEarned)`, `changeDetail.{lugar,hora,fecha,varios}`, `hiddenSheetNotice`, `noPlanNotice`.

`src/stores/useEncuentrosStore.ts`: `next`, `loading`, `loaded`, `lastLoadOk`, `load()`, `loadDetail(id)`, `getAttendees(id)`, `attend(id, { waitlist? })`, `leave(id)`, `reset()`, `cleanup()`. Exporta además `errorCodeOf(err)` y `errorStatusOf(err)` (los errores de `loadDetail`, `attend` y `leave` se propagan para que la pantalla decida).

## Verificación

- `vitest`: `encuentro-view.test.ts` 95 tests y `encuentros-store.test.ts` 21 tests en verde; `attendees-view.test.ts` sigue verde (19).
- `vue-tsc` de la app: 20 errores, los mismos pares archivo+código de la línea de base; ninguno en archivos tocados.
- eslint: 0 errores en los 7 archivos tocados. Prettier aplicado antes de cada `git add`.
- Criterios de aceptación: `grep -c "Date.now()\|from 'src/boot/axios'\|defineStore"` en `encuentro-view.ts` da 0; `grep -ci "evento\|ranking"` en `encuentros-copy.ts` da 0; el store no tiene `console.` ni `any`; `'/members/encuentros/next'` aparece en el store.

## Deviations from Plan

### Auto-fixed / agregados

**1. [Rule 2 - Críticos] Tests del store (no pedidos por el plan)**
- **Motivo:** el store lleva la mitigación T-219-37 (reset) y T-219-38 (generation); sin test, una regresión pasa en silencio.
- **Archivos:** `el-templo-app/src/stores/__tests__/encuentros-store.test.ts`. **Commit:** `c2fd4792d`.

**2. [Rule 2 - Críticos] Refresco silencioso tras attend y leave**
- **Motivo:** reusar `load()` pondría `next = null` si el refresco falla, y la tarjeta desaparecería justo después de una acción que sí salió bien. `refreshNext()` solo loguea.

**3. Ayudantes extra en el modelo de vista**
- `dateBadge`, `pageKicker`, `allDateChips`, `attendeesSubtitle`, `mapsUrlFor`, `longDateEs`, `errorStatusOf`: los planes 10 a 13 los iban a necesitar (ficha de fecha, kicker de la portada, chips con la fecha actual incluida, subtítulo de la hoja, "Cómo llegar"). Con test.

**4. `displayTime` exportada desde `attendees-view.ts`** (como pedía el plan: reusar en lugar de duplicar).

**5. Comentario de `encuentros-copy.ts`:** el encabezado no nombra las palabras prohibidas, para que el grep de aceptación dé 0.

## Decisiones tomadas

- Singular: "1 va" y "de 1 lugar" (el contador "{n} van" del UI-SPEC queda igual para 0 y 2 o más).
- `auraPill` solo se muestra antes de anotarse (estado `asisto`) o ya anotado con Aura vigente (`auraEarned > 0`). Nada en espera, lleno, cancelado o empezado.
- `changeNotice` solo para quien tiene inscripción viva (anotado o en la espera); la cancelación gana sobre el cambio; un cambio de lugar sin nombre de lugar usa el detalle genérico "Revisá la fecha, la hora y el lugar.".
- `ENCUENTRO_RESERVABLE` en `errorMessageForCode` -> "Este encuentro se reserva desde Reservas." [BORRADOR] (el UI-SPEC no lo cubre).
- `errorMessageForCode('ENCUENTRO_EMPEZADO', 'attend')` -> "Este encuentro ya empezó." (el texto de baja fuera de hora es solo para `leave`).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. Mitigaciones del plan: T-219-37 (`reset()` desde `MainLayout`), T-219-38 (`generation`), T-219-39 (`mapsUrl` arma siempre la URL de Google Maps con `encodeURIComponent`, test incluido).

## Self-Check: PASSED

Archivos creados presentes y commits `86bfcc20b`, `6cb38425d`, `c2fd4792d` en el historial.
