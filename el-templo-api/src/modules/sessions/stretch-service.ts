/**
 * Servicio de la oferta de estiramiento post-clase (fase 213).
 *
 * Decide si un socio tiene hoy una rutina de estiramiento para ofrecer, la arma
 * con la regla pura (`stretch-selection.ts`) y la congela en `stretch_offers`.
 *
 * Decisiones que implementa:
 * - D-01: la rutina sale de la lista curada (`stretch_catalog`) y la regla; el
 *   video es opcional (se resuelve por nombre, sin exigirlo).
 * - D-05: elegibilidad por asistencia registrada (check-in) a una clase General
 *   no especial con horario, y la clase ya terminada en la hora de la sede.
 * - D-06: solo ofrecen los dias `regular`, `combos` y `tecnica` (ROM no).
 * - D-09: dos clases el mismo dia = una sola oferta (se toma la de fin mas
 *   temprano).
 * - D-13: el servicio vive en el plugin de sesiones (modulo `templo-training`).
 * - D-15: la fila de `stretch_offers` ES la oferta; "el primero que llegue" (la
 *   card o el job del push) la crea y la otra parte la lee. El INSERT es un
 *   upsert no-op sobre `uq_stretch_offers_tenant_user_date`.
 * - D-16: el grupo del experimento (`arm`) se fija al crear la fila.
 *
 * - D-08 (reabierta el 2026-11-12): completar acredita AURA (fuente
 *   `stretch`) una vez por dia local, solo por el tiempo: al menos 5 minutos
 *   medidos por el servidor entre `started_at` (ultimo ingreso al player) y
 *   `completed_at`. No hay marcado de ejercicios.
 * - Tope mensual (Franco, 2026-12-11): como mucho `STRETCH_AURA_MONTHLY_CAP`
 *   estiramientos con AURA por mes calendario de la sede. Pasado el tope el
 *   estiramiento se completa igual, sin AURA.
 *
 * Solo LEE `completed_sessions` (el espejo presencial) para el nivel del
 * socio. Toda consulta lleva `tenantWhere`; el reloj entra por parametro `now`.
 */
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
// deploy: el push de la fase 213 (182533b10) murio en CI por 3 tests, este fuerza el build del API (2026-11-12)
import type { FastifyBaseLogger } from "fastify";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import type {
  StretchFamily,
  StretchOfferDose,
  StretchOfferExercise,
  StretchOfferRow,
} from "../../db/schema/stretch";
import { isGenericClassActivity } from "../scheduling/derived-label";
import {
  awardOncePerLocalDay,
  resolveBranchTimezone,
} from "../aura/daily-award";
import { AURA_AMOUNTS } from "../aura/amounts";
import type { AuraService } from "../aura/service";
import { buildClassDateTime, todayInTz } from "../shared/date-utils";
import { buildVideoResolver } from "../shared/exercise-video-fallback";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { DAY_NAME_TO_NUMBER } from "../shared/training-constants";
import { dateToDayName, dateToWeekNumber } from "../shared/week-dates";
import { buildDayIdCandidates, effectiveLevelForDay } from "./session-view";
import { assembleVideoUrl } from "../shared/video-url";
import {
  DIAS_SEMANA,
  modoOfreceEstiramiento,
  normalizarNombre,
  seleccionarEstiramientos,
  type DiaSemana,
  type EntradaCatalogo,
  type PrescritoMovilidad,
} from "./stretch-selection";
import {
  dosisDeEstiramiento,
  dosisEnPlani,
  type PrescripcionDelDia,
} from "./stretch-dose";
import { stretchArm } from "./stretch-timing";
import type { ExerciseLevel } from "./types";

type Db = MySql2Database<typeof schema>;

/**
 * D-08: segundos minimos medidos por el servidor para acreditar la AURA.
 * D-18 de la fase 227: 300 (5 minutos), antes 180.
 */
export const STRETCH_AURA_MIN_SECONDS = 300;

/**
 * Tope de estiramientos que suman AURA por mes calendario (Franco,
 * 2026-12-11). Cuenta lo ya acreditado en el mes, incluido lo de antes del
 * tope: no se le quita AURA a nadie, solo deja de sumar hasta el mes siguiente.
 */
export const STRETCH_AURA_MONTHLY_CAP = 10;

/**
 * Ventana hacia atras para atribuir un `push_opened` a la fila encolada: el
 * push se puede tocar pasada la medianoche y la ruta de la plantilla no lleva
 * el id de la oferta.
 */
export const STRETCH_PUSH_OPEN_LOOKBACK_HOURS = 36;

export type StretchEventType = "card_seen" | "started" | "push_opened";
export type StretchStartedFrom = "card" | "push";

export type StretchEventResult = { kind: "ok" } | { kind: "not_found" };

export interface CompleteStretchInput {
  offerId: number;
}

export interface StretchCompleteView {
  completedAt: string;
  durationSeconds: number | null;
  auraAwarded: boolean;
  /** Lo que paga la fuente `stretch` (`AURA_AMOUNTS.stretch`); solo se muestra si `auraAwarded` es true. */
  auraAmount: number;
  alreadyCompleted: boolean;
  /** Minutos para la pantalla "Listo. X minutos de estiramiento". */
  minutes: number;
}

export type StretchCompleteResult =
  | { kind: "ok"; view: StretchCompleteView }
  | { kind: "error"; status: 404 | 410; message: string };

const MSG_OFERTA_NO_ENCONTRADA = "No encontramos ese estiramiento";
const MSG_OFERTA_VENCIDA = "Este estiramiento ya venció";

/** Asistencia que habilita la oferta del dia. */
export interface EligibleAttendance {
  attendanceId: number;
  userId: number;
  branchId: number;
  /** Zona IANA de la sede de la clase. */
  timezone: string;
  /** Dia local de la clase (YYYY-MM-DD). */
  sessionDate: string;
  /** Instante UTC del fin de la clase. */
  classEndAt: Date;
}

export interface StretchTodayExercise {
  exerciseId: number;
  name: string;
  family: StretchFamily;
  dose: StretchOfferDose;
  /** Contracción del ejercicio (`exercises.effort`: CON / EXC / ISO) para su insignia; null sin dato. */
  effort: string | null;
  videoUrl: string | null;
}

export interface StretchTodayView {
  status: "none" | "available" | "done";
  localDate: string;
  offerId: number | null;
  exercises: StretchTodayExercise[];
  completedAt: string | null;
  auraAwarded: boolean;
  /** Tope de estiramientos con AURA por mes (`STRETCH_AURA_MONTHLY_CAP`), para que la app no lo duplique. */
  auraMonthlyCap: number;
  /** El socio ya sumo AURA en `auraMonthlyCap` estiramientos este mes: el player no promete AURA. */
  auraMonthlyCapReached: boolean;
}

interface BuiltRoutine {
  sourceDayId: string;
  exercises: StretchOfferExercise[];
  plannedSeconds: number;
}

function esDiaSemana(dayName: string): dayName is DiaSemana {
  return (DIAS_SEMANA as readonly string[]).includes(dayName);
}

export class StretchService {
  constructor(
    private readonly db: Db,
    private readonly log: FastifyBaseLogger,
    private readonly auraService: AuraService,
  ) {}

  /** Zona y dia local de hoy del socio (por su sede), o null si no existe. */
  async resolveToday(
    ctx: TenantContext,
    userId: number,
    now: Date,
  ): Promise<{ timezone: string; localDate: string } | null> {
    const [user] = await this.db
      .select({ branchId: schema.users.branchId })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);
    if (!user) return null;
    const timezone = await resolveBranchTimezone(this.db, ctx, user.branchId);
    return { timezone, localDate: todayInTz(timezone, now) };
  }

  /**
   * Asistencia de hoy a una clase General no especial ya terminada. Con mas de
   * una devuelve la de fin mas temprano (D-09). Wellhub sin horario queda
   * afuera por `schedule_id` (SPEC 2.2).
   */
  async findEligibleAttendance(
    ctx: TenantContext,
    userId: number,
    localDate: string,
    now: Date,
  ): Promise<EligibleAttendance | null> {
    const rows = await this.db
      .select({
        attendanceId: schema.attendance.id,
        branchId: schema.attendance.branchId,
        sessionDate: schema.attendance.sessionDate,
        endTime: schema.schedules.endTime,
        activityName: schema.activities.name,
        isSpecial: schema.activities.isSpecial,
        timezone: schema.branches.timezone,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.schedules,
        and(
          eq(schema.attendance.scheduleId, schema.schedules.id),
          tenantWhere(schema.schedules, ctx),
        ),
      )
      .innerJoin(
        schema.activities,
        and(
          eq(schema.schedules.activityId, schema.activities.id),
          tenantWhere(schema.activities, ctx),
        ),
      )
      .innerJoin(
        schema.branches,
        and(
          eq(schema.attendance.branchId, schema.branches.id),
          tenantWhere(schema.branches, ctx),
        ),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, userId),
          eq(schema.attendance.sessionDate, localDate),
          isNotNull(schema.attendance.scheduleId),
        ),
      );

    let best: EligibleAttendance | null = null;
    for (const row of rows) {
      if (!isGenericClassActivity(row.activityName, row.isSpecial)) continue;
      const classEndAt = buildClassDateTime(
        row.sessionDate,
        row.endTime,
        row.timezone,
      );
      if (classEndAt.getTime() > now.getTime()) continue;
      if (best === null || classEndAt.getTime() < best.classEndAt.getTime()) {
        best = {
          attendanceId: row.attendanceId,
          userId,
          branchId: row.branchId,
          timezone: row.timezone,
          sessionDate: row.sessionDate,
          classEndAt,
        };
      }
    }
    return best;
  }

  /**
   * Arma la rutina del dia de la asistencia, o null si no hay oferta (domingo,
   * sin sesion aprobada, dia ROM, catalogo vacio).
   *
   * La resolucion de la sesion replica los pasos 4-8 de `GET /sessions/daily`
   * (`routes.ts`) con la vista templo. Es una copia deliberada de ~15 lineas:
   * refactorizar `/daily` queda fuera de alcance de la fase 213.
   */
  async buildRoutine(
    ctx: TenantContext,
    userId: number,
    att: EligibleAttendance,
  ): Promise<BuiltRoutine | null> {
    const [user] = await this.db
      .select({ level: schema.users.level })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);
    if (!user) return null;

    // Nivel con el que entreno ese dia: el del espejo presencial si existe
    // (SPEC 2.3, nivel cambiado despues de la clase), si no el actual.
    const [mirror] = await this.db
      .select({ sessionLevel: schema.completedSessions.sessionLevel })
      .from(schema.completedSessions)
      .where(
        and(
          tenantWhere(schema.completedSessions, ctx),
          eq(schema.completedSessions.userId, userId),
          eq(schema.completedSessions.dayId, `presencial-${att.sessionDate}`),
        ),
      )
      .limit(1);
    const memberLevel = (mirror?.sessionLevel ?? user.level) as ExerciseLevel;

    const week = dateToWeekNumber(att.sessionDate);
    const dayName = dateToDayName(att.sessionDate);
    if (dayName === "domingo" || !esDiaSemana(dayName)) return null;

    let effectiveLevel: string = memberLevel;
    const [dayModeRow] = await this.db
      .select({ sessionMode: schema.dayModes.sessionMode })
      .from(schema.dayModes)
      .where(
        and(
          tenantWhere(schema.dayModes, ctx),
          eq(schema.dayModes.dayOfWeek, DAY_NAME_TO_NUMBER[dayName]),
        ),
      )
      .limit(1);
    if (dayModeRow?.sessionMode === "rom") {
      effectiveLevel = effectiveLevelForDay(memberLevel, true);
    }

    const candidates = buildDayIdCandidates(
      true,
      null,
      week,
      dayName,
      effectiveLevel,
    );
    const found = await this.db
      .select({
        id: schema.sessions.id,
        dayId: schema.sessions.dayId,
        sessionMode: schema.sessions.sessionMode,
      })
      .from(schema.sessions)
      .where(
        and(
          tenantWhere(schema.sessions, ctx),
          inArray(schema.sessions.dayId, candidates),
          eq(schema.sessions.status, "approved"),
          isNull(schema.sessions.goalPlanType),
        ),
      );
    const session = candidates
      .map((id) => found.find((s) => s.dayId === id))
      .find((s) => s !== undefined);
    if (!session) return null;

    // D-06: los dias ROM no ofrecen estiramiento.
    if (!modoOfreceEstiramiento(session.sessionMode)) return null;

    const blocks = await this.db
      .select({
        id: schema.sessionBlocks.id,
        role: schema.sessionBlocks.role,
        route: schema.sessionBlocks.route,
      })
      .from(schema.sessionBlocks)
      .where(
        and(
          tenantWhere(schema.sessionBlocks, ctx),
          eq(schema.sessionBlocks.sessionId, session.id),
        ),
      )
      .orderBy(asc(schema.sessionBlocks.sortOrder));

    const rutas = blocks
      .filter((b) => b.role !== "INITIUM")
      .map((b) => b.route);

    const prescritos: PrescritoMovilidad[] = [];
    // Las mismas prescripciones, con su dosis, para `dosisDeEstiramiento`.
    const prescripcionesDelDia: PrescripcionDelDia[] = [];
    if (blocks.length > 0) {
      const rows = await this.db
        .select({
          blockId: schema.sessionPrescriptions.blockId,
          exerciseName: schema.sessionPrescriptions.exerciseName,
          exerciseType: schema.sessionPrescriptions.exerciseType,
          reps: schema.sessionPrescriptions.reps,
          repsMax: schema.sessionPrescriptions.repsMax,
          seconds: schema.sessionPrescriptions.seconds,
          secondsMax: schema.sessionPrescriptions.secondsMax,
          mobilityRelated: schema.exercises.mobilityRelated,
        })
        .from(schema.sessionPrescriptions)
        .leftJoin(
          schema.exercises,
          and(
            eq(schema.sessionPrescriptions.exerciseId, schema.exercises.id),
            tenantWhere(schema.exercises, ctx),
          ),
        )
        .where(
          and(
            tenantWhere(schema.sessionPrescriptions, ctx),
            inArray(
              schema.sessionPrescriptions.blockId,
              blocks.map((b) => b.id),
            ),
          ),
        )
        .orderBy(
          asc(schema.sessionPrescriptions.sortOrder),
          asc(schema.sessionPrescriptions.id),
        );

      // Orden de bloque, luego sort_order dentro del bloque (el ORDER BY ya
      // viene por sort_order, con el id de desempate; el recorrido por bloque
      // lo agrupa).
      for (const block of blocks) {
        const esStretching = block.role === "STRETCHING";
        for (const row of rows) {
          if (row.blockId !== block.id) continue;
          // En un bloque STRETCHING la movilidad viene como `main` (SPEC P-3).
          if (row.exerciseType === "mobility" || esStretching) {
            prescritos.push({
              nombre: row.exerciseName,
              familiaBase: row.mobilityRelated,
            });
            prescripcionesDelDia.push({
              nombre: row.exerciseName,
              reps: row.reps,
              repsMax: row.repsMax,
              seconds: row.seconds,
              secondsMax: row.secondsMax,
            });
          }
        }
      }
    }

    const catalogRows = await this.db
      .select({
        exerciseId: schema.stretchCatalog.exerciseId,
        exerciseName: schema.stretchCatalog.exerciseName,
        family: schema.stretchCatalog.family,
        sortOrder: schema.stretchCatalog.sortOrder,
        sides: schema.stretchCatalog.sides,
        baseOrder: schema.stretchCatalog.baseOrder,
      })
      .from(schema.stretchCatalog)
      .where(
        and(
          tenantWhere(schema.stretchCatalog, ctx),
          eq(schema.stretchCatalog.isActive, true),
        ),
      )
      .orderBy(
        asc(schema.stretchCatalog.family),
        asc(schema.stretchCatalog.sortOrder),
      );
    if (catalogRows.length === 0) {
      this.log.warn(
        { tenantId: ctx.tenantId },
        "stretch: catalogo activo vacio, sin oferta",
      );
      return null;
    }
    const catalogo: EntradaCatalogo[] = catalogRows.map((c) => ({
      exerciseId: c.exerciseId,
      nombre: c.exerciseName,
      familia: c.family,
      orden: c.sortOrder,
      lados: c.sides === 1 ? 1 : 2,
      ordenBase: c.baseOrder,
    }));

    const resultado = seleccionarEstiramientos({
      prescritos,
      rutas,
      catalogo,
      semana: week,
      dia: dayName,
    });
    if (resultado.estiramientos.length === 0) return null;

    // Los elegidos sin dosis en la plani necesitan saber si el ejercicio es ISO
    // (20 s) o no (10 repeticiones). Una sola consulta, y solo si hace falta.
    const sinDosisEnPlani = resultado.estiramientos.filter(
      (e) => dosisEnPlani(e.nombre, prescripcionesDelDia) === null,
    );
    const nombresIso = await this.nombresConCopiaIso(
      ctx,
      sinDosisEnPlani.map((e) => e.nombre),
    );

    return {
      sourceDayId: session.dayId,
      exercises: resultado.estiramientos.map((e) => ({
        exerciseId: e.exerciseId,
        name: e.nombre,
        family: e.familia,
        dose: dosisDeEstiramiento(
          e.nombre,
          prescripcionesDelDia,
          nombresIso.has(normalizarNombre(e.nombre)),
        ),
      })),
      plannedSeconds: resultado.duracionSegundos,
    };
  }

  /**
   * Nombres (normalizados) de entre `nombres` para los que alguna copia en
   * `exercises` (mismo gimnasio) tiene `effort` ISO. `exercises` tiene varias
   * filas por nombre, por eso se cruza por nombre y no por id.
   */
  private async nombresConCopiaIso(
    ctx: TenantContext,
    nombres: string[],
  ): Promise<Set<string>> {
    if (nombres.length === 0) return new Set();
    const buscados = new Set(nombres.map(normalizarNombre));
    const rows = await this.db
      .select({ name: schema.exercises.exercise })
      .from(schema.exercises)
      .where(
        and(
          tenantWhere(schema.exercises, ctx),
          inArray(sql`UPPER(TRIM(${schema.exercises.exercise}))`, [
            ...buscados,
          ]),
          sql`UPPER(${schema.exercises.effort}) = 'ISO'`,
        ),
      );
    return new Set(rows.map((r) => normalizarNombre(r.name)));
  }

  /** Fila de la oferta del socio para un dia local, si existe. */
  private async readOffer(
    ctx: TenantContext,
    userId: number,
    localDate: string,
  ): Promise<StretchOfferRow | null> {
    const [row] = await this.db
      .select()
      .from(schema.stretchOffers)
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.userId, userId),
          eq(schema.stretchOffers.localDate, localDate),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * Devuelve la oferta del dia de la asistencia, creandola si no existe (D-15).
   * Si ya existe la devuelve tal cual: la rutina queda congelada. Sin rutina
   * posible devuelve null y no crea fila.
   */
  async ensureOffer(
    ctx: TenantContext,
    att: EligibleAttendance,
    _now: Date,
  ): Promise<StretchOfferRow | null> {
    const existing = await this.readOffer(ctx, att.userId, att.sessionDate);
    if (existing) return existing;

    const routine = await this.buildRoutine(ctx, att.userId, att);
    if (!routine) return null;

    const arm = stretchArm(att.userId);
    await this.db
      .insert(schema.stretchOffers)
      .values(
        tenantValues(ctx, {
          userId: att.userId,
          localDate: att.sessionDate,
          attendanceId: att.attendanceId,
          branchId: att.branchId,
          sourceDayId: routine.sourceDayId,
          classEndAt: att.classEndAt,
          exercises: routine.exercises,
          plannedSeconds: routine.plannedSeconds,
          arm,
          pushDecision: arm === "control" ? "control" : null,
        }),
      )
      // No-op: si el job y la card llegan a la vez gana el primero y la fila
      // es identica (D-15).
      .onDuplicateKeyUpdate({ set: { id: sql`id` } });

    return this.readOffer(ctx, att.userId, att.sessionDate);
  }

  /** Vista de hoy para la card y el player. */
  async getToday(
    ctx: TenantContext,
    userId: number,
    now: Date,
  ): Promise<StretchTodayView> {
    const today = await this.resolveToday(ctx, userId, now);
    if (!today) return this.noneView("");

    // Una oferta de otro dia nunca se devuelve (D-12): se busca por el dia
    // local de hoy.
    let offer = await this.readOffer(ctx, userId, today.localDate);
    if (!offer) {
      const att = await this.findEligibleAttendance(
        ctx,
        userId,
        today.localDate,
        now,
      );
      if (att) offer = await this.ensureOffer(ctx, att, now);
    }
    if (!offer) return this.noneView(today.localDate);

    return this.toView(ctx, userId, offer);
  }

  /**
   * D-15: eventos del embudo. Cada marca se escribe una sola vez (`... IS NULL`
   * en el WHERE), asi repetir el evento no cambia la primera marca.
   */
  async recordEvent(
    ctx: TenantContext,
    userId: number,
    type: StretchEventType,
    from: StretchStartedFrom | undefined,
    now: Date,
  ): Promise<StretchEventResult> {
    if (type === "push_opened") {
      await this.markPushOpened(ctx, userId, now);
      return { kind: "ok" };
    }

    const today = await this.resolveToday(ctx, userId, now);
    if (!today) return { kind: "not_found" };
    const offer = await this.readOffer(ctx, userId, today.localDate);
    if (!offer) return { kind: "not_found" };

    if (type === "card_seen") {
      await this.db
        .update(schema.stretchOffers)
        .set({ cardSeenAt: now })
        .where(
          and(
            tenantWhere(schema.stretchOffers, ctx),
            eq(schema.stretchOffers.id, offer.id),
            isNull(schema.stretchOffers.cardSeenAt),
          ),
        );
      return { kind: "ok" };
    }

    // started: cada ingreso al player REESCRIBE `started_at` (la duracion y el
    // piso de AURA cuentan desde el ULTIMO ingreso, no desde el primero: el
    // player siempre arranca de cero). `started_from` conserva el primero y solo
    // se escribe si es NULL. Con la oferta ya completada no hay nada que marcar.
    if (offer.completedAt) return { kind: "ok" };
    await this.db
      .update(schema.stretchOffers)
      .set({
        startedAt: now,
        startedFrom: sql`COALESCE(${schema.stretchOffers.startedFrom}, ${from ?? "card"})`,
      })
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.id, offer.id),
          isNull(schema.stretchOffers.completedAt),
        ),
      );
    return { kind: "ok" };
  }

  /**
   * Atribuye el toque del push a la fila encolada mas reciente del socio que
   * todavia no tiene `push_opened_at`. Sin fila candidata es un no-op.
   */
  private async markPushOpened(
    ctx: TenantContext,
    userId: number,
    now: Date,
  ): Promise<void> {
    const since = new Date(
      now.getTime() - STRETCH_PUSH_OPEN_LOOKBACK_HOURS * 60 * 60 * 1000,
    );
    const [row] = await this.db
      .select({ id: schema.stretchOffers.id })
      .from(schema.stretchOffers)
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.userId, userId),
          eq(schema.stretchOffers.pushDecision, "queued"),
          isNull(schema.stretchOffers.pushOpenedAt),
          gte(schema.stretchOffers.pushQueuedAt, since),
        ),
      )
      .orderBy(desc(schema.stretchOffers.pushQueuedAt))
      .limit(1);
    if (!row) return;

    await this.db
      .update(schema.stretchOffers)
      .set({ pushOpenedAt: now })
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.id, row.id),
          isNull(schema.stretchOffers.pushOpenedAt),
        ),
      );
  }

  /**
   * Fase 213 D-08/D-12: cierre del estiramiento.
   *
   * Guarda `completed_at` y la duracion, y acredita AURA (fuente `stretch`, monto en `AURA_AMOUNTS.stretch`)
   * una vez por dia local si la duracion llega a `STRETCH_AURA_MIN_SECONDS`. No
   * hay marcado de ejercicios. La duracion sale de dos marcas del SERVIDOR
   * (`started_at` y `now`): el body solo trae el `offerId`.
   *
   * Invariantes: NO escribe `completed_sessions` ni toca racha, programa ni RPE
   * ni encola `post_session_soreness` (solo escribe `stretch_offers` y, via
   * `AuraService`, el ledger de AURA).
   */
  async complete(
    ctx: TenantContext,
    userId: number,
    input: CompleteStretchInput,
    now: Date,
  ): Promise<StretchCompleteResult> {
    const [row] = await this.db
      .select()
      .from(schema.stretchOffers)
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.id, input.offerId),
          eq(schema.stretchOffers.userId, userId),
        ),
      )
      .limit(1);
    if (!row) {
      return { kind: "error", status: 404, message: MSG_OFERTA_NO_ENCONTRADA };
    }

    // D-12: una oferta de otro dia local esta vencida.
    const today = await this.resolveToday(ctx, userId, now);
    if (!today) {
      return { kind: "error", status: 404, message: MSG_OFERTA_NO_ENCONTRADA };
    }
    if (row.localDate !== today.localDate) {
      return { kind: "error", status: 410, message: MSG_OFERTA_VENCIDA };
    }

    if (row.completedAt) {
      // ME-02: si el premio fallo despues de marcar el completado (deadlock,
      // timeout), el reintento del cliente lo vuelve a intentar. Es idempotente
      // por dia local (`awardOncePerLocalDay`), asi que no puede duplicar.
      let view = this.toCompleteView(row, true);
      if (!row.auraAwarded && this.meetsAuraCondition(row.durationSeconds)) {
        const awarded = await this.awardAura(ctx, userId, row);
        if (awarded) view = { ...view, auraAwarded: true };
      }
      return { kind: "ok", view };
    }

    const durationSeconds = row.startedAt
      ? Math.max(
          0,
          Math.floor((now.getTime() - row.startedAt.getTime()) / 1000),
        )
      : null;
    if (durationSeconds === null) {
      this.log.warn(
        { offerId: row.id, userId },
        "stretch: complete sin started_at, se registra sin duracion ni AURA",
      );
    }

    const [result] = await this.db
      .update(schema.stretchOffers)
      .set({
        completedAt: now,
        durationSeconds,
      })
      .where(
        and(
          tenantWhere(schema.stretchOffers, ctx),
          eq(schema.stretchOffers.id, row.id),
          isNull(schema.stretchOffers.completedAt),
        ),
      );

    if (result.affectedRows === 0) {
      // Carrera: otra llamada completo primero. Se devuelve lo guardado.
      const fresh = await this.readOffer(ctx, userId, row.localDate);
      if (!fresh) {
        return {
          kind: "error",
          status: 404,
          message: MSG_OFERTA_NO_ENCONTRADA,
        };
      }
      return { kind: "ok", view: this.toCompleteView(fresh, true) };
    }

    const auraAwarded = this.meetsAuraCondition(durationSeconds)
      ? await this.awardAura(ctx, userId, row)
      : false;

    return {
      kind: "ok",
      view: {
        completedAt: now.toISOString(),
        durationSeconds,
        auraAwarded,
        auraAmount: AURA_AMOUNTS.stretch,
        alreadyCompleted: false,
        minutes: this.minutesFor(durationSeconds, row.plannedSeconds),
      },
    };
  }

  /**
   * D-08: unica condicion de AURA, la duracion medida por el servidor. Sin
   * duracion (complete sin `started`) no hay AURA. Sirve al cierre normal y al
   * reintento de una oferta ya completada.
   */
  private meetsAuraCondition(durationSeconds: number | null): boolean {
    return (
      durationSeconds !== null && durationSeconds >= STRETCH_AURA_MIN_SECONDS
    );
  }

  /**
   * Estiramientos con AURA del socio en el mes calendario de `localDate`. El
   * ledger guarda el dia local como `reference_id` = YYYYMMDD
   * (`awardOncePerLocalDay`), asi que el mes es un rango de enteros y sale del
   * dia de la SEDE, no del reloj del servidor.
   */
  private async countStretchAuraInMonth(
    ctx: TenantContext,
    userId: number,
    localDate: string,
  ): Promise<number> {
    const monthPrefix = Number(localDate.slice(0, 7).replace("-", "")) * 100;
    const [res] = await this.db
      .select({ total: sql<number>`COUNT(*)` })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, ctx),
          eq(schema.auraTransactions.userId, userId),
          eq(schema.auraTransactions.sourceType, "stretch"),
          eq(schema.auraTransactions.referenceType, "stretch_day"),
          gte(schema.auraTransactions.referenceId, monthPrefix + 1),
          lte(schema.auraTransactions.referenceId, monthPrefix + 31),
          gt(schema.auraTransactions.amount, 0),
        ),
      );
    return Number(res?.total ?? 0);
  }

  /**
   * Acredita la AURA del dia (idempotente por dia local) y, si acredito, marca
   * `aura_awarded`. Devuelve `true` solo si acredito en esta llamada.
   */
  private async awardAura(
    ctx: TenantContext,
    userId: number,
    row: StretchOfferRow,
  ): Promise<boolean> {
    const usedThisMonth = await this.countStretchAuraInMonth(
      ctx,
      userId,
      row.localDate,
    );
    if (usedThisMonth >= STRETCH_AURA_MONTHLY_CAP) {
      this.log.info(
        { userId, offerId: row.id, usedThisMonth },
        "stretch: tope mensual de AURA alcanzado, se completa sin AURA",
      );
      return false;
    }
    const awarded = await awardOncePerLocalDay(this.auraService, this.log, {
      userId,
      sourceType: "stretch",
      referenceType: "stretch_day",
      localDate: row.localDate,
      amount: AURA_AMOUNTS.stretch,
      description: "Estiramiento post-clase",
    });
    if (!awarded) return false;
    try {
      await this.db
        .update(schema.stretchOffers)
        .set({ auraAwarded: true })
        .where(
          and(
            tenantWhere(schema.stretchOffers, ctx),
            eq(schema.stretchOffers.id, row.id),
          ),
        );
    } catch (err: unknown) {
      // La AURA ya esta en el ledger (el unique impide un segundo cobro):
      // se informa igual y queda rastro del flag que no se pudo marcar.
      this.log.error(
        {
          userId,
          offerId: row.id,
          detail: err instanceof Error ? err.message : String(err),
        },
        "AURA de estiramiento acreditada pero aura_awarded no se pudo marcar",
      );
    }
    return true;
  }

  private minutesFor(
    durationSeconds: number | null,
    plannedSeconds: number,
  ): number {
    return Math.max(1, Math.round((durationSeconds ?? plannedSeconds) / 60));
  }

  /** Vista de una oferta ya completada (reintento o carrera). */
  private toCompleteView(
    row: StretchOfferRow,
    alreadyCompleted: boolean,
  ): StretchCompleteView {
    return {
      completedAt: (row.completedAt ?? new Date()).toISOString(),
      durationSeconds: row.durationSeconds,
      auraAwarded: row.auraAwarded,
      auraAmount: AURA_AMOUNTS.stretch,
      alreadyCompleted,
      minutes: this.minutesFor(row.durationSeconds, row.plannedSeconds),
    };
  }

  private noneView(localDate: string): StretchTodayView {
    return {
      status: "none",
      localDate,
      offerId: null,
      exercises: [],
      completedAt: null,
      auraAwarded: false,
      auraMonthlyCap: STRETCH_AURA_MONTHLY_CAP,
      auraMonthlyCapReached: false,
    };
  }

  private async toView(
    ctx: TenantContext,
    userId: number,
    offer: StretchOfferRow,
  ): Promise<StretchTodayView> {
    const usedThisMonth = await this.countStretchAuraInMonth(
      ctx,
      userId,
      offer.localDate,
    );
    const ids = offer.exercises.map((e) => e.exerciseId);
    const videoRows =
      ids.length > 0
        ? await this.db
            .select({
              exerciseId: schema.exercises.id,
              videoUrl: schema.exercises.videoUrl,
              effort: schema.exercises.effort,
            })
            .from(schema.exercises)
            .where(
              and(
                tenantWhere(schema.exercises, ctx),
                inArray(schema.exercises.id, ids),
              ),
            )
        : [];
    const resolveVideo = await buildVideoResolver(this.db, videoRows);
    const ownVideo = new Map(videoRows.map((r) => [r.exerciseId, r.videoUrl]));
    // La insignia del player sale de la fila del ejercicio (la que muestra el video). Se lee al
    // armar la vista, no se congela en la oferta: así también la tienen las ofertas ya creadas.
    const effortById = new Map(
      videoRows.map((r) => [
        r.exerciseId,
        r.effort.trim().toUpperCase() || null,
      ]),
    );

    return {
      status: offer.completedAt ? "done" : "available",
      localDate: offer.localDate,
      offerId: offer.id,
      exercises: offer.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        name: e.name,
        family: e.family,
        dose: e.dose,
        effort: effortById.get(e.exerciseId) ?? null,
        // La base guarda la key de R2: se arma la URL completa al leer.
        videoUrl: assembleVideoUrl(
          resolveVideo(e.exerciseId, ownVideo.get(e.exerciseId) ?? null),
        ),
      })),
      completedAt: offer.completedAt ? offer.completedAt.toISOString() : null,
      auraAwarded: offer.auraAwarded,
      auraMonthlyCap: STRETCH_AURA_MONTHLY_CAP,
      auraMonthlyCapReached: usedThisMonth >= STRETCH_AURA_MONTHLY_CAP,
    };
  }
}
