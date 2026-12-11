---
phase: 226
slug: logros-para-compartir-en-cualquier-momento
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-11
---

# Phase 226 — Validation Strategy

> Contrato de validación por tarea. Los planes se ejecutan de a uno (ola = plan), en orden.
> Fuente: sección «Validation Architecture» de `226-RESEARCH.md`.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (API unit sin base; API integración contra MySQL `eltemplo_test`, SOLO en CI; app `environment: node`, sin `@vue/test-utils`) |
| **Config file** | `el-templo-api/vitest.config.unit.ts` (unit), config de integración de la API (CI), `el-templo-app/vitest.config.*` |
| **Quick run command** | API: `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts <archivo>` · App: `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` |
| **Full suite command** | Local: `bash .docs/tools/check.sh api\|app\|admin` (`nuevos 0`) + `pnpm lint:tenant` + unit/app de la fase (último plan). Integración y tenancy: CI (lo informa Franco) |
| **Estimated runtime** | ~180 segundos local (sin integración) |

---

## Sampling Rate

- **Después de cada commit de tarea:** el test nuevo o tocado + `check.sh` del componente + eslint/prettier de lo tocado (+ `pnpm lint:tenant` si toca consultas, rutas o la tabla nueva).
- **Después de cada plan (ola):** el orquestador corre los tres `check.sh`, revisa worktree limpio y repite `grep -rn "ENTRADAS_BASELINE\|gymOwnedChecked\|MODULOS_DECLARADOS" el-templo-api/test`.
- **Antes de `/gsd:verify-work`:** último plan completo + CI verde de la API.
- **Max feedback latency:** 300 segundos por comando.

---

## Per-Task Verification Map

> La completa el planificador al escribir los planes (una fila por tarea, como en `225-VALIDATION.md`).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| _pendiente_ | | | | | | | | | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

No hay ola 0 separada: cada plan crea sus propios tests antes del código (tareas `tdd="true"`). Antes del plan 01 el
orquestador:

- [ ] Re-guarda las bases de tipos (`check.sh api --base`, `app --base`, `admin --base`): las de la 225.1 eran 5, 8 y 43.
- [ ] Re-verifica que `0387` siga libre (`git fetch` + `git ls-tree` de `origin/master` y `origin/staging` + worktrees).
- [ ] Arma `reglas-ejecutor-226.md` y `prompt-ejecutor-226.md` a partir de los de la 225.1.
- Sin framework nuevo que instalar.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Aspecto real de las monedas, la barra, «Mis hazañas», la pieza y el aviso frente al sketch 059 (A · Monedas) | D-23, D-24, D-25 | Ningún test mira píxeles | El orquestador compara las capturas de `.docs/capturas-226/` con `.planning/sketches/059-mis-hazanas/index.html` |
| Moneda SVG dibujada en el lienzo, fuentes y márgenes de Instagram en un teléfono real | D-23 | WebKit dibuja SVG en canvas distinto que Chrome | `226-UAT.md` (teléfono) |
| Menú del teléfono y «Sumaste ✦2» al compartir una hazaña | D-18 | Capacitor Share solo en dispositivo | `226-UAT.md` (teléfono) |
| Cierre real de una semana y de un mes del Olimpo | D-07, D-08 | Necesita que pase un lunes y un día 1 con el server prendido | `226-UAT.md` (después del deploy) |
| Integración y tenancy de la API | D-05..D-08, D-16..D-21 | Necesitan MySQL | CI (lo informa Franco) |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (cada plan crea sus tests antes del código)
- [ ] No watch-mode flags
- [ ] Feedback latency < 300s por comando
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
