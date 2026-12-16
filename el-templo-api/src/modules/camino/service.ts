// Module: camino — servicio de Tu camino nuevo "Tu primer mes" (fase 228, plan 05)
//
// Calcula el estado de la tarjeta de un alumno y escribe sus pasos. Las reglas viven en `rules.ts`:
// la app solo dibuja lo que manda el servidor.
//
// - T-01 / T-04: entrar al camino nuevo se estampa UNA vez (`camino2_entered_at`) y es permanente.
// - T-05: con el encendido apagado nadie nuevo entra; quien ya entró sigue, sin splash.
// - T-07: la tarjeta con ping pongs la ve quien entró o empieza desde la fecha de corte.
// - T-08: el avance vive en `camino_steps`, una fila por paso.
// - T-10: el splash se ofrece una sola vez.
// - T-23: el ping pong N se habilita con N-1 clases (misma cuenta de clases que El comienzo).
// - F-01: la fecha de alta no cuenta para entrar. F-02: saltear no frena el siguiente paso.
// - R-01: `resolveCaminoAuthInfo` NUNCA lanza: ante un error el alumno sigue como en la API vieja.
//
// Privacidad: el alumno sale SIEMPRE del token (`CaminoViewer`). Nunca se lee ni se escribe el
// avance de otra persona. Todas las consultas llevan `tenantWhere` literal.

import { and, asc, eq, isNull } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { AURA_AMOUNTS } from "../aura/amounts";
import { AuraService, type AuraTx } from "../aura/service";
import {
  countClassesSinceStart,
  loadFirstStartDates,
  loadTrialBookingRows,
  trialSlotKey,
} from "../accionables/member-start";
import { COMIENZO_AURA_REFERENCE } from "../comienzo/types";
import type { PainPoint } from "../onboarding/types";
import { ConflictError, NotFoundError } from "../shared/errors";
import { isModuleEnabled } from "../shared/module-flags";
import { isDuplicateKeyError } from "../shared/sql-errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  CAMINO_GOALS,
  CAMINO_PAIN_POINTS,
  CAMINO_STEP_COUNT,
  decideCaminoMode,
  decideCaminoStepWrite,
  isPrimerMesOn,
  isSplashPending,
  resolveCaminoCard,
  resolveCaminoSteps,
  type CaminoCardKind,
  type CaminoGoal,
  type CaminoMode,
  type CaminoStepRow,
  type CaminoStepStatus,
  type CaminoStepView,
  type PrimerMesConfig,
} from "./rules";
import { loadPrimerMesConfig } from "./settings";
import {
  CAMINO_AUTH_FALLBACK,
  CAMINO_FIRST_STEP_AURA_REFERENCE,
  type CaminoAuthInfo,
  type CaminoState,
  type CaminoViewer,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Un instante que se escribe en un `TIMESTAMP`: se recorta al segundo. */
function toSecond(now: Date): Date {
  return new Date(Math.floor(now.getTime() / 1000) * 1000);
}

interface CaminoProfileMarks {
  onboardingCompletedAt: Date | null;
  camino2EnteredAt: Date | null;
  camino2SplashOfferedAt: Date | null;
  caminoGoal: string | null;
}

/** Las marcas de `member_profiles` del alumno; sin fila = todo null. */
async function loadProfileMarks(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<CaminoProfileMarks> {
  const [row] = await db
    .select({
      onboardingCompletedAt: schema.memberProfiles.onboardingCompletedAt,
      camino2EnteredAt: schema.memberProfiles.camino2EnteredAt,
      camino2SplashOfferedAt: schema.memberProfiles.camino2SplashOfferedAt,
      caminoGoal: schema.memberProfiles.caminoGoal,
    })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, userId),
      ),
    )
    .limit(1);
  return (
    row ?? {
      onboardingCompletedAt: null,
      camino2EnteredAt: null,
      camino2SplashOfferedAt: null,
      caminoGoal: null,
    }
  );
}

/** Las filas de `camino_steps` del alumno. */
async function loadStepRows(
  db: DbInstance | AuraTx,
  ctx: TenantContext,
  userId: number,
): Promise<CaminoStepRow[]> {
  return db
    .select({
      step: schema.caminoSteps.step,
      offeredAt: schema.caminoSteps.offeredAt,
      skippedAt: schema.caminoSteps.skippedAt,
      completedAt: schema.caminoSteps.completedAt,
    })
    .from(schema.caminoSteps)
    .where(
      and(
        tenantWhere(schema.caminoSteps, ctx),
        eq(schema.caminoSteps.userId, userId),
      ),
    )
    .orderBy(asc(schema.caminoSteps.step));
}

/** Cuántas clases hizo el alumno desde su inicio (misma cuenta que El comienzo, sin tope). */
async function countClasses(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  start: string,
): Promise<number> {
  const trialRows = await loadTrialBookingRows(db, ctx, [userId], {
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
    new Map([[userId, start]]),
    trialSlots,
    { before: null },
  );
  return counted.get(userId) ?? 0;
}

interface CaminoFacts {
  cfg: PrimerMesConfig;
  on: boolean;
  mode: CaminoMode;
  card: CaminoCardKind;
  marks: CaminoProfileMarks;
  rows: CaminoStepRow[];
  completedCount: number;
  classes: number;
  steps: CaminoStepView[];
  gamification: boolean;
}

/** Los datos del alumno para armar su estado. Rol distinto de `member` → no consulta clases ni pasos. */
async function loadCaminoFacts(
  db: DbInstance,
  ctx: TenantContext,
  viewer: CaminoViewer,
  log?: FastifyBaseLogger,
): Promise<CaminoFacts> {
  const cfg = await loadPrimerMesConfig(db, ctx, log);
  const on = isPrimerMesOn(cfg);
  const marks = await loadProfileMarks(db, ctx, viewer.userId);
  const { mode } = decideCaminoMode({
    role: viewer.role,
    onboardingCompletedAt: marks.onboardingCompletedAt,
    caminoEnteredAt: marks.camino2EnteredAt,
    on,
  });

  let rows: CaminoStepRow[] = [];
  let completedCount = 0;
  let start: string | null = null;
  if (viewer.role === "member") {
    rows = await loadStepRows(db, ctx, viewer.userId);
    completedCount = resolveCaminoSteps({ classesSinceStart: 0, rows }).filter(
      (v) => v.status === "completado",
    ).length;
    const starts = await loadFirstStartDates(db, ctx, [viewer.userId], {
      wellhubThrough: null,
    });
    start = starts.get(viewer.userId) ?? null;
  }

  const card = resolveCaminoCard({
    mode,
    role: viewer.role,
    firstStartDate: start,
    cfg,
    completedCount,
  });

  let classes = 0;
  if (card === "pingpong" && start !== null && completedCount < 7) {
    classes = await countClasses(db, ctx, viewer.userId, start);
  }
  const steps = resolveCaminoSteps({ classesSinceStart: classes, rows });
  const gamification = await isModuleEnabled(
    ctx.tenantId,
    "templo-gamification",
    db,
  );
  return {
    cfg,
    on,
    mode,
    card,
    marks,
    rows,
    completedCount,
    classes,
    steps,
    gamification,
  };
}

function stepStatus(
  steps: readonly CaminoStepView[],
  step: number,
): CaminoStepStatus {
  return steps.find((v) => v.step === step)?.status ?? "disponible";
}

/**
 * Entrada al camino nuevo para el login y `/me`. Con `opts.stamp` estampa `camino2_entered_at`
 * (una sola vez, sin pisar). NUNCA lanza (R-01): ante un error devuelve el modo viejo.
 */
export async function resolveCaminoAuthInfo(
  db: DbInstance,
  ctx: TenantContext,
  user: { id: number; role: string },
  opts: { stamp: boolean },
  log?: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<CaminoAuthInfo> {
  try {
    const cfg = await loadPrimerMesConfig(db, ctx, log);
    const on = isPrimerMesOn(cfg);
    let marks = await loadProfileMarks(db, ctx, user.id);
    let decision = decideCaminoMode({
      role: user.role,
      onboardingCompletedAt: marks.onboardingCompletedAt,
      caminoEnteredAt: marks.camino2EnteredAt,
      on,
    });
    if (decision.stamp && opts.stamp) {
      await db
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx, { userId: user.id }))
        .onDuplicateKeyUpdate({ set: { userId: user.id } });
      await db
        .update(schema.memberProfiles)
        .set({ camino2EnteredAt: toSecond(now) })
        .where(
          and(
            tenantWhere(schema.memberProfiles, ctx),
            eq(schema.memberProfiles.userId, user.id),
            isNull(schema.memberProfiles.camino2EnteredAt),
          ),
        );
      marks = await loadProfileMarks(db, ctx, user.id);
      decision = decideCaminoMode({
        role: user.role,
        onboardingCompletedAt: marks.onboardingCompletedAt,
        caminoEnteredAt: marks.camino2EnteredAt,
        on,
      });
    }
    let step1: CaminoStepStatus = "disponible";
    if (decision.mode === "nuevo" && user.role === "member") {
      const rows = await loadStepRows(db, ctx, user.id);
      step1 = stepStatus(
        resolveCaminoSteps({ classesSinceStart: 0, rows }),
        1,
      );
    }
    return {
      mode: decision.mode,
      splashPending: isSplashPending({
        mode: decision.mode,
        on,
        splashOfferedAt: marks.camino2SplashOfferedAt,
        step1,
      }),
      on,
    };
  } catch (err: unknown) {
    log?.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "camino: no se pudo resolver la entrada, sigue como viejo",
    );
    return { ...CAMINO_AUTH_FALLBACK };
  }
}

/** El estado de la tarjeta. NO estampa nada (solo `resolveCaminoAuthInfo` con `stamp` estampa). */
export async function getCaminoState(
  db: DbInstance,
  ctx: TenantContext,
  viewer: CaminoViewer,
  log?: FastifyBaseLogger,
): Promise<CaminoState> {
  const facts = await loadCaminoFacts(db, ctx, viewer, log);
  const eligible = facts.card === "pingpong";
  const steps: CaminoStepView[] = eligible
    ? facts.steps
    : facts.steps.map((v) => ({ step: v.step, status: "bloqueado" as const }));
  const goal = CAMINO_GOALS.find((g) => g === facts.marks.caminoGoal) ?? null;
  return {
    eligible,
    mode: facts.mode,
    on: facts.on,
    card: facts.card,
    steps,
    completedCount: facts.completedCount,
    completed: facts.completedCount === CAMINO_STEP_COUNT,
    goal,
    aura: facts.gamification
      ? { firstStep: AURA_AMOUNTS.onboarding, complete: AURA_AMOUNTS.comienzo }
      : { firstStep: null, complete: null },
    auraAwarded: 0,
  };
}

/** Asegura la fila de `member_profiles` FUERA de la transacción (WR-06: evita el deadlock de la clave nueva). */
async function ensureProfileRow(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<void> {
  await db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx, { userId }))
    .onDuplicateKeyUpdate({ set: { userId } });
}

/**
 * El Aura del camino nuevo (§3.5), dentro de la transacción del paso. `first_step`: +5 salvo que el
 * alumno ya tenga CUALQUIER `onboarding_completion` (cuestionario viejo incluido). `complete`: +20 con
 * la misma referencia que El comienzo viejo (una sola vez en la vida). Clave duplicada → 0; otro error → rollback.
 */
async function awardCaminoAuraInTx(
  db: DbInstance,
  tx: AuraTx,
  ctx: TenantContext,
  userId: number,
  kind: "first_step" | "complete",
  log?: FastifyBaseLogger,
): Promise<number> {
  if (kind === "first_step") {
    const [previous] = await tx
      .select({ id: schema.auraTransactions.id })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, ctx),
          eq(schema.auraTransactions.userId, userId),
          eq(schema.auraTransactions.sourceType, "onboarding_completion"),
        ),
      )
      .limit(1);
    if (previous) return 0;
  }
  const input =
    kind === "first_step"
      ? {
          userId,
          sourceType: "onboarding_completion" as const,
          referenceType: CAMINO_FIRST_STEP_AURA_REFERENCE,
          referenceId: userId,
          amount: AURA_AMOUNTS.onboarding,
          description: "Completaste tu primer paso",
        }
      : {
          userId,
          sourceType: "comienzo" as const,
          referenceType: COMIENZO_AURA_REFERENCE,
          referenceId: userId,
          amount: AURA_AMOUNTS.comienzo,
          description: "Completaste Tu camino",
        };
  try {
    await new AuraService(db).awardInTransaction(tx, ctx, input);
    return input.amount;
  } catch (err: unknown) {
    const { isDuplicate } = isDuplicateKeyError(err);
    if (!isDuplicate) throw err;
    log?.info(
      { userId, kind },
      "El Aura del camino ya estaba en el libro: se sigue sin acreditar de nuevo",
    );
    return 0;
  }
}

/**
 * Completa un paso. El servidor decide con `decideCaminoStepWrite`: bloqueado o fuera de rango da
 * `ConflictError` sin crear filas, uno ya completado no escribe (idempotente). `goal` solo se guarda con
 * el paso 1 y `painPoint` solo con el 3; en otro paso se ignoran. El Aura nace en la misma transacción.
 *
 * @throws NotFoundError si el alumno no tiene el camino; ConflictError si el paso no está habilitado.
 */
export async function completeCaminoStep(
  db: DbInstance,
  ctx: TenantContext,
  viewer: CaminoViewer,
  step: number,
  body: { goal?: CaminoGoal; painPoint?: PainPoint },
  log?: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<CaminoState> {
  const facts = await loadCaminoFacts(db, ctx, viewer, log);
  if (facts.card !== "pingpong") {
    throw new NotFoundError("Tu camino no está disponible para esta cuenta");
  }
  const { userId } = viewer;
  const early = decideCaminoStepWrite(facts.steps, step, "complete");
  if (early.kind === "invalid" || early.kind === "locked") {
    throw new ConflictError("Ese paso todavía no está habilitado");
  }
  let auraAwarded = 0;
  if (early.kind === "apply") {
    await ensureProfileRow(db, ctx, userId);
    await db
      .insert(schema.caminoSteps)
      .values(tenantValues(ctx, { userId, step }))
      .onDuplicateKeyUpdate({ set: { userId } });

    await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          step: schema.caminoSteps.step,
          offeredAt: schema.caminoSteps.offeredAt,
          skippedAt: schema.caminoSteps.skippedAt,
          completedAt: schema.caminoSteps.completedAt,
        })
        .from(schema.caminoSteps)
        .where(
          and(
            tenantWhere(schema.caminoSteps, ctx),
            eq(schema.caminoSteps.userId, userId),
          ),
        )
        .orderBy(asc(schema.caminoSteps.step))
        .for("update");
      const steps = resolveCaminoSteps({
        classesSinceStart: facts.classes,
        rows,
      });
      const decision = decideCaminoStepWrite(steps, step, "complete");
      if (decision.kind === "already") return;
      if (decision.kind !== "apply") {
        throw new ConflictError("Ese paso todavía no está habilitado");
      }

      await tx
        .update(schema.caminoSteps)
        .set({ completedAt: toSecond(now) })
        .where(
          and(
            tenantWhere(schema.caminoSteps, ctx),
            eq(schema.caminoSteps.userId, userId),
            eq(schema.caminoSteps.step, step),
          ),
        );
      if (step === 1 && body.goal && CAMINO_GOALS.includes(body.goal)) {
        await tx
          .update(schema.memberProfiles)
          .set({ caminoGoal: body.goal })
          .where(
            and(
              tenantWhere(schema.memberProfiles, ctx),
              eq(schema.memberProfiles.userId, userId),
            ),
          );
      }
      if (
        step === 3 &&
        body.painPoint &&
        CAMINO_PAIN_POINTS.includes(body.painPoint)
      ) {
        await tx
          .update(schema.memberProfiles)
          .set({ painPoint: body.painPoint })
          .where(
            and(
              tenantWhere(schema.memberProfiles, ctx),
              eq(schema.memberProfiles.userId, userId),
            ),
          );
      }
      if (facts.gamification) {
        if (step === 1) {
          auraAwarded += await awardCaminoAuraInTx(
            db,
            tx,
            ctx,
            userId,
            "first_step",
            log,
          );
        }
        if (decision.completesAll) {
          auraAwarded += await awardCaminoAuraInTx(
            db,
            tx,
            ctx,
            userId,
            "complete",
            log,
          );
        }
      }
    });
  }
  return { ...(await getCaminoState(db, ctx, viewer, log)), auraAwarded };
}

/**
 * Saltea un paso (no frena el siguiente, F-02). Uno ya completado o ya salteado no cambia.
 *
 * @throws NotFoundError si no tiene el camino; ConflictError si el paso no está habilitado.
 */
export async function skipCaminoStep(
  db: DbInstance,
  ctx: TenantContext,
  viewer: CaminoViewer,
  step: number,
  now: Date = new Date(),
  log?: FastifyBaseLogger,
): Promise<CaminoState> {
  const facts = await loadCaminoFacts(db, ctx, viewer, log);
  if (facts.card !== "pingpong") {
    throw new NotFoundError("Tu camino no está disponible para esta cuenta");
  }
  const { userId } = viewer;
  const early = decideCaminoStepWrite(facts.steps, step, "skip");
  if (early.kind === "invalid" || early.kind === "locked") {
    throw new ConflictError("Ese paso todavía no está habilitado");
  }
  if (early.kind === "apply") {
    await ensureProfileRow(db, ctx, userId);
    await db
      .insert(schema.caminoSteps)
      .values(tenantValues(ctx, { userId, step }))
      .onDuplicateKeyUpdate({ set: { userId } });
    await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          step: schema.caminoSteps.step,
          offeredAt: schema.caminoSteps.offeredAt,
          skippedAt: schema.caminoSteps.skippedAt,
          completedAt: schema.caminoSteps.completedAt,
        })
        .from(schema.caminoSteps)
        .where(
          and(
            tenantWhere(schema.caminoSteps, ctx),
            eq(schema.caminoSteps.userId, userId),
          ),
        )
        .orderBy(asc(schema.caminoSteps.step))
        .for("update");
      const steps = resolveCaminoSteps({
        classesSinceStart: facts.classes,
        rows,
      });
      const decision = decideCaminoStepWrite(steps, step, "skip");
      if (decision.kind === "already") return;
      if (decision.kind !== "apply") {
        throw new ConflictError("Ese paso todavía no está habilitado");
      }
      await tx
        .update(schema.caminoSteps)
        .set({ skippedAt: toSecond(now) })
        .where(
          and(
            tenantWhere(schema.caminoSteps, ctx),
            eq(schema.caminoSteps.userId, userId),
            eq(schema.caminoSteps.step, step),
            isNull(schema.caminoSteps.completedAt),
            isNull(schema.caminoSteps.skippedAt),
          ),
        );
    });
  }
  return getCaminoState(db, ctx, viewer, log);
}

/**
 * El alumno vio el splash: se marca ofrecido una sola vez y no se pisa (T-10).
 *
 * @throws NotFoundError si el alumno no está en el camino nuevo.
 */
export async function markCaminoSplashShown(
  db: DbInstance,
  ctx: TenantContext,
  viewer: CaminoViewer,
  now: Date = new Date(),
  log?: FastifyBaseLogger,
): Promise<CaminoState> {
  const facts = await loadCaminoFacts(db, ctx, viewer, log);
  if (facts.mode !== "nuevo") {
    throw new NotFoundError("Tu camino no está disponible para esta cuenta");
  }
  await ensureProfileRow(db, ctx, viewer.userId);
  await db
    .update(schema.memberProfiles)
    .set({ camino2SplashOfferedAt: toSecond(now) })
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, viewer.userId),
        isNull(schema.memberProfiles.camino2SplashOfferedAt),
      ),
    );
  return getCaminoState(db, ctx, viewer, log);
}
