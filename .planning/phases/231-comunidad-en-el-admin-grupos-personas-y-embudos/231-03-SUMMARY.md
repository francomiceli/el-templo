---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 03
subsystem: api
tags: [analytics, comunidad, rutas, grupos, movimiento, listas, tenancy]
requires: ["231-01", "231-02"]
provides:
  - GET /api/admin/analytics/community/numbers y /community/people
  - CommunityNumbersService (fachada), community-groups, community-lists
  - fixtures compartidas: assertPctHasBase, getNumbers/getPeople, expectHttpMatchesService, seedInGroup
metrics:
  commits: ["77d794bbb", "58d77e273"]
  completed: 2026-12-22
---

# Phase 231 Plan 03: rutas de números y de personas de Comunidad Summary

Dos rutas nuevas con los grupos (B-1), el movimiento entre quincenas (B-2) y las listas de personas (L-01 a L-03). La ruta vieja `/community` no se tocó (su test sigue 12 de 12).

## Firmas

```ts
// community-groups.ts (puro)
interface ScopedPeople { current: PersonInPeriod[]; previous: PersonInPeriod[]; previousByUser: Map<number, PersonInPeriod> } // previousByUser SIN recorte, solo para cruzar
groupListKey(g) / moveListKey(from, to)
membersOfGroup(people, key) / membersOfMove(current, previousByUser, from, to)   // devuelve la ficha ACTUAL
buildGroups(people): GroupsBlock / buildMovement(people): MovementBlock           // conteo = largo de la selección
// community-lists.ts (puro)
type ListKey = { kind: "group"; group } | { kind: "move"; from; to }
parseListKey(raw): ListKey | null / formatListKey(key) / reasonFor(person) / resolveList(key, people, branchName): PeopleList
// community-numbers-service.ts
class CommunityNumbersService(db, log) {
  getNumbers(ctx, { branchId?, country?, quincena? }, now?): CommunityNumbers
  getPeople(ctx, filters, listKey, now?): PeopleList
}
```

Rutas: `requireAdminAnalytics`, `requireBranchAccess`, `enforceBranchScope`, `requireCountryUnlessBranch` (en ese orden). `assertTenant` con `analytics.community.numbers` y `.people`. Errores de entrada: `AppError(…, 400)`; sede inexistente en el servicio: 404 (por HTTP el preHandler responde antes 403).

## Molde para agregar un bloque (planes 04 a 06)

1. Función pura `buildX(people: ScopedPeople)` (o con el dataset si usa embudos) en su módulo; los conteos salen de una selección `membersOf...`.
2. Campo en `CommunityNumbers` (types) y en `communityNumbersSchema` con TODOS los campos (Fastify descarta el resto); sumar la línea en `getNumbers`.
3. Si abre lista: variante en `ListKey`, `parseListKey`, `formatListKey` y `resolveList`.
4. En los tests: sumar la ruta del JSON a `withData` de `expectHttpMatchesService` y recorrer sus `listKey` como en `community-groups.test.ts`.

## Tests

| Archivo                                  | Resultado |
| ---------------------------------------- | --------- |
| community-groups.test.ts                 | 41 de 41  |
| community-access.test.ts                 | 36 de 36  |
| iso-01-manifiesto.test.ts                | 13 de 13  |
| iso-03-analytics.test.ts                 | 73 de 73  |
| iso-03-cobertura-analytics-resto.test.ts | 8 de 8    |
| community.test.ts (ruta vieja)           | 12 de 12  |

`tsc --noEmit` 0 errores; `lint:tenant` DISCREPANCIAS 0; `tsconfig.test-check.json`: 287 errores viejos, sin "heap out of memory", ninguno en archivos del plan. Gates: manifiesto 673, casos 70, rutas del archivo 25.

## Mutaciones (todas restauradas, `diff` limpio)

| Mutación                                                                                            | Resultado                                                                      |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| schema sin `label` de `groups.items`                                                                | muere (`expectHttpMatchesService`)                                             |
| `moved` cuenta la diagonal                                                                          | muere (3)                                                                      |
| `membersOfMove` ignora `from`                                                                       | muere (6)                                                                      |
| `previousByUser` recortado por alcance                                                              | muere (4)                                                                      |
| `previous` sin `inScope`                                                                            | muere (2)                                                                      |
| `inScope` sacado del servicio                                                                       | muere (7)                                                                      |
| "hoy" = sede más adelantada                                                                         | muere (PD-02)                                                                  |
| `parseListKey` acepta partes de más                                                                 | muere                                                                          |
| lista sin orden / recibió solo de compañero                                                         | mueren                                                                         |
| quincena sin validar / denominador previo = actual                                                  | mueren (4 / 1)                                                                 |
| sin `requireAdminAnalytics` en people / sin `requireCountryUnlessBranch` / sin `enforceBranchScope` | mueren (1 / 1 / 3)                                                             |
| sin `tenantWhere` de gifts o de logins (filas del gimnasio 2 que nombran a alumnos de El Templo)    | mueren (21; incluye el 500 del sentinel)                                       |
| ISO-03: sin `tenantWhere` de gifts                                                                  | muere (4); attendance sola, users-join solo y branches del servicio SOBREVIVEN |
| ISO-03 y access: sin `tenantWhere` de attendance + users join + users batch juntos                  | muere (4 y 21)                                                                 |

## Desviaciones

1. **`tenantWhere` individuales sobreviven.** El del `attendance`, el del join a `users` y el de `branches` del servicio son redundantes entre sí (defensa en profundidad): sacar uno solo no cambia ningún resultado. El plan pedía "un `tenantWhere` del cargador": se mutaron los de gifts y logins (muere) y los tres de la cadena attendance-users juntos (muere).
2. `seedInGroup` en `_community-fixtures.ts` (no estaba en el plan): la siembra de grupo se usa en groups, access y los planes siguientes; `community-groups.test.ts` delega en ella.
3. Quincenas del test REQ-12 con `now` inyectado en la quincena que sigue a la última cerrada: independiente de la fecha real (hoy solo hay una elegible).
4. "recibió N" en las listas suma compañero y profe (la maqueta no lo aclara).
5. Mi `prettier --write` con comodines tocó 8 archivos ajenos; se volvieron a HEAD con `git checkout --` antes de commitear.
6. El commit de la tarea 1 deja los gates de manifiesto en rojo hasta el de la tarea 2 (la ruta existe antes que su clave).

## Lecciones para los planes siguientes

- `ScopedPeople.previousByUser` es SIN recorte y solo sirve para cruzar; las columnas "anterior" usan `previous` (recortada por la sede de esa quincena).
- `expectHttpMatchesService(app, token, filters, withData)`: para un dueño pasar `country` en `filters` (va también por URL); para el resto es el país de su ficha. Cada bloque nuevo debe entrar en `withData` con datos reales.
- Para probar aislamiento entre gimnasios, sembrar filas del gimnasio 2 que NOMBREN a alumnos de El Templo (regalo, ingreso): una fila ajena sin alumno propio no se nota.
- `pct` en la respuesta de grupos y movimiento: 9 en total (4 por 2 quincenas más `moved`); `assertPctHasBase` devuelve cuántos revisó.
- ISO-03 usa `dateFrom/dateTo` en la URL: las rutas nuevas los ignoran. El describe necesita `GET /ruta` en el título (regex de claves).
- Prettier siempre por nombre de archivo; con comodines reformatea tests ajenos.
- Para mutaciones con `-t`, pasar el filtro sin comillas en el script; con comillas vitest lo toma como ruta.

## Dudas para Franco

Ninguna bloqueante. Menor: en las listas "recibió" suma lo recibido de compañeros y de profes.

## Self-Check: PASSED

Commits `77d794bbb` y `58d77e273` presentes; worktree limpio salvo este SUMMARY.
