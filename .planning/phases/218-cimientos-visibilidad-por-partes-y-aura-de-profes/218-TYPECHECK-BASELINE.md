# Fase 218 — Línea de base de typecheck del worktree

- Fecha: 2026-11-26
- HEAD: `29dad2f94` (rama `feat/comunidad-2`)
- Regla para los planes siguientes: "sin errores nuevos" = ningún `archivo: código` que no esté en estas listas (las líneas se mueven al editar; se compara por archivo y código).

## node_modules por symlink (sin instalar nada)

| Carpeta del worktree | Proveedor | md5 del lockfile (igual en ambos) |
| --- | --- | --- |
| `node_modules` (raíz) | `/home/franco/projects/el-templo/node_modules` (ya existía) | package.json `def354cc8e` |
| `el-templo-api/node_modules` | `/home/franco/projects/et-comunidad/el-templo-api/node_modules` | `b783a93688` |
| `el-templo-app/node_modules` | `/home/franco/projects/et-202-carga/el-templo-app/node_modules` | `063bf7a8e6` |
| `el-templo-admin/node_modules` | `/home/franco/projects/el-templo/el-templo-admin/node_modules` | `8cd26e21a3` |

`.env` y `.env.development` de la API enlazados a `/home/franco/projects/el-templo/el-templo-api/` (su `DB_HOST` es `localhost`). Solo para que la API arranque en los tests; prohibido usarlos para migrar la base de desarrollo. Todos ignorados por git.

## API (`el-templo-api`)

- `npx tsc --noEmit`: 0 errores.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`.

## App (`el-templo-app`)

Comando: `/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json` — 20 errores (todos ajenos a la fase; vienen de `import.meta.env` sin tipos y de módulos sin declaración).

- src/boot/__tests__/axios-refresh-lock.test.ts(110): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(117): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(118): TS2322
- src/boot/axios.ts(28): TS2339
- src/boot/axios.ts(182): TS2339
- src/boot/axios.ts(184): TS2339
- src/boot/axios.ts(185): TS2339
- src/boot/sentry.ts(55): TS2339
- src/boot/sentry.ts(61): TS2339 (x2)
- src/boot/sentry.ts(67): TS2339
- src/boot/staging-marker.ts(13): TS2339
- src/config/featureFlags.ts(40): TS2339
- src/modules/onboarding/components/OnboardingQuestion.vue(4): TS2339 (x2)
- src/pages/ChangePasswordPage.vue(5): TS2339
- src/pages/IndexPage.vue(78): TS2339
- src/router/index.ts(1): TS2307
- src/router/routes.ts(145): TS7016
- src/utils/logger.ts(29): TS2339

## Admin (`el-templo-admin`)

Mismo comando de `vue-tsc` — 36 errores (ajenos a la fase).

- src/boot/__tests__/axios-refresh-lock.test.ts(1): TS2307
- src/boot/__tests__/axios-refresh-lock.test.ts(80): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(103): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(104): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(245): TS7006 (x2)
- src/boot/__tests__/axios-refresh-lock.test.ts(263): TS7006
- src/components/ProgramWizardDialog.vue(646): TS2352
- src/components/QrScannerDialog.vue(43): TS2307
- src/components/caja/BandejaPendientesTab.vue(38): TS2339
- src/components/deudas/PorSocioTab.vue(98): TS2345
- src/components/feedback/ClassRatingsPanel.vue(56): TS2322
- src/components/scheduling/SesionesDePruebaDialog.vue(275): TS2345
- src/components/sessions/EditableBlockCard.vue(729): TS2769
- src/components/treemap/ExerciseFlowNode.vue(61): TS2367
- src/components/treemap/VariantFlowNode.vue(38): TS2367
- src/pages/AnatomiaPage.vue(84): TS2322
- src/pages/AnatomiaPage.vue(110): TS2322
- src/pages/HorariosPage.vue(1102): TS2322
- src/pages/SessionEditPage.vue(67): TS2322
- src/stores/__tests__/useAuthStore.test.ts(1): TS2307
- src/stores/__tests__/useAuthStore.test.ts(70): TS7006 (x2)
- src/stores/__tests__/useAuthStore.test.ts(90): TS7006
- src/utils/__tests__/exercise-search-rank.test.ts(1): TS2307
- src/utils/__tests__/extract-error.test.ts(1): TS2307
- src/utils/__tests__/novedades-push.test.ts(1): TS2307
- src/utils/__tests__/novedades-scope.test.ts(1): TS2307
- src/utils/__tests__/recategorizacion-historico.test.ts(1): TS2307
- src/utils/__tests__/relative-time.test.ts(1): TS2307
- src/utils/__tests__/sede-cobro-jornada.test.ts(1): TS2307
- src/utils/__tests__/trial-booking-changes.test.ts(1): TS2307
- src/utils/__tests__/wellhub-label.test.ts(1): TS2307
- src/utils/pdf/session-pdf-builder.ts(224): TS2339
- src/utils/pdf/session-pdf-builder.ts(623): TS2322
- src/utils/pdf/session-pdf-builder.ts(818): TS2322
