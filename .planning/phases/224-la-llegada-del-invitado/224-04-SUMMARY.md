---
phase: 224-la-llegada-del-invitado
plan: 04
subsystem: api
tags: [referrals, public, invitation]
requires: ["224-03"]
provides:
  - "getPublicInvitation: qué ve el invitado dado un código (ok, unavailable, not_found)"
  - "recordInvitationOpen: contador de aperturas por alumno, pieza y día (D-15)"
  - "Reglas puras: normalizePublicCode, publicBranchLabel, normalizeOpenPiece, normalizeActivationPiece"
affects: [224-05, 224-10]
key-files:
  created:
    - el-templo-api/src/modules/referrals/public-invitation-rules.ts
    - el-templo-api/src/modules/referrals/public-invitation.ts
    - el-templo-api/test/unit/public-invitation-rules.test.ts
requirements-completed: [SC-1, SC-3, D-01, D-02, D-03, D-11, D-15]
---

# Phase 224 Plan 04: Servicio público de la invitación Summary

Hoja pura de reglas (código, sede por calle, pieza) con 27 tests unitarios y el servicio `public-invitation.ts` que responde los tres estados de la página de llegada y cuenta aperturas con upsert, sin rutas (las registra el plan 05).

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `6b104b190` | `feat(224-04): reglas puras de la página pública de invitación` |
| 2 | `496da747c` | `feat(224-04): servicio público de la invitación y contador de aperturas` |

## Contrato final

```ts
type PublicInvitation =
  | { status: "ok"; inviterFirstName: string; branchLabel: string | null; accesses: number | null }
  | { status: "unavailable"; inviterFirstName: string; branchLabel: string | null }
  | { status: "not_found" };
```

Firmas exportadas:

- `getPublicInvitation(db, log, ctx, rawCode: unknown): Promise<PublicInvitation>`
- `recordInvitationOpen(db, log, ctx, rawCode: unknown, body: { kind?: unknown; ref?: unknown }): Promise<void>`
- `normalizePublicCode(raw: unknown): string | null`, `publicBranchLabel(branch): string | null`, `normalizeOpenPiece(kind, ref): { pieceKind: string; pieceRef: number }`, `normalizeActivationPiece(kind, ref): { pieceKind: PieceKind; pieceRef: number } | null`, `OPEN_PIECE_NONE`, `PIECE_REF_MAX`, `PUBLIC_CODE_PATTERN`.

Comportamiento: código inválido, inexistente o de cuenta borrada, o sin fila de usuario con sede: `not_found`. Sin cupo o sin membresía: `unavailable` (mismo resultado para ambos motivos). `accesses` sale de `getInvitationAccessesPerCountry` por el país de la sede de quien invita (`AR`/`ES`, si no `null`). `recordInvitationOpen` no escribe nada si el código no existe; sí cuenta si quien invita no tiene cupo o membresía.

## Verificación

- Test unitario `public-invitation-rules.test.ts`: 27 tests, 27 pasan.
- `check.sh api`: `api total 5 nuevos 0` (corrido tras cada tarea).
- `pnpm lint:tenant`: exit 0, `DISCREPANCIAS: 0`, sin tocar el allowlist.
- Prettier aplicado a los 3 archivos.
- Greps: `lastName|last_name` en `public-invitation.ts` = 0; `quotaMonth|quota_month` = 0; `tenantWhere|tenantValues` = 5 (mínimo pedido 3); `evaluateInviterCanInvite` y `onDuplicateKeyUpdate` presentes; la hoja de reglas no importa drizzle ni la base.
- No hay tests del servicio con base (necesitan MySQL; los integrales entran con las rutas en el plan 05).

## Supuestos

- `publicBranchLabel` sin `publicName` devuelve `null` y nunca cae a `name` (según el plan y la nota del orquestador).
- `normalizeActivationPiece` exige `ref` de tipo `number`: un `"20261207"` como string se rechaza (la app lo manda como número desde el JSON).
- Se loguea a nivel `debug` el rechazo de un código con forma inválida o inexistente, sin incluir el código.
- Una sede sin fila de `branches` para el usuario (join interno) cae a `not_found`.

## Desvíos

Ninguno. El plan se ejecutó tal cual.

## Bugs / sorpresas

Ninguno.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin rutas ni superficie nueva; T-224-13, 14, 16 y 17 quedan cubiertos como indica el plan.

## Self-Check: PASSED

Archivos creados presentes y commits `6b104b190` y `496da747c` en `feat/compartir-logros`.
