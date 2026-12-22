---
phase: 230-medicion-de-comunidad
plan: 01
subsystem: api
tags: [drizzle, mysql, tenancy, medicion, comunidad]

requires: []
provides:
  - "Tabla `community_usage_days` (migración 0395): una fila por gimnasio, alumno, día, evento, ref y plataforma, con contador"
  - "`recordCommunityUse`: registra un uso, filtra al staff y nunca lanza"
  - "Lista cerrada de doce eventos en `community-usage/events.ts`"
  - "Ayudas de test en `test/community-usage/_helpers.ts`"
affects: [230-02, 230-03, 230-04, 231]

tech-stack:
  added: []
  patterns:
    - "Upsert con contador por día de la sede y un solo reloj (el de la app) por fila"
    - "Filtro de rol dentro del helper, en la misma consulta que trae zona y plataforma"

key-files:
  created:
    - el-templo-api/src/db/schema/community-usage-days.ts
    - el-templo-api/src/db/migrations/0395_community_usage_days.sql
    - el-templo-api/src/modules/community-usage/events.ts
    - el-templo-api/src/modules/community-usage/record-use.ts
    - el-templo-api/test/community-usage/_helpers.ts
    - el-templo-api/test/community-usage/record-use.test.ts
    - el-templo-api/test/migrations/0395-community-usage-days.test.ts
  modified:
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/fixtures/second-tenant.ts

key-decisions:
  - "community_usage_days nace strict en el módulo community-usage: 153 tablas gym-owned"
  - "La variante sin encuentro de CommunityUse declara encuentroId?: never, para que TypeScript impida pasar el id donde no va"
  - "Una plataforma fuera de android, ios y web se guarda como sin_dato y sin versión"

patterns-established:
  - "Cada ruta medida llama a recordCommunityUse después de responder bien, con una sola línea"
  - "Todo test de registro afirma que la fila existe: el helper se traga los errores, incluido el del sentinel de tenancy"

requirements-completed: [REQ-06, REQ-07, REQ-08, REQ-11, REQ-13]

duration: 22min
completed: 2026-12-21
---

# Fase 230 Plan 01: Tabla de uso de comunidad y `recordCommunityUse` Summary

**Tabla `community_usage_days` (migración 0395) y un helper que anota quién usa cada función de comunidad por día de su sede y plataforma del último arranque, sin romper nunca la función medida**

## Performance

- **Duración:** unos 22 min
- **Terminado:** 2026-12-21 21:39 (-03)
- **Tareas:** 3 de 3
- **Archivos:** 14 (7 nuevos, 7 modificados)

## Qué se construyó

- Schema Drizzle y SQL 0395 con la misma forma, y un test que los compara columna por columna.
- Alta de la tabla en los gates de tenancy (conteos de 152 a 153 y de 157 a 158) y en las limpiezas de test.
- `events.ts` (lista cerrada, puro) y `record-use.ts` (una lectura y un upsert por uso).
- Ninguna ruta cambió. Nada fuera de `el-templo-api/`.

### Firmas que usan los planes 02 y 03

```ts
// src/modules/community-usage/record-use.ts
export type CommunityUseDb = Pick<FastifyInstance["db"], "select" | "insert">;

export async function recordCommunityUse(
  db: CommunityUseDb,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  userId: number,
  use: CommunityUse,
  now: Date = new Date(),
): Promise<void>;

// src/modules/community-usage/events.ts
export type CommunityUse =
  | { event: CommunityEncuentroEvent; encuentroId: number }
  | { event: CommunityPlainEvent; encuentroId?: never };
export const COMMUNITY_USE; // agoraOpen, olimpoDetail, olimpoBreakdown, encuentroOpen,
// giftSheetOpen, listOpen, giftGiven, sharePresented, shareOpened, shareShared,
// encuentroSignup, encuentroLeave
export const COMMUNITY_USE_EVENTS: readonly CommunityUseEvent[];
export const COMMUNITY_USE_PLATFORMS; // ["android", "ios", "web"]
export const NO_PLATFORM = "sin_dato";
export function resolveUseRef(use: CommunityUse): number | null;

// test/community-usage/_helpers.ts
export const USO_CTX: TenantContext;
export function usosDe(
  app,
  userId: number,
  ctx = USO_CTX,
): Promise<CommunityUsageDayRow[]>; // ordenadas por id
export function arrancarApp(
  app,
  token: string,
  datos?: { platform?: string; appVersion?: string },
): Promise<void>; // GET /api/auth/me, exige 200
export function cortarRegistroDeUso(app): {
  intentos: () => number;
  restaurar: () => void;
};
```

## Commits por tarea

1. **Tarea 1: schema, migración 0395 y test de contrato** - `da2b84797` (feat)
2. **Tarea 2: gates de tabla gym-owned** - `d7c75d366` (feat)
3. **Tarea 3 (TDD): lista de eventos, helper y tests** - `7dc17d6ec` (test, en rojo), `ea6c56222` (feat)

El RED falló porque los módulos todavía no existían (error de import), no caso por caso.

## Verificación

Todo con los binarios de `el-templo-api/node_modules/.bin/`, desde `el-templo-api/`.

| Comando                                                                           | Resultado                                                                                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit`                                                                    | exit 0                                                                                                                          |
| `tsx src/db/scripts/lint-tenant.ts --base=44606043a`                              | exit 0, `DISCREPANCIAS: 0`, allowlist sin cambios                                                                               |
| `prettier --check` sobre los archivos tocados (sin el `.sql`)                     | sin avisos                                                                                                                      |
| `vitest run test/migrations/0395-community-usage-days.test.ts`                    | 9 de 9                                                                                                                          |
| `vitest run test/db/tenant-tables.test.ts`                                        | 18 de 18                                                                                                                        |
| `vitest run test/migrations/0192-0195-tenant-columns.test.ts`                     | 6 de 6                                                                                                                          |
| `vitest run test/migrations/0196-tenant-unique-contracts.test.ts`                 | 12 de 12                                                                                                                        |
| `vitest run test/community-usage/record-use.test.ts`                              | 25 de 25                                                                                                                        |
| `NODE_OPTIONS=--max-old-space-size=4096 tsc -p tsconfig.test-check.json --noEmit` | 287 errores, los mismos 287 que una copia del commit base `44606043a` (comparados por archivo, código y mensaje): ninguno nuevo |

- **ESLint:** `el-templo-api` no tiene configuración de ESLint. CI solo le pide `tsc --noEmit` y `lint:tenant`.
- **Pendiente de CI:** la suite completa.

## Decisiones

- `encuentroId?: never` en la variante sin encuentro (el plan pedía la unión sin ese campo). No cambia ningún llamado.
- Tests de más respecto de `behavior`: la lista de los doce eventos, plataforma inválida en `member_logins`, versión que no se borra, `cortarRegistroDeUso` y un arranque cruzado entre gimnasios.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] El test del helper no typechequeaba**

- **Found during:** Tarea 3, al correr el ratchet de tipos de `test/`
- **Issue:** `record-use.test.ts` leía `schema.communityUsageDays.event.length`, que existe en ejecución pero no en el tipo de Drizzle (TS2339). Vitest pasaba igual.
- **Fix:** el largo sale de `getSQLType()`
- **Files modified:** `el-templo-api/test/community-usage/record-use.test.ts`
- **Commit:** `ea6c56222`

### Cambios de instrucciones respecto del plan

- `node_modules` y `.env` ya estaban enlazados por el orquestador: se salteó esa parte de la Tarea 1.
- El plan escribe `npx --no-install` y `pnpm lint:tenant`: se usaron los binarios locales.
- El plan dice no commitear el SUMMARY ni tocar STATE.md y ROADMAP.md: el pedido de ejecución indicó lo contrario y se siguió el pedido.
- No se marcó nada en `REQUIREMENTS.md`: los `REQ-xx` de esta fase viven en `230-CONTEXT.md`. REQ-09 queda a medias (cubierto en el helper, falta en las rutas, planes 02 y 03).

**Total:** 1 arreglo automático. Sin cambios de alcance.

## Lecciones para los planes siguientes

1. **El verify de los planes 02 y 03 da verde falso.** `! npx --no-install tsc --noEmit -p tsconfig.test-check.json | grep ...` se queda sin memoria con el heap por defecto, el `grep` no encuentra nada y el `!` lo da por bueno. Correr con `NODE_OPTIONS=--max-old-space-size=4096`, guardar la salida en un archivo, confirmar que no diga `heap out of memory` y recién ahí filtrar.
2. **El ratchet `test-check.ts` ya está rojo en la base** (24 discrepancias ajenas a la fase: 20 errores nuevos, 2 empeorados y 2 entradas viejas del baseline). No corre en CI. No regenerar el baseline: mirar solo los archivos propios. La base tiene 287 errores de tipos.
3. **Vitest:** la primera corrida tarda unos 4 minutos porque arma la plantilla de la base, y la herramienta la pasa a segundo plano a los 180 s aunque se pida un timeout mayor. No lanzar otra mientras tanto. Las siguientes tardan entre 30 y 60 s. `test/setup-global.ts` borra las bases de test al arrancar, así que dos corridas a la vez (también desde otro worktree) se pisan.
4. **El helper se traga todo**, también el throw del sentinel de tenancy. En cada ruta: afirmar que la fila existe, y en el test de falla afirmar `intentos()` de `cortarRegistroDeUso` (sin eso pasa aunque nadie llame al registro).
5. **`cortarRegistroDeUso` solo intercepta `app.db.insert`**, no un `tx.insert` dentro de una transacción.
6. **`first_at` y `last_at` no guardan milisegundos:** para comparar el instante exacto, pasar un `now` sin ellos (`buildClassDateTime`).
7. **En tests por ruta no se puede pasar `now`:** el día esperado es `todayInTz(<zona de la sede del alumno>)`.
8. **Para sembrar plataforma,** llamar a `arrancarApp` antes del uso.

## Issues Encountered

- `el-templo-api/node_modules` es un symlink a `/home/franco/projects/et-comunidad`: si ese worktree se borra, este se queda sin dependencias.
- No medido: `loadUseContext` ordena los arranques con plataforma de la persona para quedarse con el último. El join usa `idx_member_logins_user_date`, pero no se corrió `EXPLAIN` con un alumno de muchos arranques. Conviene mirarlo en la consulta de control del plan 04 o después del deploy.
- El bloque "Current Position" de `STATE.md` estaba desactualizado (apuntaba a la fase 222.1) antes de este plan.

## Known Stubs

Ninguno.

## User Setup Required

Ninguno. Sin variables de entorno ni flags. La migración 0395 se aplica sola en el deploy. No se hizo push.

## Next Phase Readiness

- Listo para 230-02 y 230-03, que solo llaman al helper.
- Volver a revisar el número 0395 contra `origin/master` antes de subir (T-12).

## Self-Check: PASSED

Los 7 archivos nuevos existen y los 4 commits están en la rama.
