---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 08
subsystem: api
tags: [share, achievements, splash, prompt, import-gate, tdd]
requires: ["226-01", "226-03", "226-05", "226-07"]
provides:
  - "achievement-splash.ts: proveedor `achievement` de la cola de avisos (un aviso por apertura, el primero de pendingAchievementNotices)"
affects: [226-09, 226-15]
key-files:
  created:
    - el-templo-api/src/modules/share/achievement-splash.ts
    - el-templo-api/test/unit/share-achievement-splash.test.ts
    - el-templo-api/test/share/achievement-splash.test.ts
  modified:
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
key-decisions:
  - "El corte barato es solo la lectura de la fecha de estreno; menor, alumno inexistente y nada pendiente salen de los hechos que ya trae loadAchievementFacts"
  - "El proveedor toma pending[0]; la lista completa sigue en pendingAchievementNotices para la 227, sin cambiar reglas"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 08: Aviso a pantalla completa de la hazaña nueva Summary

En cada apertura de la app, si el alumno ganó un escalón o un podio después del estreno y todavía no se le presentó ni lo compartió, la cola de avisos le ofrece UNA hazaña (`kind: "achievement"`, el `ref` en `pending[0]`). El proveedor solo lee: la fecha de estreno nunca se escribe desde un GET.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `aa385431f` | test(226-08): proveedor del aviso de hazaña (rojo) |
| `347c54bbc` | feat(226-08): aviso a pantalla completa de la hazaña nueva |
| `98367e860` | test(226-08): integración del aviso de hazaña (corre en CI) |

Más el commit de este resumen.

## Qué se hizo

- `achievement-splash.ts`: `registerSplashProvider("achievement", ...)`. Orden de cortes, de lo barato a lo caro: (1) `readAchievementsLaunchDate` null → null, sin cargar nada más (Pitfall 6 del research); (2) `loadAchievementFacts` null o `minor` → null (D-20); (3) `pendingAchievementNotices(medals, presentedRefs)` vacío → null; (4) devuelve `kind: "achievement"`, `ref: pending[0]`, `title: "Nueva hazaña"` y el `content` mínimo válido (la app busca el `ref` en `GET /achievements`). Sus únicos imports son `achievement-launch`, `achievement-rules`, `achievement-summary` y `splash-providers`. Cabecera con D-21, por qué `[0]` y que la lista ordenada queda para la 227.
- `prompt-service.ts`: una línea de import de efecto (`import "../share/achievement-splash";`) con su comentario, debajo de la de `year-splash`. Nada más (`git diff 2a40e1954` de ese archivo: 2 líneas agregadas).
- `share-achievement-imports.test.ts`: `modules/share/achievement-splash.ts` sumado a `SHARE_ENTRIES`.
- Unit `share-achievement-splash.test.ts` y integración `test/share/achievement-splash.test.ts`.
- No se tocaron `splash-providers.ts`, `types.ts`, `communications/schemas.ts` ni `service.ts` (`git diff 2a40e1954` vacío).

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| Unit del plan (`share-achievement-splash`, `share-year-splash`, `share-splash-providers`, `share-piece-kinds`, `share-achievement-imports`) | 5 archivos, 73 tests en verde (26 + 11 + 10 + 14 + 12) |
| `share-year-splash.test.ts` y `share-splash-providers.test.ts` | sin editar, sin `vi.mock` nuevo, en verde local |
| Gate de importaciones con `achievement-splash.ts` en `SHARE_ENTRIES` | 12 tests en verde |
| Greps del `<automated>` (sin imports prohibidos, sin `.insert(`/`.update(`/`ensureAchievementsLaunchDate`, import en `prompt-service`, archivos intactos) | todos en cero / presentes |
| `check.sh api` | `api total 5 nuevos 0` (tras cada commit de código y tras el test de integración) |
| `tsc -p tsconfig.test-check.json` (heap 8 GB) | 0 errores en mis archivos, salvo TS2835 en `import()` dinámicos del unit (patrón común del repo) |
| Prettier (5 archivos tocados) | limpio |
| `grep -c '^\s*it('` en el test de integración | 12 (el plan pedía 10 o más); ids de `users` literales: 0 |
| Test de integración | NO corrido local: corre en CI (necesita MySQL) |
| `lint:tenant` | no corresponde: sin rutas, jobs ni tablas nuevas |

RED verificado: el test unit fallaba al cargar (`achievement-splash.ts` inexistente) antes de implementar.

## Mutaciones (no commiteadas; el archivo se restauró desde una copia y `git status` quedó limpio salvo STATE.md)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) tomar el último de la lista (`pending[pending.length - 1]`) | 4 tests: podio primero, «UNA sola, la primera», el orden podios-sesiones-especiales-antigüedad y el de fuente `[0]` |
| (b) no cortar sin fecha de estreno | «sin fecha de estreno devuelve null y ni siquiera carga los hechos» |
| (c) pasar `shared` forzado a false a `pendingAchievementNotices` | 3 tests: sesiones compartidas, «sesiones compartidas y especiales sin compartir», podio nuevo ya compartido |
| (d) extra: quitar el corte por `minor` | «un menor devuelve null aunque tenga un escalón nuevo y un podio nuevo» |

## Qué cubre la integración (para CI)

12 casos por `GET /api/communications/me/prompt?pieces=1`: (1) sin estreno no avisa y el GET no escribe la fecha; (2) estreno ayer + sesión 100 hoy → `achievement` 2000100; (3) presentado no vuelve; (4) 110 sesiones y 25 meses antes del estreno → nada; (5) estreno HOY y sesión 100 hoy → nada (el día del estreno cuenta como ganado); (6) podio + sesiones: sale el podio, se repite igual sin presentar, presentado sale el de sesiones; (7) podios de hace tres semanas y dos meses no avisan; (8) menor; (9) año pendiente primero y después la hazaña; (10) otro gimnasio; (11) ya compartida desde «Mis hazañas» no avisa; (12) sin `?pieces=1` nunca llega.

Lo que el `fakeDb` no puede probar y solo la integración vigila: que el `<=` del día del estreno se evalúe en SQL (casos 5), que `sharedRefs` salga de `share_pieces` del propio alumno (caso 11) y el aislamiento por gimnasio (caso 10).

## Supuestos

- En la integración, `adult()` deja por defecto la entrada del resumen del año YA presentada (fila de `share_pieces`): el año gana a la hazaña por período y, con sesiones de los últimos meses, taparía lo que cada caso quiere ver. El caso (9) pide el año pendiente a propósito. Si CI cae en un día en que las fechas relativas no estén en 2026, el comportamiento no cambia.
- Caso (9): las 10 sesiones del piso del año se siembran con las fechas fijas de 2026 de la ventana del RESUMEN DEL AÑO (`trainingDates`), que es fija por diseño; no son fechas de ventanas de períodos del Olimpo. Quedan antes del estreno, así que no generan hazañas nuevas.
- Caso (7): «hace tres semanas» se arma como el último lunes cerrado menos 14 días y «hace dos meses» como el último mes cerrado menos un mes; cualquier período distinto del último cerrado no es nuevo.
- Caso (10): el socio del otro gimnasio tiene la misma racha pero su gimnasio no tiene estreno; se afirma que no recibe `achievement` y que su fecha de estreno sigue sin existir.
- El «corte barato» (Pitfall 6) es la lectura de la fecha de estreno; el cargador de hechos hace sus lecturas indexadas en paralelo (T-226-21): medir en el UAT.

## Deviations from Plan

None - plan executed exactly as written. Detalles de proceso:

- El comentario de cabecera nombraba `communications/prompt-service.ts` y habría roto el grep literal del `<automated>` (que cuenta también comentarios); se reescribió sin esa ruta.
- Los números del plan (cantidad de tests) no eran fijos: partí de los reales de la corrida (26 en el unit nuevo).

## Lección para el siguiente plan

Lo que deja listo para la 227: `pendingAchievementNotices` ya devuelve la lista completa y ordenada; el proveedor de la 226 solo toma el primero. Para mostrar varios avisos juntos la 227 tendrá que tocar `resolveSplashPiece`/el contrato de `me/prompt`, que este plan no toca.

## Bugs o sorpresas

Ninguno. Registrar el proveedor desde `prompt-service` no arrastra `sharp` ni nada pesado: lo confirman el gate transitivo y los tres unitarios locales del share en verde.

## Known Stubs

Ninguno. El `content` vacío del aviso es intencional: la app (plan 15) no lo usa y busca el `ref` en `GET /achievements`.

## Threat Flags

Ninguno fuera del registro del plan: sin rutas ni tablas nuevas; el proveedor solo lee y filtra por el alumno y el gimnasio de la sesión (T-226-14, T-226-15, T-226-38 y T-226-21 mitigados como dice el plan).

## Self-Check: PASSED

Archivos y commits verificados (`aa385431f`, `347c54bbc`, `98367e860`).
