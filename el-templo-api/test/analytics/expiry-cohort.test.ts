import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { createTestApp, cleanAllTestData } from "../helpers";
import {
  expiryCohortConditions,
  lastExpiryPerPersonExpr,
  retainedExpr,
  maturedExpr,
  effectiveEndExpr,
  returnedOnExpr,
  RENOVATION_WINDOW_DEFAULT_DAYS,
  CHURN_COMPARISON_WINDOWS,
  ANNULMENT_GRACE_DAYS,
} from "../../src/modules/analytics/expiry-cohort";
import { subscriptions } from "../../src/db/schema/subscriptions";
import { subscriptionPlans } from "../../src/db/schema/subscription-plans";
import { branches } from "../../src/db/schema/branches";
import { users } from "../../src/db/schema/users";
import { type TenantContext } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

/** Fase 174.1-03 (D-02): `lastExpiryPerPersonExpr`/`retainedExpr` ahora reciben `ctx`. */
const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

/**
 * Phase 121 Plan 01 — expiry-cohort engine primitives (CHURN-01/04, RENOV-01).
 *
 * Real-MySQL integration. These are pure SQL-fragment builders, so they are
 * exercised through small inline test queries against subscriptions /
 * subscription_plans. Covers:
 *   1. Cohort membership half-open boundary: endDate inside [from,to) is counted;
 *      endDate exactly on `to` is EXCLUDED (D-01).
 *   2. D-03: a status='paused' sub whose endDate is in range is excluded; the same
 *      person's non-paused expired sub in range is included.
 *   3. D-04: a person with two in-range expiries collapses to ONE row via
 *      lastExpiryPerPersonExpr, and it is the LATER endDate.
 *   4. D-05/D-06: retainedExpr TRUE for a later sub (different plan / different
 *      duration) starting by endDate+window, TRUE for an early renewal, FALSE when
 *      the only later sub starts after the window.
 *   5. D-08: maturedExpr TRUE for an expiry windowDays+ days before today, FALSE for
 *      one inside the grace window.
 *   6. Cobertura real (rediseño 2026-12-14): fin EFECTIVO (cancelación, cambio de
 *      plan, pausa), cargas anuladas, continuidad en OTRA sede y con otra
 *      etiqueta, clase única fuera, colapso por persona en todo el gimnasio y
 *      fecha de regreso (`returnedOnExpr`). Cada caso es una baja falsa medida
 *      en prod.
 *
 * TZ note (MEMORY analytics seed flake): all endDate/startDate seeds are derived in
 * SQL from CURDATE() so the test stays aligned with maturedExpr's CURDATE() and does
 * NOT drift after ~21:00 AR time (UTC-vs-local skew).
 *
 * Do NOT run this suite locally (tests hit real MySQL — CI runs it on staging push).
 */
describe("expiry-cohort engine primitives (Phase 121 Plan 01)", () => {
  let app: FastifyInstance;
  let branchA: number;
  let branchB: number;
  let monthlyPlanId: number;
  let longTermPlanId: number;
  let oneOffPlanId: number;

  beforeAll(async () => {
    app = await createTestApp();

    const [a] = await app.db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.code, "TEST"));
    branchA = a.id;

    // Segunda sede AR (idempotente por code), para los cambios de sede.
    await app.db
      .insert(branches)
      .values({ name: "Sede B Test", code: "TESTB", country: "AR" })
      .onDuplicateKeyUpdate({ set: { name: "Sede B Test" } });
    const [b] = await app.db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.code, "TESTB"));
    branchB = b.id;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    monthlyPlanId = await insertPlan("EC Monthly", 30);
    longTermPlanId = await insertPlan("EC LongTerm", 120);
    oneOffPlanId = await insertPlan("EC Clase unica", 1);
  });

  async function insertPlan(
    name: string,
    durationDays: number,
  ): Promise<number> {
    const [p] = await app.db.insert(subscriptionPlans).values({
      tenantId: CTX.tenantId,
      name,
      country: "AR",
      priceRegular: 15000,
      priceZero: 10000,
      durationDays,
      classesPerWeek: 3,
    });
    return (p as { insertId: number }).insertId;
  }

  async function insertMember(email: string): Promise<number> {
    const [u] = await app.db.insert(users).values({
      email,
      passwordHash: "x",
      firstName: "EC",
      lastName: "Tester",
      branchId: branchA,
      role: "member",
    });
    return (u as { insertId: number }).insertId;
  }

  /**
   * Insert a subscription. `startDate` / `endDate` are passed as literal
   * `YYYY-MM-DD` strings; callers compute them from a fixed reference window (for
   * cohort-boundary cases) or from `daysFromToday` helpers (for maturity cases).
   */
  async function insertSub(opts: {
    userId: number;
    planId?: number;
    branchId?: number;
    /** `YYYY-MM-DD HH:MM:SS` (UTC del server de tests). */
    cancelledAt?: string;
    pauseEndDate?: string;
    previousSubscriptionId?: number;
    membershipKind?: "paga" | "bonificada" | "staff";
    status?:
      | "active"
      | "paused"
      | "cancelled"
      | "expired"
      | "completed"
      | "changed"
      | "scheduled";
    startDate: string;
    endDate: string;
  }): Promise<number> {
    const [s] = await app.db.insert(subscriptions).values({
      tenantId: CTX.tenantId,
      userId: opts.userId,
      planId: opts.planId ?? monthlyPlanId,
      branchId: opts.branchId ?? branchA,
      status: opts.status ?? "expired",
      startDate: opts.startDate,
      endDate: opts.endDate,
      pricePaid: 15000,
      currency: "ARS",
      priceTypeApplied: "regular",
      membershipKind: opts.membershipKind ?? "paga",
      pauseEndDate: opts.pauseEndDate ?? null,
      previousSubscriptionId: opts.previousSubscriptionId ?? null,
    });
    const id = (s as { insertId: number }).insertId;
    if (opts.cancelledAt !== undefined) {
      await app.db
        .update(subscriptions)
        .set({ cancelledAt: sql`${opts.cancelledAt}` })
        .where(
          and(
            eq(subscriptions.tenantId, CTX.tenantId),
            eq(subscriptions.id, id),
          ),
        );
    }
    return id;
  }

  /** `retainedExpr` (0/1) por id de fila, con la ventana oficial. */
  async function retainedById(ids: number[]): Promise<Map<number, number>> {
    const rows = await app.db
      .select({
        id: subscriptions.id,
        retained: sql<number>`CASE WHEN ${retainedExpr(CTX, RENOVATION_WINDOW_DEFAULT_DAYS)} THEN 1 ELSE 0 END`,
      })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          sql`${subscriptions.id} IN (${sql.join(
            ids.map((i) => sql`${i}`),
            sql`, `,
          )})`,
        ),
      );
    return new Map(rows.map((r) => [r.id, Number(r.retained)]));
  }

  /** Filas de la cohorte (con colapso por persona) de `[from, to)`. */
  async function cohortRows(
    from: string,
    to: string,
  ): Promise<Array<{ id: number; userId: number; end: string }>> {
    const rows = await app.db
      .select({
        id: subscriptions.id,
        userId: subscriptions.userId,
        end: sql<string>`DATE_FORMAT(${effectiveEndExpr()}, '%Y-%m-%d')`,
      })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          ...expiryCohortConditions(CTX, from, to),
          lastExpiryPerPersonExpr(CTX, from, to),
        ),
      );
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      end: String(r.end),
    }));
  }

  /** Resolve `DATE_ADD/SUB(CURDATE(), INTERVAL n DAY)` to a literal YYYY-MM-DD. */
  async function dateOffset(days: number): Promise<string> {
    const interval = sql.raw(String(Math.abs(days)));
    const dateExpr =
      days >= 0
        ? sql`DATE_ADD(CURDATE(), INTERVAL ${interval} DAY)`
        : sql`DATE_SUB(CURDATE(), INTERVAL ${interval} DAY)`;
    const result = await app.db.execute(
      sql`SELECT DATE_FORMAT(${dateExpr}, '%Y-%m-%d') AS d`,
    );
    // mysql2 .execute returns [rows, fields]; the first row carries column `d`.
    const rows = (Array.isArray(result) ? result[0] : result) as Array<{
      d: string;
    }>;
    return String(rows[0].d);
  }

  it("exports the window constants (D-07)", () => {
    expect(RENOVATION_WINDOW_DEFAULT_DAYS).toBe(15);
    expect(CHURN_COMPARISON_WINDOWS).toEqual([5, 10, 15]);
  });

  it("cohort is half-open: endDate inside [from,to) counted, endDate on `to` EXCLUDED (D-01)", async () => {
    const inRange = await insertMember("ec-inrange@test.com");
    const onTo = await insertMember("ec-onto@test.com");

    const from = "2026-06-01";
    const to = "2026-06-30";

    await insertSub({
      userId: inRange,
      startDate: "2026-05-01",
      endDate: "2026-06-15",
    });
    await insertSub({ userId: onTo, startDate: "2026-05-01", endDate: to }); // exactly on `to`

    const rows = await app.db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          ...expiryCohortConditions(CTX, from, to),
        ),
      );

    const ids = rows.map((r) => r.userId);
    expect(ids).toContain(inRange);
    expect(ids).not.toContain(onTo);
    expect(ids).toHaveLength(1);
  });

  it("excludes a paused sub in range but includes the same person's non-paused expired sub (D-03)", async () => {
    const pausedOnly = await insertMember("ec-paused@test.com");
    const both = await insertMember("ec-both@test.com");

    const from = "2026-06-01";
    const to = "2026-06-30";

    // A person whose ONLY in-range sub is paused → excluded.
    await insertSub({
      userId: pausedOnly,
      status: "paused",
      startDate: "2026-05-01",
      endDate: "2026-06-10",
    });
    // A person with a paused in-range sub AND a non-paused expired in-range sub → included.
    await insertSub({
      userId: both,
      status: "paused",
      startDate: "2026-05-01",
      endDate: "2026-06-12",
    });
    await insertSub({
      userId: both,
      status: "expired",
      startDate: "2026-05-01",
      endDate: "2026-06-18",
    });

    const rows = await app.db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          ...expiryCohortConditions(CTX, from, to),
        ),
      );

    const ids = rows.map((r) => r.userId);
    expect(ids).not.toContain(pausedOnly);
    expect(ids).toContain(both);
    // Only the non-paused row of `both` survives.
    expect(ids).toHaveLength(1);
  });

  it("collapses a person with two in-range expiries to ONE row at the LATER endDate (D-04)", async () => {
    const member = await insertMember("ec-multi@test.com");
    const from = "2026-06-01";
    const to = "2026-07-01";

    const earlier = await insertSub({
      userId: member,
      startDate: "2026-05-01",
      endDate: "2026-06-10",
    });
    const later = await insertSub({
      userId: member,
      startDate: "2026-06-10",
      endDate: "2026-06-25",
    });

    const rows = await app.db
      .select({ id: subscriptions.id, endDate: subscriptions.endDate })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          ...expiryCohortConditions(CTX, from, to),
          lastExpiryPerPersonExpr(CTX, from, to),
        ),
      );

    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(later);
    expect(rows[0].id).not.toBe(earlier);
    expect(String(rows[0].endDate)).toBe("2026-06-25");
  });

  it("retainedExpr: TRUE for later sub (plan change) by endDate+window, TRUE for early renewal, FALSE past window (D-05/D-06)", async () => {
    const window = RENOVATION_WINDOW_DEFAULT_DAYS;

    // Person A: expired, renewed with a DIFFERENT plan + duration within the window.
    const retainedPlanChange = await insertMember("ec-ret-plan@test.com");
    const aExpired = await insertSub({
      userId: retainedPlanChange,
      planId: monthlyPlanId,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: retainedPlanChange,
      planId: longTermPlanId, // plan + duration change still counts
      status: "active",
      startDate: "2026-06-10", // within E+15
      endDate: "2026-10-08",
    });

    // Person B: early renewal — next sub starts well BEFORE expiry (no floor).
    const earlyRenewal = await insertMember("ec-ret-early@test.com");
    const bExpired = await insertSub({
      userId: earlyRenewal,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: earlyRenewal,
      status: "active",
      startDate: "2026-05-20", // starts before E — early renewal, counts
      endDate: "2026-06-20",
    });

    // Person C: churned — only later sub starts AFTER the window.
    const churned = await insertMember("ec-churned@test.com");
    const cExpired = await insertSub({
      userId: churned,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: churned,
      status: "active",
      startDate: "2026-06-20", // E+19 > window → past the window
      endDate: "2026-07-20",
    });

    const rows = await app.db
      .select({
        id: subscriptions.id,
        retained: sql<number>`CASE WHEN ${retainedExpr(CTX, window)} THEN 1 ELSE 0 END`,
      })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          sql`${subscriptions.id} IN (${aExpired}, ${bExpired}, ${cExpired})`,
        ),
      );

    const byId = new Map(rows.map((r) => [r.id, Number(r.retained)]));
    expect(byId.get(aExpired)).toBe(1); // plan + duration change within window
    expect(byId.get(bExpired)).toBe(1); // early renewal, no floor
    expect(byId.get(cExpired)).toBe(0); // later sub past the window → churned
  });

  it("maturedExpr: TRUE when endDate >= window days ago, FALSE inside the grace window (D-08)", async () => {
    const window = RENOVATION_WINDOW_DEFAULT_DAYS;
    const member = await insertMember("ec-mature@test.com");

    // Matured: expired window+5 days ago.
    const maturedEnd = await dateOffset(-(window + 5));
    const maturedStart = await dateOffset(-(window + 35));
    const maturedSub = await insertSub({
      userId: member,
      startDate: maturedStart,
      endDate: maturedEnd,
    });

    // In grace: expired only window-5 days ago (not yet matured).
    const graceEnd = await dateOffset(-(window - 5));
    const graceStart = await dateOffset(-(window + 25));
    const graceSub = await insertSub({
      userId: member,
      startDate: graceStart,
      endDate: graceEnd,
    });

    const rows = await app.db
      .select({
        id: subscriptions.id,
        matured: sql<number>`CASE WHEN ${maturedExpr(window)} THEN 1 ELSE 0 END`,
      })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          sql`${subscriptions.id} IN (${maturedSub}, ${graceSub})`,
        ),
      );

    const byId = new Map(rows.map((r) => [r.id, Number(r.matured)]));
    expect(byId.get(maturedSub)).toBe(1); // window+5 days old → matured
    expect(byId.get(graceSub)).toBe(0); // window-5 days old → still in grace
  });
  // ═══════════════════════════════════════════════════════════════════════
  // Cobertura real (rediseño 2026-12-14): bajas falsas medidas en prod
  // ═══════════════════════════════════════════════════════════════════════

  it("caso real: membresía cargada en una sede, cancelada y recargada en otra → NO es baja", async () => {
    // Socia que renovó en julio: la carga en la sede A se canceló al mes, la
    // vigente quedó en la sede B. La fila de A NO puede ser baja en su
    // vencimiento original (ni en el día de la cancelación).
    const member = await insertMember("ec-teresita@test.com");
    const wrongBranch = await insertSub({
      userId: member,
      branchId: branchA,
      planId: longTermPlanId,
      status: "cancelled",
      startDate: "2026-07-13",
      endDate: "2026-11-10",
      cancelledAt: "2026-08-07 19:28:25",
    });
    await insertSub({
      userId: member,
      branchId: branchB,
      planId: longTermPlanId,
      status: "completed",
      startDate: "2026-07-13",
      endDate: "2026-12-10",
    });

    // El fin efectivo de la fila cancelada es el día de la cancelación.
    const nov = await cohortRows("2026-11-01", "2026-12-01");
    expect(nov.map((r) => r.id)).not.toContain(wrongBranch);
    const aug = await cohortRows("2026-08-01", "2026-09-01");
    expect(aug.find((r) => r.id === wrongBranch)?.end).toBe("2026-08-07");
    // Y está retenida: la sede B la cubre más allá del 07-08.
    expect((await retainedById([wrongBranch])).get(wrongBranch)).toBe(1);
  });

  it("cambio de sede: la continuación en OTRA sede retiene (ya no hace falta la misma sede)", async () => {
    const mover = await insertMember("ec-mover@test.com");
    const oldBranch = await insertSub({
      userId: mover,
      branchId: branchA,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: mover,
      branchId: branchB,
      status: "active",
      startDate: "2026-06-05",
      endDate: "2026-07-05",
    });
    expect((await retainedById([oldBranch])).get(oldBranch)).toBe(1);
  });

  it("una cancelación a mitad de período corta la cobertura ese día (no en el vencimiento original)", async () => {
    const quitter = await insertMember("ec-quit@test.com");
    const sub = await insertSub({
      userId: quitter,
      planId: longTermPlanId,
      status: "cancelled",
      startDate: "2026-04-01",
      endDate: "2026-07-30",
      cancelledAt: "2026-05-20 15:00:00",
    });
    const may = await cohortRows("2026-05-01", "2026-06-01");
    expect(may.find((r) => r.id === sub)?.end).toBe("2026-05-20");
    const jul = await cohortRows("2026-07-01", "2026-08-01");
    expect(jul.map((r) => r.id)).not.toContain(sub);
  });

  it("una cancelada legacy (sin cancelled_at) conserva su end_date real", async () => {
    const legacy = await insertMember("ec-legacy-cancel@test.com");
    const sub = await insertSub({
      userId: legacy,
      status: "cancelled",
      startDate: "2026-05-01",
      endDate: "2026-06-10",
    });
    const jun = await cohortRows("2026-06-01", "2026-07-01");
    expect(jun.find((r) => r.id === sub)?.end).toBe("2026-06-10");
  });

  it(`una carga ANULADA (cancelada hasta ${ANNULMENT_GRACE_DAYS} día después de empezar) no es baja ni continuidad`, async () => {
    // Persona 1: su única fila del mes es una carga anulada → fuera de la cohorte.
    const annulledOnly = await insertMember("ec-annul-only@test.com");
    const annulled = await insertSub({
      userId: annulledOnly,
      status: "cancelled",
      startDate: "2026-06-10",
      endDate: "2026-07-10",
      // Día siguiente al inicio en UTC: anulación nocturna en AR.
      cancelledAt: "2026-06-11 01:30:00",
    });
    const jun = await cohortRows("2026-06-01", "2026-08-01");
    expect(jun.map((r) => r.id)).not.toContain(annulled);

    // Persona 2: venció y la "renovación" se anuló → NO cuenta como continuidad.
    const fakeRenewal = await insertMember("ec-annul-renewal@test.com");
    const expired = await insertSub({
      userId: fakeRenewal,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: fakeRenewal,
      status: "cancelled",
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      cancelledAt: "2026-05-30 12:00:00", // cancelada antes de arrancar
    });
    expect((await retainedById([expired])).get(expired)).toBe(0);
  });

  it("cambio de plan: la fila `changed` termina cuando arranca la sucesora (salvo que la sucesora se anule)", async () => {
    const changer = await insertMember("ec-changed@test.com");
    const old = await insertSub({
      userId: changer,
      planId: longTermPlanId,
      status: "changed",
      startDate: "2026-04-01",
      endDate: "2026-07-30",
    });
    const successor = await insertSub({
      userId: changer,
      status: "cancelled",
      startDate: "2026-05-15",
      endDate: "2026-09-15",
      previousSubscriptionId: old,
      cancelledAt: "2026-06-20 15:00:00", // se fue a mitad del plan nuevo
    });
    // La cobertura vieja termina el 15-05 (arranque de la sucesora), la
    // sucesora el 20-06: baja en junio, no en julio.
    const jun = await cohortRows("2026-06-01", "2026-07-01");
    expect(jun.map((r) => r.id)).toEqual([successor]);
    const jul = await cohortRows("2026-07-01", "2026-08-01");
    expect(jul).toHaveLength(0);

    // Sucesora ANULADA: la `changed` vuelve a cubrir hasta su end_date.
    const changer2 = await insertMember("ec-changed-annul@test.com");
    const old2 = await insertSub({
      userId: changer2,
      planId: longTermPlanId,
      status: "changed",
      startDate: "2026-04-01",
      endDate: "2026-07-30",
    });
    await insertSub({
      userId: changer2,
      status: "cancelled",
      startDate: "2026-05-15",
      endDate: "2026-09-15",
      previousSubscriptionId: old2,
      cancelledAt: "2026-05-15 15:00:00",
    });
    const jul2 = await cohortRows("2026-07-01", "2026-08-01");
    expect(jul2.find((r) => r.id === old2)?.end).toBe("2026-07-30");
  });

  it("una membresía en PAUSA cubre al menos hasta hoy: es continuidad y no vence", async () => {
    const pauser = await insertMember("ec-pause-cont@test.com");
    const before = await insertSub({
      userId: pauser,
      startDate: "2026-04-01",
      endDate: "2026-05-01",
    });
    // Renovó y pausó: el end_date guardado ya pasó, pero la pausa sigue.
    await insertSub({
      userId: pauser,
      status: "paused",
      startDate: "2026-05-01",
      endDate: "2026-05-31",
    });
    expect((await retainedById([before])).get(before)).toBe(1);
  });

  it("pasar a una membresía bonificada es continuidad, pero la bonificada no es sujeto de baja", async () => {
    const gifted = await insertMember("ec-gifted@test.com");
    const paid = await insertSub({
      userId: gifted,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    const gift = await insertSub({
      userId: gifted,
      membershipKind: "bonificada",
      startDate: "2026-06-01",
      endDate: "2026-06-20",
    });
    expect((await retainedById([paid])).get(paid)).toBe(1);
    const jun = await cohortRows("2026-06-01", "2026-07-01");
    expect(jun.map((r) => r.id)).not.toContain(gift);
  });

  it("la clase única no es sujeto de baja ni continuidad", async () => {
    const oneOff = await insertMember("ec-oneoff@test.com");
    const expired = await insertSub({
      userId: oneOff,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    const single = await insertSub({
      userId: oneOff,
      planId: oneOffPlanId,
      startDate: "2026-06-05",
      endDate: "2026-06-06",
    });
    expect((await retainedById([expired])).get(expired)).toBe(0);
    const jun = await cohortRows("2026-06-01", "2026-07-01");
    expect(jun.map((r) => r.id)).toEqual([expired]);
    expect(jun.map((r) => r.id)).not.toContain(single);
  });

  it("colapsa por persona en TODO el gimnasio: dos fines en sedes distintas del mismo mes = una fila", async () => {
    const twoBranches = await insertMember("ec-two-branches@test.com");
    await insertSub({
      userId: twoBranches,
      branchId: branchA,
      startDate: "2026-05-01",
      endDate: "2026-06-05",
    });
    const later = await insertSub({
      userId: twoBranches,
      branchId: branchB,
      startDate: "2026-05-20",
      endDate: "2026-06-20",
    });
    const jun = await cohortRows("2026-06-01", "2026-07-01");
    expect(jun).toHaveLength(1);
    expect(jun[0].id).toBe(later);
  });

  it("returnedOnExpr: fecha del regreso después de la baja, NULL si no volvió", async () => {
    const back = await insertMember("ec-back@test.com");
    const left = await insertSub({
      userId: back,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });
    await insertSub({
      userId: back,
      branchId: branchB,
      status: "active",
      startDate: "2026-07-10",
      endDate: "2026-08-10",
    });
    const gone = await insertMember("ec-gone@test.com");
    const goneSub = await insertSub({
      userId: gone,
      startDate: "2026-05-01",
      endDate: "2026-06-01",
    });

    const rows = await app.db
      .select({ id: subscriptions.id, returnedOn: returnedOnExpr(CTX) })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, CTX.tenantId),
          sql`${subscriptions.id} IN (${left}, ${goneSub})`,
        ),
      );
    const byId = new Map(rows.map((r) => [r.id, r.returnedOn]));
    expect(byId.get(left)).toBe("2026-07-10");
    expect(byId.get(goneSub)).toBeNull();
    // Volvió fuera de la ventana: igual fue baja (no retenida).
    expect((await retainedById([left])).get(left)).toBe(0);
  });
});
