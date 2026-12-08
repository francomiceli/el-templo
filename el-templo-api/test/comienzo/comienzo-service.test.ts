// Fase 222.1, plan 03 (D-03 a D-07, D-10 a D-12, DP-2, DP-4, DP-5, DP-6, DP-14) — el servicio de
// El comienzo contra MySQL real. Se llama a `getComienzoState`, `markComienzoSectionRead` y
// `markComienzoClosed` directo, con el viewer armado a mano (en la ruta sale del token).
//
// Estado (tarjeta):
//   a    paga hoy, 0 clases → elegible, la I lista, auraAmount 20
//   b    inicio = fecha de corte → elegible; un día antes → no elegible (igual a NOT_ELIGIBLE)
//   c    Wellhub puro → elegible
//   d    bonificada y plan de prueba → no elegible
//   d2   hotfix 2026-12-08: paga con $0 (importada) y "Precio Zero" SÍ son el inicio → elegible hoy
//   d3   hotfix 2026-12-08: alumna con membresía importada a $0 hace 200 días que renueva con precio → no elegible
//   e    Wellhub hace 60 días + paga hoy → no elegible (DP-5)
//   f    rol coach con paga hoy → no elegible
//   g    sin la clave → no elegible
//   h    una clase más abre la II; la sesión de prueba no cuenta
//   i    seis meses sin venir: sigue en la III (D-05)
//   j    7 leídas → completed; con cierre → closed
//   k    templo-gamification apagado → auraAmount null
//   l    aislamiento entre gimnasios
// Leer una sección:
//   m-p  ritmo de D-04 y 409 sin escribir
//   q    DP-2: la k+1 se abre con una clase más que cuando se leyó la k
//   r    sin fila en member_profiles: nace con el tenant de El Templo
//   s    DP-6: skipMusculos solo cambia la V
//   t-w  el +20 de la VII: una vez, en carrera, sin módulo, con rollback
//   u2-3 primeras lecturas simultáneas sin fila (válidas y adelantadas): ninguna falla por deadlock (WR-06)
//   x    no elegible → NotFoundError y sin fila
//   y    cierre: una vez y sin pisar
//   z    el candado del ledger solo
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
import { cleanAllTestData, createTestApp } from "../helpers";
import {
  COMIENZO_NOT_ELIGIBLE,
  type ComienzoViewer,
} from "../../src/modules/comienzo/types";
import { AuraService } from "../../src/modules/aura/service";
import {
  getComienzoState,
  markComienzoClosed,
  markComienzoSectionRead,
} from "../../src/modules/comienzo/service";
import { ConflictError, NotFoundError } from "../../src/modules/shared/errors";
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
  COMIENZO_CTX,
  addDays,
  localToday,
  readAuraBalance,
  readComienzoLedger,
  readComienzoProfile,
  seedAttendance,
  seedComienzoLedgerRow,
  seedComienzoProfile,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
  seedTrialBooking,
  seedUser,
} from "./_fixtures";

describe("El comienzo: servicio (estado, lectura de una sección y cierre)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let originalDesde: string | null;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let trialPlanId: number;
  let today: string;

  beforeAll(async () => {
    app = await createTestApp();
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    today = localToday();
    await setComienzoDesde(app, addDays(today, -29));
    ({ branchId, scheduleId } = await seedSedeYHorario(app));
    planId = await seedPlan(app);
    trialPlanId = await seedPlan(app, { isTrial: true });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await restoreTemploFlags(app);
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  function viewerOf(userId: number, role: string = "member"): ComienzoViewer {
    return { userId, role };
  }

  /** Un alumno con primera paga hace `daysAgo` días. */
  async function paidMember(daysAgo = 0): Promise<number> {
    const userId = await seedUser(app, branchId);
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: addDays(today, -daysAgo),
    });
    return userId;
  }

  async function attend(userId: number, daysAgo: number): Promise<void> {
    await seedAttendance(app, {
      memberId: userId,
      branchId,
      scheduleId,
      sessionDate: addDays(today, -daysAgo),
    });
  }

  function state(userId: number) {
    return getComienzoState(app.db, COMIENZO_CTX, viewerOf(userId));
  }

  function read(
    userId: number,
    section: number,
    skipMusculos = false,
    now?: Date,
  ) {
    return markComienzoSectionRead(
      app.db,
      COMIENZO_CTX,
      viewerOf(userId),
      section,
      { skipMusculos },
      app.log,
      now,
    );
  }

  /** Un alumno de 10 días con `readCount` leídas, `classesAtLastRead` 0 y UNA clase de más. */
  async function readyAt(readCount: number): Promise<number> {
    const userId = await paidMember(10);
    await seedComienzoProfile(app, userId, {
      readCount,
      classesAtLastRead: 0,
    });
    await attend(userId, 2);
    return userId;
  }

  // ─── Estado ───────────────────────────────────────────────────────────────

  it("a: paga hoy y sin clases → elegible, la I lista, Aura 20", async () => {
    const userId = await paidMember(0);
    expect(await state(userId)).toEqual({
      eligible: true,
      readCount: 0,
      current: 1,
      currentReady: true,
      completed: false,
      closed: false,
      auraAmount: 20,
    });
  });

  it("b: inicio igual a la fecha de corte → elegible; un día antes → no elegible", async () => {
    const enElBorde = await paidMember(29);
    const unDiaAntes = await paidMember(30);
    expect((await state(enElBorde)).eligible).toBe(true);
    expect(await state(unDiaAntes)).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  it("c: Wellhub puro (primera visita hace 3 días) → elegible", async () => {
    const userId = await seedUser(app, branchId);
    await seedAttendance(app, {
      memberId: userId,
      branchId,
      scheduleId,
      sessionDate: addDays(today, -3),
      source: "wellhub",
    });
    const s = await state(userId);
    expect(s.eligible).toBe(true);
    expect(s.current).toBe(1);
  });

  it("d: bonificada y plan de prueba → no elegible", async () => {
    const casos: Array<{
      kind?: "bonificada";
      plan?: number;
    }> = [{ kind: "bonificada" }, { plan: trialPlanId }];
    for (const caso of casos) {
      const userId = await seedUser(app, branchId);
      await seedSubscription(app, {
        userId,
        planId: caso.plan ?? planId,
        branchId,
        startDate: today,
        kind: caso.kind,
      });
      expect(await state(userId), JSON.stringify(caso)).toEqual(
        COMIENZO_NOT_ELIGIBLE,
      );
    }
  });

  it("d2 (hotfix 2026-12-08): paga con $0 (importada) y 'Precio Zero' con monto son el inicio → elegible", async () => {
    const casos: Array<{ pricePaid?: number; priceType?: "zero" }> = [
      { pricePaid: 0 },
      { pricePaid: 5000, priceType: "zero" },
    ];
    for (const caso of casos) {
      const userId = await seedUser(app, branchId);
      await seedSubscription(app, {
        userId,
        planId,
        branchId,
        startDate: today,
        pricePaid: caso.pricePaid,
        priceType: caso.priceType,
      });
      expect((await state(userId)).eligible, JSON.stringify(caso)).toBe(true);
    }
  });

  it("d3 (hotfix 2026-12-08, caso de prod): membresía importada a $0 hace 200 días y renovación con precio hoy → no elegible", async () => {
    const userId = await seedUser(app, branchId);
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: addDays(today, -200),
      pricePaid: 0,
    });
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: today,
      pricePaid: 500000,
    });
    expect(await state(userId)).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  it("e: Wellhub hace 60 días y primera paga hoy → no elegible (DP-5)", async () => {
    const userId = await paidMember(0);
    await seedAttendance(app, {
      memberId: userId,
      branchId,
      scheduleId,
      sessionDate: addDays(today, -60),
      source: "wellhub",
    });
    expect(await state(userId)).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  it("f: rol coach con paga hoy → no elegible", async () => {
    const userId = await seedUser(app, branchId, { role: "coach" });
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: today,
    });
    const s = await getComienzoState(
      app.db,
      COMIENZO_CTX,
      viewerOf(userId, "coach"),
    );
    expect(s).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  it("g: sin la clave comienzo.desde nadie la ve", async () => {
    const userId = await paidMember(0);
    await setComienzoDesde(app, null);
    expect(await state(userId)).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  it("h: una clase más abre la II; la sesión de prueba no cuenta", async () => {
    const conClase = await paidMember(10);
    await seedComienzoProfile(app, conClase, {
      readCount: 1,
      classesAtLastRead: 0,
    });
    await attend(conClase, 5);
    const abierta = await state(conClase);
    expect(abierta.current).toBe(2);
    expect(abierta.currentReady).toBe(true);

    const soloPrueba = await paidMember(10);
    await seedComienzoProfile(app, soloPrueba, {
      readCount: 1,
      classesAtLastRead: 0,
    });
    await attend(soloPrueba, 5);
    await seedTrialBooking(app, {
      memberId: soloPrueba,
      scheduleId,
      bookingDate: addDays(today, -5),
    });
    const cerrada = await state(soloPrueba);
    expect(cerrada.current).toBe(2);
    expect(cerrada.currentReady).toBe(false);
  });

  it("i: seis meses sin venir con 2 leídas → sigue en la III (D-05)", async () => {
    await setComienzoDesde(app, addDays(today, -400));
    const userId = await paidMember(200);
    await seedComienzoProfile(app, userId, {
      readCount: 2,
      classesAtLastRead: 3,
    });
    await attend(userId, 190);
    await attend(userId, 185);
    await attend(userId, 180);
    const s = await state(userId);
    expect(s.readCount).toBe(2);
    expect(s.current).toBe(3);
    expect(s.currentReady).toBe(false);
  });

  it("j: 7 leídas → completed; con comienzo_closed_at → closed", async () => {
    const userId = await paidMember(20);
    await seedComienzoProfile(app, userId, {
      readCount: 7,
      classesAtLastRead: 6,
      completedAt: new Date(),
    });
    const terminado = await state(userId);
    expect(terminado.completed).toBe(true);
    expect(terminado.current).toBeNull();
    expect(terminado.currentReady).toBe(false);
    expect(terminado.closed).toBe(false);

    await seedComienzoProfile(app, userId, {
      readCount: 7,
      classesAtLastRead: 6,
      completedAt: new Date(),
      closedAt: new Date(),
    });
    expect((await state(userId)).closed).toBe(true);
  });

  it("k: templo-gamification apagado → no se promete Aura", async () => {
    const userId = await paidMember(0);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const s = await state(userId);
    expect(s.eligible).toBe(true);
    expect(s.auraAmount).toBeNull();
  });

  it("l: aislamiento entre gimnasios", async () => {
    // Un alumno de El Templo cuya ÚNICA suscripción paga es del gimnasio 2 pero apunta a un plan,
    // una sede y un alumno de El Templo: el único filtro que la frena es el de `subscriptions`.
    const userId = await seedUser(app, branchId);
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: today,
      ctx: { tenantId: TENANT_DOS },
    });
    expect(await state(userId)).toEqual(COMIENZO_NOT_ELIGIBLE);

    // Un alumno del gimnasio 2, con su plan y su paga: el gimnasio 2 no tiene la clave.
    const socio = gym2.socios[0];
    await seedSubscription(app, {
      userId: socio.id,
      planId: gym2.planId,
      branchId: gym2.branchId,
      startDate: today,
      ctx: { tenantId: TENANT_DOS },
    });
    const s = await getComienzoState(
      app.db,
      { tenantId: TENANT_DOS },
      viewerOf(socio.id),
    );
    expect(s).toEqual(COMIENZO_NOT_ELIGIBLE);
  });

  // ─── Leer una sección ─────────────────────────────────────────────────────

  it("m: leer la I con 0 clases → 1 leída, classesAtLastRead 0 y la II cerrada", async () => {
    const userId = await paidMember(0);
    const s = await read(userId, 1);
    expect(s.readCount).toBe(1);
    expect(s.current).toBe(2);
    expect(s.currentReady).toBe(false);
    const row = await readComienzoProfile(app, userId);
    expect(row?.readCount).toBe(1);
    expect(row?.classesAtLastRead).toBe(0);
    expect(row?.completedAt).toBeNull();
  });

  it("n: leer la II todavía cerrada → ConflictError y la fila igual", async () => {
    const userId = await paidMember(0);
    await read(userId, 1);
    await expect(read(userId, 2)).rejects.toBeInstanceOf(ConflictError);
    const row = await readComienzoProfile(app, userId);
    expect(row?.readCount).toBe(1);
    expect(row?.classesAtLastRead).toBe(0);
  });

  it("o: leer la IV con 1 leída → ConflictError y la fila igual", async () => {
    const userId = await readyAt(1);
    await expect(read(userId, 4)).rejects.toBeInstanceOf(ConflictError);
    expect((await readComienzoProfile(app, userId))?.readCount).toBe(1);
  });

  it("p: leer la I otra vez → el estado no cambia", async () => {
    const userId = await paidMember(0);
    const primera = await read(userId, 1);
    const segunda = await read(userId, 1);
    expect(segunda).toEqual(primera);
    expect((await readComienzoProfile(app, userId))?.readCount).toBe(1);
  });

  it("q: con 5 clases lee la I y la II sigue cerrada; con la 6.a se abre (DP-2)", async () => {
    const userId = await paidMember(10);
    for (const daysAgo of [9, 8, 7, 6, 5]) await attend(userId, daysAgo);
    const leida = await read(userId, 1);
    expect(leida.current).toBe(2);
    expect(leida.currentReady).toBe(false);
    await expect(read(userId, 2)).rejects.toBeInstanceOf(ConflictError);
    expect((await readComienzoProfile(app, userId))?.classesAtLastRead).toBe(5);

    await attend(userId, 2);
    const abierta = await state(userId);
    expect(abierta.current).toBe(2);
    expect(abierta.currentReady).toBe(true);
  });

  it("r: sin fila en member_profiles, leer la I la crea con el gimnasio de El Templo", async () => {
    const userId = await paidMember(0);
    expect(await readComienzoProfile(app, userId)).toBeNull();
    await read(userId, 1);
    const row = await readComienzoProfile(app, userId);
    expect(row?.tenantId).toBe(TENANT_TEMPLO);
    expect(row?.readCount).toBe(1);
  });

  it("s: skipMusculos solo cambia la V (DP-6)", async () => {
    const enLaV = await readyAt(4);
    const trasLaV = await read(enLaV, 5, true);
    expect(trasLaV.readCount).toBe(6);
    expect(trasLaV.current).toBe(7);

    const enLaIV = await readyAt(3);
    const trasLaIV = await read(enLaIV, 4, true);
    expect(trasLaIV.readCount).toBe(4);
  });

  it("t: la VII da +20 una sola vez y el saldo sube 20", async () => {
    const userId = await readyAt(6);
    const spy = vi.spyOn(AuraService.prototype, "awardInTransaction");
    const s = await read(userId, 7);
    expect(s.completed).toBe(true);
    expect(s.current).toBeNull();
    expect(
      (await readComienzoProfile(app, userId))?.completedAt,
    ).not.toBeNull();
    expect(await readComienzoLedger(app, userId)).toEqual([
      { amount: 20, referenceType: "comienzo", referenceId: userId },
    ]);
    expect(await readAuraBalance(app, userId)).toBe(20);

    const otraVez = await read(userId, 7);
    expect(otraVez).toEqual(s);
    expect(await readComienzoLedger(app, userId)).toHaveLength(1);
    expect(await readAuraBalance(app, userId)).toBe(20);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("u: dos lecturas de la VII a la vez → una sola fila, +20 y 7 leídas", async () => {
    const userId = await readyAt(6);
    const spy = vi.spyOn(AuraService.prototype, "awardInTransaction");
    const results = await Promise.allSettled([
      read(userId, 7),
      read(userId, 7),
    ]);
    // Las dos responden sin error: la segunda espera el candado y ve `already-read` (WR-06).
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(await readComienzoLedger(app, userId)).toHaveLength(1);
    expect(await readAuraBalance(app, userId)).toBe(20);
    expect((await readComienzoProfile(app, userId))?.readCount).toBe(7);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("u2: varias primeras lecturas a la vez de un alumno sin fila → todas responden sin error (WR-06)", async () => {
    const userId = await paidMember(0);
    expect(await readComienzoProfile(app, userId)).toBeNull();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => read(userId, 1)),
    );
    const failed = results.flatMap((r) =>
      r.status === "rejected" ? [String(r.reason)] : [],
    );
    // Un deadlock de MySQL (1213) o un timeout de candado se ve acá con su texto.
    expect(failed).toEqual([]);
    for (const r of results) {
      expect(r.status === "fulfilled" && r.value.readCount).toBe(1);
    }
    const row = await readComienzoProfile(app, userId);
    expect(row?.readCount).toBe(1);
    expect(row?.tenantId).toBe(TENANT_TEMPLO);
  });

  it("u3: varias lecturas adelantadas a la vez de un alumno sin fila → todas dan 409, ninguna deadlock (WR-06)", async () => {
    const userId = await paidMember(0);
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => read(userId, 2)),
    );
    for (const r of results) {
      expect(r.status).toBe("rejected");
      expect(r.status === "rejected" && r.reason).toBeInstanceOf(ConflictError);
    }
    expect((await readComienzoProfile(app, userId))?.readCount).toBe(0);
  });

  it("v: sin templo-gamification la VII completa y no escribe en el ledger", async () => {
    const userId = await readyAt(6);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const s = await read(userId, 7);
    expect(s.completed).toBe(true);
    expect(s.auraAmount).toBeNull();
    expect(await readComienzoLedger(app, userId)).toHaveLength(0);
    expect(await readAuraBalance(app, userId)).toBe(0);
  });

  it("w: si el Aura falla con otro error no se guarda nada y la VII se puede releer", async () => {
    const userId = await readyAt(6);
    vi.spyOn(AuraService.prototype, "awardInTransaction").mockRejectedValueOnce(
      new Error("falla"),
    );
    await expect(read(userId, 7)).rejects.toThrow("falla");
    const row = await readComienzoProfile(app, userId);
    expect(row?.readCount).toBe(6);
    expect(row?.completedAt).toBeNull();
    expect(await readComienzoLedger(app, userId)).toHaveLength(0);

    const s = await read(userId, 7);
    expect(s.completed).toBe(true);
    expect(await readComienzoLedger(app, userId)).toHaveLength(1);
    expect(await readAuraBalance(app, userId)).toBe(20);
  });

  it("x: un rol que no es member → NotFoundError y sin fila nueva", async () => {
    const userId = await seedUser(app, branchId, { role: "coach" });
    await seedSubscription(app, {
      userId,
      planId,
      branchId,
      startDate: today,
    });
    await expect(
      markComienzoSectionRead(
        app.db,
        COMIENZO_CTX,
        viewerOf(userId, "coach"),
        1,
        { skipMusculos: false },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await readComienzoProfile(app, userId)).toBeNull();
  });

  it("y: el cierre falla antes de terminar y se marca una sola vez", async () => {
    const enCurso = await readyAt(3);
    await expect(
      markComienzoClosed(app.db, COMIENZO_CTX, viewerOf(enCurso)),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await readComienzoProfile(app, enCurso))?.closedAt).toBeNull();

    const terminado = await paidMember(20);
    await seedComienzoProfile(app, terminado, {
      readCount: 7,
      classesAtLastRead: 6,
      completedAt: new Date(),
    });
    const primero = new Date(Date.now() - 3_600_000);
    const s = await markComienzoClosed(
      app.db,
      COMIENZO_CTX,
      viewerOf(terminado),
      app.log,
      primero,
    );
    expect(s.closed).toBe(true);
    const marca = (await readComienzoProfile(app, terminado))?.closedAt;
    expect(marca?.getTime()).toBe(Math.floor(primero.getTime() / 1000) * 1000);

    await markComienzoClosed(
      app.db,
      COMIENZO_CTX,
      viewerOf(terminado),
      app.log,
      new Date(),
    );
    expect((await readComienzoProfile(app, terminado))?.closedAt).toEqual(
      marca,
    );
  });

  it("z: el candado del ledger solo: un premio anterior no rompe la VII", async () => {
    const userId = await readyAt(6);
    await seedComienzoLedgerRow(app, userId, 20);
    const s = await read(userId, 7);
    expect(s.completed).toBe(true);
    const row = await readComienzoProfile(app, userId);
    expect(row?.readCount).toBe(7);
    expect(row?.completedAt).not.toBeNull();
    expect(await readComienzoLedger(app, userId)).toHaveLength(1);
  });
});
