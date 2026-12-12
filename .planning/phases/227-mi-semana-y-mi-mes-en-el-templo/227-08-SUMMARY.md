---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 08
subsystem: api/share
tags: [share, avisos, semana, mes, cola, integracion]
requires: ["227-07"]
provides:
  - "period-splash.ts: periodSplashPiece y proveedores reales de aviso week y month (en SHARE_ENTRIES)"
  - "prompt-service.ts carga period-splash por efecto, junto a year-splash y achievement-splash"
affects: ["227-11", "227-12", "227-13"]
tech-stack:
  added: []
  patterns: ["proveedor con cortes de barato a caro", "dias explicitos en integracion, caso del mes segun monthNoticeIsOpen"]
key-files:
  created:
    - el-templo-api/src/modules/share/period-splash.ts
    - el-templo-api/test/unit/share-period-splash.test.ts
    - el-templo-api/test/share/period-splash.test.ts
  modified:
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
    - el-templo-api/test/unit/share-period-piece.test.ts
    - el-templo-api/test/share/splash-prompt.test.ts
    - el-templo-api/test/share/achievement-splash.test.ts
key-decisions:
  - "title y messageLead del servidor son de respaldo: la app arma lo que se ve (dicho en el comentario de periodSplashPiece)"
  - "el proveedor corta primero por el dia 10 (solo el mes), despues por pieza ya vista (stopIfSeen), despues por minimo; los ejercicios solo se leen con el aviso pendiente"
requirements-completed: [SM-03]
duration: ~35 min
completed: 2026-12-11
---

# Phase 227 Plan 08: aviso de Mi semana y Mi mes

Los proveedores REALES de `week` y `month` en la cola de avisos: al abrir la app, la tanda suma «Mi semana» (toda la semana siguiente, D-01) y «Mi mes» (del día 1 al 10, D-02) con mínimo 2 y 4 sesiones (D-04), sin avisar lo ya presentado ni compartido (supuesto 4) y sin mirar la fecha de estreno de hazañas (D-16).

## Qué se hizo

**Tarea 1.** `share/period-splash.ts`: `periodSplashPiece(period)` (pura: título «Tu semana está lista» / «Tu mes está listo», `subtitle` vacío, kicker «MI SEMANA» / «MI MES», `hero` con solo dígitos y «sesión»/«sesiones», `exercises` del período, `messageLead` «Mirá mi semana en El Templo.» / «Mirá mi mes en El Templo.») y un proveedor por tipo. Cada uno resuelve «hoy» con `branchToday` (fecha local de la sede), el mes corta con `monthNoticeIsOpen` SIN más lecturas, y los dos llaman a `loadClosedPeriod(..., { stopIfSeen: true })` (pieza vista → null sin leer sesiones; debajo del mínimo → null sin leer ejercicios). El comentario de `periodSplashPiece` dice que `title`/`messageLead` son de RESPALDO (apps anteriores a `pieces`) y que lo que se ve lo arma la app. `prompt-service.ts` lo importa por efecto junto a los otros dos; el gate suma `modules/share/period-splash.ts` a `SHARE_ENTRIES`.

**Tarea 2 (para CI).** `test/share/period-splash.test.ts` (12 `it`, casos 1 a 11 con `6b`). `splash-prompt.test.ts`: `provide()` ahora delega en `replaceProvider` (`replaceSplashProviderForTests`), se quitó el import de `registerSplashProvider`; ningún caso cambia lo que afirma. `achievement-splash.test.ts`: `adult()` inserta `share_pieces` presentadas de `week`/`lastClosedWeekRef(today())` y `month`/`lastClosedMonthRef(today())` (además del año como antes, que sigue pendiente con `yearPending`).

## Commits

| Hash | Mensaje |
|------|---------|
| a3365d1a4 | feat(227-08): aviso de Mi semana y Mi mes (D-01, D-02, D-04) |
| 90662bd5d | test(227-08): aviso de semana y mes de punta a punta (corre en CI) |

## Verificaciones

- `<automated>` tarea 1: 8 archivos unit (`share-period-splash` 13, `share-period-piece`, `share-splash-providers` 17, `share-splash-order` 21, `share-year-splash`, `share-achievement-splash`, `share-piece-content-schema`, `share-achievement-imports`), **148 tests verdes**; todos los `grep`/`test -z` de la cadena en verde (`ForTests(` solo en `piece-kinds.ts` y `splash-providers.ts`, `period-splash` solo lo nombra `prompt-service.ts`, nada de `share/` importa `olimpo-push`, `olimpo-service`, `notifications/` ni `prompt-service`); prettier OK; `check.sh api` = `api total 5 nuevos 0`.
- `lint:tenant`: código 0, `DISCREPANCIAS: 0` (sin consultas nuevas: el proveedor solo usa `branchToday` y `loadClosedPeriod`, ya con `tenantWhere`).
- `<automated>` tarea 2: toda la cadena de `grep`, prettier y el conteo de `it(` (12, mínimo 3) en verde; `tsc -p tsconfig.test-check.json` (8 GB): 0 errores en `splash-prompt`, `achievement-splash` y `period-splash` (integración); en `share-period-splash.test.ts` solo 2 TS2835 de `import()` dinámicos (permitidos).
- Suite unit completa de la API: 105 archivos, 103 verdes, **3169 tests verdes**; los 2 rojos son los admitidos (`olimpo-notice`, `profile-photo-reencode`: falta `sharp`).
- Integración: **no corrido local: corre en CI** (necesita MySQL).

### Mutaciones (hechas después de commitear, deshechas con `git checkout` del archivo ya commiteado)

| Mutación | Qué cayó |
|----------|----------|
| `<= 10` por `< 10` en `monthNoticeIsOpen` | 3 tests: el unit del proveedor del mes el día 10, y los 2 días 10 (dic y ene) de `share-period-closed-rules` |
| `stopIfSeen: true` por `false` en el proveedor | 2 tests: mes el día 10 y semana el domingo (afirman el argumento) |
| quitar el corte del día 10 del proveedor del mes | 2 tests: día 11 y fin de mes (`loadClosedPeriod` se habría llamado) |

## Revisión de los tests de integración existentes (`pieces=1`)

`grep -rln "pieces=1" el-templo-api/test` da 4 archivos; razonado uno por uno:

- `test/share/period-splash.test.ts` (nuevo): es el que prueba el aviso.
- `test/share/splash-prompt.test.ts`: sus siembras de sesiones (`seedYearSessions`) son de febrero de 2026, nunca caen en la última semana ni el último mes cerrados; el resto de los casos no siembra sesiones. Lo único que cambia: `provide()` pasa a reemplazar (si no, «ya registrado»).
- `test/share/achievement-splash.test.ts`: siembra sesiones diarias hasta ayer o anteayer, así que con los proveedores reales aparecería `week` (y `month` del día 1 al 10). Habrían caído los casos que afirman `prompt` null: **(1), (3), (4), (5) y (11)**. Los que afirman qué hazaña sale primero ((2), (6), (9), (10), (12)) seguían pasando (`piece` es `pieces[0]` y las hazañas van antes) pero con otra tanda. Arreglo: `adult()` deja presentadas la semana y el mes cerrados. Ningún `it(` cambió sus expectativas. Excepción que sigue pasando sin tocar: el caso (10) con el socio del segundo gimnasio (no pasa por `adult()`): puede recibir `week` en `pieces[0]`, y el caso solo afirma que `piece.kind` no es `achievement`.
- `test/share/access.test.ts`: siembra sesiones en días fijos de febrero de 2026 (fuera de la última semana/mes cerrados) y afirma `share_piece` según el acceso: no cambia.
- Los otros dos tests que tocan la cola (`communications/prompt-endpoint.test.ts`, `tenancy/iso-03-communications.test.ts`) no usan `pieces=1`: sin `?pieces=1` el proveedor no corre.

## Supuestos

- La semana presentada/compartida se identifica por su `ref` (lunes), así que el lunes siguiente el aviso nuevo aparece solo, sin limpiar nada.
- El caso (7) de integración espera exactamente `[achievement/<podio>, week/<ref>]`: con solo 2 sesiones el mes no llega a su mínimo de 4, así que la tanda es determinista cualquier día.
- `period-splash.test.ts` restaura la fecha de estreno de hazañas al valor original que leyó en `beforeAll` (borrándola entre casos, como `achievement-splash`).
- El test de fuente «solo la cola carga `period-splash`» se suma a `share-period-piece.test.ts` (es el que ya vigila `ForTests(`); `period-splash.ts` no se nombra a sí mismo, por eso la lista esperada es solo `prompt-service.ts`.

## Desvíos

- El `fakeDb`/mocks de unit no evalúan filtros: el aislamiento por alumno y gimnasio de las lecturas lo prueba la integración (caso 11) en CI, no corrida acá.
- Archivo tocado fuera del plan pero listado: `share-period-piece.test.ts` (un test de fuente nuevo). Nada más.

## Bugs o sorpresas

- Ninguno de producción. `splash-prompt.test.ts` no necesitó cambios de casos: bastó con que `provide()` reemplace al proveedor real.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin rutas, tablas ni consultas nuevas.

## Self-Check: PASSED

Archivos creados y commits `a3365d1a4` y `90662bd5d` verificados en el log.
