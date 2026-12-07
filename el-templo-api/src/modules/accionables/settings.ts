/**
 * Accionables del profe (fase 222, plan 02): textos por gimnasio en `tenant_settings`.
 *
 * - Una clave por grupo: `accionables.text.<grupo>` (DP-9). El valor es el JSON de un
 *   `AccionableText` (contexto + 3 viñetas). El prefijo `accionables.%` está en la lista
 *   cerrada de `test/migrations/0190-0191-tenants.test.ts`.
 * - Sin fila = texto original (D-11, en código). "Volver al texto original" borra la fila.
 * - Lectura fail-closed: un JSON roto o que no pasa `normalizeAccionableText` se ignora,
 *   se usa el original y se avisa por log (mismo criterio que `aura/gift-settings.ts`).
 * - Escritura: se valida antes de guardar; un texto inválido da 400 sin tocar la base.
 * - `{gimnasio}` se reemplaza por `tenants.name` al servir (D-13, DP-10). Lo que se
 *   guarda es lo que escribió la persona, sin reemplazar.
 * - Sin caché: los textos se leen en cada pedido (DP-10).
 * - 2026-12-07: el título del bloque de los alumnos sin grupo ("Sin novedades") vive en
 *   `accionables.rest_title` como texto plano, con el mismo criterio (sin fila = original,
 *   inválido = original + log, "Volver al original" borra la fila).
 */
import { and, eq, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../db/schema";
import { tenants, tenantSettings } from "../../db/schema";
import { BadRequestError } from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  ACCIONABLE_GROUP_TITLES,
  DEFAULT_ACCIONABLE_TEXTS,
  DEFAULT_REST_TITLE,
  GYM_NAME_FALLBACK,
  REST_TITLE_MAX_LENGTH,
  normalizeAccionableText,
  normalizeRestTitle,
  resolveGymName,
} from "./texts";
import {
  ACCIONABLE_GROUP_KEYS,
  type AccionableGroupKey,
  type AccionableRestTitleItem,
  type AccionableText,
  type AccionableTextItem,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

export const ACCIONABLE_TEXT_SETTING_PREFIX = "accionables.text.";

export function accionableTextSettingKey(key: AccionableGroupKey): string {
  return `${ACCIONABLE_TEXT_SETTING_PREFIX}${key}`;
}

/** Título del bloque de los alumnos sin grupo. Valor: el texto plano, sin JSON. */
export const ACCIONABLE_REST_TITLE_SETTING_KEY = "accionables.rest_title";

async function upsertSetting(
  db: DbInstance,
  ctx: TenantContext,
  settingKey: string,
  settingValue: string,
): Promise<void> {
  await db
    .insert(tenantSettings)
    .values(tenantValues(ctx, { settingKey, settingValue }))
    .onDuplicateKeyUpdate({ set: { settingValue } });
}

async function deleteSetting(
  db: DbInstance,
  ctx: TenantContext,
  settingKey: string,
): Promise<void> {
  await db
    .delete(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, ctx),
        eq(tenantSettings.settingKey, settingKey),
      ),
    );
}

/** Nombre del gimnasio (`tenants.name`); sin fila o vacío → `GYM_NAME_FALLBACK`. */
export async function loadGymName(
  db: DbInstance,
  ctx: TenantContext,
): Promise<string> {
  // `tenants` es la raíz del modelo: se filtra por su PK, no tiene tenant_id.
  const [row] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);
  const name = row?.name?.trim();
  return name ? name : GYM_NAME_FALLBACK;
}

/** Parsea y valida el valor guardado; null si está roto o no cumple los límites. */
function parseStoredText(raw: string): AccionableText | null {
  try {
    return normalizeAccionableText(JSON.parse(raw) as unknown);
  } catch (err: unknown) {
    if (err instanceof SyntaxError) return null;
    throw err;
  }
}

/**
 * Textos vigentes de los 5 grupos, ya con el nombre del gimnasio puesto, y el título
 * del bloque sin grupo. Una consulta a `tenant_settings` (las 6 claves) y una a `tenants`.
 */
export async function loadAccionableTexts(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<{
  gymName: string;
  texts: Record<AccionableGroupKey, AccionableText>;
  isCustom: Record<AccionableGroupKey, boolean>;
  restTitle: AccionableRestTitleItem;
}> {
  const settingKeys = [
    ...ACCIONABLE_GROUP_KEYS.map(accionableTextSettingKey),
    ACCIONABLE_REST_TITLE_SETTING_KEY,
  ];
  const [rows, gymName] = await Promise.all([
    db
      .select({
        settingKey: tenantSettings.settingKey,
        settingValue: tenantSettings.settingValue,
      })
      .from(tenantSettings)
      .where(
        and(
          tenantWhere(tenantSettings, ctx),
          inArray(tenantSettings.settingKey, settingKeys),
        ),
      ),
    loadGymName(db, ctx),
  ]);
  const valueByKey = new Map(rows.map((r) => [r.settingKey, r.settingValue]));

  const texts = {} as Record<AccionableGroupKey, AccionableText>;
  const isCustom = {} as Record<AccionableGroupKey, boolean>;
  for (const key of ACCIONABLE_GROUP_KEYS) {
    const settingKey = accionableTextSettingKey(key);
    const raw = valueByKey.get(settingKey);
    let custom: AccionableText | null = null;
    if (raw !== undefined) {
      custom = parseStoredText(raw);
      if (custom === null) {
        log?.warn(
          { settingKey },
          "Texto de accionables inválido: se usa el original",
        );
      }
    }
    texts[key] = resolveGymName(
      custom ?? DEFAULT_ACCIONABLE_TEXTS[key],
      gymName,
    );
    isCustom[key] = custom !== null;
  }

  const rawRestTitle = valueByKey.get(ACCIONABLE_REST_TITLE_SETTING_KEY);
  let customRestTitle: string | null = null;
  if (rawRestTitle !== undefined) {
    customRestTitle = normalizeRestTitle(rawRestTitle);
    if (customRestTitle === null) {
      log?.warn(
        { settingKey: ACCIONABLE_REST_TITLE_SETTING_KEY },
        "Título del bloque sin grupo inválido: se usa el original",
      );
    }
  }
  const restTitle: AccionableRestTitleItem = {
    text: customRestTitle ?? DEFAULT_REST_TITLE,
    defaultText: DEFAULT_REST_TITLE,
    isCustom: customRestTitle !== null,
  };

  return { gymName, texts, isCustom, restTitle };
}

/** La pantalla de gerencia: los 5 grupos en el orden de D-02 y el título del bloque sin grupo. */
export async function listAccionableTextItems(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<{
  groups: AccionableTextItem[];
  restTitle: AccionableRestTitleItem;
}> {
  const { gymName, texts, isCustom, restTitle } = await loadAccionableTexts(
    db,
    ctx,
    log,
  );
  const groups = ACCIONABLE_GROUP_KEYS.map((key) => ({
    key,
    title: ACCIONABLE_GROUP_TITLES[key],
    text: texts[key],
    defaultText: resolveGymName(DEFAULT_ACCIONABLE_TEXTS[key], gymName),
    isCustom: isCustom[key],
  }));
  return { groups, restTitle };
}

/** Valida y guarda (upsert) el texto de un grupo. Inválido → 400 sin escribir. */
export async function saveAccionableText(
  db: DbInstance,
  ctx: TenantContext,
  key: AccionableGroupKey,
  input: unknown,
): Promise<void> {
  const text = normalizeAccionableText(input);
  if (text === null) {
    throw new BadRequestError(
      "Texto inválido: la línea de contexto y las tres viñetas son obligatorias y tienen un largo máximo",
    );
  }
  await upsertSetting(
    db,
    ctx,
    accionableTextSettingKey(key),
    JSON.stringify(text),
  );
}

/** "Volver al texto original": borra la fila del grupo. */
export async function resetAccionableText(
  db: DbInstance,
  ctx: TenantContext,
  key: AccionableGroupKey,
): Promise<void> {
  await deleteSetting(db, ctx, accionableTextSettingKey(key));
}

/** Valida y guarda el título del bloque sin grupo. Inválido → 400 sin escribir. */
export async function saveRestTitle(
  db: DbInstance,
  ctx: TenantContext,
  input: unknown,
): Promise<void> {
  const title = normalizeRestTitle(input);
  if (title === null) {
    throw new BadRequestError(
      `Título inválido: es obligatorio y tiene un largo máximo de ${REST_TITLE_MAX_LENGTH} caracteres`,
    );
  }
  await upsertSetting(db, ctx, ACCIONABLE_REST_TITLE_SETTING_KEY, title);
}

/** "Volver al original" del título del bloque sin grupo: borra la fila. */
export async function resetRestTitle(
  db: DbInstance,
  ctx: TenantContext,
): Promise<void> {
  await deleteSetting(db, ctx, ACCIONABLE_REST_TITLE_SETTING_KEY);
}
