---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 10
subsystem: notificaciones
tags: [cron, push, weekly_summary, D-03, SM-09]
requires: ["227-09"]
provides: ["sin push del sabado", "textos de app y admin coherentes"]
key-files:
  modified:
    - el-templo-api/src/jobs/notification-cron.ts
    - el-templo-api/src/modules/notifications/types.ts
    - el-templo-app/src/utils/notification-categories.ts
    - el-templo-app/src/utils/__tests__/notification-categories.test.ts
    - el-templo-app/src/modules/progression/components/PermissionBanner.vue
    - el-templo-admin/src/config/rule-triggers.ts
  created:
    - el-templo-api/test/unit/notification-cron-source.test.ts
    - el-templo-app/src/modules/progression/components/__tests__/permission-banner-source.test.ts
metrics:
  tasks: 2
  completed: 2026-12-11
---

# Fase 227 Plan 10: sacar el push de los sábados Summary

Se borra el envío semanal «Tu resumen semanal» (cron `0 15 * * 6`, `runWeeklySummaryForTz`, `runWeeklySummaryForTenantTz`) y los textos de app y admin dejan de prometerlo; la plantilla y la ruta quedan.

## Qué se hizo

- **Tarea 1 (`53dac4eec`)**: `notification-cron.ts` sin cron del sábado ni funciones del resumen; cabecera y comentarios reescritos («ya no se envía desde la fase 227, D-03»); imports sin cambios (todos siguen en uso). Plantilla `weekly_summary` con el comentario pedido. Gate de fuente `notification-cron-source.test.ts` (8 tests): sin `0 15 * * 6`, `runWeeklySummary`, `weekly_summary` ni `notification-weekly-summary` fuera de comentarios; sigue `forEachActiveTenant` y el cron de las 8:00; toda mención en comentarios dice que ya no se envía; la plantilla y la ruta `/weekly-summary` siguen.
- **Tarea 2 (`de26aae8f`)**: categoría Entrenamiento «Recordatorios de check-in y de tus sesiones»; banner «Activá las notificaciones para no perderte tus recordatorios»; admin `weekly_summary: 'Ya no se envía: el resumen de la semana ahora está en la app (Ágora).'`. Test nuevo en `notification-categories.test.ts` y `permission-banner-source.test.ts` (2 tests).

## Verificaciones

- `<automated>` tarea 1: test de fuente 8/8, todos los greps OK, `con-04` sin cambios, prettier OK, `lint:tenant` salida 0 y `DISCREPANCIAS: 0`, `check.sh api` → total 5, nuevos 0.
- `<automated>` tarea 2: vitest 2 archivos / 7 tests verdes, eslint app y admin limpios, `check.sh app` → 8 nuevos 0, `check.sh admin` → 44 nuevos 0.
- Suite unit completa de la API: 3177 tests verdes; solo rojos admitidos `olimpo-notice` y `profile-photo-reencode` (falta `sharp`).
- Vitest completo de la app: 5582 verdes, 2 rojos admitidos de `level-display.test.ts`.
- No hay test en `test/` que afirme el cron del sábado: nada que ajustar (`notifications.test.ts:692` e `inbox-queue.test.ts:293` usan la plantilla en la bandeja y siguen válidos).
- No se corrieron tests de integración (se necesitan MySQL; no se tocaron).

## Supuestos

- Los textos nuevos son los de `<interfaces>` (a revisar en el UAT, plan 21).
- Otras menciones de «resumen semanal» en la app/admin (`useProgressionApi.ts:110` mensaje de error de `fetchWeeklySummary`, `useTvApi.ts:154` comentario de TV) no son el push: no se tocan.

## Desvíos

- Admin: `prettier --write` sobre `rule-triggers.ts` reformateaba líneas ajenas (config distinta de la del repo); se revirtió y se aplicó solo el cambio de la línea de `weekly_summary`. El archivo ya estaba fuera del formato de prettier antes de este plan.

## Bugs o sorpresas

Ninguno.

## Known Stubs

Ninguno.
