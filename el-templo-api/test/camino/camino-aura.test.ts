// Fase 228, plan 06 (P-09, T-08, T-09, T-22; REQ-11) y plan 30 (montos nuevos de Franco, 16-12) — los
// candados del Aura del camino nuevo cruzando los dos caminos, contra MySQL real.
//
// Montos del camino nuevo: +1 por cada ping pong (una vez cada uno) y +5 al completar los siete. Los
// caminos viejos NO cambian (cuestionario +5, El comienzo +20): los prueba `test/onboarding`, `test/comienzo`
// y `test/entrada/contrato-app-vieja.test.ts`; acá se cruzan con el camino nuevo.
//
// a +1 una vez · b viejo→nuevo · c nuevo→viejo · d fila vieja sin referencia · e carrera igual ·
// f carrera cruzada · g siete en cualquier orden · h El comienzo viejo ya dado · i carrera del último
// paso · j sin gamificación · k rollback · l pasos II a VI · m otro alumno · n repetir da 0 ·
// o saltear da 0 · p carrera de un paso del II al VII · q total 12 · r otro gimnasio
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
import { AURA_AMOUNTS } from "../../src/modules/aura/amounts";
import { AuraService } from "../../src/modules/aura/service";
import {
  completeCaminoStep,
  getCaminoState,
  resolveCaminoAuthInfo,
  skipCaminoStep,
} from "../../src/modules/camino/service";
import { NotFoundError } from "../../src/modules/shared/errors";
import { OnboardingService } from "../../src/modules/onboarding/service";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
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
  let gym2: SegundoGimnasio;

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
    await limpiarSegundoGimnasio(app);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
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

  it("a: ping pong I da +1 una sola vez y repetir da 0", async () => {
    const u = await member(0);
    expect((await completar(u, 1)).auraAwarded).toBe(1);
    expect(await ledger(u, "onboarding_completion")).toEqual([
      { amount: 1, referenceType: "primer_paso", referenceId: u },
    ]);
    expect((await completar(u, 1)).auraAwarded).toBe(0);
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);
  });

  it("b: cuestionario viejo primero (+5), después ping pong I: 0 y suma 5", async () => {
    const u = await member(0);
    expect((await cuestionario(u)).auraAwarded).toBe(5);
    expect((await completar(u, 1)).auraAwarded).toBe(0);
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(5);
  });

  it("c: ping pong I primero (+1), después cuestionario viejo: 0, suma 1 y marca el perfil", async () => {
    const u = await member(0);
    await completar(u, 1);
    const res = await cuestionario(u);
    expect(res.auraAwarded).toBe(0);
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(1);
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

  it("d: una fila vieja sin referencia bloquea el +1 del ping pong I", async () => {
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

  it("e: dos pedidos a la vez del ping pong I: una fila y saldo +1", async () => {
    const u = await member(0);
    const antes = await readAuraBalance(app, u);
    const res = await Promise.allSettled([completar(u, 1), completar(u, 1)]);
    expect(res.filter((r) => r.status === "fulfilled").length).toBeGreaterThan(
      0,
    );
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);
    expect((await readAuraBalance(app, u)) - antes).toBe(1);
  });

  it("f: carrera cruzada ping pong I y cuestionario viejo: una sola fila (1 o 5, según quién llega primero)", async () => {
    const u = await member(0);
    const res = await Promise.allSettled([completar(u, 1), cuestionario(u)]);
    for (const r of res) {
      if (r.status === "rejected") {
        expect(String(r.reason)).toMatch(/Ese paso|Duplicate|duplic/i);
      }
    }
    const rows = await ledger(u, "onboarding_completion");
    expect(rows).toHaveLength(1);
    expect([1, 5]).toContain(suma(rows));
  });

  it("g: los siete en cualquier orden: cada uno da 1 y el último da 6 (1 y 5), una sola vez", async () => {
    for (const orden of [
      [2, 3, 4, 5, 6, 7, 1],
      [7, 6, 5, 4, 3, 2, 1],
      [4, 2, 6, 1, 5, 3, 7],
    ]) {
      const u = await member(6);
      const antes = await readAuraBalance(app, u);
      const devuelto: number[] = [];
      for (const step of orden) {
        devuelto.push((await completar(u, step)).auraAwarded);
      }
      expect(devuelto, `orden ${orden.join(",")}`).toEqual([
        1, 1, 1, 1, 1, 1, 6,
      ]);
      expect(await ledger(u, "onboarding_completion")).toEqual([
        { amount: 1, referenceType: "primer_paso", referenceId: u },
      ]);
      const comienzo = await ledger(u, "comienzo");
      expect(comienzo).toHaveLength(7);
      expect(comienzo).toEqual(
        expect.arrayContaining([
          { amount: 5, referenceType: "comienzo", referenceId: u },
        ]),
      );
      expect(
        comienzo
          .filter((r) => r.referenceType === "camino_paso")
          .map((r) => r.referenceId)
          .sort(),
      ).toEqual([2, 3, 4, 5, 6, 7]);
      expect((await readAuraBalance(app, u)) - antes).toBe(12);
    }
  });

  it("h: con El comienzo viejo (+20) ya cobrado, el último de los siete devuelve 1 y no repite el +5", async () => {
    const u = await member(6);
    await seedComienzoLedgerRow(app, u, 20);
    const devuelto: number[] = [];
    for (const step of [7, 6, 5, 4, 3, 2, 1]) {
      devuelto.push((await completar(u, step)).auraAwarded);
    }
    expect(devuelto).toEqual([1, 1, 1, 1, 1, 1, 1]);
    const comienzo = await ledger(u, "comienzo");
    expect(comienzo.filter((r) => r.referenceType === "comienzo")).toHaveLength(
      1,
    );
    expect(comienzo.find((r) => r.referenceType === "comienzo")?.amount).toBe(
      20,
    );
  });

  it("i: carrera del último paso: el +5 una sola vez (saldo +1 y +5)", async () => {
    const u = await member(6);
    for (const step of [1, 2, 3, 4, 5, 6]) await completar(u, step);
    const antes = await readAuraBalance(app, u);
    await Promise.allSettled([completar(u, 7), completar(u, 7)]);
    expect(
      (await ledger(u, "comienzo")).filter(
        (r) => r.referenceType === "comienzo",
      ),
    ).toHaveLength(1);
    expect(
      (await ledger(u, "comienzo")).filter(
        (r) => r.referenceType === "camino_paso" && r.referenceId === 7,
      ),
    ).toHaveLength(1);
    expect((await readAuraBalance(app, u)) - antes).toBe(6);
  });

  it("j: sin templo-gamification el camino no acredita y el cuestionario viejo sigue dando 5", async () => {
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const u = await member(6);
    for (const step of [1, 2, 3, 4, 5, 6, 7]) {
      expect((await completar(u, step)).auraAwarded).toBe(0);
    }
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
    expect((await completar(u, 1)).auraAwarded).toBe(1);
  });

  it("l: cada ping pong del II al VI da +1 y deja su fila", async () => {
    const u = await member(6);
    await completar(u, 1);
    for (const step of [2, 3, 4, 5, 6]) {
      expect((await completar(u, step)).auraAwarded).toBe(1);
    }
    expect(suma(await ledger(u, "onboarding_completion"))).toBe(1);
    expect(await ledger(u, "comienzo")).toHaveLength(5);
    expect(suma(await ledger(u, "comienzo"))).toBe(5);
  });

  it("m: la fila de otro alumno no bloquea el +1", async () => {
    const otro = await member(0);
    await cuestionario(otro);
    const u = await member(0);
    expect((await completar(u, 1)).auraAwarded).toBe(1);
  });

  it("n: repetir un paso ya completado da 0 y no suma filas (y con los siete hechos ya no hay camino que completar)", async () => {
    const u = await member(6);
    for (const step of [1, 2, 3]) await completar(u, step);
    let antes = await readAuraBalance(app, u);
    for (const step of [1, 2, 3]) {
      expect((await completar(u, step)).auraAwarded, `paso ${step}`).toBe(0);
    }
    expect(await readAuraBalance(app, u)).toBe(antes);
    expect(await ledger(u, "comienzo")).toHaveLength(2);
    expect(await ledger(u, "onboarding_completion")).toHaveLength(1);

    for (const step of [4, 5, 6, 7]) await completar(u, step);
    antes = await readAuraBalance(app, u);
    // Con los siete completos la tarjeta es `none`: el servidor responde 404 y no acredita nada.
    await expect(completar(u, 7)).rejects.toBeInstanceOf(NotFoundError);
    expect(await readAuraBalance(app, u)).toBe(antes);
    expect(await ledger(u, "comienzo")).toHaveLength(7);
  });

  it("o: saltear no da Aura; completar después el mismo paso sí da +1", async () => {
    const u = await member(6);
    await completar(u, 1);
    const antes = await readAuraBalance(app, u);
    const saltado = await skipCaminoStep(
      app.db,
      COMIENZO_CTX,
      { userId: u, role: "member" },
      2,
      new Date(),
      app.log,
    );
    expect(saltado.auraAwarded).toBe(0);
    expect(await readAuraBalance(app, u)).toBe(antes);
    expect(await ledger(u, "comienzo")).toHaveLength(0);
    expect((await completar(u, 2)).auraAwarded).toBe(1);
    expect(await ledger(u, "comienzo")).toHaveLength(1);
  });

  it("p: dos pedidos a la vez del mismo paso del II al VII acreditan una sola vez", async () => {
    const u = await member(6);
    await completar(u, 1);
    for (const step of [2, 5, 7]) {
      const antes = await readAuraBalance(app, u);
      await Promise.allSettled([completar(u, step), completar(u, step)]);
      expect(
        (await ledger(u, "comienzo")).filter(
          (r) => r.referenceType === "camino_paso" && r.referenceId === step,
        ),
        `paso ${step}`,
      ).toHaveLength(1);
      expect((await readAuraBalance(app, u)) - antes, `paso ${step}`).toBe(1);
    }
  });

  it("q: completar los siete suma 12 (7 y 5) y los montos salen del servidor", async () => {
    const u = await member(6);
    const antes = await readAuraBalance(app, u);
    let ultimo = 0;
    for (const step of [1, 2, 3, 4, 5, 6, 7]) {
      ultimo = (await completar(u, step)).auraAwarded;
    }
    expect(ultimo).toBe(6);
    expect((await readAuraBalance(app, u)) - antes).toBe(12);
    expect(AURA_AMOUNTS.caminoStep).toBe(1);
    expect(AURA_AMOUNTS.caminoCompleto).toBe(5);
    // El cuestionario viejo y El comienzo viejo no cambian.
    expect(AURA_AMOUNTS.onboarding).toBe(5);
    expect(AURA_AMOUNTS.comienzo).toBe(20);
  });

  it("r: un alumno de otro gimnasio no cobra nada y las filas del gimnasio 1 llevan su tenant", async () => {
    const u = await member(0);
    await completar(u, 1);
    const filas = await app.db
      .select({ tenantId: schema.auraTransactions.tenantId })
      .from(schema.auraTransactions)
      .where(eq(schema.auraTransactions.userId, u));
    expect(filas.map((f) => f.tenantId)).toEqual([TENANT_TEMPLO]);

    const socio = gym2.socios[0];
    await expect(
      completeCaminoStep(
        app.db,
        { tenantId: TENANT_DOS },
        { userId: socio.id, role: "member" },
        1,
        {},
        app.log,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    const delSocio = await app.db
      .select({ id: schema.auraTransactions.id })
      .from(schema.auraTransactions)
      .where(eq(schema.auraTransactions.userId, socio.id));
    expect(delSocio).toEqual([]);
  });
});
