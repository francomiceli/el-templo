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

import { and, eq, isNull } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { AURA_AMOUNTS } from "../aura/amounts";
import { AuraService } from "../aura/service";
import {
  countClassesSinceStart,
  loadFirstStartDates,
  loadTrialBookingRows,
  trialSlotKey,
} from "../accionables/member-start";
import { ConflictError, NotFoundError } from "../shared/errors";
import { isModuleEnabled } from "../shared/module-flags";
import { isDuplicateKeyError } from "../shared/sql-errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  COMIENZO_SECTION_COUNT,
  decideComienzoRead,
  isComienzoEligible,
  resolveComienzoProgress,
} from "./rules";
import { loadComienzoDesde } from "./settings";
import {
  COMIENZO_AURA_REFERENCE,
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

/**
 * El alumno termina de leer la sección `section`. El servidor decide (T-222.1-07): una sección ya
 * leída no escribe, una adelantada o todavía cerrada da `ConflictError` sin tocar nada, y la
 * pendiente abierta avanza.
 *
 * Las clases se cuentan FUERA de la transacción (la consulta no necesita el candado), y la fila de
 * `member_profiles` se asegura también afuera (WR-06: un INSERT de clave nueva dentro de la transacción
 * daba deadlock entre dos primeras lecturas). Adentro: se relee la fila con `FOR UPDATE` y se decide con
 * lo leído, así dos lecturas a la vez de la misma sección se serializan y la segunda ve `already-read`.
 *
 * Al completar la VII y con `templo-gamification` prendido, el +20 nace en la MISMA transacción
 * (DP-5). Tiene dos defensas independientes: la fila bloqueada (la segunda lectura no premia) y el
 * UNIQUE del ledger (`reference_id` = alumno). Una clave duplicada se toma y se sigue (un premio
 * anterior quedó en el libro); cualquier otro error se propaga y deshace todo.
 *
 * @throws NotFoundError si el alumno no tiene El comienzo; ConflictError si la sección no está abierta.
 */
export async function markComienzoSectionRead(
  db: DbInstance,
  ctx: TenantContext,
  viewer: ComienzoViewer,
  section: number,
  opts: { skipMusculos: boolean },
  log?: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<ComienzoState> {
  const facts = await loadComienzoFacts(db, ctx, viewer, log);
  if (facts === null) {
    throw new NotFoundError("El comienzo no está disponible para esta cuenta");
  }
  const { userId } = viewer;
  const completedAt = toSecond(now);

  // La fila se asegura ANTES de abrir la transacción, en su propio autocommit (WR-06). Dos primeras
  // lecturas a la vez, con el INSERT adentro de la transacción, se cruzaban por los candados de la
  // clave nueva y MySQL abortaba una con el error 1213 (deadlock). Así el INSERT dura una sentencia y no
  // retiene nada: adentro la fila ya existe y el único candado es el del `FOR UPDATE`. Sin mirar
  // `affectedRows` (mysql2 usa FOUND_ROWS).
  await db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx, { userId }))
    .onDuplicateKeyUpdate({ set: { userId } });

  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        readCount: schema.memberProfiles.comienzoReadCount,
        classesAtLastRead: schema.memberProfiles.comienzoClassesAtLastRead,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, ctx),
          eq(schema.memberProfiles.userId, userId),
        ),
      )
      .limit(1)
      .for("update");
    if (!row) {
      throw new Error("No se pudo asegurar la fila de member_profiles");
    }

    const progress = resolveComienzoProgress({
      readCount: row.readCount,
      classesAtLastRead: row.classesAtLastRead,
      classesNow: facts.classes,
    });
    const decision = decideComienzoRead(progress, section, opts.skipMusculos);
    if (decision.kind === "already-read") return;
    if (decision.kind === "ahead" || decision.kind === "locked") {
      throw new ConflictError("Esa sección todavía no está habilitada");
    }

    await tx
      .update(schema.memberProfiles)
      .set({
        comienzoReadCount: decision.newReadCount,
        comienzoClassesAtLastRead: facts.classes,
        ...(decision.completes ? { comienzoCompletedAt: completedAt } : {}),
      })
      .where(
        and(
          tenantWhere(schema.memberProfiles, ctx),
          eq(schema.memberProfiles.userId, userId),
        ),
      );

    if (decision.completes && facts.gamification) {
      try {
        await new AuraService(db).awardInTransaction(tx, ctx, {
          userId,
          sourceType: "comienzo",
          referenceType: COMIENZO_AURA_REFERENCE,
          referenceId: userId,
          amount: AURA_AMOUNTS.comienzo,
          description: "Terminaste Tu camino empieza acá",
        });
      } catch (err: unknown) {
        const { isDuplicate } = isDuplicateKeyError(err);
        if (!isDuplicate) throw err;
        log?.info(
          { userId },
          "El Aura de El comienzo ya estaba en el libro: se sigue sin acreditar de nuevo",
        );
      }
    }
  });

  return getComienzoState(db, ctx, viewer, log);
}

/**
 * El alumno vio el cierre: la tarjeta deja de dibujarse (D-07). Se estampa una sola vez; un
 * segundo cierre no pisa la marca.
 *
 * @throws NotFoundError si no tiene El comienzo; ConflictError si todavía no terminó.
 */
export async function markComienzoClosed(
  db: DbInstance,
  ctx: TenantContext,
  viewer: ComienzoViewer,
  log?: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<ComienzoState> {
  const facts = await loadComienzoFacts(db, ctx, viewer, log);
  if (facts === null) {
    throw new NotFoundError("El comienzo no está disponible para esta cuenta");
  }
  if (facts.readCount < COMIENZO_SECTION_COUNT) {
    throw new ConflictError("El comienzo todavía no está terminado");
  }
  await db
    .update(schema.memberProfiles)
    .set({ comienzoClosedAt: toSecond(now) })
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, viewer.userId),
        isNull(schema.memberProfiles.comienzoClosedAt),
      ),
    );
  return getComienzoState(db, ctx, viewer, log);
}
