/**
 * Fase 228 (plan 05) — fijar y leer las claves `primer_mes.desde` / `primer_mes.activo` en los tests.
 *
 * `cleanAllTestData` NO limpia `tenant_settings`: fijar al empezar y restaurar en `afterAll`.
 * Todo sobre El Templo (`TENANT_TEMPLO`).
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { tenantSettings } from "../../src/db/schema";
import {
  PRIMER_MES_ACTIVO_KEY,
  PRIMER_MES_DESDE_KEY,
} from "../../src/modules/camino/rules";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "./second-tenant";

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

export interface PrimerMesRaw {
  desde: string | null;
  activo: string | null;
}

async function readKey(
  app: FastifyInstance,
  key: string,
): Promise<string | null> {
  const [row] = await app.db
    .select({ value: tenantSettings.settingValue })
    .from(tenantSettings)
    .where(
      and(tenantWhere(tenantSettings, CTX), eq(tenantSettings.settingKey, key)),
    )
    .limit(1);
  return row?.value ?? null;
}

async function setKey(
  app: FastifyInstance,
  key: string,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await app.db
      .delete(tenantSettings)
      .where(
        and(
          tenantWhere(tenantSettings, CTX),
          eq(tenantSettings.settingKey, key),
        ),
      );
    return;
  }
  await app.db
    .insert(tenantSettings)
    .values(tenantValues(CTX, { settingKey: key, settingValue: value }))
    .onDuplicateKeyUpdate({ set: { settingValue: value } });
}

/** Los valores crudos guardados; sin fila → null. */
export async function readPrimerMesConfig(
  app: FastifyInstance,
): Promise<PrimerMesRaw> {
  return {
    desde: await readKey(app, PRIMER_MES_DESDE_KEY),
    activo: await readKey(app, PRIMER_MES_ACTIVO_KEY),
  };
}

/** Fija las dos claves; `null` borra esa fila. */
export async function setPrimerMesConfig(
  app: FastifyInstance,
  value: PrimerMesRaw,
): Promise<void> {
  await setKey(app, PRIMER_MES_DESDE_KEY, value.desde);
  await setKey(app, PRIMER_MES_ACTIVO_KEY, value.activo);
}
