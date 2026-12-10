---
phase: 223
slug: la-funci-n-de-compartir-y-sus-piezas-por-canal
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-09
---

# Phase 223 — Validation Strategy

> Contrato de validación de la fase: qué se comprueba después de cada tarea, con qué comando y qué queda para
> probar a mano. Sale de la sección "Validation Architecture" de `223-RESEARCH.md` y de los 17 planes.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework API** | Vitest contra MySQL real (`eltemplo_test`), con `test/helpers.ts` (`createTestApp`, `getAuthToken`, `cleanAllTestData`). Los tests de integración corren SOLO en CI |
| **Framework app** | Vitest 4 en `environment: 'node'` (`el-templo-app/vitest.config.ts`). No corre en CI: se corre en local, de a un archivo |
| **Framework admin** | Sin runner (`el-templo-admin` no tiene `vitest` y no se instala) |
| **Config file** | `el-templo-api/vitest.config.*`, `el-templo-app/vitest.config.ts` |
| **Quick run (typecheck)** | `bash /tmp/claude-1000/-home-franco-projects-el-templo/038769db-f742-4197-8856-8ca1f0de7e71/scratchpad/check.sh <api\|app\|admin>` — criterio: "nuevos 0" respecto de la base |
| **Quick run (app)** | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo de test nuevo o tocado>` (en primer plano, solo si `vitest` ya está en `node_modules`) |
| **Quick run (API, sin base)** | `cd el-templo-api && pnpm typecheck:tests && pnpm lint:tenant` |
| **Lint** | `node_modules/.bin/eslint -c ./eslint.config.js <archivos tocados>` en app y admin |
| **Full suite command** | CI: typecheck de la API, `lint:tenant` y tests de integración (4 shards). Lo informa Franco: no se consulta GitHub |
| **Estimated runtime** | `check.sh` de un paquete: 1 a 2 minutos. Un archivo de test de la app: menos de 30 segundos |

Notas:
- La base de typecheck de la API tiene 5 errores ajenos a la fase (módulos `@fastify/rate-limit` y `sharp` que
  faltan en `node_modules`). No se arreglan instalando nada. Por eso el criterio es "nuevos 0" y no "0 errores".
- Prohibido instalar o actualizar dependencias para validar. Prohibido correr tests en segundo plano o en modo
  watch.

---

## Sampling Rate

- **After every task commit:** `check.sh` del paquete tocado ("nuevos 0") + lint de los archivos tocados + el
  archivo de test nuevo o tocado, si es de la app. En la API: además `pnpm typecheck:tests` y, si la tarea toca
  consultas, `pnpm lint:tenant`.
- **After every plan:** el orquestador corre `check.sh api app admin` y revisa que el worktree quede limpio.
- **Before `/gsd:verify-work`:** CI verde en la API (lo informa Franco) y la hoja de prueba `223-UAT.md` hecha en
  un iPhone y un Android reales.
- **Max feedback latency:** 120 segundos por tarea.

---

## Per-Task Verification Map

Estado inicial de todas las filas: pendiente. "Archivo de test" dice si el test ya existe o si lo crea la misma
tarea (no hay Wave 0 separada).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | Archivo de test | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-----------------|--------|
| 223-01-01 | 01 | 1 | SC-2, D-28 | T-223-03, T-223-04 | La migración no trae datos ni `;` en comentarios | migración (CI) + estático | `check.sh api` + `pnpm typecheck:tests` + grep de `;` en comentarios | `test/migrations/0382-referral-code-names.test.ts` (lo crea la tarea) | deshecho (D-07 de la 224) |
| 223-01-02 | 01 | 1 | D-26 | T-223-01 | El código solo lleva `[A-Z0-9-]` | unit API (CI) | `check.sh api` + `pnpm typecheck:tests` | `test/unit/referral-name-code.test.ts` (lo crea la tarea) | deshecho (D-07 de la 224) |
| 223-02-01 | 02 | 2 | D-26, D-28 | T-223-06, T-223-07, T-223-08 | Menores en formato viejo, sin colisiones, aislado por gimnasio | estático | `check.sh api` + `pnpm lint:tenant` | cubierto por 223-02-03 | deshecho (D-07 de la 224) |
| 223-02-02 | 02 | 2 | D-26 | T-223-05 | Un partner no captura el código de un alumno | estático | `check.sh api` + `pnpm lint:tenant` | cubierto por 223-02-03 | deshecho (D-07 de la 224) |
| 223-02-03 | 02 | 2 | D-26, D-27, D-28 | T-223-05 a T-223-08 | Alias resuelve, gana el vigente, D-27 intacta, formato viejo no toma alias ajeno | integración API (CI) | `pnpm typecheck:tests` | `test/referrals/code-names.test.ts` (lo crea la tarea), `test/referral-partners/code-resolver.test.ts` (se amplía) | deshecho (D-07 de la 224) |
| 223-03-01 | 03 | 1 | SC-4 | T-223-04b, T-223-11 | Fila única por alumno y pieza | migración (CI) + estático | `check.sh api` + `pnpm typecheck:tests` + greps del SQL | `test/migrations/0383-share-pieces.test.ts` (lo crea la tarea) | pendiente |
| 223-03-02 | 03 | 1 | SC-4 | T-223-12 | Tabla strict por gimnasio | tenancy (CI) + estático | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `tenant-tables`, `0192-0195`, `0196` (se actualizan los conteos) | pendiente |
| 223-03b-01 | 03b | 2 | D-22, D-23 | T-223-10b, T-223-10c | Montos solo en el servidor | unit API (CI) | `check.sh api` + `pnpm typecheck:tests` | `test/unit/aura-movement-labels.test.ts` (se amplía) | pendiente |
| 223-03b-02 | 03b | 2 | D-22 | T-223-10 | Un tipo sin validador no existe | unit API (CI) | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `test/unit/share-piece-kinds.test.ts` (lo crea la tarea) | pendiente |
| 223-04-01 | 04 | 1 | D-16 | T-223-14 | La cuenta solo admite `[A-Za-z0-9._]{1,30}` | unit API (CI) + migración (CI) | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `test/unit/share-instagram-handle.test.ts`, `test/migrations/0384-*.test.ts` (los crea la tarea) | pendiente |
| 223-04-02 | 04 | 1 | D-16 | T-223-15, T-223-16 | Solo dueño o admin, y solo sedes de su gimnasio | integración API (CI) | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `test/share/instagram-admin.test.ts` (lo crea la tarea), manifiesto de rutas (se actualiza) | pendiente |
| 223-05-01 | 05 | 2 | D-16 | T-223-18 | Validación en el cliente, repetida en el servidor | estático | eslint + `check.sh admin` | sin runner en el admin | pendiente |
| 223-05-02 | 05 | 2 | D-16 | T-223-19, T-223-20 | El 403 del servidor se muestra y no se guarda nada | estático | eslint + `check.sh admin` | sin runner en el admin (ver verificación manual) | pendiente |
| 223-06-01 | 06 | 3 | SC-4, D-22, D-31 | T-223-21, T-223-22, T-223-24 | Guardas antes de escribir, Aura una vez | unit API (CI) + estático | `check.sh api` + `pnpm lint:tenant` | `test/unit/share-url.test.ts` (lo crea la tarea) | pendiente |
| 223-06-02 | 06 | 3 | SC-4 | T-223-23, T-223-25, T-223-26 | Sin ids de persona en la entrada, tope de frecuencia | estático | `check.sh api` + `pnpm lint:tenant` | manifiesto de rutas (se actualiza) | pendiente |
| 223-06-03 | 06 | 3 | SC-4, SC-5, D-20 a D-23 | T-223-21 a T-223-26 | Menor 403, anti-farmeo 400, dos toques un asiento | integración API (CI) | `pnpm typecheck:tests` | `test/share/context.test.ts`, `test/share/events.test.ts`, `test/share/_helpers.ts` (los crea la tarea) | pendiente |
| 223-07-01 | 07 | 4 | D-09 | T-223-29, T-223-30 | Un proveedor que falla no tumba la cola | unit API (CI) | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `test/unit/share-splash-providers.test.ts` (lo crea la tarea) | pendiente |
| 223-07-02 | 07 | 4 | D-09, D-10 | T-223-28, T-223-32 | Una app vieja nunca recibe la variante nueva | integración API (CI) | `check.sh api` + `pnpm typecheck:tests` + `pnpm lint:tenant` | `test/share/splash-prompt.test.ts` (lo crea la tarea) | pendiente |
| 223-08-01 | 08 | 1 | D-14, D-15 | T-223-33, T-223-36 | Sin nombre, sin foto y sin links en la imagen | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/share-copy.test.ts` | lo crea la tarea | pendiente |
| 223-08-02 | 08 | 1 | D-34, D-36 | T-223-35 | El reparto de texto no entra en bucle | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/piece-layout.test.ts` | lo crea la tarea | pendiente |
| 223-09-01 | 09 | 2 | SC-1 | — | N/A | unit app (local) | eslint + `check.sh app` + `vitest run src/utils/__tests__/canvas-compose.test.ts` | lo crea la tarea | pendiente |
| 223-09-02 | 09 | 2 | D-34, D-36 | T-223-40 | Sin medición del DOM visible | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/figure-canvas.test.ts` | lo crea la tarea | pendiente |
| 223-09-03 | 09 | 2 | SC-1, D-13 | T-223-37, T-223-38, T-223-39 | La foto no toca la red | test de fuente app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/compose-piece-source.test.ts` | lo crea la tarea | pendiente |
| 223-10-01 | 10 | 1 | D-29 | — | N/A | unit app (local) | eslint + `check.sh app` + `vitest run src/utils/__tests__/share-canceled.test.ts` | lo crea la tarea | pendiente |
| 223-10-02 | 10 | 1 | SC-3, D-29, D-32 | T-223-42, T-223-43, T-223-44, T-223-44b | Sin entrada directa a apps, y nadie pierde el link | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/send-image.test.ts` | lo crea la tarea | pendiente |
| 223-11-01 | 11 | 4 | D-12, D-13 | T-223-45, T-223-46, T-223-47 | La foto no se sube ni se guarda | test de fuente app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/share-photo-source.test.ts` | lo crea la tarea | pendiente |
| 223-11-02 | 11 | 4 | D-14, SC-4 | T-223-48, T-223-49 | Sin pieza para quien no puede compartir | unit app (local) | eslint + `check.sh app` + `vitest run` de `piece-spec.test.ts` y `share-piece-store.test.ts` | los crea la tarea | pendiente |
| 223-12-01 | 12 | 5 | D-24, D-31 | T-223-53 | El evento sale antes de abrir el menú | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/share-flow.test.ts` | lo crea la tarea | pendiente |
| 223-12-02 | 12 | 5 | SC-1 a SC-4, D-35 | T-223-50, T-223-51, T-223-52, T-223-54 | Un solo botón, sin medir el DOM | test de fuente app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/share-page-source.test.ts` | lo crea la tarea | pendiente |
| 223-13-01 | 13 | 6 | D-08, D-20 | T-223-55, T-223-56, T-223-56b, T-223-58 | Menores y fallas caen al link de texto. Nadie pierde lo de hoy | unit + fuente app (local) | eslint + `check.sh app` + `vitest run` de `invitation-view.test.ts`, `build-invite-piece.test.ts` y `mis-invitados-source.test.ts` | los crea o amplía la tarea | pendiente |
| 223-13-02 | 13 | 6 | SC-1 | T-223-57 | La página de ejemplo no llega a producción | estático | eslint + `check.sh app` + grep de `import.meta.env.DEV` | sin test propio | pendiente |
| 223-14-01 | 14 | 6 | D-09 | T-223-59 | Un pop-up sin aviso no rompe el arranque | unit app (local) | eslint + `check.sh app` + `vitest run src/stores/__tests__/avisos-store.test.ts` | existe (se amplía) | pendiente |
| 223-14-02 | 14 | 6 | D-09, D-10 | T-223-60, T-223-61, T-223-62 | Una pieza que falla no traba los pop-ups | test de fuente app (local) | eslint + `check.sh app` + `vitest run` de `main-layout-source.test.ts` y `share-splash-source.test.ts` | existe uno (se amplía) y el otro lo crea la tarea | pendiente |
| 223-15-01 | 15 | 7 | SC-1 a SC-5 | T-223-64, T-223-65, T-223-66 | Nada fijo en el código, una sola salida de imagen | estático | `check.sh api app admin` + `pnpm typecheck:tests` + `pnpm lint:tenant` + greps | sin test propio | pendiente |
| 223-15-02 | 15 | 7 | SC-3 | T-223-67 | N/A | documento | greps sobre `223-UAT.md` | sin test propio | pendiente |
| 223-16-01 | 16 | 8 | SC-3 | T-223-SC, T-223-71 | Nada se instala sin el OK de Franco | checkpoint humano | grep de `package.json` (sin el plugin) | sin test propio | pendiente |
| 223-16-02 | 16 | 8 | SC-3 | T-223-SC | Versión exacta y lockfiles revisados | estático | greps de `package.json` y lockfiles + `check.sh app` | sin test propio | pendiente |
| 223-16-03 | 16 | 8 | SC-3, D-29 | T-223-68, T-223-69, T-223-70 | Archivo solo en la caché de la app, con respaldo si el plugin falta | unit app (local) | eslint + `check.sh app` + `vitest run src/modules/share/__tests__/send-image.test.ts` | existe (se amplía) | pendiente |

---

## Wave 0 Requirements

No hay Wave 0 separada: "Existing infrastructure covers all phase requirements". Cada archivo de test que la
investigación marcó como faltante nace en la misma tarea que el código que prueba:

- `el-templo-api/test/share/` (carpeta nueva): `_helpers.ts`, `context.test.ts`, `events.test.ts` (plan 06),
  `instagram-admin.test.ts` (plan 04) y `splash-prompt.test.ts` (plan 07).
- `el-templo-api/test/referrals/code-names.test.ts` (plan 02) y los tests de migración 0382, 0383 y 0384 (planes
  01, 03 y 04).
- `el-templo-app/src/modules/share/__tests__/*.test.ts` (planes 08 a 14), puros o de fuente.
- Ningún framework nuevo que instalar.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Cómo se ve la pieza armada (con foto y sin foto, con rutas y sin rutas) | SC-1, D-34, D-36 | El canvas no corre en node | `223-UAT.md`, secciones C y H |
| El menú del teléfono se abre con la imagen y el texto en iPhone | SC-3, D-29 | El menú es nativo | `223-UAT.md`, sección D |
| Qué recibe Instagram y qué recibe WhatsApp desde el menú (supuestos A1 a A3) | SC-3, D-32 | Depende de cada app de terceros | `223-UAT.md`, sección D |
| En Android sin el plugin, el menú se abre con el texto y el link (sin la imagen) | SC-3, regla "nadie pierde lo de hoy" | El menú es nativo | `223-UAT.md`, sección E |
| En Android con el plugin, el menú se abre con la imagen | SC-3 | Necesita un build nuevo instalado | `223-UAT.md`, sección E (después del plan 16) |
| El bloque "Instagram de cada sede" del admin carga y guarda | D-16 | El admin no tiene runner de tests | `223-UAT.md`, sección A |
| Foto de cámara y de galería | D-12, D-33 | Cámara y permisos son nativos | `223-UAT.md`, sección C |
| El splash de una pieza lista y el Aura +2 por compartir | D-09, D-22 | En la 223 no hay ninguna pieza real que los dispare | Cubiertos por tests automáticos. A mano, en las fases 225 a 227 |
| Tests de integración de la API en verde | todos los de la API | Necesitan MySQL: corren en CI | Franco informa el resultado de CI |

---

## Validation Sign-Off

- [x] Todas las tareas tienen `<automated>` en su `<verify>`
- [x] Continuidad de muestreo: no hay 3 tareas seguidas sin verificación automática
- [x] No hay referencias MISSING: cada test nace en la tarea de su código
- [x] Sin modo watch y sin procesos en segundo plano
- [x] Latencia de feedback menor a 120 s por tarea
- [x] `nyquist_compliant: true` en el frontmatter

**Approval:** pending
