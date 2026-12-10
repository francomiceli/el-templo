---
phase: 224-la-llegada-del-invitado
plan: 06
subsystem: api
tags: [referrals, invitations, activate, piece, copy]
requires: ["224-05"]
provides:
  - "POST /api/members/referrals/invitations/activate acepta pieceKind y pieceRef opcionales"
  - "invitations.piece_kind / piece_ref se llenan al activar por el canal app"
  - "Texto nuevo para el invitado cuando quien invita no tiene cupo o membresía"
affects: [224-07, 224-16]
key-files:
  modified:
    - el-templo-api/src/modules/referrals/invitation-schemas.ts
    - el-templo-api/src/modules/referrals/invitation-types.ts
    - el-templo-api/src/modules/referrals/invitation-service.ts
    - el-templo-api/src/modules/referrals/routes.ts
    - el-templo-api/test/invitations/activate.test.ts
    - el-templo-api/test/invitations/member-routes.test.ts
requirements-completed: [SC-3, SC-4, D-03, D-11]
---

# Phase 224 Plan 06: La activación guarda la pieza Summary

La activación del canal app guarda la pieza que trajo a la persona (normalizada, NULL si es inválida) y el invitado sin cupo o sin membresía lee una salida en lugar de "no disponible".

## Qué se hizo

- Body de activate: `{ code, branchId, phone, dni?, pieceKind?: string|null (maxLength 40), pieceRef?: integer|null }`, `required` sin cambios (`code`, `branchId`, `phone`), `additionalProperties: false`. `INVITATION_ACTIVATE_BODY_KEYS` se recalcula solo, así que `rejectUnknownBodyKeys` acepta las dos claves nuevas y sigue rechazando cualquier otra con 400.
- `ActivateInvitationInput.piece?: { pieceKind: string; pieceRef: number } | null`. El servicio inserta `pieceKind: input.piece?.pieceKind ?? null` y `pieceRef: input.piece?.pieceRef ?? null`. El canal asistido no manda pieza y queda en NULL (no se tocó `invitation-assisted.ts`).
- La ruta pasa `piece: normalizeActivationPiece(pieceKind, pieceRef)`: tipo fuera de `PIECE_KINDS`, ref no entera o fuera de rango dan null y la activación sigue igual.
- Texto nuevo (`INVITER_UNAVAILABLE_FOR_INVITEE`, usado por `inviter_not_member` e `inviter_quota_exhausted`): "Esta invitación no tiene lugar por ahora, pero podés conocer El Templo igual: en Reservas vas a ver si tenés una primera sesión gratis, y en Planes, cómo empezar." No dice "clase" ni "no disponible" y no distingue cupo de membresía. `INELIGIBLE_MESSAGES` (staff) no cambió.

## Commits

- `7403017ce` feat(224-06): la activación guarda la pieza y el invitado sin cupo no lee "no disponible"
- `3a993dd50` test(224-06): la pieza viaja hasta la invitación activada

## Verificación

- `check.sh api`: total 5, nuevos 0.
- `pnpm lint:tenant`: exit 0, `DISCREPANCIAS: 0`.
- Prettier: sin diferencias en los 4 archivos de src y los 2 de test.
- Grep: texto viejo "no está disponible en este momento" ausente en API, app y tests; `normalizeActivationPiece` en la ruta; "primera sesión gratis" presente.
- Tests: escritos y NO corridos (necesitan MySQL, quedan para CI). 3 casos en `activate.test.ts` y 6 en `member-routes.test.ts`.
- Tipos de los dos archivos de test con tsconfig acotado: solo errores previos (`src/app.ts`, `campaigns/templates.ts`, `photo-reencode.ts`, `per-user-rate-limit.ts`, `test/helpers.ts`); ninguno propio.
- Conteos de tenancy y manifiesto de rutas: sin cambios (no hay tabla ni ruta nueva).

## Casos de test

- Servicio: (a) con `piece: { week, 20261207 }` guarda ambos valores; (b) sin pieza, NULL; (c) canal asistido, NULL.
- HTTP: (a) `invite`/0 queda `invite`/0; (b) `foo`/5 da 201 y NULL; (c) `week`/-3 da 201 y NULL; (d) body sin campos da 201 y NULL; (e) clave `pieza` da 400 sin fila; (f) cupo agotado da 409 con `reason: inviter_quota_exhausted` y `message` igual a `INVITEE_MESSAGES.inviter_quota_exhausted` (constante importada).

## Supuestos

- `pieceRef` en el schema es `integer|null`: un decimal (ej. 1.5) o un string en `pieceRef` da 400 por ajv, no NULL. Es lo que fija el plan; una app propia no manda eso. La rareza "tipo/rango inválido" sí queda en NULL. `ref` como string no pasaría igual por `normalizeActivationPiece`.
- Test HTTP (f) activa antes con pieza para agotar el cupo con un primer invitado; el segundo recibe el 409.
- Los tests existentes de ME-03 (`not.toMatch(/cupo|invitaciones de este mes|membres/i)`) siguen válidos con el texto nuevo (no contiene esas palabras).

## Desvíos

Ninguno.

## Notas para el siguiente

- Pitfall 4: una app nueva que manda `pieceKind` a una API vieja recibe 400 (la API vieja no conoce la clave). El pipeline despliega API, app y admin juntos; anotar para la hoja de prueba del plan 16 por los builds de tienda.
- Ningún bug ni sorpresa.

## Self-Check: PASSED

Archivos modificados presentes y commits `7403017ce` y `3a993dd50` en la rama `feat/compartir-logros`.
