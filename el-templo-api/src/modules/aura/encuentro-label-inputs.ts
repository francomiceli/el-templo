// Module: aura — encuentro-label-inputs (fase 219, D-17)
//
// Títulos de los encuentros a los que se refieren los movimientos de Aura de un
// usuario (detalle de Aura). `reference_id` de las filas `encuentro` es el id de
// la inscripción (`encuentro_inscripciones`), no el del encuentro.
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";

type Db = FastifyInstance["db"];

/**
 * Título del encuentro por id de inscripción, en UNA consulta por página. Vacío
 * si la página no trae filas de encuentro. Solo lee inscripciones de `userId`
 * (T-219-09): un id ajeno o de otro gimnasio no devuelve título.
 */
export async function encuentroLabelTitles(
  db: Db,
  ctx: TenantContext,
  userId: number,
  inscripcionIds: readonly number[],
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (inscripcionIds.length === 0) return result;

  const rows = await db
    .select({
      id: schema.encuentroInscripciones.id,
      title: schema.encuentros.title,
    })
    .from(schema.encuentroInscripciones)
    .innerJoin(
      schema.encuentros,
      and(
        tenantWhere(schema.encuentros, ctx),
        eq(schema.encuentros.id, schema.encuentroInscripciones.encuentroId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ctx),
        eq(schema.encuentroInscripciones.userId, userId),
        inArray(schema.encuentroInscripciones.id, [...inscripcionIds]),
      ),
    );

  for (const row of rows) result.set(row.id, row.title);
  return result;
}
