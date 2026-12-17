/**
 * MemberFlowsService — altas vs bajas mensuales + detalle de bajas
 * (pedido staff 2026-07-10, tab Miembros).
 *
 * Real-MySQL integration, modeled on churn.test.ts (same expiry-cohort
 * engine for bajas). Covers:
 *   - Bajas share the churn cohort: a matured non-renewer counts as 1 baja in
 *     their expiry month; a renewer does not.
 *   - Altas are coverage-streak starts: a chained renewal is NOT an alta; a
 *     re-join after a gap larger than the window IS.
 *   - Legacy-import subs (createdAt < LEGACY_IMPORT_CUTOFF) never produce
 *     startDate-based altas; imported persons count in their registration
 *     month instead. The NOT EXISTS still SEES legacy subs, so a post-import
 *     renewal of an imported active member is not an alta, while a post-import
 *     re-join after a gap is.
 *   - In-grace expiries mark the month provisional and count in
 *     `bajasEnGracia` (not in `bajas`); an early renewer counts in neither.
 *   - Churned-members detail carries the ficha context (tenure, memberships
 *     paid, price) and excludes renewers.
 *   - Cobertura real (2026-12-14): cambio de sede no es baja ni alta, una
 *     cancelación corta la cobertura el día que se canceló, una carga anulada
 *     no es alta ni baja, la lista excluye lo mismo que el gráfico
 *     (bonificadas) y marca a quien volvió (`returnedOn`).
 *   - Auth: gestion gets 403 on /member-flows (Analíticas) but 200 on
 *     /churned-members and its export (Bajas del mes en Reportes, 2026-12-17);
 *     admin 200; export streams an XLSX content type.
 *
 * TZ note (MEMORY analytics seed flake): every date is derived in SQL from
 * CURDATE() so maturity assertions stay aligned with maturedExpr's CURDATE().
 *
 * Do NOT run this suite locally (real MySQL — CI runs it on staging push).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import {
  createTestApp,
  getAuthToken,
  createStaffUser,
  cleanAllTestData,
} from "../helpers";
import { MemberFlowsService } from "../../src/modules/analytics/member-flows-service";
import { subscriptions } from "../../src/db/schema/subscriptions";
import { subscriptionPlans } from "../../src/db/schema/subscription-plans";
import { branches } from "../../src/db/schema/branches";
import { users } from "../../src/db/schema/users";
import { renewalFollowups, renewalReasons } from "../../src/db/schema/renewals";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

const ANALYTICS_URL = "/api/admin/analytics";

/**
 * Fase 173 (D-02): `getMonthlyFlows`/`getChurnedMembers` reciben
 * `TenantContext` como PRIMER argumento (en producción sale de
 * `assertTenant(request.scope, …)`); acá se construye a mano porque el
 * service se invoca sin request. El Templo es el tenant 1.
 */
const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

describe("MemberFlowsService (altas vs bajas + detalle)", () => {
  let app: FastifyInstance;
  let svc: MemberFlowsService;
  let branchA: number;
  let branchB: number;
  let planId: number;

  beforeAll(async () => {
    app = await createTestApp();
    svc = new MemberFlowsService(app.db, app.log);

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
    const [p] = await app.db.insert(subscriptionPlans).values({
      tenantId: CTX.tenantId,
      name: "Flows AR Mensual",
      country: "AR",
      currency: "ARS",
      priceRegular: 15000,
      priceZero: 10000,
      durationDays: 30,
      classesPerWeek: 3,
    });
    planId = (p as { insertId: number }).insertId;
  });

  let __memberSeq = 0;
  async function insertMember(): Promise<number> {
    __memberSeq += 1;
    const [u] = await app.db.insert(users).values({
      email: `flows-m${__memberSeq}-${Date.now()}@test.com`,
      passwordHash: "x",
      firstName: "Flo",
      lastName: "Ws",
      branchId: branchA,
      role: "member",
    });
    return (u as { insertId: number }).insertId;
  }

  async function insertSub(opts: {
    userId: number;
    startDate: string;
    endDate: string;
    status?: "active" | "expired" | "paused" | "cancelled" | "completed";
    /** Simula una fila de la importación legacy: `createdAt` pre-cutoff. */
    legacy?: boolean;
    branchId?: number;
    membershipKind?: "paga" | "bonificada" | "staff";
    /** Días desde hoy del `cancelled_at` (mediodía, lejos de cortes de TZ). */
    cancelledDaysAgo?: number;
  }): Promise<void> {
    const [r] = await app.db.insert(subscriptions).values({
      tenantId: CTX.tenantId,
      userId: opts.userId,
      planId,
      branchId: opts.branchId ?? branchA,
      membershipKind: opts.membershipKind ?? "paga",
      status: opts.status ?? "expired",
      startDate: opts.startDate,
      endDate: opts.endDate,
      pricePaid: 15000,
      currency: "ARS",
      priceTypeApplied: "regular",
    });
    if (opts.cancelledDaysAgo !== undefined) {
      const ago = sql.raw(String(opts.cancelledDaysAgo));
      await app.db
        .update(subscriptions)
        .set({
          cancelledAt: sql`TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL ${ago} DAY), '12:00:00')`,
        })
        .where(
          and(
            eq(subscriptions.tenantId, CTX.tenantId),
            eq(subscriptions.id, (r as { insertId: number }).insertId),
          ),
        );
    }
    if (opts.legacy) {
      // Bien lejos del cutoff (2026-03-17) para que ningún corrimiento de TZ
      // lo cruce.
      await app.db
        .update(subscriptions)
        .set({ createdAt: sql`'2026-03-01 12:00:00'` })
        .where(
          and(
            eq(subscriptions.tenantId, CTX.tenantId),
            eq(subscriptions.id, (r as { insertId: number }).insertId),
          ),
        );
    }
  }

  /** Bucket mensual (`YYYY-MM`) del día CURDATE()+days. */
  async function monthBucket(days: number): Promise<string> {
    return (await dateOffset(days)).slice(0, 7);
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
    const rows = (Array.isArray(result) ? result[0] : result) as Array<{
      d: string;
    }>;
    return String(rows[0].d);
  }

  async function wideRange(): Promise<{ dateFrom: string; dateTo: string }> {
    return {
      dateFrom: await dateOffset(-120),
      dateTo: await dateOffset(1),
    };
  }

  function totals(series: Array<{ altas: number; bajas: number }>): {
    altas: number;
    bajas: number;
  } {
    return series.reduce(
      (acc, p) => ({ altas: acc.altas + p.altas, bajas: acc.bajas + p.bajas }),
      { altas: 0, bajas: 0 },
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Serie de flujos
  // ═══════════════════════════════════════════════════════════════════════

  it("cuenta 1 alta (inicio de racha) y 1 baja (vencimiento madurado sin renovar)", async () => {
    const churner = await insertMember();
    await insertSub({
      userId: churner,
      startDate: await dateOffset(-70),
      endDate: await dateOffset(-40),
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    expect(res.windowDays).toBe(15);
    const t = totals(res.series);
    expect(t.altas).toBe(1);
    expect(t.bajas).toBe(1);
  });

  it("una renovación encadenada NO es alta y el renovador NO es baja", async () => {
    const renewer = await insertMember();
    // Primer período (-80 → -50) renovado en cadena por el segundo (-50 → -20).
    await insertSub({
      userId: renewer,
      startDate: await dateOffset(-80),
      endDate: await dateOffset(-50),
    });
    await insertSub({
      userId: renewer,
      startDate: await dateOffset(-50),
      endDate: await dateOffset(-20),
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    // Una sola alta (la primera sub) — la renovación no arranca racha nueva.
    expect(t.altas).toBe(1);
    // Una sola baja: el ÚLTIMO vencimiento (-20, madurado) sin renovar.
    // El primero fue renovado dentro de la ventana.
    expect(t.bajas).toBe(1);
  });

  it("un reingreso después de un gap mayor a la ventana SÍ es alta", async () => {
    const rejoiner = await insertMember();
    // Primer ciclo: venció hace 60 días sin renovación en ventana → baja.
    await insertSub({
      userId: rejoiner,
      startDate: await dateOffset(-90),
      endDate: await dateOffset(-60),
    });
    // Reingreso 30 días después del vencimiento (gap > 15d) → alta nueva.
    await insertSub({
      userId: rejoiner,
      startDate: await dateOffset(-30),
      endDate: await dateOffset(10),
      status: "active",
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    expect(t.altas).toBe(2);
    // La baja del primer ciclo cuenta: el reingreso llegó fuera de la ventana.
    expect(t.bajas).toBe(1);
  });

  it("un vencimiento en gracia cuenta en bajasEnGracia (no en bajas) y marca el mes provisional", async () => {
    const inGrace = await insertMember();
    await insertSub({
      userId: inGrace,
      startDate: await dateOffset(-35),
      endDate: await dateOffset(-5), // dentro de la ventana de 15 días
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    expect(t.bajas).toBe(0);
    expect(res.series.reduce((a, p) => a + p.bajasEnGracia, 0)).toBe(1);
    expect(res.series.some((p) => p.bajasProvisional)).toBe(true);
  });

  it("un vencimiento FUTURO dentro del rango no cuenta en bajasEnGracia (sub vigente)", async () => {
    const current = await insertMember();
    await insertSub({
      userId: current,
      startDate: await dateOffset(-20),
      endDate: await dateOffset(10), // vence en 10 días — sub vigente
      status: "active",
    });

    // Rango que se extiende al futuro, como cuando el admin pide el mes entero.
    const res = await svc.getMonthlyFlows(CTX, {
      dateFrom: await dateOffset(-120),
      dateTo: await dateOffset(40),
    });
    const t = totals(res.series);
    expect(t.bajas).toBe(0);
    expect(res.series.reduce((a, p) => a + p.bajasEnGracia, 0)).toBe(0);
    // El mes del vencimiento futuro igual queda provisional (aún no cerró).
    expect(res.series.some((p) => p.bajasProvisional)).toBe(true);
  });

  it("un vencido en gracia que YA renovó no cuenta ni como baja ni en gracia", async () => {
    const earlyRenewer = await insertMember();
    await insertSub({
      userId: earlyRenewer,
      startDate: await dateOffset(-35),
      endDate: await dateOffset(-5),
    });
    await insertSub({
      userId: earlyRenewer,
      startDate: await dateOffset(-3),
      endDate: await dateOffset(27),
      status: "active",
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    expect(t.bajas).toBe(0);
    expect(res.series.reduce((a, p) => a + p.bajasEnGracia, 0)).toBe(0);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Importación legacy (altas híbridas)
  // ═══════════════════════════════════════════════════════════════════════

  it("una sub importada no genera alta por startDate: el importado cuenta en su mes de registro", async () => {
    const imported = await insertMember();
    // Registro real hace 100 días — el único dato de inicio confiable.
    await app.db
      .update(users)
      .set({ createdAt: sql`DATE_SUB(NOW(), INTERVAL 100 DAY)` })
      .where(and(tenantWhere(users, CTX), eq(users.id, imported)));
    // Sub importada "invertida" como las de prod: startDate placeholder
    // reciente, endDate histórico real.
    await insertSub({
      userId: imported,
      startDate: await dateOffset(-40),
      endDate: await dateOffset(-80),
      legacy: true,
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    expect(t.altas).toBe(1);
    // El alta cae en el mes de registro (-100d), no en el del placeholder (-40d).
    const altaPoint = res.series.find((p) => p.altas > 0);
    expect(altaPoint?.bucket).toBe(await monthBucket(-100));
    // La baja usa el endDate real (madurado, sin renovar).
    expect(t.bajas).toBe(1);
    const bajaPoint = res.series.find((p) => p.bajas > 0);
    expect(bajaPoint?.bucket).toBe(await monthBucket(-80));
  });

  it("la renovación post-importación de un importado activo NO es alta (el NOT EXISTS ve la sub importada)", async () => {
    const importedActive = await insertMember();
    // Registrado hace 300 días — su alta de registro queda FUERA del rango.
    await app.db
      .update(users)
      .set({ createdAt: sql`DATE_SUB(NOW(), INTERVAL 300 DAY)` })
      .where(and(tenantWhere(users, CTX), eq(users.id, importedActive)));
    // Período vigente al importar (fechas reales) + renovación encadenada
    // post-importación.
    await insertSub({
      userId: importedActive,
      startDate: await dateOffset(-60),
      endDate: await dateOffset(-20),
      legacy: true,
    });
    await insertSub({
      userId: importedActive,
      startDate: await dateOffset(-20),
      endDate: await dateOffset(10),
      status: "active",
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    // Ni alta por registro (fuera de rango) ni por la renovación encadenada.
    expect(t.altas).toBe(0);
    expect(t.bajas).toBe(0);
  });

  it("un reingreso post-importación de un importado SÍ es alta", async () => {
    const rejoiner = await insertMember();
    await app.db
      .update(users)
      .set({ createdAt: sql`DATE_SUB(NOW(), INTERVAL 300 DAY)` })
      .where(and(tenantWhere(users, CTX), eq(users.id, rejoiner)));
    // Último período del sistema viejo: venció hace 90 días.
    await insertSub({
      userId: rejoiner,
      startDate: await dateOffset(-120),
      endDate: await dateOffset(-90),
      legacy: true,
    });
    // Vuelve hace 10 días (gap >> ventana) → alta nueva del sistema.
    await insertSub({
      userId: rejoiner,
      startDate: await dateOffset(-10),
      endDate: await dateOffset(20),
      status: "active",
    });

    const res = await svc.getMonthlyFlows(CTX, await wideRange());
    const t = totals(res.series);
    expect(t.altas).toBe(1);
    const altaPoint = res.series.find((p) => p.altas > 0);
    expect(altaPoint?.bucket).toBe(await monthBucket(-10));
    // El vencimiento viejo madura como baja: el reingreso llegó fuera de ventana.
    expect(t.bajas).toBe(1);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Detalle de bajas (ficha)
  // ═══════════════════════════════════════════════════════════════════════

  it("el detalle trae antigüedad, membresías pagadas y precio; excluye renovadores", async () => {
    // Churner con historia: 2 períodos, registrado hace ~13 meses.
    const churner = await insertMember();
    await app.db
      .update(users)
      .set({ createdAt: sql`DATE_SUB(NOW(), INTERVAL 400 DAY)` })
      .where(and(tenantWhere(users, CTX), eq(users.id, churner)));
    await insertSub({
      userId: churner,
      startDate: await dateOffset(-100),
      endDate: await dateOffset(-70),
    });
    await insertSub({
      userId: churner,
      startDate: await dateOffset(-70),
      endDate: await dateOffset(-40),
    });

    // Renovador activo: NO debe aparecer.
    const renewer = await insertMember();
    await insertSub({
      userId: renewer,
      startDate: await dateOffset(-60),
      endDate: await dateOffset(-30),
    });
    await insertSub({
      userId: renewer,
      startDate: await dateOffset(-30),
      endDate: await dateOffset(5),
      status: "active",
    });

    const members = await svc.getChurnedMembers(CTX, await wideRange());
    expect(members).toHaveLength(1);
    const row = members[0];
    expect(row.userId).toBe(churner);
    expect(row.membershipsPaid).toBe(2);
    expect(row.pricePaid).toBe(15000);
    expect(row.currency).toBe("ARS");
    expect(row.planName).toBe("Flows AR Mensual");
    // ~360 días entre registro (-400d) y baja (-40d) → 11 o 12 meses.
    expect(row.tenureMonths).toBeGreaterThanOrEqual(11);
    expect(row.tenureMonths).toBeLessThanOrEqual(12);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Cobertura real (rediseño 2026-12-14)
  // ═══════════════════════════════════════════════════════════════════════

  it("caso real: carga en una sede cancelada y recargada en otra → ni baja ni alta extra", async () => {
    const member = await insertMember();
    // Período anterior, renovado (en cadena) por las dos cargas de abajo.
    await insertSub({
      userId: member,
      startDate: await dateOffset(-110),
      endDate: await dateOffset(-80),
    });
    // Renovación cargada en la sede A, cancelada a los 25 días...
    await insertSub({
      userId: member,
      branchId: branchA,
      status: "cancelled",
      startDate: await dateOffset(-80),
      endDate: await dateOffset(-30),
      cancelledDaysAgo: 55,
    });
    // ...y la vigente, en la sede B.
    await insertSub({
      userId: member,
      branchId: branchB,
      status: "active",
      startDate: await dateOffset(-80),
      endDate: await dateOffset(30),
    });

    const range = await wideRange();
    expect(await svc.getChurnedMembers(CTX, range)).toHaveLength(0);
    const t = totals((await svc.getMonthlyFlows(CTX, range)).series);
    expect(t.bajas).toBe(0);
    // Una sola alta: la primera sub. Ni la carga en A ni la de B arrancan racha.
    expect(t.altas).toBe(1);

    // Tampoco es baja mirando solo la sede A.
    expect(
      await svc.getChurnedMembers(CTX, { ...range, branchId: branchA }),
    ).toHaveLength(0);
  });

  it("una cancelación a mitad de período es baja el día que se canceló, marcada como cancelada", async () => {
    const quitter = await insertMember();
    await insertSub({
      userId: quitter,
      status: "cancelled",
      startDate: await dateOffset(-60),
      // Vencimiento original en el futuro: antes no era baja de nada.
      endDate: await dateOffset(30),
      cancelledDaysAgo: 40,
    });

    const members = await svc.getChurnedMembers(CTX, await wideRange());
    expect(members).toHaveLength(1);
    expect(members[0].lastEndDate).toBe(await dateOffset(-40));
    expect(members[0].endedByCancellation).toBe(true);
    expect(members[0].returnedOn).toBeNull();
  });

  it("una carga anulada (cancelada antes de arrancar) no es alta ni baja", async () => {
    const ghost = await insertMember();
    await insertSub({
      userId: ghost,
      status: "cancelled",
      startDate: await dateOffset(-60),
      endDate: await dateOffset(-30),
      cancelledDaysAgo: 61,
    });

    const range = await wideRange();
    const t = totals((await svc.getMonthlyFlows(CTX, range)).series);
    expect(t.altas).toBe(0);
    expect(t.bajas).toBe(0);
    expect(await svc.getChurnedMembers(CTX, range)).toHaveLength(0);
  });

  it("quien volvió después de la ventana es baja con fecha de regreso, y alta al volver", async () => {
    const back = await insertMember();
    await insertSub({
      userId: back,
      startDate: await dateOffset(-100),
      endDate: await dateOffset(-70),
    });
    await insertSub({
      userId: back,
      branchId: branchB, // volvió en otra sede: igual es la misma persona
      status: "active",
      startDate: await dateOffset(-20),
      endDate: await dateOffset(10),
    });

    const range = await wideRange();
    const members = await svc.getChurnedMembers(CTX, range);
    expect(members).toHaveLength(1);
    expect(members[0].returnedOn).toBe(await dateOffset(-20));
    expect(members[0].endedByCancellation).toBe(false);
    const t = totals((await svc.getMonthlyFlows(CTX, range)).series);
    expect(t.bajas).toBe(1);
    expect(t.altas).toBe(2);
  });

  it("la lista excluye lo mismo que el gráfico: una bonificada que vence no es baja en ninguno", async () => {
    const gifted = await insertMember();
    await insertSub({
      userId: gifted,
      membershipKind: "bonificada",
      startDate: await dateOffset(-70),
      endDate: await dateOffset(-40),
    });

    const range = await wideRange();
    expect(await svc.getChurnedMembers(CTX, range)).toHaveLength(0);
    expect(totals((await svc.getMonthlyFlows(CTX, range)).series).bajas).toBe(
      0,
    );
  });

  it("la lista suma exactamente las bajas del gráfico", async () => {
    // Mezcla: 2 bajas reales, 1 renovador, 1 cambio de sede.
    for (let i = 0; i < 2; i++) {
      const c = await insertMember();
      await insertSub({
        userId: c,
        startDate: await dateOffset(-70 - i * 10),
        endDate: await dateOffset(-40 - i * 10),
      });
    }
    const renewer = await insertMember();
    await insertSub({
      userId: renewer,
      startDate: await dateOffset(-60),
      endDate: await dateOffset(-30),
    });
    await insertSub({
      userId: renewer,
      status: "active",
      startDate: await dateOffset(-30),
      endDate: await dateOffset(5),
    });
    const mover = await insertMember();
    await insertSub({
      userId: mover,
      branchId: branchA,
      startDate: await dateOffset(-60),
      endDate: await dateOffset(-30),
    });
    await insertSub({
      userId: mover,
      branchId: branchB,
      status: "active",
      startDate: await dateOffset(-28),
      endDate: await dateOffset(5),
    });

    const range = await wideRange();
    const t = totals((await svc.getMonthlyFlows(CTX, range)).series);
    const members = await svc.getChurnedMembers(CTX, range);
    expect(t.bajas).toBe(2);
    expect(members).toHaveLength(t.bajas);
  });

  it("quien se va dos veces en meses distintos cuenta una baja en CADA mes (la barra = la lista)", async () => {
    const twice = await insertMember();
    await insertSub({
      userId: twice,
      startDate: await dateOffset(-110),
      endDate: await dateOffset(-80),
    });
    await insertSub({
      userId: twice,
      startDate: await dateOffset(-50),
      endDate: await dateOffset(-20),
    });

    const range = await wideRange();
    const res = await svc.getMonthlyFlows(CTX, range);
    expect(totals(res.series).bajas).toBe(2);
    for (const days of [-80, -20]) {
      const bucket = await monthBucket(days);
      const point = res.series.find((p) => p.bucket === bucket);
      const [y, m] = bucket.split("-").map(Number);
      const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      const list = await svc.getChurnedMembers(CTX, {
        dateFrom: `${bucket}-01`,
        dateTo: next,
      });
      expect(point?.bajas).toBe(list.length);
    }
  });

  it("la lista trae el motivo y la nota del seguimiento de Renovaciones", async () => {
    const churner = await insertMember();
    await insertSub({
      userId: churner,
      startDate: await dateOffset(-70),
      endDate: await dateOffset(-40),
    });
    const [sub] = await app.db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(
        and(tenantWhere(subscriptions, CTX), eq(subscriptions.userId, churner)),
      );
    // Catálogo sembrado por migración (no se limpia entre tests): se usa
    // un motivo existente en vez de crear uno.
    const [reason] = await app.db
      .select({ id: renewalReasons.id, label: renewalReasons.label })
      .from(renewalReasons)
      .where(tenantWhere(renewalReasons, CTX))
      .limit(1);
    await app.db.insert(renewalFollowups).values({
      tenantId: CTX.tenantId,
      subscriptionId: sub.id,
      userId: churner,
      manualStatus: "no_renovo",
      reasonId: reason.id,
      reasonNote: "Vacaciones, vuelve en enero",
      expectedReturnDate: await dateOffset(20),
    });

    const members = await svc.getChurnedMembers(CTX, await wideRange());
    expect(members).toHaveLength(1);
    expect(members[0].followupStatus).toBe("no_renovo");
    expect(members[0].followupReason).toBe(reason.label);
    expect(members[0].followupNote).toBe("Vacaciones, vuelve en enero");
    expect(members[0].followupReturnDate).toBe(await dateOffset(20));
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Auth + wire
  // ═══════════════════════════════════════════════════════════════════════

  describe("auth y wire shape", () => {
    it("gestion recibe 403 en /member-flows pero ve /churned-members y su Excel (Reportes)", async () => {
      const churner = await insertMember();
      await insertSub({
        userId: churner,
        startDate: await dateOffset(-70),
        endDate: await dateOffset(-40),
      });
      await createStaffUser(app, {
        email: "gestion-flows@test.com",
        password: "gestionpass123",
        firstName: "Ges",
        lastName: "Tion",
        role: "gestion",
        branchId: branchA,
      });
      const token = await getAuthToken(
        app,
        "gestion-flows@test.com",
        "gestionpass123",
      );
      const range = await wideRange();
      const qs = `dateFrom=${range.dateFrom}&dateTo=${range.dateTo}`;

      const flowsRes = await app.inject({
        method: "GET",
        url: `${ANALYTICS_URL}/member-flows?${qs}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(flowsRes.statusCode).toBe(403);

      const listRes = await app.inject({
        method: "GET",
        url: `${ANALYTICS_URL}/churned-members?${qs}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(listRes.statusCode).toBe(200);
      const { members } = JSON.parse(listRes.body) as {
        members: Array<{ userId: number }>;
      };
      expect(members.map((m) => m.userId)).toContain(churner);

      const exportRes = await app.inject({
        method: "GET",
        url: `${ANALYTICS_URL}/churned-members/export?${qs}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(exportRes.statusCode).toBe(200);
      expect(exportRes.headers["content-type"]).toContain("spreadsheetml");
    });

    it("recepción recibe 403 en /churned-members y su Excel", async () => {
      await createStaffUser(app, {
        email: "recepcion-flows@test.com",
        password: "recepcionpass123",
        firstName: "Rece",
        lastName: "Pción",
        role: "recepcion",
        branchId: branchA,
      });
      const token = await getAuthToken(
        app,
        "recepcion-flows@test.com",
        "recepcionpass123",
      );
      for (const path of ["churned-members", "churned-members/export"]) {
        const res = await app.inject({
          method: "GET",
          url: `${ANALYTICS_URL}/${path}`,
          headers: { authorization: `Bearer ${token}` },
        });
        expect(res.statusCode).toBe(403);
      }
    });

    it("admin recibe 200 con la forma de la serie y el export como XLSX", async () => {
      const churner = await insertMember();
      await insertSub({
        userId: churner,
        startDate: await dateOffset(-70),
        endDate: await dateOffset(-40),
      });
      const adminToken = await getAuthToken(
        app,
        "admin@test.com",
        "adminpass123",
      );
      const range = await wideRange();

      const flowsRes = await app.inject({
        method: "GET",
        url: `${ANALYTICS_URL}/member-flows?dateFrom=${range.dateFrom}&dateTo=${range.dateTo}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(flowsRes.statusCode).toBe(200);
      const flows = JSON.parse(flowsRes.body);
      expect(flows.windowDays).toBe(15);
      expect(Array.isArray(flows.series)).toBe(true);
      const point = flows.series.find((p: { bajas: number }) => p.bajas > 0);
      expect(point).toBeDefined();
      expect(point).toHaveProperty("bucket");
      expect(point).toHaveProperty("altas");
      expect(point).toHaveProperty("bajasEnGracia");
      expect(point).toHaveProperty("bajasProvisional");

      const exportRes = await app.inject({
        method: "GET",
        url: `${ANALYTICS_URL}/churned-members/export?dateFrom=${range.dateFrom}&dateTo=${range.dateTo}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(exportRes.statusCode).toBe(200);
      expect(exportRes.headers["content-type"]).toContain("spreadsheetml");
      expect(exportRes.headers["content-disposition"]).toContain("bajas-");
    });
  });
});
