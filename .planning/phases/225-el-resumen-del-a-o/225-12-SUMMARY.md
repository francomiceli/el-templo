---
phase: 225-el-resumen-del-a-o
plan: 12
subsystem: verification
tags: [verification, uat, d-17]
requires: [225-11]
provides:
  - 225-VERIFICATION.md (matriz D-01..D-28 con evidencia)
  - 225-UAT.md (hoja de prueba para Franco)
  - .docs/tools/muestra-resumen-225.sql (consulta de solo lectura para D-17, ignorada por git)
key-files:
  created:
    - .planning/phases/225-el-resumen-del-a-o/225-VERIFICATION.md
    - .planning/phases/225-el-resumen-del-a-o/225-UAT.md
    - .docs/tools/muestra-resumen-225.sql (ignorado por git)
metrics:
  tasks: 3
  files: 3
---

# Phase 225 Plan 12: cierre, verificación y UAT Summary

Se corrieron todos los chequeos juntos sobre `3a082bf48` (incluye el `fix(225-11)` del orquestador), se dejó escrita la consulta de la revisión liviana (D-17) y se redactaron la verificación (`status: human_needed`, `score 25/27`) y la hoja de prueba para Franco. No se cambió ningún código.

## Chequeos (todos juntos, sobre `3a082bf48`)

| Chequeo | Resultado |
|---|---|
| `check.sh api` | `api total 5 nuevos 0` |
| `check.sh app` | `app total 8 nuevos 0` |
| `check.sh admin` | `admin total 43 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0` |
| Unit API (4 archivos) | 87 de 87 en verde (55 reglas, 11 piezas, 10 proveedores, 11 aviso) |
| Vitest app (`src/modules/share` + `src/modules/progression/pages/__tests__`) | 28 archivos, 517 de 517 en verde |
| `ENTRADAS_BASELINE` | 657 |
| Última migración | `0386_invitations_piece.sql`; `src/db` sin cambios desde la base de la fase (`d603e5578`) |
| `GYM_OWNED_TABLES` / schema / `gymOwnedChecked` | 148 / 153 / 148 por inferencia (`src/db` intacto); los tests que los fijan son de integración y no se corrieron |
| `console.*`, `any`, `navy`/`#22304a` en archivos nuevos | vacío (solo tests que los prohíben) |
| «Escribile» en `src/modules/share` | solo el test que lo prohíbe |
| `git status --short` | solo ` M .planning/STATE.md` |

## Commits

- `1dc209d89` docs(225-12): verificación de la fase
- `ed9a3bc91` docs(225-12): UAT de la fase para Franco
- `muestra-resumen-225.sql`: ignorado por git (`.docs/` está en `.gitignore`), sin commit.

## La consulta de D-17

`.docs/tools/muestra-resumen-225.sql`: `SET SESSION TRANSACTION READ ONLY` y `max_execution_time` al inicio, CTEs (MySQL 8, ya se usan funciones de ventana en el código), 10 alumnos adultos activos del gimnasio 1 en grupos exclusivos y reproducibles: p10 de sesiones (1), mediana (2), p90 (1), más de una sede (2), importados el 2026-03-16 (2), 9 sesiones (1) y 10 sesiones (1). Devuelve las cifras crudas que lee `year-summary.ts` (sesiones, semanas, récord, hora y su peso, franjas, antes de las 8 y desde las 20, día y ventaja, sedes por calle, antigüedad, Aura ganada, actividades, registros, Aura dada y recibida), solo con `user_id`.

Guardias pasadas: sin `;` en comentarios, sin palabras que `prodq.sh` rechace (grep con su misma expresión: vacío), 0 coincidencias con `first_name`, `last_name` ni `email`, 1 vez `READ ONLY`.

NO se corrió: sin SSH ni producción, y en local no hay MySQL con credenciales. La sintaxis se revisó a mano, no se ejecutó nunca. Si la primera corrida da error de sintaxis, es un arreglo de una línea.

## Supuestos

1. El criterio de cuántos alumnos por grupo (1 + 2 + 1 + 2 + 2 + 1 + 1) es mío; el plan decía «por ejemplo».
2. `score 25/27`: D-16 (comparar capturas con la ronda 4) y D-17 (revisión real) quedan pendientes con dueño; las otras 25 tienen evidencia o motivo de fuera de alcance.
3. Los conteos de tablas (148 / 153 / 148) se afirman por `src/db` sin cambios, no por haber corrido los tests que los fijan.

## Desvíos

- El plan pedía que la UAT diga que la invitación sin código dice «1 sesión arriba y abajo». Lo real (plan 05): arriba, en el número grande, «1 sesión gratis de prueba»; abajo, en la invitación (versión compacta), «Escribí a @eltemplomdp y vení a probar», sin «1 sesión». La UAT describe lo real.
- `muestra-resumen-225.sql` no se commitea (el plan lo dice): queda solo en el worktree.

## Hallazgos

Ningún chequeo falló, no hubo `fix(225-12)`. Abiertos (están en `225-VERIFICATION.md` sección 6): los tests de integración nunca corrieron; coincidencia del diálogo de permiso de notificaciones con el aviso del año en el primer arranque; falta `PrivacyInfo.xcprivacy` en iOS (heredado de la 223); código largo achicado a ~50 px; espacio oscuro vacío de ~370 px abajo de las tarjetas.

## Lista corta de pendientes de Franco

1. Mirar `.docs/capturas-225/` (sección 1 de la UAT).
2. Contestar las 14 preguntas de la sección 4 (ninguna bloquea).
3. Autorizar la consulta de lectura a producción para la revisión liviana (D-17) y leer lo que encuentre el orquestador.
4. Probar en un teléfono con staging, ya con API y app desplegadas juntas.
5. Informar el resultado del CI de los tests de integración al subir el milestone.

## Known Stubs

Ninguno.

## Self-Check: PASSED

- `225-VERIFICATION.md`, `225-UAT.md` y `.docs/tools/muestra-resumen-225.sql`: existen
- commits `1dc209d89` y `ed9a3bc91` presentes en `feat/compartir-logros`
