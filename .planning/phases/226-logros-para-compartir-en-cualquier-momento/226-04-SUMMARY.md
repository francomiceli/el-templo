---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 04
subsystem: api
tags: [olimpo, podiums, integration-test, mysql, tenancy, timezones]
requires: ["226-02", "226-03"]
provides:
  - "test/aura/olimpo-podium-close.test.ts: integración del cierre de podios contra MySQL (20 it, corre en CI)"
affects: [226-05]
key-files:
  created:
    - el-templo-api/test/aura/olimpo-podium-close.test.ts
  modified: []
key-decisions:
  - "El caso del «Aura recibida no cuenta» se reescribió: la tabla sumada SÍ incluye el regalo recibido (como la pantalla). Lo que se prueba es que el podio sale de la tabla sumada y no de la de recibida"
metrics:
  tasks: 1
  commits: 1
---

# Phase 226 Plan 04: Integración del cierre de podios Summary

Un único archivo de test, `el-templo-api/test/aura/olimpo-podium-close.test.ts` (20 `it`, 11 `describe`), que llama a `runOlimpoPodiumClose` con las dependencias de verdad contra MySQL y compara el podio guardado con `OlimpoService.getBoard` (período `pasada`, la sede). **NO CORRIDO LOCAL: necesita MySQL y corre en CI.** Ni una línea de código de producción.

## Commit

| Commit | Mensaje |
| ------ | ------- |
| `0455ef404` | test(226-04): integración del cierre de podios (corre en CI) |

Más el commit de este resumen.

## Cómo está armado (para que falle por la razón correcta)

- Imita `test/aura/olimpo-push.test.ts`: `createTestApp`, `cleanAllTestData` en `beforeEach`, `seedMemberWithPlan` / `seedActiveMember` / `firstBranch` / `ENC_CTX`, perfiles «Acepto» con `COMMUNITY_CONSENT_CURRENT_VERSION`, `createStaffUser` para el equipo, `setModuleFlag`, `seedSecondTenant` / `limpiarSegundoGimnasio`. Ningún id de `users` fijo (0 coincidencias de `userId: <número>`): los alumnos salen de los fixtures y las aserciones usan `persona.id`.
- Fechas: el `now` de cada test es `new Date()` y se inyecta SIEMPRE al cierre, a `getBoard` y a las ventanas. Cada ventana es `olimpoPeriodWindow(kind, <zona de la sede del alumno>, now, 'pasada')`; el Aura se siembra un minuto después de `window.from` de la zona del alumno. Cero fechas literales, cero `toISOString`. La fecha de estreno se FIJA en cada test con `tenant_settings` (o se borra) y en `beforeEach`/`afterEach` se borran `achievements.launch_date` y `olimpo.podium_closed.%`.
- Logger: un `Proxy` sobre `app.log` que anota los `log.error` y deja pasar el resto. El cierre se traga el error de un período y sigue; sin esto un fallo de SQL se vería solo como «faltan filas». `correr()` exige `errores = []` salvo en la corrida concurrente.
- Sedes y zonas propias del archivo (creadas en `beforeAll`, borradas en `afterAll`): una segunda sede del mismo país y zona que la primera (`T22604-A2`), una de Madrid (`ES`) y una de Auckland (`NZ`).
- El estreno por defecto de cada test es `window.start` de la semana (o del mes) cerrada.

## Casos y qué rompería cada uno

| # | Caso (`describe` → `it`) | Qué lo haría fallar |
| - | ------------------------ | ------------------- |
| 1 | semana: guarda a los tres primeros (30, 30, 20; el 10 y el 5 no) con `period_kind`, lunes, sede, Aura y `tenant_id` | Un cierre que guarde a todos o a más de 3, no guarde empates como 1, 1, 3, escriba otro `period_start` (por ejemplo el de la semana en curso) o la sede equivocada. |
| 2 | semana: el podio guardado coincide con `getBoard(tabla semana, pasada, sede)` (puestos 1 a 3, mismos nombres, mismas Auras), mirado desde dos alumnos | Un cierre que calcule distinto a la pantalla (otra tabla, otro desempate, ventana distinta, Aura de otra semana). Es la prueba de «no se copia el cálculo». |
| 3 | semana: solo cuenta la ventana cerrada. Movimientos a `to - 1 min` (cuenta), exactamente en `to` (no), a `from - 1 min` (no) y en la semana en curso (no) | Una ventana abierta por los dos lados, con `<=` en `to`, con `esta` en vez de `pasada` (mutación (c) del plan 03), o el instante `to` mal incluido. |
| 4 | mes: filas `month`, `period_start` día 1, marca del mes = día 1, y coincide con `getBoard(tabla mes, pasada)` | Un cierre que use la tabla de la semana para el mes, el mes en curso, o no marque el mes. |
| 5 | un movimiento de la semana EN CURSO no cuenta (quien solo tiene eso no aparece) | Un cierre que sume la semana `esta` o ignore `window.to`. |
| 6 | D-07: el podio sale de la tabla SUMADA (40 de asistencia + 30 de regalo = 70 va primero); la tabla `recibida` es otra lista (solo 30) y distinta del podio; solo existen filas `week`/`month` | Un cierre que use `recibida`/`recibida_mes` (sacaría 30 y dejaría afuera al de solo asistencia) o que guarde un tipo de período nuevo. |
| 7 | dos sedes del mismo país y zona: cada una con su podio (3 + 2 filas); el 4.º (70) de una no entra aunque supere al 1.º (20) de la otra; cada sede coincide con `getBoard` de un alumno de esa sede | Un cierre que rankee el país entero (el de 20 quedaría 5.º y no se guardaría), que mezcle sedes, o que guarde `branch_id` equivocado. |
| 8 | privacidad: oculto (999), menor (998), sin plan en vigor (997) y del equipo (996) NO quedan guardados; el podio se completa con los tres visibles de 30, 20 y 10; el cuarto visible tampoco | Un cierre que saltee la compuerta `olimpoMemberRows` (consultar el libro de Aura sin cruzar con quien puede figurar). Cada motivo tiene su `expect` con mensaje. |
| 9 | estreno = día siguiente al `end` de la semana: no se guarda y la marca no se escribe; la fecha de estreno no se pisa | Un cierre que ignore el estreno, que compare el estreno al revés (guardaría el período ya cerrado) o que marque sin guardar. |
| 10 | estreno = el último día de la semana cerrada: se guarda | Un borde exclusivo (`closedEnd > launch`). |
| 11 | estreno a mitad de la semana cerrada: se guarda (el período en curso el día del estreno cuenta) | Comparar contra `start` en vez de `end`. |
| 12 | sin fecha de estreno: la primera corrida la ESCRIBE (valor = el «hoy» más temprano entre las zonas de las sedes, calculado con `todayInTz` y el mismo `now`), no guarda el período ya cerrado; moviéndola a otro día, la corrida siguiente no la pisa | Un cierre que no escriba el estreno, que use el día UTC, que guarde períodos cerrados antes del estreno o que pise la fecha existente. |
| 13 | dos corridas seguidas: mismos `id` de fila y la segunda devuelve `{ periods: 0, rows: 0 }` | Falta de marca o de UNIQUE (duplicaría), o un `onDuplicateKeyUpdate` que reescriba la fila. |
| 14 | dos corridas a la vez (`Promise.all`): 3 filas, un alumno por fila, marca = lunes cerrado, ninguna excepción | Una condición de carrera que duplique o lance. Los errores logueados se toleran en este caso (un bloqueo perdido lo repite el próximo tick). |
| 15 | marca: vale el lunes cerrado; con la marca puesta y sin filas NO se recalcula; sin marca se vuelve a guardar; repetir sin marca no duplica ni cambia los `id` | Una marca que no avance, que no mande, que avance antes de guardar o que retroceda. |
| 16 | gamificación apagada (`setModuleFlag`): `{ periods: 0, rows: 0 }`, sin filas, sin marca, pero la fecha de estreno queda escrita | Cortar por el módulo ANTES de fijar el estreno (mutación (b) del plan 03), o guardar igual. |
| 17 | zona propia: Madrid (`ES`) guarda con el lunes de SU zona, y Buenos Aires con el suyo; marcas por país y zona; coincide con `getBoard` de la sede de España | Un cierre que use una sola zona para todo (con los lunes distintos, el Aura de una caería fuera de la ventana) o mezcle países. |
| 18 | domingo de Buenos Aires a las 12:00 (el `now` se calcula con `dowInTz` y `buildClassDateTime`, no es una fecha fija): Auckland ya está en el lunes siguiente, su semana cerrada empieza 7 días después; cada zona guarda la suya (precondición verificada con `expect`) | Usar la ventana de una zona para la otra: el Aura del alumno de Auckland (o el de Buenos Aires) quedaría fuera y la fila no aparecería. Verificado con un script aparte que el domingo de Buenos Aires cae siempre en lunes de Auckland (+7 días) en 400 días seguidos, con los cambios de hora incluidos. |
| 19 | otro gimnasio: el cierre del 1 no escribe filas con `tenant_id` del 2 y no mueve su puesto (el del 2 tiene 999, el del 1 sigue en puesto 1 con 30); el cierre del 2 escribe solo con su `tenant_id` y deja intactas las filas del 1; marcas separadas | Una consulta sin `tenantWhere`/`tenantValues`: el 999 del otro gimnasio correría el puesto del primero o cruzaría filas. |
| 20 | `readUserPodiums`: orden de más nuevo a más viejo, a igual fecha el mes antes que la semana (se busca un mes que empieza en lunes, derivado de `now`), `end` correcto (lunes + 6 y último día del mes) y nada de otro alumno ni de quien no tiene | Un `ORDER BY` mal, un `end` mal calculado, o una lectura que no filtre por alumno. |

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `<automated>` del plan (greps: `it(` >= 15 → **20**, `getBoard(`, `Promise.all`, `limpiarSegundoGimnasio`, ids literales **0**, fechas literales **0**) | OK |
| Prettier (`--check` del archivo) | limpio |
| `check.sh api` | `api total 5 nuevos 0` |
| Tipado de los tests: `NODE_OPTIONS=--max-old-space-size=8192 tsc -p tsconfig.test-check.json --noEmit` (el archivo está en el programa) | **0 errores en `olimpo-podium-close.test.ts`** |
| Integración contra MySQL | **no corrido local: corre en CI** |

`check.sh api` usa `tsconfig.json`, que solo incluye `src/**/*`: NO tipa los tests. Por eso el tipado del archivo se verificó aparte con `tsconfig.test-check.json` (284 errores de todo el repo, ninguno en este archivo).

## Supuestos

- El plan decía «estreno = `window.start` salvo donde el caso diga otra cosa»: en los tests del mes el estreno es el inicio del MES cerrado, en los de la semana el del lunes cerrado. Los tests de la semana solo miran filas `week` (según la fecha del calendario el mes cerrado puede o no guardarse; no importa).
- El plan pedía que la corrida concurrente fuera «sin error». Como el cierre captura y registra el error de un período, se exige que no haya filas repetidas ni excepción, y se toleran errores logueados en ese caso solo. Si en CI aparece un bloqueo (deadlock) repetido, mirar acá primero.
- Las sedes de Madrid, Auckland y la segunda de Buenos Aires se crean con `tenantValues(ENC_CTX, …)` y códigos `T22604-*`, y se borran en `afterAll`.
- Para el 18 se agregó una sede en Auckland (país `NZ`), además de la de Madrid del plan, por el pedido del orquestador (domingo de otra zona).

## Deviations from Plan

**1. [Premisa del plan contradice el código] Caso 5 del plan (Aura recibida)**
- **Plan:** «un alumno con 100 de regalo recibido y nada sumado no queda; con 100 recibido y 5 sumado entra con `aura` 5».
- **Realidad:** `OLIMPO_WEEK_SOURCES` (`olimpo-tables.ts`) incluye `social`, y la tabla sumada dice «Toda el Aura ... y la que te regalan». El regalo recibido SÍ cuenta en la tabla sumada de la pantalla (lo que no cuenta para el punto del que regala es la tabla de recibida; el punto de quien regala sí entra en sumada). Como el cierre reutiliza esa misma tabla (`PODIUM_TABLE_KEY` semana/mes), el cierre se comporta como la pantalla y el caso del plan, escrito literal, fallaría en CI por culpa del test, no del código.
- **Qué se hizo:** D-07 se interpretó como «el podio de las tablas de recibida no se guarda»: el caso 6 prueba que el podio sale de la tabla sumada (con el regalo adentro), que es distinto de la tabla de recibida, y que no se guarda ningún otro tipo de período.
- **Para decidir (no bloquea):** si Franco quisiera que el regalo recibido NO cuente en el podio, no es un cambio del test sino del cierre (y entonces dejaría de coincidir con la pantalla). Hoy el cierre y la pantalla son iguales.

**2. [Rule 3 - bloqueante menor] El tipado de los tests no lo cubre `check.sh api`**
- El plan y el prompt dan por hecho que `check.sh api` tipa los tests. No es así (ver arriba). Se tipó con `tsconfig.test-check.json`.

## Bugs o sorpresas

- **Plan 03, test unitario (no corregido, fuera del alcance):** `tsc -p tsconfig.test-check.json` marca 2 errores en `el-templo-api/test/unit/olimpo-podium-close.test.ts`: `(289,42) TS7006 Parameter 'r' implicitly has an 'any' type` y `(438,31) TS2835 Relative import paths need explicit file extensions` (el `await import("../../src/modules/aura/olimpo-push")`). No afectan a `check.sh api` ni a la ejecución de vitest. Quedan para quien quiera pulir ese archivo (el primero se arregla con `(r: { userId: number })`).
- Sin bugs en el código del plan 03 al escribir el test. Las mutaciones de las ventanas, el orden de guardar y marcar, el estreno antes del corte por módulo y los puestos (que ya cubren los unitarios del plan 03) se conservan acá contra la base real.
- Ojo para CI: el test deja el módulo `templo-gamification` del gimnasio 1 prendido en cada `afterEach` y apaga el del gimnasio 2 en el `finally`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin rutas, tablas ni código de producción nuevos.

## Self-Check: PASSED

`el-templo-api/test/aura/olimpo-podium-close.test.ts` existe y el commit `0455ef404` está en la rama `feat/compartir-logros`.
