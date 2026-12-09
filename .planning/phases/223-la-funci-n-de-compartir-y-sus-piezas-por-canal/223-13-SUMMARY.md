---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 13
subsystem: el-templo-app
tags: [share, invitations, dev-only]
requires: [223-12]
provides:
  - "buildInvitePiece, inviteAccesses, INVITE_PIECE_KEY (pieza de invitación simple)"
  - "shareMessageLead (frase de la invitación sin el link)"
  - "MisInvitadosPage: inviteSomeone abre /compartir con respaldo al link de texto"
  - "demoWeekPiece, demoLongPiece y la ruta compartir-demo (solo desarrollo)"
affects: [223-14, 223-15]
key-files:
  created:
    - el-templo-app/src/modules/share/build-invite-piece.ts
    - el-templo-app/src/modules/share/demo-piece.ts
    - el-templo-app/src/pages/ShareDemoPage.vue
    - el-templo-app/src/modules/share/__tests__/build-invite-piece.test.ts
    - el-templo-app/src/modules/share/__tests__/mis-invitados-source.test.ts
    - el-templo-app/src/modules/share/__tests__/demo-piece-source.test.ts
  modified:
    - el-templo-app/src/utils/invitation-view.ts
    - el-templo-app/src/utils/__tests__/invitation-view.test.ts
    - el-templo-app/src/pages/MisInvitadosPage.vue
    - el-templo-app/src/router/routes.ts
metrics:
  tasks: 2
  completed: 2026-12-09
---

# Phase 223 Plan 13: Mis invitados y la pieza de ejemplo

"Invitar a alguien" abre la pantalla Compartir con la pieza de invitación simple. Cualquier otro caso sigue con el link de texto de hoy.

## Commits

- `205d71a68` feat(223-13): Invitar a alguien abre la pantalla Compartir con la pieza de invitación
- `4359793e7` feat(223-13): pieza de ejemplo de semana, solo en desarrollo

## Qué hace

- `inviteSomeone()` (nuevo) pide `fetchShareContext(INVITE_PIECE_KEY)` con tope de 6 s. Si `inviteAccesses(context)` devuelve un número (eligible, hay código y sesiones > 0), carga la pieza en `useSharePieceStore` y hace `router.push({ name: 'compartir' })`.
- **Camino de reserva** (todos terminan en `shareInvitation()`, sin tocarlo): menor de 18 (`eligible: false`, sin pieza ni pantalla nueva), sin código, sin sesiones configuradas, error de red o de servidor, tope de 6 s, y pantalla que no abre (fallo de navegación o excepción al cargar el chunk; en ese caso se suelta la pieza del store). Se registra un `log.warn` salvo en los casos "no corresponde".
- `shareInvitation`, `copyWithFallback`, el texto y el estado deshabilitado del botón, la lista, los cupos y los estados: sin cambios. No hay botones ni entradas de menú nuevas.
- `shareMessage` devuelve el mismo texto (ahora `shareMessageLead + " " + url`); hay un test con el texto literal.
- La pieza: kicker "TE INVITO A EL TEMPLO", número = sesiones, unidad "sesiones/sesión + gratis + de prueba" (singular con 1), sin rutas, `compact: true`, sin Aura (no hay "+2"), el nombre solo en `messageLead`. El código que se muestra lo trae el servidor en el contexto: la página no lo arma.
- Ejemplo solo en desarrollo: ruta `compartir-demo` dentro de `...(import.meta.env.DEV ? [...] : [])` en `routes.ts` (único lugar de la separación). Nadie más importa la página ni los datos; los datos están marcados "DE MENTIRA".

## Verification

- `check.sh app`: `== app: base 31, ahora 32, nuevos 1`. El único "nuevo" es `src/router/routes.ts: Property 'env' does not exist on type 'ImportMeta'`: es un artefacto del entorno de chequeo (falta `.quasar/tsconfig.json`, que trae los tipos de Vite) y la base ya tiene 12 idénticos (`axios.ts`, `sentry.ts`, `featureFlags.ts`...). El primer commit dio `nuevos 0`. Usar `import.meta.env.DEV` es lo que pidió el plan y lo que ya usa `boot/axios.ts`.
- eslint y prettier sin hallazgos en todos los archivos tocados.
- `vitest run` por archivo, todo verde: `invitation-view` 22, `build-invite-piece` 10, `mis-invitados-source` 10, `demo-piece-source` 8.
- Mutaciones a mano y restauradas: quitar el `await shareInvitation()` final hace fallar el test del respaldo; reemplazar `import.meta.env.DEV` por `true` en la guarda hace fallar el test de la ruta.
- Criterios: `nativeShareText` en `send-image.ts` da 3 (el respaldo de solo texto del plan 10 existe).

## Deviations from Plan

- **`inviteAccesses` (extra).** Se extrajo la regla "eligible + código + sesiones > 0" a una función pura en `build-invite-piece.ts` para poder probarla con comportamiento real (la página no se puede montar en un test).
- **Navegación fallida también cae al texto.** El plan solo cubría error de red y tope de tiempo; se agregó la falla de `router.push` (chunk no cargado, redirección) por el pedido de no dejar a nadie sin invitar.
- **`demo-piece-source.test.ts` (extra)** para afirmar sobre el código la restricción a desarrollo.
- Trailer de commit `Claude Sonnet 5.5` (el modelo real).

## Known Stubs

Ninguno. (Las piezas de ejemplo son datos de mentira intencionales, solo de desarrollo.)

## Issues for later

- **Falla dentro de la pantalla Compartir.** Si el contexto carga bien en Mis invitados pero falla después dentro de `/compartir`, la pantalla (plan 12) muestra "Reintentar" y la "×"; no ofrece el link de texto ahí adentro. El alumno vuelve con la "×" a Mis invitados y, si todavía no hay red, ahí cae al link de texto. No se tocó `SharePage.vue` (el plan no lo pide).
- En desarrollo, tocar "Compartir" sobre la pieza de ejemplo manda eventos `shared` de la clave de la invitación al servidor local (la clave real de semana no existe hasta la fase 227).
- Sin prueba visual ni en dispositivo: mirar la pieza de invitación y `/compartir-demo` en el UAT.

## Self-Check: PASSED

Los seis archivos nuevos y los cuatro modificados existen; los dos commits están en `feat/compartir-logros`.
