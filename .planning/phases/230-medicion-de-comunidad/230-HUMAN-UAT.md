---
status: partial
phase: 230-medicion-de-comunidad
source: [230-VERIFICATION.md]
started: 2026-12-22T02:30:00Z
updated: 2026-12-22T02:30:00Z
---

## Current Test

[esperando verificación humana]

## Tests

### 1. Suite completa en CI al subir a staging

expected: con el OK de Franco se sube `feat/comunidad-analiticas` a staging y CI queda en verde (typecheck, tests de integración, gates de tenancy 153/158, migración 0395). `test/aura/gifts-push.test.ts` falla en local 7 de 13 también sobre master sin esta fase: si falla en CI, es ajeno a la 230.
result: [pending]

### 2. Consulta de control en producción (REQ-14)

expected: al día siguiente del deploy a producción, `el-templo-api/src/db/scripts/community_usage_control.sql` devuelve filas del día anterior para `agora_open` y `list_open` como mínimo, con plataformas `android`, `ios`, `web` o `sin_dato`, y un solo gimnasio.
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
