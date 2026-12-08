// Fase 222, plan 04 (D-05, D-06, D-07, D-09, DP-3, DP-5, DP-7) — los datos de los accionables
// contra MySQL real. Llama a `buildAccionables` con el roster armado a mano. Casos:
//   A    paga desde C-8 y 2 asistencias → "nuevo": "día 9 · 3.ª clase"
//   B/B2/B3/B4  auditoría 2026-12-08 (fila 5): la membresía regalada (bonificada) o del equipo (staff)
//        SÍ es el inicio de "nuevo"; "Tu camino" no cambia
//   N2   auditoría 2026-12-08 (fila 4): compró y la membresía empieza después → "día 1 · 1.ª clase"
//   P1-P3  auditoría 2026-12-08 (fila 3): alumno que nunca empezó → "prueba"; cuenta del equipo → sin grupo
//   T4   auditoría 2026-12-08 (fila 9): el aniversario no sale a quien nunca vino ni vuelve tras 30 días o más
//   W1-W4  auditoría 2026-12-08 (fila 6): anotada por Wellhub sin inicio → "día 1 · 1.ª clase"
//   D    plan de prueba → no es "nuevo"
//   C2/C3/C4  hotfix 2026-12-08: paga importada con $0 y "Precio Zero" SÍ son el inicio (C4: la
//        alumna que viene desde hace meses con membresías importadas a $0 no es "nueva" al renovar)
//   T1/T2  hotfix 2026-12-08: la persona de prueba no se repite en "nuevo" ni en el aniversario
//   E    exalumno (paga vieja y otra reciente) → no es "nuevo"
//   F    Wellhub puro, primera visita C-3 → "día 4 · 2.ª clase"
//   G    DP-5: Wellhub hace un año + primera paga hoy → NO es "nuevo"
//   G2   DP-5 al revés: paga C-5 y Wellhub C-3 → "día 6 · 2.ª clase"
//   H    la sesión de prueba no cuenta como clase → "día 6 · 2.ª clase"
//   I    "2.ª prueba" con una prueba anterior viva; con la anterior cancelada, no
//   J    "vuelve" a los 20 días
//   K    molestia moderada: con permiso sí, sin permiso no se lee el registro (D-04)
//   222.1 D-13 / DP-10 (casos "El comienzo", con la fecha de corte puesta DENTRO de cada caso):
//   CA   sin fila en member_profiles → "día 9 · 3.ª clase · Tu camino 0/7"
//   CB   con 3 leídas → "... · Tu camino 3/7 · último: Tu semana"
//   CC   con las 7 leídas → "... · Tu camino completo ✓" (222.1-13)
//   CD   inicio anterior a la fecha de corte → sin sufijo
//   aislamiento: datos del gimnasio 2 no entran en los grupos del gimnasio 1
//   loadScheduleToday: hoy en la zona de la sede del horario
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { buildAccionables } from "../../src/modules/accionables/build";
import { loadScheduleToday } from "../../src/modules/accionables/facts";
import type { AccionableRosterEntry } from "../../src/modules/accionables/facts";
import type {
  AccionableGroupKey,
  AccionablesView,
} from "../../src/modules/accionables/types";

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const SEDE_TZ = "America/Argentina/Buenos_Aires";

type PriceType = "regular" | "zero" | "credit_card";
type MembershipKind = "paga" | "bonificada" | "staff";

describe("Accionables: datos de cada alumno (facts + build)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let scheduleId: number;
  let commonPlanId: number;
  let trialPlanId: number;
  /** Día de la clase: hoy en la sede. Todo lo demás es relativo a este día. */
  let C: string;
  let seq = 0;
  let comienzoDesdeOriginal: string | null;

  beforeAll(async () => {
    app = await createTestApp();
    // 222.1 DP-15: nadie elegible para El comienzo, así el texto de Nuevo es el de siempre.
    comienzoDesdeOriginal = await readComienzoDesde(app);
    await setComienzoDesde(app, "9999-12-31");
  });

  afterAll(async () => {
    await setComienzoDesde(app, comienzoDesdeOriginal);
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    seq += 1;
    C = todayInTz(SEDE_TZ);

    const stamp = `${Date.now().toString(36)}${seq}`;
    const [branch] = await app.db.insert(schema.branches).values({
      name: `Sede ${stamp}`,
      code: `AB${stamp}`.slice(0, 20),
      country: "AR",
      timezone: SEDE_TZ,
    });
    branchId = Number(branch.insertId);

    const [activity] = await app.db.insert(schema.activities).values({
      name: `Act-${stamp}`,
    });
    const [sched] = await app.db.insert(schema.schedules).values({
      activityId: Number(activity.insertId),
      branchId,
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "11:00",
      isActive: true,
    });
    scheduleId = Number(sched.insertId);

    commonPlanId = await insertPlan(`Plan común ${stamp}`, false);
    trialPlanId = await insertPlan(`Plan de prueba ${stamp}`, true);
  });

  // ─── seeds directos ───────────────────────────────────────────────────────

  async function insertPlan(name: string, isTrial: boolean): Promise<number> {
    const [res] = await app.db.insert(schema.subscriptionPlans).values({
      name,
      planTier: "flex",
      bookingMode: "flexible",
      planCategory: "presencial",
      priceRegular: 15000,
      priceZero: 10000,
      durationDays: 30,
      classesPerWeek: 3,
      isTrial,
    });
    return Number(res.insertId);
  }

  async function insertMember(
    role: "member" | "coach" = "member",
  ): Promise<number> {
    seq += 1;
    const [res] = await app.db.insert(schema.users).values({
      email: `acc-build-${seq}-${Date.now()}@test.com`,
      passwordHash: "x",
      firstName: "Alumno",
      lastName: `N${seq}`,
      role,
      status: "activo",
      branchId,
    });
    return Number(res.insertId);
  }

  async function subscribe(
    userId: number,
    startDate: string,
    opts: {
      planId?: number;
      kind?: MembershipKind;
      pricePaid?: number;
      priceType?: PriceType;
    } = {},
  ): Promise<void> {
    await app.db.insert(schema.subscriptions).values({
      userId,
      planId: opts.planId ?? commonPlanId,
      branchId,
      status: "active",
      startDate,
      endDate: addDays(startDate, 30),
      pricePaid: opts.pricePaid ?? 15000,
      priceTypeApplied: opts.priceType ?? "regular",
      membershipKind: opts.kind ?? "paga",
    });
  }

  async function attend(
    memberId: number,
    sessionDate: string,
    opts: {
      source?: "qr" | "manual" | "wellhub" | "wellhub_manual";
      withSchedule?: boolean;
    } = {},
  ): Promise<void> {
    await app.db.insert(schema.attendance).values({
      memberId,
      branchId,
      scheduleId: opts.withSchedule === false ? null : scheduleId,
      sessionDate,
      checkedInAt: new Date(`${sessionDate}T13:05:00Z`),
      source: opts.source ?? "qr",
    });
  }

  async function bookTrial(
    memberId: number,
    bookingDate: string,
    status: "reservado" | "cancelado" | "confirmado" = "reservado",
  ): Promise<void> {
    await app.db.insert(schema.bookings).values({
      memberId,
      scheduleId,
      bookingDate,
      status,
      isTrial: true,
    });
  }

  async function seedCheckIn(
    userId: number,
    questionType: "energy" | "soreness" | "sleep",
    value: string,
    date: string,
    bodyArea?: string,
  ): Promise<void> {
    await app.db.insert(schema.checkInResponses).values({
      userId,
      questionType,
      value,
      bodyArea: bodyArea ?? null,
      date,
    });
  }

  function entry(
    memberId: number,
    overrides: Partial<AccionableRosterEntry> = {},
  ): AccionableRosterEntry {
    return {
      memberId,
      isTrial: false,
      invitation: null,
      isWellhub: false,
      dateOfBirth: null,
      createdAt: null,
      questionnaire: null,
      ...overrides,
    };
  }

  async function build(
    roster: AccionableRosterEntry[],
    opts: { includeCheckIns?: boolean; today?: string } = {},
  ): Promise<AccionablesView> {
    return buildAccionables(
      app.db,
      CTX,
      {
        classDate: C,
        today: opts.today ?? C,
        includeCheckIns: opts.includeCheckIns ?? true,
        roster,
      },
      app.log,
    );
  }

  function membersOf(
    view: AccionablesView,
    key: AccionableGroupKey,
  ): Map<number, string | null> {
    const group = view.groups.find((g) => g.key === key);
    return new Map((group?.members ?? []).map((m) => [m.memberId, m.detail]));
  }

  // ─── "Nuevo" (D-06, DP-5) ─────────────────────────────────────────────────

  it("A: paga desde C-8 y dos asistencias → nuevo, día 9, 3.ª clase", async () => {
    const a = await insertMember();
    await subscribe(a, addDays(C, -8));
    await attend(a, addDays(C, -6));
    await attend(a, addDays(C, -3));

    const nuevo = membersOf(await build([entry(a)]), "nuevo");
    expect(nuevo.get(a)).toBe("día 9 · 3.ª clase");
  });

  it("B (auditoría 2026-12-08, fila 5): una sola membresía bonificada hace 3 días → nuevo, día 4", async () => {
    const b = await insertMember();
    await subscribe(b, addDays(C, -3), { kind: "bonificada" });

    const nuevo = membersOf(await build([entry(b)]), "nuevo");
    expect(nuevo.get(b)).toBe("día 4 · 1.ª clase");
  });

  it("B2 (auditoría 2026-12-08, fila 5): la membresía del equipo (staff) cuenta igual que cualquier alumno", async () => {
    const b = await insertMember();
    await subscribe(b, addDays(C, -3), { kind: "staff" });

    const nuevo = membersOf(await build([entry(b)]), "nuevo");
    expect(nuevo.get(b)).toBe("día 4 · 1.ª clase");
  });

  it("B3 (auditoría 2026-12-08, fila 5): regalada hace 20 días y paga hace 3 → el inicio es el de la regalada (día 21)", async () => {
    const b = await insertMember();
    await subscribe(b, addDays(C, -20), { kind: "bonificada" });
    await subscribe(b, addDays(C, -3));
    await attend(b, addDays(C, -10));

    const nuevo = membersOf(await build([entry(b)]), "nuevo");
    expect(nuevo.get(b)).toBe("día 21 · 2.ª clase");
  });

  it("B4 (auditoría 2026-12-08, fila 5): el inicio regalado no cambia 'Tu camino' (solo cuenta la paga o Wellhub)", async () => {
    const regalada = await insertMember();
    const paga = await insertMember();
    await subscribe(regalada, addDays(C, -3), { kind: "bonificada" });
    await subscribe(paga, addDays(C, -3));

    await setComienzoDesde(app, addDays(C, -29));
    try {
      const nuevo = membersOf(
        await build([entry(regalada), entry(paga)]),
        "nuevo",
      );
      expect(nuevo.get(regalada)).toBe("día 4 · 1.ª clase");
      expect(nuevo.get(paga)).toBe("día 4 · 1.ª clase · Tu camino 0/7");
    } finally {
      await setComienzoDesde(app, "9999-12-31");
    }
  });

  it("C2 (hotfix 2026-12-08): paga con price_paid = 0 (importada) también es el inicio", async () => {
    const c = await insertMember();
    await subscribe(c, addDays(C, -3), { pricePaid: 0, priceType: "regular" });

    const nuevo = membersOf(await build([entry(c)]), "nuevo");
    expect(nuevo.get(c)).toBe("día 4 · 1.ª clase");
  });

  it("C3 (hotfix 2026-12-08): 'Precio Zero' con monto es una paga y cuenta", async () => {
    const c = await insertMember();
    await subscribe(c, addDays(C, -3), { pricePaid: 5000, priceType: "zero" });

    const nuevo = membersOf(await build([entry(c)]), "nuevo");
    expect(nuevo.get(c)).toBe("día 4 · 1.ª clase");
  });

  it("C4 (hotfix 2026-12-08, caso de prod): viene desde hace meses con membresías importadas a $0 y renueva con precio → NO es nueva", async () => {
    const c = await insertMember();
    await subscribe(c, addDays(C, -240), { pricePaid: 0 });
    await subscribe(c, addDays(C, -150), { pricePaid: 0 });
    await subscribe(c, addDays(C, -3), { pricePaid: 500000 });
    await attend(c, addDays(C, -200));
    await attend(c, addDays(C, -7));

    expect(membersOf(await build([entry(c)]), "nuevo").has(c)).toBe(false);
  });

  it("D: paga de un plan de prueba → no es nuevo", async () => {
    const d = await insertMember();
    await subscribe(d, addDays(C, -3), { planId: trialPlanId });

    expect(membersOf(await build([entry(d)]), "nuevo").has(d)).toBe(false);
  });

  it("E: exalumno que vuelve (paga vieja y otra reciente) → no es nuevo", async () => {
    const e = await insertMember();
    await subscribe(e, addDays(C, -400));
    await subscribe(e, addDays(C, -5));

    expect(membersOf(await build([entry(e)]), "nuevo").has(e)).toBe(false);
  });

  it("F: Wellhub puro, primera visita en C-3 → nuevo, día 4, 2.ª clase", async () => {
    const f = await insertMember();
    await attend(f, addDays(C, -3), { source: "wellhub" });

    const nuevo = membersOf(await build([entry(f)]), "nuevo");
    expect(nuevo.get(f)).toBe("día 4 · 2.ª clase");
  });

  it("P1 (auditoría 2026-12-08, fila 3): alumno sin membresías ni Wellhub con reserva común → prueba, no nuevo ni vuelve", async () => {
    const p = await insertMember();
    await attend(p, addDays(C, -60));

    const view = await build([entry(p)]);
    expect(membersOf(view, "prueba").has(p)).toBe(true);
    expect(membersOf(view, "nuevo").has(p)).toBe(false);
    expect(membersOf(view, "vuelve").has(p)).toBe(false);
  });

  it("P2 (auditoría 2026-12-08, fila 3): cuenta de coach sin membresías con reserva común → en ningún grupo", async () => {
    const coach = await insertMember("coach");

    const view = await build([entry(coach)]);
    expect(
      view.groups.flatMap((g) => g.members.map((m) => m.memberId)),
    ).not.toContain(coach);
  });

  it("P3 (auditoría 2026-12-08, fila 3): alumno con una membresía de prueba y reserva común sigue sin inicio → prueba", async () => {
    const p = await insertMember();
    await subscribe(p, addDays(C, -3), { planId: trialPlanId });

    const view = await build([entry(p)]);
    expect(membersOf(view, "prueba").has(p)).toBe(true);
    expect(membersOf(view, "nuevo").has(p)).toBe(false);
  });

  it("W1 (auditoría 2026-12-08, fila 6): anotada por Wellhub, sin asistencias ni membresías → nuevo, día 1, 1.ª clase", async () => {
    const w = await insertMember();

    const nuevo = membersOf(
      await build([entry(w, { isWellhub: true })]),
      "nuevo",
    );
    expect(nuevo.get(w)).toBe("día 1 · 1.ª clase");
  });

  it("W2 (auditoría 2026-12-08, fila 6): anotada por Wellhub con una visita Wellhub de hace 40 días → NO es nuevo", async () => {
    const w = await insertMember();
    await attend(w, addDays(C, -40), { source: "wellhub" });

    const nuevo = membersOf(
      await build([entry(w, { isWellhub: true })]),
      "nuevo",
    );
    expect(nuevo.has(w)).toBe(false);
  });

  it("W3 (auditoría 2026-12-08, fila 6): anotada por Wellhub pero con membresía vieja → conserva su inicio (no es nuevo)", async () => {
    const w = await insertMember();
    await subscribe(w, addDays(C, -100));

    const nuevo = membersOf(
      await build([entry(w, { isWellhub: true })]),
      "nuevo",
    );
    expect(nuevo.has(w)).toBe(false);
  });

  it("W4 (auditoría 2026-12-08, fila 6): sin Wellhub y sin nada, no es nuevo", async () => {
    const w = await insertMember();

    expect(membersOf(await build([entry(w)]), "nuevo").has(w)).toBe(false);
  });

  it("G (DP-5): Wellhub hace un año y primera paga hoy → NO es nuevo", async () => {
    const g = await insertMember();
    await attend(g, addDays(C, -365), { source: "wellhub_manual" });
    await subscribe(g, C);

    expect(membersOf(await build([entry(g)]), "nuevo").has(g)).toBe(false);
  });

  it("G2 (DP-5): paga C-5 y primera visita Wellhub C-3 → nuevo, día 6, 2.ª clase", async () => {
    const g2 = await insertMember();
    await subscribe(g2, addDays(C, -5));
    await attend(g2, addDays(C, -3), { source: "wellhub" });

    const nuevo = membersOf(await build([entry(g2)]), "nuevo");
    expect(nuevo.get(g2)).toBe("día 6 · 2.ª clase");
  });

  it("H (DP-5): la sesión de prueba del mismo día de la primera paga no cuenta como clase", async () => {
    const h = await insertMember();
    await subscribe(h, addDays(C, -5));
    await bookTrial(h, addDays(C, -5), "confirmado");
    await attend(h, addDays(C, -5));
    await attend(h, addDays(C, -2));

    const nuevo = membersOf(await build([entry(h)]), "nuevo");
    expect(nuevo.get(h)).toBe("día 6 · 2.ª clase");
  });

  it("nuevo: el día 31 desde el inicio ya no entra y el 30 sí", async () => {
    const dia30 = await insertMember();
    const dia31 = await insertMember();
    await subscribe(dia30, addDays(C, -29));
    await subscribe(dia31, addDays(C, -30));

    const nuevo = membersOf(await build([entry(dia30), entry(dia31)]), "nuevo");
    expect(nuevo.get(dia30)).toBe("día 30 · 1.ª clase");
    expect(nuevo.has(dia31)).toBe(false);
  });

  it("N2 (auditoría 2026-12-08, fila 4): compró y la membresía empieza en 5 días → nuevo, día 1, 1.ª clase", async () => {
    const n = await insertMember();
    await subscribe(n, addDays(C, 5));

    const view = await build([entry(n)]);
    expect(membersOf(view, "nuevo").get(n)).toBe("día 1 · 1.ª clase");
    expect(membersOf(view, "vuelve").has(n)).toBe(false);
  });

  it("nuevo: sin asistencias previas la clase de hoy es la 1.ª", async () => {
    const n = await insertMember();
    await subscribe(n, C);

    const nuevo = membersOf(await build([entry(n)]), "nuevo");
    expect(nuevo.get(n)).toBe("día 1 · 1.ª clase");
  });

  // ─── "Nuevo" + El comienzo (222.1 D-13, DP-10) ────────────────────────────

  async function setReadCount(userId: number, readCount: number) {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(CTX, { userId, comienzoReadCount: readCount }));
  }

  it("CA (D-13): alumno nuevo elegible sin fila en member_profiles → 'Tu camino 0/7'", async () => {
    const a = await insertMember();
    await subscribe(a, addDays(C, -8));
    await attend(a, addDays(C, -6));
    await attend(a, addDays(C, -3));

    await setComienzoDesde(app, addDays(C, -29));
    try {
      const nuevo = membersOf(await build([entry(a)]), "nuevo");
      expect(nuevo.get(a)).toBe("día 9 · 3.ª clase · Tu camino 0/7");
    } finally {
      await setComienzoDesde(app, "9999-12-31");
    }
  });

  it("CB (D-13): con 3 secciones leídas → 'Tu camino 3/7 · último: Tu semana', y cada alumno el suyo", async () => {
    const a = await insertMember();
    const b = await insertMember();
    await subscribe(a, addDays(C, -8));
    await subscribe(b, addDays(C, -8));
    await setReadCount(a, 3);
    await setReadCount(b, 5);

    await setComienzoDesde(app, addDays(C, -29));
    try {
      const nuevo = membersOf(await build([entry(a), entry(b)]), "nuevo");
      expect(nuevo.get(a)).toBe(
        "día 9 · 1.ª clase · Tu camino 3/7 · último: Tu semana",
      );
      expect(nuevo.get(b)).toBe(
        "día 9 · 1.ª clase · Tu camino 5/7 · último: Los formatos",
      );
    } finally {
      await setComienzoDesde(app, "9999-12-31");
    }
  });

  it("CC (222.1-13): con las 7 leídas se ve 'Tu camino completo ✓' (mientras siga en Nuevo)", async () => {
    const a = await insertMember();
    await subscribe(a, addDays(C, -8));
    await setReadCount(a, 7);

    await setComienzoDesde(app, addDays(C, -29));
    try {
      const nuevo = membersOf(await build([entry(a)]), "nuevo");
      expect(nuevo.get(a)).toBe("día 9 · 1.ª clase · Tu camino completo ✓");
    } finally {
      await setComienzoDesde(app, "9999-12-31");
    }
  });

  it("CD (D-11): inicio anterior a la fecha de corte → sin sufijo", async () => {
    const a = await insertMember();
    await subscribe(a, addDays(C, -8));

    await setComienzoDesde(app, addDays(C, -5));
    try {
      const nuevo = membersOf(await build([entry(a)]), "nuevo");
      expect(nuevo.get(a)).toBe("día 9 · 1.ª clase");
    } finally {
      await setComienzoDesde(app, "9999-12-31");
    }
  });

  // ─── "Sesión de prueba" (D-05, DP-7) ──────────────────────────────────────

  it("I: reserva de prueba en esta clase y otra viva anterior → '2.ª prueba'", async () => {
    const viva = await insertMember();
    const cancelada = await insertMember();
    await bookTrial(viva, C);
    await bookTrial(viva, addDays(C, -30));
    await bookTrial(cancelada, C);
    await bookTrial(cancelada, addDays(C, -30), "cancelado");

    const prueba = membersOf(
      await build([
        entry(viva, { isTrial: true }),
        entry(cancelada, { isTrial: true }),
      ]),
      "prueba",
    );
    expect(prueba.get(viva)).toContain("2.ª prueba");
    expect(prueba.has(cancelada)).toBe(true);
    expect(prueba.get(cancelada) ?? "").not.toContain("prueba");
  });

  it("T1 (hotfix 2026-12-08, caso de prod): prueba con la cuenta creada hace 3 meses y sin paga → solo 'prueba', sin '3 meses en El Templo'", async () => {
    const t = await insertMember();
    await bookTrial(t, C);
    const createdAt = `${addDays(C, -92)}T12:00:00.000Z`;

    const view = await build([entry(t, { isTrial: true, createdAt })]);
    expect(membersOf(view, "prueba").has(t)).toBe(true);
    expect(membersOf(view, "celebrar").has(t)).toBe(false);
    expect(membersOf(view, "nuevo").has(t)).toBe(false);
  });

  it("T2 (hotfix 2026-12-08, caso de prod): prueba el mismo día que arranca la primera paga → no se repite en 'nuevo'", async () => {
    const t = await insertMember();
    await subscribe(t, C);
    await bookTrial(t, C);

    const view = await build([entry(t, { isTrial: true })]);
    expect(membersOf(view, "prueba").has(t)).toBe(true);
    expect(membersOf(view, "nuevo").has(t)).toBe(false);
  });

  it("T3 (hotfix 2026-12-08): alumno con paga de hace más de un año → el aniversario sí sale", async () => {
    const t = await insertMember();
    await subscribe(t, addDays(C, -400));
    await attend(t, addDays(C, -5));
    // Alta un año antes de C-2 (el 29-feb pasa a 28): el año cae dentro de la ventana (C-5, C].
    const [y, m, d] = addDays(C, -2).split("-");
    const day = m === "02" && d === "29" ? "28" : d;
    const createdAt = `${Number(y) - 1}-${m}-${day}T12:00:00.000Z`;

    const view = await build([entry(t, { createdAt })]);
    expect(membersOf(view, "celebrar").get(t)).toMatch(/^🎉 1 año en /);
  });

  it("T4 (auditoría 2026-12-08, fila 9): el mismo aniversario no sale a quien nunca vino ni a quien vuelve tras 30 días o más", async () => {
    const [y, m, d] = addDays(C, -2).split("-");
    const day = m === "02" && d === "29" ? "28" : d;
    const createdAt = `${Number(y) - 1}-${m}-${day}T12:00:00.000Z`;
    const nuncaVino = await insertMember();
    const ausente = await insertMember();
    const viene = await insertMember();
    for (const id of [nuncaVino, ausente, viene]) {
      await subscribe(id, addDays(C, -400));
    }
    await attend(ausente, addDays(C, -30));
    await attend(viene, addDays(C, -29));

    const celebrar = membersOf(
      await build([
        entry(nuncaVino, { createdAt }),
        entry(ausente, { createdAt }),
        entry(viene, { createdAt }),
      ]),
      "celebrar",
    );
    expect(celebrar.has(nuncaVino)).toBe(false);
    expect(celebrar.has(ausente)).toBe(false);
    expect(celebrar.get(viene)).toMatch(/^🎉 1 año en /);
  });

  // ─── "Vuelve tras ausencia" (D-09) ────────────────────────────────────────

  it("J: última asistencia en C-20 → vuelve, 'volvió después de 20 días'", async () => {
    const j = await insertMember();
    const reciente = await insertMember();
    // Con membresía vieja: sin inicio sería una persona de prueba (auditoría 2026-12-08, fila 3).
    await subscribe(j, addDays(C, -100));
    await subscribe(reciente, addDays(C, -100));
    await attend(j, addDays(C, -20));
    await attend(j, addDays(C, -60));
    await attend(reciente, addDays(C, -3));

    const vuelve = membersOf(
      await build([entry(j), entry(reciente)]),
      "vuelve",
    );
    expect(vuelve.get(j)).toBe("volvió después de 20 días");
    expect(vuelve.has(reciente)).toBe(false);
  });

  // ─── "Molestia o mal día" (D-04, D-07, DP-3) ──────────────────────────────

  it("K: molestia moderada en hombros hace 2 días → grupo molestia solo con permiso", async () => {
    const k = await insertMember();
    await seedCheckIn(k, "soreness", "moderada", addDays(C, -2), "hombros");

    const con = membersOf(
      await build([entry(k)], { includeCheckIns: true }),
      "molestia",
    );
    expect(con.get(k)).toBe("molestia moderada en hombros (hace 2 días)");

    const sin = await build([entry(k)], { includeCheckIns: false });
    expect(sin.groups.some((g) => g.key === "molestia")).toBe(false);
  });

  it("K2: el registro de hace 8 días queda fuera de la ventana de 7", async () => {
    const k = await insertMember();
    await seedCheckIn(k, "soreness", "moderada", addDays(C, -8), "rodillas");

    const view = await build([entry(k)], { includeCheckIns: true });
    expect(view.groups.some((g) => g.key === "molestia")).toBe(false);
  });

  it("K3: energía baja hoy entra; en la vista futura no se lee el registro de hoy", async () => {
    const k = await insertMember();
    await seedCheckIn(k, "energy", "bajo", C);

    const hoy = membersOf(await build([entry(k)]), "molestia");
    expect(hoy.get(k)).toBe("poca energía (hoy)");

    // Clase de mañana: la referencia es hoy y la energía de hoy no cuenta (DP-3).
    const manana = await buildAccionables(
      app.db,
      CTX,
      {
        classDate: addDays(C, 1),
        today: C,
        includeCheckIns: true,
        roster: [entry(k)],
      },
      app.log,
    );
    expect(manana.groups.some((g) => g.key === "molestia")).toBe(false);
  });

  // ─── roster vacío y orden ─────────────────────────────────────────────────

  it("roster vacío → sin grupos", async () => {
    expect(await build([])).toEqual({ groups: [], restTitle: "Sin novedades" });
  });

  // 2026-12-07: el título del bloque sin grupo ("El resto" → "Sin novedades") es editable
  // por gimnasio y viaja con la vista; un valor guardado inválido cae al original.
  it("restTitle: el original, el guardado por el gimnasio, y el original si lo guardado es inválido", async () => {
    const k = await insertMember();
    const clave = "accionables.rest_title";
    const borrar = () =>
      app.db
        .delete(schema.tenantSettings)
        .where(
          and(
            tenantWhere(schema.tenantSettings, CTX),
            eq(schema.tenantSettings.settingKey, clave),
          ),
        );
    await borrar();
    try {
      expect((await build([entry(k)])).restTitle).toBe("Sin novedades");

      await app.db.insert(schema.tenantSettings).values(
        tenantValues(CTX, {
          settingKey: clave,
          settingValue: "Como siempre",
        }),
      );
      expect((await build([entry(k)])).restTitle).toBe("Como siempre");

      await app.db
        .update(schema.tenantSettings)
        .set({ settingValue: "   " })
        .where(
          and(
            tenantWhere(schema.tenantSettings, CTX),
            eq(schema.tenantSettings.settingKey, clave),
          ),
        );
      expect((await build([entry(k)])).restTitle).toBe("Sin novedades");
    } finally {
      await borrar();
    }
  });

  it("el resultado respeta el orden del roster dentro de cada grupo", async () => {
    const primero = await insertMember();
    const segundo = await insertMember();
    await subscribe(primero, addDays(C, -2));
    await subscribe(segundo, addDays(C, -2));

    const view = await build([entry(segundo), entry(primero)]);
    const group = view.groups.find((g) => g.key === "nuevo");
    expect(group?.members.map((m) => m.memberId)).toEqual([segundo, primero]);
  });

  // ─── aislamiento entre gimnasios (T-222-12) ───────────────────────────────

  it("aislamiento: lo que está en el gimnasio 2 no entra en los grupos del gimnasio 1", async () => {
    const ctxDos: TenantContext = { tenantId: TENANT_DOS };
    const [socioPaga, socioWellhub] = gym2.socios;

    // Suscripción paga del gimnasio 2 (con el plan común del gimnasio 1: así se prueba
    // el filtro de `subscriptions` solo, sin que el join del plan lo tape).
    await app.db.insert(schema.subscriptions).values(
      tenantValues(ctxDos, {
        userId: socioPaga.id,
        planId: commonPlanId,
        branchId: gym2.branchId,
        status: "active" as const,
        startDate: addDays(C, -3),
        endDate: addDays(C, 27),
        pricePaid: 15000,
        priceTypeApplied: "regular" as const,
        membershipKind: "paga" as const,
      }),
    );
    // Visita Wellhub y molestia del gimnasio 2 sobre el otro socio.
    await app.db.insert(schema.attendance).values(
      tenantValues(ctxDos, {
        memberId: socioWellhub.id,
        branchId: gym2.branchId,
        sessionDate: addDays(C, -3),
        checkedInAt: new Date(`${addDays(C, -3)}T13:05:00Z`),
        source: "wellhub" as const,
      }),
    );
    await app.db.insert(schema.checkInResponses).values(
      tenantValues(ctxDos, {
        userId: socioWellhub.id,
        questionType: "soreness" as const,
        value: "moderada",
        bodyArea: "hombros",
        date: addDays(C, -1),
      }),
    );

    const view = await build([entry(socioPaga.id), entry(socioWellhub.id)]);
    expect(view.groups).toEqual([]);

    // Y la fila del gimnasio 2 sí existe: el filtro es lo que la deja afuera.
    const rows = await app.db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctxDos),
          eq(schema.subscriptions.userId, socioPaga.id),
        ),
      );
    expect(rows).toHaveLength(1);
  });

  // ─── loadScheduleToday ────────────────────────────────────────────────────

  it("loadScheduleToday: hoy en la zona de la sede del horario", async () => {
    expect(await loadScheduleToday(app.db, CTX, scheduleId)).toBe(
      todayInTz(SEDE_TZ),
    );
  });

  it("loadScheduleToday: horario inexistente → hoy en la zona por defecto del gimnasio", async () => {
    expect(await loadScheduleToday(app.db, CTX, 2147483000)).toBe(
      todayInTz(SEDE_TZ),
    );
  });
});
