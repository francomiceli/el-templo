// Fase 228, plan 05 (F-01, F-02, T-04 a T-10, T-23, R-01; REQ-03, REQ-07 a REQ-10, REQ-13) — el
// servicio del camino nuevo contra MySQL real. Se llama a las funciones directo, con el viewer
// armado a mano (en la ruta sale del token).
//
// Entrada:   a matriz REQ-07 · b stamp:false · c no se pisa · d cuestionario viejo · e REQ-08 ·
//            f rol coach · g R-01 · h estado inicial · i REQ-09 · j aislamiento
// Escritura: k objetivo + Aura +1 · l goal solo en el 1 · m painPoint solo en el 3 · n bloqueado ·
//            o F-02 · p saltear · q fuera de rango · r no elegible · s +5 viejo ya dado: el I da 0 ·
//            t los 7: +1 por paso y +5 · u sin gamificación · v splash · w REQ-03 · x rollback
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
  markCaminoSplashShown,
  resolveCaminoAuthInfo,
  skipCaminoStep,
} from "../../src/modules/camino/service";
import { CAMINO_AUTH_FALLBACK } from "../../src/modules/camino/types";
import { getComienzoState } from "../../src/modules/comienzo/service";
import { ConflictError, NotFoundError } from "../../src/modules/shared/errors";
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
  seedAttendance,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
  seedUser,
} from "../comienzo/_fixtures";

const NOW_A = new Date("2026-01-10T12:00:00Z");
const NOW_B = new Date("2026-01-11T12:00:00Z");

describe("Tu camino nuevo: servicio (entrada, pasos, Aura y splash)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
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
    await limpiarSegundoGimnasio(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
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

  // ─── helpers ──────────────────────────────────────────────────────────────

  const viewerOf = (userId: number, role: string = "member") => ({
    userId,
    role,
  });

  /** Un alumno con primera paga hace `daysAgo` días. */
  async function paidMember(daysAgo = 60): Promise<number> {
    const userId = await seedUser(app, branchId);
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: addDays(today, -daysAgo),
    });
    return userId;
  }

  /** `n` clases en días distintos, todas dentro de la ventana (desde el inicio hasta hoy). */
  async function attendN(userId: number, n: number): Promise<void> {
    for (let i = 1; i <= n; i++) {
      await seedAttendance(app, {
        memberId: userId,
        branchId,
        scheduleId,
        sessionDate: addDays(today, -i),
      });
    }
  }

  function auth(userId: number, stamp: boolean, role = "member", now?: Date) {
    return resolveCaminoAuthInfo(
      app.db,
      COMIENZO_CTX,
      { id: userId, role },
      { stamp },
      app.log,
      now,
    );
  }

  /** Un alumno ya estampado en el camino nuevo, con `classes` clases. */
  async function enteredMember(classes = 0, daysAgo = 60): Promise<number> {
    const userId = await paidMember(daysAgo);
    await attendN(userId, classes);
    await auth(userId, true);
    return userId;
  }

  function state(userId: number) {
    return getCaminoState(app.db, COMIENZO_CTX, viewerOf(userId));
  }
  function complete(
    userId: number,
    step: number,
    body: Parameters<typeof completeCaminoStep>[4] = {},
    now?: Date,
  ) {
    return completeCaminoStep(
      app.db,
      COMIENZO_CTX,
      viewerOf(userId),
      step,
      body,
      app.log,
      now,
    );
  }
  function skip(userId: number, step: number, now?: Date) {
    return skipCaminoStep(app.db, COMIENZO_CTX, viewerOf(userId), step, now);
  }
  function splash(userId: number, now?: Date) {
    return markCaminoSplashShown(app.db, COMIENZO_CTX, viewerOf(userId), now);
  }

  async function marks(userId: number) {
    const [row] = await app.db
      .select({
        enteredAt: schema.memberProfiles.camino2EnteredAt,
        splashAt: schema.memberProfiles.camino2SplashOfferedAt,
        goal: schema.memberProfiles.caminoGoal,
        pain: schema.memberProfiles.painPoint,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function stepRow(userId: number, step: number) {
    const [row] = await app.db
      .select({
        completedAt: schema.caminoSteps.completedAt,
        skippedAt: schema.caminoSteps.skippedAt,
      })
      .from(schema.caminoSteps)
      .where(
        and(
          tenantWhere(schema.caminoSteps, COMIENZO_CTX),
          eq(schema.caminoSteps.userId, userId),
          eq(schema.caminoSteps.step, step),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function ledger(userId: number, sourceType: string) {
    return app.db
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
          eq(schema.auraTransactions.sourceType, sourceType as "comienzo"),
        ),
      );
  }

  async function setProfile(
    userId: number,
    set: { onboardingCompletedAt?: Date },
  ) {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(COMIENZO_CTX, { userId, ...set }))
      .onDuplicateKeyUpdate({ set: { userId, ...set } });
  }

  // ─── Entrada ──────────────────────────────────────────────────────────────

  it("a: encendido → nuevo, estampa y splash pendiente (alta de hace 60 días, F-01)", async () => {
    const userId = await paidMember(60);
    const info = await auth(userId, true);
    expect(info).toEqual({ mode: "nuevo", splashPending: true, on: true });
    expect((await marks(userId))?.enteredAt).not.toBeNull();
  });

  const apagados: Array<[string, PrimerMesRaw]> = [
    ["activo 0", { desde: "HOY", activo: "0" }],
    ["activo ausente", { desde: "HOY", activo: null }],
    ["desde ausente", { desde: null, activo: "1" }],
    ["desde 2026-02-30", { desde: "2026-02-30", activo: "1" }],
    ["activo 'si'", { desde: "HOY", activo: "si" }],
  ];
  for (const [name, cfg] of apagados) {
    it(`a: ${name} → viejo y sin marca`, async () => {
      await setPrimerMesConfig(app, {
        desde: cfg.desde === "HOY" ? today : cfg.desde,
        activo: cfg.activo,
      });
      const userId = await paidMember(60);
      const info = await auth(userId, true);
      expect(info).toEqual({ mode: "viejo", splashPending: false, on: false });
      expect((await marks(userId))?.enteredAt ?? null).toBeNull();
    });
  }

  it("b: stamp false con encendido → nuevo pero la columna sigue NULL", async () => {
    const userId = await paidMember(60);
    const info = await auth(userId, false);
    expect(info.mode).toBe("nuevo");
    expect((await marks(userId))?.enteredAt ?? null).toBeNull();
  });

  it("c: estampar dos veces con now distintos no pisa la marca", async () => {
    const userId = await paidMember(60);
    await auth(userId, true, "member", NOW_A);
    await auth(userId, true, "member", NOW_B);
    expect((await marks(userId))?.enteredAt?.getTime()).toBe(NOW_A.getTime());
  });

  it("d: con el cuestionario viejo hecho → viejo y sin marca", async () => {
    const userId = await paidMember(60);
    await setProfile(userId, { onboardingCompletedAt: new Date() });
    expect((await auth(userId, true)).mode).toBe("viejo");
    expect((await marks(userId))?.enteredAt ?? null).toBeNull();
  });

  it("e: REQ-08 estampado y luego apagado → sigue nuevo, sin splash, on false", async () => {
    const userId = await enteredMember(0);
    await setPrimerMesConfig(app, { desde: today, activo: "0" });
    expect(await auth(userId, true)).toEqual({
      mode: "nuevo",
      splashPending: false,
      on: false,
    });
  });

  it("f: rol coach encendido → viejo y sin fila en member_profiles", async () => {
    const coachId = await seedUser(app, branchId, { role: "coach" });
    expect(await auth(coachId, true, "coach")).toEqual({
      mode: "viejo",
      splashPending: false,
      on: true,
    });
    expect(await marks(coachId)).toBeNull();
  });

  it("g: R-01 un error en la base devuelve el valor de respaldo y no lanza", async () => {
    const userId = await paidMember(60);
    vi.spyOn(app.db, "select").mockImplementation(() => {
      throw new Error("base caída");
    });
    const info = await auth(userId, true);
    expect(info).toEqual(CAMINO_AUTH_FALLBACK);
    expect(info).toEqual({ mode: "viejo", splashPending: false, on: false });
  });

  it("h: estampado sin clases → elegible, pingpong, [disponible, bloqueado x6], Aura 1 por paso y 5 al completar", async () => {
    const userId = await enteredMember(0);
    const s = await state(userId);
    expect(s.eligible).toBe(true);
    expect(s.card).toBe("pingpong");
    expect(s.mode).toBe("nuevo");
    expect(s.steps.map((v) => v.status)).toEqual([
      "disponible",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
    ]);
    expect(s.aura).toEqual({ firstStep: 1, complete: 5 });
    expect(s.auraAwarded).toBe(0);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    expect((await state(userId)).aura).toEqual({
      firstStep: null,
      complete: null,
    });
  });

  it("i: REQ-09 alumno de El comienzo (10 días, antes del corte nuevo) sigue con la tarjeta vieja", async () => {
    const userId = await paidMember(10);
    await setProfile(userId, { onboardingCompletedAt: new Date() });
    await app.db
      .update(schema.memberProfiles)
      .set({ comienzoReadCount: 3 })
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
    const before = await getComienzoState(
      app.db,
      COMIENZO_CTX,
      viewerOf(userId),
    );
    const s = await state(userId);
    expect(s.card).toBe("viejo");
    expect(s.eligible).toBe(false);
    expect(await auth(userId, true)).toMatchObject({ mode: "viejo" });
    const after = await getComienzoState(
      app.db,
      COMIENZO_CTX,
      viewerOf(userId),
    );
    expect(before.eligible).toBe(true);
    expect(before.readCount).toBe(3);
    expect(after).toEqual(before);

    const hoy = await paidMember(0);
    await setProfile(hoy, { onboardingCompletedAt: new Date() });
    expect((await state(hoy)).card).toBe("pingpong");
  });

  it("j: gimnasio 2 sin claves → viejo y nunca pingpong", async () => {
    const socio = gym2.socios[0];
    await seedSubscription(app, {
      userId: socio.id,
      planId: gym2.planId,
      branchId: gym2.branchId,
      startDate: today,
      ctx: { tenantId: TENANT_DOS },
    });
    const ctx2 = { tenantId: TENANT_DOS };
    const info = await resolveCaminoAuthInfo(
      app.db,
      ctx2,
      { id: socio.id, role: "member" },
      { stamp: true },
    );
    expect(info).toEqual({ mode: "viejo", splashPending: false, on: false });
    const s = await getCaminoState(app.db, ctx2, viewerOf(socio.id));
    expect(s.card).not.toBe("pingpong");
    expect(s.on).toBe(false);
  });

  // ─── Escritura ────────────────────────────────────────────────────────────

  it("k: completar el 1 con goal fuerza → objetivo guardado y +1 una sola vez", async () => {
    const userId = await enteredMember(0);
    const s = await complete(userId, 1, { goal: "fuerza" });
    expect(s.auraAwarded).toBe(1);
    expect(s.steps[0].status).toBe("completado");
    expect((await marks(userId))?.goal).toBe("fuerza");
    expect(await ledger(userId, "onboarding_completion")).toEqual([
      { amount: 1, referenceType: "primer_paso", referenceId: userId },
    ]);
    const again = await complete(userId, 1, { goal: "fuerza" });
    expect(again.auraAwarded).toBe(0);
    expect(await ledger(userId, "onboarding_completion")).toHaveLength(1);
  });

  it("l: goal mandado con el paso 2 no cambia camino_goal", async () => {
    const userId = await enteredMember(1);
    await complete(userId, 1, { goal: "fuerza" });
    await complete(userId, 2, { goal: "calistenia" });
    expect((await marks(userId))?.goal).toBe("fuerza");
  });

  it("m: painPoint solo se guarda con el paso 3", async () => {
    const userId = await enteredMember(2);
    await complete(userId, 1, { painPoint: "tiempo" });
    expect((await marks(userId))?.pain ?? null).toBeNull();
    await complete(userId, 3, { painPoint: "tiempo" });
    expect((await marks(userId))?.pain).toBe("tiempo");
  });

  it("n: completar el 2 con 0 clases → ConflictError y sin fila para el 2", async () => {
    const userId = await enteredMember(0);
    await expect(complete(userId, 2)).rejects.toBeInstanceOf(ConflictError);
    expect(await stepRow(userId, 2)).toBeNull();
  });

  it("o: F-02 saltear el 2 no frena el 3; completar el 2 después sí vale (P-03)", async () => {
    const userId = await enteredMember(1);
    await skip(userId, 2);
    await attendN(userId, 2);
    const s = await state(userId);
    expect(s.steps[1].status).toBe("salteado");
    expect(s.steps[2].status).toBe("disponible");
    await complete(userId, 3);
    expect((await stepRow(userId, 3))?.completedAt).not.toBeNull();
    expect((await stepRow(userId, 2))?.skippedAt).not.toBeNull();
    await complete(userId, 2);
    expect((await state(userId)).steps[1].status).toBe("completado");
  });

  it("p: saltear el 1; saltear otra vez no cambia; saltear un completado lo deja completado", async () => {
    const userId = await enteredMember(1);
    await skip(userId, 1, NOW_A);
    expect((await state(userId)).steps[0].status).toBe("salteado");
    await skip(userId, 1, NOW_B);
    expect((await stepRow(userId, 1))?.skippedAt?.getTime()).toBe(
      NOW_A.getTime(),
    );
    await complete(userId, 2);
    await skip(userId, 2);
    expect((await state(userId)).steps[1].status).toBe("completado");
  });

  it("q: paso 0 y paso 8 → ConflictError", async () => {
    const userId = await enteredMember(0);
    await expect(complete(userId, 0)).rejects.toBeInstanceOf(ConflictError);
    await expect(complete(userId, 8)).rejects.toBeInstanceOf(ConflictError);
    await expect(skip(userId, 8)).rejects.toBeInstanceOf(ConflictError);
  });

  it("r: no elegible (coach, o member viejo con inicio anterior al corte) → NotFoundError", async () => {
    const coachId = await seedUser(app, branchId, { role: "coach" });
    const coach = viewerOf(coachId, "coach");
    await expect(
      completeCaminoStep(app.db, COMIENZO_CTX, coach, 1, {}),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      skipCaminoStep(app.db, COMIENZO_CTX, coach, 1),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      markCaminoSplashShown(app.db, COMIENZO_CTX, coach),
    ).rejects.toBeInstanceOf(NotFoundError);

    const viejo = await paidMember(10);
    await setProfile(viejo, { onboardingCompletedAt: new Date() });
    await expect(complete(viejo, 1)).rejects.toBeInstanceOf(NotFoundError);
    await expect(skip(viejo, 1)).rejects.toBeInstanceOf(NotFoundError);
    await expect(splash(viejo)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("s: ya hay un onboarding_completion viejo sin referencia → el paso 1 no acredita", async () => {
    const userId = await enteredMember(0);
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(COMIENZO_CTX, {
        userId,
        sourceType: "onboarding_completion" as const,
        amount: 5,
        description: "viejo",
      }),
    );
    const s = await complete(userId, 1);
    expect(s.auraAwarded).toBe(0);
    expect(await ledger(userId, "onboarding_completion")).toHaveLength(1);
  });

  it("t: los 7 en orden 7..1 con 6 clases → completed, card none, +1 por paso y +5 una vez", async () => {
    const userId = await enteredMember(6);
    let last = await state(userId);
    for (const step of [7, 6, 5, 4, 3, 2, 1]) {
      last = await complete(userId, step);
    }
    expect(last.completed).toBe(true);
    expect(last.card).toBe("none");
    expect(last.completedCount).toBe(7);
    expect(last.auraAwarded).toBe(1 + 5);
    expect(await ledger(userId, "comienzo")).toEqual(
      expect.arrayContaining([
        { amount: 5, referenceType: "comienzo", referenceId: userId },
      ]),
    );
    expect(await ledger(userId, "comienzo")).toHaveLength(7);
    expect(await ledger(userId, "onboarding_completion")).toHaveLength(1);
  });

  it("u: sin templo-gamification no hay movimientos en el libro", async () => {
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const userId = await enteredMember(6);
    for (const step of [1, 2, 3, 4, 5, 6, 7]) await complete(userId, step);
    expect(await ledger(userId, "onboarding_completion")).toHaveLength(0);
    expect(await ledger(userId, "comienzo")).toHaveLength(0);
  });

  it("v: el splash se marca una vez y después splashPending es false", async () => {
    const userId = await enteredMember(0);
    expect((await auth(userId, false)).splashPending).toBe(true);
    await splash(userId, NOW_A);
    expect((await auth(userId, false)).splashPending).toBe(false);
    await splash(userId, NOW_B);
    expect((await marks(userId))?.splashAt?.getTime()).toBe(NOW_A.getTime());
  });

  it("w: REQ-03 con el paso 1 salteado y sin splash → splashPending false", async () => {
    const userId = await enteredMember(0);
    await skip(userId, 1);
    expect((await auth(userId, false)).splashPending).toBe(false);
  });

  it("x: si el Aura falla, el paso 1 queda sin completar ni objetivo; sin el mock se completa", async () => {
    const userId = await enteredMember(0);
    vi.spyOn(AuraService.prototype, "awardInTransaction").mockRejectedValueOnce(
      new Error("falla"),
    );
    await expect(complete(userId, 1, { goal: "fuerza" })).rejects.toThrow(
      "falla",
    );
    expect((await stepRow(userId, 1))?.completedAt ?? null).toBeNull();
    expect((await marks(userId))?.goal ?? null).toBeNull();
    const s = await complete(userId, 1, { goal: "fuerza" });
    expect(s.steps[0].status).toBe("completado");
    expect(s.auraAwarded).toBe(1);
  });
});
