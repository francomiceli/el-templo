// Módulo: referrals — llegada de alguien por un alumno sin cupo o sin membresía
// (fase 224, plan 07).
//
// D-11 (sin puerta cerrada): cuando quien invita ya no puede invitar, a la
// persona se le ofrece igual la primera sesión gratis, y acá queda anotado que
// llegó por ese alumno y por cuál de los dos motivos. Sirve para medir SC-4.
//
// No toca el cupo (D-10) ni las reglas de quién puede ser invitado (D-14): la
// regla sale SOLO de `InvitationRules.evaluateInviterCanInvite`. Los dos
// motivos se distinguen por dentro, nunca hacia el invitado.
//
// AISLAMIENTO: `ctx` entra por parámetro desde el servidor, nunca del request.
import { sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { tenantValues, type TenantContext } from "../shared/tenant";
import { InvitationRules } from "./invitation-rules";
import { InvitationRuleError } from "./invitation-types";
import { ReferralService } from "./service";

type DbInstance = MySql2Database<typeof schema>;

export type InvitationFallbackReason =
  | "inviter_quota_exhausted"
  | "inviter_not_member";

export interface InvitationFallbackResult {
  recorded: boolean;
  reason: InvitationFallbackReason | null;
}

const NOT_RECORDED: InvitationFallbackResult = {
  recorded: false,
  reason: null,
};

/**
 * Anota que `inviteeUserId` llegó por el alumno dueño de `code` cuando este no
 * puede invitar. Idempotente: el segundo intento de la misma persona con el
 * mismo alumno no duplica ni pisa el motivo ni la fecha de la primera vez.
 * Si quien invita sí puede invitar, o es la misma persona, no escribe nada.
 */
export async function recordInvitationFallback(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  input: { code: string; inviteeUserId: number },
): Promise<InvitationFallbackResult> {
  const code = input.code.trim().toUpperCase();

  const inviterId = await new ReferralService(db, log).resolveReferralCode(
    ctx,
    code,
  );
  if (inviterId === null) throw new InvitationRuleError("inviter_not_found");
  if (inviterId === input.inviteeUserId) return NOT_RECORDED;

  const can = await new InvitationRules(db, log).evaluateInviterCanInvite(
    ctx,
    inviterId,
  );
  if (can.canInvite) return NOT_RECORDED;
  if (can.reason === "inviter_not_found") {
    throw new InvitationRuleError("inviter_not_found");
  }

  await db
    .insert(schema.invitationFallbacks)
    .values(
      tenantValues(ctx, {
        inviteeUserId: input.inviteeUserId,
        inviterId,
        reason: can.reason,
      }),
    )
    // No-op idempotente: conserva el primer motivo y la primera fecha.
    .onDuplicateKeyUpdate({
      set: { inviteeUserId: sql`invitee_user_id` },
    });

  return { recorded: true, reason: can.reason };
}
