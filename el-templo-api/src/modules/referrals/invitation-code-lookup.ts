// Módulo: referrals — consulta de código de invitación para el staff (fase 224, plan 08)
//
// D-13: cuando alguien escribe por Instagram con un código, recepción lo pega en
// el admin y ve de quién es, de qué sede, si hoy puede invitar, cuánto cupo usó y
// el link listo para copiar. La respuesta de lo que se le diga a la persona queda
// fuera de la app: el sistema da la herramienta.
//
// D-10: la consulta solo MUESTRA el cupo, no lo toca. La regla sale de
// `InvitationRules` (la misma que usa la activación), no se reescribe.
//
// A diferencia de la página pública (plan 04), acá la sede puede caer al nombre
// interno (`publicName ?? name`): es una pantalla del admin, no es pública.
//
// AISLAMIENTO: `ctx` entra por parámetro desde el servidor. Un código de otro
// gimnasio se ve igual que uno inexistente (`found: false`).
import { and, eq, isNull } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { InvitationRules } from "./invitation-rules";
import { buildInviteUrl } from "./invitation-overview";
import {
  normalizePublicCode,
  publicBranchLabel,
} from "./public-invitation-rules";
import { ReferralService } from "./service";

type DbInstance = MySql2Database<typeof schema>;

export type InvitationCodeLookup =
  | { found: false }
  | {
      found: true;
      code: string;
      inviter: {
        id: number;
        firstName: string;
        lastName: string;
        branchLabel: string;
      };
      canInvite: boolean;
      reason: "inviter_quota_exhausted" | "inviter_not_member" | null;
      quota: { used: number; limit: number };
      inviteUrl: string;
    };

/** Quién invita con ese código, si hoy puede invitar y el link para copiar. */
export async function lookupInvitationCode(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  rawCode: unknown,
): Promise<InvitationCodeLookup> {
  const code = normalizePublicCode(rawCode);
  if (!code) return { found: false };

  const inviterId = await new ReferralService(db, log).resolveReferralCode(
    ctx,
    code,
  );
  if (inviterId === null) return { found: false };

  const [row] = await db
    .select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      publicName: schema.branches.publicName,
      name: schema.branches.name,
      isVirtual: schema.branches.isVirtual,
      isActive: schema.branches.isActive,
    })
    .from(schema.users)
    .innerJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, inviterId),
        isNull(schema.users.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return { found: false };

  const rules = new InvitationRules(db, log);
  const can = await rules.evaluateInviterCanInvite(ctx, inviterId);
  let reason: "inviter_quota_exhausted" | "inviter_not_member" | null = null;
  if (!can.canInvite) {
    if (can.reason === "inviter_not_found") return { found: false };
    reason = can.reason;
  }
  const quota = await rules.getInviterQuota(ctx, inviterId);

  const branchLabel =
    publicBranchLabel({
      publicName: row.publicName,
      name: row.name,
      isVirtual: row.isVirtual,
      isActive: row.isActive,
    }) ?? row.name;

  return {
    found: true,
    code,
    inviter: {
      id: row.id,
      firstName: (row.firstName ?? "").trim(),
      lastName: (row.lastName ?? "").trim(),
      branchLabel,
    },
    canInvite: can.canInvite,
    reason,
    quota: { used: quota.used, limit: quota.limit },
    inviteUrl: buildInviteUrl(code),
  };
}
