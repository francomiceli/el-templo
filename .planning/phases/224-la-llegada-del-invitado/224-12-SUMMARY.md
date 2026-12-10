---
phase: 224-la-llegada-del-invitado
plan: 12
subsystem: app-pages
tags: [invitacion, activar, fallback, tiendas, d-03, d-04, d-11]
requires: ["224-11"]
provides: ["isFallbackReason", "fallbackView", "APP_STORE_URL", "GOOGLE_PLAY_URL", "showStoreButtons", "ActivarInvitacionPage con estado fallback"]
key-files:
  created:
    - el-templo-app/src/utils/store-links.ts
    - el-templo-app/src/utils/invitation-fallback.ts
    - el-templo-app/src/utils/__tests__/store-links.test.ts
    - el-templo-app/src/utils/__tests__/invitation-fallback.test.ts
    - el-templo-app/src/utils/__tests__/activar-invitacion-source.test.ts
  modified:
    - el-templo-app/src/pages/ActivarInvitacionPage.vue
metrics:
  tasks: 2
  commits: 2
---

# Fase 224 Plan 12: Activar con salida sin cupo, pieza y tiendas

Si quien invita no tiene lugar, la pantalla Activar ofrece la primera sesión gratis (o los planes, sin prometer nada gratis), anota la llegada en el servidor, manda la pieza al activar y muestra las tiendas solo en el navegador.

## Commits

- `94f869591` feat(224-12): modelos de la salida sin cupo y de los botones de tiendas
- `362bd3e99` feat(224-12): activar ofrece la primera sesión sin cupo y las tiendas al terminar (D-04, D-11)

## Comportamiento

- Estado nuevo `fallback`. Se entra desde el GET de elegibilidad (`eligible:false` con `inviter_quota_exhausted` o `inviter_not_member`) o desde el 409 del POST de activar con esos motivos. Antes el primero caía en `blocked` y el segundo en `submitError`.
- `enterFallback`: una sola llamada a `POST /members/referrals/invitations/fallback` por visita (flag `fallbackRecorded`), luego `getTrialEligibility()`. Las dos van en `try/catch (err: unknown)` con `log.warn`; si falla la del fallback no cambia lo que ve la persona, y si falla la de la prueba se muestra la salida a planes.
- Textos (exactos del plan): ver `fallbackView` en `invitation-fallback.ts`. Prueba elegible: "Tu primera sesión es gratis" / "Reservar mi primera sesión gratis" a `/reservas`. Ya reservada: "Ya tenés tu primera sesión gratis reservada" / "Ver mi reserva". Sin prueba o consulta fallida: "Esta invitación no tiene lugar por ahora" / "Ver planes" a `/planes` (sin la palabra "gratis", cubierto por test). Siempre "Ir al inicio".
- Activar: `pieceKind` y `pieceRef` se agregan al body solo si `pendingInvitation.readPiece(code)` devuelve pieza; se lee antes de `pendingInvitation.clear()`.
- Estado `done`: botón "Reservar mi primera sesión" y, si `showStoreButtons(Capacitor.isNativePlatform())`, el texto y los botones "Bajar la app en App Store" y "Bajar la app en Google Play" (`target="_blank"`, `rel="noopener"`). Sin CDN ni imágenes.
- `onUnmounted(() => scheduling.cleanup())` en la página.

## Verificación

| Chequeo | Resultado |
| --- | --- |
| `store-links.test.ts` | 5 tests en verde (incluye lectura de `el-templo-web/data/app-landing.ts`) |
| `invitation-fallback.test.ts` | 9 tests en verde |
| `activar-invitacion-source.test.ts` | 10 tests en verde |
| `grep -ci 'clase\|no disponible'` en `invitation-fallback.ts` | 0 |
| `grep -ci clase` en `ActivarInvitacionPage.vue` | 0 |
| `grep -c invitations/fallback` en la página | 1 |
| `check.sh app` | total 21, nuevos 0 (tras cada commit) |
| eslint de los 6 archivos | sin errores |

No se tocó la API: `lint:tenant` y conteos de tenancy no aplican.

## Supuestos

- Si `alreadyBooked` es true se muestra "ya reservada" aunque `eligible` sea false (el servidor devuelve la reserva existente; es el caso más informativo).
- Un nombre de invitador vacío o solo espacios se trata como sin nombre.
- La salida sin cupo limpia el pendiente solo cuando la persona toca el botón principal o "Ir al inicio" (igual que el aviso `blocked` de los motivos del invitador).
- Pieza en `done`: `classesBudget` del tipo `ActivationResponse` se mantiene (es el nombre del contrato de la API, no un texto visible).

## Desvíos

Ninguno. Sin dependencias nuevas.

## Riesgos anotados

- T-224-51: una API vieja rechaza `pieceKind`/`pieceRef`; solo se mandan con pieza. Para builds de tienda desfasados, ver UAT del plan 16.
- No hay test de render del `.vue` (no existe `@vue/test-utils`): la página se cubre con test de fuente y tipos; la verificación visual queda para la UAT.

## Self-Check: PASSED

Archivos creados y commits `94f869591` y `362bd3e99` presentes en `feat/compartir-logros`.
