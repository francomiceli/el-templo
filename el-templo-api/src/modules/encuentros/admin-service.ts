// Module: encuentros — servicio del admin: alta y lectura (fase 219, plan 04)
//
// Gerencia crea un encuentro con 1 a 6 fechas elegidas a mano (D-29): un grupo
// (`encuentro_grupos`) y una fila de `encuentros` por fecha. Un encuentro puede
// ser "Asisto" (el alumno toca y listo) o reservable (atado a un horario de
// Reservas). Acá también viven las lecturas del calendario del admin.
//
// Decisiones que implementa:
// - D-03: el lugar es una sede del gimnasio O un texto escrito; un texto no crea sedes.
// - D-05: en modo "Asisto" un domingo es una fecha válida.
// - D-11: las sedes convocadas tienen que ser del gimnasio; sin sedes, 400.
// - D-16 / D-27: Aura por anotarse de 0 a 5 (el admin siempre lo manda).
// - D-18 / D-28: un reservable toma hora y lugar del horario, sin cupo propio y
//   con Aura 0; cada fecha cae el día de la semana del horario.
// - D-19 / DP-34: el admin_sede solo ve los encuentros que convocan alguna de
//   sus sedes.
// - DP-39: una portada con foto solo se acepta si es del R2 propio.
// - DP-45 / DP-46: los números de un reservable salen de Reservas, en una consulta
//   agrupada, y el detalle trae el día de la semana del horario.
// - D-08 / D-15: no toca actividades especiales, pases ni asistencia.

import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { assertBranchesBelongToTenant } from "../communications/branch-scope";
import { resolveEffectiveCapacity } from "../scheduling/capacity";
import { enforcedBranchIds } from "../shared/branch-access";
import type { CountryScope } from "../shared/country-scope";
import { addDays, todayInTz } from "../shared/date-utils";
import { BadRequestError, NotFoundError } from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { getR2PublicBase } from "../shared/video-url";
import {
  activeDatesByGroup,
  activeGroupSize,
  branchInfo,
  liveCountsByEncuentro,
  loadEncuentroWithGroup,
  reservableSlotCounts,
  resolveEncuentroTimezone,
  slotKey,
  type BranchInfo,
  type GroupDate,
  type LiveCounts,
  type SlotCounts,
} from "./queries";
import {
  ADMIN_RANGE_MAX_DAYS,
  AURA_MAX,
  AURA_MIN,
  CAPACITY_MAX,
  COVER_KEYS,
  isOwnCoverUrl,
  placeLabel,
  startInstant,
  validateEncuentroDates,
  validateTimes,
  type CoverKey,
} from "./rules";
import type {
  AdminEncuentroDetail,
  AdminEncuentroSummary,
  AdminScheduleOption,
  CreateEncuentroBody,
} from "./schemas";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_COVER_KEY: CoverKey = "luces";

export interface EncuentroRowWithGroup {
  encuentro: EncuentroRow;
  group: EncuentroGrupoRow;
}

/** `YYYY-MM-DD` que existe de verdad en el calendario (no "2026-02-31"). */
export function isRealDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/** Texto recortado; vacío pasa a `null`. */
function cleanOptional(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** `true` si la fecha convoca (o tiene de lugar) alguna de las sedes permitidas. */
export function touchesBranches(
  row: { scopeBranchIds: number[]; branchId: number | null },
  allowed: readonly number[] | null,
): boolean {
  if (allowed === null) return true;
  if (row.branchId !== null && allowed.includes(row.branchId)) return true;
  return row.scopeBranchIds.some((id) => allowed.includes(id));
}

interface ScheduleRow {
  id: number;
  branchId: number;
  dayOfWeek: number;
  startTime: string;
}

export class EncuentrosAdminService {
  constructor(private readonly fastify: FastifyInstance) {}

  private get db() {
    return this.fastify.db;
  }

  // ── Alta ──

  /**
   * Crea el grupo y una fecha por cada día elegido. Todo o nada: ante cualquier
   * 400 no se guarda nada.
   */
  async createGroup(
    ctx: TenantContext,
    userId: number,
    body: CreateEncuentroBody,
    now: Date = new Date(),
  ): Promise<{ groupId: number; encuentroIds: number[] }> {
    const title = body.title.trim();
    if (title.length < 1 || title.length > 80) {
      throw new BadRequestError("Escribí el título (hasta 80 letras).");
    }
    const description = body.description.trim();
    if (description.length < 1 || description.length > 600) {
      throw new BadRequestError("Escribí la descripción (hasta 600 letras).");
    }
    const whatToBring = cleanOptional(body.whatToBring);
    if (whatToBring !== null && whatToBring.length > 200) {
      throw new BadRequestError("Lo que hay que llevar es demasiado largo.");
    }
    if (
      !Number.isInteger(body.auraAmount) ||
      body.auraAmount < AURA_MIN ||
      body.auraAmount > AURA_MAX
    ) {
      throw new BadRequestError("El Aura por anotarse va de 0 a 5.");
    }

    // D-11: sedes convocadas, todas del gimnasio.
    const scopeBranchIds = [...new Set(body.scopeBranchIds)].sort(
      (a, b) => a - b,
    );
    if (scopeBranchIds.length === 0) {
      throw new BadRequestError("Elegí al menos una sede.");
    }
    await assertBranchesBelongToTenant(this.db, ctx, scopeBranchIds);

    const mode = body.mode;
    let startTime = body.startTime;
    let arrivalTime = cleanOptional(body.arrivalTime);
    let placeBranchId: number | null = null;
    let placeName: string | null = null;
    let placeAddress: string | null = null;
    let capacity: number | null = null;
    let auraAmount = body.auraAmount;
    let scheduleId: number | null = null;
    let scheduleDayOfWeek: number | null = null;

    if (mode === "reservable") {
      // D-28: hora y lugar son los del horario; sin cupo propio ni Aura.
      if (body.scheduleId === undefined || body.scheduleId === null) {
        throw new BadRequestError("Elegí el horario de Reservas.");
      }
      const schedule = await this.loadReservableSchedule(ctx, body.scheduleId);
      if (!schedule) {
        throw new BadRequestError("Ese horario no está disponible.");
      }
      scheduleId = schedule.id;
      scheduleDayOfWeek = schedule.dayOfWeek;
      startTime = schedule.startTime;
      placeBranchId = schedule.branchId;
      arrivalTime = null;
      capacity = null;
      auraAmount = 0;
    } else {
      if (body.capacity !== undefined && body.capacity !== null) {
        if (
          !Number.isInteger(body.capacity) ||
          body.capacity < 1 ||
          body.capacity > CAPACITY_MAX
        ) {
          throw new BadRequestError("El cupo tiene que ser de al menos 1.");
        }
        capacity = body.capacity;
      }
      // D-03: una sede del gimnasio O un texto escrito.
      if (body.placeBranchId !== undefined && body.placeBranchId !== null) {
        await assertBranchesBelongToTenant(this.db, ctx, [body.placeBranchId]);
        placeBranchId = body.placeBranchId;
      } else {
        placeName = cleanOptional(body.placeName);
        if (placeName === null) throw new BadRequestError("Escribí el lugar.");
        if (placeName.length > 80) {
          throw new BadRequestError("El lugar es demasiado largo.");
        }
        placeAddress = cleanOptional(body.placeAddress);
        if (placeAddress !== null && placeAddress.length > 120) {
          throw new BadRequestError("La dirección es demasiado larga.");
        }
      }
    }

    const timesError = validateTimes(startTime, arrivalTime);
    if (timesError) throw new BadRequestError(timesError);

    // DP-4: zona de la sede del lugar o de la primera convocada.
    const info = await branchInfo(
      this.db,
      ctx,
      placeBranchId === null
        ? scopeBranchIds
        : [placeBranchId, ...scopeBranchIds],
    );
    const timezone = resolveEncuentroTimezone(
      placeBranchId,
      scopeBranchIds,
      info,
    );

    const dates = [...body.dates];
    if (dates.some((d) => !isRealDate(d))) {
      throw new BadRequestError("Hay una fecha que no existe.");
    }
    const datesError = validateEncuentroDates({
      dates,
      today: todayInTz(timezone, now),
      mode,
      scheduleDayOfWeek,
    });
    if (datesError) throw new BadRequestError(datesError);
    if (dates.some((d) => startInstant(d, startTime, timezone) <= now)) {
      throw new BadRequestError("La fecha y hora ya pasaron.");
    }
    dates.sort();

    // Portada (DP-39).
    let coverKey: string | null = null;
    let coverUrl: string | null = null;
    if (body.coverKind === "dibujo") {
      const key = cleanOptional(body.coverKey) ?? DEFAULT_COVER_KEY;
      if (!(COVER_KEYS as readonly string[]).includes(key)) {
        throw new BadRequestError("Ese dibujo de portada no existe.");
      }
      coverKey = key;
    } else {
      const url = cleanOptional(body.coverUrl);
      if (url === null || !isOwnCoverUrl(url, getR2PublicBase())) {
        throw new BadRequestError("La foto tiene que subirse desde el editor.");
      }
      coverUrl = url;
    }

    return this.db.transaction(async (tx) => {
      const [groupResult] = await tx.insert(schema.encuentroGrupos).values(
        tenantValues(ctx, {
          signupMode: mode,
          scheduleId,
          auraAmount,
          whoCanJoin: body.whoCanJoin,
          notifyOnPublish: body.notifyOnPublish,
          createdBy: userId,
        }),
      );
      const groupId = groupResult.insertId;

      const encuentroIds: number[] = [];
      for (const date of dates) {
        const [result] = await tx.insert(schema.encuentros).values(
          tenantValues(ctx, {
            groupId,
            title,
            description,
            whatToBring,
            coverKind: body.coverKind,
            coverKey,
            coverUrl,
            encuentroDate: date,
            startTime,
            arrivalTime,
            branchId: placeBranchId,
            placeName,
            placeAddress,
            capacity,
            scopeBranchIds,
            timezone,
            createdBy: userId,
          }),
        );
        encuentroIds.push(result.insertId);
      }
      return { groupId, encuentroIds };
    });
  }

  /** El horario de Reservas elegible para un reservable, o `null` si no sirve. */
  private async loadReservableSchedule(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<ScheduleRow | null> {
    const [row] = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
          eq(schema.schedules.isActive, true),
          isNull(schema.schedules.deletedFrom),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  // ── Lectura ──

  /** Fechas del rango `[from, to]` para el calendario (hasta 62 días). */
  async list(
    ctx: TenantContext,
    scope: CountryScope,
    range: { from: string; to: string },
  ): Promise<AdminEncuentroSummary[]> {
    const { from, to } = range;
    if (!isRealDate(from) || !isRealDate(to)) {
      throw new BadRequestError("Las fechas del rango no son válidas.");
    }
    if (from > to) {
      throw new BadRequestError("El rango está al revés.");
    }
    if (addDays(from, ADMIN_RANGE_MAX_DAYS - 1) < to) {
      throw new BadRequestError("El rango es demasiado largo.");
    }

    const rows = await this.db
      .select({ encuentro: schema.encuentros, group: schema.encuentroGrupos })
      .from(schema.encuentros)
      .innerJoin(
        schema.encuentroGrupos,
        and(
          tenantWhere(schema.encuentroGrupos, ctx),
          eq(schema.encuentroGrupos.id, schema.encuentros.groupId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentros, ctx),
          gte(schema.encuentros.encuentroDate, from),
          lte(schema.encuentros.encuentroDate, to),
        ),
      )
      .orderBy(
        asc(schema.encuentros.encuentroDate),
        asc(schema.encuentros.startTime),
        asc(schema.encuentros.id),
      );

    const allowed = enforcedBranchIds(scope);
    const visible = rows.filter((r) =>
      touchesBranches(
        {
          scopeBranchIds: r.encuentro.scopeBranchIds,
          branchId: r.encuentro.branchId,
        },
        allowed,
      ),
    );
    const { summaries } = await this.buildSummaries(ctx, visible);
    return summaries;
  }

  /** Una fecha con todo lo que el editor necesita. */
  async getDetail(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
  ): Promise<AdminEncuentroDetail> {
    const loaded = await loadEncuentroWithGroup(this.db, ctx, id);
    if (
      !loaded ||
      !touchesBranches(
        {
          scopeBranchIds: loaded.encuentro.scopeBranchIds,
          branchId: loaded.encuentro.branchId,
        },
        enforcedBranchIds(scope),
      )
    ) {
      throw new NotFoundError("No encontramos ese encuentro.");
    }
    return this.buildDetail(ctx, loaded);
  }

  /** Arma el detalle de una fecha ya cargada (lo reusan las escrituras del plan 05). */
  async buildDetail(
    ctx: TenantContext,
    loaded: EncuentroRowWithGroup,
  ): Promise<AdminEncuentroDetail> {
    const { encuentro: e, group: g } = loaded;
    const { summaries, dates } = await this.buildSummaries(ctx, [loaded]);
    const summary = summaries[0];
    const groupDates = (dates.get(g.id) ?? []).map((d) => ({
      id: d.id,
      date: d.date,
      status: d.status,
    }));

    let scheduleDayOfWeek: number | null = null;
    if (g.signupMode === "reservable" && g.scheduleId !== null) {
      const [schedule] = await this.db
        .select({ dayOfWeek: schema.schedules.dayOfWeek })
        .from(schema.schedules)
        .where(
          and(
            tenantWhere(schema.schedules, ctx),
            eq(schema.schedules.id, g.scheduleId),
          ),
        )
        .limit(1);
      scheduleDayOfWeek = schedule?.dayOfWeek ?? null;
    }

    return {
      ...summary,
      description: e.description,
      whatToBring: e.whatToBring,
      coverKind: e.coverKind,
      coverKey: e.coverKey,
      coverUrl: e.coverUrl,
      arrivalTime: e.arrivalTime,
      placeBranchId: e.branchId,
      placeName: e.placeName,
      placeAddress: e.placeAddress,
      scopeBranchIds: e.scopeBranchIds,
      auraAmount: g.auraAmount,
      whoCanJoin: g.whoCanJoin,
      notifyOnPublish: g.notifyOnPublish,
      timezone: e.timezone,
      groupDates,
      scheduleDayOfWeek,
    };
  }

  /**
   * Resúmenes de varias fechas con sus conteos. Una consulta por tipo de dato,
   * nunca una por fila: anotados (modo "Asisto"), reservas (reservables),
   * fechas de los grupos y sedes.
   */
  private async buildSummaries(
    ctx: TenantContext,
    rows: readonly EncuentroRowWithGroup[],
  ): Promise<{
    summaries: AdminEncuentroSummary[];
    dates: Map<number, GroupDate[]>;
  }> {
    if (rows.length === 0) return { summaries: [], dates: new Map() };

    const asistoIds = rows
      .filter((r) => r.group.signupMode === "asisto")
      .map((r) => r.encuentro.id);
    const pairs = rows
      .filter(
        (r) =>
          r.group.signupMode === "reservable" && r.group.scheduleId !== null,
      )
      .map((r) => ({
        scheduleId: r.group.scheduleId as number,
        date: r.encuentro.encuentroDate,
      }));
    const groupIds = [...new Set(rows.map((r) => r.group.id))];
    const branchIds = rows.flatMap((r) =>
      r.encuentro.branchId === null ? [] : [r.encuentro.branchId],
    );

    const [liveCounts, slotCounts, dates, info] = await Promise.all([
      liveCountsByEncuentro(this.db, ctx, asistoIds),
      reservableSlotCounts(this.db, ctx, pairs),
      activeDatesByGroup(this.db, ctx, groupIds),
      branchInfo(this.db, ctx, branchIds),
    ]);

    const summaries = rows.map((r) =>
      toSummary(r, liveCounts, slotCounts, dates, info),
    );
    return { summaries, dates };
  }

  /** Horarios elegibles para un reservable (activos, de sedes activas y presenciales). */
  async listReservableSchedules(
    ctx: TenantContext,
    scope: CountryScope,
  ): Promise<AdminScheduleOption[]> {
    const allowed = enforcedBranchIds(scope);
    if (allowed !== null && allowed.length === 0) return [];

    const rows = await this.db
      .select({
        id: schema.schedules.id,
        activityName: schema.activities.name,
        activityCapacity: schema.activities.maxCapacity,
        branchId: schema.branches.id,
        branchName: schema.branches.name,
        branchCapacity: schema.branches.maxCapacity,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      .innerJoin(
        schema.activities,
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, schema.schedules.activityId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.isActive, true),
          isNull(schema.schedules.deletedFrom),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
          allowed === null
            ? undefined
            : inArray(schema.schedules.branchId, [...allowed]),
        ),
      )
      .orderBy(
        asc(schema.schedules.dayOfWeek),
        asc(schema.schedules.startTime),
        asc(schema.schedules.id),
      );

    return rows.map((r) => ({
      id: r.id,
      activityName: r.activityName,
      branchId: r.branchId,
      branchName: r.branchName,
      dayOfWeek: r.dayOfWeek,
      startTime: r.startTime,
      capacity: resolveEffectiveCapacity(r.activityCapacity, r.branchCapacity),
    }));
  }
}

/** Una fila ya cargada a su resumen, con los mapas de conteos de `buildSummaries`. */
function toSummary(
  row: EncuentroRowWithGroup,
  liveCounts: ReadonlyMap<number, LiveCounts>,
  slotCounts: ReadonlyMap<string, SlotCounts>,
  dates: ReadonlyMap<number, GroupDate[]>,
  info: ReadonlyMap<number, BranchInfo>,
): AdminEncuentroSummary {
  const { encuentro: e, group: g } = row;
  const mode = g.signupMode;

  let going = 0;
  let waiting = 0;
  let capacity: number | null = e.capacity;
  if (mode === "reservable") {
    // DP-45: sin horario (se borró) los números quedan en cero.
    const counts =
      g.scheduleId === null
        ? undefined
        : slotCounts.get(slotKey(g.scheduleId, e.encuentroDate));
    going = counts?.going ?? 0;
    waiting = counts?.waiting ?? 0;
    capacity = counts?.capacity ?? null;
  } else {
    const counts = liveCounts.get(e.id);
    going = counts?.going ?? 0;
    waiting = counts?.waiting ?? 0;
  }

  return {
    id: e.id,
    groupId: g.id,
    groupSize: activeGroupSize(dates.get(g.id)),
    title: e.title,
    date: e.encuentroDate,
    startTime: e.startTime,
    mode,
    status: e.status,
    capacity,
    goingCount: going,
    waitlistCount: waiting,
    placeLabel: placeLabel({
      branchName:
        e.branchId === null ? null : (info.get(e.branchId)?.name ?? null),
      placeName: e.placeName,
    }),
    scheduleId: g.scheduleId,
  };
}
