// Fase 227, plan 06 — GET /api/members/share/period (la tarjeta de Ágora) contra MySQL real.
//
// La ruta devuelve la última semana cerrada y el último mes cerrado del alumno, con sus sesiones,
// hasta cuatro ejercicios y si ya los compartió. Solo hechos: los textos viven en la app.
//
// Casos:
//   (1)  Sin sesiones: elegible, `week` y `month` en null (D-11).
//   (2)  Dos sesiones en la semana que se ofrece: `week` con su ref, sesiones 2, inicio y fin, no compartida.
//   (3)  Una sola sesión en la semana que se ofrece: `week` null (D-04, mínimo de 2).
//   (4)  Tres sesiones en la semana siguiente a la ofrecida y ninguna en la ofrecida: `week` null.
//   (5)  Cuatro sesiones en el último mes cerrado: `month` con 4; con tres: `month` null (D-04).
//   (6)  Después de compartir la semana sigue viniendo, con `shared: true` (D-09); el mes no.
//   (7)  Después de presentar la semana sigue viniendo, con `shared: false`.
//   (8)  Las sesiones de OTRO alumno del mismo gimnasio en la misma semana no cuentan.
//   (9)  `exercises` viene vacío sin series cargadas y con las líneas cuando hay plani.
//   (10) Un menor recibe `{ eligible: false }` sin ninguna otra clave.
//   (11) Con el acceso cerrado (grupo de prueba), `{ eligible: false }` (D-13).
//   (12) Un alumno del segundo gimnasio con sus sesiones ve solo las suyas.
//   (13) Sin token: 401.
//   (14) Un coach (no alumno) recibe `{ eligible: false }`.
//   (15) Gamificación apagada: `auraPerShare` null; encendida: 2.
//   (16) Con el acceso cerrado, un alumno que SÍ está en el grupo de prueba la ve completa.
//
// D-10 (el mes cerrado sigue apareciendo después del día 10) NO se prueba acá: depende del
// calendario del día en que corra el CI. Lo prueba el unit `test/unit/share-period-view.test.ts`
// con «hoy» inyectado (día 25).
//
// Las fechas salen SOLO de `offeredWeekDays()`, `lastClosedMonthDays()` y `weekAfterOfferedDays()` de
// `_helpers.ts`: nunca de «hoy», «ayer» o «anteayer» (según el día eso cae o no en la semana
// ofrecida). Cada caso da igual a cualquier día y hora: domingo a la noche, lunes a la madrugada,
// los días 1, 10, 11 y el último del mes. Al principio de un mes los días de una semana pueden caer
// en el último mes cerrado: los casos que usan `weekAfterOfferedDays()` afirman solo sobre `week`, y
// los de la semana ofrecida solo sobre `week`.
//
// Ningún id de `users` escrito a mano: los alumnos salen de `createTestMember`.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/period-route.test.ts --hookTimeout=480000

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
import {
  closeShareAccess,
  openShareAccess,
  setShareAccessRows,
} from "../fixtures/share-access";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  dateToDayName,
  dateToWeekNumber,
} from "../../src/modules/shared/week-dates";
import {
  lastClosedMonthRef,
  offeredWeekRef,
} from "../../src/modules/share/period-rules";
import { SHARE_PIECE_AURA } from "../../src/modules/aura/amounts";
import {
  SHARE_CTX,
  clearDayModes,
  weekAfterOfferedDays,
  lastClosedMonthDays,
  offeredWeekDays,
  localToday,
  makeAdultWithDob,
  makeMinor,
  planActivitySchedule,
  seedCompletedSessionDays,
  seedPlanAttendance,
  seedPlanSession,
} from "./_helpers";

const URL_PERIOD = "/api/members/share/period";
const URL_EVENTS = "/api/members/share/events";

interface PeriodItemBody {
  ref: number;
  start: string;
  end: string;
  sessions: number;
  days?: string[];
  exercises: Array<{ family: string; unit: string; atLeast: number }>;
  shared: boolean;
}

interface PeriodBody {
  eligible: boolean;
  today?: string;
  auraPerShare?: number | null;
  week?: PeriodItemBody | null;
  month?: PeriodItemBody | null;
}

describe("Fase 227: la tarjeta de la semana y el mes", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let addrSeq = 0;
  let memberSeq = 0;
  let restoreShareAccess: () => Promise<void>;

  /** El lunes de la última semana cerrada (YYYYMMDD) y el último mes cerrado (YYYYMM). */
  function weekRef(): number {
    return offeredWeekRef(localToday());
  }
  function monthRef(): number {
    return lastClosedMonthRef(localToday());
  }

  beforeAll(async () => {
    app = await createTestApp();
    restoreShareAccess = await openShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    // `day_modes` persiste entre archivos: cada caso arranca sin filas (todos los días regulares).
    await clearDayModes(app, SHARE_CTX);
    gym2 = await seedSecondTenant(app);
    // `seedSecondTenant` borra sus `tenant_settings`: se abre DESPUÉS de sembrarlo.
    await setShareAccessRows(app, { tenantId: TENANT_DOS }, { open: "1" });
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

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await clearDayModes(app, SHARE_CTX);
    await limpiarSegundoGimnasio(app);
    await restoreTemploFlags(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  function nextAddress(): string {
    addrSeq += 1;
    return `10.228.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  async function call(token: string | null) {
    return app.inject({
      method: "GET",
      url: URL_PERIOD,
      remoteAddress: nextAddress(),
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  async function post(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: URL_EVENTS,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  function bodyOf(res: { body: string }): PeriodBody {
    return JSON.parse(res.body) as PeriodBody;
  }

  async function fetchPeriod(token: string): Promise<PeriodBody> {
    const res = await call(token);
    expect(res.statusCode).toBe(200);
    return bodyOf(res);
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Tarjeta",
      lastName: `Periodo${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** Un alumno adulto con sesiones en esos días. */
  async function adultWithSessions(
    dates: readonly string[],
  ): Promise<{ id: number; token: string }> {
    const a = await adult();
    await seedCompletedSessionDays(app, SHARE_CTX, { userId: a.id, dates });
    return a;
  }

  // ─── (1) sin sesiones ─────────────────────────────────────────────────────

  it("(1) sin sesiones: elegible, con la semana y el mes en null (D-11)", async () => {
    const a = await adult();
    const body = await fetchPeriod(a.token);
    expect(body.eligible).toBe(true);
    expect(body.week).toBeNull();
    expect(body.month).toBeNull();
    expect(body.today).toBe(localToday());
  });

  // ─── (2) la semana que se ofrece ──────────────────────────────────────────

  it("(2) dos sesiones en la semana que se ofrece: ref, sesiones, inicio y fin de esa semana", async () => {
    const days = offeredWeekDays();
    const a = await adultWithSessions(days.slice(0, 2));
    const body = await fetchPeriod(a.token);
    expect(body.week).not.toBeNull();
    expect(body.week?.ref).toBe(weekRef());
    expect(body.week?.sessions).toBe(2);
    expect(body.week?.start).toBe(days[0]);
    expect(body.week?.end).toBe(days[6]);
    expect(body.week?.shared).toBe(false);
  });

  // ─── (3) una sola sesión ──────────────────────────────────────────────────

  it("(3) una sola sesión en la semana que se ofrece: la semana viene null (D-04)", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 1));
    const body = await fetchPeriod(a.token);
    expect(body.eligible).toBe(true);
    expect(body.week).toBeNull();
  });

  // ─── (4) la semana siguiente a la ofrecida no cuenta ──────────────────────

  it("(4) tres sesiones en la semana siguiente a la ofrecida y ninguna en la ofrecida: la semana viene null", async () => {
    const a = await adultWithSessions(weekAfterOfferedDays());
    const body = await fetchPeriod(a.token);
    expect(body.week).toBeNull();
  });

  // ─── (5) el último mes cerrado ────────────────────────────────────────────

  it("(5) cuatro sesiones en el último mes cerrado: el mes viene con 4; con tres viene null (D-04)", async () => {
    const monthDays = lastClosedMonthDays();
    const four = await adultWithSessions(monthDays.slice(0, 4));
    const three = await adultWithSessions(monthDays.slice(0, 3));

    const fourBody = await fetchPeriod(four.token);
    expect(fourBody.month).not.toBeNull();
    expect(fourBody.month?.ref).toBe(monthRef());
    expect(fourBody.month?.sessions).toBe(4);
    expect(fourBody.month?.start).toBe(monthDays[0]);
    expect(fourBody.month?.end).toBe(monthDays[monthDays.length - 1]);
    expect(fourBody.month?.shared).toBe(false);

    expect((await fetchPeriod(three.token)).month).toBeNull();
  });

  // ─── (6) compartida ───────────────────────────────────────────────────────

  it("(6) después de compartir la semana sigue viniendo con shared: true (D-09); el mes no cambia", async () => {
    const monthDays = lastClosedMonthDays();
    const a = await adultWithSessions([
      ...offeredWeekDays().slice(0, 2),
      ...monthDays.slice(0, 4),
    ]);
    const before = await fetchPeriod(a.token);
    expect(before.week?.shared).toBe(false);

    const shared = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(shared.statusCode).toBe(200);

    const after = await fetchPeriod(a.token);
    expect(after.week).not.toBeNull();
    expect(after.week?.ref).toBe(weekRef());
    expect(after.week?.shared).toBe(true);
    // El mes no se compartió: si viene, viene sin marcar.
    if (after.month !== null && after.month !== undefined) {
      expect(after.month.shared).toBe(false);
    }
  });

  // ─── (7) presentada ───────────────────────────────────────────────────────

  it("(7) después de presentar la semana sigue viniendo con shared: false (la tarjeta no usa «ya se vio»)", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const presented = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "presented",
    });
    expect(presented.statusCode).toBe(200);

    const body = await fetchPeriod(a.token);
    expect(body.week).not.toBeNull();
    expect(body.week?.sessions).toBe(2);
    expect(body.week?.shared).toBe(false);
    expect(body.week).not.toHaveProperty("presented");
  });

  // ─── (8) otro alumno del mismo gimnasio ───────────────────────────────────

  it("(8) las sesiones de otro alumno del mismo gimnasio en la misma semana no cuentan", async () => {
    const days = offeredWeekDays();
    const mine = await adultWithSessions(days.slice(0, 2));
    const other = await adultWithSessions(days.slice(0, 6));

    expect((await fetchPeriod(mine.token)).week?.sessions).toBe(2);
    expect((await fetchPeriod(other.token)).week?.sessions).toBe(6);
  });

  // ─── (9) ejercicios ───────────────────────────────────────────────────────

  it("(9) sin series cargadas `exercises` viene vacío; con la plani, trae las líneas (a lo sumo 4)", async () => {
    const days = offeredWeekDays();

    // Sin plani: dos sesiones con un `day_id` que no es de la plani.
    const bare = await adultWithSessions(days.slice(0, 2));
    const bareBody = await fetchPeriod(bare.token);
    expect(bareBody.week?.sessions).toBe(2);
    expect(bareBody.week?.exercises).toEqual([]);

    // Con plani: tres días de lunes a miércoles, con las cuatro familias en cada sesión.
    const trained = await adult();
    const schedule = await planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: "General",
      isSpecial: false,
      startTime: "19:00",
    });
    for (const date of days.slice(0, 3)) {
      await seedPlanAttendance(app, SHARE_CTX, {
        userId: trained.id,
        branchId,
        scheduleId: schedule,
        date,
        level: "alfa",
      });
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W${dateToWeekNumber(date)}-${dateToDayName(date)}-alfa`,
        blocks: [
          {
            prescriptions: [
              { name: "PL.UP RACK", contraction: "EXC", reps: 8 },
              {
                name: "PLANK FLOOR",
                contraction: "ISO",
                seconds: 30,
                category: "CORE",
              },
              {
                name: "HS HOLD WALL",
                contraction: "ISO",
                seconds: 20,
                route: "HS",
                category: "PUSH VERTICAL",
              },
              {
                name: "SISSY SQ",
                contraction: "EXC",
                reps: 10,
                route: "PS",
                category: "PUSH SQ",
              },
            ],
          },
        ],
      });
    }
    const trainedBody = await fetchPeriod(trained.token);
    expect(trainedBody.week?.sessions).toBe(3);
    const lines = trainedBody.week?.exercises ?? [];
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(4);
    // Los tres campos de cada línea llegan a la app (el schema no los borra).
    for (const line of lines) {
      expect(Object.keys(line).sort()).toEqual(["atLeast", "family", "unit"]);
      expect(line.atLeast).toBeGreaterThan(0);
    }
  });

  // ─── (9b) Deuteros, familias de relleno y días (2026-12-18) ───────────────

  it("(9b) Deuteros con familias distintas no da 0, los remos completan y `days` llega a la app", async () => {
    const days = offeredWeekDays().slice(0, 2);
    const member = await adult();
    const schedule = await planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: "General",
      isSpecial: false,
      startTime: "19:00",
    });
    for (const date of days) {
      await seedPlanAttendance(app, SHARE_CTX, {
        userId: member.id,
        branchId,
        scheduleId: schedule,
        date,
        level: "alfa",
      });
      // Como el lunes de la W43: sentadillas en un Deuteros y dominadas en el otro, más remos.
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W${dateToWeekNumber(date)}-${dateToDayName(date)}-alfa`,
        blocks: [
          {
            role: "DEUTEROS_1",
            prescriptions: [
              {
                name: "SUMO SQ",
                contraction: "CON",
                reps: 20,
                route: "PS",
                category: "HIP DOMINANT",
              },
            ],
          },
          {
            role: "DEUTEROS_2",
            prescriptions: [
              { name: "CH.UP ASSIST", contraction: "CON", reps: 10 },
            ],
          },
          {
            role: "TECNICA_I",
            prescriptions: [
              {
                name: "ROW INCLINED",
                contraction: "CON",
                reps: 20,
                route: "OAR",
                category: "PULL HORIZONTAL",
              },
            ],
          },
        ],
      });
    }

    const body = await fetchPeriod(member.token);
    expect(body.week?.sessions).toBe(2);
    expect(body.week?.days).toEqual([...days].sort());
    // Deuteros: cuenta el de las sentadillas (20 > 10) → 2 × 20 = 40. Dominadas no suman (eran
    // del otro bloque). Remos: 2 × 20 = 40, rellenan después de las principales.
    expect(body.week?.exercises).toEqual([
      { family: "squats", unit: "reps", atLeast: 40 },
      { family: "rows", unit: "reps", atLeast: 40 },
    ]);
  });

  // ─── (10) menor ───────────────────────────────────────────────────────────

  it("(10) un menor recibe eligible:false y ninguna otra clave", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 3));
    await makeMinor(app, a.id);
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({ eligible: false });
    expect(Object.keys(JSON.parse(res.body) as object)).toEqual(["eligible"]);
  });

  // ─── (11) acceso cerrado ──────────────────────────────────────────────────

  it("(11) con el acceso cerrado (grupo de prueba), un alumno con sesiones recibe eligible:false (D-13)", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 3));
    const restoreOpen = await closeShareAccess(app);
    try {
      const res = await call(a.token);
      expect(res.statusCode).toBe(200);
      expect(bodyOf(res)).toEqual({ eligible: false });
      expect(Object.keys(JSON.parse(res.body) as object)).toEqual(["eligible"]);
    } finally {
      await restoreOpen();
    }
  });

  // ─── (12) otro gimnasio ───────────────────────────────────────────────────

  it("(12) un alumno del segundo gimnasio con sus sesiones ve solo las suyas", async () => {
    const days = offeredWeekDays();
    const mine = await adultWithSessions(days.slice(0, 2));
    const [socio] = gym2.socios;
    await seedCompletedSessionDays(
      app,
      { tenantId: TENANT_DOS },
      { userId: socio.id, dates: days.slice(0, 5) },
    );

    const theirs = await fetchPeriod(socio.token);
    expect(theirs.eligible).toBe(true);
    expect(theirs.week?.sessions).toBe(5);
    // Y el primer gimnasio sigue viendo sus dos, sin las del otro.
    expect((await fetchPeriod(mine.token)).week?.sessions).toBe(2);
  });

  // ─── (13) sin token ───────────────────────────────────────────────────────

  it("(13) sin token da 401", async () => {
    expect((await call(null)).statusCode).toBe(401);
  });

  // ─── (14) no alumno ───────────────────────────────────────────────────────

  it("(14) un coach recibe eligible:false", async () => {
    const email = `period-coach-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "staffpass227",
      firstName: "Coach",
      lastName: "Periodo",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass227");
    const res = await call(token);
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({ eligible: false });
  });

  // ─── (15) gamificación ────────────────────────────────────────────────────

  it("(15) con la gamificación encendida `auraPerShare` es el de la semana; apagada, null", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", true);
    expect((await fetchPeriod(a.token)).auraPerShare).toBe(
      SHARE_PIECE_AURA.week,
    );

    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const off = await fetchPeriod(a.token);
    expect(off.auraPerShare).toBeNull();
    // Apagar la gamificación no esconde la tarjeta.
    expect(off.week?.sessions).toBe(2);
  });

  // ─── (16) grupo de prueba ─────────────────────────────────────────────────

  it("(16) con el acceso cerrado salvo el grupo de prueba, quien está en la lista la recibe y quien no, no", async () => {
    const inGroup = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const outOfGroup = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const restoreOpen = await closeShareAccess(app);
    try {
      await setShareAccessRows(app, SHARE_CTX, {
        testGroup: JSON.stringify([inGroup.id]),
      });
      const yes = await fetchPeriod(inGroup.token);
      expect(yes.eligible).toBe(true);
      expect(yes.week?.sessions).toBe(2);
      expect(await fetchPeriod(outOfGroup.token)).toEqual({ eligible: false });
    } finally {
      await restoreOpen();
    }
  });
});
