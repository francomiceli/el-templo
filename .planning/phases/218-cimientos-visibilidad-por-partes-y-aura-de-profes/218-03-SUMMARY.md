---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 03
subsystem: api
tags: [aura, regalos, profes, tenant_settings, fastify]
requires:
  - phase: 218-01
    provides: reglas de la fase y entorno de ejecución
provides:
  - "COACH_GIFT_WARN_AFTER, isValidCoachGiftWarnAfter, coachGiftNeedsWarning (>=), coachSessionOverWarn (>) en gift-rules.ts"
  - "COACH_GIFT_WARN_SETTING_KEY, getCoachGiftWarnAfter, setCoachGiftWarnAfter en gift-settings.ts"
  - "GET/PUT /api/admin/aura/gift-settings con coachGiftAmount y coachGiftWarnAfter"
affects: [218-06, 218-13]
key-files:
  modified:
    - el-templo-api/src/modules/aura/gift-rules.ts
    - el-templo-api/src/modules/aura/gift-settings.ts
    - el-templo-api/src/modules/aura/gift-schemas.ts
    - el-templo-api/src/modules/aura/gift-admin-routes.ts
    - el-templo-api/test/unit/aura-gift-rules.test.ts
    - el-templo-api/test/aura/gift-settings.test.ts
    - el-templo-api/test/aura/gifts-coach.test.ts
key-decisions:
  - "El umbral vive en tenant_settings (aura.gift_coach_warn_after), 3 por defecto, rango 1 a 50, lectura fail-closed al default"
  - "PUT sin ninguno de los dos campos responde 400 con 'Mandá coachGiftAmount o coachGiftWarnAfter.'"
duration: ~25min
completed: 2026-11-26
---

# Fase 218 Plan 03: umbral del aviso al profe Summary

**El umbral "Aviso al profe" (3 regalos por sesión, rango 1 a 50) es un ajuste del gimnasio en `tenant_settings`, con reglas puras `>=` para el aviso y `>` para la marca de gerencia, editable por dueño y admin en la misma ruta `/gift-settings` que el valor del regalo.**

## Commits

- `0881b87c9` feat(218-03): umbral del aviso al profe como ajuste del gimnasio
- `70102c256` feat(218-03): GET y PUT /gift-settings con el umbral del aviso al profe

## Qué se hizo

- **Reglas puras** (`gift-rules.ts`): `COACH_GIFT_WARN_AFTER = { default: 3, min: 1, max: 50 }`, `isValidCoachGiftWarnAfter`, `coachGiftNeedsWarning(dados, umbral)` = `>=` (con 3 dados el cuarto avisa) y `coachSessionOverWarn(regalos, umbral)` = `>` (D-12, D-13).
- **Lectura y escritura** (`gift-settings.ts`): refactor DRY con dos helpers privados (`readIntegerSetting`, `writeIntegerSetting`); `getCoachGiftAmount` y `setCoachGiftAmount` conservan firma, mensaje y texto del warn; se agregan `getCoachGiftWarnAfter` y `setCoachGiftWarnAfter` ("Tiene que ser un número entero entre 1 y 50.").
- **Ruta** (`gift-schemas.ts`, `gift-admin-routes.ts`): GET devuelve los dos valores (en paralelo); PUT acepta uno o los dos, sin `required` en el body; con body vacío lanza `BadRequestError`. El esquema de respuesta pasó a llamarse `giftSettingsResponseSchema` y declara el campo nuevo. Sin rutas nuevas: `tenant-manifest.ts` intacto.
- **Tests**: unitarios de las 4 reglas (40 en verde); integración (f) a (j) en `gift-settings.test.ts`; (11c), (11d), (11e) en `gifts-coach.test.ts` y aserciones (4) y (11) ampliadas.

## Verificación (criterios de aceptación)

| Criterio | Resultado |
| --- | --- |
| `"aura.gift_coach_warn_after"` en `src` | 1 (solo gift-settings.ts) |
| `tenantWhere(tenantSettings, ctx)` en gift-settings.ts | 1 |
| Mensajes "entre 1 y 10" / "entre 1 y 50" | 1 y 1 |
| `required: ["coachGiftAmount"]` en gift-schemas.ts | sin resultados |
| Casos (11c)/(11d)/(11e) | 3 |
| `toEqual({ coachGiftAmount: N })` suelto en gifts-coach | sin resultados |
| `git diff HEAD~1 -- test/tenant-manifest.ts` | vacío |
| `tsc --noEmit` (API) | 0 errores |
| `pnpm lint:tenant` | DISCREPANCIAS: 0 |
| `pnpm typecheck:tests` filtrado por gifts-coach / gift-settings / aura-gift-rules | sin líneas |
| Unitario `aura-gift-rules.test.ts` | 40/40 verde |
| Integración `gift-settings.test.ts` y `gifts-coach.test.ts` | **quedan para CI**: `test/setup.ts` se colgó (hook de 120 s, todo "skipped"), no se reintentó |

## Barrido por lectura de tests que podían romperse

- `grep coachGiftAmount` con `toEqual/toStrictEqual` en todo `el-templo-api/test`: solo las líneas (4) y (11) de `gifts-coach.test.ts` (ya ajustadas) y la (11c) nueva.
- `gifts-void.test.ts` hace `PUT /gift-settings` con `{ coachGiftAmount }` y solo exige 200: sigue válido (el body ya no exige el campo pero lo acepta). Su limpieza borra solo la clave del valor; no toca la del umbral, que ese archivo no escribe.
- `iso-01-manifiesto.test.ts` y `tenant-manifest.ts`: las dos rutas ya estaban declaradas, no cambian.
- Admin: `useAuraGiftsApi.ts` / `RegalosTab.vue` mandan y leen solo `coachGiftAmount`; compatible con la respuesta ampliada (campo extra ignorado). No se tocó el admin.

## Desvíos respecto del plan

- **`clearOwnKey` / `borrarValorDelProfe` sin `tenantWhere`**: el plan pedía borrar también la clave del umbral "con `tenantWhere`". Los helpers existentes borran por clave en todos los gimnasios (hace falta para limpiar también las filas del gimnasio 2 que crea el caso (e) y (j)), así que se extendió con `inArray(settingKey, [las dos claves])` en lugar de agregar `tenantWhere`, que habría dejado filas sueltas del gimnasio 2. Es código de test, no lo alcanza `lint:tenant`.

## Decisiones propias

- Orden de validación del PUT: el esquema de Fastify rechaza fuera de rango con 400 antes del chequeo de rol (comportamiento previo, igual que el valor del regalo); un body vacío pasa el esquema y recién ahí el rol responde 403 a quien corresponda, y 400 al dueño/admin.
- La respuesta del PUT relee los dos valores (como pide el plan), así que devuelve siempre el estado final aunque se haya mandado solo uno.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (sin rutas ni superficie nueva).

## Lecciones para los ejecutores siguientes

- El umbral se lee con `getCoachGiftWarnAfter(db, ctx, log)`; las reglas son `coachGiftNeedsWarning(dados, umbral)` (`>=`, para el pop-up) y `coachSessionOverWarn(regalos, umbral)` (`>`, para la marca de gerencia). No re-declarar el literal de la clave: importar `COACH_GIFT_WARN_SETTING_KEY`.
- `GET /gift-settings` responde `{ coachGiftAmount, coachGiftWarnAfter }`: cualquier test nuevo que compare el cuerpo entero con `toEqual` tiene que incluir el segundo campo.
- Los tests que escriben ajustes en `tenant_settings` deben limpiar AMBAS claves (`COACH_GIFT_SETTING_KEY` y `COACH_GIFT_WARN_SETTING_KEY`) con `inArray`, sin filtrar por gimnasio, para barrer también las filas del gimnasio 2.
- Un `python3 - <<'EOF'` por stdin sí funcionó en la shell del worktree para ediciones masivas con `assert count == 1`; los heredocs de bash para crear archivos siguen siendo mala idea (usar Write).
- `test/setup.ts` se colgó otra vez en local (120 s por archivo, todo "skipped"): cada intento cuesta unos 2 minutos, correr cada archivo UNA vez y seguir.

## Self-Check: PASSED

- Commits `0881b87c9` y `70102c256` presentes en `feat/comunidad-2`.
- Los 7 archivos de `files_modified` modificados y commiteados.
