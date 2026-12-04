// Module: comienzo — avance de El comienzo en lote para la lista del profe (fase 222.1, plan 05)
//
// - D-13: la fila del alumno nuevo en la lista del profe suma el avance de "Tu camino empieza acá"
//   (`comienzoProfeLabel`). Este módulo da el N de cada alumno de una clase, en lote (sin N+1).
// - DP-10 / 222.1-13: con 0 leídas se ve "Tu camino 0/7" y quien terminó (7) también entra en el
//   mapa ("Tu camino completo ✓"); quien no es elegible no entra y no se agrega nada.
// - Mismo criterio de elegibilidad que la tarjeta del alumno (`isComienzoEligible`: rol `member`,
//   inicio desde la fecha de corte).
//
// Privacidad: solo se leen los ids que manda quien llama (el roster de la clase) y las dos
// consultas llevan `tenantWhere` literal (T-222.1-17). Costo: dos consultas como máximo (la fecha
// de corte y el avance), ninguna si no hay candidatos (T-222.1-19).

import { and, eq, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { isComienzoEligible } from "./rules";
import { loadComienzoDesde } from "./settings";

type DbInstance = MySql2Database<typeof schema>;

/**
 * Secciones leídas (0 a 7) de cada alumno elegible, haya terminado o no.
 *
 * `firstStarts` trae el inicio de cada alumno candidato (alumno -> `YYYY-MM-DD`). Quien terminó entra
 * con 7; el límite de "Nuevo" lo pone `nuevoDetail`. Sin ids o sin
 * fecha de corte devuelve un mapa vacío; los ids sin fila de perfil cuentan 0 leídas.
 */
export async function loadComienzoReadCounts(
  db: DbInstance,
  ctx: TenantContext,
  firstStarts: ReadonlyMap<number, string>,
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  const ids = [...firstStarts.keys()];
  if (ids.length === 0) return result;

  const desde = await loadComienzoDesde(db, ctx);
  if (desde === null) return result;

  const rows = await db
    .select({
      userId: schema.users.id,
      role: schema.users.role,
      readCount: schema.memberProfiles.comienzoReadCount,
    })
    .from(schema.users)
    .leftJoin(
      schema.memberProfiles,
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, schema.users.id),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), inArray(schema.users.id, ids)));

  for (const row of rows) {
    const eligible = isComienzoEligible({
      role: row.role,
      firstStartDate: firstStarts.get(row.userId) ?? null,
      desde,
    });
    if (eligible) result.set(row.userId, row.readCount ?? 0);
  }
  return result;
}
