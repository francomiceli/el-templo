---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 07
subsystem: api-tests
tags: [aura, suscripciones, auraSpend, d-14, tests]
requires:
  - phase: 218-04
    provides: rejectLegacyAuraSpend y LEGACY_AURA_SPEND_MESSAGE
provides:
  - "test/subscriptions sin ningún test que espere que assign, change-plan o pricing-preview acepten auraSpend"
affects: [218-08, 218-09]
key-files:
  modified:
    - el-templo-api/test/subscriptions/pricing-golden.test.ts
    - el-templo-api/test/subscriptions/lifecycle.test.ts
    - el-templo-api/test/subscriptions/assign-proration-month-end.test.ts
requirements-completed: [PROF-03]
completed: 2026-11-26
---

# Fase 218 Plan 07: tests de suscripciones alineados con el rechazo de auraSpend Summary

**Los tres archivos de `test/subscriptions` que mandaban `auraSpend` por HTTP ya no lo mandan: los casos de tramos de Aura se borraron, los de otros descuentos se conservan sin `auraSpend` y las renovaciones de suscripciones con descuento histórico siembran ese estado directo en la base.**

## Commits

- `db9c5935b` test(218-07): el golden de precios deja de mandar auraSpend
- `edff8824e` test(218-07): lifecycle y prorrateo alineados con el rechazo de auraSpend

## Tabla de triage

Montos esperados: ninguno cambió. Al quitar `auraSpend` de los casos B no se recalculó nada "a ojo": el código de producto ya ignoraba `auraSpend` en esos escenarios (boardingPass excluye todo; en el caso ES el referral ya ganaba el empate), así que los montos son los mismos que el código producía antes (5000 para boardingPass+referral, 9000 = 10000 menos 10 % de referral para el caso ES).

### pricing-golden.test.ts (32 casos antes, 23 ahora)

| Caso (título original) | Regla | Resultado |
| --- | --- | --- |
| `it.each` "AURA tier spend=$spend" (4 tramos, assign) | A | Borrado (4 casos) |
| "combo triple — boardingPass + auraSpend(ignorado) + referral" | B | Conservado como "combo — boardingPass + referral": sin `auraSpend` ni siembra de saldo; mismas aserciones (priceType zero, referral null, pricePaid 5000) |
| "ES — auraSpend vs referral (empate de monto)" | B | Conservado como "ES — referral sobre el precio ES": sin `auraSpend` ni saldo; referral 10 % = 1000, pricePaid 9000. Sigue siendo distinto del caso "referral" de assign (sucursal ES, moneda EUR) |
| "AURA tier spend=500/1000/2000/5000" (changePlanAfterCurrent) | A | Borrado (4 casos) y su comentario de tramos |
| "AURA heredado — pricePaid AURA-descontado se arrastra a la renovación" | C | Conservado como "AURA heredado — suscripción con descuento histórico renueva sobre la base": alta SIN `auraSpend` y siembra directa `pricePaid 9000 / auraDiscount 1000 / auraDiscountPercent 10`; renovación espera 10000 (igual que antes) |
| "combo — AURA heredado + referral fresco componen" | C | Conservado como "combo — AURA heredado (sembrado) + referral fresco": misma siembra; renovación espera referral 10 % y pricePaid 9000 (igual que antes) |
| "AURA — finalPrice del preview === pricePaid del alta real" | A | Borrado |

La siembra vive en el helper local `seedHistoricAuraDiscount(subId)`: `app.db.update(schema.subscriptions).set(...)` con `and(tenantWhere(schema.subscriptions, CTX), eq(schema.subscriptions.id, subId))`. Se usa el `id` que devuelve el alta (`assigned.body.id`), no ids fijos. Se sacó el import de `seedAuraBalance` (ya sin uso) y el encabezado del archivo no nombra el campo.

### lifecycle.test.ts (3 casos tocados)

| Caso | Regla | Resultado |
| --- | --- | --- |
| "applies AURA discount and deducts balance" | A | Borrado |
| "returns 400 when AURA balance is insufficient" | A | Borrado (lo cubre `aura-spend-rejected.test.ts`) |
| "shows AURA tiers when member has balance" | B | Conservado como "preview informa el saldo de AURA y no aplica descuento por Aura": URL sin `auraSpend`. Se conservan las aserciones que no dependen de él: `auraBalance` 2500, `availableTiers` de largo 3 (tramos 500, 1000 y 2000 caben en el saldo). Se reemplazaron las que afirmaban descuento aplicado (`discountType "aura"`, `auraToSpend`, `discountAmount` 3000, `finalPrice` 12000) por `discountType "none"` y `finalPrice` = `plan.priceRegular` (el socio no tiene referido: no hay otro descuento). Verificado leyendo `getPricingPreview` y `pricing-benefits.ts` (el saldo y los tramos se informan siempre en el preview) |

### assign-proration-month-end.test.ts (1 caso tocado)

| Caso | Regla | Resultado |
| --- | --- | --- |
| "rechaza (400) combinar prorrateo con descuento AURA" | D | Renombrado "rechaza (400) auraSpend también con prorrateo (D-14 de la 218)"; sigue mandando `auraSpend: 5000` con prorrateo, espera 400 y ahora compara `body.message` con `LEGACY_AURA_SPEND_MESSAGE` (importada de `subscriptions/routes`) |

Resumen por archivo:

| Archivo | Borrados | Conservados sin `auraSpend` | Con siembra directa | Convertidos a 400 |
| --- | --- | --- | --- | --- |
| pricing-golden | 9 | 2 | 2 | 0 |
| lifecycle | 2 | 1 | 0 | 0 |
| assign-proration-month-end | 0 | 0 | 0 | 1 |

## Verificación (criterios de aceptación)

- `grep -c auraSpend` pricing-golden = 0; lifecycle = 0; `grep -c auraDiscountPercent` pricing-golden = 6 (mínimo 2).
- `grep -rln auraSpend el-templo-api/test/subscriptions` lista solo `aura-spend-rejected.test.ts` y `assign-proration-month-end.test.ts`; en este último aparece solo en el caso renombrado.
- `grep -q LEGACY_AURA_SPEND_MESSAGE assign-proration-month-end.test.ts`: encontrado.
- `pnpm typecheck:tests | grep -E 'lifecycle|assign-proration|pricing-golden'`: vacío. API `npx tsc --noEmit`: 0 errores.
- Prettier sobre los 3 archivos: sin cambios pendientes.
- Tests de integración (una sola corrida cada uno, foreground):
  - `pricing-golden.test.ts`: 23/23 verdes (incluidos los dos casos con siembra directa).
  - `assign-proration-month-end.test.ts`: 7/7 verdes (incluido el 400 con mensaje).
  - `lifecycle.test.ts`: `test/setup.ts` se colgó (hook de 120 s, 30 skipped): **queda para CI**. No se reintentó. Las aserciones modificadas se revisaron por lectura contra `getPricingPreview` (ver tabla).

## Deviations from Plan

Ninguno: plan ejecutado como estaba escrito. Se ajustó la línea del encabezado de `assign-proration-month-end` que decía "combinación con AURA (400)" para que `auraSpend` aparezca solo en el caso renombrado, como exige el criterio.

## Decisiones propias

- En lifecycle se conservó `availableTiers` de largo 3 porque el preview sigue informando los tramos disponibles por saldo; si el plan 10 o una fase posterior quita ese campo del preview, esa aserción se va con él.
- El helper de siembra quedó local a `pricing-golden` (único consumidor), no en `_helpers.ts`.

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- `test/setup.ts` anduvo en dos de tres archivos de este plan (cada corrida tarda unos 2 minutos): vale la pena intentar una vez cada archivo.
- La respuesta de `assign` trae `id` de la suscripción (`assigned.body.id`): sirve para sembrar estado histórico directo con `tenantWhere`.
- La renovación ignora el descuento por Aura de la suscripción anterior (hereda la base): sembrar `auraDiscount` no cambia el monto renovado, pero deja probado que esos datos viejos no rompen la renovación.

## Self-Check: PASSED

- Los 3 archivos de test existen; commits `db9c5935b` y `edff8824e` presentes en `git log`.
