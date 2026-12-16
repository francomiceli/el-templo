// Module: camino — catálogo de El método (fase 228, plan 26)
//
// Lectura pura para las listas de El método en la app: las rutas del gimnasio con su línea de
// «qué trabaja» y los formatos que de verdad se usan en clase. Dos consultas, sin N+1.
//
// - Rutas: TODAS las del gimnasio, también las que no tienen `display_name` (HT, NC y QC): el
//   nombre viaja tal cual (puede ser null) y la app lo completa con `displayName ?? getRouteLabel`.
//   Primero las del árbol de fuerza, después las de fuera del árbol; cada grupo por `code`.
// - Formatos: solo los que tienen al menos un bloque de clase del gimnasio, sin repetidos, por nombre.
//
// Privacidad: nunca lee datos de alumnos, conteos ni reglas internas. El gimnasio sale del scope
// del token (`TenantContext`), nunca de la URL ni de la query.

import { and, asc, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";

export interface CaminoCatalogRoute {
  code: string;
  displayName: string | null;
  description: string | null;
}

export interface CaminoCatalogFormat {
  id: number;
  name: string;
  description: string | null;
}

export interface CaminoCatalog {
  routes: CaminoCatalogRoute[];
  formats: CaminoCatalogFormat[];
}

export async function getCaminoCatalog(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
): Promise<CaminoCatalog> {
  const routeRows = await db
    .select({
      code: schema.routes.code,
      displayName: schema.routes.displayName,
      description: schema.routes.description,
    })
    .from(schema.routes)
    .where(tenantWhere(schema.routes, ctx))
    .orderBy(asc(schema.routes.excludedFromTree), asc(schema.routes.code));

  const formatRows = await db
    .selectDistinct({
      id: schema.formats.id,
      name: schema.formats.name,
      description: schema.formats.description,
    })
    .from(schema.formats)
    .innerJoin(
      schema.sessionBlocks,
      eq(schema.sessionBlocks.formatId, schema.formats.id),
    )
    .where(
      and(
        tenantWhere(schema.formats, ctx),
        tenantWhere(schema.sessionBlocks, ctx),
      ),
    )
    .orderBy(asc(schema.formats.name));

  return {
    routes: routeRows.map((r) => ({
      code: r.code,
      displayName: r.displayName,
      description: r.description,
    })),
    formats: formatRows.map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
    })),
  };
}
