// Module: share — grupo de prueba de compartir, lado del admin (fase 227, plan 03, D-15 a D-17)
/**
 * Leer y guardar quiénes ven compartir (grupo de prueba) y el interruptor «abrir a todos».
 * Solo lo importa `admin-routes.ts`: no es un módulo liviano y ningún módulo liviano de
 * compartir debe importarlo.
 *
 * D-16 al encender: cuando `open` pasa de cerrado a abierto, la fecha de estreno de las
 * hazañas pasa a «hoy» (la zona más temprana de las sedes del gimnasio), así lo ganado antes de
 * abrir se ve en «Mis hazañas» pero no avisa. Apagar el interruptor no mueve la fecha.
 *
 * No importa `aura/olimpo-push`, `aura/olimpo-service`, `notifications/` ni `prompt-service`
 * (arrastran notificaciones y `sharp`): las zonas de las sedes salen de una consulta local.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { launchDateOf } from "../aura/olimpo-podium-rules";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { BadRequestError } from "../shared/errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  SHARE_TEST_GROUP_MAX,
  readShareAccess,
  writeShareAccess,
} from "./access";
import { setAchievementsLaunchDate } from "./achievement-launch";

type DbInstance = MySql2Database<typeof schema>;

const { users, branches } = schema;

export interface ShareAccessMember {
  id: number;
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
}

export interface ShareAccessView {
  open: boolean;
  members: ShareAccessMember[];
}

/** Alumnos (rol `member`) de este gimnasio entre `ids`. Un id ajeno o de staff no aparece. */
async function findMembers(
  db: DbInstance,
  ctx: TenantContext,
  ids: number[],
): Promise<ShareAccessMember[]> {
  if (ids.length === 0) return [];
  return db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      dni: users.dni,
    })
    .from(users)
    .where(
      and(
        tenantWhere(users, ctx),
        inArray(users.id, ids),
        eq(users.role, "member"),
      ),
    )
    .orderBy(asc(users.lastName), asc(users.firstName), asc(users.id));
}

export async function getShareAccessView(
  db: DbInstance,
  ctx: TenantContext,
): Promise<ShareAccessView> {
  const access = await readShareAccess(db, ctx);
  const members = await findMembers(db, ctx, access.testUserIds);
  return { open: access.open, members };
}

/**
 * Zonas horarias de las sedes activas y no virtuales del gimnasio. Misma regla que
 * `branchCountryZones` del Olimpo, copiada para no importar `olimpo-push`.
 */
async function activeBranchZones(
  db: DbInstance,
  ctx: TenantContext,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ timezone: branches.timezone })
    .from(branches)
    .where(
      and(
        tenantWhere(branches, ctx),
        eq(branches.isActive, true),
        eq(branches.isVirtual, false),
      ),
    );
  const timezones: string[] = [];
  for (const row of rows) {
    if (row.timezone) timezones.push(row.timezone);
  }
  return timezones;
}

export async function updateShareAccess(
  db: DbInstance,
  log: Pick<FastifyBaseLogger, "info">,
  ctx: TenantContext,
  input: { open?: boolean; userIds?: number[] },
  now: Date = new Date(),
): Promise<ShareAccessView> {
  // 1) Validar todo ANTES de escribir algo.
  let userIds: number[] | undefined;
  if (input.userIds !== undefined) {
    userIds = [...new Set(input.userIds)];
    if (userIds.length > SHARE_TEST_GROUP_MAX) {
      throw new BadRequestError("Son demasiados alumnos de prueba");
    }
    const found = await findMembers(db, ctx, userIds);
    if (found.length !== userIds.length) {
      throw new BadRequestError("Hay alumnos que no son de este gimnasio");
    }
  }

  // 2) Estado actual: el estreno solo se mueve al pasar de cerrado a abierto.
  const before = await readShareAccess(db, ctx);

  // 3) PRIMERO el estreno. Si esta escritura falla, la excepción corta antes de abrir: nunca
  // queda compartir abierto con el estreno viejo (haría saltar avisos de podios viejos). Si
  // falla la del acceso después, el estreno ya quedó en hoy y compartir sigue cerrado: es
  // inocuo, y reintentar vuelve a escribir hoy porque `before.open` sigue en false. Se elige
  // el orden y no una transacción porque ambas funciones reciben `db`, no un `tx`.
  if (input.open === true && !before.open) {
    const timezones = await activeBranchZones(db, ctx);
    const launchDate = launchDateOf(
      timezones.map((tz) => todayInTz(tz, now)),
      todayInTz(DEFAULT_TENANT_TIMEZONE, now),
    );
    await setAchievementsLaunchDate(db, ctx, launchDate);
    log.info(
      { tenantId: ctx.tenantId, launchDate },
      "Compartir abierto a todos: estreno de hazañas movido a hoy",
    );
  }

  // 4) DESPUÉS el acceso (solo lo que vino).
  await writeShareAccess(db, ctx, {
    open: input.open,
    testUserIds: userIds,
  });

  return getShareAccessView(db, ctx);
}
