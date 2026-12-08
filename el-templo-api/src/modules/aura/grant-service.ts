// Module: aura — servicio del Aura que da el gimnasio (2026-12-08)
//
// Flujo de `createGrant`:
//   1. valida que TODOS los alumnos sean del gimnasio, `member` y activos; si uno
//      falla, 400 `AURA_GRANT_ALUMNOS_INVALIDOS` con los ids y no se escribe nada
//   2. UNA transacción: por alumno, una fila de `aura_grants` (todas con el mismo
//      `batch_key`) y su fila del libro (`manual_adjustment` + `aura_grant`)
//   3. DESPUÉS del commit, una push por alumno (categoría `regalos_aura`, queda
//      en la bandeja aunque la tenga apagada). Un fallo de push solo se loguea.
//
// `voidGrant` revierte con una fila negativa propia (`aura_grant_void`), nunca con
// `spend`: puede dejar el saldo en negativo si el alumno ya gastó esa Aura. Sin
// push al anular. `listGrants` agrupa por `batch_key` con dos consultas.
//
// El alumno ve al gimnasio como quien da; `granted_by_user_id` es solo auditoría
// para el staff.

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { NotificationService } from "../notifications/service";
import { loadGymName } from "../accionables/settings";
import { readAffectedRows } from "../shared/affected-rows";
import { activeMemberExists } from "../shared/active-member";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { AURA_INBOX_KIND } from "./celebration-inbox";
import { GrantError } from "./grant-errors";
import {
  GRANT_REFERENCE,
  GRANT_ROUTE,
  dedupeMemberIds,
  grantLedgerText,
  grantPushText,
  grantVoidLedgerText,
} from "./grant-rules";
import { AuraService } from "./service";

type DbInstance = MySql2Database<typeof schema>;

export interface CreateGrantInput {
  grantedBy: number;
  memberIds: number[];
  amount: number;
  /** Motivo ya normalizado y validado por quien llama. */
  reason: string;
}

export interface CreateGrantResult {
  batchKey: string;
  count: number;
  amount: number;
}

export interface GrantRecipient {
  grantId: number;
  userId: number;
  name: string;
  status: "vigente" | "anulado";
}

export interface GrantBatch {
  batchKey: string;
  createdAt: string;
  amount: number;
  reason: string;
  grantedBy: { id: number; name: string } | null;
  recipients: GrantRecipient[];
}

function displayName(
  firstName: string | null,
  lastName: string | null,
): string {
  return [firstName, lastName].filter(Boolean).join(" ").trim();
}

/**
 * Da Aura del gimnasio a uno o varios alumnos activos.
 *
 * @throws GrantError `AURA_GRANT_ALUMNOS_INVALIDOS` si algún id no es un alumno
 *   activo de este gimnasio (no se escribe nada).
 */
export async function createGrant(
  db: DbInstance,
  ctx: TenantContext,
  input: CreateGrantInput,
  log: FastifyBaseLogger,
): Promise<CreateGrantResult> {
  const { grantedBy, amount, reason } = input;
  const memberIds = dedupeMemberIds(input.memberIds);

  const valid = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        tenantWhere(schema.users, ctx),
        inArray(schema.users.id, memberIds),
        eq(schema.users.role, "member"),
        activeMemberExists(schema.users.id, ctx),
      ),
    );
  const validIds = new Set(valid.map((row) => row.id));
  const invalid = memberIds.filter((id) => !validIds.has(id));
  if (invalid.length > 0) {
    throw new GrantError("AURA_GRANT_ALUMNOS_INVALIDOS", invalid);
  }

  const gymName = await loadGymName(db, ctx);
  const ledgerText = grantLedgerText(gymName, reason);
  const batchKey = crypto.randomUUID();
  const aura = new AuraService(db);

  const grantIds = await db.transaction(async (tx) => {
    const ids: number[] = [];
    for (const userId of memberIds) {
      const inserted = await tx.insert(schema.auraGrants).values(
        tenantValues(ctx, {
          batchKey,
          userId,
          grantedByUserId: grantedBy,
          amount,
          reason,
        }),
      );
      const grantId = Number(inserted[0].insertId);
      await aura.awardInTransaction(tx, ctx, {
        userId,
        sourceType: "manual_adjustment",
        referenceType: GRANT_REFERENCE.grant,
        referenceId: grantId,
        amount,
        description: ledgerText,
      });
      ids.push(grantId);
    }
    return ids;
  });

  await queueGrantPushes(db, ctx, {
    gymName,
    amount,
    reason,
    grantIds,
    userIds: memberIds,
    log,
  });

  log.info(
    { batchKey, count: memberIds.length, amount, grantedBy },
    "Aura del gimnasio otorgada",
  );
  return { batchKey, count: memberIds.length, amount };
}

/**
 * Encola la push de cada alumno con el id del libro como `inboxRefId` (así la
 * bandeja y la celebración marcan leído el mismo aviso). Nunca lanza.
 */
async function queueGrantPushes(
  db: DbInstance,
  ctx: TenantContext,
  args: {
    gymName: string;
    amount: number;
    reason: string;
    grantIds: number[];
    userIds: number[];
    log: FastifyBaseLogger;
  },
): Promise<void> {
  const { gymName, amount, reason, grantIds, userIds, log } = args;
  try {
    const ledgerRows = await db
      .select({
        id: schema.auraTransactions.id,
        referenceId: schema.auraTransactions.referenceId,
      })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, ctx),
          eq(schema.auraTransactions.sourceType, "manual_adjustment"),
          eq(schema.auraTransactions.referenceType, GRANT_REFERENCE.grant),
          inArray(schema.auraTransactions.referenceId, grantIds),
        ),
      );
    const ledgerByGrant = new Map(
      ledgerRows.map((row) => [row.referenceId, row.id]),
    );
    const notifications = new NotificationService(db, log);
    const { title, body } = grantPushText(gymName, amount, reason);

    for (let i = 0; i < userIds.length; i += 1) {
      const ledgerId = ledgerByGrant.get(grantIds[i]);
      if (ledgerId === undefined) continue;
      try {
        await notifications.queueAdHocNotification(
          {
            userId: userIds[i],
            title,
            body,
            category: "regalos_aura",
            keepInInboxWhenMuted: true,
            route: GRANT_ROUTE,
            inboxKind: AURA_INBOX_KIND,
            inboxRefId: ledgerId,
          },
          ctx,
        );
      } catch (err: unknown) {
        log.warn(
          {
            grantId: grantIds[i],
            err: err instanceof Error ? err.message : err,
          },
          "No se pudo encolar la push del Aura del gimnasio",
        );
      }
    }
  } catch (err: unknown) {
    log.warn(
      { err: err instanceof Error ? err.message : err },
      "No se pudieron preparar las push del Aura del gimnasio",
    );
  }
}

/** Últimas entregas, la más nueva primero, con sus alumnos. Dos consultas. */
export async function listGrants(
  db: DbInstance,
  ctx: TenantContext,
  options: { limit?: number } = {},
): Promise<GrantBatch[]> {
  const limit = options.limit ?? 30;

  const recent = await db
    .select({
      batchKey: schema.auraGrants.batchKey,
      latest: sql<Date>`MAX(${schema.auraGrants.createdAt})`,
      latestId: sql<number>`MAX(${schema.auraGrants.id})`,
    })
    .from(schema.auraGrants)
    .where(tenantWhere(schema.auraGrants, ctx))
    .groupBy(schema.auraGrants.batchKey)
    .orderBy(desc(sql`MAX(${schema.auraGrants.id})`))
    .limit(limit);
  if (recent.length === 0) return [];

  const granter = schema.users;
  const rows = await db
    .select({
      grantId: schema.auraGrants.id,
      batchKey: schema.auraGrants.batchKey,
      userId: schema.auraGrants.userId,
      amount: schema.auraGrants.amount,
      reason: schema.auraGrants.reason,
      status: schema.auraGrants.status,
      createdAt: schema.auraGrants.createdAt,
      grantedByUserId: schema.auraGrants.grantedByUserId,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
    })
    .from(schema.auraGrants)
    .innerJoin(schema.users, eq(schema.users.id, schema.auraGrants.userId))
    .where(
      and(
        tenantWhere(schema.auraGrants, ctx),
        inArray(
          schema.auraGrants.batchKey,
          recent.map((r) => r.batchKey),
        ),
      ),
    )
    .orderBy(schema.auraGrants.id);

  const granterIds = [
    ...new Set(
      rows.flatMap((row) =>
        row.grantedByUserId === null ? [] : [row.grantedByUserId],
      ),
    ),
  ];
  const granters =
    granterIds.length === 0
      ? []
      : await db
          .select({
            id: granter.id,
            firstName: granter.firstName,
            lastName: granter.lastName,
          })
          .from(granter)
          .where(
            and(tenantWhere(granter, ctx), inArray(granter.id, granterIds)),
          );
  const granterById = new Map(
    granters.map((g) => [g.id, displayName(g.firstName, g.lastName)]),
  );

  const byBatch = new Map<string, GrantBatch>();
  for (const row of rows) {
    let batch = byBatch.get(row.batchKey);
    if (!batch) {
      batch = {
        batchKey: row.batchKey,
        createdAt: row.createdAt.toISOString(),
        amount: row.amount,
        reason: row.reason,
        grantedBy:
          row.grantedByUserId === null
            ? null
            : {
                id: row.grantedByUserId,
                name: granterById.get(row.grantedByUserId) ?? "",
              },
        recipients: [],
      };
      byBatch.set(row.batchKey, batch);
    }
    batch.recipients.push({
      grantId: row.grantId,
      userId: row.userId,
      name: displayName(row.firstName, row.lastName),
      status: row.status,
    });
  }
  return recent.flatMap((r) => {
    const batch = byBatch.get(r.batchKey);
    return batch ? [batch] : [];
  });
}

/**
 * Anula una entrega (o a algunos de sus alumnos) y descuenta lo que se dio.
 *
 * @throws GrantError `AURA_GRANT_NO_ENCONTRADA` si la entrega no existe en este
 *   gimnasio; `AURA_GRANT_YA_ANULADA` si no queda nada vigente para anular.
 */
export async function voidGrant(
  db: DbInstance,
  ctx: TenantContext,
  input: { batchKey: string; memberIds?: number[]; voidedBy: number },
  log?: FastifyBaseLogger,
): Promise<{ voided: number }> {
  const { batchKey, voidedBy } = input;
  const only = input.memberIds === undefined ? null : new Set(input.memberIds);
  const gymName = await loadGymName(db, ctx);
  const ledgerText = grantVoidLedgerText(gymName);
  const aura = new AuraService(db);

  const voided = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: schema.auraGrants.id,
        userId: schema.auraGrants.userId,
        amount: schema.auraGrants.amount,
        status: schema.auraGrants.status,
      })
      .from(schema.auraGrants)
      .where(
        and(
          tenantWhere(schema.auraGrants, ctx),
          eq(schema.auraGrants.batchKey, batchKey),
        ),
      );
    if (rows.length === 0) throw new GrantError("AURA_GRANT_NO_ENCONTRADA");

    let count = 0;
    for (const row of rows) {
      if (row.status !== "vigente") continue;
      if (only !== null && !only.has(row.userId)) continue;
      // CAS: solo gana quien encuentra la fila todavía vigente.
      const updated = await tx
        .update(schema.auraGrants)
        .set({
          status: "anulado",
          voidedByUserId: voidedBy,
          voidedAt: sql`NOW()`,
        })
        .where(
          and(
            tenantWhere(schema.auraGrants, ctx),
            eq(schema.auraGrants.id, row.id),
            eq(schema.auraGrants.status, "vigente"),
          ),
        );
      if (readAffectedRows(updated) === 0) continue;
      await aura.awardInTransaction(tx, ctx, {
        userId: row.userId,
        sourceType: "manual_adjustment",
        referenceType: GRANT_REFERENCE.void,
        referenceId: row.id,
        amount: -row.amount,
        description: ledgerText,
      });
      count += 1;
    }
    if (count === 0) throw new GrantError("AURA_GRANT_YA_ANULADA");
    return count;
  });

  log?.info({ batchKey, voided, voidedBy }, "Aura del gimnasio anulada");
  return { voided };
}
