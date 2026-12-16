// Fase 227, plan 08 — el aviso de «Mi semana» y «Mi mes» en la cola de pop-ups
// (GET /api/communications/me/prompt?pieces=1) contra MySQL real, con los proveedores REALES.
//
// Casos:
//   (1)  Dos sesiones en la semana que se ofrece (desde su viernes): la tanda trae `week` con su ref, el título
//        «Tu semana está lista» y `hero.value` "2".
//   (2)  Una sola sesión en la semana: sin `week` (D-04).
//   (3)  Presentada la semana (evento `presented`): no vuelve a avisar.
//   (4)  Compartida desde Ágora sin haberse presentado: no avisa (supuesto 4).
//   (5)  Sesiones solo en la semana EN CURSO: sin `week`.
//   (6)  Mes: cuatro sesiones en el último mes cerrado: avisa si hoy es del 1 al 10
//        (`monthNoticeIsOpen`) y no avisa pasado el 10; con tres sesiones nunca avisa (D-04).
//   (7)  Una hazaña pendiente (podio) y dos sesiones en la semana: la hazaña va antes que la semana (D-06).
//   (8)  D-16: con la fecha de estreno de hazañas HOY, la semana cerrada anterior al estreno SÍ avisa.
//   (9)  Un menor con sesiones suficientes: sin `share_piece`.
//   (10) Con el acceso a compartir cerrado: sin `share_piece`.
//   (11) Aislamiento: las sesiones de otro alumno no hacen avisar a este.
//
// Fechas: ninguna semana ni mes se ubica con «hoy», «ayer» o «anteayer». Se usan SOLO
// `offeredWeekDays()`, `lastClosedMonthDays()` y `weekAfterOfferedDays()` de `_helpers.ts`, así que cada
// caso da igual cualquier día y hora. El caso del mes afirma SEGÚN `monthNoticeIsOpen(localToday())`:
// las dos ramas de la regla del día 10 las cubre el unit (`share-period-splash.test.ts`).
//
// Ninguna fila de `tenant_settings` queda cambiada: el acceso y la fecha de estreno se restauran al
// terminar. Los alumnos salen de `createTestMember` (sin ids fijos).
//
// NO se corre en local (necesita MySQL): corre en CI.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/period-splash.test.ts --hookTimeout=480000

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
import { closeShareAccess, openShareAccess } from "../fixtures/share-access";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { DEFAULT_TENANT_TIMEZONE } from "../../src/modules/shared/date-utils";
import { olimpoPeriodWindow } from "../../src/modules/aura/olimpo-period";
import {
  ACHIEVEMENTS_LAUNCH_SETTING_KEY,
  readAchievementsLaunchDate,
  setAchievementsLaunchDate,
} from "../../src/modules/share/achievement-launch";
import { podiumRefOf } from "../../src/modules/share/achievement-rules";
import {
  lastClosedMonthRef,
  offeredWeekRef,
  monthNoticeIsOpen,
} from "../../src/modules/share/period-rules";
import type { PieceKind, SplashPiece } from "../../src/modules/share/types";
import {
  SHARE_CTX,
  weekAfterOfferedDays,
  lastClosedMonthDays,
  offeredWeekDays,
  localToday,
  makeAdultWithDob,
  makeMinor,
  pauseSeededAvisos,
  restoreSeededAvisos,
  seedCompletedSessionDays,
} from "./_helpers";

const PROMPT = "/api/communications/me/prompt";
const EVENTS = "/api/members/share/events";

interface PromptBody {
  prompt: {
    kind: string;
    piece?: SplashPiece;
    pieces?: SplashPiece[];
  } | null;
}

describe("Fase 227: aviso de Mi semana y Mi mes", () => {
  let app: FastifyInstance;
  let branchId: number;
  let sedeTz: string;
  let addrSeq = 0;
  let memberSeq = 0;
  let restoreShareAccess: () => Promise<void>;
  let originalLaunch: string | null;

  beforeAll(async () => {
    app = await createTestApp();
    restoreShareAccess = await openShareAccess(app);
    originalLaunch = await readAchievementsLaunchDate(app.db, SHARE_CTX);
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

  beforeEach(async () => {
    await cleanAllTestData(app);
    await pauseSeededAvisos(app);
    await borrarEstreno();
  });

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  afterAll(async () => {
    await restoreSeededAvisos(app);
    await cleanAllTestData(app);
    await borrarEstreno();
    if (originalLaunch !== null) {
      await setAchievementsLaunchDate(app.db, SHARE_CTX, originalLaunch);
    }
    await restoreTemploFlags(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  async function borrarEstreno(): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, SHARE_CTX),
          eq(schema.tenantSettings.settingKey, ACHIEVEMENTS_LAUNCH_SETTING_KEY),
        ),
      );
  }

  function nextAddress(): string {
    addrSeq += 1;
    return `10.227.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Periodo",
      lastName: `Aviso${memberSeq}Y`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  async function getPrompt(
    token: string,
  ): Promise<{ status: number; body: PromptBody }> {
    const res = await app.inject({
      method: "GET",
      url: `${PROMPT}?pieces=1`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
    });
    return { status: res.statusCode, body: JSON.parse(res.body) as PromptBody };
  }

  async function presented(token: string, kind: PieceKind, ref: number) {
    return app.inject({
      method: "POST",
      url: EVENTS,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload: { kind, ref, event: "presented" },
    });
  }

  /** Lo que trae la tanda, como `tipo/ref`. */
  const tanda = (res: { body: PromptBody }): string[] =>
    (res.body.prompt?.pieces ?? []).map((p) => `${p.kind}/${p.ref}`);

  function pieceOf(
    res: { body: PromptBody },
    kind: PieceKind,
  ): SplashPiece | undefined {
    return res.body.prompt?.pieces?.find((p) => p.kind === kind);
  }

  async function seedDays(userId: number, dates: readonly string[]) {
    await seedCompletedSessionDays(app, SHARE_CTX, { userId, dates });
  }

  // ─── (1) a (5) la semana ──────────────────────────────────────────────────

  it("(1) con dos sesiones en la semana que se ofrece la tanda trae «Mi semana»", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 2));
    const weekRef = offeredWeekRef(localToday());

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("share_piece");
    const week = pieceOf(res, "week");
    expect(week?.ref).toBe(weekRef);
    expect(week?.title).toBe("Tu semana está lista");
    expect(week?.content.kicker).toBe("MI SEMANA");
    expect(week?.content.hero).toEqual({ value: "2", unit: "sesiones" });
    expect(week?.content.messageLead).toBe("Mirá mi semana en El Templo.");
    // `piece` es el primero de la tanda (contrato con las apps viejas).
    expect(res.body.prompt?.piece).toEqual(res.body.prompt?.pieces?.[0]);
  });

  it("(2) con una sola sesión en la semana no hay aviso (D-04)", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 1));

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(pieceOf(res, "week")).toBeUndefined();
  });

  it("(3) presentada la semana, no vuelve a avisar", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 3));
    const weekRef = offeredWeekRef(localToday());

    const first = await getPrompt(a.token);
    expect(pieceOf(first, "week")?.ref).toBe(weekRef);

    const ev = await presented(a.token, "week", weekRef);
    expect(ev.statusCode, ev.body).toBe(200);

    const second = await getPrompt(a.token);
    expect(second.status).toBe(200);
    expect(pieceOf(second, "week")).toBeUndefined();
  });

  it("(4) ya compartida desde Ágora, sin haberse presentado, no avisa (supuesto 4)", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 2));
    await app.db.insert(schema.sharePieces).values(
      tenantValues(SHARE_CTX, {
        userId: a.id,
        pieceKind: "week",
        pieceRef: offeredWeekRef(localToday()),
        firstSharedAt: new Date(),
        lastSharedAt: new Date(),
        shareCount: 1,
      }),
    );

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(pieceOf(res, "week")).toBeUndefined();
  });

  it("(5) con sesiones solo en la semana siguiente a la ofrecida (la en curso antes de su viernes) no hay aviso de semana", async () => {
    const a = await adult();
    await seedDays(a.id, weekAfterOfferedDays());

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    // Al principio de un mes esos días pueden caer en el mes cerrado: solo se afirma sobre la semana.
    expect(pieceOf(res, "week")).toBeUndefined();
  });

  // ─── (6) el mes ───────────────────────────────────────────────────────────

  it("(6) el mes avisa con cuatro sesiones del día 1 al 10 y no después; con tres nunca", async () => {
    const a = await adult();
    await seedDays(a.id, lastClosedMonthDays().slice(0, 4));
    const monthRef = lastClosedMonthRef(localToday());

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    const month = pieceOf(res, "month");
    if (monthNoticeIsOpen(localToday())) {
      expect(month?.ref).toBe(monthRef);
      expect(month?.title).toBe("Tu mes está listo");
      expect(month?.content.kicker).toBe("MI MES");
      expect(month?.content.hero).toEqual({ value: "4", unit: "sesiones" });
    } else {
      // Pasado el día 10 solo queda la semana: la regla la cubre el unit con «hoy» simulado.
      expect(month).toBeUndefined();
    }
  });

  it("(6b) con tres sesiones en el último mes cerrado no hay aviso de mes (D-04)", async () => {
    const a = await adult();
    await seedDays(a.id, lastClosedMonthDays().slice(0, 3));

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(pieceOf(res, "month")).toBeUndefined();
  });

  // ─── (7) la hazaña va antes ───────────────────────────────────────────────

  it("(7) con una hazaña pendiente y dos sesiones en la semana, la hazaña va antes que la semana (D-06)", async () => {
    const a = await adult();
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", true);
    // Podio guardado de la última semana cerrada del Olimpo; estreno el último día de esa semana
    // (el día del estreno es inclusivo): el podio es nuevo cualquier día en que corra el test.
    const window = olimpoPeriodWindow("week", sedeTz, new Date(), "pasada");
    await app.db.insert(schema.olimpoPodiums).values(
      tenantValues(SHARE_CTX, {
        userId: a.id,
        periodKind: "week",
        periodStart: window.start,
        branchId,
        podiumPlace: 1,
        aura: 120,
      }),
    );
    await setAchievementsLaunchDate(app.db, SHARE_CTX, window.end);
    const podiumRef = podiumRefOf("week", window.start);
    expect(podiumRef).not.toBeNull();
    await seedDays(a.id, offeredWeekDays().slice(0, 2));

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(tanda(res)).toEqual([
      `achievement/${podiumRef}`,
      `week/${offeredWeekRef(localToday())}`,
    ]);
    expect(res.body.prompt?.piece?.kind).toBe("achievement");
  });

  // ─── (8) D-16 ─────────────────────────────────────────────────────────────

  it("(8) con el estreno HOY la semana ofrecida, que empezó antes del estreno, SÍ avisa (D-16)", async () => {
    const a = await adult();
    await setAchievementsLaunchDate(app.db, SHARE_CTX, localToday());
    await seedDays(a.id, offeredWeekDays().slice(0, 2));

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(pieceOf(res, "week")?.ref).toBe(offeredWeekRef(localToday()));
  });

  // ─── (9) y (10) quién no ve nada ──────────────────────────────────────────

  it("(9) un menor con sesiones suficientes no recibe share_piece", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 3));
    await seedDays(a.id, lastClosedMonthDays().slice(0, 5));
    await makeMinor(app, a.id);

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).not.toBe("share_piece");
    expect(res.body.prompt).toBeNull();
  });

  it("(10) con el acceso a compartir cerrado no hay share_piece", async () => {
    const a = await adult();
    await seedDays(a.id, offeredWeekDays().slice(0, 2));

    const restore = await closeShareAccess(app);
    try {
      const res = await getPrompt(a.token);
      expect(res.status).toBe(200);
      expect(res.body.prompt?.kind).not.toBe("share_piece");
    } finally {
      await restore();
    }

    // Reabierto, el aviso vuelve.
    const open = await getPrompt(a.token);
    expect(pieceOf(open, "week")).toBeDefined();
  });

  // ─── (11) aislamiento entre alumnos ───────────────────────────────────────

  it("(11) las sesiones de otro alumno no hacen avisar a este", async () => {
    const mine = await adult();
    const other = await adult();
    await seedDays(other.id, offeredWeekDays().slice(0, 4));

    const mineRes = await getPrompt(mine.token);
    const otherRes = await getPrompt(other.token);

    expect(mineRes.status).toBe(200);
    expect(pieceOf(mineRes, "week")).toBeUndefined();
    expect(mineRes.body.prompt).toBeNull();
    expect(pieceOf(otherRes, "week")?.content.hero.value).toBe("4");
  });
});
