---
phase: 230-medicion-de-comunidad
plan: 04
subsystem: api
tags: [mysql, sql, medicion, comunidad, tenancy, cierre]

requires:
  - phase: 230-medicion-de-comunidad (planes 01 a 03)
    provides: "Tabla `community_usage_days`, `recordCommunityUse` y los doce eventos enganchados"
provides:
  - "Consulta de control diaria de solo lectura, `el-templo-api/src/db/scripts/community_usage_control.sql`"
  - "Chequeos de cierre de la fase (REQ-10, REQ-12, número de migración 0395)"
affects: [231]

tech-stack:
  added: []
  patterns:
    - "Script SQL de lectura probado ejecutando el archivo mismo desde un test de integración"

key-files:
  created:
    - el-templo-api/src/db/scripts/community_usage_control.sql
    - el-templo-api/test/community-usage/control-query.test.ts
  modified:
    - .planning/phases/230-medicion-de-comunidad/deferred-items.md

key-decisions:
  - "La consulta de control devuelve `dia` y `ultimo_registro_utc` como texto, para que ningún cliente les corra la hora"
  - "La 0395 sigue libre y no se renumera; `origin/master` ya trae la 0394"

patterns-established:
  - "Cada script de control en `src/db/scripts/` lleva un test que lo lee con `readFileSync` y lo corre entero"

requirements-completed: [REQ-10, REQ-12, REQ-13]

duration: 8min
completed: 2026-12-21
---

# Fase 230 Plan 04: Consulta de control diaria y cierre de la fase Summary

**Un SELECT de solo lectura que muestra por día, función y plataforma cuántas personas usaron cada función en los últimos 14 días, y la evidencia de que la fase no tocó la app y de que la migración 0395 sigue libre**

## Avisos antes de subir

1. **`origin/master` avanzó** (`1ff408c20`, 50 commits sobre la base `95791ea0e` de la rama) y ya incluye la fase 229 con la 0394. Al juntar va a haber **un conflicto de dos líneas** en `el-templo-api/src/modules/share/routes.ts`, igual contra `origin/master` y contra `origin/staging` (`92670207c`). Se comprobó con `git merge-file` sobre copias; no se hizo ningún merge. Se resuelve así:

```ts
const { kind, ref, event, target, media, background } = request.body;
const r = await recordShareEvent(fastify.db, request.log, ctx, viewer, {
```

2. Es el único archivo que tocaron los dos lados. `origin/master` y `origin/staging` no suman tablas gym-owned (la 0394 solo cambia `share_pieces`), así que los conteos de tenancy de esta fase (153 y 158) siguen valiendo.

## Performance

- **Duración:** unos 8 min
- **Terminado:** 2026-12-21 (-03)
- **Tareas:** 2 de 2
- **Archivos:** 2 nuevos

## Qué se construyó

- `community_usage_control.sql`: una sola sentencia SELECT con `tenant_id = 1`, desde `CURRENT_DATE - 14` sin tope superior. Columnas: `dia`, `funcion`, `plataforma`, `personas`, `usos`, `ultimo_registro_utc`. La cabecera explica cómo leerla.
- `control-query.test.ts`: siembra con `recordCommunityUse`, ejecuta el archivo tal cual y afirma números exactos.

## Commits por tarea

1. **Tarea 1: consulta de control diaria y su test** - `471a5ca26` (feat)
2. **Tarea 2: cierre de la fase** - solo verificación, sin cambios de código (va en el commit de documentación)

## Verificación

Desde `el-templo-api/`, con los binarios de `./node_modules/.bin/`.

| Comando                                                                           | Resultado                                                                                          |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `tsc --noEmit`                                                                    | exit 0                                                                                             |
| `tsx src/db/scripts/lint-tenant.ts`                                               | exit 0, `DISCREPANCIAS: 0`                                                                         |
| `tsx src/db/scripts/lint-tenant.ts --base=$(git merge-base origin/master HEAD)`   | exit 0, `DISCREPANCIAS: 0`, allowlist sin cambios                                                  |
| `NODE_OPTIONS=--max-old-space-size=4096 tsc --noEmit -p tsconfig.test-check.json` | exit 2 por los 287 errores de la base; sin `heap out of memory`; ninguno en `test/community-usage` |
| `prettier --check test/community-usage/control-query.test.ts`                     | sin avisos                                                                                         |
| `vitest run test/community-usage/control-query.test.ts`                           | 5 de 5                                                                                             |
| Guards del SQL (`grep`)                                                           | ningún comentario con punto y coma, ninguna palabra de escritura, 1 sentencia                      |

**Comprobación de que el test detecta errores:** con `tenant_id > 0` y `COUNT(*)` puestos a propósito fallaron 3 de 5 (el de gimnasios, el de personas y usos y el guard estático). El archivo se restauró y se comparó byte a byte.

**No se corrió acá:** la suite completa (va en CI) ni la consulta contra producción o staging.

## Cierre de la fase

Todo contra `origin/master` después de `git fetch origin`, con diff de tres puntos.

| Chequeo                                                                                               | Resultado                                                  |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| REQ-12 y P-06: `git diff --stat origin/master...HEAD -- el-templo-app el-templo-admin el-templo-web`  | vacío                                                      |
| `git status --porcelain` de esas tres carpetas                                                        | vacío                                                      |
| REQ-10: tests existentes modificados, borrados o renombrados                                          | exactamente los cinco de tenancy del plan 01 (lista abajo) |
| `test/tenant-manifest.ts` (sin rutas nuevas)                                                          | sin cambios                                                |
| `package.json` y `pnpm-lock.yaml` (sin dependencias)                                                  | sin cambios                                                |
| T-11: `modules/encuentros/agora-seen.ts`                                                              | sin cambios                                                |
| P-02 y P-05: `process.env`, `isModuleEnabled`, `tenantSettings`, `barra` en `modules/community-usage` | sin resultados                                             |
| Archivos de la rama fuera de `el-templo-api/` y `.planning/`, `node_modules`, `.env`                  | ninguno                                                    |

Los cinco tests existentes modificados (solo conteos y listas de tablas):

- `el-templo-api/test/db/tenant-tables.test.ts`
- `el-templo-api/test/fixtures/second-tenant.ts`
- `el-templo-api/test/helpers.ts`
- `el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts`
- `el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts`

### T-12: número de migración 0395

- **Ramas:** 432 miradas (398 locales y 34 de `origin`). Una sola tiene un `0395_*.sql`: `feat/comunidad-analiticas`, la nuestra.
- **Worktrees:** 113 listados y 113 mirados en disco, con los archivos sin commitear (incluidos `/home/franco/projects/el-templo` y 3 que viven dentro). Ninguna ruta faltaba. El único `0395_*.sql` es `0395_community_usage_days.sql` de este worktree.
- **Resultado:** el número sigue libre, no se renombró nada. El tope de `origin/master` y de `origin/staging` es `0394_share_pieces_last_media.sql`.

## Requisitos y su test

Los archivos están en `el-templo-api/test/community-usage/` salvo que se diga otra cosa.

| Req    | Archivo                                                         | Test                                                                                                                                                                                                                       |
| ------ | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-01 | `agora-use.test.ts`                                             | «dos entradas el mismo día suman en una fila y al día siguiente nace otra»                                                                                                                                                 |
| REQ-02 | `olimpo-use.test.ts`                                            | «el pedido de la portada no deja fila», «$variante deja olimpo_detail», «abrir el desglose de una fila deja olimpo_breakdown»                                                                                              |
| REQ-03 | `agora-use.test.ts`                                             | «abrir un encuentro deja su id y ver la lista de próximos no», «el pedido que sigue a anotarse no cuenta como apertura», «el pedido que sigue a darse de baja tampoco, aunque el alta sea vieja»                           |
| REQ-04 | `gift-sheet-use.test.ts`                                        | «abrir la hoja sin regalar deja gift_sheet_open y ningún gift_given»                                                                                                                                                       |
| REQ-05 | `copied-events.test.ts`, `signup-use.test.ts`                   | «deja una fila list_open con ref 0...», «201, una fila gift_given para quien regala...», «%s deja %s con ref 0», «anotarse deja encuentro_signup con el id del encuentro», «darse de baja deja encuentro_leave con ese id» |
| REQ-06 | `record-use.test.ts`, `gift-sheet-use.test.ts`                  | «si cambia de teléfono, el uso nuevo lleva la plataforma nueva...», «la fila lleva la plataforma y la versión del último arranque»                                                                                         |
| REQ-07 | `record-use.test.ts`                                            | «sin ningún arranque con plataforma la fila queda como sin_dato y sin versión»                                                                                                                                             |
| REQ-08 | `record-use.test.ts` y los de cada ruta                         | «un coach no genera filas ni warns», más un caso de staff en `agora-use`, `olimpo-use`, `gift-sheet-use`, `copied-events` y `signup-use`                                                                                   |
| REQ-09 | `record-use.test.ts` y los de cada ruta                         | «si falla la lectura...», «si el insert lanza...», y los casos «con el registro cortado...» de cada ruta                                                                                                                   |
| REQ-10 | tests existentes de las rutas tocadas                           | pasaron sin cambios en los planes 02 y 03; el diff de este cierre confirma que no se editaron                                                                                                                              |
| REQ-11 | `record-use.test.ts`, `agora-use.test.ts`                       | «a las 23:30 de Buenos Aires el uso cae en ese día...», «a las 23:30 de la sede el uso cae en ese día»                                                                                                                     |
| REQ-12 | sin test                                                        | diff de la tabla de cierre                                                                                                                                                                                                 |
| REQ-13 | `record-use.test.ts`, `control-query.test.ts`, gates de tenancy | los tres casos «REQ-13» de `record-use`, «cuenta personas y usos por plataforma, sin el otro gimnasio», y `test/db/tenant-tables.test.ts`                                                                                  |
| REQ-14 | `control-query.test.ts` y paso manual (c)                       | los cuatro casos de la consulta y el guard estático. **Falta correrla en producción**                                                                                                                                      |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] La consulta habría mostrado la hora corrida según el cliente**

- **Found during:** Tarea 1
- **Issue:** el plan pedía `last_at` tal cual. `mysql2` con sus opciones por defecto (las de `el-templo-datos/scripts/query.mjs`) convierte un TIMESTAMP como hora local de la máquina, y una DATE podía verse como el día anterior en una máquina al este de UTC. Sale del comportamiento documentado del driver; no se reprodujo contra producción.
- **Fix:** `DATE_FORMAT` para `dia` y `ultimo_registro_utc`. No hay conversión de zona.
- **Files modified:** `el-templo-api/src/db/scripts/community_usage_control.sql:32` y `:37`
- **Commit:** `471a5ca26`

### Cambios de instrucciones respecto del plan

- En lugar de `npx --no-install` y `pnpm --dir el-templo-api lint:tenant` se usaron los binarios locales, y el `tsc` de tests con heap ampliado y salida a archivo.
- El plan dice no commitear el SUMMARY; el pedido de ejecución indicó lo contrario y se siguió el pedido.
- Tests de más respecto del plan: dos encuentros de la misma persona (distingue `COUNT(DISTINCT)` de `COUNT(*)`), orden por día y función, y el borde de 14 y 15 días.

**Total:** 1 arreglo automático. Sin cambios de alcance.

## Pendientes que no hace el ejecutor

|     | Qué                                                                                                                                                             | Quién                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| a   | Subir a staging y después a master (resolviendo el conflicto de `share/routes.ts`)                                                                              | Franco da el OK; push el orquestador |
| b   | La suite completa corre en CI al subir                                                                                                                          | CI; Franco informa el resultado      |
| c   | Al día siguiente del deploy, correr la consulta en producción y confirmar que aparecen el día y las funciones usadas. **REQ-14 recién se cumple con este paso** | Franco o el orquestador              |

### Comando para el paso (c)

Con el usuario de solo lectura (`datos_ro`), desde la raíz del repo que ya tenga el archivo. En una terminal:

```bash
cd /home/franco/projects/el-templo-datos && ./scripts/tunnel.sh
```

En otra:

```bash
SQL="$(cat el-templo-api/src/db/scripts/community_usage_control.sql)"
cd /home/franco/projects/el-templo-datos && node scripts/query.mjs "$SQL"
```

No se probó desde esta máquina: según las notas, el túnel tiene instalada la clave de Matías. Si no conecta, la alternativa es por SSH al servidor con la sesión en solo lectura (usa el usuario de la API, no `datos_ro`, y pide OK de Franco antes de conectarse):

```bash
{ printf 'SET SESSION TRANSACTION READ ONLY;\nSET SESSION max_execution_time=30000;\n'
  cat el-templo-api/src/db/scripts/community_usage_control.sql; } |
  ssh <usuario@servidor> 'set -a; . /var/www/api/.env.production 2>/dev/null; set +a; MYSQL_PWD="$DB_PASSWORD" mysql --table -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" eltemplo'
```

## Issues Encountered

- `test/aura/gifts-push.test.ts` falla en local 7 de 13 **también sobre `origin/master` sin nada de esta fase** (lo comprobó el orquestador en una copia limpia de `95791ea0e`). Es preexistente y ajeno; no se investigó ni se tocó. Anotado en `deferred-items.md`.
- Sigue sin medirse el costo de `loadUseContext` para un alumno con muchos arranques (nota del plan 01). La consulta de control no lo cubre; conviene mirar las consultas lentas después del deploy.

## Known Stubs

Ninguno.

## User Setup Required

Ninguno. Sin variables de entorno, flags ni migraciones nuevas. No se hizo push.

## Next Phase Readiness

- La fase queda lista para la verificación y para que Franco decida subirla.
- La 231 no depende de esta.

## Self-Check: PASSED

Los 2 archivos nuevos existen y el commit `471a5ca26` está en la rama.
