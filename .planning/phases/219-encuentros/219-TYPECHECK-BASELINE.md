# Fase 219 — Línea de base de typecheck

- Fecha: 2026-11-27
- HEAD: `c10a9dac8` (rama `feat/comunidad-2`)
- Regla: "sin errores nuevos" = ningún par archivo+código fuera de estas listas (se compara por archivo y código, no por línea). Cada archivo de test nuevo del admin suma un TS2307 esperado (no hay vitest en el admin).
- node_modules por symlink: los mismos de la 218 (ya existían, no se tocó nada).

## API (`el-templo-api`)

- `node_modules/.bin/tsc --noEmit -p tsconfig.json`: 0 errores.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`.

## App (`el-templo-app`)

`/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json`: 20 errores. Igual a la 218 (mismos pares archivo+código). Lista:

- src/boot/__tests__/axios-refresh-lock.test.ts(110): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(117): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(118): TS2322
- src/boot/axios.ts(182): TS2339
- src/boot/axios.ts(184): TS2339
- src/boot/axios.ts(185): TS2339
- src/boot/axios.ts(28): TS2339
- src/boot/sentry.ts(55): TS2339
- src/boot/sentry.ts(61): TS2339
- src/boot/sentry.ts(61): TS2339
- src/boot/sentry.ts(67): TS2339
- src/boot/staging-marker.ts(13): TS2339
- src/config/featureFlags.ts(40): TS2339
- src/modules/onboarding/components/OnboardingQuestion.vue(4): TS2339
- src/modules/onboarding/components/OnboardingQuestion.vue(4): TS2339
- src/pages/ChangePasswordPage.vue(5): TS2339
- src/pages/IndexPage.vue(78): TS2339
- src/router/index.ts(1): TS2307
- src/router/routes.ts(145): TS7016
- src/utils/logger.ts(29): TS2339

## Admin (`el-templo-admin`)

Mismo comando: 36 errores. Igual a la 218 (mismos pares archivo+código). Lista:

- src/boot/__tests__/axios-refresh-lock.test.ts(1): TS2307
- src/boot/__tests__/axios-refresh-lock.test.ts(103): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(104): TS2322
- src/boot/__tests__/axios-refresh-lock.test.ts(245): TS7006
- src/boot/__tests__/axios-refresh-lock.test.ts(245): TS7006
- src/boot/__tests__/axios-refresh-lock.test.ts(263): TS7006
- src/boot/__tests__/axios-refresh-lock.test.ts(80): TS2322
- src/components/ProgramWizardDialog.vue(646): TS2352
- src/components/QrScannerDialog.vue(43): TS2307
- src/components/caja/BandejaPendientesTab.vue(38): TS2339
- src/components/deudas/PorSocioTab.vue(98): TS2345
- src/components/feedback/ClassRatingsPanel.vue(56): TS2322
- src/components/scheduling/SesionesDePruebaDialog.vue(275): TS2345
- src/components/sessions/EditableBlockCard.vue(729): TS2769
- src/components/treemap/ExerciseFlowNode.vue(61): TS2367
- src/components/treemap/VariantFlowNode.vue(38): TS2367
- src/pages/AnatomiaPage.vue(110): TS2322
- src/pages/AnatomiaPage.vue(84): TS2322
- src/pages/HorariosPage.vue(1102): TS2322
- src/pages/SessionEditPage.vue(67): TS2322
- src/stores/__tests__/useAuthStore.test.ts(1): TS2307
- src/stores/__tests__/useAuthStore.test.ts(70): TS7006
- src/stores/__tests__/useAuthStore.test.ts(70): TS7006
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

## Migraciones: máximos vistos (2026-11-27, tras `git fetch origin`)

- `origin/master`: 0362_user_sepa_details_stop_from
- `origin/staging`: 0362_user_sepa_details_stop_from
- `et-bot-sp` y `et-192-tren` (`03[6-9]x`): ninguna
- Este worktree: 0363_member_profiles_community_parts

Número libre: 0364 (plan 01). El plan 03 usa 0365.
