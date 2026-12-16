// Module: share — si la pieza de una semana o un mes ya se presentó o se compartió (fase 227, plan 04)
//
// UNA consulta a `share_pieces` del propio alumno. La usan `loadOfferedPeriod` (el aviso no salta
// si la pieza ya se presentó o se compartió, supuesto 4; la tarjeta de Ágora sí la sigue mostrando,
// D-10) y, más adelante, las rutas de la 227. Vive en su propio archivo porque `period-summary.ts`
// no lleva consultas propias (un test de fuente de la 225.1 lo vigila: lo que se calcula, se
// delega en `loadSessionRows` y `loadExerciseTotals`).
//
// Tenancy (T-227-13): `tenantWhere` y el filtro por el alumno. Los tipos de pieza son `week` y
// `month` y el `ref` es entero (YYYYMMDD el lunes, YYYYMM el mes).
//
// Archivo liviano: no importa `service.ts`, `piece-kinds.ts` ni nada de notificaciones.

import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { PeriodKind } from "./period-rules";
import type { DbInstance } from "./year-db";

const { sharePieces } = schema;

/** Si la pieza ya se mostró al alumno (`presented`) o ya la compartió (`shared`). */
export interface PeriodPieceState {
  presented: boolean;
  shared: boolean;
}

/** Estado de la pieza `kind`/`ref` del alumno. Sin fila: ni presentada ni compartida. */
export async function readPeriodPieceState(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  kind: PeriodKind,
  ref: number,
): Promise<PeriodPieceState> {
  const [row] = await db
    .select({
      firstPresentedAt: sharePieces.firstPresentedAt,
      firstSharedAt: sharePieces.firstSharedAt,
    })
    .from(sharePieces)
    .where(
      and(
        tenantWhere(sharePieces, ctx),
        eq(sharePieces.userId, userId),
        eq(sharePieces.pieceKind, kind),
        eq(sharePieces.pieceRef, ref),
      ),
    )
    .limit(1);
  return {
    presented: row?.firstPresentedAt != null,
    shared: row?.firstSharedAt != null,
  };
}
