/**
 * Fase 222.1 (plan 03) — fijar y devolver la fecha de corte `comienzo.desde` en los tests.
 *
 * La migración 0377 siembra `comienzo.desde` en cada base de test y `cleanAllTestData` NO limpia
 * `tenant_settings`: un test que la cambia la guarda al empezar (`readComienzoDesde`) y la devuelve
 * a su valor original en `afterAll` (`setComienzoDesde`). Todo sobre El Templo (`TENANT_TEMPLO`).
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { tenantSettings } from "../../src/db/schema";
import { COMIENZO_DESDE_SETTING_KEY } from "../../src/modules/comienzo/rules";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "./second-tenant";

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

/** El valor guardado de `comienzo.desde` (tal cual, sin validar); sin fila → null. */
export async function readComienzoDesde(
  app: FastifyInstance,
): Promise<string | null> {
  const [row] = await app.db
    .select({ value: tenantSettings.settingValue })
    .from(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, CTX),
        eq(tenantSettings.settingKey, COMIENZO_DESDE_SETTING_KEY),
      ),
    )
    .limit(1);
  return row?.value ?? null;
}

/** Fija `comienzo.desde`; `null` borra la fila (sin la clave nadie tiene El comienzo). */
export async function setComienzoDesde(
  app: FastifyInstance,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await app.db
      .delete(tenantSettings)
      .where(
        and(
          tenantWhere(tenantSettings, CTX),
          eq(tenantSettings.settingKey, COMIENZO_DESDE_SETTING_KEY),
        ),
      );
    return;
  }
  await app.db
    .insert(tenantSettings)
    .values(
      tenantValues(CTX, {
        settingKey: COMIENZO_DESDE_SETTING_KEY,
        settingValue: value,
      }),
    )
    .onDuplicateKeyUpdate({ set: { settingValue: value } });
}
