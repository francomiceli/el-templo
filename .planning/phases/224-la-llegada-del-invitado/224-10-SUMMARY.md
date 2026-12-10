---
phase: 224-la-llegada-del-invitado
plan: 10
subsystem: app-utils
tags: [invitacion, pieza, aperturas, pending-invitation]
requires: ["224-09"]
provides: ["pieceFromQuery", "parseStoredPiece", "invitationOpenMark", "readPendingInvitationPiece", "fetchPublicInvitation", "postInvitationOpen"]
key-files:
  created:
    - el-templo-app/src/utils/invitation-piece.ts
    - el-templo-app/src/utils/invitation-open-mark.ts
    - el-templo-app/src/utils/invitation-public-api.ts
    - el-templo-app/src/utils/__tests__/invitation-piece.test.ts
    - el-templo-app/src/utils/__tests__/invitation-open-mark.test.ts
    - el-templo-app/src/utils/__tests__/invitation-public-api.test.ts
  modified:
    - el-templo-app/src/utils/pending-invitation.ts
    - el-templo-app/src/utils/__tests__/pending-invitation.test.ts
metrics:
  tasks: 2
  commits: 2
---

# Fase 224 Plan 10: lógica pura de la página de llegada

La app lee la pieza del link con la misma regla que la API, no cuenta dos veces la misma apertura en el día, recuerda la pieza en el código pendiente (compatible con lo guardado antes) y tiene un cliente de las dos rutas públicas.

## Commits

- `b327f76af` feat(224-10): pieza del link y marca local de apertura (D-03, D-15)
- `9506c6b36` feat(224-10): el pendiente recuerda la pieza y cliente de la pagina publica

## Firmas exportadas

- `invitation-piece.ts`: `InvitationPiece {kind: PieceKind; ref: number}`, `PIECE_REF_MAX`, `pieceFromQuery(campaign: unknown, content: unknown)`, `parseStoredPiece(raw: unknown)`.
- `invitation-open-mark.ts`: `OPEN_MARK_PREFIX`, `openMarkKey(code, piece)`, `localDay(now?)`, `shouldCountOpen(storage, code, piece, today)`, `markOpenCounted(storage, code, piece, today)`, `invitationOpenMark.{shouldCount, mark}` (runtime best-effort), `OpenMarkStorage`.
- `pending-invitation.ts`: `savePendingInvitation(storage, raw, now?, piece?)`, `readPendingInvitationPiece(storage, now, code)`; runtime `pendingInvitation.save(raw, piece?)` y `pendingInvitation.readPiece(code)`. `read()` y `clear()` sin cambios.
- `invitation-public-api.ts`: `PublicInvitation`, `fetchPublicInvitation(code)`, `postInvitationOpen(code, piece | null)`.

## Verificación

| Chequeo | Resultado |
| --- | --- |
| `invitation-piece.test.ts` | 11 tests en verde |
| `invitation-open-mark.test.ts` | 11 tests en verde (8 de lógica + 3 del runtime con storage que lanza, ausente y real) |
| `pending-invitation.test.ts` | 18 en verde (los 9 previos intactos + 9 nuevos) |
| `invitation-public-api.test.ts` | 6 en verde |
| `invitation-code.test.ts` (importa el módulo tocado) | 2 en verde |
| `check.sh app` | total 21, nuevos 0 |
| eslint de los 8 archivos | sin errores |
| `grep -c "console\." invitation-open-mark.ts` | 0 |
| `grep -c "/public/invitations/" invitation-public-api.ts` | 4 |

No se tocaron componentes de la API, así que no corre `lint:tenant`. Sin dependencias nuevas.

## Supuestos

- `savePendingInvitation` con una pieza inválida (objeto que no pasa `parseStoredPiece`) no la guarda, pero guarda el código igual. Con `piece` inválido NO se hereda la anterior.
- `readPendingInvitationPiece` no borra el pendiente vencido (a diferencia de `readPendingInvitation`): es de solo lectura.
- `invitationOpenMark.shouldCount` devuelve true cuando el storage falla o no existe: se prefiere contar de más a no contar, según el plan (modo privado).
- `pieceFromQuery` exige que el `utm_content` empiece exactamente con `<campaign>-`, con 1 a 10 dígitos.

## Desvíos

Ninguno: el plan se ejecutó como estaba escrito.

## Bugs o sorpresas

Ninguno. Los archivos no usan CRLF.

## Self-Check: PASSED

Los 8 archivos existen y los dos commits están en la rama `feat/compartir-logros`.
