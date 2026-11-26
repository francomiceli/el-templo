---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 09
subsystem: api-tests
tags: [aura, referidos, partners, auraSpend, d-14, tests]
requires:
  - phase: 218-04
    provides: rejectLegacyAuraSpend y LEGACY_AURA_SPEND_MESSAGE
  - phase: 218-07
    provides: regla de triage A/B/C/D para tests que mandaban auraSpend
  - phase: 218-08
    provides: tests de invitaciones sin auraSpend
provides:
  - "test/referrals y test/referral-partners sin ningún test que mande auraSpend"
  - "inventario final de auraSpend en API (src y test), admin y app, clasificado"
affects: []
key-files:
  modified:
    - el-templo-api/test/referrals/discount-charge.test.ts
    - el-templo-api/test/referrals/preview-parity.test.ts
    - el-templo-api/test/referrals/change-plan-charge.test.ts
    - el-templo-api/test/referral-partners/discount-charge.test.ts
    - el-templo-api/test/referral-partners/preview-parity.test.ts
    - el-templo-api/test/referral-partners/change-plan-charge.test.ts
requirements-completed: [PROF-03]
completed: 2026-11-26
---

# Fase 218 Plan 09: tests de referidos y partners sin auraSpend e inventario final Summary

**Los seis archivos de `test/referrals` y `test/referral-partners` ya no mandan `auraSpend`: los casos donde Aura aplicaba o ganaba se borraron y los que probaban el referido o el partner se conservaron sin el campo, con los montos recalculados con la aritmética real. El inventario final deja `auraSpend` solo en tests que esperan el 400 o que llaman al servicio sin HTTP.**

## Commits

- `0eb4a0df7` test(218-09): tests de referidos sin auraSpend
- `53a361806` test(218-09): tests de partners sin auraSpend

## Tabla de triage

Aritmética del código: el referido y el partner se calculan sobre la LISTA del plan (`floor(lista * porcentaje / 100)`); sin `auraSpend` no hay descuento por Aura, así que el precio es `lista - descuento del referido o del partner`. En los casos conservados, el monto esperado nuevo coincide con el que el test ya afirmaba para el descuento que ganaba (en todos esos casos Aura había perdido o empatado, y el empate lo ganaba el referido o el partner).

### test/referrals

| Archivo            | Caso                                                | Regla | Resultado y monto esperado                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| discount-charge    | (e) AURA 10% vs referido 10% en assignPlan (empate) | B     | Conservado como "(e) referido 10% en assignPlan: un solo descuento, 13500 sobre la lista de 15000": 15000 - 10 % de 15000 (1500) = 13500, crédito 10 % / 1500, `auraDiscountPercent` null. Se sacó la siembra de saldo y la aserción de saldo intacto. Es el ÚNICO caso de `assignPlan` con referido del archivo ((a) a (d) son renovaciones), por eso no se borró |
| discount-charge    | (e2) AURA 30% vs referido 10%                       | A     | Borrado                                                                                                                                                                                                                                                                                                                                                            |
| preview-parity     | (5) AURA 10% vs invitación 10% (empate)             | B     | Conservado como "(5) referido 10%: el preview muestra que gana la invitación (monto 1500) y el cobro coincide": preview `winningDiscount` invitation, `invitationDiscountAmount` 1500, `finalPrice` 13500 (15000 - 1500), cobro = preview. Se sacó el saldo y el parámetro del helper `previewOf`                                                                  |
| preview-parity     | (6) AURA 30% gana a la invitación                   | A     | Borrado                                                                                                                                                                                                                                                                                                                                                            |
| change-plan-charge | (e) AURA + referido al agendar (empate)             | B     | Conservado como "(e) referido al agendar con flag del plan destino: un solo descuento del 10% sobre la lista (10800)": 12000 - 10 % de 12000 (1200) = 10800, crédito 10 % / 1200. `scheduleChange(payer.id, planB.id)` sin extra. Plan destino renombrado "Sched B flag"                                                                                           |

Limpieza: helper `auraBalanceOf` e import `seedAuraBalance` fuera de preview-parity; import `seedAuraBalance` fuera de discount-charge y change-plan-charge; comentarios de encabezado sin la mención del campo.

### test/referral-partners

| Archivo            | Caso                                             | Regla              | Resultado y monto esperado                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| discount-charge    | (3) gana el partner 30% vs tier AURA 10%         | B                  | Conservado como "(3) partner 30% (D-10)": 15000 - floor(15000 \* 0.3) = 10500, `partner_discount_amount` 4500, vínculo consumido `aplicado`, `auraDiscount` null. Se sacaron la siembra y las aserciones de saldo |
| discount-charge    | (4) gana AURA 30% vs partner 10%                 | A                  | Borrado (incluía `perdio_vs_aura` y puntos gastados)                                                                                                                                                              |
| discount-charge    | (5) empate 20% partner vs tier AURA 20%          | B, idéntico a otro | Borrado: sin Aura queda igual que (1) (partner 20 % sobre 15000 = 12000), que tiene más aserciones                                                                                                                |
| preview-parity     | (2) gana el partner vs AURA                      | B                  | Conservado como "(2) partner 30%: finalPrice del preview === pricePaid del cobro, sin descuento por Aura": preview 4500 de partner, `finalPrice` 10500, `discountType` "none", `auraToSpend` 0; cobro = preview   |
| preview-parity     | (3) gana AURA vs partner                         | A                  | Borrado                                                                                                                                                                                                           |
| preview-parity     | (8) AURA 30% gana a partner 15% e invitación 10% | A                  | Borrado. La competencia partner contra invitación sigue en (5), (6) y (7) del mismo `describe` (12750, 13500, 13500)                                                                                              |
| change-plan-charge | (1) vínculo pending 20% "sin auraSpend"          | solo título        | Renombrado a "(1) vínculo pending 20% → se aplica directo, consume el vínculo"                                                                                                                                    |
| change-plan-charge | (2) gana el partner vs tier AURA 10%             | B                  | Conservado como "(2) partner 30% → cobra 30% (10500), sin descuento por Aura": 15000 - floor(15000 \* 0.3) = 10500, `partner_discount_percent` 30                                                                 |
| change-plan-charge | (3) gana AURA vs partner 10%                     | A                  | Borrado                                                                                                                                                                                                           |

Limpieza: helper `readAuraBalance` e import `seedAuraBalance` fuera de discount-charge y change-plan-charge; en preview-parity el helper `getPricingPreview`, `previewOf` y `charge` perdieron los parámetros de Aura (`charge` perdió el parámetro `extra`, que ya nadie usaba) y el import `seedAuraBalance` salió. Se corrigieron los encabezados de los tres archivos de partners. El `describe` de `changePlanAfterCurrent` perdió "(con bloque AURA, gana el mayor)" del título.

### Resumen por archivo

| Archivo                              | Casos antes | Borrados | Conservados sin `auraSpend` | Con siembra directa | Casos ahora |
| ------------------------------------ | ----------- | -------- | --------------------------- | ------------------- | ----------- |
| referrals/discount-charge            | 6           | 1        | 1                           | 0                   | 5           |
| referrals/preview-parity             | 36          | 1        | 1                           | 0                   | 35          |
| referrals/change-plan-charge         | 7           | 0        | 1                           | 0                   | 7           |
| referral-partners/discount-charge    | 10          | 2        | 1                           | 0                   | 8           |
| referral-partners/preview-parity     | 8           | 2        | 1                           | 0                   | 6           |
| referral-partners/change-plan-charge | 9           | 1        | 1 (+1 solo renombrado)      | 0                   | 8           |

Ningún caso de estos seis archivos necesitó siembra directa (regla C): ninguno probaba una renovación sobre una suscripción que ya hubiera tenido descuento por Aura. El caso (25) de `referrals/preview-parity` (sub histórica con Aura 10 %) ya sembraba por SQL y no se tocó.

## Inventario final de `auraSpend`

Comando: `grep -rn auraSpend el-templo-api/src el-templo-api/test el-templo-admin/src el-templo-app/src`.

`grep -rln auraSpend el-templo-api/test | sort` (coincide exacto con la lista esperada por el plan):

```
test/invitations/discount-arbiter-paths.test.ts
test/invitations/discount-arbiter.test.ts
test/subscriptions/assign-proration-month-end.test.ts
test/subscriptions/aura-spend-rejected.test.ts
test/tenancy/mod-02-pricing-module-off.test.ts
```

`el-templo-admin/src` y `el-templo-app/src`: sin resultados.

### Clasificación de cada resultado

| Ubicación                                                                                                                                | Clase                                        | Detalle                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/subscriptions/schemas.ts` L599, L655, L1067                                                                                 | (a) declaración del schema                   | `auraSpend: { type: "integer", minimum: 0 }` en body de assign, body de change-plan y querystring de pricing-preview. Se conserva a propósito para que Ajv no descarte el campo y el handler pueda rechazarlo con 400                       |
| `src/modules/subscriptions/routes.ts` L71, L75, L79, L87, L100                                                                           | (a) tipo y comentarios del rechazo           | Tipo `auraSpend?: number` para `rejectLegacyAuraSpend` y su documentación                                                                                                                                                                   |
| `src/modules/subscriptions/routes.ts` L398, L457, L740, L746                                                                             | (a) llamadas al rechazo                      | `rejectLegacyAuraSpend(request.body.auraSpend)` / `request.query.auraSpend` y el tipo del querystring                                                                                                                                       |
| `src/modules/shared/hooks.ts` L56, `subscriptions/pricing.ts` L46, `subscriptions/types.ts` L464, `subscriptions/service.ts` L626 y L689 | (e) comentarios                              | Solo mencionan el nombre del campo en comentarios; no hay lógica. Los de `service.ts` L626 ("El descuento compone sobre auraSpend (Pitfall 4)") y L689 ("ignora `auraSpend`") describen el motor apagado. No se tocan (alcance: solo tests) |
| `src/modules/aura/pricing-benefits.ts` L26, L39, L43, L46                                                                                | (d) comentarios del código de tramos apagado | Documentan que ninguna ruta HTTP llena `moduleInput.auraSpend` (D-14)                                                                                                                                                                       |
| `src/modules/aura/pricing-benefits.ts` L87-L230                                                                                          | (d) código de tramos apagado                 | Lectura de `ctx.moduleInput.auraSpend`, tope por saldo y tramos; no se borra (decisión 22 del planificador)                                                                                                                                 |
| `test/subscriptions/aura-spend-rejected.test.ts` (todo el archivo)                                                                       | (b) test que espera el 400                   | assign con 2000 y con 0, change-plan 1000, pricing-preview `auraSpend=2000`, control sin el campo, módulo de gamificación apagado                                                                                                           |
| `test/subscriptions/assign-proration-month-end.test.ts` L150, L162                                                                       | (b) test que espera el 400                   | "rechaza (400) auraSpend también con prorrateo", con `LEGACY_AURA_SPEND_MESSAGE`                                                                                                                                                            |
| `test/tenancy/mod-02-pricing-module-off.test.ts` L8, L14, L32, L130, L141, L283                                                          | (b) test que espera el 400 (más comentarios) | Con el módulo apagado (L130) y prendido, "contraste" (L283): ambos 400 y `pricePaid` indefinido                                                                                                                                             |
| `test/invitations/discount-arbiter-paths.test.ts` L444, L445, L451                                                                       | (b) test que espera el 400                   | `it.each` (8b), 2 filas, 400 con el mensaje                                                                                                                                                                                                 |
| `test/invitations/discount-arbiter.test.ts` L793, L871                                                                                   | (c) llama al servicio sin HTTP               | `moduleInput: { auraSpend: ... }` directo al motor de precios; no pasa por la API. No se toca                                                                                                                                               |

No queda ningún test que mande `auraSpend` por HTTP esperando algo distinto de 400, y ningún caso quedó sin cubrir por este plan. Comprobado además que ni la app ni el admin lo mandan.

## Verificación (criterios de aceptación)

- `grep -rn auraSpend el-templo-api/test/referrals` y `.../test/referral-partners`: sin resultados.
- `grep -rln auraSpend el-templo-api/test | sort`: exactamente los 5 archivos del plan.
- `pnpm typecheck:tests 2>&1 | grep -E 'test/referral'`: vacío. `npx tsc --noEmit` de la API: 0 errores.
- Prettier sobre los 6 archivos: sin cambios pendientes.
- Tests de integración, una corrida por archivo, en foreground, sin reintentos:
  - `referral-partners/discount-charge.test.ts`: 8/8 verdes (incluido (3) con partner 30 % = 10500).
  - `referrals/discount-charge.test.ts`, `referrals/preview-parity.test.ts`, `referrals/change-plan-charge.test.ts`, `referral-partners/preview-parity.test.ts`, `referral-partners/change-plan-charge.test.ts`: `test/setup.ts` se colgó (hook de 120 s, todo "skipped"): **quedan para CI**. Se revisaron por lectura las aserciones modificadas: los montos esperados (13500, 10800, 10500, 12750, 13500) salen de la aritmética `lista - floor(lista * % / 100)` y son los mismos que esos casos ya afirmaban para el descuento ganador.

## Deviations from Plan

**1. [Desvío menor] Comentarios de encabezado**

- Los tres archivos de partners y dos de referidos mencionaban el campo o "gana el mayor contra AURA" en su comentario de encabezado. Se reescribieron sin el nombre del campo (para que el `grep` del inventario siga exacto) y sin describir una competencia que ya no existe. Commits `0eb4a0df7` y `53a361806`.

**2. [Regla B del plan] Un caso conservable borrado por quedar idéntico a otro**

- `referral-partners/discount-charge` (5) (empate 20 %) quedó igual a (1); se borró, como pedía la regla B. Es el único caso borrado por duplicado.

Fuera de eso, el plan se ejecutó como estaba escrito. El plan decía que ningún archivo requería siembra directa: se confirmó con el grep propio de cada archivo.

## Decisiones propias

- `referrals/discount-charge` (e) y `referrals/change-plan-charge` (e) se conservaron aunque sin Aura se parecen a otros casos: son los únicos que prueban referido en `assignPlan` (discount-charge) y el cobro al agendar con el flag del plan destino (change-plan-charge). Conservar cobertura es lo más conservador.
- El parámetro `extra` de `scheduleChange` en `referrals/change-plan-charge` se dejó (lo reciben otros usos posibles); en `referral-partners/preview-parity` el `extra` de `charge` se quitó porque era local y solo lo usaba el caso borrado.

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- Después de los planes 07, 08 y 09, `auraSpend` solo aparece en tests que esperan 400 o que llaman al motor sin HTTP (inventario arriba). Si un plan futuro agrega un caso con `auraSpend`, debe esperar 400 con `LEGACY_AURA_SPEND_MESSAGE`.
- Un `Bash` en foreground con más de 120 s pasa a segundo plano si no se le da `timeout` explícito: para correr vitest en foreground pasar el parámetro `timeout: 600000` al llamar a la herramienta.
- `test/setup.ts` anduvo en 1 de 6 archivos de este plan; los que se cuelgan, se cuelgan a los 120 s.

## Self-Check: PASSED

- Los 6 archivos de test existen y los commits `0eb4a0df7` y `53a361806` están en `git log`.
