// Fase 226, plan 06 — GET /api/members/share/achievements contra MySQL real.
//
// Casos:
//   (1)  Adulto con 110 días con sesión, 3 asistencias especiales y 25 meses de antigüedad: las tres
//        medallitas con sus escalones, lo que falta y su shareRef; el podio arranca en 0.
//   (2)  Las cuatro claves de `medals` salen en el orden antigüedad, sesiones, especiales, podio.
//   (3)  Alumno nuevo sin nada: sin escalón, sin shareRef y con lo que falta para el primero.
//   (4)  Días DISTINTOS: varias sesiones el mismo día cuentan una sola vez.
//   (5)  Especiales: una actividad común y una visita sin horario no cuentan; Wellhub sí; las de
//        otro alumno no.
//   (6)  Podios guardados: count, ref, start, end, place y orden; los de otro alumno no aparecen.
//   (7)  Gamificación apagada: sin podio, `podiumsEnabled` false y `auraPerShare` null.
//   (8)  Estreno (D-10, D-21): sin fecha nada es nuevo; la sesión 100 después del estreno es nueva;
//        lo ganado antes no; el DÍA del estreno cuenta como ya ganado (sesiones, especiales y
//        antigüedad, con el `<=` inclusivo).
//   (8g) Fase 227 (D-16): el podio de un período que terminó ANTES del estreno no es nuevo; con el
//        estreno el último día del período sí (los dos lados del borde).
//   (9)  `shared` sale de `share_pieces` del propio alumno.
//   (10) Menor: ve sus monedas completas, sin shareRef ni isNew y con `canShare: false`.
//   (11) Quien no es alumno recibe exactamente `{ eligible: false }`.
//   (12) Sin token: 401.
//   (13) Aislamiento entre gimnasios.
//   (14) La respuesta no trae userId, nombre, sede ni nada de otra persona.
//
// Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` fijo: los alumnos salen de
// `createTestMember`. Las fechas se calculan desde «hoy» en la zona de la sede del fixture
// (`todayInTz`), nunca con `toISOString()` contra columnas de fecha local.
//
// NO se corre en local (necesita MySQL): corre en CI.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/achievements.test.ts --hookTimeout=480000

import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import { openShareAccess } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  addMonths,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import { addMonthsClamped } from "../../src/modules/shared/tenure-milestones";
import { SHARE_PIECE_AURA } from "../../src/modules/aura/amounts";
import { olimpoPeriodWindow } from "../../src/modules/aura/olimpo-period";
import { periodEndOf } from "../../src/modules/aura/olimpo-podium-store";
import { ACHIEVEMENTS_LAUNCH_SETTING_KEY } from "../../src/modules/share/achievement-launch";
import { podiumRefOf } from "../../src/modules/share/achievement-rules";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  SHARE_CTX,
  makeAdultWithDob,
  makeMinor,
  planActivitySchedule,
  seedAttendanceDays,
} from "./_helpers";

const URL_ACHIEVEMENTS = "/api/members/share/achievements";

interface StepMedalBody {
  step: number | null;
  nextStep: number | null;
  missing: number | null;
  shareRef: number | null;
  shared: boolean;
  isNew: boolean;
}

interface PodiumItemBody {
  ref: number;
  kind: "week" | "month";
  start: string;
  end: string;
  place: number;
  shared: boolean;
  isNew: boolean;
}

interface AchievementsBody {
  eligible: boolean;
  canShare?: boolean;
  podiumsEnabled?: boolean;
  auraPerShare?: number | null;
  today?: string;
  medals?: {
    tenure: StepMedalBody & { months: number };
    sessions: StepMedalBody & { count: number };
    specials: StepMedalBody & { count: number };
    podium: { count: number; recent: PodiumItemBody[] };
  };
}

/** Las medallitas de un cuerpo de `eligible: true` (falla con un mensaje claro si no vinieron). */
function medalsOf(
  body: AchievementsBody,
): NonNullable<AchievementsBody["medals"]> {
  expect(body.eligible, "la respuesta no es elegible").toBe(true);
  if (body.medals === undefined)
    throw new Error("falta `medals` en la respuesta");
  return body.medals;
}

describe("Fase 226: GET /api/members/share/achievements", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let branchName: string;
  let sedeTz: string;
  let addrSeq = 0;
  let memberSeq = 0;
  let dayIdSeq = 0;
  let activitySeq = 0;

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Fase 227: el grupo de prueba está cerrado por defecto
    restoreShareAccess = await openShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await borrarEstreno(SHARE_CTX);
    gym2 = await seedSecondTenant(app);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", true);
    const [branch] = await app.db
      .select({
        id: schema.branches.id,
        name: schema.branches.name,
        timezone: schema.branches.timezone,
      })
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
    branchName = branch.name;
    sedeTz = branch.timezone ?? DEFAULT_TENANT_TIMEZONE;
  });

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  afterAll(async () => {
    await borrarEstreno(SHARE_CTX);
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await restoreTemploFlags(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  /** «Hoy» en la zona de la sede del fixture. */
  function today(): string {
    return todayInTz(sedeTz);
  }

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  async function call(token: string | null) {
    addrSeq += 1;
    return app.inject({
      method: "GET",
      url: URL_ACHIEVEMENTS,
      remoteAddress: `10.226.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  function bodyOf(res: { body: string }): AchievementsBody {
    return JSON.parse(res.body) as AchievementsBody;
  }

  /** Pide las hazañas del alumno y devuelve el cuerpo (exige 200). */
  async function fetchBody(token: string): Promise<AchievementsBody> {
    const res = await call(token);
    expect(res.statusCode, res.body).toBe(200);
    return bodyOf(res);
  }

  async function adult(): Promise<{
    id: number;
    token: string;
    lastName: string;
  }> {
    memberSeq += 1;
    const lastName = `Hazana${memberSeq}X`;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Medallas",
      lastName,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token, lastName };
  }

  async function minor(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Medallas",
      lastName: `Menor${memberSeq}X`,
    });
    await makeMinor(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** Deja la fecha de alta del alumno en `date` (mediodía UTC: el día no se corre). */
  async function setCreatedOn(userId: number, date: string): Promise<void> {
    await app.db
      .update(schema.users)
      .set({ createdAt: new Date(`${date}T12:00:00Z`) })
      .where(
        and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
      );
  }

  /** `count` fechas distintas y consecutivas que terminan `endBack` días antes de hoy. */
  function datesEndingBack(count: number, endBack: number): string[] {
    const first = addDays(today(), -(endBack + count - 1));
    return Array.from({ length: count }, (_, i) => addDays(first, i));
  }

  /** Una fila de `completed_sessions` por fecha (más una repetida por cada fecha de `repeat`). */
  async function seedSessions(
    userId: number,
    dates: readonly string[],
    options: {
      repeat?: readonly string[];
      tenantId?: number;
      branch?: number;
    } = {},
  ): Promise<void> {
    const all = [...dates, ...(options.repeat ?? [])];
    if (all.length === 0) return;
    const at = new Date(`${addDays(today(), -1)}T15:00:00Z`);
    await app.db.insert(schema.completedSessions).values(
      all.map((date) =>
        tenantValues(
          { tenantId: options.tenantId ?? TENANT_TEMPLO },
          {
            userId,
            branchId: options.branch ?? branchId,
            dayId: `logros-${(dayIdSeq += 1)}`,
            sessionLevel: "sigma" as const,
            date,
            startedAt: at,
            completedAt: at,
            blocksCompleted: ["NUCLEUS"],
            goalPlanType: "presencial",
          },
        ),
      ),
    );
  }

  /** Un horario de una actividad con ese nombre (única por llamada). */
  async function makeSchedule(isSpecial: boolean): Promise<number> {
    activitySeq += 1;
    return planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: `${isSpecial ? "Especial" : "Comun"} logros ${activitySeq}`,
      isSpecial,
      startTime: "18:00:00",
    });
  }

  async function seedSpecialAttendance(
    userId: number,
    scheduleId: number,
    dates: readonly string[],
  ): Promise<void> {
    await seedAttendanceDays(app, SHARE_CTX, {
      userId,
      branchId,
      dates,
      scheduleId,
    });
  }

  /** Fija (o borra, con null) la fecha de estreno de las hazañas. */
  async function setLaunch(date: string | null): Promise<void> {
    if (date === null) {
      await borrarEstreno(SHARE_CTX);
      return;
    }
    await app.db
      .insert(schema.tenantSettings)
      .values(
        tenantValues(SHARE_CTX, {
          settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
          settingValue: date,
        }),
      )
      .onDuplicateKeyUpdate({ set: { settingValue: date } });
  }

  async function borrarEstreno(ctx: typeof SHARE_CTX): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, ACHIEVEMENTS_LAUNCH_SETTING_KEY),
        ),
      );
  }

  /** Un podio guardado de un alumno. */
  async function seedPodium(
    userId: number,
    kind: "week" | "month",
    start: string,
    place: number,
  ): Promise<void> {
    await app.db.insert(schema.olimpoPodiums).values(
      tenantValues(SHARE_CTX, {
        userId,
        periodKind: kind,
        periodStart: start,
        branchId,
        podiumPlace: place,
        aura: 120,
      }),
    );
  }

  /** Inicio del último período cerrado (el que puede avisar) de cada tipo. */
  function lastClosed(kind: "week" | "month"): string {
    return olimpoPeriodWindow(kind, sedeTz, new Date(), "pasada").start;
  }

  /**
   * Último día del último período cerrado de cada tipo.
   * Fase 227 (D-16): un podio es nuevo si su período termina el día del estreno o después;
   * estrenar el último día del período sembrado prueba lo mismo cualquier día de la semana.
   */
  function lastClosedEnd(kind: "week" | "month"): string {
    return olimpoPeriodWindow(kind, sedeTz, new Date(), "pasada").end;
  }

  // ─── (1) un alumno antiguo ve lo ganado desde el primer día ────────────────

  it("(1) un adulto con 110 días con sesión, 3 asistencias especiales y 25 meses ve sus tres medallitas y el podio en 0", async () => {
    const a = await adult();
    await setCreatedOn(a.id, addMonths(today(), -25));
    // 110 días distintos más días repetidos: no suman.
    const days = datesEndingBack(110, 1);
    await seedSessions(a.id, days, { repeat: [days[0], days[1]] });
    // 3 asistencias a dos actividades especiales distintas.
    const specialA = await makeSchedule(true);
    const specialB = await makeSchedule(true);
    await seedSpecialAttendance(a.id, specialA, [
      addDays(today(), -300),
      addDays(today(), -299),
    ]);
    await seedSpecialAttendance(a.id, specialB, [addDays(today(), -298)]);

    const body = await fetchBody(a.token);

    expect(body.eligible).toBe(true);
    expect(body.canShare).toBe(true);
    expect(body.today).toBe(today());
    const medals = medalsOf(body);
    expect(medals.tenure).toEqual({
      months: 25,
      step: 24,
      nextStep: 36,
      missing: 11,
      shareRef: 1000024,
      shared: false,
      isNew: false,
    });
    expect(medals.sessions).toEqual({
      count: 110,
      step: 100,
      nextStep: 150,
      missing: 40,
      shareRef: 2000100,
      shared: false,
      isNew: false,
    });
    expect(medals.specials).toEqual({
      count: 3,
      step: 1,
      nextStep: 5,
      missing: 2,
      shareRef: 3000001,
      shared: false,
      isNew: false,
    });
    expect(medals.podium).toEqual({ count: 0, recent: [] });
  });

  // ─── (2) el orden de las medallitas ────────────────────────────────────────

  it("(2) las medallitas salen siempre en el orden antigüedad, sesiones, especiales, podio", async () => {
    const a = await adult();

    const body = await fetchBody(a.token);

    expect(Object.keys(medalsOf(body))).toEqual([
      "tenure",
      "sessions",
      "specials",
      "podium",
    ]);
  });

  // ─── (3) alumno nuevo ──────────────────────────────────────────────────────

  it("(3) un alumno nuevo recibe las cuatro medallitas sin ganar, con lo que falta para el primer escalón", async () => {
    const a = await adult();

    const medals = medalsOf(await fetchBody(a.token));

    expect(medals.tenure).toEqual({
      months: 0,
      step: null,
      nextStep: 3,
      missing: 3,
      shareRef: null,
      shared: false,
      isNew: false,
    });
    expect(medals.sessions).toEqual({
      count: 0,
      step: null,
      nextStep: 25,
      missing: 25,
      shareRef: null,
      shared: false,
      isNew: false,
    });
    expect(medals.specials).toEqual({
      count: 0,
      step: null,
      nextStep: 1,
      missing: 1,
      shareRef: null,
      shared: false,
      isNew: false,
    });
    expect(medals.podium).toEqual({ count: 0, recent: [] });
  });

  // ─── (4) días distintos ────────────────────────────────────────────────────

  it("(4) dos sesiones del mismo día con distinto day_id cuentan un solo día", async () => {
    const a = await adult();
    const days = datesEndingBack(3, 1);
    // Cada día dos filas: 6 filas, 3 días.
    await seedSessions(a.id, days, { repeat: days });

    const medals = medalsOf(await fetchBody(a.token));

    expect(medals.sessions.count).toBe(3);
    expect(medals.sessions.missing).toBe(22);
  });

  // ─── (5) qué cuenta como especial ──────────────────────────────────────────

  it("(5) una actividad común y una visita sin horario no cuentan como especial, una visita Wellhub a una especial sí", async () => {
    const a = await adult();
    const other = await adult();
    const common = await makeSchedule(false);
    const special = await makeSchedule(true);
    // Común y sin horario: no cuentan.
    await seedSpecialAttendance(a.id, common, [addDays(today(), -10)]);
    await seedAttendanceDays(app, SHARE_CTX, {
      userId: a.id,
      branchId,
      dates: [addDays(today(), -11)],
      scheduleId: null,
    });
    // Wellhub a una especial: cuenta.
    await app.db.insert(schema.attendance).values(
      tenantValues(SHARE_CTX, {
        memberId: a.id,
        branchId,
        scheduleId: special,
        sessionDate: addDays(today(), -12),
        source: "wellhub" as const,
      }),
    );
    // La de otro alumno a la misma especial: no es de este.
    await seedSpecialAttendance(other.id, special, [addDays(today(), -13)]);

    const mine = medalsOf(await fetchBody(a.token));
    const theirs = medalsOf(await fetchBody(other.token));

    expect(mine.specials).toMatchObject({
      count: 1,
      step: 1,
      nextStep: 5,
      missing: 4,
      shareRef: 3000001,
    });
    expect(theirs.specials.count).toBe(1);
  });

  // ─── (6) podios guardados ──────────────────────────────────────────────────

  it("(6) los podios guardados salen con ref, start, end y puesto, del más reciente al más viejo, y no aparecen los de otro alumno", async () => {
    const a = await adult();
    const other = await adult();
    const weekNew = lastClosed("week");
    const weekOld = addDays(weekNew, -7);
    const month = lastClosed("month");
    await seedPodium(a.id, "week", weekNew, 1);
    await seedPodium(a.id, "week", weekOld, 3);
    await seedPodium(a.id, "month", month, 2);
    await seedPodium(other.id, "week", weekNew, 1);

    const { podium } = medalsOf(await fetchBody(a.token));

    expect(podium.count).toBe(3);
    expect(podium.recent).toHaveLength(3);
    const starts = podium.recent.map((item) => item.start);
    expect([...starts].sort().reverse()).toEqual(starts);
    const byRef = new Map(podium.recent.map((item) => [item.ref, item]));
    expect(byRef.get(podiumRefOf("week", weekNew) ?? -1)).toEqual({
      ref: podiumRefOf("week", weekNew),
      kind: "week",
      start: weekNew,
      end: periodEndOf("week", weekNew),
      place: 1,
      shared: false,
      isNew: false,
    });
    expect(byRef.get(podiumRefOf("week", weekOld) ?? -1)).toMatchObject({
      kind: "week",
      start: weekOld,
      end: periodEndOf("week", weekOld),
      place: 3,
    });
    expect(byRef.get(podiumRefOf("month", month) ?? -1)).toMatchObject({
      kind: "month",
      start: month,
      end: periodEndOf("month", month),
      place: 2,
    });
  });

  // ─── (7) gamificación apagada ──────────────────────────────────────────────

  it("(7) con la gamificación apagada no hay podio ni Aura por compartir", async () => {
    const a = await adult();
    await seedPodium(a.id, "week", lastClosed("week"), 1);

    const on = await fetchBody(a.token);
    expect(on.podiumsEnabled).toBe(true);
    expect(on.auraPerShare).toBe(SHARE_PIECE_AURA.achievement);
    expect(medalsOf(on).podium.count).toBe(1);

    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const off = await fetchBody(a.token);

    expect(off.podiumsEnabled).toBe(false);
    expect(off.auraPerShare).toBeNull();
    expect(medalsOf(off).podium).toEqual({ count: 0, recent: [] });
  });

  // ─── (8) la fecha de estreno ───────────────────────────────────────────────

  describe("(8) fecha de estreno", () => {
    /** 99 días viejos (uno con una fila repetida) y la sesión 100 «hoy». */
    async function seedHundredthToday(userId: number): Promise<void> {
      const old = datesEndingBack(99, 40);
      await seedSessions(userId, old, { repeat: [old[0]] });
      await seedSessions(userId, [today()]);
    }

    it("(8a) sin fecha de estreno nada es nuevo, ni siquiera el podio del último período cerrado", async () => {
      const a = await adult();
      await seedHundredthToday(a.id);
      await seedPodium(a.id, "week", lastClosed("week"), 1);

      const medals = medalsOf(await fetchBody(a.token));

      expect(medals.sessions).toMatchObject({ count: 100, isNew: false });
      expect(medals.podium.recent[0]?.isNew).toBe(false);
    });

    it("(8b) con estreno el último día del período cerrado, la sesión 100 de hoy es nueva y el podio también", async () => {
      const a = await adult();
      await seedHundredthToday(a.id);
      await seedPodium(a.id, "week", lastClosed("week"), 1);
      // Fase 227 (D-16): el estreno es el domingo pasado (anterior a hoy, así la 100 es nueva) y
      // el período del podio termina ese mismo día (así el podio es nuevo).
      await setLaunch(lastClosedEnd("week"));

      const medals = medalsOf(await fetchBody(a.token));

      expect(medals.sessions).toMatchObject({
        count: 100,
        step: 100,
        isNew: true,
      });
      expect(medals.podium.recent[0]).toMatchObject({
        start: lastClosed("week"),
        isNew: true,
      });
    });

    it("(8c) lo ganado antes del estreno no es nuevo", async () => {
      const a = await adult();
      await seedSessions(a.id, datesEndingBack(110, 40));
      await setLaunch(addDays(today(), -1));

      const medals = medalsOf(await fetchBody(a.token));

      expect(medals.sessions).toMatchObject({ count: 110, step: 100 });
      expect(medals.sessions.isNew).toBe(false);
    });

    it("(8d) el día del estreno cuenta como ya ganado: la sesión 100 de ESE día no es nueva", async () => {
      const a = await adult();
      await seedHundredthToday(a.id);
      await setLaunch(today());

      const medals = medalsOf(await fetchBody(a.token));

      expect(medals.sessions).toMatchObject({ count: 100, step: 100 });
      expect(medals.sessions.isNew).toBe(false);
    });

    it("(8e) especiales: la asistencia 5 después del estreno es nueva y la del día del estreno no", async () => {
      const a = await adult();
      const special = await makeSchedule(true);
      await seedSpecialAttendance(
        a.id,
        special,
        datesEndingBack(4, 40).concat([today()]),
      );

      await setLaunch(addDays(today(), -1));
      const after = medalsOf(await fetchBody(a.token));
      expect(after.specials).toMatchObject({ count: 5, step: 5, isNew: true });

      await setLaunch(today());
      const sameDay = medalsOf(await fetchBody(a.token));
      expect(sameDay.specials).toMatchObject({ count: 5, step: 5 });
      expect(sameDay.specials.isNew).toBe(false);
    });

    it("(8f) antigüedad: el aniversario de hoy es nuevo con estreno ayer y no lo es con estreno hoy", async (testContext) => {
      const a = await adult();
      const created = addMonths(today(), -24);
      // En un 29 de febrero el recorte de fin de mes corre el aniversario: no se puede armar.
      if (addMonthsClamped(created, 24) !== today()) testContext.skip();
      await setCreatedOn(a.id, created);

      await setLaunch(addDays(today(), -1));
      const after = medalsOf(await fetchBody(a.token));
      expect(after.tenure).toMatchObject({ months: 24, step: 24, isNew: true });

      await setLaunch(today());
      const sameDay = medalsOf(await fetchBody(a.token));
      expect(sameDay.tenure).toMatchObject({ months: 24, step: 24 });
      expect(sameDay.tenure.isNew).toBe(false);
    });

    it("(8g) el podio de un período que terminó ANTES del estreno no es nuevo (D-16)", async () => {
      const a = await adult();
      await seedPodium(a.id, "week", lastClosed("week"), 1);

      // El estreno es el día siguiente al fin del período: lo ganado antes de abrir no avisa.
      await setLaunch(addDays(lastClosedEnd("week"), 1));
      const before = medalsOf(await fetchBody(a.token));
      expect(before.podium.recent[0]).toMatchObject({
        start: lastClosed("week"),
        isNew: false,
      });

      // El estreno es el último día del período: borde inclusivo, el podio es nuevo.
      await setLaunch(lastClosedEnd("week"));
      const sameDay = medalsOf(await fetchBody(a.token));
      expect(sameDay.podium.recent[0]).toMatchObject({
        start: lastClosed("week"),
        isNew: true,
      });
    });
  });

  // ─── (9) lo ya compartido ──────────────────────────────────────────────────

  it("(9) `shared` sale de las piezas del propio alumno: la de otro no cuenta", async () => {
    const a = await adult();
    const other = await adult();
    await seedSessions(a.id, datesEndingBack(100, 1));
    await seedSessions(other.id, datesEndingBack(100, 1));
    // Solo `other` compartió el escalón de 100.
    await app.db.insert(schema.sharePieces).values(
      tenantValues(SHARE_CTX, {
        userId: other.id,
        pieceKind: "achievement",
        pieceRef: 2000100,
        firstSharedAt: new Date(),
        shareCount: 1,
      }),
    );

    expect(medalsOf(await fetchBody(a.token)).sessions.shared).toBe(false);
    expect(medalsOf(await fetchBody(other.token)).sessions.shared).toBe(true);

    await app.db.insert(schema.sharePieces).values(
      tenantValues(SHARE_CTX, {
        userId: a.id,
        pieceKind: "achievement",
        pieceRef: 2000100,
        firstSharedAt: new Date(),
        shareCount: 1,
      }),
    );
    expect(medalsOf(await fetchBody(a.token)).sessions).toMatchObject({
      shared: true,
      shareRef: 2000100,
    });
  });

  // ─── (10) menores ──────────────────────────────────────────────────────────

  it("(10) un menor ve sus monedas completas, sin nada para compartir ni para avisar", async () => {
    const kid = await minor();
    const grown = await adult();
    const launch = addDays(today(), -11);
    for (const member of [kid, grown]) {
      // 99 días antes del estreno y 11 después: la 100 se cruza después del estreno.
      await seedSessions(member.id, datesEndingBack(99, 40));
      await seedSessions(member.id, datesEndingBack(11, 0));
      await seedPodium(member.id, "week", lastClosed("week"), 1);
    }
    await setLaunch(launch);

    const adultMedals = medalsOf(await fetchBody(grown.token));
    expect(adultMedals.sessions).toMatchObject({
      count: 110,
      step: 100,
      shareRef: 2000100,
      isNew: true,
    });
    expect(adultMedals.podium.recent[0]?.isNew).toBe(true);

    const body = await fetchBody(kid.token);
    const medals = medalsOf(body);

    expect(body.eligible).toBe(true);
    expect(body.canShare).toBe(false);
    // Sus monedas, iguales a las de un adulto con lo mismo.
    expect(medals.sessions).toMatchObject({
      count: 110,
      step: 100,
      nextStep: 150,
      missing: 40,
    });
    expect(medals.podium.count).toBe(1);
    // Nada para compartir ni para avisar.
    expect(medals.tenure.shareRef).toBeNull();
    expect(medals.sessions.shareRef).toBeNull();
    expect(medals.specials.shareRef).toBeNull();
    expect(medals.tenure.isNew).toBe(false);
    expect(medals.sessions.isNew).toBe(false);
    expect(medals.specials.isNew).toBe(false);
    expect(medals.podium.recent).toHaveLength(1);
    expect(medals.podium.recent[0]).toMatchObject({
      start: lastClosed("week"),
      place: 1,
      isNew: false,
    });
  });

  // ─── (11) quien no es alumno ───────────────────────────────────────────────

  it("(11) un usuario del equipo recibe exactamente { eligible: false }", async () => {
    const email = `logros-coach-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "staffpass226",
      firstName: "Coach",
      lastName: "Hazanas",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass226");

    const res = await call(token);

    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({ eligible: false });
    expect(res.body).toBe(JSON.stringify({ eligible: false }));
  });

  // ─── (12) sin token ────────────────────────────────────────────────────────

  it("(12) sin token da 401", async () => {
    expect((await call(null)).statusCode).toBe(401);
  });

  // ─── (13) aislamiento entre gimnasios ──────────────────────────────────────

  it("(13) cada gimnasio ve solo lo suyo", async () => {
    const mine = await adult();
    const [socio] = gym2.socios;
    await seedSessions(mine.id, datesEndingBack(30, 1));
    await seedSessions(socio.id, datesEndingBack(55, 1), {
      tenantId: TENANT_DOS,
      branch: gym2.branchId,
    });
    // Un podio y un estreno del gimnasio 1 no pueden aparecer en el 2.
    await seedPodium(mine.id, "week", lastClosed("week"), 1);
    await setLaunch(addDays(today(), -1));

    const mineMedals = medalsOf(await fetchBody(mine.token));
    const theirs = await fetchBody(socio.token);
    const theirMedals = medalsOf(theirs);

    expect(mineMedals.sessions.count).toBe(30);
    expect(mineMedals.sessions.step).toBe(25);
    expect(mineMedals.podium.count).toBe(1);
    expect(theirMedals.sessions.count).toBe(55);
    expect(theirMedals.sessions.step).toBe(50);
    expect(theirMedals.sessions.isNew).toBe(false);
    expect(theirMedals.podium).toEqual({ count: 0, recent: [] });
  });

  // ─── (14) nada de otra persona ─────────────────────────────────────────────

  it("(14) la respuesta no trae userId, nombre ni sede", async () => {
    const a = await adult();
    const other = await adult();
    await seedSessions(a.id, datesEndingBack(30, 1));
    await seedPodium(a.id, "week", lastClosed("week"), 1);
    await seedPodium(other.id, "week", lastClosed("week"), 2);
    const res = await call(a.token);
    expect(res.statusCode, res.body).toBe(200);

    const keys: string[] = [];
    const collect = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const item of value) collect(item);
        return;
      }
      if (value !== null && typeof value === "object") {
        for (const [key, inner] of Object.entries(value)) {
          keys.push(key);
          collect(inner);
        }
      }
    };
    collect(JSON.parse(res.body));

    for (const forbidden of [
      "userId",
      "id",
      "firstName",
      "lastName",
      "name",
      "email",
      "branchId",
      "branch",
      "tenantId",
    ]) {
      expect(keys, forbidden).not.toContain(forbidden);
    }
    expect(res.body).not.toContain(a.lastName);
    expect(res.body).not.toContain(other.lastName);
    expect(res.body).not.toContain(branchName);
  });
});
