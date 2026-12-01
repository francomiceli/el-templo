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
 * DP-16: categoría `motivacion`. Quien la apagó no recibe el aviso ni lo ve en la
 * bandeja. Sin teléfono registrado queda solo en la bandeja.
 */
import { and, eq, ne } from "drizzle-orm";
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
