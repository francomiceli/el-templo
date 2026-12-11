// Module: aura — aviso del lunes a quienes llegaron al Olimpo (fase 221, plan 12)
/**
 * D-19 y D-20: el lunes, quienes terminaron la semana entre los puestos 1 al 10 de
 * "Aura de la semana" (todas las sedes de su país) reciben un aviso. Propuesta 13:
 * lo reciben todos los que comparten un puesto del 1 al 10, aunque por un empate no
 * entren en las 10 filas de la tabla.
 *
 * NO ES UN JOB (CON-04): lo corre `runNotificationQueueTickForTenant`
 * (`jobs/notification-cron.ts`) como un paso más, antes de despachar. Un archivo
 * nuevo en `src/jobs/` dispararía el gate de crons.
 *
 * CUÁNDO (DP-15): solo el lunes, desde las 10:00 (incluida) hasta las 20:00
 * (excluida) de la hora de cada país. Pasado el tope esa semana se pierde a
 * propósito: un "terminaste la semana en el puesto 3" a las once de la noche, o el
 * martes, confunde más de lo que suma.
 *
 * ORDEN (DP-15): calcular, reclamar, encolar.
 *  1. Se calcula la lista con el MISMO código de la pantalla (`olimpoCountryEntries`).
 *     Si falla, el error sube, la semana no quedó reclamada y el próximo tick la
 *     reintenta.
 *  2. Se reclama la semana con un UPDATE que lleva la condición en el WHERE: si dos
 *     procesos corren a la vez, solo uno gana.
 *  3. Recién ahí se encola. Si algo falla mientras se encola, esa semana algunos se
 *     quedan sin aviso: a lo sumo una vez, nunca dos.
 *
 * PRIVACIDAD: los destinatarios salen de `olimpoCountryEntries`, la misma
 * intersección que arma la pantalla: nunca un oculto, un menor, alguien sin plan, del
 * equipo o de otro país. El texto recibe solo dos números.
 *
 * SOLO A QUIEN RESPONDIÓ EL POP-UP (revisión 221, WR-01): además, el aviso va solo a
 * quien ya respondió el pop-up de la comunidad (`community_consent_version` no nulo).
 * Ese dato solo lo escribe la app nueva, así que es prueba de que el alumno tiene
 * Ágora (un adulto de Argentina figura en el Olimpo aunque nunca haya respondido,
 * pero el aviso lleva a una pantalla que su app vieja no tiene). La condición vive
 * acá, al armar los destinatarios: la tabla que ve el alumno no cambia.
 *
 * DP-16: categoría `motivacion`. Quien la apagó no recibe el aviso ni lo ve en la
 * bandeja. Sin teléfono registrado queda solo en la bandeja.
 */
import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import type { Destination } from "../communications/destinations";
import { NotificationService } from "../notifications/service";
import {
  OLIMPO_NOTICE_COPY,
  type NotificationCategory,
} from "../notifications/types";
import {
  addDays,
  buildClassDateTime,
  dowInTz,
  todayInTz,
} from "../shared/date-utils";
import { readAffectedRows } from "../shared/affected-rows";
import { isModuleEnabled } from "../shared/module-flags";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { giftWeekRange } from "./gift-rules";
import { olimpoCountryEntries } from "./olimpo-service";
import { olimpoTopRanks } from "./olimpo-rank";
import { olimpoTable } from "./olimpo-tables";

type DbInstance = MySql2Database<typeof schema>;

/** Desde esta hora local (incluida) del lunes toca avisar. */
export const OLIMPO_NOTICE_LOCAL_TIME = "10:00";
/** Tope: pasada esta hora local esa semana no se avisa (nunca de noche, ni tras una caída del servidor). */
export const OLIMPO_NOTICE_LATEST_LOCAL_TIME = "20:00";
/** Reciben el aviso los puestos del 1 al 10, con todos los empatados. */
export const OLIMPO_NOTICE_MAX_RANK = 10;
/** Tipo de aviso en la bandeja (columna de 32 caracteres). */
export const OLIMPO_NOTICE_INBOX_KIND = "olimpo_semana";
/** A dónde lleva el aviso en la app nueva: Ágora, semana pasada, todas las sedes. */
export const OLIMPO_NOTICE_ROUTE = "/agora?semana=pasada&sedes=todas";
/** Prefijo de la clave de `tenant_settings` que marca la semana avisada. */
export const OLIMPO_NOTICE_SETTING_PREFIX = "olimpo.notified_week.";

/** DP-16: categoría `motivacion`. */
const OLIMPO_NOTICE_CATEGORY: NotificationCategory = "motivacion";

/** La app vieja abre Mi Templo y la nueva usa `OLIMPO_NOTICE_ROUTE`. */
const OLIMPO_NOTICE_DESTINATION: Destination = {
  type: "app_section",
  section: "mi_templo",
  whatsappText: null,
};

/**
 * Pura. `due` solo si en `tz` es lunes y la hora local está desde las 10:00
 * (incluida) hasta las 20:00 (excluida). `closedMonday` es el lunes de la semana
 * que terminó ("YYYY-MM-DD").
 */
export function olimpoNoticeDue(
  tz: string,
  now: Date,
): { due: boolean; closedMonday: string } {
  const today = todayInTz(tz, now);
  const closedMonday = addDays(giftWeekRange(today).start, -7);
  if (dowInTz(tz, now) !== 1) return { due: false, closedMonday };
  const from = buildClassDateTime(today, OLIMPO_NOTICE_LOCAL_TIME, tz);
  const until = buildClassDateTime(today, OLIMPO_NOTICE_LATEST_LOCAL_TIME, tz);
  const due =
    now.getTime() >= from.getTime() && now.getTime() < until.getTime();
  return { due, closedMonday };
}

/** Clave de `tenant_settings` con la semana ya avisada para un país y una zona. */
export function olimpoNoticeSettingKey(country: string, tz: string): string {
  return `${OLIMPO_NOTICE_SETTING_PREFIX}${country}.${tz}`;
}

/** `"2026-11-23"` → `20261123` (referencia numérica de la bandeja). */
export function olimpoNoticeRefId(monday: string): number {
  return Number(monday.replaceAll("-", ""));
}

/** Pares (país, zona) distintos de las sedes activas y presenciales del gimnasio. */
export async function branchCountryZones(
  db: DbInstance,
  ctx: TenantContext,
): Promise<Array<{ country: string; timezone: string }>> {
  const rows = await db
    .selectDistinct({
      country: schema.branches.country,
      timezone: schema.branches.timezone,
    })
    .from(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.isActive, true),
        eq(schema.branches.isVirtual, false),
      ),
    );
  return rows;
}

/** Semana ya avisada para esa clave, o `null` si nunca se avisó. */
async function readNotifiedWeek(
  db: DbInstance,
  ctx: TenantContext,
  settingKey: string,
): Promise<string | null> {
  const [row] = await db
    .select({ settingValue: schema.tenantSettings.settingValue })
    .from(schema.tenantSettings)
    .where(
      and(
        tenantWhere(schema.tenantSettings, ctx),
        eq(schema.tenantSettings.settingKey, settingKey),
      ),
    )
    .limit(1);
  return row ? row.settingValue : null;
}

/**
 * De estos alumnos, los que ya respondieron el pop-up de la comunidad (WR-01).
 * Una sola consulta para todos los destinatarios de la zona.
 */
async function usersWhoAnsweredPopup(
  db: DbInstance,
  ctx: TenantContext,
  userIds: readonly number[],
): Promise<Set<number>> {
  if (userIds.length === 0) return new Set();
  const rows = await db
    .select({ userId: schema.memberProfiles.userId })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        inArray(schema.memberProfiles.userId, [...userIds]),
        isNotNull(schema.memberProfiles.communityConsentVersion),
      ),
    );
  return new Set(rows.map((r) => r.userId));
}

/**
 * Reclama la semana para esta corrida. Dos sentencias: (1) asegura la fila de la
 * clave (sin cambiarle el valor si ya existe) y (2) un UPDATE con la condición en el
 * WHERE. mysql2 cuenta filas ENCONTRADAS, no cambiadas: por eso la condición
 * "todavía no vale esta semana" va dentro del WHERE y no se deduce del número.
 * Devuelve `true` solo si esta corrida ganó el reclamo.
 */
async function claimNoticeWeek(
  db: DbInstance,
  ctx: TenantContext,
  settingKey: string,
  closedMonday: string,
): Promise<boolean> {
  await db
    .insert(schema.tenantSettings)
    .values(tenantValues(ctx, { settingKey, settingValue: "" }))
    .onDuplicateKeyUpdate({ set: { settingKey } });
  const result = await db
    .update(schema.tenantSettings)
    .set({ settingValue: closedMonday })
    .where(
      and(
        tenantWhere(schema.tenantSettings, ctx),
        eq(schema.tenantSettings.settingKey, settingKey),
        ne(schema.tenantSettings.settingValue, closedMonday),
      ),
    );
  return readAffectedRows(result) === 1;
}

/**
 * El paso del tick: avisa a quienes terminaron la semana entre los 10 primeros
 * puestos de "Aura de la semana" de su país. `zones` cuenta los pares (país, zona)
 * que esta corrida reclamó, `queued` los avisos que quedaron en la cola.
 */
export async function runOlimpoWeeklyNotice(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<{ zones: number; queued: number }> {
  const result = { zones: 0, queued: 0 };
  if (!(await isModuleEnabled(ctx.tenantId, "templo-gamification", db))) {
    return result;
  }
  const table = olimpoTable("semana");
  if (!table) throw new Error("Falta la tabla semana del Olimpo");
  if (table.period !== "week") {
    throw new Error("El aviso del lunes usa una tabla semanal");
  }

  const notifications = new NotificationService(db, log);
  for (const { country, timezone } of await branchCountryZones(db, ctx)) {
    const { due, closedMonday } = olimpoNoticeDue(timezone, now);
    if (!due) continue;

    const settingKey = olimpoNoticeSettingKey(country, timezone);
    if ((await readNotifiedWeek(db, ctx, settingKey)) === closedMonday) {
      continue;
    }

    // 1. Calcular: la misma lista que arma la pantalla. Si lanza, la semana no
    //    quedó reclamada y el próximo tick lo reintenta.
    const { members, entries } = await olimpoCountryEntries(db, ctx, {
      country,
      timezone,
      table,
      period: "pasada",
      now,
    });
    const inZone = olimpoTopRanks(entries, OLIMPO_NOTICE_MAX_RANK).filter(
      (r) => members.get(r.userId)?.branchTimezone === timezone,
    );
    // WR-01: solo quien ya respondió el pop-up (tiene la app con Ágora). El
    // puesto de cada uno sigue siendo el de la lista completa.
    const answered = await usersWhoAnsweredPopup(
      db,
      ctx,
      inZone.map((r) => r.userId),
    );
    const recipients = inZone.filter((r) => answered.has(r.userId));

    // 2. Reclamar: a lo sumo una vez por país, zona y semana.
    if (!(await claimNoticeWeek(db, ctx, settingKey, closedMonday))) continue;
    result.zones += 1;

    // 3. Encolar. Un fallo de uno no frena a los demás.
    let queued = 0;
    for (const recipient of recipients) {
      try {
        const id = await notifications.queueAdHocNotification(
          {
            userId: recipient.userId,
            category: OLIMPO_NOTICE_CATEGORY,
            destination: OLIMPO_NOTICE_DESTINATION,
            routeOverride: OLIMPO_NOTICE_ROUTE,
            inboxKind: OLIMPO_NOTICE_INBOX_KIND,
            inboxRefId: olimpoNoticeRefId(closedMonday),
            ...OLIMPO_NOTICE_COPY.weekly({
              rank: recipient.rank,
              aura: recipient.aura,
            }),
          },
          ctx,
        );
        if (id !== -1) queued += 1;
      } catch (err: unknown) {
        log.error(
          {
            tenantId: ctx.tenantId,
            country,
            timezone,
            err: err instanceof Error ? err.message : "Unknown error",
          },
          "No se pudo encolar el aviso del Olimpo",
        );
      }
    }
    result.queued += queued;
    log.info(
      {
        tenantId: ctx.tenantId,
        country,
        timezone,
        closedMonday,
        recipients: recipients.length,
        queued,
      },
      "Olimpo weekly notice",
    );
  }
  return result;
}
