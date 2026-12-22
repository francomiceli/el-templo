---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 07
subsystem: analytics / verificación independiente
tags: [verificacion, sql, comparador, p-07, t-03, req-16]
requires: [231-06]
provides:
  - comparador sin base (renderSql, flattenNumbers, compareNumbers) y su CLI
  - base común _personas.sql y cuatro consultas (grupos, movimiento, a un paso, vuelta)
  - datos de prueba repetibles y test que exige cero diferencias
affects: [231-08]
key-files:
  created:
    - el-templo-api/src/db/scripts/community_verification/compare-lib.ts
    - el-templo-api/src/db/scripts/community_verification/compare.ts
    - el-templo-api/src/db/scripts/community_verification/_personas.sql
    - el-templo-api/src/db/scripts/community_verification/01_grupos.sql
    - el-templo-api/src/db/scripts/community_verification/02_movimiento.sql
    - el-templo-api/src/db/scripts/community_verification/03_a_un_paso.sql
    - el-templo-api/src/db/scripts/community_verification/04_vuelta.sql
    - el-templo-api/test/unit/community-verification-lib.test.ts
    - el-templo-api/test/analytics/_community-verification-dataset.ts
    - el-templo-api/test/analytics/community-verification.test.ts
metrics:
  commits: [c8a9583e9, 769600a3c, 0898c2b1e]
  tests: "unit 24/24, integración 17 pasan y 1 se saltea (quincena anterior elegida: hoy hay una sola opción)"
---

# Fase 231 Plan 07: primera mitad de la verificación independiente

Cuatro bloques (grupos, movimiento, a un paso, vuelta) coinciden exacto con consultas escritas aparte: **cero diferencias** en Argentina, una sede, España y una sede vacía. 75 números comparados en Argentina (26 grupos, 23 movimiento, 8 a un paso, 18 vuelta, con sus `pct` recalculados) más los chequeos `control.*`.

## No se leyó nada prohibido

No se abrió, buscó ni citó `community-*.ts` del módulo analytics, `community-(definitions|comparison).test.ts` ni los SUMMARY 02 a 05. Sí se vio, por ser permitido o sin contenido del servicio: 231-CONTEXT.md, `reglas`/`precisiones`/`interfaces` del plan 01, el SUMMARY 06 (el ejemplo de respuesta; por el offset de lectura entraron 7 líneas de arriba de ese apartado: resultados de un test y la nota "con una sede de España hace falta `quincena: cur.start`"), `routes.ts` y `schemas.ts` (firma de la ruta y forma de la respuesta), los schemas Drizzle, `_community-fixtures.ts`, y solo los primeros ~90 renglones de `community-groups.test.ts` y el `beforeAll`/`afterAll` de `community-access.test.ts` (patrón de siembra y limpieza). Ninguno muestra reglas del servicio.

## Firmas

- `renderSql(name, {start, branchId, country}, dir?)`, `renderPersonas(...)`, `rowsToMap`, `parseTsv` (salta la cabecera `clave valor`).
- `flattenNumbers(json): Map<ruta, número>` (elementos de lista por `key`, sin `scope`/textos/null, de los booleanos solo `worst` y `few`), `flattenMarks(json)`.
- `compareNumbers(respuesta, consulta, {pending?, marks?}) -> {diffs, compared, recalculated, pending, controls}`. Clases de diferencia: `value`, `no_query`, `no_number`, `control`, `mark`, `few`, `worst`, `sizes`.
- `compare.ts`: `--json` y `--runner`; `verifyResponse(json, runSql)` y `paramsFromResponse(json)` exportadas; salida 0, 1 o 2. Probado a mano con un runner de mentira (exit 0, 1 y 2).
- Dataset: `planDataset(seed)` (puro), `seedDataset(app)`, `planCounts`, `idOf`, `PLAN_08_GAPS`, `VERIFICATION_SEED = 231007`.

## Regla de claves

`clave` = ruta del número en el JSON, con los elementos de lista por su `key` (`groups.items.gives.current.numerator`, `movement.rows.gives.cells.watches.count`, `near.rows.accepted.current`, `comeback.rows.list.dropped.numerator`; las filas medidas de la vuelta son `list` y `gift`). Las consultas no traen los `pct` (los recalcula el comparador; si hay `pctExact` al lado sí se traen). Filas auxiliares: `control.*` (deben dar 0, se repiten en cada archivo y vale el peor) y `tam.<fila>.<current|previous>.<group|rest>` (tamaños para recalcular `mark.code` y `few`; las diferencias salen de `<fila>.<período>.difference` o `.comparison.difference`).

## CTE de `_personas.sql`

`quincenas` (act/ant) · `zonas` (Buenos Aires -3 y Madrid +1/+2 por 10 tramos, 2024 hasta el 29-oct-2028) · `alumnos` (member sin borrar, con zona de la sede de ficha) · `asist` · `asist_n` · `sede_q` (más asistencias, última, id menor) · `dias_login`, `dias_lista` (primera y última apertura), `dias_regalo` (por `created_at`, con dos días de margen) · `dias_app` · `dados` y `recibidos` (por fecha de la clase) · `personas` (grupo, asistencias, sede, país, cartel, recibió hasta el cierre, `ok` de alcance) · `control` (`sedes_sin_zona`, `zonas_vencidas`).

## Números que faltan cubrir (plan 08)

Declarados en `PENDING_BLOCKS` y listados en la salida del comparador (593 en Argentina con estos datos): `traits` 164, `cuts` 310, `giftFunnel` 63, `listFunnel` 33, `shareFunnel` 23, `encuentros` 0 (no hay encuentros sembrados). Las marcas, `few` y `worst` de esos bloques se declaran pendientes; en cuanto la consulta cubre el bloque se recalculan con `tam.*` y `lost`. El plan 08 vacía `PENDING_BLOCKS`. Huecos de datos: `PLAN_08_GAPS`.

## Diferencias que aparecieron

Entre el servicio y las consultas: **ninguna** (los cuatro bloques coincidieron en la primera corrida con datos). Las que aparecieron en el camino eran del propio comparador y de los tests:

1. `control.*` repetido en cada archivo lo tomaba como clave duplicada: ahora vale el peor valor.
2. Las marcas/`few`/`worst` de bloques sin consulta daban diferencias falsas: ahora se declaran pendientes.
3. En el test de tramos, el instante `hasta` del último tramo de Madrid no tiene tramo (el extremo es exclusivo).
4. El chequeo "sin división" veía el `/` de `Europe/Madrid`: ahora ignora los textos entre comillas.

## Desviaciones

- **[Rule 1 - Bug del comparador]** puntos 1 y 2 de arriba, corregidos con test unitario nuevo.
- Dentro de `_personas.sql` la tabla de zonas arranca en 2024 y no antes: ningún ingreso se mira sin límite hacia atrás en estos cuatro bloques (D-21 es del plan 08, que tendrá que ampliar la tabla o acotar).
- El filtro por sede (`{{sede}}`) ignora el país cuando hay sede; `compare.ts` usa `AR` si el JSON de una sede no trae país.
- La prueba "quincena anterior como elegida" se saltea hoy (22-12): `closedQuincenas` ofrece una sola. Corre sola cuando haya dos.

## Mutaciones (5 distintas, más una repetición)

| #   | Mutación                                     | Resultado                                                                                                                                                                                      |
| --- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `a.tenant_id = 1` -> `1 = 1` en `asist`      | atrapada (1 número de la vuelta) con la primera siembra; con el dataset final NO: el `JOIN branches ... tenant_id = 1` de `personas` la tapa. Defensa doble, el chequeo estático exige las dos |
| 2   | ingresos por día UTC en vez de la zona       | atrapada (12+ diferencias en grupos y movimiento)                                                                                                                                              |
| 3   | `l.tenant_id = 1` -> `1 = 1` en `dias_login` | atrapada (app_only y no_app)                                                                                                                                                                   |
| 4   | desempate de sede por asistencia más vieja   | atrapada con una sede elegida                                                                                                                                                                  |
| 5   | `recibidos` sin tope de fecha                | atrapada (`near.rows.watchers.previous` 5 contra 7)                                                                                                                                            |

Además, el test mueve un regalo 30 días entre la respuesta y la consulta y exige la diferencia en `groups.items.gives.current.numerator`. Código restaurado y verificado con `diff` tras cada una.

## Mínimos de los datos de prueba (Argentina, 22-12)

dan 34/31 y miran 35/41 (actual/anterior); 16 celdas de movimiento con 4 a 15 personas; a un paso 7/1, 11/10, 3/7, 6/4; vuelta lista 11 de 15 y regalo 10 de 15. Cuenta como "al menos 30" con poco margen en `gives` anterior (31): si alguien cambia la semilla, revisar.

## Lecciones para los planes siguientes

- La sesión del MySQL de tests está en -03 (zona del sistema): las consultas no usan `UNIX_TIMESTAMP`, `NOW()` ni `CONVERT_TZ`, solo aritmética sobre la columna, así que dan igual en una sesión UTC.
- Cada `JOIN` a una tabla de la base necesita su `tenant_id = 1` aunque otro `JOIN` posterior ya lo filtre: el segundo gimnasio de los datos de prueba detecta solo el primero que no lo tenga.
- Dos clases de filas auxiliares (`tam.*` y `control.*`) quedan fuera de la comparación 1 a 1: el plan 08 tiene que emitir `tam.<fila>.<período>.group|rest` para cada rasgo y corte, y `lost` por paso.
- Para D-21 (tiene la app alguna vez, sin límite hacia atrás) hay que acotar o extender `zonas`: hoy empieza en 2024. Hay tres personas sembradas para eso (`app solo meses antes`, `el día siguiente al cierre`, `dos días después del cierre`).
- `verifyResponse` es la misma ruta que usa el CLI: los tests pasan por ella, así que un cambio en `compare.ts` se prueba.
- Un grupo de claves que el servicio devuelve con `null` desaparece del aplanado: el comparador recalcula el `pct` desde la base del numerador, así que un `pct` que falta también se ve.

## Self-Check: PASSED

Commits `c8a9583e9`, `769600a3c` y `0898c2b1e` presentes; los diez archivos existen; ningún commit toca `el-templo-api/src/modules`; `tsc` sin errores; prettier limpio en los archivos del plan; búsqueda de IP, `.pem` y `ssh ` sin resultados; worktree limpio salvo este SUMMARY.
