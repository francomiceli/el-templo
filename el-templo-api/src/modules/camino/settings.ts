// Module: camino — encendido del camino nuevo "Tu primer mes" (fase 228, plan 05, T-05, T-06)
//
// Dos claves de `tenant_settings` por gimnasio: `primer_mes.desde` (fecha de corte "YYYY-MM-DD") y
// `primer_mes.activo` ("1" enciende). Falta una o es inválida → apagado (falla cerrado) y se avisa
// por log: nadie nuevo entra al camino nuevo.

import { and, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../db/schema";
import { tenantSettings } from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  PRIMER_MES_ACTIVO_KEY,
  PRIMER_MES_DESDE_KEY,
  parsePrimerMesActivo,
  parsePrimerMesDesde,
  type PrimerMesConfig,
} from "./rules";

type DbInstance = MySql2Database<typeof schema>;

/** La configuración del gimnasio; cualquier clave ausente o inválida → apagado. */
export async function loadPrimerMesConfig(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<PrimerMesConfig> {
  const rows = await db
    .select({
      key: tenantSettings.settingKey,
      value: tenantSettings.settingValue,
    })
    .from(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, ctx),
        inArray(tenantSettings.settingKey, [
          PRIMER_MES_DESDE_KEY,
          PRIMER_MES_ACTIVO_KEY,
        ]),
      ),
    );
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const rawDesde = byKey.get(PRIMER_MES_DESDE_KEY);
  const rawActivo = byKey.get(PRIMER_MES_ACTIVO_KEY);
  const desde = parsePrimerMesDesde(rawDesde);
  const activo = parsePrimerMesActivo(rawActivo);

  if (rawDesde === undefined) {
    log?.warn(
      { key: PRIMER_MES_DESDE_KEY },
      "primer_mes.desde ausente: el camino nuevo queda apagado",
    );
  } else if (desde === null) {
    log?.warn(
      { key: PRIMER_MES_DESDE_KEY },
      "primer_mes.desde inválida: el camino nuevo queda apagado",
    );
  }
  if (rawActivo === undefined) {
    log?.warn(
      { key: PRIMER_MES_ACTIVO_KEY },
      "primer_mes.activo ausente: el camino nuevo queda apagado",
    );
  } else if (!activo && rawActivo.trim() !== "0") {
    log?.warn(
      { key: PRIMER_MES_ACTIVO_KEY },
      "primer_mes.activo inválida: el camino nuevo queda apagado",
    );
  }
  return { desde, activo };
}
