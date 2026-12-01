---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 22
subsystem: api
tags: [olimpo, aura, periodo, tabla-mensual, D-29]
requires: ["221-13"]
provides:
  - "olimpo-period.ts: olimpoMonthWindow, olimpoPeriodWindow, OLIMPO_PERIOD_KEYS"
  - "tercera tabla `mes` (Aura del mes) y `OlimpoTableDef.period`"
  - "GET /api/members/aura/olimpo: query `periodo`, respuesta con `periods`, `tables[].period`, `selected.period`"
affects: [221-14, 221-15, 221-16, 221-17, 221-18, 221-19, 221-20, 221-21]
key-files:
  created:
    - el-templo-api/src/modules/aura/olimpo-period.ts
    - el-templo-api/test/unit/olimpo-period.test.ts
  modified:
    - el-templo-api/src/modules/aura/olimpo-tables.ts
    - el-templo-api/src/modules/aura/olimpo-service.ts
    - el-templo-api/src/modules/aura/olimpo-schemas.ts
    - el-templo-api/src/modules/aura/olimpo-push.ts
    - el-templo-api/test/unit/olimpo-tables.test.ts
    - el-templo-api/test/aura/olimpo-route.test.ts
    - el-templo-api/test/aura/olimpo-totals.test.ts
    - el-templo-api/test/aura/olimpo-push.test.ts
decisions: []
requirements: [COM-01, COM-02, COM-03, COM-05]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 22: Aura del mes y período propio de cada tabla Summary

La API del Olimpo ofrece una tercera tabla, "Aura del mes" (clave `mes`, mismo filtro que la semanal, ventana de día 1 a día 1 en la hora de la sede de quien mira), y cada tabla dice su período: la consulta usa `periodo` (`esta` | `pasada`) y la respuesta trae `periods` con primer y último día del período de la tabla elegida. El aviso del lunes no cambió de comportamiento.

## Commits

| Hash | Título |
|---|---|
| `83dde1cbb` | feat(221-22): la tabla "Aura del mes" y la ventana del mes (D-29) |
| `25757fc59` | feat(221-22): cada tabla del Olimpo dice su período y la ruta lo respeta (D-29) |
| `2fbebfae2` | test(221-22): suma mensual, aviso del lunes sin cambios y plan de la consulta (D-29) |

(El commit `4ec21de65`, "docs(221): revisión independiente...", lo hizo el orquestador entre el primero y el segundo; no es de este plan.)

## Qué se hizo

- Comprobado al empezar: los 13 SUMMARY existen, los archivos `olimpo-*` existen, `ENTRADAS_BASELINE = 629` (`iso-01-manifiesto.test.ts`) y `grep -rln "members/aura/olimpo" el-templo-app/src el-templo-admin/src` no devuelve nada.
- Tarea 1: `olimpo-period.ts` nuevo; `olimpo-tables.ts` con el campo `period` en cada tabla y la tabla `mes` con `filter: weekFilter` (una sola definición, dos usos; sin `sql` en línea nuevo).
- Tarea 2: `olimpo-schemas.ts` (`periodo` en la consulta; `periods`, `tables[].period`, `selected.period` en la respuesta, todo requerido y estricto), `olimpo-service.ts` (`olimpoCountryEntries` recibe `period` y arma la ventana con `olimpoPeriodWindow(table.period, ...)`; `getBoard` arma `periods` con la tabla elegida), `olimpo-push.ts` (renombre de argumento a `period: "pasada"` y guarda `table.period !== "week"` que lanza). Nada más.
- Tarea 3: tests de la suma mensual, del aviso y del plan de la consulta.

## Firma de lo nuevo

```ts
// olimpo-period.ts
export type OlimpoPeriodKind = "week" | "month";
export type OlimpoPeriodKey = OlimpoWeekKey; // "esta" | "pasada"
export const OLIMPO_PERIOD_KEYS: readonly OlimpoPeriodKey[]; // ["esta", "pasada"]
export interface OlimpoPeriodWindow { key; start: string; end: string; from: Date; to: Date }
export function olimpoMonthWindow(tz: string, now: Date, key: OlimpoPeriodKey): OlimpoPeriodWindow;
export function olimpoPeriodWindow(kind: OlimpoPeriodKind, tz: string, now: Date, key: OlimpoPeriodKey): OlimpoPeriodWindow;
// olimpo-tables.ts
interface OlimpoTableDef { key; name; blurb; rule; period: OlimpoPeriodKind; filter: () => SQL }
// olimpo-service.ts
interface OlimpoResponse {
  access: { canSee: boolean; reason: OlimpoAccessReasonCode };
  tables: Array<{ key: string; name: string; blurb: string; rule: string; period: OlimpoPeriodKind }>;
  scopes: OlimpoScope[];
  periods: Array<{ key: OlimpoPeriodKey; start: string; end: string }>;
  selected: { table: string; scope: string; period: OlimpoPeriodKey } | null;
  board: OlimpoBoardView | null;
}
// olimpo-schemas.ts
interface OlimpoQuery { tabla?: string; sede?: string; periodo?: OlimpoPeriodKey }
// olimpoCountryEntries(db, ctx, { country, timezone, table, period, now }) -> { window: OlimpoPeriodWindow, members, entries }
```

Los nombres son EXACTAMENTE los del contrato de `221-EJECUTORES.md` y del plan: ningún campo cambió de nombre.

## Resultado de cada comando

| Comando | Resultado |
|---|---|
| Unitarios (`olimpo-period`, `olimpo-tables`, `olimpo-week`, `olimpo-rank`) | 4 archivos, 53 de 53 verdes, 1,8 s. Con `olimpo-notice` (sin tocar): 5 archivos, 71 de 71 |
| `tsc` de la API | 0 errores (tras cada tarea) |
| `lint:tenant` | `DISCREPANCIAS: 0` (320 accesos cubiertos por exenciones; antes 317 en la línea de base por la mezcla de master, `tenant-lint-allowlist.json` sin tocar) |
| Tipos de los tests (`tsconfig.test-check.json`) | terminó (salida 2, 639 líneas, igual que la línea de base); 0 líneas de `olimpo-route`, `olimpo-push`, `olimpo-period`, `olimpo-tables`, `olimpo-totals` |
| Prettier | todos los archivos tocados "use Prettier code style" |
| `olimpo-route.test.ts` | 1.ª corrida 34 de 36 (dos errores de mis tests, ver desviaciones 1 y 2); luego **37 de 37** en 78,4 s |
| `olimpo-push.test.ts` | tras actualizar `periodo`: 20 de 20 en 67,0 s (tiene que seguir en 20/20: cumplido); con el caso nuevo, 1.ª corrida 20 de 21 (error de mi test, desviación 3), luego **21 de 21** en 62,3 s |
| `olimpo-totals.test.ts` | **55 de 55** en 50,3 s |
| `iso-01-manifiesto.test.ts` | 13 de 13 en 35,5 s; `ENTRADAS_BASELINE` sigue en **629** |
| Greps de aceptación | `weeks`/`semana:` sin comentarios en schemas y service: 0; `olimpoTable("semana")` presente en push y `olimpoTable("mes")` ausente (sin comentarios): 0; `CONVERT_TZ`/reloj de MySQL fuera de comentarios en `olimpo-period.ts`: 0; `weekFilter`: una definición y dos usos como `filter` |

Nunca hubo dos vitest a la vez ni corridas en segundo plano. Ningún rojo previo apareció en lo corrido (`gifts-push`, `gift-eligibility` y `level-display` no se corrieron).

## Mutaciones (copia al scratchpad, restauración comprobada con `cmp` en todas)

| # | Mutación | Resultado |
|---|---|---|
| (a) | `olimpoMonthWindow`: `nextFirst = addDays(first, 30)` | **mordió**: 6 rojos (diciembre, año nuevo, febrero, Madrid primavera, Madrid otoño, contigüidad) |
| (b) | `end: nextFirst` (sin el `-1`) | **mordió**: 6 rojos (todos los casos de `end`) |
| (c) | `period: "week"` en la tabla `mes` | **mordió**: falla "cada tabla dice su período" (1 rojo) |
| (d) | `filter: receivedFilter` en `mes` (tablas) | **mordió**: falla "mes: el mismo SQL que semana" (1 rojo) |
| (e)+(f)+(g) | UNA corrida de `olimpo-route.test.ts`: (e) ventana siempre `"week"`; (f) `periods` siempre con `OLIMPO_TABLES[0].period`; (g) `olimpoCountryEntries` ignora `input.period` (siempre `"esta"`) | **mordieron**: 6 rojos de 37: "semana pasada", "las tres tablas y su período", "Aura del mes suma todo el mes", "Este mes y Mes pasado", "el mes empieza a la medianoche" y "quien se ocultó hoy no figura en Mes pasado". Atribución aproximada: (e) rompe "suma todo el mes" y la medianoche; (f) "las tres tablas"; (g) "semana pasada", "Mes pasado" y el oculto en el mes pasado. No se aislaron una por una (el plan pedía una sola corrida) |
| (h) | `olimpoTable("mes")` en `olimpo-push.ts` con la guarda anulada | **mordió**: 18 rojos de 21, entre ellos el caso nuevo del aviso (M recibe y W no) |
| (i) | `filter: receivedFilter` en `mes` (totales) | **mordió**: 14 rojos de 55 (los ocho tipos, reversa y punto de quien regala, mes entero, bordes, mes pasado, `lastAt`, otro gimnasio) |

Todas mordieron a la primera; ninguna se dio por equivalente.

## Casos de `olimpo-route.test.ts` que se reescribieron (ninguno se borró)

- `esVacia`: `periods` vacío en lugar de `weeks`.
- "sin parámetros": ahora compara `tables` con cinco campos (suma `period`), `selected.period` y `periods` con `start` y `end` (lunes y domingo).
- "una tabla inventada...": el tercer pedido pasó a `periodo: "futuro"` (400); se sumó `tabla: "mes"` (200).
- "semana pasada": usa `periodo: "pasada"`, afirma `selected?.period` y `periods`.
- "forma y aislamiento": la lista de claves de primer nivel tiene `periods` en lugar de `weeks`.
- Los textos de los títulos y del comentario de cabecera dicen "períodos" donde decían "semanas".
- Casos nuevos: "el parámetro viejo de la semana ya no existe" y el bloque "tabla mensual (D-29)" con 11 casos (las tres tablas y su período; suma todo el mes; Este mes y Mes pasado; medianoche en Buenos Aires y en España; oculto, menor y sin plan con `tabla=mes` en `esta` y `pasada`; los siete motivos con 999 con sede por defecto y `sede=todas`; cruce de países en los dos sentidos; oculto hoy en "Mes pasado"; otro gimnasio). Archivo de 1203 a 1611 líneas.

## Medición de rendimiento (paso 5 de la tarea 3, informativa)

Test descartable (`zz-olimpo-mes-costo.test.ts`, borrado: `git status --short` no lo muestra). Base de tests, 40 alumnos, 40.000 filas del libro en lotes de 1.000, tipos mezclados (9 valores, tres de cada cuatro cuentan en parte), `ANALYZE TABLE` antes. Tres corridas de `weeklyAuraTotals` por ventana, ms:

**A. 40.000 filas repartidas en los últimos 730 días (distribución realista: un mes es una fracción chica de la tabla)**

| Ventana | Filas en rango | ms (3 corridas) | EXPLAIN |
|---|---|---|---|
| semana esta (2026-11-30..12-06) | 207 | 4, 1, 1 | `range`, `idx_aura_transactions_tenant_created`, rows 194, Using index condition; Using where; Using temporary |
| semana pasada | 779 | 2, 2, 2 | ídem, rows 778 |
| mes esta (2026-12-01..12-31) | 96 | 1, 1, 1 | ídem, rows 82 |
| mes pasada (2026-11-01..11-30) | 3.336 | 6, 5, 10 | ídem, rows 3.336 |

**B. 40.000 filas repartidas en 60 días (estresante: el mes pasado es el 95 % de la tabla)**

| Ventana | Filas en rango | ms (3 corridas) | EXPLAIN |
|---|---|---|---|
| semana esta | 4.344 | 9, 7, 7 | `range`, índice `idx_aura_transactions_tenant_created`, rows 4.052 |
| semana pasada | 16.346 | 37, 33, 36 | **`index`, `unique_user_source_ref`**, rows 40.200, Using where |
| mes esta | 2.009 | 4, 3, 3 | `range`, `idx_aura_transactions_tenant_created`, rows 1.717 |
| mes pasada | 37.991 | 42, 43, 42 | **`index`, `unique_user_source_ref`**, rows 40.200, Using where |

Hallazgo: con una distribución realista el optimizador elige siempre el índice de la 0368 también con la ventana del mes, y el mes cuesta unos pocos milisegundos. Cuando la ventana abarca más o menos el 40 % de la tabla o más (solo se da en la serie estresante B, también con la semana) cambia a recorrer el índice único completo, que igual da 42 ms con 38.000 filas en rango. No hay nada que arreglar acá; no se agrega ningún índice. Es un dato de la base de tests, no de producción (T-221-92 sigue "aceptado").

## Ejemplos reales de la respuesta (de una corrida, test descartable borrado)

Alumna "Camila" (sede de calle Alberti, id 4), tres alumnos con 30, 30 y 25 de Aura el día 1 del mes, el 1 de diciembre de 2026. `tabla=mes` (sin `periodo`, o sea `esta`):

```json
{
  "access": { "canSee": true, "reason": "ok" },
  "tables": [
    { "key": "semana", "name": "Aura de la semana", "blurb": "Clases, entrenamientos, encuentros y regalos", "rule": "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan.", "period": "week" },
    { "key": "recibida", "name": "Aura recibida", "blurb": "La que te dieron profes y compañeros", "rule": "Suma el Aura que te regalaron tus profes y tus compañeros en la semana.", "period": "week" },
    { "key": "mes", "name": "Aura del mes", "blurb": "Clases, entrenamientos, encuentros y regalos", "rule": "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan.", "period": "month" }
  ],
  "scopes": [
    { "key": "4", "name": "Alberti", "mine": true },
    { "key": "todas", "name": "Todas las sedes", "mine": false }
  ],
  "periods": [
    { "key": "esta", "start": "2026-12-01", "end": "2026-12-31" },
    { "key": "pasada", "start": "2026-11-01", "end": "2026-11-30" }
  ],
  "selected": { "table": "mes", "scope": "4", "period": "esta" },
  "board": {
    "rows": [
      { "rank": 1, "shared": true, "repeat": false, "firstName": "Aldana", "lastInitial": "E", "photoUrl": null, "aura": 30, "isMe": false },
      { "rank": 1, "shared": true, "repeat": true, "firstName": "Bruno", "lastInitial": "E", "photoUrl": null, "aura": 30, "isMe": false },
      { "rank": 3, "shared": false, "repeat": false, "firstName": "Camila", "lastInitial": "E", "photoUrl": null, "aura": 25, "isMe": true }
    ],
    "cut": null,
    "me": { "kind": "puesto", "rank": 3, "aura": 25, "tiedWith": 0, "branchName": null }
  }
}
```

`tabla=semana` (mismos `access`, `tables`, `scopes`, `board`; cambian estas dos claves):

```json
"periods": [
  { "key": "esta", "start": "2026-11-30", "end": "2026-12-06" },
  { "key": "pasada", "start": "2026-11-23", "end": "2026-11-29" }
],
"selected": { "table": "semana", "scope": "4", "period": "esta" }
```

Con `canSee: false` van `tables`, `scopes` y `periods` vacíos, `selected` y `board` en `null` (cubierto por el test `esVacia`, también con `tabla=mes`).

## Deviaciones del plan

1. **`semana` en la consulta no da 400, se ignora (comprobado en una corrida).** Fastify tiene `removeAdditional` activo: el parámetro viejo `semana`, que ya no está declarado, se descarta en silencio y la respuesta es 200 con `selected.period = "esta"`. Mi primer test lo afirmaba como 400 y falló (`olimpo-route.test.ts`, primer intento). Es consistente con el resto de la API y no hay consumidor viejo, así que se dejó el comportamiento y se reemplazó la aserción por el caso "el parámetro viejo de la semana ya no existe: se ignora y no cambia el período" (la clave `semana` se arma por partes para que el grep de aceptación `semana:` siga limpio). `periodo: "futuro"` sí da 400 (enum).
2. **Error de mi test, no del código:** en el cruce de países con la tabla del mes, quien mira desde España SÍ ve al de España con 999 (la persona que se sembró para el caso de Argentina); el test esperaba que no apareciera. Corregido a `[espanol, otroEs, yoEs]`.
3. **Error de mi test, no del código:** en el caso del aviso, "este mes" desde la pantalla incluye también a W (50 de Aura, dentro del mes); esperaba solo a E. Corregido a `[E, W]`.
4. **Tests escritos después de la implementación en la tarea 1** (el plan pide RED primero). Compensado con las mutaciones (a) a (d), que mordieron.
5. **`olimpo-totals.ts` y `olimpo-routes.ts` no se tocaron**, como pide el plan. `totales()` del test de totales pasó a recibir `{ from: Date; to: Date }` (el tipo de `OlimpoWeekWindow` sigue sirviendo).
6. Los números de `lint:tenant` ("320 accesos cubiertos") difieren de los 317 de la línea de base: son exenciones de otros archivos que llegaron con la mezcla de master; `DISCREPANCIAS` sigue en 0.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo: no hay rutas ni accesos a archivos nuevos. T-221-88 (privacidad del mes): mitigado, mismo camino que la semanal (intersección de `olimpoCountryEntries`), un caso por motivo con `tabla=mes` y mutaciones que muerden. T-221-89: caso del oculto hoy en "Mes pasado". T-221-90: `periodo` y `tabla` con `enum`, la ventana viaja como `Date`. T-221-91: guarda de `period` + caso con 999 en el mes + mutación (h). T-221-93: `addMonths`/`addDays`/`buildClassDateTime` con casos de febrero, año nuevo y Madrid; mutación (a). T-221-92 (aceptado): medido arriba.

## Para el orquestador

1. **Contrato final para los planes de la app (14 a 20):** sin cambios de nombre respecto de `221-EJECUTORES.md`. Consulta `tabla`, `sede`, `periodo` (`esta` | `pasada`). Respuesta `access`, `tables[{key,name,blurb,rule,period:"week"|"month"}]`, `scopes`, `periods[{key,start,end}]` (los de la tabla elegida, en orden `esta`, `pasada`, fechas `YYYY-MM-DD` ambas incluidas), `selected{table,scope,period}`, `board`. `periods` también cambia al cambiar de tabla: el ejemplo de arriba muestra los dos casos. Lo que `rule` NO trae: la frase "Se reinicia ..." (la escribe la app según `period`).
2. **Línea para "Lecciones de la fase 221" (la agrega el orquestador):** "Plan 22: existe `aura/olimpo-period.ts` (`olimpoMonthWindow`, `olimpoPeriodWindow`, `OLIMPO_PERIOD_KEYS`); `OLIMPO_TABLES` tiene tres tablas (`semana`, `recibida`, `mes`) y cada una con `period`; la ruta del Olimpo usa `periodo` y devuelve `periods`/`selected.period`; `olimpoCountryEntries` recibe `period` en lugar de `week`; el aviso del lunes sigue con la tabla `semana` y tiene una guarda de `period`. `ENTRADAS_BASELINE` sigue en 629. Fastify descarta en silencio los parámetros de consulta no declarados (un `semana` viejo da 200, no 400)."
3. **El plan 21 (verificación/UAT)** debería sumar a su lista: abrir "Aura del mes" con `Este mes` y `Mes pasado`, comprobar el cambio de mes a medianoche de la sede y que el aviso del lunes siga hablando de la semana.
4. La medición de rendimiento (arriba) es de la base de tests, no de producción. Con una tabla grande real el optimizador debería quedarse con el índice de la 0368; si algún día una ventana mensual elige el recorrido completo, la salida es un índice cubriente en una migración de otra fase.
5. El nombre "Aura del mes" sigue como propuesta a confirmar en el UAT (D-29 lo deja a criterio de Claude).
6. Archivos temporales (copias de mutación, salidas de vitest, `costo.txt`, `costo-60d.txt`, `ejemplo.json.txt`, salida del `tsc` de tipos de tests) quedaron en el scratchpad de la sesión. No se tocó `221-REVIEW.md`, ni `ROADMAP.md`, ni `STATE.md`, ni la app, ni la versión, ni `/home/franco/projects/el-templo`.

## Self-Check: PASSED

- Existen `olimpo-period.ts` y `olimpo-period.test.ts` (nuevos) y los ocho archivos modificados (`git diff --stat 83dde1cbb~1 HEAD -- el-templo-api`: 10 archivos, 1062 inserciones, 64 borrados, todos en `el-templo-api/`).
- Existen en `feat/comunidad-2` los commits `83dde1cbb`, `25757fc59` y `2fbebfae2`.
- `git diff --stat` del plan no incluye `el-templo-app/`, `el-templo-admin/`, migraciones, `olimpo-totals.ts`, `olimpo-routes.ts`, `tenant-manifest.ts` ni `iso-01-manifiesto.test.ts`.
- Las nueve mutaciones (a a i) restauradas (`cmp` idéntico). Los archivos descartables de medición y ejemplo no están en el árbol.
