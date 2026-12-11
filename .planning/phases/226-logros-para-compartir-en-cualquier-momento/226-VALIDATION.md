---
phase: 226
slug: logros-para-compartir-en-cualquier-momento
status: planned
nyquist_compliant: true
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

> Una fila por tarea de los 19 planes (01 a 18, con 17b). Los de integración se escriben y corren en CI.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 226-01-T1 | 01 | 1 | D-04, D-11 | — | meses completos día a día, sin adelantar el escalón | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/tenure-milestones.test.ts` | ✅ (se extiende) | ⬜ pending |
| 226-01-T2 | 01 | 1 | D-01..D-07, D-09..D-11, D-16, D-17, D-20, D-21 | T-226-01..03 | solo el escalón actual o un podio propio es compartible; lista ordenada de avisos pendientes sin lo presentado NI lo compartido; el día del estreno cuenta como ya ganado; `withoutSharing` para menores | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-achievement-rules.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-02-T1 | 02 | 2 | D-08 | T-226-04 | 0387 libre en origin/master, origin/staging y worktrees; si no, se frena | comando | `git fetch + git ls-tree (ver plan)` | — | ⬜ pending |
| 226-02-T2 | 02 | 2 | D-08 | T-226-05, T-226-06 | tabla con tenant_id, UNIQUE por período y alumno, FK con CASCADE al alumno | unit de migración (CI corre la de integración) | `test/migrations/0387-olimpo-podiums.test.ts (CI) + greps del SQL sin `;` en comentarios` | ❌ lo crea la tarea | ⬜ pending |
| 226-02-T3 | 02 | 2 | D-08 | T-226-07 | seis lugares de tenancy + strict en el mismo commit | unit + tenancy | `cd el-templo-api && timeout 300 pnpm lint:tenant + test/db/tenant-tables.test.ts, 0192-0195, 0196 (CI)` | ✅ (se editan) | ⬜ pending |
| 226-03-T1 | 03 | 3 | D-07, D-08, D-21 | T-226-08, T-226-09 | podio = Aura sumada con desempate del Olimpo; período guardable solo si cierra después del estreno; `periodEndOf` en el store liviano | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/olimpo-podium-rules.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-03-T2 | 03 | 3 | D-07, D-08 | T-226-10..12, T-226-38 | fecha de estreno con un solo escritor (el tick), cierre idempotente, sin job nuevo; `readUserPodiums` en `olimpo-podium-store.ts`; dependencias por defecto perezosas; `olimpo-podiums.ts` solo lo importa el cron; gate transitivo de importaciones | unit (tdd) + fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/olimpo-podium-close.test.ts test/unit/share-achievement-imports.test.ts + pnpm lint:tenant` | ❌ lo crea la tarea | ⬜ pending |
| 226-04-T1 | 04 | 4 | D-07, D-08 | T-226-08, T-226-09, T-226-11, T-226-13 | coincide con getBoard; sin recibida; privacidad; segundo gimnasio; Promise.all idempotente | integración (CI) | `test/aura/olimpo-podium-close.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 226-05-T1 | 05 | 5 | D-04..D-07, D-10, D-11, D-20, D-21 | T-226-14 | armado con lectores falsos; zona de la sede; menor marcado sin cortar; antigüedad con el día del estreno inclusive | unit (tdd, rojo) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-achievement-summary-load.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-05-T2 | 05 | 5 | D-04..D-07, D-10, D-11, D-21 | T-226-11, T-226-15, T-226-38 | tenantWhere en cada tabla; el cargador no escribe; `<=` estreno inclusive; podios desde el store liviano; gate transitivo de importaciones | unit + fuente + lint | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-achievement-summary-load.test.ts test/unit/share-achievement-imports.test.ts + pnpm lint:tenant` | ✅ (de T1) | ⬜ pending |
| 226-06-T1 | 06 | 6 | D-01, D-09, D-14, D-20 | T-226-14, T-226-16, T-226-17 | sin parámetros; respuesta declarada sin ids ni nombres; tope 60/min; manifiesto 658; menores por `withoutSharing` | lint + tipos | `pnpm lint:tenant + check.sh api (iso-01 en CI)` | ✅ (se editan) | ⬜ pending |
| 226-06-T2 | 06 | 6 | D-01, D-09, D-10, D-20, D-21 | T-226-11, T-226-14 | menor con canShare false, `shareRef: null` e `isNew: false`; estreno de hoy no es nuevo; equipo sin datos; segundo gimnasio | integración (CI) | `test/share/achievements.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 226-07-T1 | 07 | 7 | D-16..D-19 | T-226-01, T-226-18, T-226-38 | achievement registrado; ref mal formado sin tocar la base; +2 y la invitación en null; gate transitivo de importaciones; `share-year-splash` y `share-splash-providers` en verde local sin cambios | unit (tdd) + fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-piece-kinds.test.ts test/unit/share-splash-providers.test.ts test/unit/share-year-splash.test.ts test/unit/share-achievement-imports.test.ts` | ✅ (se edita) | ⬜ pending |
| 226-07-T2 | 07 | 7 | D-16..D-20 | T-226-01, T-226-18..20, T-226-14 | escalón viejo 400; podio ajeno 400; doble toque un solo +2; menor rechazado | integración (CI) | `test/share/achievement-events.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 226-08-T1 | 08 | 8 | D-20, D-21 | T-226-14, T-226-15, T-226-38 | sin fecha de estreno no avisa ni escribe; toma [0] de la lista ordenada; lo compartido no avisa; gate transitivo de importaciones | unit (tdd) + fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-achievement-splash.test.ts test/unit/share-achievement-imports.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-08-T2 | 08 | 8 | D-20, D-21 | T-226-21 | nada por lo ganado hasta el día del estreno inclusive; presentado no vuelve; compartido desde «Mis hazañas» no avisa; año primero | integración (CI) | `test/share/achievement-splash.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 226-09-T1 | 09 | 9 | D-01, D-02 | T-226-23 | espejo de familias y escalones contra el archivo de la API | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/achievement-types.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-09-T2 | 09 | 9 | D-22, D-23, D-25 | T-226-22 | SVG sin texto, tamaño validado, sin oro, reloj de arena | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/achievement-coin.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-10-T1 | 10 | 10 | D-02..D-07, D-11, D-15, D-18, D-24 | T-226-25 | textos del sketch; +N del servidor; sin palabras prohibidas | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/achievement-copy.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-10-T2 | 10 | 10 | D-14 | T-226-24 | reset al cerrar sesión; respuesta tardía descartada | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/stores/__tests__/achievements-store.test.ts src/modules/share/__tests__/achievement-api.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-11-T1 | 11 | 11 | D-09, D-16, D-17, D-20, D-22, D-23 | T-226-22, T-226-14 | moneda como imagen, sin v-html; Compartir solo con canShare | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/mis-hazanas-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-11-T2 | 11 | 11 | D-14, D-15, D-16, D-20 | T-226-26, T-226-01 | ?hazana= validado; comparte solo el shareRef del servidor | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/mis-hazanas-source.test.ts` | ✅ (de T1) | ⬜ pending |
| 226-12-T1 | 12 | 12 | D-01, D-02, D-09, D-12..D-14 | T-226-22, T-226-24 | barra sin sello; tests de fuente del encabezado intactos | fuente + unit | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/components/__tests__/mi-templo-medals-source.test.ts src/utils/__tests__/mi-templo-header.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-12-T2 | 12 | 12 | D-13 | — | sin código muerto del sello | unit (suite de utils y components) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/utils/__tests__ src/components/__tests__` | ✅ | ⬜ pending |
| 226-13-T1 | 13 | 13 | D-16, D-17, D-24, D-25 | T-226-28 | tarjeta de hazaña; golden del año intacto | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/piece-copy.test.ts src/modules/share/__tests__/year-layout-golden.test.ts` | ✅ (se edita) | ⬜ pending |
| 226-13-T2 | 13 | 13 | D-22, D-23 | T-226-22, T-226-28 | geometría de la S3; sin foto; otras piezas intactas | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__` | ❌ piece-card-layout-achievement.test.ts | ⬜ pending |
| 226-14-T1 | 14 | 14 | D-16, D-17, D-23 | T-226-29, T-226-30 | imagen entera o rechazo; log sin el SVG ni el contenido | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__` | ❌ compose-piece-card-achievement.test.ts | ⬜ pending |
| 226-14-T2 | 14 | 14 | D-16, D-18 | — | sin chips de foto en la hazaña; +N del contexto | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/share-page-achievement-source.test.ts src/modules/share/__tests__/share-page-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-15-T1 | 15 | 15 | D-20, D-21 | T-226-14, T-226-31 | null para menores y para refs que no son el escalón actual | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/achievement-notice.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-15-T2 | 15 | 15 | D-18, D-21 | T-226-22 | aviso por props sin estado global; share-splash-source intacto | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/hazana-splash-source.test.ts src/modules/share/__tests__/share-splash-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-16-T1 | 16 | 16 | D-22..D-25 | T-226-33 | datos de mentira; candados de las demos intactos | unit + fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/demo-piece.test.ts src/modules/share/__tests__/demo-piece-source.test.ts` | ✅ (se edita) | ⬜ pending |
| 226-16-T2 | 16 | 16 | D-01, D-09, D-12, D-14, D-21 | T-226-32 | ruta solo en DEV, sin sesión, nadie más la alcanza | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/demo-hazanas-source.test.ts test/router-guard.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 226-17-T1 | 17 | 17 | todas | — | suite local completa en verde (sin integración) | suite | `vitest unit API + vitest app + check.sh api/app + pnpm lint:tenant` | ✅ | ⬜ pending |
| 226-17-T2 | 17 | 17 | D-12, D-14, D-21..D-25 | T-226-33, T-226-34 | 25 capturas; semana, invitación y año sin moverse | capturas (Chrome) | `timeout 540 node .docs/tools/capturas-226.cjs --only=<tanda>` | ❌ lo crea la tarea | ⬜ pending |
| 226-17b-T1 | 17b | 18 | D-01, D-09, D-12..D-15, D-20..D-25 | T-226-28, T-226-14 | revisión una por una; ajustes con test | visual + unit | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__ src/components/__tests__` | ✅ | ⬜ pending |
| 226-18-T1 | 18 | 19 | D-01..D-25 | T-226-36 | cada decisión y criterio con evidencia citada | greps del documento | `grep D-01..D-25 y criterio 1..3 en 226-VERIFICATION.md` | ❌ lo crea la tarea | ⬜ pending |
| 226-18-T2 | 18 | 19 | D-01..D-25 | T-226-35, T-226-37 | preguntas en llano (incluidas «ganado después del estreno» con el día del estreno y la fecha de estreno como el «hoy» más temprano entre sedes; +2 del servidor; moneda como imagen); código sin tocar | greps del documento | `grep en 226-UAT.md + git status limpio en el código` | ❌ lo crea la tarea | ⬜ pending |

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

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (cada plan crea sus tests antes del código)
- [x] No watch-mode flags
- [x] Feedback latency < 300s por comando (capturas: 540 s por tanda, plan 17)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
