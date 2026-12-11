// Module: share — lectura de las sesiones de un alumno en una ventana de fechas (fase 225.1, plan 01)
//
// La ÚNICA lectura de `completed_sessions` por rango: la usan el resumen del año
// (`year-summary.ts`, con `YEAR_WINDOW`) y las piezas de semana y mes (`period-summary.ts`).
// Salen la fecha, el nivel y el día de cada check-in: el nivel y el día alimentan el cálculo de
// ejercicios (`LevelRow`). Sesiones = fechas distintas de estas filas (la definición de Mi Templo).
//
// Tenancy (T-225.1-01): `tenantWhere` y el filtro por el propio alumno. La consulta se MOVIÓ de
// `loadYearSummary` sin cambiarla: solo la ventana pasó a ser un parámetro.
//
// NO importa `year-summary.ts`, `year-exercises.ts` ni `year-percent.ts` (el primero importa este
// archivo: se armaría un ciclo), ni `service.ts`.

import { and, eq, gte, lte } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { DbInstance } from "./year-db";
import type { LevelRow } from "./year-exercise-rules";
import type { DateWindow } from "./year-summary-rules";

const { completedSessions } = schema;

/** Fecha, nivel y día de cada sesión completada del alumno dentro de la ventana (bordes incluidos). */
export async function loadSessionRows(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  window: DateWindow,
): Promise<LevelRow[]> {
  return db
    .select({
      date: completedSessions.date,
      level: completedSessions.sessionLevel,
      dayId: completedSessions.dayId,
    })
    .from(completedSessions)
    .where(
      and(
        tenantWhere(completedSessions, ctx),
        eq(completedSessions.userId, userId),
        gte(completedSessions.date, window.firstDay),
        lte(completedSessions.date, window.lastDay),
      ),
    );
}
