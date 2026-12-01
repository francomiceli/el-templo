# Fase 221 — Línea de base de typecheck y de tests

- Fecha: 2026-12-01
- HEAD de partida: `c6723f12c` (rama `feat/comunidad-2`, ya con `origin/master` mezclado en `a91873c2c`). El plan 21 usa este HEAD.
- Regla: "sin errores nuevos" = la salida del comando de pares es IGUAL al bloque "Pares" de abajo: mismo archivo, mismo código, misma cantidad. Se compara por archivo y código, nunca por línea.
- Todo se midió SIN cambios de código: `git status --short` no mostraba nada al empezar. Ningún rojo se arregló.
- `vue-tsc` corrido con el binario del checkout principal (solo lectura), desde cada carpeta de app. Terminó con salida 2 en ambas apps (errores de base, es normal; se miró la salida cruda y terminó, no es un falso verde).
- Los números coinciden con `220.1-TYPECHECK-BASELINE.md` (pares de la app y del admin idénticos, 639 líneas / 263 `error TS` en los tipos de los tests de la API). Lo único distinto: `lint:tenant` cubre 317 accesos por exenciones (antes 316), por lo que trajo la mezcla de master.

## Lo que dejó la 220.1

| #   | Comprobación                                                                                                          | Resultado                                                                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `el-templo-api/src/modules/aura/gift-rules.ts`: `aura_gift_giver` y `aura_gift_giver_void` dentro de `GIFT_REFERENCE` | OK: L138 `giver: "aura_gift_giver"`, L139 `giverVoid: "aura_gift_giver_void"`                                                                                                                                                                                                |
| 2   | `el-templo-api/src/modules/aura/amounts.ts`: `giftMember: 2` y `giftGiver: 1`                                         | OK: L32 `giftMember: 2`, L34 `giftGiver: 1`                                                                                                                                                                                                                                  |
| 3   | `el-templo-api/src/modules/aura/gift-service.ts` usa `GIFT_REFERENCE.giver`                                           | OK: L505 `referenceType: GIFT_REFERENCE.giver` (también comentario en L28)                                                                                                                                                                                                   |
| 4   | `el-templo-api/src/modules/aura/gift-void.ts` usa `GIFT_REFERENCE.giverVoid`                                          | OK: L165 `referenceType: GIFT_REFERENCE.giverVoid`                                                                                                                                                                                                                           |
| 5   | `gift-rules.ts` exporta `giftWeekRange`                                                                               | OK: L65 `export function giftWeekRange(date: string)`                                                                                                                                                                                                                        |
| 5b  | (dato, no frena) `GIFT_WEEKLY_CAP`                                                                                    | Sigue existiendo: `gift-rules.ts` L71 `GIFT_WEEKLY_CAP = 2`, usado en `gift-service.ts` L83, L343, L415, L478. El plan 07 opcional de la 220.1 NO se ejecutó: el tope de 2 regalos por semana a la misma persona sigue vigente. No cambia nada de lo que construye esta fase |
| 6   | `el-templo-app/src/utils/encuentro-view.ts` exporta `asistoAuraBackdrop`                                              | OK: L303 `export function asistoAuraBackdrop(e: MemberEncuentro): number \| null`                                                                                                                                                                                            |
| 7   | `EncuentroCard.vue` usa `asistoAuraBackdrop`                                                                          | OK: L135 (import) y L164 `const auraBackdrop = computed(() => asistoAuraBackdrop(props.encuentro))`                                                                                                                                                                          |
| 8   | `el-templo-api/src/modules/auth/routes.ts` contiene `profilePhotoAuraAvailable`                                       | OK: L1203, L1206, L1305                                                                                                                                                                                                                                                      |
| 9   | Existe `220.1-06-SUMMARY.md`                                                                                          | OK: `.planning/phases/220.1-aura-que-invita/220.1-06-SUMMARY.md`                                                                                                                                                                                                             |

Ninguna fila dio "FALTA".

### Lo que cambió la 220.1 respecto de sus planes

Leídas las "Lecciones de la fase 220.1" de `220.1-EJECUTORES.md`. Sin desvíos que afecten a esta fase (nombres de referencias, montos y props quedaron como el contrato de `221-EJECUTORES.md`). Lo que sí sirve de la 220.1 ya está copiado en la sección de lecciones de la 221: `sql` en línea rompe `lint:tenant`, `gifts-push` y `gift-eligibility` tienen rojos previos, usar rutas absolutas.

## API

- `el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.json`: salida 0, 0 líneas de error.
- `pnpm --dir el-templo-api lint:tenant`: `DISCREPANCIAS: 0` (317 accesos cubiertos por exenciones, no suman).
- `NODE_OPTIONS=--max-old-space-size=8192 timeout 500 el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.test-check.json`: terminó (salida 2, no se quedó sin memoria; 40 s). Salida total: **639 líneas**, de ellas **263 con `error TS`** (el resto son líneas de continuación). Es la misma cifra de la 220.1: el criterio de cada plan es que no aparezcan líneas de los archivos de test que toca; los errores de `test/helpers.ts` (L679/L682) son de antes.

## Pares de la app

Comando (desde `el-templo-app/`):

```
cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 | grep -E "error TS[0-9]+" | sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' | sort | uniq -c
```

20 errores en 11 pares (igual a la línea de base de las fases 220 y 220.1):

```
      3 src/boot/__tests__/axios-refresh-lock.test.ts TS2322
      4 src/boot/axios.ts TS2339
      4 src/boot/sentry.ts TS2339
      1 src/boot/staging-marker.ts TS2339
      1 src/config/featureFlags.ts TS2339
      2 src/modules/onboarding/components/OnboardingQuestion.vue TS2339
      1 src/pages/ChangePasswordPage.vue TS2339
      1 src/pages/IndexPage.vue TS2339
      1 src/router/index.ts TS2307
      1 src/router/routes.ts TS7016
      1 src/utils/logger.ts TS2339
```

## Pares del admin

Comando (desde `el-templo-admin/`, mismo binario y misma tubería):

```
cd /home/franco/projects/et-comunidad-2/el-templo-admin && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 | grep -E "error TS[0-9]+" | sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' | sort | uniq -c
```

38 errores en 29 pares (igual a la línea de base de la 220.1):

```
      1 src/boot/__tests__/axios-refresh-lock.test.ts TS2307
      3 src/boot/__tests__/axios-refresh-lock.test.ts TS2322
      3 src/boot/__tests__/axios-refresh-lock.test.ts TS7006
      1 src/components/ProgramWizardDialog.vue TS2352
      1 src/components/QrScannerDialog.vue TS2307
      1 src/components/caja/BandejaPendientesTab.vue TS2339
      1 src/components/deudas/PorSocioTab.vue TS2345
      1 src/components/feedback/ClassRatingsPanel.vue TS2322
      1 src/components/scheduling/SesionesDePruebaDialog.vue TS2345
      1 src/components/sessions/EditableBlockCard.vue TS2769
      1 src/components/treemap/ExerciseFlowNode.vue TS2367
      1 src/components/treemap/VariantFlowNode.vue TS2367
      2 src/pages/AnatomiaPage.vue TS2322
      1 src/pages/HorariosPage.vue TS2322
      1 src/pages/SessionEditPage.vue TS2322
      1 src/stores/__tests__/useAuthStore.test.ts TS2307
      3 src/stores/__tests__/useAuthStore.test.ts TS7006
      1 src/utils/__tests__/encuentro-calendar.test.ts TS2307
      1 src/utils/__tests__/encuentro-wizard.test.ts TS2307
      1 src/utils/__tests__/exercise-search-rank.test.ts TS2307
      1 src/utils/__tests__/extract-error.test.ts TS2307
      1 src/utils/__tests__/novedades-push.test.ts TS2307
      1 src/utils/__tests__/novedades-scope.test.ts TS2307
      1 src/utils/__tests__/recategorizacion-historico.test.ts TS2307
      1 src/utils/__tests__/relative-time.test.ts TS2307
      1 src/utils/__tests__/sede-cobro-jornada.test.ts TS2307
      1 src/utils/__tests__/trial-booking-changes.test.ts TS2307
      1 src/utils/__tests__/wellhub-label.test.ts TS2307
      2 src/utils/pdf/session-pdf-builder.ts TS2322
      1 src/utils/pdf/session-pdf-builder.ts TS2339
```

Cada archivo de test NUEVO del admin suma un `TS2307` esperado.

## Tests de la app que ya fallan antes de la fase

Suite completa sin exclusiones (`cd el-templo-app && timeout 540 pnpm exec vitest run`, 24 s): **165 archivos (164 verdes, 1 rojo)** y **2941 tests (2939 verdes, 2 rojos)**. Los 2 rojos, ambos en `test/level-display.test.ts`:

- `test/level-display.test.ts` > level-display enum > exports the frozen tuple in declared enum order
- `test/level-display.test.ts` > level-display enum > TRAINING_LEVELS has exactly 5 entries

Fuera del alcance de la fase: NO se arreglan. La suite completa de la fase se corre con `--exclude test/level-display.test.ts` (entonces: 164 archivos, 2939 tests).

## Tests de integración antes de la fase

Cada archivo corrido solo, en primer plano, `timeout 590 npx vitest run <archivo> --hookTimeout=480000`, contra la MySQL local con la base plantilla ya armada (no hizo falta rearmarla). Ninguno se quedó sin tiempo.

| Archivo                                   | Verdes   | Rojos | Tiempo (total) |
| ----------------------------------------- | -------- | ----- | -------------- |
| `test/encuentros/member-read.test.ts`     | 13 de 13 | 0     | 58 s           |
| `test/encuentros/signup.test.ts`          | 15 de 15 | 0     | 47 s           |
| `test/encuentros/push.test.ts`            | 13 de 13 | 0     | 50 s           |
| `test/encuentros/admin-create.test.ts`    | 32 de 32 | 0     | 102 s          |
| `test/encuentros/admin-edit.test.ts`      | 18 de 18 | 0     | 60 s           |
| `test/encuentros/consent-country.test.ts` | 5 de 5   | 0     | 39 s           |
| `test/tenancy/iso-01-manifiesto.test.ts`  | 13 de 13 | 0     | 34 s           |

Además, para tener el dato con la base plantilla (los planes de la fase pueden tocar el libro de Aura):

| Archivo                              | Verdes   | Rojos     | Tiempo (total) |
| ------------------------------------ | -------- | --------- | -------------- |
| `test/aura/gifts-push.test.ts`       | 6 de 13  | 7 (abajo) | 58 s           |
| `test/aura/gift-eligibility.test.ts` | 33 de 34 | 1 (abajo) | 60 s           |

Rojos que YA estaban (no son de la fase, NO se arreglan; siguen rojos con la base plantilla):

`test/aura/gifts-push.test.ts`, 7 casos, los que leen la bandeja por `GET /api/members/notifications`:

- (1) regalo de alumno: la cola lleva el texto, la ruta y el tipo; tras el barrido la bandeja lo trae como regalo vigente
- (2) regalo del profe: título 'Tu profe Nombre te dio Aura' y regalo de tipo profe en la bandeja
- (3) receptor sin token: nada en la cola y UNA fila en la bandeja, con el regalo completo
- (4) con 'Regalos de Aura' apagado: sin push, pero el aviso queda en la bandeja y la Aura se acredita (#30)
- (5) anular el regalo no encola nada y la bandeja lo muestra anulado
- (10) #38: si quien regala no tiene nombre, la push y la bandeja no nombran a nadie ni dicen Alguien
- (11) ME-01: si quien regaló se oculta después, la bandeja ya no lo nombra, pero la fila guardada no se pierde

`test/aura/gift-eligibility.test.ts`, 1 caso: "ordena por hora de reserva y, sin reserva, por hora de check-in".

No se corrió `test/notifications/inbox-routes.test.ts` (rojo conocido por la zona horaria de la MySQL local, no lo toca esta fase salvo el plan 12).

## Manifiesto de rutas

`el-templo-api/test/tenancy/iso-01-manifiesto.test.ts` L534: `const ENTRADAS_BASELINE = 624;`. Es el número de partida: planes 04 (+1), 08 (+2), 09 (+1) y 11 (+1) lo llevan a 629.

## Migraciones

Después de `git fetch origin` (sin errores de red):

| Lugar                                                               | Máximo                                                                                                                                                       |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rama `feat/comunidad-2` (`ls` de `el-templo-api/src/db/migrations`) | `0367_community_consent.sql`                                                                                                                                 |
| `origin/master`                                                     | `0366_users_can_give_aura.sql` (el `ls-tree` muestra 0362 y luego 0366: master no tiene 0363 a 0365 ni 0367, que son de Comunidad 2 y solo están en la rama) |
| `origin/staging`                                                    | `0366_users_can_give_aura.sql` (igual: 0362, 0366)                                                                                                           |

Los tres primeros números libres para la fase: **0368** (índice de `aura_transactions`), **0369** (`encuentros.country`) y **0370** (`member_profiles.agora_seen_at`). Como lo indica `221-EJECUTORES.md`, cada plan que crea una migración vuelve a mirar antes de crearla.
