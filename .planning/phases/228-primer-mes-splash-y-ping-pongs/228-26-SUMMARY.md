---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 26
subsystem: api-routes
tags: [catalogo, el-metodo, rutas, formatos, tenancy]
requirements: [REQ-22]
requires: ["228-25"]
key-files:
  created:
    - el-templo-api/src/modules/camino/catalog-service.ts
    - el-templo-api/test/camino/camino-catalog.test.ts
  modified:
    - el-templo-api/src/modules/camino/routes.ts
    - el-templo-api/src/modules/camino/schemas.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 26: catálogo de El método

`GET /api/members/camino/catalog` (solo lectura, dentro de `caminoMemberRoutes`): las rutas del gimnasio del alumno con su `displayName` tal cual y su línea de «qué trabaja», y los formatos usados en al menos un bloque de clase del gimnasio. Manifiesto de tenancy de 668 a 669.

## Forma de la respuesta (para 228-27 y 228-28)

`GET /api/members/camino/catalog` (con token del alumno) devuelve 200:

```
{
  routes:  [{ code: string, displayName: string | null, description: string | null }],
  formats: [{ id: number, name: string, description: string | null }]
}
```

- `routes`: TODAS las del gimnasio (también las sin nombre: HT, NC, QC con `displayName: null`; la app usa `displayName ?? getRouteLabel(code)`). Orden: primero las del árbol (`excluded_from_tree = false`), después las de fuera del árbol; cada grupo por `code`. El orden es la única señal del grupo (no viaja `excludedFromTree`).
- `formats`: solo los usados en algún bloque de clase del gimnasio, sin repetidos, por `name`.
- 401 sin token. No depende del encendido del primer mes. No escribe nada. Sin tope propio (solo los globales).

## Commits

- `1ff3d90a8` feat(228-26): catálogo de rutas y formatos para El método
- `89e95d8ac` feat(228-26): manifiesto de tenancy 668 a 669 por el catálogo de El método

## Tests (resultado real, de a un archivo, en primer plano)

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p .` (API) | 0 errores |
| `vitest run test/camino/camino-catalog.test.ts` | 7 de 7 |
| `vitest run test/tenancy/iso-01-manifiesto.test.ts` | 13 de 13 (baseline 669) |
| `vitest run test/tenancy/con-06-lint.test.ts` | 36 de 36 |
| `tsx src/db/scripts/lint-tenant.ts` (`pnpm lint:tenant`) | DISCREPANCIAS: 0, sale 0 |
| `vitest run test/camino/camino-routes.test.ts` (228-07) | 19 de 19 |
| `vitest run test/entrada/puertas-de-entrada.test.ts` (A) | 24 de 24 |
| `vitest run test/entrada/contrato-app-vieja.test.ts` (C) | 25 de 25 |

`git diff` de `test/entrada/`: vacío.

Casos del test nuevo: (a) 401; (b) rutas con nombre null y descripción null presentes y en orden árbol-primero; (c) formatos usados, sin repetidos (uno usado en 3 bloques sale una vez), sin el que no tiene bloques, por nombre; (d) aislamiento en ambos sentidos, incluso un bloque del gimnasio 2 que apunta a un formato del 1; (e) claves exactas de cada fila; (f) con el encendido en 1 y en 0 la respuesta es igual; (g) solo lectura: no cambian los conteos de rutas, formatos ni bloques y nadie completa `display_name`.

## Mutaciones (de a una, revertidas; archivo verde otra vez)

1. `innerJoin` a `leftJoin` SOLO: sobrevive (7 de 7). Es un mutante equivalente: el `where tenantWhere(sessionBlocks)` descarta las filas sin bloque (su `tenant_id` queda NULL), así que el resultado es el mismo. El plan esperaba que esta mutación pusiera rojo el caso del formato sin bloques; no pasa por esa razón.
2. `leftJoin` + sacar `tenantWhere(sessionBlocks)`: rojo en (c) (aparece el formato sin bloques: `[6,5,7]` en vez de `[6,5]`).
3. Sacar solo `tenantWhere(sessionBlocks)` (con `innerJoin`): rojo en (c) (un bloque del gimnasio 2 hace aparecer un formato del 1).
4. Sacar `tenantWhere(routes)`: rojo en (b) y (d) (se cuelan rutas del gimnasio 2).

## Desvíos del plan

- Mutación 1 del plan no es detectable por ser equivalente (ver arriba); se reemplazó por las mutaciones 2 a 4, que sí prueban el mismo comportamiento y el aislamiento.
- El plan pide `selectDistinct` con `orderBy`; funciona en MySQL sin cambios (no hizo falta `groupBy`).
- Nombres: usé los del código. `routes.description` existe desde 0393 (228-25); `display_name` no se tocó. Manifiesto: `ENTRADAS_BASELINE` valía 668, como decía el plan.
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.
- `cleanAllTestData` borra todas las rutas y formatos de la base de test (también las de migraciones): el test siembra las suyas con prefijo único por corrida y filtra por él.

## Decisiones tomadas

- Sin tope de pedidos propio (el plan lo dice): dos SELECT acotados (unas 31 rutas, unos 40 formatos).
- Datos faltantes nunca dan 500: `description` y `displayName` nulos viajan como `null` (el schema los admite).
- Un solo `describe` con siembra única en `beforeAll` (solo lectura), en vez de sembrar por caso.

## Textos [BORRADOR]

Ninguno: el plan no agrega textos para el alumno.

## Lo que queda para Franco

Nada nuevo. Sin migraciones ni variables de entorno.

## Self-Check: PASSED

- Archivos creados existen (`catalog-service.ts`, `camino-catalog.test.ts`); commits `1ff3d90a8` y el del manifiesto en `feat/primer-mes`.
