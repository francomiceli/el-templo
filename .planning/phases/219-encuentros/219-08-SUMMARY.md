---
phase: 219-encuentros
plan: 08
subsystem: api
tags: [encuentros, avisos, push, notification-cron, tick]
requires:
  - phase: 219-encuentros (planes 02, 04, 05)
    provides: reglas de ventanas (rules.ts), ENCUENTRO_NOTICE_COPY, queries compartidas, encuentroRoute
provides:
  - "queueDueEncuentroPushes(db, ctx, log, now): publicación, recordatorio y último llamado"
  - "Paso nuevo dentro del tick de notification-cron, sin cron propio"
affects: [219-09 en adelante (la app abre /encuentros/<id> desde estos avisos)]
tech-stack:
  added: []
  patterns:
    - "Reclamo con UPDATE ... IS NULL + affectedRows === 1 dentro de la transacción del INSERT"
    - "Audiencia por consultas cruzadas en memoria (sin N+1), INSERT en tandas de 500"
key-files:
  created:
    - el-templo-api/src/modules/encuentros/push.ts
    - el-templo-api/test/encuentros/push.test.ts
  modified:
    - el-templo-api/src/jobs/notification-cron.ts
key-decisions:
  - "Cuando la regla descarta un aviso (DP-26, DP-27) la fecha se reclama igual (queda con su marca) y se cuenta en skipped"
  - "Un paso que lanza (por ejemplo la consulta de candidatas) suma failed y no frena a los otros dos pasos"
  - "Scope vacío = nadie convocado (igual que al anotarse): no hay audiencia"
requirements-completed: [EVT-02, EVT-06]
duration: 40min
completed: 2026-11-27
---

# Fase 219 Plan 08: Avisos programados de encuentros Summary

Tres avisos programados de encuentros (al publicar, recordatorio del día anterior a las 10:00 y último llamado 3 días antes) como un paso más del tick de notificaciones, idempotentes por reclamo condicional y acotados por gimnasio, sede, preferencia y token.

## Tareas

| Tarea | Commit | Archivos |
| --- | --- | --- |
| 1. Paso de avisos programados | `aef0545e1` | `encuentros/push.ts` |
| 2. Enganche en el tick y tests | `54ce0353b` | `jobs/notification-cron.ts`, `test/encuentros/push.test.ts` |

## Qué quedó hecho

- `queueDueEncuentroPushes` corre tres pasos en orden, cada uno en su `try/catch`, y cada fila en el suyo; el resultado es `{ published, reminders, lastCalls, queued, skipped, failed }`.
- Publicar: un aviso por grupo (`encuentro_publicado`, `inboxRefId = groupId`, categoría `anuncios`), con la unión de las sedes de las fechas activas que no empezaron; texto de una fecha o de varias; ruta a la primera fecha.
- Recordatorio (`encuentro_recordatorio`, categoría `entrenamiento`): solo modo "Asisto", ventana `[día -1 10:00, inicio)`, a las inscripciones `asiste` con cuenta no borrada. Grupo publicado después de esa hora: se reclama sin encolar.
- Último llamado (`encuentro_ultimo_llamado`, categoría `anuncios`): solo "Asisto", ventana `[día -3 10:00, inicio)`; se reclama sin encolar si el grupo se publicó menos de 48 h antes de esa hora o si `shouldSendLastCall` dice que no. Audiencia: activos convocados sin inscripción viva en esa fecha.
- Toda fila: `destination_section = 'mi_templo'`, `route = /encuentros/<id>`.
- `notification-cron.ts`: bloque nuevo antes de `initFirebase`/`processQueue`, con su `try/catch`; 0 `cron.schedule` nuevos y `JOBS_ESPERADOS` (CON-04) intacto.

## Verificación

- `tsc --noEmit` de la API: 0 errores. `pnpm lint:tenant`: 0 discrepancias.
- `tsc -p tsconfig.test-check.json` (con 8 GB, 639 líneas de deuda ajena): 0 líneas en `test/encuentros` y en `push.ts`.
- `test/encuentros/push.test.ts`: CORRIÓ y pasó, 13 de 13 (a, b, c, c2, d, d2, d3, e, f, f2, f3, g, h) en 123 s.
- Prettier sobre los archivos tocados.

## Desvíos respecto del plan

Ninguno de fondo. Detalles menores:

- `signupMode = 'asisto'` se filtra una sola vez, en la consulta compartida `loadCandidates` (la usan recordatorio y último llamado), no repetido en cada paso.
- El plan pedía `skipped` para lo reclamado sin encolar; también cuenta lo reclamado por DP-26 aunque el recordatorio y el último llamado de una misma fecha ocurran en el mismo tick (en el test (d2) `skipped` es 2).

## Decisiones propias

- Un reclamo con 0 destinatarios (nadie con token, nadie anotado) cuenta como enviado (`reminders`/`lastCalls` +1, `queued` +0): la regla sí correspondía, solo no había a quién avisar.
- `published` cuenta grupos reclamados con fechas por venir; un grupo sin fechas futuras queda reclamado y no suma.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (sin superficie nueva: solo escribe en `pending_notifications` con `tenantValues`).

## Self-Check: PASSED

- `push.ts`, `push.test.ts` y el enganche en `notification-cron.ts` existen; commits `aef0545e1` y `54ce0353b` en el log.
