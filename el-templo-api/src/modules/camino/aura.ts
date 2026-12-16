// Module: camino — candados del Aura del camino nuevo (fase 228, plan 06)
//
// P-09 / T-09: el +5 del primer paso se acredita UNA vez en la vida entre el cuestionario viejo y el
// ping pong I. T-08: el +20 de Tu camino completo se acredita UNA vez en la vida entre El comienzo
// viejo y los siete pasos (misma referencia que El comienzo). T-22: la etiqueta nueva sale de
// `movement-labels.ts`.
//
// | Premio | sourceType            | referencia                   | candado                                  |
// | +5     | onboarding_completion | primer_paso / userId         | búsqueda previa + UNIQUE del ledger      |
// | +20    | comienzo              | comienzo / userId            | UNIQUE del ledger (igual que El comienzo) |
//
// Ninguna función abre transacción: todas usan el `tx` de quien llama. Un error que no sea clave
// duplicada se relanza (rollback de quien llama).

import type { FastifyBaseLogger } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { AURA_AMOUNTS } from "../aura/amounts";
import type { AuraService, AuraTx } from "../aura/service";
import { COMIENZO_AURA_REFERENCE } from "../comienzo/types";
import { isDuplicateKeyError } from "../shared/sql-errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { CAMINO_FIRST_STEP_AURA_REFERENCE } from "./types";

/** +5 salvo que el alumno ya tenga CUALQUIER `onboarding_completion` (filas viejas sin referencia incluidas). */
export async function awardPrimerPasoInTransaction(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  log?: FastifyBaseLogger,
): Promise<number> {
  const [previous] = await tx
    .select({ id: schema.auraTransactions.id })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, ctx),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.sourceType, "onboarding_completion"),
      ),
    )
    .limit(1);
  if (previous) return 0;
  try {
    await aura.awardInTransaction(tx, ctx, {
      userId,
      sourceType: "onboarding_completion",
      referenceType: CAMINO_FIRST_STEP_AURA_REFERENCE,
      referenceId: userId,
      amount: AURA_AMOUNTS.onboarding,
      description: "Completaste tu primer paso",
    });
    return AURA_AMOUNTS.onboarding;
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err).isDuplicate) throw err;
    log?.info(
      { userId },
      "camino: el Aura del primer paso ya estaba acreditada",
    );
    return 0;
  }
}

/** +20 con la misma referencia que El comienzo viejo: una vez en la vida por cualquiera de los dos caminos. */
export async function awardCaminoCompleteInTransaction(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  log?: FastifyBaseLogger,
): Promise<number> {
  try {
    await aura.awardInTransaction(tx, ctx, {
      userId,
      sourceType: "comienzo",
      referenceType: COMIENZO_AURA_REFERENCE,
      referenceId: userId,
      amount: AURA_AMOUNTS.comienzo,
      description: "Completaste Tu camino",
    });
    return AURA_AMOUNTS.comienzo;
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err).isDuplicate) throw err;
    log?.info(
      { userId },
      "camino: el Aura de Tu camino completo ya estaba acreditada",
    );
    return 0;
  }
}

/** El Aura de un paso completado: +5 con el paso 1, +20 si completa los siete (puede darse ambos). */
export async function awardCaminoStepAura(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  i: { step: number; completesAll: boolean; gamificationOn: boolean },
  log?: FastifyBaseLogger,
): Promise<number> {
  if (!i.gamificationOn) return 0;
  let total = 0;
  if (i.step === 1) {
    total += await awardPrimerPasoInTransaction(aura, tx, ctx, userId, log);
  }
  if (i.completesAll) {
    total += await awardCaminoCompleteInTransaction(aura, tx, ctx, userId, log);
  }
  return total;
}
