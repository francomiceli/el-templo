---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 08
subsystem: api-tests
tags: [aura, invitaciones, auraSpend, d-14, tests]
requires:
  - phase: 218-04
    provides: rejectLegacyAuraSpend y LEGACY_AURA_SPEND_MESSAGE
provides:
  - "test/invitations sin ningún test que espere que la API acepte auraSpend (salvo el caso 8b, que espera el 400, y el test del servicio, que no pasa por HTTP)"
affects: [218-09]
key-files:
  modified:
    - el-templo-api/test/invitations/conversion-link.test.ts
    - el-templo-api/test/invitations/discount-arbiter-paths.test.ts
    - el-templo-api/test/invitations/discount-characterization.test.ts
    - el-templo-api/test/invitations/discount-detail-previews.test.ts
requirements-completed: [PROF-03]
completed: 2026-11-26
---

# Fase 218 Plan 08: tests de invitaciones alineados con el rechazo de auraSpend Summary

**Los cuatro archivos de `test/invitations` que mandaban `auraSpend` por HTTP ya no lo mandan: los casos de Aura aplicada o ganando se borraron, los de invitación y partner se conservan sin `auraSpend`, las renovaciones con descuento histórico por Aura siembran ese estado en la base y el caso (8b) espera el 400 con `LEGACY_AURA_SPEND_MESSAGE`.**

## Commits

- `386e4c638` test(218-08): conversion-link y caminos del árbitro sin auraSpend
- `6b680669d` test(218-08): caracterización y previews de descuentos sin auraSpend

## Tabla de triage

Montos esperados: ninguno cambió en los casos conservados. En los casos B el descuento de Aura siempre había perdido (o estaba empatado y ganaba el core), así que el resultado sin `auraSpend` es el que el código ya producía: invitación 10 % sobre la lista de 100000 = 10000, precio 90000 (en la caracterización (g), lista 200000: 20000, precio 180000). Se verificó leyendo `getPricingPreview` (sin `auraSpend` el preview da `discountType` "none", `discountAmount` 0, `auraToSpend` 0, y `winningDiscount` lo sigue decidiendo el árbitro) y corriendo los archivos donde la base arrancó.

### conversion-link.test.ts (26 casos antes, 23 ahora)

| Caso | Regla | Resultado |
| --- | --- | --- |
| "AURA 10% = invitación 10% (empate)…" | B, quedaba idéntico | Borrado: sin `auraSpend` es el mismo caso que "accesos vigentes: 90000, vínculo qualified…" (mismo 90000, 10000, crédito 10/10000) |
| "AURA 30% gana a la invitación 10%…, PERO el vínculo se crea igual (D-05)" | A | Borrado. Pérdida acotada: "el vínculo se crea aunque la invitación pierda" sigue probado por "partner 15% gana a la invitación 10%: precio 85000… y el vínculo se crea igual" (mismo archivo) |
| "tope AR 5000 + AURA 10%…" | A | Borrado |

Además: se borró el helper `auraBalanceOf` y el import `seedAuraBalance` (sin uso) y el `describe` pasó a llamarse "partner e invitación compiten".

### discount-arbiter-paths.test.ts (64 casos antes, 60 ahora)

| Caso | Regla | Resultado |
| --- | --- | --- |
| (1) vínculo heredado 10% + AURA 10% (empate) | B | Conservado como "(1) vínculo heredado 10%: un solo descuento (90000)": 90000, referral 10 % / 10000, crédito 10/10000 (monto = 10 % de la lista 100000) |
| (2) AURA 20% gana a la invitación | A | Borrado |
| (3) plan destino SIN flag | (no tenía `auraSpend`) | Conservado, solo se quitó "AURA sola sí" del título |
| (3b) plan SIN flag + AURA 10% | A | Borrado |
| (4b) tope AR 5000 + AURA 10% | A | Borrado (el caso con tope y partner 5 % sigue en el archivo) |
| it.each (8b) 2 filas | D | Conservado: espera `400` exacto y `message` = `LEGACY_AURA_SPEND_MESSAGE`; mantiene "no queda sub programada ni crédito" y el saldo de Aura intacto. Título "(8b) auraSpend %s: 400 (D-14 de la 218)…" |
| "AURA 30% gana en este cobro…, el vínculo nace igual" | A | Borrado. El vínculo con otro descuento ganando sigue cubierto por conversion-link ("partner 15%…") y por los casos de override de ese mismo `describe` |
| (8) cambio inmediato con AURA e invitación (135000) | B | Conservado como "(8) cambio inmediato con invitación: 135000": 135000 = 150000 de neto post-prorrateo (200000 - 50000 de crédito) menos 10 % = 15000. Sin saldo de Aura |

### discount-characterization.test.ts (18 casos antes, 17 ahora)

| Caso | Regla | Resultado |
| --- | --- | --- |
| (b) AURA 10% + referido 10% (empate) | B | Conservado como "(b) referido 10% sin descuento por Aura": preview y cobro 90000, invitación 10 % = 10000. Se sacó el saldo y las aserciones de saldo |
| (b2) AURA 30% vs partner 10% + referido 10% | A | Borrado. El empate partner/invitación sigue cubierto por `discount-arbiter.test.ts` ("empate partner 10% / invitación 10%: gana la invitación") |
| (c2) partner vs AURA sin referido | B | Conservado como "(c2) partner 20% sin referido → 80000" (20 % de 100000 = 20000) |
| (f3) cambio ahora IGNORA auraSpend | B | Conservado como "(f3) cambio ahora sin referido ni partner": 150000 = 200000 - 50000, sin ningún descuento (es el único control sin descuento de `changePlanNow` en este archivo) |
| (g) después del actual con AURA 10% + referido 10% | B | Conservado: 180000 = 200000 - 10 % de la lista (20000), referral 10 % / 20000 |
| (i) alta con AURA 10% → renovar | C | Siembra directa: alta normal y luego `pricePaid 90000`, `auraDiscount 1000`, `auraDiscountPercent 10`. Renovación: base 100000, precio 100000 (igual que antes). Base calculada con `reconstructRenewalBase`: 90000 / (1 - 10 %) = 100000 |
| (i2) alta con AURA 30% (+ vínculo) → renovar | C | Siembra directa: alta con vínculo (cobra referido, 90000) y luego se pisa con `pricePaid 70000`, `auraDiscount 5000`, `auraDiscountPercent 30`, referido y partner en null (el estado que dejaba el tramo). Base: 70000 / 70 % = 100000. Renovación: referido 10000, precio 90000 (igual que antes) |

El helper de siembra es `seedHistoricAuraDiscount(subscriptionId, values)`, local al archivo, con `and(tenantWhere(schema.subscriptions, TEMPLO_CTX), eq(id))` y con el `id` que devuelve el alta. El preview de precios (`pricingPreview`) perdió el parámetro `auraSpend`. Se borraron `auraBalanceOf` y el import `seedAuraBalance`.

### discount-detail-previews.test.ts (25 casos antes, 24 ahora)

| Caso | Regla | Resultado |
| --- | --- | --- |
| "other_discount_won: AURA 30% le gana a la invitación 10%" | A | Borrado. El motivo `other_discount_won` sigue cubierto con partner por "partner mayor: other_discount_won" y "other_discount_won: partner 20% gana a la invitación 10%" |
| resto | (sin `auraSpend`) | `pricingUrl` sin el parámetro `auraSpend`; import `seedAuraBalance` fuera |

### Resumen por archivo

| Archivo | Borrados | Conservados sin `auraSpend` | Con siembra directa | Convertidos a 400 |
| --- | --- | --- | --- | --- |
| conversion-link | 3 | 0 | 0 | 0 |
| discount-arbiter-paths | 4 | 2 | 0 | 1 (it.each de 2 filas) |
| discount-characterization | 1 | 4 | 2 | 0 |
| discount-detail-previews | 1 | 0 | 0 | 0 |

## Verificación (criterios de aceptación)

- `grep -c auraSpend` = 0 en conversion-link, discount-characterization y discount-detail-previews.
- `grep -rln auraSpend test/invitations` lista solo `discount-arbiter-paths.test.ts` (caso 8b: el `it.each` y su título) y `discount-arbiter.test.ts` (servicio, sin tocar).
- `git diff HEAD~2 HEAD` no incluye `discount-arbiter.test.ts`.
- `pnpm typecheck:tests | grep invitations/`: vacío. API `npx tsc --noEmit`: 0 errores.
- Prettier sobre los 4 archivos: sin cambios pendientes.
- Tests de integración (una corrida cada uno, foreground):
  - `discount-characterization.test.ts`: 17/17 verdes (incluidos (i) e (i2) con siembra).
  - `discount-arbiter-paths.test.ts`: 60/60 verdes (incluido (8b) con el 400 y el mensaje).
  - `conversion-link.test.ts`: `test/setup.ts` se colgó (hook de 120 s, 23 skipped): **queda para CI**. Cambio solo de borrados más la limpieza de helper e import; revisado por lectura, tsc de tests sin errores.
  - `discount-detail-previews.test.ts`: `test/setup.ts` se colgó (hook de 120 s, 24 skipped): **queda para CI**. Cambio de firma de `pricingUrl` (todas las llamadas con 2 argumentos) y un caso borrado.

## Deviations from Plan

**1. [Desvío de lectura del plan] `discount-detail-previews.test.ts` sí usaba `auraSpend` con valor**
- **Found during:** Task 2
- **Issue:** el plan decía que ninguna llamada a `pricingUrl` lo usaba con valor mayor a 0, pero "other_discount_won: AURA 30% le gana a la invitación 10%" lo llamaba con 5000.
- **Fix:** se aplicó la regla A (borrar), porque su tema era Aura ganando. No se pierde cobertura de `other_discount_won`: está con partner en otros dos casos del archivo.
- **Files modified:** `el-templo-api/test/invitations/discount-detail-previews.test.ts`
- **Commit:** 6b680669d

## Decisiones propias

- "(1) vínculo heredado 10% + AURA" de discount-arbiter-paths se conservó (regla B) porque es el único caso de `changePlanAfterCurrent` con vínculo heredado y precio 90000 sin tope ni flag distinto.
- "(f3)" se conservó como control "sin ningún descuento" en `changePlanNow` en vez de borrarlo: no hay otro igual en esa caracterización.
- En (i2) el alta cobra primero el referido y se pisa después con el estado histórico del tramo (en vez de insertar la fila a mano), para que el resto de las columnas del alta sean las reales.

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- La base heredada de una renovación se reconstruye solo con `pricePaid` + montos de referido/partner + `auraDiscountPercent` (`reconstructRenewalBase`); `auraDiscount` (puntos) no entra en la cuenta. Para sembrar "ya tuvo descuento por Aura" hay que poner `pricePaid` y el porcentaje coherentes y vaciar referido/partner si el alta los cobró.
- `test/setup.ts` anduvo en 2 de 4 archivos de este plan (los dos más largos, ~2 min cada uno); los que se cuelgan, se cuelgan a los 120 s y no hay que reintentar.
- Las pruebas de empate partner/invitación y de `other_discount_won` con partner viven en `discount-arbiter.test.ts` y `discount-detail-previews.test.ts`: no se pierden al borrar los casos con Aura.

## Self-Check: PASSED

- Los 4 archivos de test existen y los commits `386e4c638` y `6b680669d` están en `git log`.
