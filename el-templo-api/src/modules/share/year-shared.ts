// Module: share — qué tarjetas del resumen del año ya compartió el alumno (entrada «Tu 2026» de Mi Templo)
//
// UNA consulta a `share_pieces` del propio alumno: los `ref` de las piezas `year` con
// `first_shared_at`. Es la misma marca que usa `getShareContext` para dejar de ofrecer el Aura, así
// que «compartida» acá y «ya sumó» allá no se pueden contradecir. La entrada de Mi Templo pinta
// doradas esas tarjetas sin pedir un contexto por cada una.
//
// Tenancy: `tenantWhere` y el filtro por el alumno. Archivo liviano: no importa `service.ts`,
// `piece-kinds.ts` ni nada de notificaciones.

import { and, eq, isNotNull } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { DbInstance } from "./year-db";

const { sharePieces } = schema;

/** Los `ref` de las piezas `year` que el alumno ya compartió. Vacío si no compartió ninguna. */
export async function readYearSharedRefs(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<Set<number>> {
  const rows = await db
    .select({ ref: sharePieces.pieceRef })
    .from(sharePieces)
    .where(
      and(
        tenantWhere(sharePieces, ctx),
        eq(sharePieces.userId, userId),
        eq(sharePieces.pieceKind, "year"),
        isNotNull(sharePieces.firstSharedAt),
      ),
    );
  return new Set(rows.map((row) => Number(row.ref)));
}

/** Suma `shared` a cada tarjeta. No toca los hechos: solo agrega la marca. */
export function withSharedFlag<T extends { ref: number }>(
  cards: readonly T[],
  sharedRefs: ReadonlySet<number>,
): Array<T & { shared: boolean }> {
  return cards.map((card) => ({ ...card, shared: sharedRefs.has(card.ref) }));
}
