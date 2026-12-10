---
phase: 224
slug: la-llegada-del-invitado
status: planned
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-10
---

# Phase 224 — Validation Strategy

> Contrato de validación de la fase: qué se comprueba después de cada tarea, con qué comando y qué queda para
> probar a mano. Sale de la sección "Validation Architecture" de `224-RESEARCH.md`. El mapa por tarea lo completa
> el planner al escribir los planes.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework API** | Vitest contra MySQL real (`eltemplo_test`), con `test/helpers.ts`. Los tests de integración corren SOLO en CI: se escriben y no se corren en local |
| **Unit API** | `el-templo-api/vitest.config.unit.ts` (`test/unit/**/*.test.ts`), corre en local sin base |
| **Framework app** | Vitest 4 en `environment: 'node'`. No corre en CI: se corre en local, de a un archivo |
| **Framework admin** | Sin runner propio (no se instala). Los tests puros del admin (imports relativos) se corren con el vitest de la app: `cd el-templo-admin && timeout 120 ../el-templo-app/node_modules/.bin/vitest run --root . --dir src/utils/__tests__ <nombre>` (probado en la planificación con `aura-format`) |
| **Quick run (typecheck)** | `bash /home/franco/projects/et-compartir-logros/.docs/tools/check.sh <api\|app\|admin>` — criterio: termina en `nuevos 0`. Bases del 2026-12-10: api 5, app 21, admin 43 errores previos y ajenos |
| **Quick run (API unit)** | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/<archivo>.test.ts` |
| **Quick run (app)** | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` (primer plano, nunca en segundo plano ni watch) |
| **Tenancy** | `cd el-templo-api && timeout 300 pnpm lint:tenant` (sin entradas nuevas en la allowlist) |
| **Lint** | App y admin: `node_modules/.bin/eslint -c ./eslint.config.js <archivos>`. API: `node_modules/.bin/prettier --check <archivos>` |
| **Full suite command** | CI. Lo informa Franco: no se consulta GitHub |
| **Estimated runtime** | `check.sh` de un paquete: 1 a 2 minutos. Un archivo de test: menos de 30 segundos |

Reglas de los ejecutores: `/home/franco/projects/et-compartir-logros/.docs/tools/reglas-ejecutor-224.md`.

---

## Sampling Rate

- **Después de cada commit de tarea:** `check.sh` del paquete tocado (`nuevos 0`), el test nuevo o tocado si corre en local, `lint:tenant` si toca rutas, jobs o tablas, y lint de lo tocado.
- **Después de cada plan:** el orquestador corre `check.sh` de api, app y admin y revisa que el worktree quede limpio.
- **Cierre de fase:** CI verde en la API (lo informa Franco) y `224-UAT.md` en teléfono real.
- **Latencia máxima:** 2 minutos.

---

## Per-Task Verification Map

API = `cd el-templo-api`; APP = `cd el-templo-app`; ADM = `cd el-templo-admin`; `check X` = `bash .docs/tools/check.sh X` en `nuevos 0`. "CI" = test escrito en la tarea, corre solo en CI.

| Task ID | Plan | Wave | Cubre | Tipo de test | Comando automático | Estado |
|---------|------|------|-------|--------------|--------------------|--------|
| 224-01-01 | 01 | 1 | D-07, D-08, D-09 | guardias git/grep | `git diff 7371b1a45 HEAD` vacío en los 8 archivos; 5 archivos ausentes; grep `referralCodeLegacy`/`name-code`/0382 vacío; `check api`; `lint:tenant` | ⬜ pending |
| 224-01-02 | 01 | 1 | D-07 | grep de docs | grep de las notas en 223-UAT/VERIFICATION/VALIDATION/CONTEXT y MILESTONE | ⬜ pending |
| 224-02-01 | 02 | 2 | D-07, D-08 | unit API | API `vitest run -c vitest.config.unit.ts test/unit/referral-suffix.test.ts`; grep sin `Math.random` en service | ⬜ pending |
| 224-02-02 | 02 | 2 | SC-3 | unit API | API `vitest … test/unit/marketing-channel.test.ts` | ⬜ pending |
| 224-02-03 | 02 | 2 | D-08 | unit API + app | API `vitest … test/unit/share-url.test.ts`; APP `vitest run src/modules/share`; `check app` | ⬜ pending |
| 224-03-01 | 03 | 3 | SC-3, SC-4, D-11, D-15 | migración + tenancy (CI) + tipos | `check api`; `lint:tenant`; grep de conteos 148/153/148; tsconfig acotado de tests | ⬜ pending |
| 224-03-02 | 03 | 3 | D-03 | migración (CI) + tipos | `check api`; grep `piece_kind` en 0386 y schema | ⬜ pending |
| 224-04-01 | 04 | 4 | D-01, D-02, D-03, D-15 | unit API | API `vitest … test/unit/public-invitation-rules.test.ts` | ⬜ pending |
| 224-04-02 | 04 | 4 | D-01, D-02, D-11, D-15, SC-1 | tipos (integración en 05) | `check api`; `lint:tenant` | ⬜ pending |
| 224-05-01 | 05 | 5 | SC-1, SC-3, D-01, D-02, D-15 | tipos + manifiesto | `check api`; `lint:tenant`; grep `ENTRADAS_BASELINE = 654` | ⬜ pending |
| 224-05-02 | 05 | 5 | SC-1, SC-3, SC-4 | integración (CI) | grep cantidad de `it(` en `public-invitation.test.ts` (≥11) e `invitation-opens.test.ts` (≥8); prettier | ⬜ pending |
| 224-06-01 | 06 | 6 | D-03, D-11 | tipos | `check api`; grep `pieceKind` en schema/route/service | ⬜ pending |
| 224-06-02 | 06 | 6 | SC-3, SC-4 | integración (CI) | grep de casos nuevos en `activate.test.ts` y `member-routes.test.ts`; prettier | ⬜ pending |
| 224-07-01 | 07 | 7 | D-10, D-11, D-14, SC-4 | tipos + manifiesto | `check api`; `lint:tenant`; grep `ENTRADAS_BASELINE = 655` | ⬜ pending |
| 224-07-02 | 07 | 7 | SC-4 | integración + ISO-03 (CI) | grep ≥10 `it(` en `fallback.test.ts`; `CASOS_BASELINE = 67`; prettier | ⬜ pending |
| 224-08-01 | 08 | 8 | D-13, D-10 | unit API + manifiesto | API `vitest … test/unit/referral-code-search.test.ts`; `check api`; `lint:tenant`; `member-search.ts` sin diff; `ENTRADAS_BASELINE = 656` | ⬜ pending |
| 224-08-02 | 08 | 8 | D-13 | integración + ISO-03 (CI) | grep ≥10 `it(` en `code-lookup.test.ts`; `CASOS_BASELINE = 68`; prettier | ⬜ pending |
| 224-09-01 | 09 | 9 | SC-2, D-06 | unit app | APP `vitest run src/utils/__tests__/deep-link-route.test.ts test/deep-links.test.ts`; `check app` | ⬜ pending |
| 224-09-02 | 09 | 9 | SC-2, D-06 | fuente app + script | APP `vitest run src/utils/__tests__/deep-link-files-source.test.ts`; `pnpm check-well-known`; entitlements y assetlinks sin diff | ⬜ pending |
| 224-10-01 | 10 | 10 | D-03, D-15 | unit app | APP `vitest run src/utils/__tests__/invitation-piece.test.ts src/utils/__tests__/invitation-open-mark.test.ts` | ⬜ pending |
| 224-10-02 | 10 | 10 | SC-3, D-03 | unit app | APP `vitest run src/utils/__tests__/pending-invitation.test.ts src/utils/__tests__/invitation-public-api.test.ts` | ⬜ pending |
| 224-11-01 | 11 | 11 | SC-1, D-01, D-02, D-11 | unit app | APP `vitest run src/utils/__tests__/invitation-landing.test.ts`; grep sin "clase"/"no disponible" | ⬜ pending |
| 224-11-02 | 11 | 11 | SC-1, SC-3, D-03, D-04, D-15 | fuente app + tipos `.vue` | APP `vitest run src/utils/__tests__/invitacion-landing-source.test.ts`; `check app` | ⬜ pending |
| 224-12-01 | 12 | 12 | D-04, D-11 | unit app | APP `vitest run src/utils/__tests__/store-links.test.ts src/utils/__tests__/invitation-fallback.test.ts` | ⬜ pending |
| 224-12-02 | 12 | 12 | SC-3, SC-4, D-03, D-04, D-10, D-11, D-14 | fuente app + tipos `.vue` | APP `vitest run src/utils/__tests__/activar-invitacion-source.test.ts`; grep sin "clase"; `check app` | ⬜ pending |
| 224-13-01 | 13 | 13 | D-12 | unit app | APP `vitest run src/utils/__tests__/invitation-code-entry.test.ts` | ⬜ pending |
| 224-13-02 | 13 | 13 | D-12, D-14, D-08 | fuente app + tipos `.vue` | APP `vitest run src/utils/__tests__/invitation-code-entry-source.test.ts` + 3 tests de fuente existentes; `check app` | ⬜ pending |
| 224-14-01 | 14 | 14 | D-05 | archivo binario | `identify og/invitacion-v1.jpg` = JPEG 1200x630 y menos de 300000 bytes (o pendiente anotado si no hay ImageMagick) | ⬜ pending |
| 224-14-02 | 14 | 14 | D-05 | fuente app | APP `vitest run src/utils/__tests__/og-meta-source.test.ts`; grep de los dos textos literales; `check app` | ⬜ pending |
| 224-15-01 | 15 | 15 | D-13 | unit admin (vitest de la app) | ADM `../el-templo-app/node_modules/.bin/vitest run --root . --dir src/utils/__tests__ invitation-code-lookup-view`; `check admin` | ⬜ pending |
| 224-15-02 | 15 | 15 | D-13, D-10 | grep + tipos `.vue` | grep "Buscar código", "Copiar link", hint nuevo; eslint; `check admin` | ⬜ pending |
| 224-16-01 | 16 | 16 | todos | chequeos de cierre | `check api/app/admin`; `lint:tenant`; migraciones 0385/0386 sin 0382; `ENTRADAS_BASELINE = 656`; `CASOS_BASELINE = 68` | ⬜ pending |
| 224-16-02 | 16 | 16 | SC-1..SC-5, D-01..D-17 | grep de docs | loop que exige los 22 identificadores en `224-VERIFICATION.md` | ⬜ pending |
| 224-16-03 | 16 | 16 | SC-2, SC-5, D-06, D-13, D-16, D-17 | grep de docs | grep en `224-UAT.md` de `IOS_PROVISION_PROFILE_BASE64`, `REQUIRED_PACKAGES`, el SQL, el texto de la vista previa y la línea de base; sin "clase" | ⬜ pending |

*Estado: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Ninguna tarea queda sin comando automático y no hay tres tareas seguidas sin uno. Las tareas que solo escriben tests de integración (CI) se verifican en local por tipos (tsconfig acotado), prettier y cantidad de casos; su ejecución real es la del CI.

---

## Wave 0 Requirements

No hace falta una ola 0 aparte: cada tarea crea su test en el mismo commit que el código (las tareas `tdd="true"` lo escriben primero) y ningún `<verify>` apunta a un test que no exista todavía. No hay framework que instalar (el admin usa el vitest de la app para sus tests puros).

Archivos de test que crea la fase (cubren los "Wave 0 Gaps" de `224-RESEARCH.md`):

- API unit: `test/unit/referral-suffix.test.ts` (02), `test/unit/public-invitation-rules.test.ts` (04), `test/unit/referral-code-search.test.ts` (08); amplía `marketing-channel.test.ts` y `share-url.test.ts` (02).
- API integración y migraciones (CI): `test/migrations/0385-invitation-link-opens-and-fallbacks.test.ts`, `0386-invitations-piece.test.ts` (03), `test/referrals/public-invitation.test.ts`, `test/referrals/invitation-opens.test.ts` (05), `test/invitations/fallback.test.ts` (07), `test/referrals/code-lookup.test.ts` (08); amplía `activate.test.ts`, `member-routes.test.ts` (06), `members/search.test.ts` (08).
- Tenancy (CI): conteos en `tenant-tables.test.ts`, `0192-0195-tenant-columns.test.ts`, `0196-tenant-unique-contracts.test.ts` (03); manifiesto `iso-01-manifiesto.test.ts` 652 → 656 (05, 07, 08); `iso-03-referrals.test.ts` y `CASOS_BASELINE` 66 → 68 (07, 08).
- App: `deep-link-route.test.ts`, `deep-link-files-source.test.ts` (09), `invitation-piece.test.ts`, `invitation-open-mark.test.ts`, `invitation-public-api.test.ts` y ampliación de `pending-invitation.test.ts` (10), `invitation-landing.test.ts`, `invitacion-landing-source.test.ts` (11), `store-links.test.ts`, `invitation-fallback.test.ts`, `activar-invitacion-source.test.ts` (12), `invitation-code-entry.test.ts`, `invitation-code-entry-source.test.ts` (13), `og-meta-source.test.ts` (14).
- Admin: `src/utils/__tests__/invitation-code-lookup-view.test.ts` (15).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Vista previa del link en WhatsApp | D-05 | Depende del robot de WhatsApp y de la app publicada | `224-UAT.md` |
| El link abre la app en Android y iPhone | D-06 | Necesita la huella de Play, el perfil de Apple y un build de tiendas | `224-UAT.md` y checklist de Franco |
| Flujo completo del invitado en un teléfono | D-01 a D-04, D-11, D-12 | Navegador real y app instalada | `224-UAT.md` |
| Buscar código y copiar link en el admin | D-13 | Portapapeles del navegador del staff | `224-UAT.md` |
| Mirar la imagen de la vista previa | D-05 | Criterio visual de Franco | `224-UAT.md` |

---

## Validation Sign-Off

- [x] Todas las tareas tienen verificación automática o dependen de Wave 0
- [x] No hay 3 tareas seguidas sin verificación automática
- [x] Wave 0 cubre todas las referencias faltantes
- [x] Sin flags de modo watch
- [x] `nyquist_compliant: true` en el frontmatter

**Approval:** planner 2026-12-10 (pendiente del checker)
