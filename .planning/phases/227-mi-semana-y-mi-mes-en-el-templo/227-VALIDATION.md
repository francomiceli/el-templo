---
phase: 227
slug: mi-semana-y-mi-mes-en-el-templo
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-11
---

# Phase 227 — Validation Strategy

> Contrato de validación por tarea. Los planes se ejecutan de a uno (ola = plan), en orden.
> Fuente: sección «Validation Architecture» de `227-RESEARCH.md`.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (API unit sin base; API integración contra MySQL `eltemplo_test`, SOLO en CI; app `environment: node`, sin `@vue/test-utils`; el admin NO tiene vitest local) |
| **Config file** | `el-templo-api/vitest.config.unit.ts` (unit), config de integración de la API (CI), `el-templo-app/vitest.config.*` |
| **Quick run command** | API: `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts <archivo>` · App: `cd el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` · Admin: greps + `check.sh admin` + eslint |
| **Full suite command** | Local: `bash .docs/tools/check.sh api\|app\|admin` (`nuevos 0`) + `pnpm lint:tenant` + unit de la API y todos los de la app (plan 20). Integración y tenancy: CI (lo informa Franco) |
| **Estimated runtime** | ~200 segundos local (sin integración); capturas 540 s por tanda (plan 20) |

---

## Sampling Rate

- **Después de cada commit de tarea:** el test nuevo o tocado + `check.sh` del componente + eslint/prettier de lo tocado (+ `pnpm lint:tenant` si toca consultas o rutas; + tipado de tests de integración con `tsconfig.test-check.json` si se escribió uno).
- **Después de cada plan (ola):** el orquestador corre `post-plan-227.sh` (los tres `check.sh`, worktree limpio) y repite `grep -rn "ENTRADAS_BASELINE" el-templo-api/test/tenancy/iso-01-manifiesto.test.ts` (658 → 660 en el plan 03 → 661 en el plan 06).
- **Antes de `/gsd:verify-work`:** plan 22 completo + CI verde de la API.
- **Max feedback latency:** 300 segundos por comando (900 para la suite completa y el tipado de tests).

---

## Per-Task Verification Map

> Una fila por tarea de los 24 planes (01 a 22, con 02b y 14b). Los de integración se escriben y corren en CI.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 227-01-T1 | 01 | 1 | SM-06 (D-13, D-14, D-17) | T-227-01, T-227-02, T-227-03, T-227-05 | cerrado por defecto; solo "1" abre; JSON roto → nadie; invitación exenta; lectura con tenantWhere; hoja liviana en el gate | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-access.test.ts test/unit/share-achievement-imports.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-01-T2 | 01 | 1 | SM-06 (D-16) | T-227-04 | podio anterior al estreno no avisa; estreno forzado pisa; el del tick no pisa | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-achievement-rules.test.ts test/unit/share-launch-reset.test.ts` | ❌/✅ (uno se crea, otro se extiende) | ⬜ pending |
| 227-01-T3 | 01 | 1 | SM-06 (D-16) | T-227-04 | (8b) de achievements y (6), (9) de achievement-splash estrenan el último día del período; (8g) y (13) prueban los dos lados del borde de D-16 | integración (CI) + tipado | `test/share/achievements.test.ts, achievement-splash.test.ts (CI) + tsc -p tsconfig.test-check.json` | ✅ (se editan) | ⬜ pending |
| 227-02-T1 | 02 | 2 | SM-06 (D-13) | — | los 8 archivos de 223-226 abren y restauran el acceso ANTES de que exista el corte | tipado + grep | `grep openShareAccess/restoreShareAccess en los 8 + tsc -p tsconfig.test-check.json` | ❌ fixture nueva | ⬜ pending |
| 227-02-T2 | 02 | 2 | SM-06 (D-13, D-14) | T-227-06, T-227-08 | cortes en context, events, year, achievements y cola de avisos; invitación exenta; error de lectura → sin pieza | unit (existentes) + lint | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-splash-providers.test.ts test/unit/share-year-splash.test.ts test/unit/share-piece-kinds.test.ts + pnpm lint:tenant` | ✅ | ⬜ pending |
| 227-02b-T1 | 02b | 3 | SM-06 (D-13, D-14, D-15) | T-227-03, T-227-06, T-227-07, T-227-02 | cerrado, en la lista, abierto, JSON roto, menor, otro gimnasio, invitación siempre; fechas fijas de 2026 | integración (CI) | `test/share/access.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 227-03-T1 | 03 | 4 | SM-06, SM-07 (D-15, D-16, D-17) | T-227-09, T-227-10, T-227-11, T-227-04, T-227-50 | solo admin/dueño; ids ajenos → 400 sin escribir; estreno escrito ANTES de abrir (unit con orden y falla); zonas con consulta local, sin importar olimpo-push/notifications/prompt-service; manifiesto 660 | unit + lint + grep | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-access.test.ts test/unit/share-access-admin.test.ts test/unit/share-achievement-imports.test.ts + pnpm lint:tenant + grep de imports prohibidos` | ❌ lo crea la tarea | ⬜ pending |
| 227-03-T2 | 03 | 4 | SM-06, SM-07 (D-15, D-16) | T-227-09, T-227-10, T-227-04 | 403 por rol; 400 por ids ajenos; estreno movido solo al encender; apagar no lo toca; abrir + lista en un PUT | integración (CI) | `test/share/admin-access.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 227-04-T1 | 04 | 5 | SM-01, SM-03 (D-01, D-02, D-04) | T-227-15 | última semana y mes cerrados; día 10 sí, 11 no; mínimos 2 y 4; bordes de calendario | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-period-closed-rules.test.ts test/unit/share-period-rules.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-04-T2 | 04 | 5 | SM-02 (D-04, D-09, D-10) | T-227-13, T-227-14 | stopIfSeen corta antes de leer; bajo el mínimo no lee ejercicios; tenantWhere en share_pieces | unit (tdd) + lint | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-period-closed-load.test.ts test/unit/share-period-summary-load.test.ts + pnpm lint:tenant` | ❌ lo crea la tarea | ⬜ pending |
| 227-05-T1 | 05 | 6 | SM-01 (D-01, D-02, D-04) | T-227-16, T-227-18 | solo la última semana/mes con el mínimo; ref mal formado sin tocar la base; `ForTests(` solo en el registro | unit (tdd) + fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-period-piece.test.ts test/unit/share-piece-kinds.test.ts test/unit/share-achievement-imports.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-05-T2 | 05 | 6 | SM-01 (D-01, D-02, D-04, D-13) | T-227-16, T-227-17, T-227-06 | +2 una vez; semana en curso, vieja o con 1 sesión → 400; menor y fuera de prueba → 403 | integración (CI) | `test/share/period-events.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 227-06-T1 | 06 | 7 | SM-02 (D-09, D-10, D-11, D-13) | T-227-19, T-227-20 | schema cerrado; tope 60/min; mes todo el mes siguiente; manifiesto 661 | unit + lint | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-period-view.test.ts + pnpm lint:tenant` | ❌ lo crea la tarea | ⬜ pending |
| 227-06-T2 | 06 | 7 | SM-02 (D-04, D-09, D-11, D-13) | T-227-13, T-227-06 | semana en curso ignorada; sesiones de otro alumno no cuentan; compartida sigue viniendo; menor y fuera de prueba sin datos | integración (CI) | `test/share/period-route.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 227-07-T1 | 07 | 8 | SM-04 (D-05, D-06) | — | hazañas → mes → semana; año solo; sin tope; presentados fuera | unit (tdd) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-splash-order.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-07-T2 | 07 | 8 | SM-03, SM-04 (D-05, D-06) | T-227-21, T-227-08, T-227-06 | `piece === pieces[0]` para apps viejas; proveedor que falla se saltea; fuera de prueba sin tanda | unit + integración (CI) | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-splash-providers.test.ts test/unit/share-piece-content-schema.test.ts + test/share/splash-prompt.test.ts (CI)` | ✅ (se editan) | ⬜ pending |
| 227-08-T1 | 08 | 9 | SM-03 (D-01, D-02, D-04, D-16) | T-227-19, T-227-18 | día 11 sin lecturas; stopIfSeen; proveedores solo cargados por la cola | unit + fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/share-period-splash.test.ts test/unit/share-achievement-imports.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-08-T2 | 08 | 9 | SM-03 (D-01, D-02, D-04, D-06, D-16) | T-227-23 | presentado o compartido no salta; mes según el día de CI; hazaña antes que semana; `adult()` de `achievement-splash` con semana y mes ya vistos; semanas sembradas sin «hoy/ayer» | integración (CI) | `test/share/period-splash.test.ts (CI, no local)` | ❌ lo crea la tarea | ⬜ pending |
| 227-09-T1 | 09 | 10 | SM-10 (D-18) | T-227-24, T-227-13 | 299 s no, 300 s sí; TODAS las duraciones de `stretch-complete` (también las de 4 min con Aura) derivadas de `STRETCH_AURA_MIN_SECONDS`; tope del mes por alumno y por mes | tipado + integración (CI) | `check.sh api + pnpm lint:tenant + test/sessions/stretch-complete.test.ts, stretch-today.test.ts (CI)` | ✅ (se editan) | ⬜ pending |
| 227-09-T2 | 09 | 10 | SM-10 (D-18) | T-227-25 | «Con 5 minutos»; con tope sin promesa ni confirmación; el 10 viene del servidor | unit + fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/training/utils/__tests__/stretchSession.test.ts src/modules/training/pages/__tests__/stretch-player-aura-source.test.ts` | ❌/✅ | ⬜ pending |
| 227-10-T1 | 10 | 11 | SM-09 (D-03) | T-227-26, T-227-27, T-227-28 | sin cron del sábado; plantilla y ruta quedan; el archivo sigue por gimnasio | unit de fuente | `cd el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts test/unit/notification-cron-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-10-T2 | 10 | 11 | SM-09 (D-03) | — | ningún texto promete el resumen semanal | unit + fuente + greps (admin) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/utils/__tests__/notification-categories.test.ts src/modules/progression/components/__tests__/permission-banner-source.test.ts + check.sh admin` | ❌/✅ | ⬜ pending |
| 227-11-T1 | 11 | 12 | SM-04 (D-01, D-02, D-05, D-08) | T-227-29 | umbral 40 px, freno 1/3, vuelta al siguiente / mismo / no reaparece; textos del período | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/splash-batch.test.ts src/modules/share/__tests__/period-notice.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-11-T2 | 11 | 12 | SM-04 (D-05, D-08) | T-227-21, T-227-30 | `pieces ?? [piece]`; marca de compartido sin repetidos; reset la vacía | unit (tdd) + fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/stores/__tests__/avisos-store.test.ts src/stores/__tests__/share-piece-store.test.ts src/modules/share/__tests__/share-page-source.test.ts` | ✅ (se extienden) | ⬜ pending |
| 227-12-T1 | 12 | 13 | SM-04 (D-01, D-02, D-05, D-08) | T-227-29, T-227-31, T-227-32 | pie común 50 px; contorno + «✓ sumado»; sin v-html ni medidas de layout | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/splash-slides-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-12-T2 | 12 | 13 | SM-04 (D-05) | T-227-31 | hazaña con `bare` sin fondo ni «×»; pie común | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/hazana-splash-source.test.ts src/modules/share/__tests__/splash-slides-source.test.ts` | ✅ (se editan) | ⬜ pending |
| 227-13-T1 | 13 | 14 | SM-04 (D-05, D-07, D-08) | T-227-31, T-227-33 | carrusel por transform con calc, sin medidas | tipos + eslint + grep | `check.sh app + grep translateX(calc( y sin medidas` | ❌ lo crea la tarea | ⬜ pending |
| 227-13-T2 | 13 | 14 | SM-04 (D-05, D-07) | T-227-31, T-227-29, T-227-33 | barras con 2+, inert/aria-hidden, teclado, flechas desde 768 px, movimiento reducido, timers limpios | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/share-splash-batch-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-14-T1 | 14 | 15 | SM-04 (A11) | T-227-34 | 4xx de presented no se reintenta (429 sí); 400 de shared en semana/mes → mensaje corto | unit (tdd) + fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/present-piece.test.ts src/modules/share/__tests__/share-flow.test.ts src/modules/share/__tests__/share-page-source.test.ts` | ✅ (se extienden) | ⬜ pending |
| 227-14-T2 | 14 | 15 | SM-04 (D-05, D-07, A3) | T-227-34, T-227-35, T-227-31, T-227-30 | todos presentados al mostrar; omitidos quedan vistos sin limpiar la cola (omit sin clearPrompt); año igual; una sola llamada a sendPresented; cálculo contra 30/min en el SUMMARY | fuente + toda la carpeta | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__ src/stores/__tests__` | ✅ (se editan) | ⬜ pending |
| 227-14b-T1 | 14b | 16 | SM-04 (D-07, D-08) | T-227-34, T-227-31, T-227-30 | vuelta de compartir con returnStep y wasShared; la vuelta no manda presented; onHide no suelta con awaiting | fuente + toda la carpeta | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__ src/stores/__tests__` | ✅ (se editan) | ⬜ pending |
| 227-15-T1 | 15 | 17 | SM-05 (D-09, D-10, D-11) | T-227-36 | respuesta inválida → no elegible; pestaña inicial; textos de la tarjeta | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/period-api.test.ts src/modules/agora/utils/__tests__/agora-period-card.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-15-T2 | 15 | 17 | SM-05 (D-09, D-11) | T-227-37 | respuestas viejas descartadas; cleanup | unit (tdd) | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/agora/composables/__tests__/useSharePeriod.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-16-T1 | 16 | 18 | SM-05 (D-09, D-10) | T-227-29, T-227-31 | radiogroup solo con dos; compartida con botón secundario; sin v-html ni medidas | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/agora/components/__tests__/agora-period-card-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-16-T2 | 16 | 18 | SM-05 (D-09, D-10, D-11) | T-227-38 | TU RESUMEN primero y condicional; sin cuadro de error; esqueleto solo si hubo tarjeta | fuente + unit | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/agora src/composables/__tests__/useCardHadContentStorage.test.ts` | ✅ (se editan) | ⬜ pending |
| 227-17-T1 | 17 | 19 | SM-08 (D-12) | T-227-39, T-227-40 | sin WeekStrip ni restos; useWeekData queda; marca vieja descartada | unit + grep | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/progression src/composables/__tests__ src/modules/training` | ✅ (se editan) | ⬜ pending |
| 227-17-T2 | 17 | 19 | SM-08 (D-12) | — | gate de fuente: «Tus sesiones» no vuelve | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/progression/pages/__tests__` | ❌ lo crea la tarea | ⬜ pending |
| 227-18-T1 | 18 | 20 | SM-07 (D-15, D-16, D-17) | — | textos exactos de la UI-SPEC; API del composable | greps + tipos (admin sin vitest) | `grep de los textos + check.sh admin + eslint` | ❌ lo crea la tarea | ⬜ pending |
| 227-18-T2 | 18 | 20 | SM-07 (D-14, D-15, D-16) | T-227-09, T-227-41 | confirmación en los dos sentidos; «Guardar grupo» solo con cambios | greps + tipos (admin sin vitest) | `grep de usos + check.sh admin + eslint` | ❌ lo crea la tarea | ⬜ pending |
| 227-19-T1 | 19 | 21 | SM-11 (D-19) | — | datos de mentira sin red, DOM ni stores | unit | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/demo-resumen.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-19-T2 | 19 | 21 | SM-11 (D-19) | T-227-42 | ruta solo en desarrollo; nadie más nombra la página | fuente | `cd el-templo-app && timeout 300 node_modules/.bin/vitest run src/modules/share/__tests__/demo-resumen-source.test.ts src/modules/share/__tests__/demo-hazanas-source.test.ts` | ❌ lo crea la tarea | ⬜ pending |
| 227-20-T1 | 20 | 22 | SM-11 | — | suite local completa en verde | suite | `vitest run (API unit y app) + check.sh api/app/admin + pnpm lint:tenant` | ✅ | ⬜ pending |
| 227-20-T2 | 20 | 22 | SM-11 (D-19) | T-227-44, T-227-45 | 15 capturas; piezas viejas iguales; servidor siempre apagado | capturas | `timeout 540 node .docs/tools/capturas-227.cjs --only=<regex>` (por tanda) | ❌ lo crea la tarea | ⬜ pending |
| 227-21-T1 | 21 | 23 | SM-11 (D-05..D-11, D-19) | T-227-46 | una línea por captura; ajustes con test | revisión + tests | `cd el-templo-app && timeout 600 node_modules/.bin/vitest run src/modules/share/__tests__ src/modules/agora` | ✅ | ⬜ pending |
| 227-22-T1 | 22 | 24 | SM-01..SM-12 (D-01..D-19) | T-227-48 | evidencia por decisión y requisito | greps | `for D-01..D-19 y SM-01..SM-12: grep en 227-VERIFICATION.md` | ❌ lo crea la tarea | ⬜ pending |
| 227-22-T2 | 22 | 24 | SM-12 (D-18, D-19) | T-227-47, T-227-49 | una pregunta por supuesto y elección; aviso del estiramiento; código sin tocar | greps | `grep A1..A12, capturas, «3 minutos» / «5 minutos» en 227-UAT.md + git status de los tres componentes vacío` | ❌ lo crea la tarea | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

No hay ola 0 separada: cada plan crea sus propios tests antes del código (tareas `tdd="true"` y tests de fuente). Antes
del plan 01 el orquestador:

- [ ] Re-guarda las bases de tipos si cambiaron con el merge de `origin/master` (`check.sh api --base`, `app --base`, `admin --base`): hoy 5, 8 y 44.
- [ ] Confirma que la fase no necesita migración (ninguna tarea la crea; si alguna la necesitara, re-verificar que `0388` siga libre).
- [ ] Revisa `reglas-ejecutor-227.md`, `prompt-ejecutor-227.md` y `post-plan-227.sh` (ya armados).
- Sin framework nuevo que instalar.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Aspecto real de la tanda y la tarjeta de Ágora | D-05, D-09, D-19 | Ningún test mira píxeles | El orquestador revisa las capturas de `.docs/capturas-227/` (plan 21) |
| Deslizar con el dedo, el amague y la vuelta de compartir en un teléfono | D-05, D-08 | Gestos táctiles y Capacitor Share solo en dispositivo | `227-UAT.md` (teléfono) |
| Mi Templo sin «Tus sesiones», el bloque del admin y el estiramiento con el tope | D-12, D-15, D-18 | Necesitan servidor y base (no hay pantalla de prueba) | `227-UAT.md` (staging/teléfono; capturas 9, 10 y 11) |
| El sábado a las 15 no llega el push | D-03 | Necesita que pase un sábado con el servidor prendido | `227-UAT.md` (después del deploy) |
| Integración y tenancy de la API (incluidos los tests de 223-226 ajustados en los planes 01, 02 y 08, y `stretch-complete` con todas sus duraciones derivadas en el 09) | D-01, D-02, D-04, D-09, D-10, D-13..D-16, D-18 | Necesitan MySQL | CI (lo informa Franco) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (cada plan crea sus tests antes del código)
- [x] No watch-mode flags
- [x] Feedback latency < 300s por comando (suite y tipado de tests: 900 s; capturas: 540 s por tanda, plan 20)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
