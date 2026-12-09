---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 02
subsystem: api
tags: [referrals, invitation-code, name-code, alias, partner-resolver]
requires: ["223-01"]
provides:
  - "generateReferralCode con renombre perezoso a NOMBRE-APELLIDO (D-26) y cinco casos"
  - "resolveReferralCode con alias referral_code_legacy, el vigente gana (D-28)"
  - "resolveSignupCode: el alumno gana sobre el partner cuando la entrada trae guion"
affects: [223-06]
tech-stack:
  added: []
  patterns:
    - "renombre perezoso: se relee lo guardado en vez de confiar en affectedRows"
    - "candidato de código descartado si coincide con alias/vigente de otro alumno o con un partner (sin contar guiones)"
key-files:
  created:
    - el-templo-api/test/referrals/code-names.test.ts
  modified:
    - el-templo-api/src/modules/referrals/service.ts
    - el-templo-api/src/modules/referral-partners/code-resolver.ts
    - el-templo-api/src/modules/referral-partners/service.ts
    - el-templo-api/test/referrals/code-generation.test.ts
    - el-templo-api/test/referral-partners/code-resolver.test.ts
    - el-templo-api/test/auth/register.test.ts
    - el-templo-api/test/referrals/anti-fraud.test.ts
key-decisions:
  - "Renombre perezoso (sin UPDATE masivo), tal como lo dejó la investigación"
  - "Menor con código por nombre vuelve al viejo: el código por nombre deja de resolver (privacidad antes que continuidad)"
requirements-completed: [SC-2, D-26, D-27, D-28]
duration: 40min
completed: 2026-12-09
---

# Phase 223 Plan 02: Código NOMBRE-APELLIDO con alias Summary

`generateReferralCode` pasa a NOMBRE-APELLIDO (-2, -3 ante homónimos) la primera vez que se pide el código de un adulto, el código anterior queda como alias en `referral_code_legacy` y sigue resolviendo, y el resolver del registro le da prioridad al alumno cuando la entrada trae guion.

## Tareas

| Tarea | Commit | Resultado |
| ----- | ------ | --------- |
| 1. generateReferralCode y resolveReferralCode | `fb6133021` | Cinco casos, alias en la resolución, chequeo de colisiones |
| 2. Alumno primero en el resolver + invariante | `be05110e5` | Match de alumno antes del partner si hay guion, comentario del invariante en `createPartner` |
| 3. Tests | `b66f64086` | `code-names.test.ts` (23 casos), 4 casos nuevos del resolver, tests viejos ajustados |

## Seguridad: casos cubiertos

- El código viejo de cada alumno sigue resolviendo (tests 2, 7, 10, 6b).
- Un código por nombre no toma el alias ni el vigente de otro alumno (9, 9b). Uno de formato viejo tampoco (14, 14b).
- Un código nuevo (por nombre o de formato viejo) no coincide con el código de un partner del gimnasio, ni ignorando guiones (15, 16). El partner de otro gimnasio no bloquea (17).
- Si la regla del nombre devuelve `null` (sin apellido, otro alfabeto, menor) el alumno conserva su código actual o recibe formato viejo (5, 7, 7b, 7c).
- Todo dentro del mismo tenant: `tenantWhere` en lecturas y UPDATE, aislamiento del alias y de los homónimos con el segundo gimnasio (11, 11b).
- Ante empate gana el vigente (8).

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`, `tenant-lint-allowlist.json` sin cambios.
- `prettier --check` limpio en todos los archivos tocados.
- Typecheck de los tres archivos de test tocados y de `src/` con un tsconfig acotado (en el scratchpad, con heap de 6 GB): ningún error en archivos de este plan. Solo salen errores previos de `src/app.ts`, `test/helpers.ts` y `test/subscriptions/_helpers.ts`. No se corrió `pnpm typecheck:tests` entero (se queda sin memoria).
- Tests de integración: escritos, NO corridos (necesitan MySQL, los corre CI).

## Tests viejos ajustados

- `test/referrals/code-generation.test.ts`: `clearCode` ahora también anula `referral_code_legacy` y deja `last_name = ''`, porque con apellido el generador arma NOMBRE-APELLIDO. El test de formato `PREFIJO-XXXX` llama a `clearCode` antes de generar. Los de colisión y prefijo estable quedan sobre el formato viejo.
- `test/auth/register.test.ts` y `test/referrals/anti-fraud.test.ts`: `CODE_RE` pasa de `/^[A-Z]+-[A-Z0-9]+$/` a `/^[A-Z0-9]+-[A-Z0-9]+(-\d+)?$/`, porque dos alumnos con el mismo nombre dentro de un test reciben `-2`.
- `test/referrals/backfill-codes.test.ts`: revisado, no necesitó cambios (nombres distintos por test).
- Los de `test/invitations/` que fijan `referral_code` a mano (`INV-...`) no cambian: un código distinto de su alias cuenta como ya renombrado.

## Desviaciones del plan

1. **[Rule 2 - seguridad] Chequeo de partner al elegir candidato.** El plan solo pedía descartar el alias/vigente de otros alumnos. Por pedido del encargo ("ni con el código de un partner, tampoco ignorando guiones") se agregó `collidesWithPartner` (compara el candidato sin guiones contra `referral_partners.code` del gimnasio) tanto para el código por nombre como para el de formato viejo. Con el resolver arreglado ya no habría captura, pero el código ambiguo no se asigna. Tests 15 a 17.
2. **Condiciones del UPDATE en formato viejo.** El UPDATE solo pisa si `referralCode IS NULL` (o el vigente que se reemplaza, en el caso 3), para no pisar una carrera, y se relee lo guardado.
3. **Caso 1 y 4 unificados** en `hasNameCode && !minor` (mismo resultado que el plan, una sola condición).
4. **Más tests que los pedidos**: 23 `it` en vez de 14 (6b, 7b, 7c, 9b, 11b, 14b y los de partner).
5. **Línea `Co-Authored-By`**: `Claude Sonnet 5.5` (el modelo real), no la "Fable 5.2" de las reglas; igual que en el plan 01.
6. **Typecheck de tests acotado** en lugar de `pnpm typecheck:tests` (ver Verificación).

## Riesgos y bugs ajenos (no tocados)

- `createPartner` no revisa al revés: un partner `JUANPEREZ` creado cuando ya existe el alumno `JUAN-PEREZ` se acepta. El resolver ya da prioridad al alumno cuando se escribe con guion, así que no hay captura, pero quien teclee `JUANPEREZ` (sin guion) llega al partner. Si se quiere impedir, habría que comparar contra `REPLACE(referral_code,'-','')` en esa validación (el plan pedía no tocar esa consulta).
- Alumnos con `referral_code` sin alias (por ejemplo los que sembró un test a mano) cuentan como "ya renombrados": solo los que migró 0382 (código igual al alias) se renombran al pedir el código.
- `test/helpers.ts` y `test/subscriptions/_helpers.ts` tienen errores de tipo previos (TS2345/TS2783), ajenos al plan.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-223-05 a T-223-08 mitigados como dice el plan; T-223-09 sigue diferido a la fase 224.

## Self-Check: PASSED

Commits `fb6133021`, `be05110e5`, `b66f64086` y los archivos listados verificados.
