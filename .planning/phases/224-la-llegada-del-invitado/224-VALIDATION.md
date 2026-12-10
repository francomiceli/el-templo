---
phase: 224
slug: la-llegada-del-invitado
status: draft
nyquist_compliant: false
wave_0_complete: false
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
| **Framework admin** | Sin runner |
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

Ver "Phase Requirements → Test Map" en `224-RESEARCH.md`. El planner copia acá el mapa por tarea al cerrar los planes.

---

## Wave 0 Requirements

Lista de archivos de test a crear: sección "Wave 0 Gaps" de `224-RESEARCH.md`. No hay framework que instalar.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Vista previa del link en WhatsApp | D-05 | Depende del robot de WhatsApp y de la app publicada | `224-UAT.md` |
| El link abre la app en Android y iPhone | D-06 | Necesita la huella de Play, el perfil de Apple y un build de tiendas | `224-UAT.md` y checklist de Franco |
| Flujo completo del invitado en un teléfono | D-01 a D-04, D-11, D-12 | Navegador real y app instalada | `224-UAT.md` |

---

## Validation Sign-Off

- [ ] Todas las tareas tienen verificación automática o dependen de Wave 0
- [ ] No hay 3 tareas seguidas sin verificación automática
- [ ] Wave 0 cubre todas las referencias faltantes
- [ ] Sin flags de modo watch
- [ ] `nyquist_compliant: true` en el frontmatter

**Approval:** pending
