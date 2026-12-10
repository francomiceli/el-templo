// Módulo: referrals — servicio público de la invitación (fase 224, plan 04)
//
// Responde qué ve el invitado en la página de llegada y cuenta las aperturas.
//   - D-01  nombre de pila de quien invita, sede por su calle y cantidad de
//           accesos que da la configuración.
//   - D-02  avisar un código inexistente antes de crear la cuenta.
//   - D-11  si quien invita no tiene cupo o membresía, no se dice "no
//           disponible": la app ofrece la primera sesión (`unavailable`).
//   - D-15  cada apertura suma 1 al contador por alumno, pieza y día, sin
//           ningún dato del visitante.
//
// Reemplaza la decisión T-194-86 de la 194 (página genérica) por un dato
// público mínimo con tope por IP (plan 05) y código no adivinable (plan 02).
// Nunca devuelve apellido, id, cupo usado ni estado de membresía (ME-03 de la
// 194). Los dos motivos de "no puede invitar" se ven iguales desde afuera.
//
// La regla de cupo NO se reescribe: sale de
// `InvitationRules.evaluateInviterCanInvite`.
//
// AISLAMIENTO: `ctx` entra por parámetro desde el servidor, nunca del request.
// Este archivo no registra rutas (plan 05).
import { and, eq, isNull, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { todayInTz } from "../shared/date-utils";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { getInvitationAccessesPerCountry } from "./invitation-settings";
import { InvitationRules } from "./invitation-rules";
import {
  normalizeOpenPiece,
  normalizePublicCode,
  publicBranchLabel,
} from "./public-invitation-rules";
import { ReferralService } from "./service";

type DbInstance = MySql2Database<typeof schema>;

export type PublicInvitation =
  | {
      status: "ok";
      inviterFirstName: string;
      branchLabel: string | null;
      accesses: number | null;
    }
  | {
      status: "unavailable";
      inviterFirstName: string;
      branchLabel: string | null;
    }
  | { status: "not_found" };

/** Datos públicos de una invitación a partir del código del link. */
export async function getPublicInvitation(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  rawCode: unknown,
): Promise<PublicInvitation> {
  const code = normalizePublicCode(rawCode);
  if (!code) return { status: "not_found" };

  const inviterId = await new ReferralService(db, log).resolveReferralCode(
    ctx,
    code,
  );
  if (inviterId === null) return { status: "not_found" };

  const can = await new InvitationRules(db, log).evaluateInviterCanInvite(
    ctx,
    inviterId,
  );
  if (!can.canInvite && can.reason === "inviter_not_found") {
    return { status: "not_found" };
  }

  const [row] = await db
    .select({
      firstName: schema.users.firstName,
      publicName: schema.branches.publicName,
      name: schema.branches.name,
      isVirtual: schema.branches.isVirtual,
      isActive: schema.branches.isActive,
      country: schema.branches.country,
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
  if (!row) return { status: "not_found" };

  const inviterFirstName = (row.firstName ?? "").trim();
  const branchLabel = publicBranchLabel({
    publicName: row.publicName,
    name: row.name,
    isVirtual: row.isVirtual,
    isActive: row.isActive,
  });

  if (!can.canInvite) {
    return { status: "unavailable", inviterFirstName, branchLabel };
  }

  let accesses: number | null = null;
  if (row.country === "AR" || row.country === "ES") {
    const perCountry = await getInvitationAccessesPerCountry(db, ctx);
    accesses = perCountry[row.country];
  }
  return { status: "ok", inviterFirstName, branchLabel, accesses };
}

/**
 * Suma 1 al contador de aperturas del alumno, la pieza y el día. Un código
 * inexistente no escribe nada. Se cuenta también si quien invita no tiene
 * cupo o membresía (la apertura ocurrió). No guarda nada del visitante.
 */
export async function recordInvitationOpen(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  rawCode: unknown,
  body: { kind?: unknown; ref?: unknown },
): Promise<void> {
  const code = normalizePublicCode(rawCode);
  if (!code) {
    log.debug("invitation open: código con forma inválida");
    return;
  }

  const inviterId = await new ReferralService(db, log).resolveReferralCode(
    ctx,
    code,
  );
  if (inviterId === null) {
    log.debug("invitation open: código inexistente");
    return;
  }

  const inviter = await new InvitationRules(db, log).loadUserWithTimezone(
    ctx,
    inviterId,
    db,
  );
  if (!inviter) return;

  const { pieceKind, pieceRef } = normalizeOpenPiece(body.kind, body.ref);
  const openedOn = todayInTz(inviter.timezone);

  await db
    .insert(schema.invitationLinkOpens)
    .values(
      tenantValues(ctx, {
        inviterId,
        pieceKind,
        pieceRef,
        openedOn,
      }),
    )
    .onDuplicateKeyUpdate({
      set: {
        openCount: sql`open_count + 1`,
        lastOpenedAt: sql`CURRENT_TIMESTAMP`,
      },
    });
}
