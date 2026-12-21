/**
 * Regenerar la plani: qué se borra.
 *
 * Incidente 2026-12-21: un planificador regeneró la semana entera creyendo que
 * regeneraba un día y perdió una semana de ediciones hechas a mano (se recuperó
 * del respaldo diario). `POST /admin/generate` con `regenerate: true` hace hard
 * delete de `sessions` y la cascada se lleva bloques, prescripciones y el
 * registro de ediciones — sin dejar rastro de quién ni con qué alcance.
 *
 * Este módulo es la ÚNICA fuente de "qué sesiones caen con este alcance":
 *   - `resolveRegenerateTargets` (puro) traduce el alcance del request a los
 *     objetivos de borrado, con las mismas reglas que `generateWeek`
 *     (`memberLevelsForLevelGroup` y `resolveDayMode` son las que usa el
 *     generador, no una copia).
 *   - `getRegenerateImpact` cuenta lo que hay hoy bajo esos objetivos, para el
 *     cartel de confirmación del admin y para el registro de auditoría.
 */
import { MySql2Database } from "drizzle-orm/mysql2";
import { and, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { ExerciseLevel } from "../sessions/types";
import {
  TRAINING_DAYS,
  DAY_NAME_TO_NUMBER,
} from "../shared/training-constants";
import { tenantWhere, type TenantContext } from "../shared/tenant";

/** Grupos de nivel que genera `/admin/generate` cuando el request no los acota. */
export const DEFAULT_LEVEL_GROUPS = ["alfa_delta", "sigma", "omega"] as const;

/**
 * Niveles que materializa cada grupo. kairos va ÚLTIMO en alfa_delta a
 * propósito: alfa se genera primero y define los formatos compartidos del día
 * (ver el comentario WR-01 en `AdminSessionService.generateWeek`).
 */
export function memberLevelsForLevelGroup(levelGroup: string): ExerciseLevel[] {
  if (levelGroup === "alfa_delta") return ["alfa", "delta", "kairos"];
  if (levelGroup === "sigma") return ["sigma"];
  return ["omega", "spartan"];
}

/**
 * Modo efectivo de un día: el override del request gana sobre el default de
 * `day_modes`; sin ninguno, "regular".
 */
export function resolveDayMode(
  day: string,
  requestModes: Record<string, string>,
  dayModeMap: ReadonlyMap<number, string>,
): string {
  const dayNumber = DAY_NAME_TO_NUMBER[day];
  return (
    requestModes[day] ??
    (dayNumber ? (dayModeMap.get(dayNumber) ?? "regular") : "regular")
  );
}

export interface RegenerateScope {
  week: number;
  days?: string[];
  levelGroups?: string[];
  dayModes?: Record<string, string>;
}

/**
 * Un objetivo de borrado por día del alcance:
 *   - `wholeDay`: el día pasa a ROM → caen TODAS las sesiones de la plani de
 *     ese (semana, día), no solo las de los niveles pedidos.
 *   - `dayIds`: caen solo esas sesiones (`W{semana}-{día}-{nivel}`).
 */
export type RegenerateTarget =
  | { day: string; mode: string; wholeDay: true }
  | { day: string; mode: string; wholeDay: false; dayIds: string[] };

export function resolveRegenerateTargets(
  scope: RegenerateScope,
  dayModeMap: ReadonlyMap<number, string>,
): RegenerateTarget[] {
  const days = scope.days ?? [...TRAINING_DAYS];
  const levelGroups = scope.levelGroups ?? [...DEFAULT_LEVEL_GROUPS];
  const requestModes = scope.dayModes ?? {};

  return days.map((day): RegenerateTarget => {
    const mode = resolveDayMode(day, requestModes, dayModeMap);
    if (mode === "rom") {
      return { day, mode, wholeDay: true };
    }
    const dayIds = levelGroups.flatMap((levelGroup) =>
      memberLevelsForLevelGroup(levelGroup).map(
        (memberLevel) => `W${scope.week}-${day}-${memberLevel}`,
      ),
    );
    return { day, mode, wholeDay: false, dayIds };
  });
}

export interface RegenerateImpact {
  /** Sesiones que existen hoy y se borrarían. */
  sessions: number;
  /** De esas, las que ya están aprobadas (las ven la TV y la app). */
  approved: number;
  /** De esas, las que tienen al menos un cambio hecho a mano. */
  editedSessions: number;
  /**
   * Cambios hechos a mano que se perderían. No cuenta `initium_sync`: es el
   * espejo automático de UNA edición del INITIUM en los demás niveles del día.
   */
  manualEdits: number;
  /** Días con al menos una sesión afectada, en orden de semana. */
  days: string[];
  /** day_id de cada sesión afectada (para el registro de auditoría). */
  dayIds: string[];
}

const EMPTY_IMPACT: RegenerateImpact = {
  sessions: 0,
  approved: 0,
  editedSessions: 0,
  manualEdits: 0,
  days: [],
  dayIds: [],
};

export async function getRegenerateImpact(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  scope: RegenerateScope,
): Promise<RegenerateImpact> {
  const dayModeRows = await db
    .select({
      dayOfWeek: schema.dayModes.dayOfWeek,
      sessionMode: schema.dayModes.sessionMode,
    })
    .from(schema.dayModes)
    .where(tenantWhere(schema.dayModes, ctx));
  const dayModeMap = new Map(
    dayModeRows.map((r) => [r.dayOfWeek, r.sessionMode]),
  );

  const targets = resolveRegenerateTargets(scope, dayModeMap);

  const wholeDays = targets.filter((t) => t.wholeDay).map((t) => t.day);
  const dayIds = targets.flatMap((t) => (t.wholeDay ? [] : t.dayIds));

  const targetConditions: SQL[] = [];
  if (wholeDays.length > 0) {
    targetConditions.push(inArray(schema.sessions.day, wholeDays));
  }
  if (dayIds.length > 0) {
    targetConditions.push(inArray(schema.sessions.dayId, dayIds));
  }
  if (targetConditions.length === 0) return { ...EMPTY_IMPACT };

  // goal_plan_type IS NULL: los planes por objetivo (`GP-...`) son curados por
  // socio y `generateWeek` nunca los toca.
  const sessionRows = await db
    .select({
      id: schema.sessions.id,
      dayId: schema.sessions.dayId,
      day: schema.sessions.day,
      status: schema.sessions.status,
    })
    .from(schema.sessions)
    .where(
      and(
        tenantWhere(schema.sessions, ctx),
        eq(schema.sessions.week, scope.week),
        isNull(schema.sessions.goalPlanType),
        or(...targetConditions),
      ),
    );

  if (sessionRows.length === 0) return { ...EMPTY_IMPACT };

  const editRows = await db
    .select({ sessionId: schema.sessionEditLogs.sessionId })
    .from(schema.sessionEditLogs)
    .where(
      and(
        tenantWhere(schema.sessionEditLogs, ctx),
        inArray(
          schema.sessionEditLogs.sessionId,
          sessionRows.map((s) => s.id),
        ),
        ne(schema.sessionEditLogs.action, "initium_sync"),
      ),
    );

  const affectedDays = new Set(sessionRows.map((s) => s.day));

  return {
    sessions: sessionRows.length,
    approved: sessionRows.filter((s) => s.status === "approved").length,
    editedSessions: new Set(editRows.map((e) => e.sessionId)).size,
    manualEdits: editRows.length,
    days: TRAINING_DAYS.filter((day) => affectedDays.has(day)),
    dayIds: sessionRows.map((s) => s.dayId).sort(),
  };
}
