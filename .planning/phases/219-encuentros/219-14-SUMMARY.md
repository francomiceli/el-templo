---
phase: 219-encuentros
plan: 14
subsystem: admin
tags: [encuentros, admin, wizard, calendar, covers, quasar]
requires:
  - phase: 219-encuentros
    provides: "API del admin (planes 04 y 07) y app (planes 09 a 13)"
provides:
  - "Tipos, cliente y textos del admin de encuentros"
  - "Reglas puras del paso a paso y del calendario"
  - "Dibujos de portada espejados con la app y réplica de la tarjeta"
affects: [219-15, 219-16, 219-17, 219-18]
tech-stack:
  added: []
  patterns:
    - "Reglas puras sin reloj: 'hoy' llega por parámetro"
    - "Espejo app a admin verificado por un test unitario de la API"
key-files:
  created:
    - el-templo-admin/src/types/encuentros.ts
    - el-templo-admin/src/composables/useEncuentrosApi.ts
    - el-templo-admin/src/constants/encuentros-copy.ts
    - el-templo-admin/src/utils/encuentro-wizard.ts
    - el-templo-admin/src/utils/encuentro-calendar.ts
    - el-templo-admin/src/utils/__tests__/encuentro-wizard.test.ts
    - el-templo-admin/src/utils/__tests__/encuentro-calendar.test.ts
    - el-templo-admin/src/components/comunidad/encuentro-covers.ts
    - el-templo-admin/src/components/comunidad/EncuentroCardPreview.vue
    - el-templo-api/test/unit/encuentro-covers-sync.test.ts
  modified: []
key-decisions:
  - "scheduleDayOfWeek vive en WizardForm (no viaja a la API) para que formFromDetail y el selector usen la misma fuente"
  - "Una fecha ya elegida siempre es seleccionable en q-date (así se puede destildar aunque haya 6 o sea de otro día)"
  - "Un reservable nunca manda hora, lugar ni cupo en el PATCH (el servidor responde 400)"
requirements-completed: [EVT-01, EVT-04]
duration: 40min
completed: 2026-11-27
---

# Phase 219 Plan 14: Base del admin de encuentros Summary

**Tipos, cliente `useEncuentrosApi`, textos `ENCUENTROS_ADMIN_COPY`, reglas puras del paso a paso y del calendario, y dibujos de portada espejados con la app (con test de espejo en la API) más la réplica de la tarjeta.**

## Tareas

| Tarea | Commit | Contenido |
| --- | --- | --- |
| 1 | `f7f2931fe` | Tipos, cliente y textos |
| 2 (RED) | `b2a89a2a3` | 58 tests escritos (41 del paso a paso, 17 del calendario) |
| 2 (GREEN) | `4019baf88` | `encuentro-wizard.ts` y `encuentro-calendar.ts` |
| 3 | `d606d96aa` | Dibujos espejados, test de espejo, `EncuentroCardPreview.vue`, helpers de ficha/kicker |

## Verificación

- vue-tsc del admin: 36 en la línea de base, 38 ahora. Los 2 nuevos son el `TS2307` esperado ("no encuentra `vitest`") de los 2 archivos de test nuevos; ningún otro error nuevo (comparado por archivo y código).
- eslint: 0 en todos los archivos tocados. Prettier aplicado antes de cada `git add`.
- Test de espejo de la API (`vitest.config.unit.ts`): 3/3 verde. Mutación verificada: cambiar un color en el admin lo hace fallar.
- Los tests del admin NO corren en el admin (sin vitest). Como verificación extra única, se corrieron con el vitest de la app mediante una config temporal en el scratchpad (sin instalar nada y sin tocar el repo): 59/59 verdes.

## Desvíos del plan

- **Acceptance de `grep -c "'/admin/encuentros"` da 4, no 5:** las rutas con id (`get`, `update`, `cancel`, `addDates`, `attendees`) son template literals. Hay 9 usos de `/admin/encuentros` en total; el criterio buscaba solo cubrir las rutas.
- **Helpers extra en `encuentro-wizard.ts`** (`dateBadge`, `cardDateLine`, `pageKicker`, `weekdayPlural`, `scheduleWeekdayName`, `isoAddDays`, `isoWeekday`, `monthName`, `displayTime`, `qdateToIso`, `isoToQdate`) y 1 test más: la réplica de la tarjeta y el calendario los necesitan. El calendario los importa del wizard en vez de crear un archivo de fechas aparte.
- **Textos extra en el copy** (no están en el UI-SPEC, todos nuevos y marcables como borrador): errores `description` ("Contá de qué se trata."), `startTime`, `sede`, `photo`; `saved`, `cancelled`, `datesAdded`, `saveError`, `cancelError`; `preview.*`; `datesCountLabel`, `capacityLine`, `countedTitle`, `positionLabel`; `autoNotices.lastCallReservable`.

## Decisiones propias

- En un reservable el aviso de último llamado sale apagado con el texto "Último llamado: no se manda en un reservable" (el UI-SPEC solo dice "apagado").
- Reservable sin horario elegido todavía: el selector no restringe día (la restricción llega al elegir el horario y `reconcileDatesWithSchedule` limpia).
- `cancelConfirmMessage` con 1 anotado dice "Se avisa a quien puso "Asisto"." (el UI-SPEC solo da el plural).
- Vista previa con cupo: segundo renglón "Cupo de N lugares" bajo "Sé el primero".

## Known Stubs

Ninguno. Los componentes que consumen estas reglas son de los planes 15 a 18.

## Threat Flags

Ninguno. T-219-51 queda aceptado (el servidor valida); T-219-52 mitigado con `encuentro-covers-sync.test.ts`. La vista previa muestra portada solo en `<img>` y sin HTML crudo.

## Self-Check: PASSED

Archivos creados presentes y 4 commits en el historial (`f7f2931fe`, `b2a89a2a3`, `4019baf88`, `d606d96aa`).
