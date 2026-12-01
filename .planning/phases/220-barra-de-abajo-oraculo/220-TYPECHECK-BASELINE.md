# Fase 220 — Línea de base de typecheck

- Fecha: 2026-11-30
- HEAD: `146a03158` (rama `feat/comunidad-2`)
- Regla: "sin errores nuevos" = la salida del comando de pares es IGUAL al bloque "Pares" de abajo: mismo archivo, mismo código, misma cantidad. Se compara por archivo y código, nunca por línea.
- Alcance: la fase solo toca `el-templo-app` (DP-1). No toca la API ni el admin, por eso no hay línea de base de esos dos.
- node_modules por symlink: los mismos de la 218/219/219.1 (no se tocó nada).

## App (`el-templo-app`)

Comando (desde `el-templo-app/`, binario de `vue-tsc` del checkout principal; termina con salida 2 por los errores de base, es normal):

```
cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 | grep -E "error TS[0-9]+" | sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' | sort | uniq -c
```

20 errores en 11 pares. Igual a la 219.1 (mismos pares archivo+código; el error de `src/router/routes.ts` pasó de la línea 145 a la 151, mismo código). Lista:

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
- src/router/routes.ts(151): TS7016
- src/utils/logger.ts(29): TS2339

## Pares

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

## Tests que ya fallan antes de la fase

Suite completa de la app (`cd el-templo-app && timeout 540 pnpm exec vitest run`, HEAD `146a03158`): 142 archivos verdes y 1 rojo; 2560 tests verdes y 2 rojos. Los dos rojos, ambos en `el-templo-app/test/level-display.test.ts` (hay 6 niveles, aparece `kairos`, y el test espera 5):

- `test/level-display.test.ts` > level-display enum > exports the frozen tuple in declared enum order
- `test/level-display.test.ts` > level-display enum > TRAINING_LEVELS has exactly 5 entries

Fuera del alcance de la fase 220: NO se arreglan. La suite completa se corre con `--exclude test/level-display.test.ts`.
