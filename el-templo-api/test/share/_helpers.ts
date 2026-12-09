/**
 * Fase 223, plan 06 — ayudas compartidas de los tests del contexto y los eventos de compartir.
 *
 * Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` hardcodeado y ninguna fecha fija:
 * las fechas de nacimiento y la semana se calculan a partir de hoy en la sede.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import { registerPieceKind } from "../../src/modules/share/piece-kinds";
import { SHARE_REFERENCE } from "../../src/modules/share/rules";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

export const SHARE_CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const SEDE_TZ = "America/Argentina/Buenos_Aires";

/** Hoy en la sede. */
export function localToday(): string {
  return todayInTz(SEDE_TZ);
}

/** Fecha de nacimiento de un menor: unos diez años antes de hoy. */
export async function makeMinor(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: addDays(localToday(), -365 * 10 - 3) })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** Fecha de nacimiento de un adulto: unos treinta años antes de hoy. */
export async function makeAdultWithDob(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: addDays(localToday(), -365 * 30 - 8) })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** Sin fecha de nacimiento cargada. */
export async function clearDob(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: null })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** El alumno apaga el interruptor general de la comunidad (crea la fila si falta). */
export async function hideFromCommunity(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(SHARE_CTX, { userId, communityGeneral: false }))
    .onDuplicateKeyUpdate({ set: { communityGeneral: false } });
}

/** Pone o borra (null) la cuenta de Instagram de una sede de El Templo. */
export async function setBranchHandle(
  app: FastifyInstance,
  branchId: number,
  handle: string | null,
): Promise<void> {
  await app.db
    .update(schema.branches)
    .set({ instagramHandle: handle })
    .where(
      and(
        tenantWhere(schema.branches, SHARE_CTX),
        eq(schema.branches.id, branchId),
      ),
    );
}

/** La fila de `share_pieces` de esa pieza, o undefined si no existe. */
export async function readSharePiece(
  app: FastifyInstance,
  userId: number,
  kind: string,
  ref: number,
  ctx: TenantContext = SHARE_CTX,
) {
  const [row] = await app.db
    .select()
    .from(schema.sharePieces)
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        eq(schema.sharePieces.userId, userId),
        eq(schema.sharePieces.pieceKind, kind),
        eq(schema.sharePieces.pieceRef, ref),
      ),
    )
    .limit(1);
  return row;
}

/** Cuántas filas de `share_pieces` tiene el alumno (de cualquier pieza). */
export async function countSharePieces(
  app: FastifyInstance,
  userId: number,
  ctx: TenantContext = SHARE_CTX,
): Promise<number> {
  const rows = await app.db
    .select({ id: schema.sharePieces.id })
    .from(schema.sharePieces)
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        eq(schema.sharePieces.userId, userId),
      ),
    );
  return rows.length;
}

/** Movimientos del libro de Aura por compartir de ese alumno. */
export async function readShareLedger(
  app: FastifyInstance,
  userId: number,
): Promise<
  Array<{
    amount: number;
    sourceType: string;
    referenceType: string | null;
    referenceId: number | null;
  }>
> {
  return app.db
    .select({
      amount: schema.auraTransactions.amount,
      sourceType: schema.auraTransactions.sourceType,
      referenceType: schema.auraTransactions.referenceType,
      referenceId: schema.auraTransactions.referenceId,
    })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, SHARE_CTX),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.referenceType, SHARE_REFERENCE),
      ),
    );
}

/** El lunes de esta semana como YYYYMMDD (la semana que valida el tipo falso). */
export function thisMondayRef(): number {
  const today = localToday();
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const back = dow === 0 ? 6 : dow - 1;
  return Number(addDays(today, -back).replaceAll("-", ""));
}

/**
 * Registra el tipo `week` con un validador que acepta SOLO el lunes de esta semana. Los tipos de
 * verdad los registran las fases 225 a 227: en la 223 solo hay `invite`. Quien lo use tiene que
 * llamar a `unregister` en un `afterEach` para no filtrarlo a otros archivos del mismo worker.
 */
export function registerFakeWeek(): { ref: number; unregister: () => void } {
  const ref = thisMondayRef();
  const unregister = registerPieceKind({
    kind: "week",
    ledgerDescription: "Compartiste tu semana",
    validateRef: async (_db, _ctx, _userId, candidate) => candidate === ref,
  });
  return { ref, unregister };
}

/**
 * Registra el tipo `month` con un validador que acepta el mes de hoy SOLO para `ownerId`: sirve
 * para probar que una referencia que es real pero de OTRO alumno no registra nada ni acredita.
 */
export function registerFakeMonthOwnedBy(ownerId: number): {
  ref: number;
  unregister: () => void;
} {
  const ref = Number(localToday().slice(0, 7).replace("-", ""));
  const unregister = registerPieceKind({
    kind: "month",
    ledgerDescription: "Compartiste tu mes",
    validateRef: async (_db, _ctx, userId, candidate) =>
      userId === ownerId && candidate === ref,
  });
  return { ref, unregister };
}
