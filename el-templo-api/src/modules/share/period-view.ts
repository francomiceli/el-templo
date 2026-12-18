// Module: share — la semana que se ofrece y el último mes cerrado para la tarjeta de Ágora (fase 227, plan 06)
//
// `GET /api/members/share/period` alimenta la tarjeta «Tu resumen» de Ágora con una sola llamada
// (D-09): para cada período, cuántas sesiones tuvo el alumno, hasta cuatro líneas de ejercicios y
// si ya lo compartió. Solo hechos: los textos viven en la app.
//
// - D-10: el mes cerrado se devuelve TODO el mes siguiente. Acá no se mira `monthNoticeIsOpen`
//   (el corte del día 10 es del aviso, no de la tarjeta).
// - D-04, D-11: por debajo del mínimo (semana 2, mes 4) el período viene como `null`; si los dos
//   son `null` la app no muestra la tarjeta.
// - D-09: un período ya presentado o compartido sigue viniendo (`stopIfSeen: false`), con
//   `shared` para que la tarjeta lo muestre en estado compartido.
//
// Importaciones: NO importa `service.ts`, `piece-kinds.ts` ni `splash-providers.ts`; lo vigila
// `test/unit/share-achievement-imports.test.ts`.

import { SHARE_PIECE_AURA } from "../aura/amounts";
import type { TenantContext } from "../shared/tenant";
import { loadOfferedPeriod, type OfferedPeriod } from "./period-summary";
import type { DbInstance } from "./year-db";
import type { ExerciseLine } from "./year-exercise-lines";
import { branchToday } from "./year-summary";

/** Un período para la tarjeta: lo que se dibuja y si ya se compartió. */
export interface SharePeriodItem {
  /** YYYYMMDD (el lunes) para la semana, YYYYMM para el mes. */
  ref: number;
  start: string;
  end: string;
  sessions: number;
  /** Las fechas con sesión del período ('YYYY-MM-DD'). Las apps anteriores lo ignoran. */
  days: string[];
  exercises: ExerciseLine[];
  shared: boolean;
}

export interface SharePeriodView {
  /** La fecha local de la sede del alumno. */
  today: string;
  /** Lo que suma compartir una semana o un mes; null con la gamificación apagada. */
  auraPerShare: number | null;
  week: SharePeriodItem | null;
  month: SharePeriodItem | null;
}

/** Pura: descarta `kind` y `presented` (la tarjeta no usa «ya se vio»). */
export function toPeriodItem(
  period: OfferedPeriod | null,
): SharePeriodItem | null {
  if (period === null) return null;
  return {
    ref: period.ref,
    start: period.start,
    end: period.end,
    sessions: period.sessions,
    days: period.days,
    exercises: period.exercises,
    shared: period.shared,
  };
}

/**
 * La semana que se ofrece (desde su viernes) y el último mes cerrado del alumno. El alumno ya
 * tiene que haber pasado la puerta de `resolveSharingViewer`: acá solo se lee. `gamification` lo decide quien llama
 * (módulo `templo-gamification` del gimnasio).
 */
export async function loadSharePeriodView(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  gamification: boolean,
): Promise<SharePeriodView> {
  const today = await branchToday(db, ctx, userId);
  const [week, month] = await Promise.all([
    loadOfferedPeriod(db, ctx, userId, "week", today, { stopIfSeen: false }),
    loadOfferedPeriod(db, ctx, userId, "month", today, { stopIfSeen: false }),
  ]);
  return {
    today,
    auraPerShare: gamification ? SHARE_PIECE_AURA.week : null,
    week: toPeriodItem(week),
    month: toPeriodItem(month),
  };
}
