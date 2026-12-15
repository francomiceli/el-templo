// Fase 226, plan 07 — compartir una hazaña (POST /api/members/share/events, kind `achievement`)
// contra MySQL real.
//
// Casos:
//   (1)  Con 110 sesiones, `shared` de 2000100: 200, +2 en el libro con «Compartiste una hazaña»;
//        un segundo `shared` del mismo ref: 200 y ningún movimiento nuevo (D-18).
//   (2)  Dos `shared` del mismo ref a la vez: un solo movimiento.
//   (3)  Escalón viejo (D-16): con 200 sesiones, 2000025 da 400 sin movimiento ni fila; 2000200 da 200 y +2.
//   (4)  Escalón que no tiene: con 30 sesiones, 2000050 da 400.
//   (5)  Escalón nuevo después de compartir el anterior: 25 (+2), más sesiones hasta 50, 50 (+2 aparte).
//   (6)  Especiales: con 5 asistencias especiales, 3000005 suma +2 y 3000001 da 400.
//   (7)  Antigüedad: alta hace 13 meses, 1000012 suma +2 y 1000006 da 400.
//   (8)  Podio propio guardado suma +2; el de OTRO alumno da 400; una «semana» que empieza un martes da 400.
//   (9)  Refs mal formados (0, 1, 6000001, 2000099) dan 400 sin escribir nada.
//   (10) `presented` de un ref válido crea la fila con `first_presented_at` y no suma Aura.
//   (11) Gamificación apagada: `shared` da 200 sin movimiento de Aura.
//   (12) Menor: 403 en `presented` y `shared`, sin filas y sin Aura (D-20).
//   (13) La invitación sigue en 0: `shared` de invite/0 no crea movimiento (D-19).
//   (14) El +2 de compartir entra al Olimpo (Franco, 2026-12-15): las tablas de Aura sumada de la
//        semana y del mes lo cuentan, las de Aura recibida no.
//   (15) Otro gimnasio: el socio del gimnasio 2 comparte lo suyo en su gimnasio, y las sesiones
//        guardadas en otro gimnasio no cuentan para un alumno del primero.
//
// Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` fijo: los alumnos salen de
// `createTestMember`. Las fechas salen de «hoy» en la sede del fixture (`todayInTz`), nunca con
// `toISOString()` contra columnas de fecha local y sin fechas fijas en los períodos.
//
// NO se corre en local (necesita MySQL): corre en CI.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/achievement-events.test.ts --hookTimeout=480000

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
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import { openShareAccess, setShareAccessRows } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  addMonths,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import { SHARE_REFERENCE } from "../../src/modules/share/rules";
import {
  ACHIEVEMENT_FAMILY,
  achievementRef,
  podiumRefOf,
} from "../../src/modules/share/achievement-rules";
import { olimpoPeriodWindow } from "../../src/modules/aura/olimpo-period";
import { OLIMPO_TABLES } from "../../src/modules/aura/olimpo-tables";
import { weeklyAuraTotals } from "../../src/modules/aura/olimpo-totals";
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
  countSharePieces,
  makeAdultWithDob,
  makeMinor,
  planActivitySchedule,
  readShareLedger,
  readSharePiece,
  seedAttendanceDays,
} from "./_helpers";

const BASE = "/api/members/share";
const ACHIEVEMENT = "achievement";
const LEDGER_TEXT = "Compartiste una hazaña";

interface EventBody {
  auraAwarded: number;
}

describe("Fase 226: compartir una hazaña (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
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
    gym2 = await seedSecondTenant(app);
    // Fase 227: el grupo de prueba está cerrado por defecto
    await setShareAccessRows(app, { tenantId: TENANT_DOS }, { open: "1" });
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", true);
    const [branch] = await app.db
      .select({
        id: schema.branches.id,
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
    sedeTz = branch.timezone ?? DEFAULT_TENANT_TIMEZONE;
  });

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  afterAll(async () => {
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
  function nextAddress(): string {
    addrSeq += 1;
    return `10.227.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function post(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  function shareAchievement(token: string, ref: number) {
    return post(token, { kind: ACHIEVEMENT, ref, event: "shared" });
  }

  function awarded(res: { body: string }): number {
    return (JSON.parse(res.body) as EventBody).auraAwarded;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Hazana",
      lastName: `Compartida${memberSeq}X`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** `count` fechas distintas y consecutivas que terminan `endBack` días antes de hoy. */
  function datesEndingBack(count: number, endBack: number): string[] {
    const first = addDays(today(), -(endBack + count - 1));
    return Array.from({ length: count }, (_, i) => addDays(first, i));
  }

  /** Una fila de `completed_sessions` por fecha (en el gimnasio y la sede que se indique). */
  async function seedSessions(
    userId: number,
    dates: readonly string[],
    options: { tenantId?: number; branch?: number } = {},
  ): Promise<void> {
    if (dates.length === 0) return;
    const at = new Date(`${addDays(today(), -1)}T15:00:00Z`);
    await app.db.insert(schema.completedSessions).values(
      dates.map((date) =>
        tenantValues(
          { tenantId: options.tenantId ?? TENANT_TEMPLO },
          {
            userId,
            branchId: options.branch ?? branchId,
            dayId: `compartir-${(dayIdSeq += 1)}`,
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

  /** Un alumno con `count` días con sesión que terminan ayer. */
  async function withSessions(
    count: number,
  ): Promise<{ id: number; token: string }> {
    const a = await adult();
    await seedSessions(a.id, datesEndingBack(count, 1));
    return a;
  }

  /** Asistencias a una actividad especial, una por fecha. */
  async function seedSpecials(
    userId: number,
    dates: readonly string[],
  ): Promise<void> {
    activitySeq += 1;
    const scheduleId = await planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: `Especial compartida ${activitySeq}`,
      isSpecial: true,
      startTime: "18:00",
    });
    await seedAttendanceDays(app, SHARE_CTX, {
      userId,
      branchId,
      dates,
      scheduleId,
    });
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

  /** Inicio del último período cerrado de cada tipo. */
  function lastClosed(kind: "week" | "month"): string {
    return olimpoPeriodWindow(kind, sedeTz, new Date(), "pasada").start;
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

  /** Los textos de los movimientos de Aura por compartir de ese alumno. */
  async function ledgerTexts(userId: number): Promise<string[]> {
    const rows = await app.db
      .select({ description: schema.auraTransactions.description })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, SHARE_CTX),
          eq(schema.auraTransactions.userId, userId),
          eq(schema.auraTransactions.referenceType, SHARE_REFERENCE),
        ),
      );
    return rows.map((row) => row.description ?? "");
  }

  /** Filas de `share_pieces` de tipo `achievement` de ese alumno en ese gimnasio. */
  async function achievementPieceRefs(
    userId: number,
    tenantId: number = TENANT_TEMPLO,
  ): Promise<number[]> {
    const rows = await app.db
      .select({ ref: schema.sharePieces.pieceRef })
      .from(schema.sharePieces)
      .where(
        and(
          tenantWhere(schema.sharePieces, { tenantId }),
          eq(schema.sharePieces.userId, userId),
          eq(schema.sharePieces.pieceKind, ACHIEVEMENT),
        ),
      );
    return rows.map((row) => row.ref).sort((a, b) => a - b);
  }

  // ─── (1) primera vez y segunda ────────────────────────────────────────────

  it("(1) con 110 sesiones, compartir el escalón de 100 suma 2 con su texto y el segundo toque no suma", async () => {
    const a = await withSessions(110);
    const ref = achievementRef(ACHIEVEMENT_FAMILY.sessions, 100);
    expect(ref).toBe(2000100);

    const first = await shareAchievement(a.token, ref);
    expect(first.statusCode, first.body).toBe(200);
    expect(awarded(first)).toBe(2);
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
    expect(await ledgerTexts(a.id)).toEqual([LEDGER_TEXT]);

    const second = await shareAchievement(a.token, ref);
    expect(second.statusCode, second.body).toBe(200);
    expect(awarded(second)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect(
      (await readSharePiece(app, a.id, ACHIEVEMENT, ref))?.shareCount,
    ).toBe(2);
  });

  // ─── (2) concurrencia ─────────────────────────────────────────────────────

  it("(2) dos shared a la vez del mismo ref dejan un solo movimiento de Aura", async () => {
    const a = await withSessions(110);
    const ref = achievementRef(ACHIEVEMENT_FAMILY.sessions, 100);

    const [r1, r2] = await Promise.all([
      shareAchievement(a.token, ref),
      shareAchievement(a.token, ref),
    ]);

    expect(r1.statusCode, r1.body).toBe(200);
    expect(r2.statusCode, r2.body).toBe(200);
    expect(awarded(r1) + awarded(r2)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  // ─── (3) escalón viejo ────────────────────────────────────────────────────

  it("(3) con 200 sesiones el escalón de 25 da 400 sin movimiento ni fila y el de 200 suma 2 (D-16)", async () => {
    const a = await withSessions(200);

    const old = await shareAchievement(a.token, 2000025);
    expect(old.statusCode, old.body).toBe(400);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
    expect(await countSharePieces(app, a.id)).toBe(0);
    for (const step of [50, 100, 150]) {
      const res = await shareAchievement(a.token, 2000000 + step);
      expect(res.statusCode, `escalón ${step}`).toBe(400);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);

    const current = await shareAchievement(a.token, 2000200);
    expect(current.statusCode, current.body).toBe(200);
    expect(awarded(current)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect(await achievementPieceRefs(a.id)).toEqual([2000200]);
  });

  // ─── (4) escalón que no tiene ─────────────────────────────────────────────

  it("(4) con 30 sesiones el escalón de 50 da 400 y el de 25 vale", async () => {
    const a = await withSessions(30);

    const missing = await shareAchievement(a.token, 2000050);
    expect(missing.statusCode, missing.body).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);

    const own = await shareAchievement(a.token, 2000025);
    expect(own.statusCode, own.body).toBe(200);
    expect(awarded(own)).toBe(2);
  });

  // ─── (5) escalón nuevo ────────────────────────────────────────────────────

  it("(5) al llegar al escalón siguiente se puede compartir otra vez y suma otros 2", async () => {
    const a = await adult();
    await seedSessions(a.id, datesEndingBack(30, 21));

    const first = await shareAchievement(a.token, 2000025);
    expect(awarded(first)).toBe(2);

    // Veinte días nuevos más: 50 días distintos en total.
    await seedSessions(a.id, datesEndingBack(20, 1));
    // Ahora el escalón actual es 50: el de 25 ya no se ofrece ni se cobra.
    const stale = await shareAchievement(a.token, 2000025);
    expect(stale.statusCode, stale.body).toBe(400);

    const second = await shareAchievement(a.token, 2000050);
    expect(second.statusCode, second.body).toBe(200);
    expect(awarded(second)).toBe(2);

    expect(await achievementPieceRefs(a.id)).toEqual([2000025, 2000050]);
    expect(await readShareLedger(app, a.id)).toHaveLength(2);
  });

  // ─── (6) especiales ───────────────────────────────────────────────────────

  it("(6) con 5 asistencias especiales el escalón de 5 suma 2 y el de 1 da 400", async () => {
    const a = await adult();
    await seedSpecials(a.id, datesEndingBack(5, 3));

    const old = await shareAchievement(a.token, 3000001);
    expect(old.statusCode, old.body).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);

    const current = await shareAchievement(a.token, 3000005);
    expect(current.statusCode, current.body).toBe(200);
    expect(awarded(current)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
  });

  // ─── (7) antigüedad ───────────────────────────────────────────────────────

  it("(7) con 13 meses de antigüedad el escalón de 12 suma 2 y el de 6 da 400", async () => {
    const a = await adult();
    await setCreatedOn(a.id, addMonths(today(), -13));

    const old = await shareAchievement(a.token, 1000006);
    expect(old.statusCode, old.body).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);

    const current = await shareAchievement(a.token, 1000012);
    expect(current.statusCode, current.body).toBe(200);
    expect(awarded(current)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
  });

  // ─── (8) podios ───────────────────────────────────────────────────────────

  it("(8) un podio propio guardado suma 2; el de otro alumno y una semana que empieza un martes dan 400", async () => {
    const a = await adult();
    const other = await adult();
    const weekStart = lastClosed("week");
    const monthStart = lastClosed("month");
    await seedPodium(a.id, "week", weekStart, 1);
    await seedPodium(a.id, "month", monthStart, 2);
    // Una semana más vieja que solo tiene el otro alumno.
    const otherWeek = addDays(weekStart, -14);
    await seedPodium(other.id, "week", otherWeek, 3);

    const weekRef = podiumRefOf("week", weekStart);
    const monthRef = podiumRefOf("month", monthStart);
    const otherRef = podiumRefOf("week", otherWeek);
    expect(weekRef).not.toBeNull();
    expect(monthRef).not.toBeNull();
    expect(otherRef).not.toBeNull();

    const own = await shareAchievement(a.token, weekRef ?? -1);
    expect(own.statusCode, own.body).toBe(200);
    expect(awarded(own)).toBe(2);
    const ownMonth = await shareAchievement(a.token, monthRef ?? -1);
    expect(ownMonth.statusCode, ownMonth.body).toBe(200);
    expect(awarded(ownMonth)).toBe(2);
    expect(await achievementPieceRefs(a.id)).toEqual(
      [weekRef ?? -1, monthRef ?? -1].sort((x, y) => x - y),
    );

    // El podio de OTRO alumno: el ref está bien formado pero no es de este alumno.
    const foreign = await shareAchievement(a.token, otherRef ?? -1);
    expect(foreign.statusCode, foreign.body).toBe(400);
    expect(await readShareLedger(app, a.id)).toHaveLength(2);

    // Una «semana» que empieza un martes no existe.
    const tuesday = addDays(weekStart, 1).slice(2).replaceAll("-", "");
    const tuesdayRef = achievementRef(
      ACHIEVEMENT_FAMILY.podiumWeek,
      Number(tuesday),
    );
    const bad = await shareAchievement(a.token, tuesdayRef);
    expect(bad.statusCode, bad.body).toBe(400);
    expect(await achievementPieceRefs(a.id)).toHaveLength(2);
  });

  // ─── (9) refs mal formados ────────────────────────────────────────────────

  it("(9) los refs mal formados dan 400 sin escribir nada", async () => {
    const a = await withSessions(110);
    for (const ref of [0, 1, 6000001, 2000099, 4261208]) {
      const res = await shareAchievement(a.token, ref);
      expect(res.statusCode, String(ref)).toBe(400);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (10) presented ───────────────────────────────────────────────────────

  it("(10) presented de un ref válido crea la fila con su marca y no suma Aura", async () => {
    const a = await withSessions(110);
    const ref = 2000100;

    const res = await post(a.token, {
      kind: ACHIEVEMENT,
      ref,
      event: "presented",
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(awarded(res)).toBe(0);
    const row = await readSharePiece(app, a.id, ACHIEVEMENT, ref);
    expect(row?.firstPresentedAt).toBeInstanceOf(Date);
    expect(row?.firstSharedAt).toBeNull();
    expect(await readShareLedger(app, a.id)).toHaveLength(0);

    // Un ref que no es suyo no se puede ni presentar.
    const stale = await post(a.token, {
      kind: ACHIEVEMENT,
      ref: 2000025,
      event: "presented",
    });
    expect(stale.statusCode, stale.body).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  // ─── (11) gamificación apagada ────────────────────────────────────────────

  it("(11) con la gamificación apagada shared da 200 sin movimiento de Aura", async () => {
    const a = await withSessions(110);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);

    const res = await shareAchievement(a.token, 2000100);

    expect(res.statusCode, res.body).toBe(200);
    expect(awarded(res)).toBe(0);
    const row = await readSharePiece(app, a.id, ACHIEVEMENT, 2000100);
    expect(row?.firstSharedAt).toBeInstanceOf(Date);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (12) menor ───────────────────────────────────────────────────────────

  it("(12) un menor recibe 403 al presentar y al compartir, sin filas y sin Aura (D-20)", async () => {
    const a = await withSessions(110);
    await makeMinor(app, a.id);

    for (const event of ["presented", "shared"] as const) {
      const res = await post(a.token, {
        kind: ACHIEVEMENT,
        ref: 2000100,
        event,
      });
      expect(res.statusCode, event).toBe(403);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (13) la invitación sigue en 0 ────────────────────────────────────────

  it("(13) compartir la invitación sigue sin sumar Aura (D-19)", async () => {
    const a = await withSessions(110);

    const res = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(awarded(res)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
    // Y compartir una hazaña no cambia eso: la invitación sigue en cero.
    const piece = await shareAchievement(a.token, 2000100);
    expect(awarded(piece)).toBe(2);
    const again = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(awarded(again)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
  });

  // ─── (14) el Olimpo cuenta el +2 de compartir ─────────────────────────────

  it("(14) el +2 de compartir entra a las tablas de Aura sumada del Olimpo y no a las de recibida", async () => {
    const a = await withSessions(110);
    const res = await shareAchievement(a.token, 2000100);
    expect(awarded(res)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);

    const now = new Date();
    const expected: Record<string, number | undefined> = {
      semana: 2,
      mes: 2,
      recibida: undefined,
      recibida_mes: undefined,
    };
    for (const [key, total] of Object.entries(expected)) {
      const table = OLIMPO_TABLES.find((t) => t.key === key);
      expect(table, key).toBeDefined();
      if (table === undefined) continue;
      const window = olimpoPeriodWindow(table.period, sedeTz, now, "esta");
      const totals = await weeklyAuraTotals(app.db, SHARE_CTX, table, window);
      expect(totals.get(a.id)?.aura, key).toBe(total);
    }
  });

  // ─── (15) otro gimnasio ───────────────────────────────────────────────────

  it("(15) el socio del segundo gimnasio comparte lo suyo en su gimnasio y el primero no lo ve", async () => {
    const socio = gym2.socios[0];
    await seedSessions(socio.id, datesEndingBack(30, 1), {
      tenantId: TENANT_DOS,
      branch: gym2.branchId,
    });

    const res = await shareAchievement(socio.token, 2000025);

    expect(res.statusCode, res.body).toBe(200);
    expect(await achievementPieceRefs(socio.id, TENANT_DOS)).toEqual([2000025]);
    expect(await achievementPieceRefs(socio.id, TENANT_TEMPLO)).toEqual([]);
    // El otro socio del mismo gimnasio no tiene sesiones: no puede compartir ese escalón.
    const noSessions = await shareAchievement(gym2.socios[1].token, 2000025);
    expect(noSessions.statusCode, noSessions.body).toBe(400);
  });

  it("(15b) sesiones guardadas en otro gimnasio no cuentan para un alumno del primero", async () => {
    const a = await adult();
    await seedSessions(a.id, datesEndingBack(30, 1), {
      tenantId: TENANT_DOS,
      branch: gym2.branchId,
    });

    const res = await shareAchievement(a.token, 2000025);

    expect(res.statusCode, res.body).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });
});
