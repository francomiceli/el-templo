// Module: share — hechos de las hazañas de un alumno (fase 226, plan 05)
//
// Una sola lectura para tres usos: la ruta de «Mis hazañas» (plan 06), el validador del `ref` al
// compartir (plan 07) y el aviso (plan 08). Lee lo guardado y arma las cuatro medallitas con las
// reglas puras de `achievement-rules.ts`. Todo sale de datos guardados (D-10): el día del estreno
// cada alumno ya tiene lo que ganó en antigüedad, sesiones y especiales.
//
// Solo LEE. La fecha de estreno tiene un solo escritor (el paso del tick de los podios): acá nada
// se inserta, se actualiza ni se borra.
//
// Definiciones:
// - Antigüedad (D-04): meses completos desde `users.created_at` hasta «hoy» de la sede, con la
//   misma cuenta de meses que el aviso de aniversario.
// - Sesiones (D-05, D-11): días DISTINTOS de `completed_sessions`, sin filtro de fechas. El
//   registro empieza en mayo de 2026 y no se estima nada anterior.
// - Especiales (D-06): asistencias a una actividad con `is_special` de la grilla, visitas de
//   Wellhub incluidas (supuesto a confirmar en el UAT). La visita sin horario no cuenta.
// - Podio (D-07): las filas guardadas de `olimpo_podiums`, semana y mes juntos. Con la
//   gamificación apagada no hay podio (supuesto del CONTEXT).
// - «Ya ganado antes del estreno» (D-21) INCLUYE el día del estreno: sesiones y especiales con
//   fecha `<=` al estreno, y antigüedad con los meses completos AL día del estreno. Así el día del
//   estreno nadie recibe avisos por lo que ya tenía.
// - Menores (D-20): se informa `minor` (con la fecha local de su sede) pero no se corta: ven sus
//   monedas. Quien quita «Compartir» y los avisos es quien llama.
//
// Importaciones: NO importa `service.ts`, `splash-providers.ts`, `piece-kinds.ts` ni `routes.ts`
// (ciclos conocidos del módulo share), ni nada del Olimpo en vivo, de notificaciones o de
// comunicaciones. Los podios se leen de `aura/olimpo-podium-store.ts`, nunca de
// `aura/olimpo-podiums.ts` (cerraría el ciclo que deja el cierre sin dependencias). Lo vigila
// `test/unit/share-achievement-imports.test.ts`.
//
// Toda consulta lleva `tenantWhere`.

import { and, eq, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import { SHARE_PIECE_AURA } from "../aura/amounts";
import { olimpoPeriodWindow } from "../aura/olimpo-period";
import { readUserPodiums } from "../aura/olimpo-podium-store";
import { isMinor } from "../scheduling/community-visibility";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { isModuleEnabled } from "../shared/module-flags";
import {
  completedMonths,
  nextTenureStepMonths,
  tenureStepMonths,
  toUtcDateStr,
} from "../shared/tenure-milestones";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { readAchievementsLaunchDate } from "./achievement-launch";
import {
  buildAchievementMedals,
  type AchievementMedals,
  type PodiumFact,
} from "./achievement-rules";
import { toNumber, type DbInstance } from "./year-db";

const {
  users,
  branches,
  completedSessions,
  attendance,
  schedules,
  activities,
  sharePieces,
} = schema;

// ─── Contrato ─────────────────────────────────────────────────────────────────

export interface AchievementUserRow {
  createdAt: Date;
  dateOfBirth: string | null;
  timezone: string | null;
}

export interface SharePieceState {
  ref: number;
  shared: boolean;
  presented: boolean;
}

export interface CountFact {
  count: number;
  countBeforeLaunch: number;
}

export interface AchievementReaders {
  user(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
  ): Promise<AchievementUserRow | null>;
  launchDate(db: DbInstance, ctx: TenantContext): Promise<string | null>;
  gamification(db: DbInstance, ctx: TenantContext): Promise<boolean>;
  sessions(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
    launch: string | null,
  ): Promise<CountFact>;
  specials(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
    launch: string | null,
  ): Promise<CountFact>;
  podiums(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
  ): Promise<PodiumFact[]>;
  pieces(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
  ): Promise<SharePieceState[]>;
}

export interface AchievementFacts {
  /** «Hoy» en la zona de la sede del alumno, `YYYY-MM-DD`. */
  today: string;
  timezone: string;
  minor: boolean;
  launchDate: string | null;
  gamification: boolean;
  /** Aura que da compartir una hazaña; null con la gamificación apagada. */
  auraPerShare: number | null;
  medals: AchievementMedals;
  /** Podios efectivos (vacío con la gamificación apagada). */
  podiums: PodiumFact[];
  /** `ref` de las hazañas ya presentadas al alumno. */
  presentedRefs: Set<number>;
  /** `ref` de las hazañas que ya compartió. */
  sharedRefs: Set<number>;
}

// ─── Lectores reales ──────────────────────────────────────────────────────────

export const DEFAULT_ACHIEVEMENT_READERS: AchievementReaders = {
  async user(db, ctx, userId) {
    const [row] = await db
      .select({
        createdAt: users.createdAt,
        dateOfBirth: users.dateOfBirth,
        timezone: branches.timezone,
      })
      .from(users)
      .leftJoin(
        branches,
        and(eq(branches.id, users.branchId), tenantWhere(branches, ctx)),
      )
      .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
      .limit(1);
    return row ?? null;
  },

  launchDate(db, ctx) {
    return readAchievementsLaunchDate(db, ctx);
  },

  gamification(db, ctx) {
    return isModuleEnabled(ctx.tenantId, "templo-gamification", db);
  },

  async sessions(db, ctx, userId, launch) {
    // Días DISTINTOS, sin filtro de fechas. El día del estreno cuenta como ya ganado (`<=`).
    const [row] = await db
      .select({
        total: sql<number>`COUNT(DISTINCT ${completedSessions.date})`,
        before:
          launch === null
            ? sql<number>`COUNT(DISTINCT ${completedSessions.date})`
            : sql<number>`COUNT(DISTINCT CASE WHEN ${completedSessions.date} <= ${launch} THEN ${completedSessions.date} END)`,
      })
      .from(completedSessions)
      .where(
        and(
          tenantWhere(completedSessions, ctx),
          eq(completedSessions.userId, userId),
        ),
      );
    return {
      count: toNumber(row?.total),
      countBeforeLaunch: toNumber(row?.before),
    };
  },

  async specials(db, ctx, userId, launch) {
    // Forma de `especial-report-service`: asistencia → horario → actividad especial. El JOIN
    // interno deja afuera las visitas sin horario. `tenantWhere` en las tres tablas.
    const [row] = await db
      .select({
        total: sql<number>`COUNT(*)`,
        before:
          launch === null
            ? sql<number>`COUNT(*)`
            : sql<number>`COALESCE(SUM(${attendance.sessionDate} <= ${launch}), 0)`,
      })
      .from(attendance)
      .innerJoin(
        schedules,
        and(
          tenantWhere(schedules, ctx),
          eq(schedules.id, attendance.scheduleId),
        ),
      )
      .innerJoin(
        activities,
        and(
          tenantWhere(activities, ctx),
          eq(activities.id, schedules.activityId),
        ),
      )
      .where(
        and(
          tenantWhere(attendance, ctx),
          eq(attendance.memberId, userId),
          eq(activities.isSpecial, true),
        ),
      );
    return {
      count: toNumber(row?.total),
      countBeforeLaunch: toNumber(row?.before),
    };
  },

  podiums(db, ctx, userId) {
    return readUserPodiums(db, ctx, userId);
  },

  async pieces(db, ctx, userId) {
    const rows = await db
      .select({
        ref: sharePieces.pieceRef,
        firstSharedAt: sharePieces.firstSharedAt,
        firstPresentedAt: sharePieces.firstPresentedAt,
      })
      .from(sharePieces)
      .where(
        and(
          tenantWhere(sharePieces, ctx),
          eq(sharePieces.userId, userId),
          eq(sharePieces.pieceKind, "achievement"),
        ),
      );
    return rows.map((row) => ({
      ref: row.ref,
      shared: row.firstSharedAt !== null,
      presented: row.firstPresentedAt !== null,
    }));
  },
};

// ─── Cargador ─────────────────────────────────────────────────────────────────

/**
 * Los hechos de las hazañas de un alumno, o null si el alumno no existe. `now` es inyectable para
 * los tests. No corta por edad ni por rol: eso lo decide quien llama con `minor`.
 */
export async function loadAchievementFacts(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  now: Date = new Date(),
  readers: AchievementReaders = DEFAULT_ACHIEVEMENT_READERS,
): Promise<AchievementFacts | null> {
  const row = await readers.user(db, ctx, userId);
  if (row === null) return null;

  const timezone = row.timezone ?? DEFAULT_TENANT_TIMEZONE;
  const today = todayInTz(timezone, now);
  const minor = isMinor(row.dateOfBirth, today);

  const [launch, gamification, podiumFacts, pieces] = await Promise.all([
    readers.launchDate(db, ctx),
    readers.gamification(db, ctx),
    readers.podiums(db, ctx, userId),
    readers.pieces(db, ctx, userId),
  ]);
  const [sessions, specials] = await Promise.all([
    readers.sessions(db, ctx, userId, launch),
    readers.specials(db, ctx, userId, launch),
  ]);

  // Antigüedad: meses completos hasta hoy; y al día del estreno INCLUSIVE (un aniversario que
  // cae ese mismo día cuenta como ya ganado).
  const created = toUtcDateStr(row.createdAt) ?? today;
  const months = completedMonths(created, today);
  const stepAtLaunch =
    launch === null ? null : tenureStepMonths(completedMonths(created, launch));

  const podiums = gamification ? podiumFacts : [];

  const sharedRefs = new Set<number>();
  const presentedRefs = new Set<number>();
  for (const piece of pieces) {
    if (piece.shared) sharedRefs.add(piece.ref);
    if (piece.presented) presentedRefs.add(piece.ref);
  }

  const medals = buildAchievementMedals({
    tenure: {
      months,
      step: tenureStepMonths(months),
      nextStep: nextTenureStepMonths(months),
      stepAtLaunch,
    },
    sessions,
    specials,
    podiums,
    lastClosedStarts: {
      week: olimpoPeriodWindow("week", timezone, now, "pasada").start,
      month: olimpoPeriodWindow("month", timezone, now, "pasada").start,
    },
    sharedRefs,
    launched: launch !== null,
    launchDate: launch,
  });

  return {
    today,
    timezone,
    minor,
    launchDate: launch,
    gamification,
    auraPerShare: gamification ? SHARE_PIECE_AURA.achievement : null,
    medals,
    podiums,
    presentedRefs,
    sharedRefs,
  };
}
