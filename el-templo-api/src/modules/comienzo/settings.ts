// Module: comienzo — fecha de corte de El comienzo (fase 222.1, plan 03, DP-4)
//
// La fecha de corte vive en `tenant_settings` (`comienzo.desde`, "YYYY-MM-DD"). Quien empezó desde
// ese día ve El comienzo. Sin fila nadie la ve (fail-closed); un valor inválido se trata como sin
// fila y se avisa por log.

import { and, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../db/schema";
import { tenantSettings } from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { COMIENZO_DESDE_SETTING_KEY, parseComienzoDesde } from "./rules";

type DbInstance = MySql2Database<typeof schema>;

/** La fecha de corte del gimnasio; sin fila o con un valor inválido → null. */
export async function loadComienzoDesde(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<string | null> {
  const [row] = await db
    .select({ settingValue: tenantSettings.settingValue })
    .from(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, ctx),
        eq(tenantSettings.settingKey, COMIENZO_DESDE_SETTING_KEY),
      ),
    )
    .limit(1);
  if (!row) return null;
  const desde = parseComienzoDesde(row.settingValue);
  if (desde === null) {
    log?.warn(
      { key: COMIENZO_DESDE_SETTING_KEY },
      "comienzo.desde inválida: El comienzo queda apagado",
    );
  }
  return desde;
}
