---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 04
subsystem: api
tags: [olimpo, aura, privacy, route, tenancy, integration-tests]
requires: ["221-03"]
provides:
  - "GET /api/members/aura/olimpo (dentro de templo-gamification)"
  - "OlimpoService.getBoard, olimpoCountryEntries, olimpoScopes (olimpo-service.ts)"
  - "RATE_LIMITS.olimpo y RATE_LIMITS.olimpoPerUser"
affects: [221-12, 221-14, 221-15]
key-files:
  created:
    - el-templo-api/src/modules/aura/olimpo-service.ts
    - el-templo-api/src/modules/aura/olimpo-schemas.ts
    - el-templo-api/src/modules/aura/olimpo-routes.ts
    - el-templo-api/test/aura/olimpo-route.test.ts
  modified:
    - el-templo-api/src/modules/aura/module.ts
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
decisions: []
requirements: [COM-01, COM-02, COM-03, COM-04, COM-05]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 04: Servicio y ruta del Olimpo Summary

`GET /api/members/aura/olimpo`: el servidor decide quién ve el Olimpo (antes de leer nada más), qué sedes puede elegir cada uno, y devuelve la tabla ya ordenada con puestos, empates, corte en 10 y el puesto propio. Quien no puede verlo recibe el motivo y ningún nombre.

## Qué se hizo

- Comprobado al empezar: existen `olimpoMemberRows`, `ViewerCommunityState.branchTimezone`, `weeklyAuraTotals`, `rankOlimpo`, `olimpoTopRanks`, `olimpoWeekWindow`, `OLIMPO_TABLES`, `olimpoTable` y la migración 0368. HEAD de partida `9941954c5`, árbol limpio.
- Tarea 1 (`olimpo-service.ts`): `olimpoCountryEntries` (primero `weeklyAuraTotals`, se quedan los de `aura > 0`, después `olimpoMemberRows({ userIds })`, `entries` = intersección), `olimpoScopes` (pura) y `OlimpoService.getBoard` con los pasos a-m del plan en ese orden. El corte de acceso (`olimpoAccess` + `return` anticipado) está antes de cualquier lectura de sedes, alumnos o Aura.
- Tarea 2: `olimpo-schemas.ts` (copia de `strictObject`, query cerrada, respuesta estricta en cada nivel), `olimpo-routes.ts` (hook de `member-routes.ts`, `assertTenant`, tope por IP y por usuario, `handleServiceError`, el `userId` sale solo del token), registro en `temploGamificationModule`, `RATE_LIMITS.olimpo` / `olimpoPerUser` (mismos números que `attendees`), manifiesto y `ENTRADAS_BASELINE`.
- El plan pedía escribir el test primero (RED). No se hizo en ese orden: servicio, ruta y test se escribieron y recién después se corrió el test por primera vez (25 de 25). En su lugar, la honestidad del test se probó con las mutaciones de abajo.

## Commits

- `aff52ba59` feat(221-04): ruta del Olimpo con acceso, sedes y puestos decididos en el servidor
- el commit de este SUMMARY: `docs(221-04): resumen del plan`

## Resultado exacto de cada comando

| Comando | Resultado |
| --- | --- |
| `tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores (tras las dos tareas y al final) |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 accesos cubiertos por exenciones, igual que al empezar: no sumé ninguna exención) |
| `tsc --noEmit -p tsconfig.test-check.json` (8 GB, `timeout 500`) | 1.ª vez: 4 líneas mías (un arreglo de tipos en un `for` del test, corregido). 2.ª vez: terminó con salida 2, 639 líneas, 263 con `error TS` = línea de base; cero líneas de `olimpo`, `iso-01` o `tenant-manifest` |
| `prettier --check` de los 8 archivos | todos con estilo Prettier |
| `test/aura/olimpo-route.test.ts` | 25 de 25, 62,8 s (tests 49,9 s). Verde a la primera |
| `test/tenancy/iso-01-manifiesto.test.ts` | 13 de 13, 35,9 s |
| Acceptance del plan (greps) | `grep -c lastName` fuera de comentarios = 0; el servicio no importa `encuentros/` ni `jobs/`; sin `CONVERT_TZ` ni `NOW()`; sin la palabra prohibida en los archivos nuevos; `request.query.userId` / `request.params.userId` no existen |
| `git diff --stat` del commit | 8 archivos, todos en `el-templo-api/src` y `el-templo-api/test` (nada de `encuentros/`, `db/`, `jobs/`, app ni admin). Sin borrados |

Las corridas de integración fueron de a una, en primer plano, ninguna pasó a segundo plano.

## Manifiesto

`ENTRADAS_BASELINE` pasó de **624 a 625** (y el título del `it` a "…exactamente las 625 entradas…", con una línea de historia). Entrada nueva: `"GET /api/members/aura/olimpo": { categoria: "templo-module", modulo: "templo-gamification" }`. Quedan **4** rutas más de la fase para llegar a 629 (plan 08: +2, plan 09: +1, plan 11: +1).

## Cobertura de privacidad (obligatoria)

`olimpo-route.test.ts`, un caso por cada motivo:

- Acceso (reciprocidad): oculto, menor y sin plan reciben el motivo y la respuesta vacía (`tables`, `scopes`, `weeks` vacíos, `selected` y `board` en `null`); el cuerpo serializado no contiene ni el nombre ni el apellido de ningún otro, también pidiendo `tabla=recibida`. Equipo: ve, no figura, `me` es `null`. Sin token: 401.
- Lista, "999 de Aura" con siete personas que no deben figurar: oculto, menor, "No acepto", sin consentimiento vigente (sin respuesta con la fecha de corte cumplida), sin plan, del equipo y de España con "Acepto". Se pide con la sede por defecto y con `sede=todas`; no figura ni su nombre ni su apellido y el primer puesto es del visible con más Aura.
- Cruce de países EN LOS DOS SENTIDOS: (1) quien mira desde Argentina no ve al de España con "Acepto" y 999, ni la sede de España entre sus `scopes`, y pedirla da 403; (2) quien mira desde España (sede propia del test con zona `Europe/Madrid`) ve a otro de España y no al de Argentina con más Aura, con `scopes` solo de España, y pedir una sede de Argentina da 403; (3) un alumno de España sin respuesta al pop-up recibe `oculto`.
- Otro gimnasio: no figura, ni desde El Templo ni al revés (con el módulo prendido en el gimnasio 2); sin el módulo `templo-gamification` en el gimnasio 2 la ruta da 404.
- Forma: cada fila tiene exactamente las ocho claves; ninguna clave de `FORBIDDEN_KEYS` en ningún nivel (se comprueba en CADA respuesta 200 por el helper `ver`); `isMe` en una sola fila; el apellido completo no aparece nunca.
- Tope por usuario: 40 pedidos 200 y el 41.º da 429.

## Mutaciones (copia en el scratchpad antes, restaurada con `cp` y `cmp` idéntico después de cada corrida)

Corrida 1: (a) + (b) + (d) juntas sobre `olimpo-service.ts`, 25 casos: **9 rojos, 16 verdes**, 58,9 s.

| # | Mutación | Resultado |
| --- | --- | --- |
| (a) | saltear el corte de acceso (`if (false as boolean) return emptyResponse(...)`) | mordió: fallan los tres casos de respuesta vacía (`oculto`, `menor`, `sin_plan`: "expected { canSee: true, reason: 'ok' } to deeply equal { canSee: false, ... }") y el cruce (3) |
| (b) | quitar el 403 de la sede no permitida | mordió: fallan "plan de una sede que pide otra sede" y "plan de todas las sedes que pide … la de España da 403" ("expected 200 to be 403") |
| (d) | en `olimpoCountryEntries`, armar `entries` directo desde los totales (sin la intersección con `members`, `branchId` nulo) | mordió: fallan el caso de los siete motivos con 999 (puestos `[8, 9]` en vez de `[1, 2]`) y los cruces (1) y (2) (`[2, 3]` en vez de `[1, 2]`). No fallaron por el nombre sino por el puesto: ver "Para el orquestador", punto 3 y deviación 3 |

Corrida 2: (c) sola (`meUserId = userId`, siempre): **25 de 25 verdes. No mordió.** Es un mutante equivalente en esta implementación: el equipo no está en `members`, así que nunca entra a `entries` y `ranked.me` ya es `null`; quien mira otra sede no está en las `entries` de esa sede. La fila propia queda cubierta además por los dos `if` explícitos del paso m (equipo → `me: null`, otra sede → `otra_sede`). Repetida sola, igual.

Corrida 3: (c2) = (c) + quitar las dos guardas del paso m (`state.isStaff` y `lookingAtOtherBranch`): **2 rojos, 23 verdes**. Mordió justo los dos casos que corresponden: "el equipo … no tiene puesto propio" (`me` salió `sin_aura`, esperaba `null`) y "plan de todas las sedes que pide otra sede" (`me` salió `sin_aura`, esperaba `otra_sede`).

El archivo quedó idéntico a su copia después de cada corrida (`cmp`) y el árbol sin cambios mío pendientes.

## Ejemplo real de la respuesta (copiado de una corrida del test, JSON tal cual sale del servidor)

Alumno que VE el Olimpo (Auras 30, 30 y 25 y la suya, 12; es el cuarto):

```json
{
  "access": { "canSee": true, "reason": "ok" },
  "tables": [
    { "key": "semana", "name": "Aura de la semana", "blurb": "Clases, entrenamientos, encuentros y regalos", "rule": "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan." },
    { "key": "recibida", "name": "Aura recibida", "blurb": "La que te dieron profes y compañeros", "rule": "Suma el Aura que te regalaron tus profes y tus compañeros en la semana." }
  ],
  "scopes": [
    { "key": "4", "name": "Alberti", "mine": true },
    { "key": "todas", "name": "Todas las sedes", "mine": false }
  ],
  "weeks": [
    { "key": "esta", "monday": "2026-11-30" },
    { "key": "pasada", "monday": "2026-11-23" }
  ],
  "selected": { "table": "semana", "scope": "4", "week": "esta" },
  "board": {
    "rows": [
      { "rank": 1, "shared": true, "repeat": false, "firstName": "Aldana", "lastInitial": "A", "photoUrl": null, "aura": 30, "isMe": false },
      { "rank": 1, "shared": true, "repeat": true, "firstName": "Bruno", "lastInitial": "A", "photoUrl": null, "aura": 30, "isMe": false },
      { "rank": 3, "shared": false, "repeat": false, "firstName": "Camila", "lastInitial": "A", "photoUrl": null, "aura": 25, "isMe": false },
      { "rank": 4, "shared": false, "repeat": false, "firstName": "Dario", "lastInitial": "A", "photoUrl": null, "aura": 12, "isMe": true }
    ],
    "cut": null,
    "me": { "kind": "puesto", "rank": 4, "aura": 12, "tiedWith": 0, "branchName": null }
  }
}
```

Alumno que NO lo ve (oculto; `menor` y `sin_plan` son idénticas cambiando `reason`):

```json
{
  "access": { "canSee": false, "reason": "oculto" },
  "tables": [],
  "scopes": [],
  "weeks": [],
  "selected": null,
  "board": null
}
```

Otras formas de `board.me`: `{ "kind": "sin_aura", "rank": null, "aura": 0, "tiedWith": 0, "branchName": null }` y `{ "kind": "otra_sede", "rank": null, "aura": 0, "tiedWith": 0, "branchName": "<la sede de quien mira>" }`. Con el equipo `me` es `null`. Con el corte: `"cut": { "more": 1, "aura": 20 }`.

Forma de primer nivel (en este orden de claves del schema): `access`, `tables`, `scopes`, `weeks`, `selected`, `board`.

## Deviaciones del plan

1. **Test escrito después de la implementación, no antes (RED).** Ver "Qué se hizo". Compensado con las mutaciones (a), (b), (c2) y (d), que mordieron.
2. **Alumno sin nombre de pila: no figura (más conservador que el contrato).** El plan 03 avisó que `users.first_name` admite NULL y que `olimpoMemberRows` devuelve `""`. Decisión: en `olimpoCountryEntries`, quien tiene el nombre vacío se descarta de `members` (y por lo tanto de `entries`), como si estuviera oculto, siguiendo el precedente de 220.1 de no mostrar a alguien sin nombre. No cuenta para el puesto de nadie. Consecuencia para el plan 12 (aviso del lunes): esa persona tampoco recibe el aviso. Evidencia: `olimpo-service.ts`, bloque `members = new Map(... .filter((m) => m.firstName.trim() !== ""))`. No tiene test propio (el fixture de registro siempre da nombre).
3. **Defensa en profundidad en las filas.** Al armar `rows`, si por un error futuro faltara el alumno en `members`, esa fila se omite (`if (!member) continue`) en lugar de salir sin nombre. Por eso la mutación (d) se manifiesta como puestos corridos y no como un nombre filtrado.
4. **`strictObject` copiado** a `olimpo-schemas.ts` (como pedía el plan), sin tocar `encuentros/schemas.ts`.
5. **Mutación (c) equivalente, más una (c2) agregada** (ver arriba).
6. **Casos agregados al test** (más de los del plan): "No acepto" y "sin consentimiento vigente" entre los motivos de los 999, respuesta vacía también con `tabla=recibida`, cruce (3) de España sin respuesta, `semana=futura` da 400, oculto hoy no figura en la semana pasada, pedir una sede de España siendo de Argentina (y al revés) da 403, regalo anulado y punto de quien regala fuera de "recibida", tope por usuario (429), módulo apagado en el gimnasio 2 (404; ya existía el patrón en `test/aura/`).
7. **Rama.** La rama es `feat/comunidad-2` (la que pide el orquestador), no `worktree-agent-*`: se verificó que HEAD no estaba en una rama protegida ni detached antes de commitear.

## Known Stubs

Ninguno. `photoUrl` sale de `resolveCommunityPhotos` (la foto firmada de quien la comparte); en los tests es `null` porque ningún alumno sembrado tiene foto (el test de privacidad de fotos vive en `profile-photo`).

## Threat Flags

Ninguno nuevo: la única superficie nueva es la ruta del plan, ya cubierta por T-221-13 a T-221-19. T-221-13 (acceso antes de leer): mitigado, mutación (a) mordió. T-221-14 (oculto, menor o de otro país en la lista): mitigado, mutación (d) mordió. T-221-15 (403 fuera de `scopes`): mitigado, mutación (b) mordió. T-221-16 (enumerar por id): la query solo acepta `tabla`, `sede` ("todas" o un id de sede) y `semana`; ningún id de usuario entra ni sale (`FORBIDDEN_KEYS` se comprueba en cada respuesta). T-221-17 (puesto propio visible para otros): `me` solo del que pide, `isMe` en una sola fila. T-221-18 (DoS): tope por IP y por usuario (429 probado) y consulta con índice. T-221-19 (módulo): registrada en `temploGamificationModule`; 404 probado.

## Para el orquestador

1. **Plan 12 (aviso del lunes):** reusar `olimpoCountryEntries(db, ctx, { country, timezone, table, week: "pasada", now })` de `olimpo-service.ts`. Devuelve `{ window, members, entries }`; `entries` ya trae `branchId` (para repartir por zona), `aura`, `lastAt` y `lastId`: se le pasa a `olimpoTopRanks(entries, 10)`. Repetir la mutación (d) sobre el caso de su propio test. Ojo con la deviación 2 (quien no tiene nombre de pila no está en `entries`). La función exige UNA zona por llamada: el plan 12 la llama por cada par (país, zona).
2. **Plan 14 (tipos de la app):** el ejemplo de arriba es la forma exacta. Los tipos están además exportados en `olimpo-service.ts` (`OlimpoResponse`, `OlimpoRowView`, `OlimpoMeView`, `OlimpoBoardView`, `OlimpoScope`). Un `scope` es `"todas"` o el id de la sede en texto; con `access.canSee === false` todo viene vacío y el panel solo dibuja el cartel por `reason`.
3. **Cómo se ve si se rompiera la compuerta:** los ocultos, menores, sin plan, del equipo y de otro país no cuentan para el puesto de nadie (quedan afuera de `entries` antes de `rankOlimpo`). Si alguien rompiera la intersección, la fila de esa persona igual se omite (desviación 3) pero sus puestos correrían los de los demás: es lo que grita el test (`[8, 9]` en vez de `[1, 2]`).
4. **Plan 02 / T-221-04 (regalos entre amigos):** sin cambios, sigue frenado solo por `GIFT_WEEKLY_CAP = 2`.
5. **Semana de la sede de quien mira (DP-8):** la ventana semanal usa la zona de la sede de quien mira, y el país de la lista es el de esa sede: un alumno de Argentina cuya sede tuviera otra zona vería otra semana que un compañero de otra sede de Argentina con otra zona. Hoy todas las sedes de Argentina comparten zona; si algún día no, hay que decidir (no se tocó).
6. **Rojos previos sin tocar:** `gifts-push` (7), `gift-eligibility` (1), `level-display` de la app (2). No se corrieron.
7. **Archivos temporales** (copia de mutación, salidas de vitest y del `tsc` de tipos de tests, `ejemplo.json`) quedaron en el scratchpad de la sesión. El test descartable que generó el ejemplo se borró antes de cualquier `git add`.
8. No se tocaron `ROADMAP.md`, `STATE.md`, la versión de la app, ni nada en `/home/franco/projects/el-templo`.

## Self-Check: PASSED

- Existen los 4 archivos nuevos y los 4 modificados (`git diff --stat HEAD~1 HEAD` del commit `aff52ba59`: 8 archivos, 1838 inserciones).
- Existe en `feat/comunidad-2` el commit `aff52ba59`.
- `ENTRADAS_BASELINE = 625` y la entrada del manifiesto presentes; `iso-01-manifiesto.test.ts` verde (13 de 13).
- Las tres corridas de mutación restauradas (`cmp` idéntico). `git status --short` sin cambios míos pendientes antes de este SUMMARY.
