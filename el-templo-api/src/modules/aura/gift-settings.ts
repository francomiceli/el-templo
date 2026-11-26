// Module: aura — ajustes del regalo del profe por gimnasio (fase 215, D-11; fase 218, D-11/D-12)
//
// DÓNDE VIVE
// ----------
// En `tenant_settings` (regla v6.1 "todo parámetro por gimnasio", mismo modelo
// que `referrals/invitation-settings.ts` y `communications/sales-number.ts`), y
// NO en `system_settings`: esa tabla es global, así que cambiar el valor desde
// un gimnasio cambiaría el de todos los demás. Reemplaza la recomendación del
// research.
//
// Dos ajustes, mismo patrón: el valor del regalo del profe (1 a 10) y el umbral
// del aviso al profe (1 a 50, fase 218).
//
// VALIDACIÓN
// ----------
// Corre en escritura (`setCoachGiftAmount` lanza `BadRequestError` sin tocar la
// base) y en lectura (`getCoachGiftAmount` descarta un valor roto y devuelve el
// default: fail-closed, un dato corrupto nunca infla ni anula el regalo).
// Las reglas de rango viven en `gift-rules.ts`.
//
// AISLAMIENTO
// -----------
// Toda lectura y escritura lleva `tenantWhere` / `tenantValues` (T-194-23).

import { and, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../db/schema";
import { tenantSettings } from "../../db/schema";
import { BadRequestError } from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  COACH_GIFT_AMOUNT,
  COACH_GIFT_WARN_AFTER,
  isValidCoachGiftAmount,
  isValidCoachGiftWarnAfter,
} from "./gift-rules";

type DbInstance = MySql2Database<typeof schema>;

/** Clave en `tenant_settings`. No re-declarar este literal en otro archivo. */
export const COACH_GIFT_SETTING_KEY = "aura.gift_coach_amount";

/** Clave del umbral del aviso al profe. No re-declarar este literal en otro archivo. */
export const COACH_GIFT_WARN_SETTING_KEY = "aura.gift_coach_warn_after";

/** Solo dígitos: `"2.5"`, `"abc"`, `"-1"` o `""` no son un entero válido. */
const INTEGER_TEXT = /^[0-9]{1,4}$/;

/**
 * Lee un ajuste entero del gimnasio de `ctx`. Sin fila o con un valor que no
 * pasa la validación devuelve `fallback` (fail-closed) y avisa por log.
 */
async function readIntegerSetting(
  db: DbInstance,
  ctx: TenantContext,
  spec: {
    key: string;
    isValid: (value: unknown) => value is number;
    fallback: number;
    invalidMessage: string;
  },
  log?: FastifyBaseLogger,
): Promise<number> {
  const [row] = await db
    .select({ settingValue: tenantSettings.settingValue })
    .from(tenantSettings)
    .where(
      and(
        tenantWhere(tenantSettings, ctx),
        eq(tenantSettings.settingKey, spec.key),
      ),
    )
    .limit(1);

  if (!row) return spec.fallback;

  const text = row.settingValue.trim();
  const parsed = INTEGER_TEXT.test(text) ? Number(text) : Number.NaN;
  if (!spec.isValid(parsed)) {
    log?.warn({ settingKey: spec.key }, spec.invalidMessage);
    return spec.fallback;
  }
  return parsed;
}

/**
 * Guarda (upsert por gimnasio y clave) un ajuste entero. Lanza
 * `BadRequestError` sin escribir si no pasa la validación.
 */
async function writeIntegerSetting(
  db: DbInstance,
  ctx: TenantContext,
  spec: {
    key: string;
    isValid: (value: unknown) => value is number;
    message: string;
  },
  value: number,
): Promise<number> {
  if (!spec.isValid(value)) {
    throw new BadRequestError(spec.message);
  }

  const text = String(value);
  await db
    .insert(tenantSettings)
    .values(
      tenantValues(ctx, {
        settingKey: spec.key,
        settingValue: text,
      }),
    )
    .onDuplicateKeyUpdate({ set: { settingValue: text } });

  return value;
}

/**
 * Valor vigente del regalo del profe en el gimnasio de `ctx`. Sin fila o con un
 * valor que no pasa la validación devuelve el default (`COACH_GIFT_AMOUNT`).
 */
export async function getCoachGiftAmount(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<number> {
  return readIntegerSetting(
    db,
    ctx,
    {
      key: COACH_GIFT_SETTING_KEY,
      isValid: isValidCoachGiftAmount,
      fallback: COACH_GIFT_AMOUNT.default,
      invalidMessage:
        "Valor del regalo del profe inválido en la base: se usa el default",
    },
    log,
  );
}

/**
 * Guarda (upsert por gimnasio y clave) el valor del regalo del profe. Lanza
 * `BadRequestError` sin escribir si no es un entero de 1 a 10. Devuelve el
 * valor guardado.
 */
export async function setCoachGiftAmount(
  db: DbInstance,
  ctx: TenantContext,
  amount: number,
): Promise<number> {
  return writeIntegerSetting(
    db,
    ctx,
    {
      key: COACH_GIFT_SETTING_KEY,
      isValid: isValidCoachGiftAmount,
      message: "Tiene que ser un número entero entre 1 y 10.",
    },
    amount,
  );
}

/**
 * Umbral vigente del aviso al profe (regalos por sesión, D-11/D-12 de la 218).
 * Sin fila o con un valor roto devuelve el default (`COACH_GIFT_WARN_AFTER`).
 */
export async function getCoachGiftWarnAfter(
  db: DbInstance,
  ctx: TenantContext,
  log?: FastifyBaseLogger,
): Promise<number> {
  return readIntegerSetting(
    db,
    ctx,
    {
      key: COACH_GIFT_WARN_SETTING_KEY,
      isValid: isValidCoachGiftWarnAfter,
      fallback: COACH_GIFT_WARN_AFTER.default,
      invalidMessage:
        "Umbral del aviso al profe inválido en la base: se usa el default",
    },
    log,
  );
}

/**
 * Guarda (upsert por gimnasio y clave) el umbral del aviso al profe. Lanza
 * `BadRequestError` sin escribir si no es un entero de 1 a 50. Devuelve el
 * valor guardado.
 */
export async function setCoachGiftWarnAfter(
  db: DbInstance,
  ctx: TenantContext,
  warnAfter: number,
): Promise<number> {
  return writeIntegerSetting(
    db,
    ctx,
    {
      key: COACH_GIFT_WARN_SETTING_KEY,
      isValid: isValidCoachGiftWarnAfter,
      message: "Tiene que ser un número entero entre 1 y 50.",
    },
    warnAfter,
  );
}
