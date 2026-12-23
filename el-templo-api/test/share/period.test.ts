// Fase 225.1, plan 02 — el cálculo de sesiones y ejercicios por ventana contra MySQL real.
//
// Prueba `loadPeriodFacts` (semana y mes) y su relación con el año (`loadExerciseTotals` con otra
// ventana) directo contra la base, SIN ruta HTTP: la ruta y la pieza las conecta la fase 227.
// Este archivo corre solo en CI (necesita MySQL). Su primer resultado real es el de CI.
//
// Casos:
//   (1)  Una semana con tres sesiones: sesiones 3, dominadas y plancha de la escala fina.
//   (2)  Bordes de la semana (D-17): lunes a domingo, sin el sábado anterior ni el lunes siguiente.
//   (2b) El domingo cuenta como sesión y no suma ejercicios (la plani no tiene domingo).
//   (3)  Mes calendario (D-17): 30-11 en noviembre, 1-12 en diciembre.
//   (4)  Días distintos (D-18): dos filas de la misma fecha son una sesión.
//   (5)  Una actividad especial da la sesión pero no los ejercicios.
//   (6)  Sin ninguna sesión: { sessions: 0, lines: [] }.
//   (7)  Ventana anterior al calendario de la plani: sesiones sí, líneas no.
//   (8)  El año es un caso más (D-16): la función del año y la de ventana dan lo mismo.
//   (9)  Las ventanas suman: semana 40 + semana 41 = una ventana que cubre las dos.
//   (10) Otro gimnasio no entra, ni con el contexto equivocado.
//   (11) Otro alumno del mismo gimnasio no entra.
//   (12) Una ventana inválida rechaza.
//
// Ningún id de `users` escrito a mano: los alumnos salen de `createTestMember`. Todas las fechas
// son de la plani 2026 (semana 40 = lunes 2026-11-23, semana 41 = lunes 2026-11-30, que cruza de
// noviembre a diciembre) y no dependen de «hoy».
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/period.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { weekDayToDate } from "../../src/modules/shared/week-dates";
import {
  monthWindowOf,
  weekWindowOf,
} from "../../src/modules/share/period-rules";
import { loadPeriodFacts } from "../../src/modules/share/period-summary";
import { loadSessionRows } from "../../src/modules/share/session-rows";
import {
  loadExerciseTotals,
  loadYearExerciseTotals,
} from "../../src/modules/share/year-exercises";
import { YEAR_WINDOW } from "../../src/modules/share/year-summary-rules";
import type { ExerciseLine } from "../../src/modules/share/year-exercise-lines";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  SHARE_CTX,
  clearDayModes,
  planActivitySchedule,
  seedPlanAttendance,
  seedPlanSession,
  type PlanBlockSeed,
  type SessionLevel,
} from "./_helpers";

/** El ref de una semana es su lunes como YYYYMMDD. */
function weekRefOf(monday: string): number {
  return Number(monday.replaceAll("-", ""));
}

function dateOf(week: number, dayName: string): string {
  const date = weekDayToDate(week, dayName);
  if (date === null) throw new Error(`sin fecha para W${week}-${dayName}`);
  return date;
}

/** El domingo de una semana de la plani (la plani no lo tiene: `weekDayToDate` da null). */
function sundayOf(week: number): string {
  return addDays(dateOf(week, "lunes"), 6);
}

function windowOfWeek(week: number) {
  const window = weekWindowOf(weekRefOf(dateOf(week, "lunes")));
  if (window === null) throw new Error(`semana ${week} sin ventana`);
  return window;
}

const pullUps = (atLeast: number): ExerciseLine => ({
  family: "pullUps",
  unit: "reps",
  atLeast,
});
const plank = (atLeast: number): ExerciseLine => ({
  family: "plank",
  unit: "minutes",
  atLeast,
});

/** Dominadas y plancha de una sesión. */
function pullAndPlank(pullReps: number, plankSeconds: number): PlanBlockSeed {
  return {
    prescriptions: [
      { name: "PL.UP RACK", contraction: "EXC", reps: pullReps },
      {
        name: "PLANK FLOOR",
        contraction: "ISO",
        seconds: plankSeconds,
        category: "CORE",
      },
    ],
  };
}

/** Las cuatro familias en una sesión (vertical y plancha en segundos). */
function allFamilies(
  pullReps: number,
  plankSeconds: number,
  verticalSeconds: number,
  squatReps: number,
): PlanBlockSeed {
  return {
    prescriptions: [
      { name: "PL.UP RACK", contraction: "EXC", reps: pullReps },
      {
        name: "PLANK FLOOR",
        contraction: "ISO",
        seconds: plankSeconds,
        category: "CORE",
      },
      {
        name: "HS HOLD WALL",
        contraction: "ISO",
        seconds: verticalSeconds,
        route: "HS",
        category: "PUSH VERTICAL",
      },
      {
        name: "SISSY SQ",
        contraction: "EXC",
        reps: squatReps,
        route: "PS",
        category: "PUSH SQ",
      },
    ],
  };
}

describe("Compartir: sesiones y ejercicios por ventana (semana y mes)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let memberSeq = 0;
  let extraDaySeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    // `day_modes` persiste entre archivos: cada caso arranca sin filas (todos los días regulares).
    await clearDayModes(app, SHARE_CTX);
    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, SHARE_CTX),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .limit(1);
    expect(branch, "el gimnasio 1 no tiene sedes activas").toBeDefined();
    branchId = branch.id;
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await clearDayModes(app, SHARE_CTX);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  async function student(): Promise<{ id: number }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Periodo",
      lastName: `Ventana${memberSeq}`,
    });
    return { id: member.id };
  }

  const general = (): Promise<number> =>
    planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: "General",
      isSpecial: false,
      startTime: "19:00",
    });

  async function attend(
    userId: number,
    scheduleId: number,
    date: string,
    level: SessionLevel = "alfa",
  ): Promise<void> {
    await seedPlanAttendance(app, SHARE_CTX, {
      userId,
      branchId,
      scheduleId,
      date,
      level,
    });
  }

  /** Una fila más de `completed_sessions` el mismo día, con otro `day_id`. */
  async function seedExtraSessionRow(
    userId: number,
    date: string,
  ): Promise<void> {
    extraDaySeq += 1;
    const at = new Date(`${date}T16:00:00Z`);
    await app.db.insert(schema.completedSessions).values(
      tenantValues(SHARE_CTX, {
        userId,
        branchId,
        dayId: `periodo-extra-${extraDaySeq}`,
        sessionLevel: "alfa" as const,
        date,
        startedAt: at,
        completedAt: at,
        blocksCompleted: ["NUCLEUS"],
        goalPlanType: "presencial",
      }),
    );
  }

  const facts = (
    userId: number,
    window: { firstDay: string; lastDay: string },
  ) => loadPeriodFacts(app.db, SHARE_CTX, userId, window);

  // ─── (1) semana con tres sesiones ─────────────────────────────────────────

  it("(1) una semana con tres sesiones da sesiones 3 y las líneas de la escala fina", async () => {
    const a = await student();
    const generalId = await general();
    for (const day of ["lunes", "martes", "jueves"]) {
      await attend(a.id, generalId, dateOf(40, day));
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W40-${day}-alfa`,
        blocks: [pullAndPlank(8, 30)],
      });
    }

    const result = await facts(a.id, windowOfWeek(40));

    // 3 × 8 = 24 dominadas → 20. Plancha 3 × 30 s = 90 s = 1,5 min → 1. Sin vertical ni sentadillas.
    expect(result.sessions).toBe(3);
    expect(result.lines).toEqual([pullUps(20), plank(1)]);
  });

  // ─── (2) bordes de la semana ──────────────────────────────────────────────

  describe("bordes de la semana (D-17)", () => {
    async function seedBorderWeek(userId: number): Promise<void> {
      const generalId = await general();
      // Sesiones: el sábado y el domingo de la semana anterior, lunes, sábado y domingo de la
      // ventana, y el lunes siguiente. El domingo no tiene sesión de plani.
      const dates = [
        dateOf(39, "sabado"),
        sundayOf(39),
        dateOf(40, "lunes"),
        dateOf(40, "sabado"),
        sundayOf(40),
        dateOf(41, "lunes"),
      ];
      for (const date of dates) await attend(userId, generalId, date);
      for (const dayId of [
        "W39-sabado-alfa",
        "W40-lunes-alfa",
        "W40-sabado-alfa",
        "W41-lunes-alfa",
      ]) {
        await seedPlanSession(app, SHARE_CTX, {
          dayId,
          blocks: [pullAndPlank(8, 30)],
        });
      }
    }

    it("(2) cuenta de lunes a domingo y deja afuera el sábado anterior y el lunes siguiente", async () => {
      const a = await student();
      await seedBorderWeek(a.id);

      const result = await facts(a.id, windowOfWeek(40));

      // Sesiones: lunes, sábado y domingo. Ejercicios: solo lunes y sábado (2 × 8 = 16 → 15;
      // 2 × 30 s = 1 min → 1). Si entraran el sábado anterior o el lunes siguiente serían 24 → 20.
      expect(result.sessions).toBe(3);
      expect(result.lines).toEqual([pullUps(15), plank(1)]);
    });

    it("(2b) el domingo de la ventana cuenta como sesión y no suma ejercicios", async () => {
      const a = await student();
      const generalId = await general();
      await attend(a.id, generalId, sundayOf(40));
      // Aunque exista una sesión cargada con ese nombre, el domingo no se lee: la plani no tiene
      // domingo.
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W40-domingo-alfa",
        blocks: [pullAndPlank(500, 3600)],
      });

      const result = await facts(a.id, windowOfWeek(40));

      expect(result.sessions).toBe(1);
      expect(result.lines).toEqual([]);
    });
  });

  // ─── (3) mes calendario ───────────────────────────────────────────────────

  it("(3) el mes calendario cuenta solo sus días: el 30 de noviembre no es de diciembre", async () => {
    const a = await student();
    const generalId = await general();
    const nov30 = dateOf(41, "lunes");
    const dec1 = dateOf(41, "martes");
    expect(nov30).toBe("2026-11-30");
    expect(dec1).toBe("2026-12-01");
    await attend(a.id, generalId, nov30);
    await attend(a.id, generalId, dec1);
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W41-lunes-alfa",
      blocks: [pullAndPlank(20, 60)],
    });
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W41-martes-alfa",
      blocks: [pullAndPlank(40, 120)],
    });

    const november = monthWindowOf(202611);
    const december = monthWindowOf(202612);
    if (november === null || december === null) {
      throw new Error("sin ventana de mes");
    }

    // Noviembre: solo el lunes (20 dominadas, 1 min). Diciembre: solo el martes (40, 2 min).
    expect(await facts(a.id, november)).toEqual({
      sessions: 1,
      dates: [nov30],
      lines: [pullUps(20), plank(1)],
    });
    expect(await facts(a.id, december)).toEqual({
      sessions: 1,
      dates: [dec1],
      lines: [pullUps(40), plank(2)],
    });
  });

  // ─── (4) días distintos ───────────────────────────────────────────────────

  it("(4) dos filas de completed_sessions en la misma fecha cuentan una sesión", async () => {
    const a = await student();
    const generalId = await general();
    await attend(a.id, generalId, dateOf(40, "lunes"));
    await seedExtraSessionRow(a.id, dateOf(40, "lunes"));
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W40-lunes-alfa",
      blocks: [pullAndPlank(20, 60)],
    });

    const result = await facts(a.id, windowOfWeek(40));

    // Una sola fecha: una sesión y los ejercicios del día contados una vez (20 dominadas, 1 min).
    expect(result.sessions).toBe(1);
    expect(result.lines).toEqual([pullUps(20), plank(1)]);
  });

  // ─── (5) actividad especial ───────────────────────────────────────────────

  it("(5) una actividad especial da la sesión pero no los ejercicios", async () => {
    const a = await student();
    const generalId = await general();
    const specialId = await planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: "Verticales",
      isSpecial: true,
      startTime: "19:00",
    });
    await attend(a.id, generalId, dateOf(40, "lunes"));
    await attend(a.id, specialId, dateOf(40, "martes"));
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W40-lunes-alfa",
      blocks: [pullAndPlank(20, 60)],
    });
    // Si la clase especial sumara, las dominadas serían 520 → 500.
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W40-martes-alfa",
      blocks: [pullAndPlank(500, 3600)],
    });

    const result = await facts(a.id, windowOfWeek(40));

    expect(result.sessions).toBe(2);
    expect(result.lines).toEqual([pullUps(20), plank(1)]);
  });

  // ─── (6) sin sesiones ─────────────────────────────────────────────────────

  it("(6) sin ninguna sesión en la ventana no hay sesiones ni líneas", async () => {
    const a = await student();
    const generalId = await general();
    // Hay actividad, pero en la semana de al lado.
    await attend(a.id, generalId, dateOf(41, "lunes"));
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W41-lunes-alfa",
      blocks: [pullAndPlank(20, 60)],
    });

    expect(await facts(a.id, windowOfWeek(40))).toEqual({
      sessions: 0,
      dates: [],
      lines: [],
    });
  });

  // ─── (7) antes del calendario de la plani ─────────────────────────────────

  it("(7) una ventana anterior al calendario de la plani cuenta sesiones y no da líneas", async () => {
    const a = await student();
    const generalId = await general();
    const monday = "2026-01-12";
    await attend(a.id, generalId, monday);
    await seedPlanSession(app, SHARE_CTX, {
      dayId: "W1-lunes-alfa",
      blocks: [pullAndPlank(500, 3600)],
    });

    const week = weekWindowOf(weekRefOf(monday));
    const month = monthWindowOf(202601);
    if (week === null || month === null) throw new Error("sin ventana");

    expect(await facts(a.id, week)).toEqual({
      sessions: 1,
      dates: [monday],
      lines: [],
    });
    expect(await facts(a.id, month)).toEqual({
      sessions: 1,
      dates: [monday],
      lines: [],
    });
  });

  // ─── (8) el año es un caso más ────────────────────────────────────────────

  it("(8) la función del año y la de ventana con la ventana del año dan lo mismo", async () => {
    const a = await student();
    const generalId = await general();
    const plan: Array<[number, string, PlanBlockSeed]> = [
      [40, "lunes", allFamilies(30, 120, 60, 40)],
      [40, "martes", allFamilies(25, 90, 45, 35)],
      [40, "miercoles", allFamilies(12, 40, 20, 10)],
      [41, "lunes", allFamilies(20, 150, 30, 50)],
      [41, "martes", allFamilies(10, 60, 90, 20)],
    ];
    for (const [week, day, block] of plan) {
      await attend(a.id, generalId, dateOf(week, day));
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W${week}-${day}-alfa`,
        blocks: [block],
      });
    }

    const rows = await loadSessionRows(app.db, SHARE_CTX, a.id, YEAR_WINDOW);
    const byYearFunction = await loadYearExerciseTotals(
      app.db,
      SHARE_CTX,
      a.id,
      rows,
    );
    const byWindowFunction = await loadExerciseTotals(
      app.db,
      SHARE_CTX,
      a.id,
      rows,
      YEAR_WINDOW,
    );

    // No es una igualdad vacía: hay números en las cuatro familias y cinco días contados.
    expect(byYearFunction.daysCounted).toBe(5);
    expect(byYearFunction.pullUps).toBeGreaterThan(0);
    expect(byYearFunction.verticalSeconds).toBeGreaterThan(0);
    expect(byYearFunction.plankSeconds).toBeGreaterThan(0);
    expect(byYearFunction.squats).toBeGreaterThan(0);
    expect(byYearFunction).toEqual(byWindowFunction);
  });

  // ─── (9) las ventanas suman ───────────────────────────────────────────────

  it("(9) los totales de la semana 40 más los de la 41 son los de una ventana que cubre las dos", async () => {
    const a = await student();
    const generalId = await general();
    const plan: Array<[number, string, PlanBlockSeed]> = [
      [40, "lunes", allFamilies(30, 120, 60, 40)],
      [40, "martes", allFamilies(25, 90, 45, 35)],
      [41, "lunes", allFamilies(20, 150, 30, 50)],
      [41, "martes", allFamilies(10, 60, 90, 20)],
    ];
    for (const [week, day, block] of plan) {
      await attend(a.id, generalId, dateOf(week, day));
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W${week}-${day}-alfa`,
        blocks: [block],
      });
    }

    const totalsOf = async (window: { firstDay: string; lastDay: string }) => {
      const rows = await loadSessionRows(app.db, SHARE_CTX, a.id, window);
      return loadExerciseTotals(app.db, SHARE_CTX, a.id, rows, window);
    };
    const first = await totalsOf(windowOfWeek(40));
    const second = await totalsOf(windowOfWeek(41));
    const both = await totalsOf({
      firstDay: windowOfWeek(40).firstDay,
      lastDay: windowOfWeek(41).lastDay,
    });

    expect(first.daysCounted).toBe(2);
    expect(second.daysCounted).toBe(2);
    expect(both).toEqual({
      pullUps: first.pullUps + second.pullUps,
      verticalSeconds: first.verticalSeconds + second.verticalSeconds,
      plankSeconds: first.plankSeconds + second.plankSeconds,
      squats: first.squats + second.squats,
      rows: first.rows + second.rows,
      pushUps: first.pushUps + second.pushUps,
      lunges: first.lunges + second.lunges,
      frontLeverSeconds: first.frontLeverSeconds + second.frontLeverSeconds,
      daysCounted: first.daysCounted + second.daysCounted,
    });
    // Los números reales de la siembra: 55 y 30 dominadas, 105 y 105 s de vertical, etc.
    expect(first.pullUps).toBe(55);
    expect(second.pullUps).toBe(30);
    expect(both.pullUps).toBe(85);
  });

  // ─── (10) otro gimnasio ───────────────────────────────────────────────────

  it("(10) las sesiones de otro gimnasio no entran, ni con el contexto equivocado", async () => {
    const gym2 = await seedSecondTenant(app);
    const a = await student();
    const generalId = await general();
    for (const day of ["lunes", "martes"]) {
      await attend(a.id, generalId, dateOf(40, day));
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W40-${day}-alfa`,
        blocks: [pullAndPlank(20, 60)],
      });
    }
    // El segundo gimnasio entrena la misma semana, varios días.
    const [socio] = gym2.socios;
    for (const day of ["lunes", "martes", "miercoles", "jueves"]) {
      await seedPlanAttendance(
        app,
        { tenantId: TENANT_DOS },
        {
          userId: socio.id,
          branchId: gym2.branchId,
          scheduleId: gym2.scheduleId,
          date: dateOf(40, day),
          level: "alfa",
        },
      );
    }

    // El alumno de El Templo no cambia: 2 sesiones, 40 dominadas, 2 min de plancha.
    expect(await facts(a.id, windowOfWeek(40))).toEqual({
      sessions: 2,
      dates: [dateOf(40, "lunes"), dateOf(40, "martes")],
      lines: [pullUps(40), plank(2)],
    });
    // El socio del otro gimnasio ve sus cuatro sesiones en SU gimnasio, sin líneas (su actividad
    // no es «General» y las sesiones de la plani que existen son de El Templo).
    expect(
      await loadPeriodFacts(
        app.db,
        { tenantId: TENANT_DOS },
        socio.id,
        windowOfWeek(40),
      ),
    ).toEqual({
      sessions: 4,
      dates: [
        dateOf(40, "lunes"),
        dateOf(40, "martes"),
        dateOf(40, "miercoles"),
        dateOf(40, "jueves"),
      ],
      lines: [],
    });
    // Con el contexto de El Templo ese socio no existe: no se ve nada suyo.
    expect(
      await loadPeriodFacts(app.db, SHARE_CTX, socio.id, windowOfWeek(40)),
    ).toEqual({ sessions: 0, dates: [], lines: [] });
  });

  // ─── (11) otro alumno ─────────────────────────────────────────────────────

  it("(11) las sesiones de otro alumno del mismo gimnasio no se suman", async () => {
    const a = await student();
    const b = await student();
    const generalId = await general();
    await attend(a.id, generalId, dateOf(40, "lunes"));
    for (const day of ["lunes", "martes", "miercoles", "jueves"]) {
      await attend(b.id, generalId, dateOf(40, day));
    }
    for (const day of ["lunes", "martes", "miercoles", "jueves"]) {
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W40-${day}-alfa`,
        blocks: [pullAndPlank(20, 60)],
      });
    }

    // `a` fue un solo día. `b` fueron cuatro: 4 × 20 = 80 dominadas → 75, y 4 × 60 s = 4 min → 3.
    expect(await facts(a.id, windowOfWeek(40))).toEqual({
      sessions: 1,
      dates: [dateOf(40, "lunes")],
      lines: [pullUps(20), plank(1)],
    });
    expect(await facts(b.id, windowOfWeek(40))).toEqual({
      sessions: 4,
      dates: [
        dateOf(40, "lunes"),
        dateOf(40, "martes"),
        dateOf(40, "miercoles"),
        dateOf(40, "jueves"),
      ],
      lines: [pullUps(75), plank(3)],
    });
  });

  // ─── (12) ventana inválida ────────────────────────────────────────────────

  it("(12) una ventana al revés o con una fecha que no existe rechaza", async () => {
    const a = await student();
    const window = windowOfWeek(40);

    await expect(
      facts(a.id, { firstDay: window.lastDay, lastDay: window.firstDay }),
    ).rejects.toThrow();
    await expect(
      facts(a.id, { firstDay: "2026-02-30", lastDay: "2026-03-05" }),
    ).rejects.toThrow();
  });
});
