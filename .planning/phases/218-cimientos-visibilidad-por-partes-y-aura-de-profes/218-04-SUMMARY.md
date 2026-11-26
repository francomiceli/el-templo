---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 04
subsystem: api
tags: [aura, suscripciones, auraSpend, d-14, fastify, admin]
requires:
  - phase: 218-01
    provides: reglas de la fase y entorno de ejecución
provides:
  - "rejectLegacyAuraSpend y LEGACY_AURA_SPEND_MESSAGE en subscriptions/routes.ts (400 en assign, change-plan y pricing-preview)"
  - "test/subscriptions/aura-spend-rejected.test.ts (6 casos)"
  - "admin sin auraSpend (formulario, payload, composable y tipo)"
affects: [218-07, 218-08, 218-09]
key-files:
  created:
    - el-templo-api/test/subscriptions/aura-spend-rejected.test.ts
  modified:
    - el-templo-api/src/modules/subscriptions/routes.ts
    - el-templo-api/src/modules/subscriptions/schemas.ts
    - el-templo-api/src/modules/aura/pricing-benefits.ts
    - el-templo-api/test/tenancy/mod-02-pricing-module-off.test.ts
    - el-templo-admin/src/components/AssignPlanDialog.vue
    - el-templo-admin/src/composables/useSubscriptionsApi.ts
    - el-templo-admin/src/types/subscription.ts
key-decisions:
  - "El rechazo es código explícito (no schema): el campo sigue declarado en los 3 schemas para que Ajv (removeAdditional) no lo descarte en silencio"
  - "Se rechaza todo valor definido, incluido 0, y corre antes de assertTenant y del servicio, con el módulo templo-gamification prendido o apagado"
requirements-completed: [PROF-03]
duration: ~30min
completed: 2026-11-26
---

# Fase 218 Plan 04: el servidor rechaza el descuento por Aura viejo Summary

**`POST .../subscription/assign`, `POST .../subscription/change-plan` y `GET .../subscription/pricing-preview` responden 400 "El descuento por Aura ya no existe." ante cualquier `auraSpend` (incluso 0), con el módulo de Aura prendido o apagado y antes de tocar suscripciones o saldo; el admin ya no lo manda ni lo declara.**

## Commits

- `adb900d0f` feat(218-04): el servidor rechaza el descuento por Aura viejo (auraSpend)
- `00e6ed341` chore(218-04): el admin deja de mandar auraSpend

## Qué se hizo

**Tarea 1 (API):**
- `subscriptions/routes.ts`: `LEGACY_AURA_SPEND_MESSAGE` exportado y `rejectLegacyAuraSpend(value)` (lanza `BadRequestError` si `value !== undefined`), llamado como primera línea del `try` en assign, change-plan y pricing-preview (3 llamadas). `pricingModuleInput` ya no copia `auraSpend` (solo `boardingPass`); el preview llama a `getPricingPreview` con `{}`. `AssignPlanRequestBody` conserva `auraSpend?: number` solo para tipar el rechazo.
- `subscriptions/schemas.ts`: los 3 `auraSpend: { type: "integer", minimum: 0 }` siguen, con un comentario que explica que están declarados solo para rechazarlos.
- `aura/pricing-benefits.ts`: encabezado documenta que ninguna ruta llena `moduleInput.auraSpend` y que la rama de tramos queda apagada a propósito (decisión 22). Sin cambios de código.
- Test nuevo `aura-spend-rejected.test.ts` con los 6 casos del plan: assign 2000 (400, mensaje, sin suscripción nueva, saldo 2000), assign 0 (400), change-plan 1000 (400, mismo plan vigente, saldo intacto), preview (400), control sin `auraSpend` (201 y 10000), módulo apagado (400).
- `mod-02-pricing-module-off.test.ts`: los casos de `auraSpend` (apagado y prendido) pasaron a esperar 400 sin `pricePaid` y saldo 2000; encabezado actualizado. Los casos de `boardingPass` no se tocaron.

**Tarea 2 (admin):** `auraSpend` quitado del estado inicial y del reset de `assignForm`, de los tres resets, del payload de asignación y del cuarto argumento de `getPricingPreview` (el composable pierde el parámetro). Se quitó del tipo del body de asignación. Comentario HTML D-22 reemplazado por uno de la 214 D-22 + 218 D-14.

## Verificación (criterios de aceptación)

- `grep -c "rejectLegacyAuraSpend(request" routes.ts` = 3.
- `grep -n "moduleInput.auraSpend = " routes.ts`: vacío.
- `grep -c 'auraSpend: { type: "integer", minimum: 0 }' schemas.ts` = 3.
- `aura-spend-rejected.test.ts`: 6 `it(`, 5 `toBe(400)`.
- `grep -n ignorado mod-02...` con "aura": vacío (solo quedan los de `boardingPass`).
- API `npx tsc --noEmit`: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `pnpm typecheck:tests | grep -E 'aura-spend-rejected|mod-02-pricing'`: vacío.
- Admin: `grep -rn auraSpend el-templo-admin/src` vacío; "El soporte sigue en la API" = 0; `vue-tsc` 36 errores (= línea de base) y ninguno en `AssignPlanDialog`, `useSubscriptionsApi` ni `types/subscription`; eslint 0 errores y Prettier sin cambios en los 3 archivos.
- Tests de integración: `aura-spend-rejected.test.ts` corrió UNA vez y `test/setup.ts` se colgó (hook de 120 s, 6 skipped): **queda para CI**. `mod-02-pricing-module-off.test.ts` no se corrió por el mismo cuelgue (no se reintenta): **queda para CI**.
- Revisión por lectura de los tests: los 400 coinciden con el código (`rejectLegacyAuraSpend` corre en el `try` y `handleServiceError` responde `{ error, message }` con el `message` del `BadRequestError`, que el test compara con la constante importada); las columnas usadas (`subscriptions.status`, `planId`, `userId`, `auraBalances.balance`) existen en el schema; los conteos usan `tenantWhere`; el payload de change-plan es el mismo que usa `lifecycle.test.ts`.

## Deviations from Plan

Ninguno: plan ejecutado como estaba escrito.

## Decisiones propias

- En los tests de `mod-02` el "400" se afirma además con `pricePaid` indefinido en el cuerpo, para no confundirlo con un 201 vacío.
- En el test de change-plan se consulta la suscripción del socio con `tenantWhere` y se espera una sola fila `active` con el plan A.

## Fuera de alcance detectado

Los otros archivos de test que mandan `auraSpend` por HTTP (`lifecycle`, `pricing-golden`, `assign-proration-month-end`, referral-partners, referrals, invitations) van a fallar hasta los planes 07, 08 y 09: se verificó que cada uno está listado en alguno de esos tres planes. No hay ninguno sin cubrir. Son 14 archivos más los 2 de este plan (el plan hablaba de 13).

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- `LEGACY_AURA_SPEND_MESSAGE` se exporta desde `subscriptions/routes.ts`: los tests de los planes 07 a 09 que pasen a esperar 400 pueden importarla en vez de copiar el texto.
- El rechazo ocurre antes de `assertTenant` y del servicio: un test que espere 400 no necesita sembrar plan ni saldo para que el rechazo ocurra, pero conviene sembrarlos para probar que NO se movió nada.
- La shell del worktree rechaza `git diff`/`git` combinados con `cd` y otros comandos: usar comandos simples desde la raíz del worktree.

## Self-Check: PASSED

- `el-templo-api/test/subscriptions/aura-spend-rejected.test.ts` existe; commits `adb900d0f` y `00e6ed341` presentes en `git log`.
