// Fase 228, plan 06 (P-09, T-08, T-09, T-22; REQ-11) — los candados del Aura del camino nuevo
// cruzando los dos caminos, contra MySQL real.
//
// a +5 una vez · b viejo→nuevo · c nuevo→viejo · d fila vieja sin referencia · e carrera igual ·
// f carrera cruzada · g 7.º paso en cualquier orden · h El comienzo viejo ya dado · i carrera del
// último paso · j sin gamificación · k rollback · l pasos II a VI · m otro alumno
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  beforeEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { AuraService } from "../../src/modules/aura/service";
import {
  completeCaminoStep,
  getCaminoState,
  resolveCaminoAuthInfo,
} from "../../src/modules/camino/service";
import { OnboardingService } from "../../src/modules/onboarding/service";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import {
  readPrimerMesConfig,
  setPrimerMesConfig,
  type PrimerMesRaw,
} from "../fixtures/primer-mes";
import {
  COMIENZO_CTX,
  addDays,
  localToday,
  readAuraBalance,
  seedAttendance,
  seedComienzoLedgerRow,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
  seedUser,
} from "../comienzo/_fixtures";

const QUIZ = {
  ageRange: "25_34",
  trainingBackground: "nunca",
  goal: "habito",
  painPoint: "tiempo",
  trainingFrequency: "3",
} as const;

describe("Aura del camino nuevo: candados cruzados", () => {
  let app: FastifyInstance;
  let originalConfig: PrimerMesRaw;
  let originalDesde: string | null;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let today: string;

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    today = localToday();
    await setPrimerMesConfig(app, { desde: today, activo: "1" });
    await setComienzoDesde(app, addDays(today, -29));
    ({ branchId, scheduleId } = await seedSedeYHorario(app));
    planId = await seedPlan(app);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await restoreTemploFlags(app);
  });

  /** Un alumno ya estampado en el camino nuevo con `classes` clases. */
  async function member(classes: number): Promise<number> {
    const userId = await seedUser(app, branchId);
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: addDays(today, -60),
    });
    for (let i = 1; i <= classes; i++) {
      await seedAttendance(app, {
        memberId: userId,
        branchId,
        scheduleId,
        sessionDate: addDays(today, -i),
      });
    }
    await resolveCaminoAuthInfo(
      app.db,
      COMIENZO_CTX,
      { id: userId, role: "member" },
      { stamp: true },
      app.log,
    );
    return userId;
  }

  const completar = (userId: number, step: number) =>
    completeCaminoStep(
      app.db,
      COMIENZO_CTX,
      { userId, role: "member" },
      step,
      {},
      app.log,
    );

  const cuestionario = (userId: number) =>
    new OnboardingService(
      app.db,
      new AuraService(app.db, app.log),
      app.log,
    ).completeOnboardingV2(COMIENZO_CTX, { userId, ...QUIZ });

  async function ledger(userId: number, sourceType: string) {
    const rows = await app.db
      .select({
        amount: schema.auraTransactions.amount,
        referenceType: schema.auraTransactions.referenceType,
        referenceId: schema.auraTransactions.referenceId,
      })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, COMIENZO_CTX),
          eq(schema.auraTransactions.userId, userId),
          eq(
            schema.auraTransactions.sourceType,
            sourceType as "onboarding_completion",
          ),
        ),
      );
    return rows;
  }
  const suma = (rows: { amount: number }[]) =>
    rows.reduce((acc, r) => acc + r.amount, 0);

  it("a: ping pong I da +5 una sola vez y repetir da 0", async () => {
    const u = await member(0);
    expect((await completar(u, 1)).auraAwarded).toBe(5);
    expect(await ledger(u, "onboarding_completion")).toEqual([
      { amount: 5, referenceType: "primer_paso", referenceId: u },
    ]);
    expect((await completar(u, 1)).auraAwarded).toBe(0);
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);
  });

  it("b: cuestionario viejo primero, después ping pong I: 0 y suma 5", async () => {
    const u = await member(0);
    expect((await cuestionario(u)).auraAwarded).toBe(5);
    expect((await completar(u, 1)).auraAwarded).toBe(0);
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(5);
  });

  it("c: ping pong I primero, después cuestionario viejo: 0, suma 5 y marca el perfil", async () => {
    const u = await member(0);
    await completar(u, 1);
    const res = await cuestionario(u);
    expect(res.auraAwarded).toBe(0);
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(5);
    const [p] = await app.db
      .select({
        at: schema.memberProfiles.onboardingCompletedAt,
        age: schema.memberProfiles.ageRange,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, u),
        ),
      );
    expect(p.at).not.toBeNull();
    expect(p.age).toBe("25_34");
  });

  it("d: una fila vieja sin referencia bloquea el +5 del ping pong I", async () => {
    const u = await member(0);
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(COMIENZO_CTX, {
        userId: u,
        sourceType: "onboarding_completion" as const,
        amount: 5,
        description: "Onboarding quiz completed",
      }),
    );
    expect((await completar(u, 1)).auraAwarded).toBe(0);
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);
  });

  it("e: dos pedidos a la vez del ping pong I: una fila y saldo +5", async () => {
    const u = await member(0);
    const antes = await readAuraBalance(app, u);
    const res = await Promise.allSettled([completar(u, 1), completar(u, 1)]);
    expect(res.filter((r) => r.status === "fulfilled").length).toBeGreaterThan(
      0,
    );
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);
    expect((await readAuraBalance(app, u)) - antes).toBe(5);
  });

  it("f: carrera cruzada ping pong I y cuestionario viejo: una sola fila de 5", async () => {
    const u = await member(0);
    const res = await Promise.allSettled([completar(u, 1), cuestionario(u)]);
    for (const r of res) {
      if (r.status === "rejected") {
        expect(String(r.reason)).toMatch(/Ese paso|Duplicate|duplic/i);
      }
    }
    const rows = await ledger(u, "onboarding_completion");
    expect(rows).toHaveLength(1);
    expect(suma(rows)).toBe(5);
  });

  it("g: 7.º paso en cualquier orden: el último da 25 (5 y 20)", async () => {
    const u = await member(6);
    for (const step of [2, 3, 4, 5, 6, 7]) await completar(u, step);
    expect((await completar(u, 1)).auraAwarded).toBe(25);
    expect(await ledger(u, "onboarding_completion")).toEqual([
      { amount: 5, referenceType: "primer_paso", referenceId: u },
    ]);
    expect(await ledger(u, "comienzo")).toEqual([
      { amount: 20, referenceType: "comienzo", referenceId: u },
    ]);
  });

  it("h: con El comienzo viejo ya terminado completa sin el +20", async () => {
    const u = await member(6);
    await seedComienzoLedgerRow(app, u, 20);
    let last = await completar(u, 7);
    for (const step of [6, 5, 4, 3, 2]) last = await completar(u, step);
    last = await completar(u, 1);
    expect(last.completed).toBe(true);
    expect(last.auraAwarded).toBe(5);
    expect(await ledger(u, "comienzo")).toHaveLength(1);
  });

  it("i: carrera del último paso: el +20 una sola vez", async () => {
    const u = await member(6);
    for (const step of [1, 2, 3, 4, 5, 6]) await completar(u, step);
    const antes = await readAuraBalance(app, u);
    await Promise.allSettled([completar(u, 7), completar(u, 7)]);
    expect(await ledger(u, "comienzo")).toHaveLength(1);
    expect((await readAuraBalance(app, u)) - antes).toBe(20);
  });

  it("j: sin templo-gamification el camino no acredita y el cuestionario viejo sigue dando 5", async () => {
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const u = await member(6);
    for (const step of [1, 2, 3, 4, 5, 6, 7]) await completar(u, step);
    expect(await ledger(u, "onboarding_completion")).toHaveLength(0);
    expect(await ledger(u, "comienzo")).toHaveLength(0);
    const v = await member(0);
    expect((await cuestionario(v)).auraAwarded).toBe(5);
  });

  it("k: si el Aura falla el paso 1 no queda completado", async () => {
    const u = await member(0);
    vi.spyOn(AuraService.prototype, "awardInTransaction").mockRejectedValueOnce(
      new Error("falla"),
    );
    await expect(completar(u, 1)).rejects.toThrow("falla");
    const s = await getCaminoState(app.db, COMIENZO_CTX, {
      userId: u,
      role: "member",
    });
    expect(s.steps.find((x) => x.step === 1)?.status).toBe("disponible");
    expect((await completar(u, 1)).auraAwarded).toBe(5);
  });

  it("l: los pasos II a VI no dan Aura", async () => {
    const u = await member(6);
    await completar(u, 1);
    for (const step of [2, 3, 4, 5, 6]) {
      expect((await completar(u, step)).auraAwarded).toBe(0);
    }
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(5);
    expect(await ledger(u, "comienzo")).toHaveLength(0);
  });

  it("m: la fila de otro alumno no bloquea el +5", async () => {
    const otro = await member(0);
    await cuestionario(otro);
    const u = await member(0);
    expect((await completar(u, 1)).auraAwarded).toBe(5);
  });
});
