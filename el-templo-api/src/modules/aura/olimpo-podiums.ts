// Module: aura — cierre de los podios del Olimpo (fase 226, plan 03, D-07, D-08, D-21)
/**
 * Al cerrar cada semana y cada mes, guarda en `olimpo_podiums` a los 3 primeros de
 * cada sede por Aura SUMADA (el Aura recibida de regalos no cuenta). Con eso «La
 * Olímpica» y los podios de «Mis hazañas» tienen de dónde leer.
 *
 * NO ES UN JOB (CON-04): lo corre `runNotificationQueueTickForTenant`
 * (`jobs/notification-cron.ts`) como un paso más, justo después del aviso del lunes.
 * Un archivo nuevo en `src/jobs/` dispararía el gate de crons. Por eso esta función
 * la importa SOLO el cron (y su test): la lectura de podios que necesita el módulo
 * `share` vive aparte, en `olimpo-podium-store.ts`, para no cerrar un ciclo de
 * importaciones (`share` → este archivo → `olimpo-push` → notificaciones →
 * comunicaciones → `prompt-service` → `share`).
 *
 * MISMO CÁLCULO QUE LA PANTALLA: la lista sale de `olimpoCountryEntries` con el
 * período `pasada` y los puestos de `olimpoTopRanks` (vía `buildPodiumRows`). No hay
 * una consulta copiada: si la pantalla cambia, el podio cambia con ella. La sede del
 * podio es la del alumno al cierre del período.
 *
 * ORDEN: guardar y RECIÉN DESPUÉS marcar. El aviso del lunes prefiere perder a
 * repetir (reclama antes de encolar, porque un aviso repetido molesta); este paso
 * prefiere repetir a perder (guarda antes de marcar, porque un podio perdido no se
 * recupera). Si falla entre guardar y marcar, el próximo tick repite el guardado:
 * el UNIQUE de la tabla y el `onDuplicateKeyUpdate` hacen que no duplique. La marca
 * (`tenant_settings`, una por tipo, país y zona) solo avanza, nunca retrocede.
 *
 * FECHA DE ESTRENO (D-21): este paso es el ÚNICO escritor de la fecha de estreno de
 * las hazañas (`ensureAchievementsLaunchDate`), y lo hace ANTES del corte por
 * gamificación apagada, para que el estreno quede fijado aunque el módulo se prenda
 * después. Se guarda todo período que cierra DESPUÉS del estreno (D-08): el período
 * en curso el día del estreno cuenta; los que ya habían cerrado, nunca.
 *
 * SUPUESTO ACEPTADO: si el servidor estuviera caído un período entero, ese podio se
 * pierde (al volver solo se cierra el último período cerrado, no los anteriores).
 *
 * DEPENDENCIAS PEREZOSAS: `defaultPodiumCloseDeps()` arma el objeto al llamarlo y
 * cada propiedad es una flecha que invoca la función importada en el momento. Un
 * objeto armado a nivel de módulo capturaría las referencias al cargar; con un ciclo
 * de importaciones quedarían en `undefined` y los podios sin guardar, sin error.
 */
import { and, eq, lt, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { ensureAchievementsLaunchDate } from "../share/achievement-launch";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { isModuleEnabled } from "../shared/module-flags";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  PODIUM_TABLE_KEY,
  buildPodiumRows,
  isPeriodSavable,
  launchDateOf,
  needsClose,
  podiumMarkKey,
  type PodiumRow,
} from "./olimpo-podium-rules";
import { PODIUM_KINDS, type PodiumKind } from "./olimpo-podium-store";
import { olimpoPeriodWindow } from "./olimpo-period";
import { branchCountryZones } from "./olimpo-push";
import { olimpoCountryEntries } from "./olimpo-service";
import { olimpoTable } from "./olimpo-tables";

type DbInstance = MySql2Database<typeof schema>;

/** Pedido de la lista del Olimpo de un país para el período cerrado de un tipo. */
export interface PodiumEntriesInput {
  country: string;
  timezone: string;
  kind: PodiumKind;
  period: "pasada";
  now: Date;
}

/** Lo que el cierre necesita de la lista del país (un subconjunto de la de la pantalla). */
export interface PodiumEntriesResult {
  members: ReadonlyMap<number, { branchTimezone: string }>;
  entries: ReadonlyArray<{
    userId: number;
    branchId: number | null;
    aura: number;
    lastAt: number;
    lastId: number;
  }>;
}

export interface PodiumInsertInput {
  kind: PodiumKind;
  timezone: string;
  periodStart: string;
  rows: PodiumRow[];
}

export interface PodiumCloseDeps {
  zones(
    db: DbInstance,
    ctx: TenantContext,
  ): Promise<Array<{ country: string; timezone: string }>>;
  ensureLaunch(
    db: DbInstance,
    ctx: TenantContext,
    candidate: string,
  ): Promise<string | null>;
  moduleEnabled(db: DbInstance, ctx: TenantContext): Promise<boolean>;
  readMark(
    db: DbInstance,
    ctx: TenantContext,
    key: string,
  ): Promise<string | null>;
  countryEntries(
    db: DbInstance,
    ctx: TenantContext,
    input: PodiumEntriesInput,
  ): Promise<PodiumEntriesResult>;
  insertRows(
    db: DbInstance,
    ctx: TenantContext,
    input: PodiumInsertInput,
  ): Promise<void>;
  advanceMark(
    db: DbInstance,
    ctx: TenantContext,
    key: string,
    periodStart: string,
  ): Promise<void>;
}

/**
 * Las dependencias reales. PEREZOSAS: el objeto se arma en cada llamada y cada
 * propiedad es una flecha (nunca `zones: branchCountryZones`).
 */
export function defaultPodiumCloseDeps(): PodiumCloseDeps {
  return {
    zones: (db, ctx) => branchCountryZones(db, ctx),
    ensureLaunch: (db, ctx, candidate) =>
      ensureAchievementsLaunchDate(db, ctx, candidate),
    moduleEnabled: (db, ctx) =>
      isModuleEnabled(ctx.tenantId, "templo-gamification", db),
    readMark: async (db, ctx, key) => {
      const [row] = await db
        .select({ settingValue: schema.tenantSettings.settingValue })
        .from(schema.tenantSettings)
        .where(
          and(
            tenantWhere(schema.tenantSettings, ctx),
            eq(schema.tenantSettings.settingKey, key),
          ),
        )
        .limit(1);
      return row ? row.settingValue : null;
    },
    countryEntries: async (db, ctx, input) => {
      const table = olimpoTable(PODIUM_TABLE_KEY[input.kind]);
      if (!table) {
        throw new Error(`Falta la tabla ${PODIUM_TABLE_KEY[input.kind]}`);
      }
      const { members, entries } = await olimpoCountryEntries(db, ctx, {
        country: input.country,
        timezone: input.timezone,
        table,
        period: input.period,
        now: input.now,
      });
      return { members, entries };
    },
    insertRows: async (db, ctx, input) => {
      if (input.rows.length === 0) return;
      await db
        .insert(schema.olimpoPodiums)
        .values(
          input.rows.map((row) =>
            tenantValues(ctx, {
              userId: row.userId,
              periodKind: input.kind,
              periodStart: input.periodStart,
              branchId: row.branchId,
              podiumPlace: row.place,
              aura: row.aura,
            }),
          ),
        )
        // Repetir el cierre no duplica ni pisa: queda la fila ya guardada.
        .onDuplicateKeyUpdate({
          set: { userId: sql`${schema.olimpoPodiums.userId}` },
        });
    },
    advanceMark: async (db, ctx, key, periodStart) => {
      // Dos sentencias, como `claimNoticeWeek`: (1) asegurar la fila (sin cambiarle
      // el valor si existe) y (2) un UPDATE con la condición en el WHERE (mysql2
      // cuenta filas encontradas, no cambiadas). La marca solo avanza.
      await db
        .insert(schema.tenantSettings)
        .values(tenantValues(ctx, { settingKey: key, settingValue: "" }))
        .onDuplicateKeyUpdate({ set: { settingKey: key } });
      await db
        .update(schema.tenantSettings)
        .set({ settingValue: periodStart })
        .where(
          and(
            tenantWhere(schema.tenantSettings, ctx),
            eq(schema.tenantSettings.settingKey, key),
            lt(schema.tenantSettings.settingValue, periodStart),
          ),
        );
    },
  };
}

/**
 * El paso del tick. Devuelve cuántos períodos cerró en esta corrida (guardados y
 * marcados) y cuántas filas de podio llevó.
 *
 * Un error en una zona o en un tipo de período se registra y sigue con el siguiente;
 * nunca se marca un período cuyo guardado falló.
 */
export async function runOlimpoPodiumClose(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date = new Date(),
  deps: PodiumCloseDeps = defaultPodiumCloseDeps(),
): Promise<{ periods: number; rows: number }> {
  const result = { periods: 0, rows: 0 };

  // 1 y 2. Zonas y fecha de estreno: ANTES del corte por módulo (D-21).
  const zones = await deps.zones(db, ctx);
  const launch = await deps.ensureLaunch(
    db,
    ctx,
    launchDateOf(
      zones.map((z) => todayInTz(z.timezone, now)),
      todayInTz(DEFAULT_TENANT_TIMEZONE, now),
    ),
  );

  // 3. Gamificación apagada: nada que guardar.
  if (!(await deps.moduleEnabled(db, ctx))) return result;
  if (launch === null) {
    log.warn(
      { tenantId: ctx.tenantId },
      "Olimpo podium close: sin fecha de estreno válida, no se guarda nada",
    );
    return result;
  }

  // 4. Cada zona y cada tipo de período.
  for (const { country, timezone } of zones) {
    for (const kind of PODIUM_KINDS) {
      try {
        const closed = olimpoPeriodWindow(kind, timezone, now, "pasada");
        if (!isPeriodSavable(closed.end, launch)) continue;

        const markKey = podiumMarkKey(kind, country, timezone);
        if (!needsClose(await deps.readMark(db, ctx, markKey), closed.start)) {
          continue;
        }

        // La misma lista que arma la pantalla del Olimpo, del período cerrado.
        const { members, entries } = await deps.countryEntries(db, ctx, {
          country,
          timezone,
          kind,
          period: "pasada",
          now,
        });
        const rows = buildPodiumRows(entries, members, timezone);

        // GUARDAR primero (idempotente) y MARCAR después. Si el guardado lanza, la
        // marca no avanza y el próximo tick repite.
        await deps.insertRows(db, ctx, {
          kind,
          timezone,
          periodStart: closed.start,
          rows,
        });
        await deps.advanceMark(db, ctx, markKey, closed.start);

        result.periods += 1;
        result.rows += rows.length;
      } catch (err: unknown) {
        log.error(
          {
            tenantId: ctx.tenantId,
            country,
            timezone,
            kind,
            err: err instanceof Error ? err.message : "Unknown error",
          },
          "Olimpo podium close failed for period",
        );
      }
    }
  }
  return result;
}
