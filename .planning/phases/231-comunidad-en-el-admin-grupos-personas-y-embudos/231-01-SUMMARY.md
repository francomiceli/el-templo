---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 01
subsystem: api
tags: [analytics, comunidad, definiciones, tipos, sin-medir]
requires: []
provides:
  - modulo puro de definiciones de Comunidad (quincenas, grupos, franjas, sede, plan, plataforma, ajuste, marcas)
  - contrato de la respuesta (community-types) compartido por los planes 03 a 11
  - tabla unica de sin medir (T-06)
affects:
  [
    231-02,
    231-03,
    231-04,
    231-05,
    231-06,
    231-07,
    231-08,
    231-09,
    231-10,
    231-11,
  ]
key-files:
  created:
    - el-templo-api/src/modules/analytics/community-definitions.ts
    - el-templo-api/src/modules/analytics/community-types.ts
    - el-templo-api/src/modules/analytics/community-unmeasured.ts
    - el-templo-api/test/unit/community-definitions.test.ts
    - el-templo-api/test/unit/community-comparison.test.ts
  modified: []
decisions:
  - "markOf exige minPoints (sin valor por omision): SUSTAINED_MIN_POINTS en todo, SUSTAINED_MIN_POINTS_CUTS solo en los cortes"
  - "difference se calcula con las tasas sin redondear y se redondea una sola vez (9,96 es 10,0); no se resta pctExact"
  - "share.step tiene since null: ese paso no se registra, no es que falte tiempo"
metrics:
  tasks: 2
  files: 5
  commits: ["10c899d10", "88496bebb"]
  completed: 2026-12-22
---

# Phase 231 Plan 01: definiciones de Comunidad, contrato y sin medir Summary

Un solo modulo puro (sin base, reloj ni log) con todas las definiciones de la pantalla de Comunidad, la forma de la respuesta y la tabla unica de "sin medir", probados en sus bordes con 124 tests unitarios. Ninguna ruta ni pantalla cambio.

## Commits

| Tarea | Commit      | Contenido                                                                                                                                                                            |
| ----- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | `10c899d10` | `community-types.ts`, `community-definitions.ts` (quincenas, grupos, franjas, sede, plan, plataforma, cartel), `community-unmeasured.ts`, `community-definitions.test.ts` (89 tests) |
| 2     | `88496bebb` | `ratio`, `roundHalfUp`, `compareAdjusted`, `markOf`, constantes de umbral, `community-comparison.test.ts` (35 tests)                                                                 |

## Firmas exportadas

`community-types.ts` (solo tipos, tal cual el plan): `Ratio`, `AdjustedRate`, `StepValue`, `Unmeasured`, `Measured<T>`, `Mark`, `Comparison`, `Quincena`, `Scope`, `CommunityNumbersHeader`, `GroupKey`, `GroupsBlock`, `MovementBlock`, `TraitsBlock`, `NearBlock`, `ComebackBlock`, `GiftFunnelBlock`, `ListFunnelBlock`, `ShareFunnelBlock`, `EncuentrosBlock`, `CutPeriod`, `CutsBlock`, `PeopleList` y `CommunityNumbers`. `CommunityNumbers` es hoy un alias de `CommunityNumbersHeader` (una `interface` vacia que extiende a otra no pasa la regla de tipos vacios); el plan que sume el primer bloque lo vuelve `interface ... extends CommunityNumbersHeader { groups: GroupsBlock }`.

`community-definitions.ts`:

```ts
// constantes
FIRST_DATA_QUINCENA = "2026-11-23"; FIRST_SELECTABLE_QUINCENA = "2026-12-07"; QUINCENA_DAYS = 14
NEAR_MIN_ATTENDANCES = 3; WATCHER_MIN_ATTENDANCES = 5; APP_DAYS_TRAIT = 8
HABITUAL_CLASSES = 3; HABITUAL_PARTNERS = 3; SAME_TIME_MIN_ATTENDANCES = 3; SAME_TIME_SHARE = 0.6
PLAN_REFERENCE_OFFSET_DAYS = 7
SUSTAINED_MIN_POINTS = 10; SUSTAINED_MIN_POINTS_CUTS = 8; MIN_GROUP_SIZE = 30
// listas as const
GROUPS (key, label plural, singular, definition); ATTENDANCE_BANDS (key 1_2|3_4|5_6|7_plus, label, min)
TENURE_BANDS (key lt1m|1to3m|3to12m|gt12m, label, belowDays); PLAN_ROWS; PLATFORMS; MARKS
// funciones
groupOf(facts: { gave, openedList, openedApp }): GroupKey      hasAppGroup(group): boolean
quincenaLabel(start, end): string                              quincenaFrom(start): Quincena
previousQuincena({ start }): Quincena                          weeksOf({ start }): [{start,end},{start,end}]
isWithin(date, { start, end }): boolean                        closedQuincenas(today): Quincena[]   // la mas nueva primero
attendanceBand(n): AttendanceBandKey                           tenureDays(candidateDates, quincenaStart): number
tenureBand(days): TenureBandKey                                branchOfPeriod([{ branchId, sessionDate }]): number | null
planReferenceDay(quincenaStart): string                        subscriptionOn(subs: PlanSubscription[], day): PlanSubscription | null
planRowOf(sub | null, hasWellhubAttendance): PlanRowKey        platformOf({ loginPlatform, tokenPlatforms }): PlatformKey
consentOf(value): "accepted" | "declined" | "unanswered"
roundHalfUp(value, decimals): number                           ratio(numerator, denominator): Ratio
compareAdjusted<T>(group, rest, bandOf, has): Comparison | null
markOf({ current, previous, sizes, minPoints }): Mark
// tipos: GroupFacts, PlanSubscription, AttendanceBandKey, TenureBandKey, PlanRowKey, PlatformKey, ConsentState
```

`community-unmeasured.ts`: `UNMEASURED` (nueve claves), `unmeasured(key): Unmeasured`, `SHARE_SINCE = "2026-12-15"`, `USAGE_MEASUREMENT_SINCE = "2026-12-22"`, tipo `UnmeasuredKey`.

## Verificacion

- `tsc --noEmit` de la API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `tsconfig.test-check.json` con `--max-old-space-size=6144`: 287 errores viejos (los mismos de siempre), sin "heap out of memory" y ninguno en los cinco archivos de la fase.
- `vitest run --config vitest.config.unit.ts test/unit/community-definitions.test.ts`: 89 de 89. `.../community-comparison.test.ts`: 35 de 35. De a un archivo, en primer plano.
- La API no tiene config de eslint (solo prettier por lint-staged en el commit); los archivos quedaron formateados.
- Sin `any`, sin `console`, sin `new Date()` en el modulo; no importa `db`, `drizzle-orm` ni `fastify`.

### Mutaciones (28 en total, todas muertas, codigo restaurado y verificado con diff)

Reglas del plan: umbral 10 a 11 y a 9; umbral de cortes 8 a 9 y a 7; minimo 30 a 29 y a 31; `>=` por `>` en el umbral; marca sin redondear antes de comparar; redondeo sin el 1e-9; redondeo que corta en 0,49; mismo signo siempre verdadero; marca sin "pocos" cuando la diferencia es null; tasa de C cruda en vez de pesada por G (y otra pesando por personas de C); `excluded` siempre 0; no excluir franjas sin C; `pct` sin mitad hacia arriba; `difference` restando los `pctExact` ya redondeados. Bordes de las quincenas: cierre `<` por `<=`; antiguedad 30 a 31 y 365 a 364; plan 31 a 32 y 120 a 121; franja de 7 asistencias a 8; desempate de sede por id invertido; dia de referencia del plan 7 a 6; orden de los grupos; cancelada el dia de inicio.

Una mutacion sobrevivio y no era valida: sumar `weight` en vez de `g.people` daba lo mismo en el caso del test porque la segunda franja tenia casos 0. Se probaron dos mutaciones reales del mismo concepto (tasa cruda de C, peso por personas de C) y las dos fallan.

## Diferencias contra la maqueta

Estas son las diferencias que `231-HUMAN-UAT.md` (plan 11) tiene que copiar. La maqueta con datos reales (`m1_maqueta.py`) no tiene estas cuatro reglas de Claude del 22-12; los numeros de la pantalla van a diferir asi:

1. **Pais (D-23).** "Todas las sedes" son las del pais elegido, como en las otras pestanas de Analiticas. La maqueta sumaba Argentina y Espana (Barcelona incluida), asi que todos sus totales, grupos, embudos y cortes son mas altos que los de la pantalla cuando el pais es Argentina. Con Espana se ve solo Barcelona. Cambia: todo numero sin sede elegida.
2. **Compartir por personas (D-22).** En "Tu 2026" lo visto y lo compartido son filas distintas, asi que por pieza los pasos no encadenan. La maqueta contaba piezas; la pantalla cuenta personas, y cada paso exige el anterior. Cambia: todas las cifras de la tabla de Compartir (mas bajas) y desaparece el caso de "compartieron mas de lo que vieron". La pantalla dice que son personas.
3. **Mismo horario (D-24).** La maqueta usaba el id del horario, que cambia con el dia de la semana (una clase de las 19 lunes y otra de las 19 miercoles eran horarios distintos). La regla es: con 3 asistencias con horario o mas, el 60 % o mas empieza a la misma hora, sin importar el dia. Cambia: el porcentaje del rasgo "mismo horario" en Dan y Miran, en las dos quincenas, y con el, su marca. Los demas rasgos no cambian por esto.
4. **Redondeo (D-25).** La maqueta mostraba `Math.round` sobre un valor ya redondeado a un decimal (doble redondeo, 12,46 daba 12,5 y despues 13) y decidia "se sostiene" con la diferencia sin redondear (9,96 no pasaba). Ahora el porcentaje entero sale de la tasa exacta (12,46 es 12), la diferencia se redondea una vez a un decimal (mitad hacia arriba) y es esa la que se compara con 10 u 8: 9,96 es 10,0 y se sostiene. Cambia: algun porcentaje puede diferir en 1 punto de la maqueta, y un rasgo o corte que estaba en el borde puede pasar de "No se sostiene" a "Se sostiene".

Tambien cambia, sin ser una de las cuatro: la razon de "Encuentros" en "Que funcion hace volver" ya no dice "Hubo un solo encuentro" (dejaria de ser cierto con el proximo encuentro).

## Deviations from Plan

Ninguna que cambie lo pedido. Decisiones menores donde el plan dejaba margen:

1. **`share.step` con `since: null`.** El plan dice SHARE_SINCE "para compartir". La unica entrada de compartir con dato desde el 15-12 es `comeback.share`; `share.step` dice que la app no registra ese paso en esa pieza, y "desde cuando hay dato" no existe para algo que nunca se anota. Se dejo null. Si Franco prefiere SHARE_SINCE tambien ahi, es un cambio de una linea en `community-unmeasured.ts`.
2. **`since` de `comeback.encuentros`, `gift.sheet`, `encuentros.viewed`, `comeback.agora` y `comeback.olimpo`:** 2026-12-22 (lo que mide la fase 230). `encuentros.attended` y `encuentros.notice`: null.
3. **`CommunityNumbers` como alias** y no `interface ... extends` (ver arriba).
4. **Helpers agregados que el plan no listaba**, para no repetir logica en el servicio: `hasAppGroup` (PD-09, "con app" son los tres primeros grupos), `tenureDays` (PD-10, fecha mas temprana a primer dia de la quincena), `quincenaFrom`, `planReferenceDay` y la constante `PLAN_REFERENCE_OFFSET_DAYS`, `ConsentState` y `MARKS`.
5. **`markOf` exige `minPoints`.** El plan lo nombra en la firma; no se le puso valor por omision para que nadie olvide el 8 de los cortes.
6. **No se uso `mondayOf`.** Las quincenas se arman desde un ancla que ya es lunes (23-11 mas multiplos de 14), asi que alcanza con `addDays`. Los dias entre dos fechas salen de `daysBetween` de `subscriptions/month-end.ts` (puro y sin imports), no de aritmetica propia.
7. **Rama del commit:** el worktree esta en `feat/comunidad-analiticas` (la rama que indico el pedido), no en `worktree-agent-*`; no se aplico la verificacion de rama de agente porque la rama la fijo quien lanzo la ejecucion.
8. **Incidente propio de shell, ya limpio:** un `echo` con `->` en mi script de mutaciones redirigio la salida y creo cinco archivos sueltos (`<=`, `31`, `32`, `121`, `364`) en `el-templo-api/`. Se borraron antes de commitear; `git status` limpio.

## Indices

Ningun indice nuevo hace falta en este plan (modulo puro, sin consultas).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: modulos puros, sin rutas, base ni entrada del cliente. T-231-01: un solo modulo de definiciones. T-231-02: los nombres existen solo en `PeopleList`; ningun otro tipo del contrato tiene campos de persona.

## Lecciones para los planes siguientes

- **Importar de un solo lugar.** Servicio, listas y tests toman de `community-definitions.ts`: `groupOf`, `attendanceBand`, `tenureBand`, `branchOfPeriod`, `subscriptionOn` + `planRowOf`, `platformOf`, `consentOf`, `ratio`. No reescribir esas reglas en SQL ni en el servicio; lo que el SQL no pueda calcular se trae crudo (fechas, filas) y se decide con estas funciones.
- **`ratio(n, d)` para todo porcentaje**: `pct` null con denominador 0 (nunca `metricShape`, que da 0 %). El `pct` de un `Comparison` sale de la tasa exacta, no de `pctExact`.
- **`compareAdjusted(group, rest, bandOf, has)`**: para B-1 la clave de franja es asistencia y antiguedad juntas (por ejemplo `${attendanceBand(n)}|${tenureBand(d)}`); en el corte por antiguedad (D-13) solo asistencia. Devuelve null sin franjas en comun: tratarlo como "Son muy pocos" via `markOf` con `current` o `previous` null, y no mostrar ese rasgo (PD-15).
- **`markOf.sizes` son los grupos ENTEROS** (antes de excluir franjas) en las dos quincenas: cuatro numeros. `minPoints` siempre explicito: `SUSTAINED_MIN_POINTS` en B-1 y `SUSTAINED_MIN_POINTS_CUTS` solo en B-6. En los cortes, `few` es verdadero exactamente cuando `mark.code === "few"` (PD-15).
- **`closedQuincenas(today)`** recibe el dia local MAS ATRASADO de las sedes del alcance (PD-02) y devuelve la mas nueva primero. La del 23-11 tiene datos pero no se ofrece. En tests: `closedQuincenas(todayInTz(zona))`, nunca fechas fijas; el 22-12 devuelve solo la del 7-12 y la proxima se suma el lunes 21-12 cuando termine, es decir recien el 4-1.
- **`subscriptionOn` espera dias locales ya convertidos**, incluido `cancelledOn` (PD-03: pasar el instante de la baja por `todayInTz` de la sede de ficha antes). `planReferenceDay(quincena.start)` da el dia de referencia.
- **`platformOf` solo mira plataformas conocidas** (`android`, `ios`, `web`); un `member_logins.platform` vacio o raro cae a los tokens. Los tokens de avisos solo tienen `android` e `ios`.
- **`UNMEASURED`**: para sumar un "sin medir" nuevo se agrega una clave en la tabla; para medir uno que hoy no se mide, se cambia esa entrada y se suma la consulta (instruccion de la cabecera del archivo).
- **Entorno:** los tests unitarios corren con `vitest.config.unit.ts` (sin base) en milisegundos; la API no tiene eslint, solo prettier por lint-staged en el commit (reformatea y vuelve a stagear sin pedir nada). `tsconfig.test-check.json` da 287 errores viejos y ninguno en archivos de la fase: usar `NODE_OPTIONS=--max-old-space-size=6144` y comprobar que no diga "heap out of memory" antes de filtrar. En scripts de shell, un `->` o `>` dentro de un `echo` sin comillas escribe un archivo.

## Self-Check: PASSED

- Archivos creados: los cinco existen (`community-definitions.ts`, `community-types.ts`, `community-unmeasured.ts`, `community-definitions.test.ts`, `community-comparison.test.ts`).
- Commits `10c899d10` y `88496bebb` presentes en `feat/comunidad-analiticas`.
- Worktree limpio salvo este SUMMARY (sin commitear, por pedido).
