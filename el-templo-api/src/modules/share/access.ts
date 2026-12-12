// Module: share — grupo de prueba de compartir (fase 227, plan 01, D-13 a D-17)
/**
 * Quién puede compartir mientras dura la prueba. Dos claves por gimnasio en
 * `tenant_settings`:
 *
 *   - `share.open_to_all`: "1" abre compartir a todos los alumnos del gimnasio.
 *   - `share.test_group`: lista JSON de ids de alumnos de prueba (hasta 200).
 *
 * CERRADO POR DEFECTO. Sin filas, con un valor raro o con JSON roto, nadie comparte:
 * solo el valor exacto "1" abre, y una lista que no se entiende es una lista vacía.
 * Un error de la base al leer NO se atrapa acá: se propaga, y quien llama lo trata como
 * «sin acceso». Nunca como abierto.
 *
 * LA INVITACIÓN ES PARA TODOS (D-14): la pieza `invite` y el pedido sin pieza quedan
 * exentos del grupo de prueba, por una sola regla (`isTestGroupExempt`).
 *
 * POR QUÉ `tenant_settings` Y NO UNA TABLA (D-17): es un mecanismo a medida de compartir,
 * temporal por naturaleza, sin historia ni columnas propias. No se generaliza a otras
 * funciones: las claves son `share.*` a propósito.
 *
 * Es un módulo liviano: importa solo drizzle, el schema y el tenant. No puede llegar a
 * notificaciones, comunicaciones ni al resto del módulo de compartir (gate
 * `share-achievement-imports.test.ts`).
 */
import { and, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";

type DbInstance = MySql2Database<typeof schema>;

export const SHARE_OPEN_SETTING_KEY = "share.open_to_all";
export const SHARE_TEST_GROUP_SETTING_KEY = "share.test_group";

/** Tope de alumnos de prueba por gimnasio. */
export const SHARE_TEST_GROUP_MAX = 200;

export interface ShareAccess {
  /** El gimnasio abrió compartir a todos. */
  open: boolean;
  /** Ids de los alumnos de prueba: únicos, de menor a mayor. */
  testUserIds: number[];
}

/** El acceso sin configuración: nadie comparte. */
export const CLOSED_SHARE_ACCESS: Readonly<ShareAccess> = Object.freeze({
  open: false,
  testUserIds: [],
});

/** Enteros seguros positivos, sin repetidos, de menor a mayor. Sin tope. */
function cleanUserIds(values: readonly unknown[]): number[] {
  const unique = new Set<number>();
  for (const value of values) {
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
      unique.add(value);
    }
  }
  return [...unique].sort((a, b) => a - b);
}

function parseTestGroup(raw: string): number[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return cleanUserIds(parsed).slice(0, SHARE_TEST_GROUP_MAX);
}

/** Puro. Cerrado por defecto: solo el valor exacto "1" de `share.open_to_all` abre. */
export function parseShareAccess(
  rows: ReadonlyArray<{ settingKey: string; settingValue: string }>,
): ShareAccess {
  let open = false;
  let testUserIds: number[] = [];
  for (const row of rows) {
    if (row.settingKey === SHARE_OPEN_SETTING_KEY) {
      open = row.settingValue === "1";
    } else if (row.settingKey === SHARE_TEST_GROUP_SETTING_KEY) {
      testUserIds = parseTestGroup(row.settingValue);
    }
  }
  return { open, testUserIds };
}

/** ¿Este alumno puede compartir? Gimnasio abierto a todos o alumno de prueba (D-13, D-15). */
export function isShareEnabledFor(
  access: ShareAccess,
  userId: number,
): boolean {
  return access.open || access.testUserIds.includes(userId);
}

/**
 * ¿Esta pieza queda fuera del grupo de prueba? `null` es el pedido sin pieza (el contexto
 * de compartir) y `invite` es la invitación a un amigo: las dos son para todos (D-14).
 */
export function isTestGroupExempt(kind: string | null): boolean {
  return kind === null || kind === "invite";
}

/**
 * El acceso del gimnasio de `ctx`, con UNA consulta. Un error de la base se propaga:
 * quien llama decide, y nunca se lo trata como abierto.
 */
export async function readShareAccess(
  db: DbInstance,
  ctx: TenantContext,
): Promise<ShareAccess> {
  const rows = await db
    .select({
      settingKey: schema.tenantSettings.settingKey,
      settingValue: schema.tenantSettings.settingValue,
    })
    .from(schema.tenantSettings)
    .where(
      and(
        tenantWhere(schema.tenantSettings, ctx),
        inArray(schema.tenantSettings.settingKey, [
          SHARE_OPEN_SETTING_KEY,
          SHARE_TEST_GROUP_SETTING_KEY,
        ]),
      ),
    );
  return parseShareAccess(rows);
}

async function upsertSetting(
  db: DbInstance,
  ctx: TenantContext,
  settingKey: string,
  settingValue: string,
): Promise<void> {
  await db
    .insert(schema.tenantSettings)
    .values(tenantValues(ctx, { settingKey, settingValue }))
    .onDuplicateKeyUpdate({ set: { settingValue } });
}

/**
 * Guarda las claves presentes en `input`. Sin `open` ni `testUserIds` no escribe nada.
 * Lanza `Error` si la lista trae más de `SHARE_TEST_GROUP_MAX` ids distintos.
 */
export async function writeShareAccess(
  db: DbInstance,
  ctx: TenantContext,
  input: { open?: boolean; testUserIds?: readonly number[] },
): Promise<void> {
  // Se valida todo antes de escribir, así un pedido inválido no deja nada a medias.
  let testGroupValue: string | null = null;
  if (input.testUserIds !== undefined) {
    const cleaned = cleanUserIds(input.testUserIds);
    if (cleaned.length > SHARE_TEST_GROUP_MAX) {
      throw new Error(
        `El grupo de prueba admite hasta ${SHARE_TEST_GROUP_MAX} alumnos`,
      );
    }
    testGroupValue = JSON.stringify(cleaned);
  }
  if (input.open !== undefined) {
    await upsertSetting(
      db,
      ctx,
      SHARE_OPEN_SETTING_KEY,
      input.open ? "1" : "0",
    );
  }
  if (testGroupValue !== null) {
    await upsertSetting(db, ctx, SHARE_TEST_GROUP_SETTING_KEY, testGroupValue);
  }
}
