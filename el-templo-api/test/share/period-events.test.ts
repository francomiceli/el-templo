// Fase 227, plan 05 — compartir la semana y el mes contra MySQL real.
//
// Las piezas `week` y `month` son reales: el servidor acepta SOLO la semana que se ofrece (desde su
// viernes) y el último mes cerrado del alumno, con el mínimo de sesiones (2 y 4), y el +2 se cobra una sola vez.
//
// Casos:
//   (1)  Dos sesiones en la semana que se ofrece: `shared` da +2 y deja una fila en el libro.
//   (2)  El segundo `shared` da 0 y sigue una sola fila del libro.
//   (3)  El lunes de la semana siguiente a la ofrecida da 400.
//   (4)  El lunes de hace dos semanas (con dos sesiones esa semana) da 400: las viejas no se acumulan.
//   (5)  Una sola sesión en la semana que se ofrece da 400 (mínimo de 2).
//   (6)  Cuatro sesiones en el último mes cerrado suman +2; otro alumno con tres da 400.
//   (7)  Un ref que no es lunes y un mes 202613 dan 400.
//   (8)  `presented` de la semana válida da 200 y no suma Aura.
//   (9)  `GET /context` de la semana válida: elegible con oferta de 2; tras compartir, sin oferta.
//   (10) Un menor con dos sesiones recibe 403.
//   (11) Con compartir cerrado (grupo de prueba), un alumno con dos sesiones recibe 403.
//   (12) Las sesiones de la semana siguiente no cuentan para la semana que se ofrece.
//
// Las fechas salen SOLO de `offeredWeekDays()`, `lastClosedMonthDays()` y `weekAfterOfferedDays()`
// de `_helpers.ts`: nunca de «hoy», «ayer» o «anteayer» (según el día eso cae o no en la semana
// ofrecida). Cada caso da igual a cualquier día y hora: domingo a la noche, lunes a la madrugada,
// los días 1, 10, 11 y el último del mes.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/period-events.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import { closeShareAccess, openShareAccess } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  lastClosedMonthRef,
  offeredWeekRef,
} from "../../src/modules/share/period-rules";
import {
  SHARE_CTX,
  countSharePieces,
  weekAfterOfferedDays,
  lastClosedMonthDays,
  offeredWeekDays,
  localToday,
  makeAdultWithDob,
  makeMinor,
  readShareLedger,
  readSharePiece,
  seedCompletedSessionDays,
} from "./_helpers";

const BASE = "/api/members/share";

interface EventBody {
  auraAwarded: number;
}

interface ContextBody {
  eligible: boolean;
  auraOffer: number | null;
}

describe("Fase 227: compartir la semana y el mes", () => {
  let app: FastifyInstance;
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
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  async function post(token: string, payload: Record<string, unknown>) {
    addrSeq += 1;
    return app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: `10.227.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  async function context(token: string, query: string) {
    addrSeq += 1;
    return app.inject({
      method: "GET",
      url: `${BASE}/context${query}`,
      remoteAddress: `10.227.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  function awarded(res: { body: string }): number {
    return (JSON.parse(res.body) as EventBody).auraAwarded;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Periodo",
      lastName: `Compartir${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** Un alumno adulto con sesiones en esos días. */
  async function adultWithSessions(
    dates: readonly string[],
  ): Promise<{ id: number; token: string }> {
    const a = await adult();
    await seedCompletedSessionDays(app, SHARE_CTX, {
      userId: a.id,
      dates,
    });
    return a;
  }

  // ─── (1) y (2): +2 una sola vez ───────────────────────────────────────────

  it("(1) dos sesiones en la semana que se ofrece: compartir suma 2 con su fila de libro", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const res = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(2);

    const row = await readSharePiece(app, a.id, "week", weekRef());
    expect(row).toBeDefined();
    expect(await readShareLedger(app, a.id)).toEqual([
      {
        amount: 2,
        sourceType: "manual_adjustment",
        referenceType: "share_piece",
        referenceId: row?.id ?? -1,
      },
    ]);
  });

  it("(2) compartir la misma semana otra vez no suma y el libro sigue con una sola fila", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const payload = { kind: "week", ref: weekRef(), event: "shared" };
    expect(awarded(await post(a.token, payload))).toBe(2);
    const second = await post(a.token, payload);
    expect(second.statusCode).toBe(200);
    expect(awarded(second)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect(
      (await readSharePiece(app, a.id, "week", weekRef()))?.shareCount,
    ).toBe(2);
  });

  // ─── (3), (4), (5), (7): lo que el servidor rechaza ───────────────────────

  it("(3) el lunes de la semana siguiente a la ofrecida da 400 aunque tenga sesiones", async () => {
    const current = weekAfterOfferedDays();
    const a = await adultWithSessions(current);
    const res = await post(a.token, {
      kind: "week",
      ref: Number(current[0].replaceAll("-", "")),
      event: "shared",
    });
    expect(res.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  it("(4) una semana de hace dos semanas da 400: las viejas no se acumulan", async () => {
    const olderMonday = addDays(offeredWeekDays()[0], -7);
    const a = await adultWithSessions([olderMonday, addDays(olderMonday, 1)]);
    const res = await post(a.token, {
      kind: "week",
      ref: Number(olderMonday.replaceAll("-", "")),
      event: "shared",
    });
    expect(res.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  it("(5) una sola sesión en la semana que se ofrece da 400", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 1));
    const res = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(res.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  it("(7) un ref que no es lunes y el mes 202613 dan 400", async () => {
    const a = await adultWithSessions(offeredWeekDays());
    const notMonday = weekRef() + 1;
    for (const payload of [
      { kind: "week", ref: notMonday },
      { kind: "week", ref: 1.5 },
      { kind: "week", ref: -weekRef() },
      { kind: "month", ref: 202613 },
      { kind: "month", ref: 202600 },
    ]) {
      const res = await post(a.token, { ...payload, event: "shared" });
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (6) el mes ───────────────────────────────────────────────────────────

  it("(6) cuatro sesiones en el último mes cerrado suman 2 y otro alumno con tres recibe 400", async () => {
    const days = lastClosedMonthDays();
    const enough = await adultWithSessions(days.slice(0, 4));
    const short = await adultWithSessions(days.slice(0, 3));

    const ok = await post(enough.token, {
      kind: "month",
      ref: monthRef(),
      event: "shared",
    });
    expect(ok.statusCode).toBe(200);
    expect(awarded(ok)).toBe(2);
    expect(await readShareLedger(app, enough.id)).toHaveLength(1);

    const no = await post(short.token, {
      kind: "month",
      ref: monthRef(),
      event: "shared",
    });
    expect(no.statusCode).toBe(400);
    expect(await countSharePieces(app, short.id)).toBe(0);
    expect(await readShareLedger(app, short.id)).toHaveLength(0);
  });

  // ─── (8) presented ────────────────────────────────────────────────────────

  it("(8) presented de la semana válida da 200 y no suma Aura", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const res = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "presented",
    });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(0);
    const row = await readSharePiece(app, a.id, "week", weekRef());
    expect(row?.firstPresentedAt).toBeInstanceOf(Date);
    expect(row?.firstSharedAt).toBeNull();
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (9) contexto ─────────────────────────────────────────────────────────

  it("(9) el contexto de la semana válida ofrece 2 y, ya compartida, no ofrece nada", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    const query = `?kind=week&ref=${weekRef()}`;
    const before = await context(a.token, query);
    expect(before.statusCode).toBe(200);
    const beforeBody = JSON.parse(before.body) as ContextBody;
    expect(beforeBody.eligible).toBe(true);
    expect(beforeBody.auraOffer).toBe(2);

    const shared = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(awarded(shared)).toBe(2);

    const after = await context(a.token, query);
    expect(after.statusCode).toBe(200);
    expect((JSON.parse(after.body) as ContextBody).auraOffer).toBeNull();
  });

  // ─── (10) menor y (11) fuera de la prueba ─────────────────────────────────

  it("(10) un menor con dos sesiones recibe 403 y no deja nada", async () => {
    const a = await adultWithSessions(offeredWeekDays().slice(0, 2));
    await makeMinor(app, a.id);
    const res = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(res.statusCode).toBe(403);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  it("(11) con compartir cerrado, un alumno con dos sesiones recibe 403 en semana y mes", async () => {
    const a = await adultWithSessions(lastClosedMonthDays().slice(0, 4));
    const restoreOpen = await closeShareAccess(app);
    try {
      for (const payload of [
        { kind: "week", ref: weekRef() },
        { kind: "month", ref: monthRef() },
      ]) {
        const res = await post(a.token, { ...payload, event: "shared" });
        expect(res.statusCode, payload.kind).toBe(403);
      }
      expect(await countSharePieces(app, a.id)).toBe(0);
      expect(await readShareLedger(app, a.id)).toHaveLength(0);
    } finally {
      await restoreOpen();
    }
  });

  // ─── (12) las sesiones de la semana siguiente no cuentan ──────────────────

  it("(12) las sesiones de la semana siguiente no cuentan para la semana que se ofrece", async () => {
    // Una sesión en la semana ofrecida y tres en la siguiente: para la ofrecida es 1.
    const a = await adultWithSessions([
      offeredWeekDays()[0],
      ...weekAfterOfferedDays(),
    ]);
    const res = await post(a.token, {
      kind: "week",
      ref: weekRef(),
      event: "shared",
    });
    expect(res.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });
});
