/**
 * Fase 230 — ayudas compartidas de los tests del registro de uso de comunidad
 * (`community_usage_days`).
 */
import { expect, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

/** Contexto del gimnasio 1 (El Templo). */
export const USO_CTX: TenantContext = { tenantId: TENANT_TEMPLO };

/** Filas de uso de una persona en un gimnasio, en el orden en que nacieron. */
export async function usosDe(
  app: FastifyInstance,
  userId: number,
  ctx: TenantContext = USO_CTX,
): Promise<schema.CommunityUsageDayRow[]> {
  return app.db
    .select()
    .from(schema.communityUsageDays)
    .where(
      and(
        tenantWhere(schema.communityUsageDays, ctx),
        eq(schema.communityUsageDays.userId, userId),
      ),
    )
    .orderBy(asc(schema.communityUsageDays.id));
}

/**
 * Arranca la app de un alumno (`GET /api/auth/me`), que es lo que deja la
 * plataforma y la versión en `member_logins`. Sin parámetros imita a una app
 * anterior a la 1.11.0.
 */
export async function arrancarApp(
  app: FastifyInstance,
  token: string,
  datos: { platform?: string; appVersion?: string } = {},
): Promise<void> {
  const query = new URLSearchParams(datos).toString();
  const res = await app.inject({
    method: "GET",
    url: query ? `/api/auth/me?${query}` : "/api/auth/me",
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.statusCode, res.body).toBe(200);
}

/**
 * Hace fallar SOLO el guardado del uso: `insert` lanza cuando la tabla es
 * `community_usage_days` y pasa a la función original en cualquier otra (las
 * rutas medidas también insertan lo suyo).
 *
 * `intentos()` dice cuántas veces se quiso guardar un uso: sin eso, un test de
 * "la ruta responde igual" pasaría aunque nadie llamara al registro.
 */
export function cortarRegistroDeUso(app: FastifyInstance): {
  intentos: () => number;
  restaurar: () => void;
} {
  const insertOriginal = app.db.insert.bind(app.db);
  let intentos = 0;
  const insertFalso = (table: Parameters<typeof insertOriginal>[0]) => {
    if (Object.is(table, schema.communityUsageDays)) {
      intentos += 1;
      throw new Error("boom: no se puede guardar el uso");
    }
    return insertOriginal(table);
  };
  const spy = vi
    .spyOn(app.db, "insert")
    .mockImplementation(insertFalso as typeof app.db.insert);
  return {
    intentos: () => intentos,
    restaurar: () => spy.mockRestore(),
  };
}
