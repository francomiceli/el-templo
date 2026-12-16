// Module: camino — candados del Aura del camino nuevo (fase 228, plan 06; montos nuevos en el plan 30)
//
// Plan 30 (Franco, 16-12): +1 al terminar cada ping pong (los siete, una vez cada uno) y +5 al completar los
// siete. Reemplaza el +5 del I y el +20 de los siete (P-09, T-08, T-09 en lo que toca a montos); los CANDADOS
// de 228-06 siguen. El cuestionario viejo sigue dando +5 (`AURA_AMOUNTS.onboarding`) y El comienzo viejo +20
// (`AURA_AMOUNTS.comienzo`): la app de las tiendas muestra esos montos.
//
// | Premio                  | sourceType            | referencia (tipo / id)       | candado                                  |
// | +1 del ping pong I      | onboarding_completion | primer_paso / userId         | búsqueda previa + UNIQUE del ledger      |
// | +1 de los ping pongs II-VII | comienzo          | camino_paso / número de paso | UNIQUE del ledger (uno por paso)         |
// | +5 de los siete         | comienzo              | comienzo / userId            | UNIQUE del ledger (igual que El comienzo) |
//
// El ping pong I comparte la fila con el cuestionario viejo (una sola vez en la vida entre los dos caminos): el
// que llega segundo cobra 0. Los siete completos comparten la fila con El comienzo viejo. Ninguna función abre
// transacción: todas usan el `tx` de quien llama. Un error que no sea clave duplicada se relanza (rollback de
// quien llama). Cada función devuelve lo que se acreditó DE VERDAD en esa llamada (0 si ya estaba cobrado).

import type { FastifyBaseLogger } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { AURA_AMOUNTS } from "../aura/amounts";
import type { AuraService, AuraTx } from "../aura/service";
import { COMIENZO_AURA_REFERENCE } from "../comienzo/types";
import { isDuplicateKeyError } from "../shared/sql-errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  CAMINO_COMPLETE_AURA_DESCRIPTION,
  CAMINO_FIRST_STEP_AURA_REFERENCE,
  CAMINO_STEP_AURA_DESCRIPTION,
  CAMINO_STEP_AURA_REFERENCE,
} from "./types";

/**
 * Aura del primer paso salvo que el alumno ya tenga CUALQUIER `onboarding_completion` (filas viejas sin
 * referencia incluidas). El monto lo decide quien llama: el cuestionario viejo paga `onboarding` y el ping pong I
 * paga `caminoStep`; el candado es el mismo.
 */
async function awardFirstStepOnce(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  amount: number,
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
      amount,
      description: "Completaste tu primer paso",
    });
    return amount;
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err).isDuplicate) throw err;
    log?.info(
      { userId },
      "camino: el Aura del primer paso ya estaba acreditada",
    );
    return 0;
  }
}

/** Cuestionario viejo: +5 (`onboarding`) una sola vez entre los dos caminos. NO cambia con el plan 30. */
export async function awardPrimerPasoInTransaction(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  log?: FastifyBaseLogger,
): Promise<number> {
  return awardFirstStepOnce(
    aura,
    tx,
    ctx,
    userId,
    AURA_AMOUNTS.onboarding,
    log,
  );
}

/**
 * +1 (`caminoStep`) de UN ping pong, una vez por alumno y por paso. El I comparte el candado con el cuestionario
 * viejo; del II al VII la fila es `comienzo` / `camino_paso` / paso y la clave duplicada del ledger absorbe el
 * segundo pedido.
 */
export async function awardCaminoPingPongInTransaction(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  step: number,
  log?: FastifyBaseLogger,
): Promise<number> {
  if (step === 1) {
    return awardFirstStepOnce(
      aura,
      tx,
      ctx,
      userId,
      AURA_AMOUNTS.caminoStep,
      log,
    );
  }
  try {
    await aura.awardInTransaction(tx, ctx, {
      userId,
      sourceType: "comienzo",
      referenceType: CAMINO_STEP_AURA_REFERENCE,
      referenceId: step,
      amount: AURA_AMOUNTS.caminoStep,
      description: CAMINO_STEP_AURA_DESCRIPTION,
    });
    return AURA_AMOUNTS.caminoStep;
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err).isDuplicate) throw err;
    log?.info(
      { userId, step },
      "camino: el Aura de este ping pong ya estaba acreditada",
    );
    return 0;
  }
}

/** +5 (`caminoCompleto`) con la misma referencia que El comienzo viejo: una vez en la vida por cualquiera de los dos caminos. */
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
      amount: AURA_AMOUNTS.caminoCompleto,
      description: CAMINO_COMPLETE_AURA_DESCRIPTION,
    });
    return AURA_AMOUNTS.caminoCompleto;
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err).isDuplicate) throw err;
    log?.info(
      { userId },
      "camino: el Aura de Tu camino completo ya estaba acreditada",
    );
    return 0;
  }
}

/**
 * El Aura de un paso completado: +1 por el ping pong y, si con él se completan los siete, +5 más (6 en total).
 * Devuelve lo que se acreditó de verdad en ESTE pedido: 0 si ya estaba todo cobrado.
 */
export async function awardCaminoStepAura(
  aura: AuraService,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  i: { step: number; completesAll: boolean; gamificationOn: boolean },
  log?: FastifyBaseLogger,
): Promise<number> {
  if (!i.gamificationOn) return 0;
  let total = await awardCaminoPingPongInTransaction(
    aura,
    tx,
    ctx,
    userId,
    i.step,
    log,
  );
  if (i.completesAll) {
    total += await awardCaminoCompleteInTransaction(aura, tx, ctx, userId, log);
  }
  return total;
}
