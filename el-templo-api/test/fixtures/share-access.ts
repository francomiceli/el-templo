/**
 * Fase 227 (plan 02) — abrir, cerrar y restaurar el acceso a compartir en los tests.
 *
 * Compartir está CERRADO por defecto (D-13): sin las claves `share.open_to_all` / `share.test_group`
 * en `tenant_settings` nadie comparte, salvo la invitación (D-14). Y `cleanAllTestData` NO limpia
 * `tenant_settings`: lo que un test escribe se queda para el resto de los archivos del worker.
 * Por eso cada ayuda guarda el valor CRUDO que había y devuelve la función que lo restaura
 * (`afterAll`). Todo sobre El Templo (`TENANT_TEMPLO`) salvo que se pase otro contexto.
 *
 * El gimnasio 2 no necesita restauración: `limpiarSegundoGimnasio` borra sus `tenant_settings`.
 * Hay que abrirlo DESPUÉS de `seedSecondTenant` (la fila de `tenants` tiene que existir).
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { tenantSettings } from "../../src/db/schema";
import {
  SHARE_OPEN_SETTING_KEY,
  SHARE_TEST_GROUP_SETTING_KEY,
} from "../../src/modules/share/access";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "./second-tenant";

export interface ShareAccessRows {
  /** Valor crudo de `share.open_to_all`; null = sin fila. */
  open: string | null;
  /** Valor crudo de `share.test_group`; null = sin fila. */
  testGroup: string | null;
}

/** Los valores crudos guardados (sin validar). Sin fila → null. */
export async function readShareAccessRows(
  app: FastifyInstance,
  ctx: TenantContext = { tenantId: TENANT_TEMPLO },
): Promise<ShareAccessRows> {
  const rows = await app.db
    .select({
      key: tenantSettings.settingKey,
      value: tenantSettings.settingValue,
    })
    .from(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, ctx),
        inArray(tenantSettings.settingKey, [
          SHARE_OPEN_SETTING_KEY,
          SHARE_TEST_GROUP_SETTING_KEY,
        ]),
      ),
    );
  const valueOf = (key: string): string | null =>
    rows.find((row) => row.key === key)?.value ?? null;
  return {
    open: valueOf(SHARE_OPEN_SETTING_KEY),
    testGroup: valueOf(SHARE_TEST_GROUP_SETTING_KEY),
  };
}

async function setRow(
  app: FastifyInstance,
  ctx: TenantContext,
  key: string,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await app.db
      .delete(tenantSettings)
      .where(
        and(
          tenantWhere(tenantSettings, ctx),
          eq(tenantSettings.settingKey, key),
        ),
      );
    return;
  }
  await app.db
    .insert(tenantSettings)
    .values(tenantValues(ctx, { settingKey: key, settingValue: value }))
    .onDuplicateKeyUpdate({ set: { settingValue: value } });
}

/**
 * Escribe las filas tal cual. `undefined` no toca la clave; `null` borra la fila; un texto la
 * escribe sin validar (sirve para probar un JSON roto o un valor raro).
 */
export async function setShareAccessRows(
  app: FastifyInstance,
  ctx: TenantContext,
  rows: { open?: string | null; testGroup?: string | null },
): Promise<void> {
  if (rows.open !== undefined) {
    await setRow(app, ctx, SHARE_OPEN_SETTING_KEY, rows.open);
  }
  if (rows.testGroup !== undefined) {
    await setRow(app, ctx, SHARE_TEST_GROUP_SETTING_KEY, rows.testGroup);
  }
}

/** Devuelve las dos filas a lo que había guardado `saved`. */
async function restoreRows(
  app: FastifyInstance,
  ctx: TenantContext,
  saved: ShareAccessRows,
): Promise<void> {
  await setShareAccessRows(app, ctx, {
    open: saved.open,
    testGroup: saved.testGroup,
  });
}

/**
 * Abre compartir a todos (`share.open_to_all` = "1") y devuelve la función que restaura lo que
 * había. Se llama en el `beforeAll` y se restaura en el `afterAll`, antes de cerrar la app.
 */
export async function openShareAccess(
  app: FastifyInstance,
  ctx: TenantContext = { tenantId: TENANT_TEMPLO },
): Promise<() => Promise<void>> {
  const saved = await readShareAccessRows(app, ctx);
  await setShareAccessRows(app, ctx, { open: "1" });
  return () => restoreRows(app, ctx, saved);
}

/**
 * Cierra compartir (sin las dos filas, el estado de fábrica) y devuelve la función que restaura
 * lo que había.
 */
export async function closeShareAccess(
  app: FastifyInstance,
  ctx: TenantContext = { tenantId: TENANT_TEMPLO },
): Promise<() => Promise<void>> {
  const saved = await readShareAccessRows(app, ctx);
  await setShareAccessRows(app, ctx, { open: null, testGroup: null });
  return () => restoreRows(app, ctx, saved);
}
