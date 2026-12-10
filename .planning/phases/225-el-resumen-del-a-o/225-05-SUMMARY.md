---
phase: 225-el-resumen-del-a-o
plan: 05
subsystem: app/share
tags: [share, copy, D-20]
requires: [225-04]
provides: [linea sin codigo D-20 en todas las piezas]
key-files:
  modified:
    - el-templo-app/src/modules/share/share-copy.ts
    - el-templo-app/src/modules/share/piece-spec.ts
    - el-templo-app/src/modules/share/__tests__/share-copy.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-spec.test.ts
metrics:
  tasks: 1
  files: 4
---

# Phase 225 Plan 05: línea sin código (D-20) Summary

Con el código oculto todas las piezas de la 223 dejan de invitar: dicen «Escribí a @cuenta» + «1 sesión gratis de prueba», y la invitación muestra 1 sesión en el número grande.

## Qué se hizo

- `share-copy.ts`: constante exportada `NO_CODE_TRIAL_SESSIONS = 1`; sin código la cola usa ese 1 fijo (ignora `accesses`); «Escribile a» pasó a «Escribí a».
- `piece-spec.ts`: `buildPieceSpec` reemplaza el hero de la pieza `invite` cuando `code === null` por `{ value: '1', unit: 'sesión\ngratis\nde prueba' }`. Otras piezas no se tocan.
- Solo app: el servidor no tiene ningún texto de estas piezas (grep sin resultados), no hubo cambios en la API.

## Textos finales

- Con código y cuenta (sin cambios): `Usá el código FRAN-7K2Q en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba` (compacta: sin la cola).
- Sin código, con cuenta: `Escribí a @eltemplomdp para tener 1 sesión gratis de prueba`.
- Sin código, con cuenta, compacta (invitación): `Escribí a @eltemplomdp y vení a probar`.
- Sin código ni cuenta: sin línea (igual que antes).
- Hero invitación con código: `3` / «sesiones gratis de prueba». Sin código: `1` / «sesión gratis de prueba».

## Commits

- `504763a23` test(225-05): línea sin código y número de la invitación (D-20)
- `801b68f80` feat(225-05): línea sin código de D-20 en todas las piezas

## Verificación

- RED confirmado: 5 tests fallaban antes del código.
- Vitest `src/modules/share` completo: 17 archivos, 286 tests en verde (incluye `build-invite-piece.test.ts` sin cambios). Se agregaron 7 tests (4 en share-copy, 3 en piece-spec) y se reescribieron 2 existentes (los que afirmaban «Escribile» y «3 sesiones» sin código).
- ESLint de los 4 archivos: 0.
- `check.sh app`: total 21, nuevos 0.
- `grep Escribile share-copy.ts`: 0.
- API no tocada: no corrió check.sh api ni lint:tenant.

## Supuestos

- D-20 es solo texto; se apoya en la sesión de prueba que ya tiene quien se registra (T-225-14, queda como pregunta de UAT para Franco).
- La invitación se identifica por `piece.key.kind === 'invite'` en `buildPieceSpec`.
- Con código oculto y sin cuenta, la línea sigue sin existir; el hero igual pasa a 1.

## Desvíos

Ninguno.
