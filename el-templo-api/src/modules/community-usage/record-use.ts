// Module: community-usage (fase 230, medición de comunidad)
//
// `recordCommunityUse` deja en `community_usage_days` que un alumno usó una
// función de comunidad: una fila por día, función y plataforma, con contador.
// Es permanente: no tiene flag ni fecha de retiro (P-02).
//
// El registro NUNCA rompe la función que se está midiendo (T-08): cualquier
// falla se loguea (solo ids) y la promesa resuelve igual.
//
// Costo por uso: una lectura y un upsert.
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  COMMUNITY_USE_PLATFORMS,
  NO_PLATFORM,
  resolveUseRef,
  type CommunityUse,
} from "./events";

/** Lo único que el registro necesita de la base (permite un stub en los tests). */
export type CommunityUseDb = Pick<FastifyInstance["db"], "select" | "insert">;

interface UseContext {
  timezone: string;
  platform: string;
  appVersion: string | null;
}

/**
 * Zona, plataforma y versión de un ALUMNO, en una sola consulta (se llama desde
 * rutas de lectura frecuente). Devuelve null si la persona no es alumna de este
 * gimnasio: el filtro de rol vive acá para que ninguna ruta se lo olvide (T-09).
 *
 * La zona es la de la sede del alumno, con `DEFAULT_TENANT_TIMEZONE` de
 * respaldo: la misma resolución que `resolveMemberTimezone`, sumada a esta
 * consulta para no hacer dos. La plataforma y la versión salen del último
 * arranque que traiga plataforma (T-07).
 */
async function loadUseContext(
  db: CommunityUseDb,
  ctx: TenantContext,
  userId: number,
): Promise<UseContext | null> {
  const [row] = await db
    .select({
      timezone: schema.branches.timezone,
      platform: schema.memberLogins.platform,
      appVersion: schema.memberLogins.appVersion,
    })
    .from(schema.users)
    .leftJoin(
      schema.branches,
      and(
        eq(schema.branches.id, schema.users.branchId),
        tenantWhere(schema.branches, ctx),
      ),
    )
    .leftJoin(
      schema.memberLogins,
      and(
        eq(schema.memberLogins.userId, schema.users.id),
        isNotNull(schema.memberLogins.platform),
        tenantWhere(schema.memberLogins, ctx),
      ),
    )
    .where(
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, userId),
        eq(schema.users.role, "member"),
      ),
    )
    .orderBy(desc(schema.memberLogins.loggedInAt), desc(schema.memberLogins.id))
    .limit(1);
  if (!row) return null;

  const platform = COMMUNITY_USE_PLATFORMS.find(
    (known) => known === row.platform,
  );
  return {
    timezone: row.timezone || DEFAULT_TENANT_TIMEZONE,
    platform: platform ?? NO_PLATFORM,
    appVersion: platform ? row.appVersion : null,
  };
}

/**
 * Suma un uso para `(tenant, alumno, día de su sede, evento, ref, plataforma)`.
 *
 * - Primera vez: `use_count = 1` y `first_at = last_at = now`.
 * - Siguientes: `use_count + 1`, `last_at = now` y la versión nueva si la hay
 *   (`first_at` no se toca).
 * - El staff no genera filas.
 *
 * `now` es el único reloj de la fila: de ahí salen el día y las dos marcas.
 *
 * No lanza: ante cualquier error hace `log.warn` con los ids y resuelve.
 */
export async function recordCommunityUse(
  db: CommunityUseDb,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  userId: number,
  use: CommunityUse,
  now: Date = new Date(),
): Promise<void> {
  try {
    const refId = resolveUseRef(use);
    if (refId === null) {
      log.warn(
        { tenantId: ctx.tenantId, userId, event: use.event },
        "community use: evento o referencia inválidos, no se registra",
      );
      return;
    }

    const member = await loadUseContext(db, ctx, userId);
    if (!member) return;

    const { platform, appVersion } = member;
    await db
      .insert(schema.communityUsageDays)
      .values(
        tenantValues(ctx, {
          userId,
          localDate: todayInTz(member.timezone, now),
          event: use.event,
          refId,
          platform,
          useCount: 1,
          firstAt: now,
          lastAt: now,
          appVersion,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          useCount: sql`${schema.communityUsageDays.useCount} + 1`,
          lastAt: now,
          ...(appVersion === null ? {} : { appVersion }),
        },
      });
  } catch (err: unknown) {
    log.warn(
      {
        err: err instanceof Error ? err.message : String(err),
        tenantId: ctx.tenantId,
        userId,
        event: use.event,
      },
      "community use: no se pudo registrar el uso",
    );
  }
}
