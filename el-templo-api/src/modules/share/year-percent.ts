// Module: share — lectura de la distribución de días de entrenamiento del gimnasio (fase 225, plan 13)
//
// Alimenta la tarjeta «dentro del X% que más entrenó» (D-30). El porcentaje se calcula contra
// TODOS los que entrenaron al menos un día de 2026 en el gimnasio, así que hay que agregar toda
// la asistencia del año. Costo medido en producción (solo lectura, 2026-12-10): 47.471 filas,
// 2.798 grupos, 135 ms.
//
// Se pide en `GET /year` y en cada `validateRef` del Aura. Por eso la distribución se guarda en
// memoria 10 minutos por gimnasio y proceso: una consulta por ventana, no una por pedido. Diez
// minutos alcanzan porque (D-12) los números no tienen que ser exactos, y la ruta y la validación
// leen la misma caché, así que coinciden dentro de la ventana. No hace falta tabla ni migración.
//
// Tenancy (T-225-30): la clave de la caché es `ctx.tenantId` y las dos consultas llevan
// `tenantWhere` en `attendance` y en `branches`. Nunca se mezcla un gimnasio con otro.
//
// NO importa `year-summary.ts` (el plan 15 lo importa a él: se armaría un ciclo) ni `service.ts`,
// `piece-kinds.ts`, `year-piece.ts` (ciclos conocidos del share).

import { and, eq, gte, lte, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toNumber, type DbInstance } from "./year-db";
import {
  YEAR_PERCENT_RULES,
  buildTrainingDistribution,
  type BranchDaysRow,
  type TrainingDistribution,
  type UserDaysRow,
} from "./year-percent-rules";
import { YEAR_FIRST_DAY, YEAR_LAST_DAY } from "./year-summary-rules";

const { attendance, branches } = schema;

/**
 * Las dos lecturas agregadas del año: días distintos por alumno y sede, y días distintos por
 * alumno (una fecha con dos sedes cuenta una). Solo sedes físicas. Entran todas las fuentes
 * (QR, manual, Wellhub): es «todos los que entrenaron».
 */
export async function fetchTrainingRows(
  db: DbInstance,
  ctx: TenantContext,
): Promise<{ branchRows: BranchDaysRow[]; userRows: UserDaysRow[] }> {
  const branchName = sql<string>`COALESCE(${branches.publicName}, ${branches.name})`;
  const days = sql<number>`COUNT(DISTINCT ${attendance.sessionDate})`;

  const perBranch = await db
    .select({
      userId: attendance.memberId,
      branchId: attendance.branchId,
      branchName,
      days,
    })
    .from(attendance)
    .innerJoin(
      branches,
      and(eq(branches.id, attendance.branchId), tenantWhere(branches, ctx)),
    )
    .where(
      and(
        tenantWhere(attendance, ctx),
        eq(branches.isVirtual, false),
        gte(attendance.sessionDate, YEAR_FIRST_DAY),
        lte(attendance.sessionDate, YEAR_LAST_DAY),
      ),
    )
    .groupBy(
      attendance.memberId,
      attendance.branchId,
      branches.publicName,
      branches.name,
    );

  const perUser = await db
    .select({ userId: attendance.memberId, days })
    .from(attendance)
    .innerJoin(
      branches,
      and(eq(branches.id, attendance.branchId), tenantWhere(branches, ctx)),
    )
    .where(
      and(
        tenantWhere(attendance, ctx),
        eq(branches.isVirtual, false),
        gte(attendance.sessionDate, YEAR_FIRST_DAY),
        lte(attendance.sessionDate, YEAR_LAST_DAY),
      ),
    )
    .groupBy(attendance.memberId);

  return {
    branchRows: perBranch.map((r) => ({
      userId: r.userId,
      branchId: r.branchId,
      branchName: r.branchName,
      days: toNumber(r.days),
    })),
    userRows: perUser.map((r) => ({
      userId: r.userId,
      days: toNumber(r.days),
    })),
  };
}

export type DistributionFetch = (
  db: DbInstance,
  ctx: TenantContext,
) => Promise<TrainingDistribution>;

export interface DistributionCache {
  get(db: DbInstance, ctx: TenantContext): Promise<TrainingDistribution>;
  reset(): void;
}

/**
 * Caché en memoria por gimnasio (clave `ctx.tenantId`). Guarda la PROMESA con su hora: dos
 * pedidos simultáneos comparten una consulta. Vence a los `cacheMs`. Si la promesa falla se borra
 * la entrada SOLO si sigue siendo esa misma promesa (identidad): un fallo viejo que llega tarde
 * no puede borrar una entrada más nueva. El próximo pedido reintenta. `now` se inyecta para los
 * tests: no hay timers.
 */
export function createDistributionCache(
  fetch: DistributionFetch,
  now: () => number = Date.now,
): DistributionCache {
  const entries = new Map<
    number,
    { promise: Promise<TrainingDistribution>; at: number }
  >();

  return {
    get(db, ctx) {
      const current = entries.get(ctx.tenantId);
      if (current && now() - current.at <= YEAR_PERCENT_RULES.cacheMs) {
        return current.promise;
      }
      const promise = fetch(db, ctx);
      entries.set(ctx.tenantId, { promise, at: now() });
      promise.catch(() => {
        if (entries.get(ctx.tenantId)?.promise === promise) {
          entries.delete(ctx.tenantId);
        }
      });
      return promise;
    },
    reset() {
      entries.clear();
    },
  };
}

const trainingDistributionCache = createDistributionCache(async (db, ctx) => {
  const { branchRows, userRows } = await fetchTrainingRows(db, ctx);
  return buildTrainingDistribution(branchRows, userRows);
});

/** La distribución del gimnasio, desde la caché del módulo. */
export function loadTrainingDistribution(
  db: DbInstance,
  ctx: TenantContext,
): Promise<TrainingDistribution> {
  return trainingDistributionCache.get(db, ctx);
}

/** Vacía la caché del módulo. Lo usan los tests de integración en `beforeEach`. */
export function resetTrainingDistributionCache(): void {
  trainingDistributionCache.reset();
}
