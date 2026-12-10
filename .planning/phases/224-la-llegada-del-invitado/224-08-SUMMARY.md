---
phase: 224-la-llegada-del-invitado
plan: 08
subsystem: api
tags: [referrals, invitations, staff, code-lookup, member-search, tenancy]
requires: ["224-07"]
provides:
  - "GET /api/admin/referrals/code-lookup: de quién es un código, si hoy puede invitar, cupo usado y link"
  - "lookupInvitationCode (referrals/invitation-code-lookup.ts)"
  - "referralCodeSearchTerm: el buscador de socios acepta el código exacto"
affects: [224-15]
key-files:
  created:
    - el-templo-api/src/modules/referrals/invitation-code-lookup.ts
    - el-templo-api/src/modules/members/referral-code-search.ts
    - el-templo-api/test/unit/referral-code-search.test.ts
    - el-templo-api/test/referrals/code-lookup.test.ts
  modified:
    - el-templo-api/src/modules/referrals/admin-routes.ts
    - el-templo-api/src/modules/referrals/invitation-schemas.ts
    - el-templo-api/src/modules/members/service.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/members/search.test.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
    - el-templo-api/test/tenancy/iso-03-referrals.test.ts
    - el-templo-api/test/tenancy/iso-03-cobertura-analytics-resto.test.ts
requirements-completed: [D-13, D-10]
---

# Phase 224 Plan 08: Consulta de código para el staff Summary

El staff pega un código que llegó por Instagram y el servidor responde de quién es, de qué sede, si hoy puede invitar, cuánto cupo usó y el link listo; además el buscador de "quien invita" encuentra al alumno por su código exacto.

## Contrato de `InvitationCodeLookup` (lo usa el plan 15)

`GET /api/admin/referrals/code-lookup?code=X` (200 siempre que el rol y el código tengan forma válida):

```ts
type InvitationCodeLookup =
  | { found: false }
  | {
      found: true;
      code: string; // normalizado a mayúsculas
      inviter: { id: number; firstName: string; lastName: string; branchLabel: string };
      canInvite: boolean;
      reason: "inviter_quota_exhausted" | "inviter_not_member" | null; // null si puede invitar
      quota: { used: number; limit: number };
      inviteUrl: string; // buildInviteUrl: <FRONTEND_URL>/invitacion/<CODIGO>
    };
```

- Roles: `INVITATION_ROLES` (owner, admin, gestion, admin_sede, recepcion). Coach 403, sin token 401.
- `code` con caracteres fuera de `[A-Za-z0-9-]` o más de 24: 400 por el schema.
- Código inexistente, borrado o de otro gimnasio: `{ found: false }` (indistinguibles).
- `branchLabel = publicBranchLabel(...) ?? branch.name`: puede ser el nombre interno de la sede (es del admin, no público).

## Qué se hizo

- `referralCodeSearchTerm(search)`: hoja pura (trim, exige guion y `^[A-Za-z0-9-]{3,24}$`, devuelve mayúsculas).
- `searchMembers`: `or(nameCondition ?? sql\`0\`, eq(users.referralCode, codeTerm))` cuando lo escrito tiene forma de código; igualdad exacta sobre la UNIQUE, sin `LIKE`. Tenant, rol member, borrados, sede y país quedan igual. `shared/member-search.ts` sin cambios.
- `lookupInvitationCode`: `normalizePublicCode` -> `resolveReferralCode` -> select de users + branches con `tenantWhere` e `isNull(deletedAt)` -> `evaluateInviterCanInvite` + `getInviterQuota` (la regla sale de `InvitationRules`, no se reescribe; no escribe nada).
- Ruta `GET /code-lookup` en `referralAdminRoutes` con `requireInvitationRole`, `assertTenant(request.scope, "referrals.code-lookup")` y `handleServiceError`.
- Tenancy: manifiesto con la ruta `tenant-scoped`.

## Commits

- `182a2ead2` feat(224-08): buscar a quien invita por su código (D-13)
- `65d47b926` feat(224-08): consulta de código para el staff con el link listo (D-13)
- `ee63054a5` test(224-08): consulta de código, búsqueda por código y aislamiento

## Conteos

| Gate | Antes | Después |
| --- | --- | --- |
| `ENTRADAS_BASELINE` (manifiesto) | 655 | 656 |
| `CASOS_BASELINE` (ISO-03) | 67 | 68 |
| Precondición de `iso-03-referrals.test.ts` | "11 rutas" | "12 rutas" (se sumó `code-lookup` a la lista) |
| `GYM_OWNED_TABLES` / `schemaTables` / `gymOwnedChecked` | 148 / 153 / 148 | sin cambios (no hay tablas nuevas) |

## Verificaciones

- Unit `test/unit/referral-code-search.test.ts`: 8 tests en verde.
- `check.sh api`: total 5, nuevos 0.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`, allowlist sin tocar.
- Prettier: sin diferencias en todos los archivos tocados.
- `git diff` de `shared/member-search.ts`: vacío.
- Tests de integración y de tenancy escritos y NO corridos (MySQL, van a CI): `code-lookup.test.ts` 12 casos, `search.test.ts` +5 casos, ISO-03 +2 casos (aislamiento y control).
- Tipos de los 4 archivos de test con tsconfig acotado: sin errores propios. Quedan los previos de `src/app.ts`, `templates.ts`, `photo-reencode.ts`, `per-user-rate-limit.ts` y `test/helpers.ts`, más `test/members/search.test.ts(88)` (TS2769 en el `insert(subscriptionPlans)` del `beforeEach`, código previo que este plan no tocó).

## Supuestos

- Sin alcance por sede en la consulta: quien escribe por Instagram puede venir de un alumno de cualquier sede, así que un `admin_sede` ve el código de cualquier sede de su gimnasio (como pide el plan). Solo se devuelve nombre, apellido, sede y cupo.
- El `reason` nunca es `inviter_not_found`: ese caso se devuelve como `found: false`.
- La precondición de `iso-03-referrals.test.ts` pasó de 11 a 12 rutas porque la lista enumera las rutas propias del archivo y esta suma un describe nuevo (los planes anteriores la actualizaron igual).
- Los tests de `code-lookup` crean el staff con `createStaffUser` en la sede del invitador; `admin_sede` sin sedes extra asignadas alcanza porque la ruta no filtra por sede.

## Desvíos

Ninguno de fondo. Un ajuste de tipos durante la tarea 1: `evaluateInviterCanInvite` incluye `inviter_not_found` en `reason`, se estrechó con una variable local para que el contrato de salida quede sin ese valor.

## Bugs / sorpresas

Ninguno.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: la ruta nueva está en el modelo de amenazas del plan (T-224-32 a T-224-35).

## Self-Check: PASSED
