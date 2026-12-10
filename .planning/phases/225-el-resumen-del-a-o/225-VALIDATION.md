---
phase: 225
slug: el-resumen-del-a-o
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-10
---

# Phase 225 — Validation Strategy

> Contrato de validación por tarea. Los planes se ejecutan de a uno (ola = plan), en orden 01 → 12.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (API unit sin base; API integración contra MySQL `eltemplo_test`, SOLO en CI; app `environment: node`) |
| **Config file** | `el-templo-api/vitest.config.unit.ts` (unit), config de integración de la API (CI), `el-templo-app/vitest.config.*` |
| **Quick run command** | API: `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts <archivo>` · App: `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` |
| **Full suite command** | Local: `check.sh api|app|admin` (`nuevos 0`) + `pnpm lint:tenant` + unit/app de la fase (plan 12, Task 1). Integración y tenancy: CI (lo informa Franco) |
| **Estimated runtime** | ~180 segundos local (sin integración) |

---

## Sampling Rate

- **Después de cada commit de tarea:** el test nuevo o tocado + `check.sh` del componente + eslint/prettier de lo tocado (+ `lint:tenant` si toca consultas o rutas).
- **Después de cada plan (ola):** el orquestador corre los tres `check.sh`, revisa worktree limpio y `grep -rn "ENTRADAS_BASELINE" el-templo-api/test`.
- **Antes de `/gsd:verify-work`:** plan 12 completo + CI verde de la API.
- **Max feedback latency:** 300 segundos por comando.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 225-01-01 | 01 | 1 | D-02, D-04..D-08, D-13 | T-225-02 | — | unit API (rojo) | `vitest -c vitest.config.unit.ts test/unit/share-year-summary-rules.test.ts` (debe fallar) | ❌ W1 crea | ⬜ pending |
| 225-01-02 | 01 | 1 | D-02, D-04..D-08, D-13 | T-225-01, T-225-02 | Sin campos de nombre en el contrato | unit API | mismo archivo (verde) + `check.sh api` | ❌ W1 crea | ⬜ pending |
| 225-02-01 | 02 | 2 | D-06, D-07, D-12 | T-225-04, T-225-05 | `tenantWhere` en las 7 consultas; solo sumas de regalos | tipos + tenancy | `check.sh api` + `pnpm lint:tenant` | ✅ | ⬜ pending |
| 225-02-02 | 02 | 2 | D-13, D-14 | T-225-03, T-225-06, T-225-07 | `assertTenant`, alumno de `request.user`, `config.rateLimit` | tipos + grep | `check.sh api` + `grep "GET /api/members/share/year"` + `ENTRADAS_BASELINE = 657` | ✅ | ⬜ pending |
| 225-02-03 | 02 | 2 | D-12, D-13, D-14 | T-225-03..05 | Menor → `eligible:false`; aislamiento | integración (CI) | `test/share/year.test.ts` (escrito, no corrido) | ❌ W2 crea | ⬜ pending |
| 225-03-01 | 03 | 3 | D-01, D-15 | T-225-08, T-225-10 | `validateRef` exige que la tarjeta exista; 20260 sin Aura | tipos + grep | `check.sh api` + `grep awardsAura service.ts` | ✅ | ⬜ pending |
| 225-03-02 | 03 | 3 | D-15 | T-225-08..10 | +2 una vez; concurrencia | unit + integración (CI) | `test/unit/share-piece-kinds.test.ts` + `test/share/year-events.test.ts` | ✅ ampliar / ❌ W3 crea | ⬜ pending |
| 225-04-01 | 04 | 4 | D-13, D-25 | T-225-12, T-225-29 | Corte barato, sin `loadYearSummary`; `year-splash.ts` fuera de la cadena | tipos + grep | `check.sh api` + guardia awk | ✅ | ⬜ pending |
| 225-04-02 | 04 | 4 | D-13, D-14 | T-225-13, T-225-29 | Menor sin aviso; sin ciclo de imports | unit (local, obligatorio) + integración (CI) | `test/unit/share-year-splash.test.ts` + `share-splash-providers.test.ts` + `test/share/splash-prompt.test.ts` | ❌ W4 crea / ✅ ampliar | ⬜ pending |
| 225-05-01 | 05 | 5 | D-20 | T-225-14 | — | unit app | `share-copy.test.ts`, `piece-spec.test.ts`, `build-invite-piece.test.ts` | ✅ ampliar | ⬜ pending |
| 225-06-01 | 06 | 6 | D-01 | T-225-16 | — | unit app | `__tests__/year-api.test.ts` | ❌ W6 crea | ⬜ pending |
| 225-06-02 | 06 | 6 | D-02, D-04..D-08, D-11, D-18, D-23, D-24, D-27 | T-225-15 | Sin nombres en specs | unit app | `__tests__/year-copy.test.ts` | ❌ W6 crea | ⬜ pending |
| 225-07-01 | 07 | 7 | D-26 | — | — | grep | `grep montserrat/900.css app.scss` | ✅ | ⬜ pending |
| 225-07-02 | 07 | 7 | D-21, D-24, D-26 | T-225-17 | Código fuera de las franjas de Instagram | unit app | `__tests__/year-layout.test.ts` | ❌ W7 crea | ⬜ pending |
| 225-08-01 | 08 | 8 | D-03, D-19..D-22, D-26 | T-225-18, T-225-19 | Sin foto; libera en finally | unit app (canvas simulado) | `__tests__/compose-year-card.test.ts` + `compose-piece*.test.ts` | ❌ W8 crea | ⬜ pending |
| 225-09-01 | 09 | 9 | D-03, D-13, D-15, D-25 | T-225-20, T-225-21 | Máx. 2 composiciones, URLs revocadas | unit app | `__tests__/use-year-2026.test.ts` | ❌ W9 crea | ⬜ pending |
| 225-09-02 | 09 | 9 | D-03, D-15, D-22 | — | — | fuente app | `__tests__/mi-2026-page-source.test.ts` | ❌ W9 crea | ⬜ pending |
| 225-09-03 | 09 | 9 | D-13, D-25, D-27 | — | — | fuente app | `__tests__/year-screens-source.test.ts` | ❌ W9 crea | ⬜ pending |
| 225-10-01 | 10 | 10 | D-25, D-27 | — | — | fuente app | `__tests__/share-splash-source.test.ts` | ✅ ampliar | ⬜ pending |
| 225-10-02 | 10 | 10 | D-13 | T-225-22, T-225-23 | Entrada solo con `eligible` | fuente app | `progression/pages/__tests__/mi-2026-entry-source.test.ts` | ❌ W10 crea | ⬜ pending |
| 225-11-01 | 11 | 11 | D-16 | T-225-24 | Demo solo en DEV | fuente app | `__tests__/demo-year-source.test.ts` | ❌ W11 crea | ⬜ pending |
| 225-11-02 | 11 | 11 | D-16, D-20, D-24..D-26 | T-225-25 | Servidor de desarrollo apagado al final (`OK-apagado`) | capturas | `timeout 600 node .docs/tools/capturas-225.cjs` + existencia de archivos + `grep OK-apagado` | ❌ W11 crea | ⬜ pending |
| 225-12-01 | 12 | 12 | todas | T-225-26..28 | Consulta READ ONLY sin nombres | suite local | tres `check.sh` + `lint:tenant` + unit/app de la fase | ✅ | ⬜ pending |
| 225-12-02 | 12 | 12 | D-01..D-27 | — | — | doc | grep de D-01..D-27 en VERIFICATION | ❌ W12 crea | ⬜ pending |
| 225-12-03 | 12 | 12 | todas | — | — | doc | grep de secciones de la UAT | ❌ W12 crea | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

No hay ola 0 separada: cada plan crea sus propios tests antes del código (tareas `tdd="true"`). Antes del plan 01 el
orquestador:

- [ ] Re-guarda las bases de tipos (`check.sh api --base`, `app --base`, `admin --base`): las de la 224 eran 5, 21 y 43.
- [ ] Mide en producción (solo lectura, `prodq.sh`) la hora de inicio más frecuente por alumno y su peso, las sesiones antes de las 8:00 y desde las 20:00, y cuántos alumnos pasan cada umbral; ajusta `YEAR_SUMMARY_RULES` en el prompt del plan 01 si hace falta.
- [ ] Pasa a los ejecutores las lecciones de la 224 (`prompt-ejecutor-224.md`) adaptadas a la 225.
- Sin framework nuevo que instalar.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Aspecto real de las tarjetas frente a la ronda 4 del sketch | D-16, D-26 | Ningún test mira píxeles | El orquestador compara `.docs/capturas-225/` con `index.html` ronda 4 |
| Relieve con tono, fuentes cargadas y márgenes de Instagram en un teléfono real | D-26 | `ctx.filter` y fuentes dependen del navegador del teléfono | `225-UAT.md` sección 2 |
| Menú del teléfono y «Sumaste ✦2» | D-15 | Capacitor Share solo en dispositivo | `225-UAT.md` sección 2 |
| Revisión liviana de resúmenes reales | D-17 | Requiere datos de producción (solo lectura) | Orquestador corre `.docs/tools/muestra-resumen-225.sql` |
| Integración y tenancy de la API | D-12..D-15 | Necesitan MySQL | CI (lo informa Franco) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (cada plan crea sus tests antes del código)
- [x] No watch-mode flags
- [x] Feedback latency < 300s por comando
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
