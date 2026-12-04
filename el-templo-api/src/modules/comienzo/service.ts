// Module: comienzo — servicio de El comienzo (fase 222.1, plan 03)
//
// Calcula el estado de la tarjeta de un alumno. Todas las reglas viven acá y en `rules.ts`: la app
// solo dibuja lo que manda el servidor.
//
// - D-03: el avance (secciones leídas) se guarda por alumno en `member_profiles`.
// - D-04: las secciones van de a una y en orden; la siguiente se abre con una clase más (DP-2).
// - D-05: sin clases no hay avance: seis meses sin venir siguen en la misma sección.
// - D-06: las clases se cuentan desde la primera paga o la primera Wellhub, sin las de una sesión
//   de prueba (la misma regla de la 222, `accionables/member-start.ts`).
// - D-07: el cierre se marca una sola vez y no se pisa.
// - D-10: terminar la VII suma `AURA_AMOUNTS.comienzo` una sola vez.
// - D-11 / D-12: solo la ve el rol `member` con inicio desde la fecha de corte (DP-4).
// - DP-5: el +20 nace en la misma transacción que la VII leída; si el Aura falla por algo que no
//   es clave duplicada no se guarda nada y la VII se puede volver a leer.
// - DP-14: las clases se cuentan sin tope de fecha (a diferencia de la 222, que corta en el día de
//   la clase).
//
// Privacidad: el alumno sale SIEMPRE del token (`ComienzoViewer`). Nunca se lee ni se escribe el
// avance de otra persona. Todas las consultas llevan `tenantWhere` literal.

import { and, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { AURA_AMOUNTS } from "../aura/amounts";
import {
  countClassesSinceStart,
  loadFirstStartDates,
  loadTrialBookingRows,
  trialSlotKey,
} from "../accionables/member-start";
import { isModuleEnabled } from "../shared/module-flags";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  COMIENZO_SECTION_COUNT,
  isComienzoEligible,
  resolveComienzoProgress,
} from "./rules";
import { loadComienzoDesde } from "./settings";
import {
  COMIENZO_NOT_ELIGIBLE,
  type ComienzoState,
  type ComienzoViewer,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Lo que se necesita de un alumno elegible para armar su estado. */
interface ComienzoFacts {
  readCount: number;
  classesAtLastRead: number | null;
  closedAt: Date | null;
  /** Clases desde el inicio; 0 si ya terminó (no hace falta contarlas, DP-14). */
  classes: number;
  gamification: boolean;
}

/** Un instante que se escribe en un `TIMESTAMP`: se recorta al segundo. */
function toSecond(now: Date): Date {
  return new Date(Math.floor(now.getTime() / 1000) * 1000);
}

/**
 * Los datos del alumno, o `null` si no tiene El comienzo. Orden de los chequeos, sin consultas de
 * más: rol distinto de `member` → null sin consultar; sin fecha de corte → null; sin inicio o con
 * inicio anterior a la fecha de corte → null.
 */
async function loadComienzoFacts(
  db: DbInstance,
  ctx: TenantContext,
  viewer: ComienzoViewer,
  log?: FastifyBaseLogger,
): Promise<ComienzoFacts | null> {
  if (viewer.role !== "member") return null;
  const desde = await loadComienzoDesde(db, ctx, log);
  if (desde === null) return null;

  const starts = await loadFirstStartDates(db, ctx, [viewer.userId], {
    wellhubThrough: null,
  });
  const start = starts.get(viewer.userId) ?? null;
  if (
    !isComienzoEligible({ role: viewer.role, firstStartDate: start, desde })
  ) {
    return null;
  }

  const [profile] = await db
    .select({
      readCount: schema.memberProfiles.comienzoReadCount,
      classesAtLastRead: schema.memberProfiles.comienzoClassesAtLastRead,
      closedAt: schema.memberProfiles.comienzoClosedAt,
    })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, viewer.userId),
      ),
    )
    .limit(1);
  const readCount = profile?.readCount ?? 0;

  let classes = 0;
  if (start !== null && readCount < COMIENZO_SECTION_COUNT) {
    const trialRows = await loadTrialBookingRows(db, ctx, [viewer.userId], {
      through: null,
    });
    const trialSlots = new Set(
      trialRows.map((row) =>
        trialSlotKey(row.memberId, row.scheduleId, row.date),
      ),
    );
    const counted = await countClassesSinceStart(
      db,
      ctx,
      new Map([[viewer.userId, start]]),
      trialSlots,
      { before: null },
    );
    classes = counted.get(viewer.userId) ?? 0;
  }

  const gamification = await isModuleEnabled(
    ctx.tenantId,
    "templo-gamification",
    db,
  );

  return {
    readCount,
    classesAtLastRead: profile?.classesAtLastRead ?? null,
    closedAt: profile?.closedAt ?? null,
    classes,
    gamification,
  };
}

/** El estado de la tarjeta; quien no la tiene recibe `COMIENZO_NOT_ELIGIBLE` (sin avance). */
export async function getComienzoState(
  db: DbInstance,
  ctx: TenantContext,
  viewer: ComienzoViewer,
  log?: FastifyBaseLogger,
): Promise<ComienzoState> {
  const facts = await loadComienzoFacts(db, ctx, viewer, log);
  if (facts === null) return { ...COMIENZO_NOT_ELIGIBLE };
  const progress = resolveComienzoProgress({
    readCount: facts.readCount,
    classesAtLastRead: facts.classesAtLastRead,
    classesNow: facts.classes,
  });
  return {
    eligible: true,
    readCount: progress.readCount,
    current: progress.current,
    currentReady: progress.currentReady,
    completed: progress.completed,
    closed: facts.closedAt !== null,
    auraAmount: facts.gamification ? AURA_AMOUNTS.comienzo : null,
  };
}
