---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 15
subsystem: verification
tags: [verification, uat, share]
requires: ["223-05", "223-13", "223-14"]
provides:
  - "223-VERIFICATION.md: criterios y decisiones de la fase contra el codigo, con huecos"
  - "223-UAT.md: verificacion automatica y hoja de prueba para el dueno"
affects: [223-16]
key-files:
  created:
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-VERIFICATION.md
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-UAT.md
  modified: []
metrics:
  tasks: 2
  completed: 2026-12-09
requirements: [SC-1, SC-2, SC-3, SC-4, SC-5, D-01, D-02, D-19, D-29, D-30]
---

# Phase 223 Plan 15: Verificacion de la fase y hoja de prueba

Se verifico el conjunto de los planes 01 a 14 contra el codigo (no contra los SUMMARY) y se escribio la hoja de prueba en lenguaje llano para Franco. Sin cambios de codigo.

## Commits

- `04aa3c09c` docs(223-15): verificacion de la fase contra el codigo y hoja de prueba en telefono real (`223-VERIFICATION.md` y `223-UAT.md`)

## Verificacion corrida

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`
- `check.sh app`: `== app: base 32, ahora 32, nuevos 0`
- `check.sh admin`: `== admin: base 43, ahora 43, nuevos 0`
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`
- eslint de los archivos de la fase en app y admin: sin errores.
- Tests unitarios de la app (23 archivos de la fase): `Tests 382 passed (382)`.
- Tests unitarios puros de la API (6 archivos): `Tests 105 passed (105)`.
- Migraciones 0382, 0383 y 0384: consecutivas, libres en `origin/master` y `origin/staging` (ambas terminan en 0381), sin `;` en comentarios, sin `INSERT`, un solo `UPDATE` (copia del alias, en la 0382).
- Conteos de tenancy: `ENTRADAS_BASELINE` 648 a 652 (+4), tablas 145 a 146 y 150 a 151 (+1).

## Estado de los criterios

Criterios 1, 4 y 5: cumplidos en el codigo. Criterio 3: cumplido en el codigo, sin probar en telefono (en Android sale solo el texto con el link hasta el plan 16). Criterio 2: cumplido en parte (renombre perezoso, nombres cortados a 10 letras). Detalle y evidencia con archivo y linea en `223-VERIFICATION.md`.

## Escrito, sin correr (honestidad)

- Tests de integracion de la API (MySQL, los corre CI): migraciones 0382, 0383, 0384; `referrals/code-names`, `share/context`, `share/events`, `share/instagram-admin`, `share/splash-prompt` y los ajustes de tests viejos y de tenancy.
- `instagram-handle.test.ts` del admin (el admin no tiene `vitest`).
- `pnpm typecheck:tests` completo: no se corrio (sin memoria); se uso un tsconfig acotado con todos los tests de la fase: solo errores previos y ajenos.
- Nada se vio en un telefono ni en un navegador. Tampoco se probo nada contra Instagram o WhatsApp.

## Deviations from Plan

- **Dos archivos en vez de uno.** El plan pedia solo `223-UAT.md`. Por pedido del encargo se agrego `223-VERIFICATION.md` (criterios y decisiones contra el codigo, huecos) y la verificacion automatica se dejo igual al principio de `223-UAT.md`.
- **`pnpm typecheck:tests` no se corrio** (regla de la fase, sin memoria): se uso typecheck acotado (`tsconfig.223-15.json` en el scratchpad).
- **Hoja con secciones extra:** se agrego la seccion K (Desafio de la Barra), la lista de huecos conocidos y, en la J, el OK del plan 16 (item 0) y los nombres cortados a 10 letras (item 9), ademas de los ocho supuestos del plan.
- **Correccion al plan, seccion B:** el plan decia "ver el codigo en Mis invitados", pero esa pantalla no muestra el codigo escrito. En la hoja el codigo se ve en la linea de la imagen de la pantalla Compartir y en el link.
- **Sin correcciones de codigo** en este plan: no hubo ninguna verificacion fallida.
- Trailer de commit `Claude Sonnet 5.5` (el modelo real) en lugar de la linea de las reglas.

## Huecos encontrados (no arreglados)

1. `createPartner` no revisa el choque con el codigo de un alumno sin guiones (`referral-partners/service.ts:143-150`).
2. El bloque de Instagram del admin no se oculta por rol (el servidor responde 403).
3. Aura apagada al compartir: la marca queda puesta y el credito no se recupera al prenderla.
4. `PushPermissionDialog` podria coincidir con el aviso de compartir en el primer arranque.
5. Dos cuentas de Instagram escritas a mano en el Desafio de la Barra (`Explicacion.vue:13`, `Resultado.vue:46`), previas a la fase.
6. Los avisos de `Resultado.vue` del Desafio de la Barra probablemente quedan tapados (`z-index: 9999` y `$q.notify`), previo a la fase.
7. El Aura se acredita al tocar, aunque el menu se cancele o falle (D-31); el SUMMARY del plan 10 decia lo contrario, prevalece D-31.
8. Nombre y apellido se cortan a 10 letras en el codigo (decision de planificacion, no confirmada).
9. `useSharePhoto.ts` no pasa `prettier --check` (cosmetico, del plan 11).
10. El pickup de Aura no se puede ver en esta fase (la invitacion no suma y semana y mes aun no existen).

## Pendientes para el dueno

Estan en la seccion J de `223-UAT.md`: OK al complemento de archivos (plan 16) y los supuestos de la fase (Aura de compartir fuera del Olimpo, renombre de a uno, apellidos compuestos pegados, sin apellido o menor con codigo de siempre, posicion del aviso en la cola, donde se carga el Instagram, invitacion simple sin Aura, sin links de tiendas, nombres cortados a 10).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: el plan no agrega codigo.

## Self-Check: PASSED

`223-UAT.md`, `223-VERIFICATION.md` y el commit `04aa3c09c` verificados. El worktree queda limpio salvo `.planning/STATE.md`.
