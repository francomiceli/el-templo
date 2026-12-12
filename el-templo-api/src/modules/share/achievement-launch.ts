// Module: share — fecha de estreno de las hazañas del gimnasio (fase 226, plan 03, D-21)
/**
 * La fecha en que el gimnasio empezó a tener «Mis hazañas» (`achievements.launch_date`
 * en `tenant_settings`, "YYYY-MM-DD", día local). Decide qué hazañas son «nuevas»
 * (las que se ganan después del estreno) y qué períodos del Olimpo se guardan.
 *
 * DOS ESCRITORES: el paso del tick de `aura/olimpo-podiums.ts` (`ensureAchievementsLaunchDate`,
 * solo si falta) y el admin el día que abre compartir a todos (`setAchievementsLaunchDate`,
 * fase 227 D-16: PISA, para que lo ganado antes de abrir no avise). La ruta y el aviso solo LEEN
 * (`readAchievementsLaunchDate`); nadie escribe esta fecha dentro de un GET.
 *
 * Es un módulo liviano: importa solo el schema, el tenant y tipos. Lo importan el
 * módulo `share` y el cierre de podios; no puede llegar a notificaciones ni a
 * comunicaciones (gate `share-achievement-imports.test.ts`).
 */
import { and, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";

type DbInstance = MySql2Database<typeof schema>;

export const ACHIEVEMENTS_LAUNCH_SETTING_KEY = "achievements.launch_date";

/** ¿Es una fecha "YYYY-MM-DD" que existe en el calendario? (2026-02-30 no). */
function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * La fecha de estreno del gimnasio, o `null` si todavía no hay fila o el valor no es
 * una fecha real. SOLO lee.
 */
export async function readAchievementsLaunchDate(
  db: DbInstance,
  ctx: TenantContext,
): Promise<string | null> {
  const [row] = await db
    .select({ settingValue: schema.tenantSettings.settingValue })
    .from(schema.tenantSettings)
    .where(
      and(
        tenantWhere(schema.tenantSettings, ctx),
        eq(schema.tenantSettings.settingKey, ACHIEVEMENTS_LAUNCH_SETTING_KEY),
      ),
    )
    .limit(1);
  if (!row) return null;
  return isRealIsoDate(row.settingValue) ? row.settingValue : null;
}

/**
 * Fija la fecha de estreno si todavía no existe y devuelve la vigente. Si ya había
 * una, NO la pisa (el `onDuplicateKeyUpdate` reasigna la propia clave, que no
 * cambia nada). Solo lo llama el paso del tick.
 */
export async function ensureAchievementsLaunchDate(
  db: DbInstance,
  ctx: TenantContext,
  candidate: string,
): Promise<string | null> {
  await db
    .insert(schema.tenantSettings)
    .values(
      tenantValues(ctx, {
        settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
        settingValue: candidate,
      }),
    )
    .onDuplicateKeyUpdate({
      set: { settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY },
    });
  return readAchievementsLaunchDate(db, ctx);
}

/**
 * Fija la fecha de estreno aunque ya existiera una (la PISA) y devuelve la vigente. Lo usa el
 * admin el día que abre compartir a todos (fase 227, D-16): desde esa fecha todo lo nuevo avisa y
 * lo ganado antes se ve en «Mis hazañas» sin avisar. Lanza `Error` si `date` no es un día real.
 */
export async function setAchievementsLaunchDate(
  db: DbInstance,
  ctx: TenantContext,
  date: string,
): Promise<string | null> {
  if (!isRealIsoDate(date)) throw new Error("Fecha de estreno inválida");
  await db
    .insert(schema.tenantSettings)
    .values(
      tenantValues(ctx, {
        settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
        settingValue: date,
      }),
    )
    .onDuplicateKeyUpdate({ set: { settingValue: date } });
  return readAchievementsLaunchDate(db, ctx);
}
