// Fase 226, plan 08 — el aviso de hazaña nueva en la cola de pop-ups
// (GET /api/communications/me/prompt?pieces=1) contra MySQL real.
//
// Casos:
//   (1)  Sin fecha de estreno guardada: el aviso no trae `achievement` y el GET no escribe la fecha.
//   (2)  Estreno ayer, 99 sesiones antes de ayer y la 100 hoy: trae `achievement` con ref 2000100.
//   (3)  Tras mandar `presented` de ese ref, la apertura siguiente no lo trae.
//   (4)  Todo ganado antes del estreno (110 sesiones antes de ayer, alta hace 25 meses): nada.
//   (5)  Estreno HOY y la 100.ª sesión hoy: nada (el día del estreno cuenta como ya ganado).
//   (6)  Podio guardado del último lunes cerrado + sesiones nuevas: trae el del podio; una vez
//        presentado, en la apertura siguiente sale el de sesiones (uno por apertura).
//   (7)  Podio de hace tres semanas y de hace dos meses, sin presentar: no avisa por ellos.
//   (8)  Menor con un escalón nuevo: nada (D-20).
//   (9)  Con el resumen del año pendiente trae `year`; después de presentar el año, trae la hazaña.
//   (10) Otro gimnasio no ve el aviso del primero (ni su estreno).
//   (11) Estreno ayer, la 100.ª sesión hoy y la hazaña ya COMPARTIDA desde «Mis hazañas»: no avisa.
//   (12) Sin `?pieces=1` (app vieja) nunca llega el aviso de hazaña.
//   (13) Fase 227 (D-16): un podio cuyo período terminó ANTES del estreno no avisa; con el estreno
//        el último día del período sí (los dos lados del borde).
//
// Fase 227 (plan 08): `adult()` deja ya presentadas la última semana y el último mes cerrados (como ya
// hacía con el año): con los proveedores reales de `week` y `month` los casos (1), (3), (4), (5) y
// (11), que afirman `prompt` null con sesiones de los últimos días, habrían dado una tanda con la
// semana (y el mes del día 1 al 10); los que afirman qué hazaña sale primero ((2), (6), (9), (10),
// (12)) habrían probado con otra tanda.
//
// Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` fijo: los alumnos salen de
// `createTestMember`. Las fechas se calculan desde «hoy» en la zona de la sede del fixture
// (`todayInTz`) y la fecha de estreno se FIJA en cada caso; nunca `toISOString()` contra columnas
// de día local.
//
// NO se corre en local (necesita MySQL): corre en CI.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/achievement-splash.test.ts --hookTimeout=480000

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
import { olimpoPeriodWindow } from "../../src/modules/aura/olimpo-period";
import {
  ACHIEVEMENTS_LAUNCH_SETTING_KEY,
  readAchievementsLaunchDate,
} from "../../src/modules/share/achievement-launch";
import {
  ACHIEVEMENT_FAMILY,
  achievementRef,
  podiumRefOf,
} from "../../src/modules/share/achievement-rules";
import {
  lastClosedMonthRef,
  lastClosedWeekRef,
} from "../../src/modules/share/period-rules";
import type { SplashPiece } from "../../src/modules/share/types";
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
  YEAR_FIRST_DATE,
  makeAdultWithDob,
  makeMinor,
  pauseSeededAvisos,
  restoreSeededAvisos,
  trainingDates,
} from "./_helpers";

const PROMPT = "/api/communications/me/prompt";
const EVENTS = "/api/members/share/events";
const YEAR_ENTRY = 20260;
const SESSIONS_100 = achievementRef(ACHIEVEMENT_FAMILY.sessions, 100);

interface PromptBody {
  prompt: {
    kind: string;
    piece?: SplashPiece;
  } | null;
}

describe("Fase 226: aviso de hazaña nueva", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let sedeTz: string;
  let addrSeq = 0;
  let memberSeq = 0;
  let dayIdSeq = 0;

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Fase 227: el grupo de prueba está cerrado por defecto
    restoreShareAccess = await openShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await pauseSeededAvisos(app);
    await borrarEstreno(SHARE_CTX);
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
    await restoreSeededAvisos(app);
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

  function nextAddress(): string {
    addrSeq += 1;
    return `10.226.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function getPrompt(
    token: string,
    query = "?pieces=1",
  ): Promise<{ status: number; body: PromptBody }> {
    const res = await app.inject({
      method: "GET",
      url: `${PROMPT}${query}`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
    });
    return { status: res.statusCode, body: JSON.parse(res.body) as PromptBody };
  }

  async function presented(token: string, kind: string, ref: number) {
    return app.inject({
      method: "POST",
      url: EVENTS,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload: { kind, ref, event: "presented" },
    });
  }

  /**
   * Un adulto de la sede. Por defecto con la entrada del resumen del año YA presentada: el aviso
   * del año gana a la hazaña (período más largo) y, con sesiones de los últimos meses, taparía lo
   * que estos casos quieren ver. El caso (9) pide `yearPending` para probar justo eso.
   *
   * Fase 227: también deja ya presentadas la última semana y el último mes cerrados. Estos casos
   * siembran sesiones diarias hasta ayer o anteayer, así que sin esto el proveedor real de `week` (y
   * el de `month`, del día 1 al 10) sumaría su aviso a la tanda y los casos que esperan `prompt`
   * null dejarían de dar null según el día. Con la semana y el mes ya vistos, la tanda es la misma
   * que antes de la 227 y los casos siguen mirando solo las hazañas.
   */
  async function adult(
    options: { yearPending?: boolean } = {},
  ): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Aviso",
      lastName: `Hazana${memberSeq}X`,
    });
    await makeAdultWithDob(app, member.id);
    const seen: Array<{ pieceKind: string; pieceRef: number }> = [
      // Fase 227: la semana y el mes cerrados ya vistos, para que estos casos sigan mirando solo las hazañas.
      { pieceKind: "week", pieceRef: lastClosedWeekRef(today()) },
      { pieceKind: "month", pieceRef: lastClosedMonthRef(today()) },
    ];
    if (options.yearPending !== true) {
      seen.push({ pieceKind: "year", pieceRef: YEAR_ENTRY });
    }
    await app.db.insert(schema.sharePieces).values(
      seen.map((piece) =>
        tenantValues(SHARE_CTX, {
          userId: member.id,
          ...piece,
          firstPresentedAt: new Date(),
        }),
      ),
    );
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

  /** Una fila de `completed_sessions` por fecha. */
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
            dayId: `aviso-hazana-${(dayIdSeq += 1)}`,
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

  /** 99 sesiones hasta anteayer y la 100.ª hoy: la 100 cae DESPUÉS de un estreno de ayer. */
  function hundredthToday(): string[] {
    return [...datesEndingBack(99, 2), today()];
  }

  /** Fija (o borra, con null) la fecha de estreno de las hazañas. */
  async function setLaunch(
    date: string | null,
    ctx: typeof SHARE_CTX = SHARE_CTX,
  ): Promise<void> {
    if (date === null) {
      await borrarEstreno(ctx);
      return;
    }
    await app.db
      .insert(schema.tenantSettings)
      .values(
        tenantValues(ctx, {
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

  /** Lo que ofrece la cola: `kind` y `ref` de la pieza, o null si no hay pieza. */
  function offered(body: PromptBody): { kind: string; ref: number } | null {
    const piece = body.prompt?.piece;
    return piece === undefined ? null : { kind: piece.kind, ref: piece.ref };
  }

  // ─── (1) sin fecha de estreno ──────────────────────────────────────────────

  it("(1) sin fecha de estreno no hay aviso de hazaña y el GET no escribe la fecha", async () => {
    const a = await adult();
    await seedSessions(a.id, hundredthToday());

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(offered(res.body)).toBeNull();
    expect(res.body.prompt).toBeNull();
    // Abrir la app no crea la fecha: solo la escribe el cierre de podios.
    expect(await readAchievementsLaunchDate(app.db, SHARE_CTX)).toBeNull();
  });

  // ─── (2) la sesión 100 después del estreno ─────────────────────────────────

  it("(2) con estreno ayer y la sesión 100 hoy, la apertura ofrece la hazaña de 100 sesiones", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedSessions(a.id, hundredthToday());

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("share_piece");
    expect(offered(res.body)).toEqual({
      kind: "achievement",
      ref: SESSIONS_100,
    });
    expect(SESSIONS_100).toBe(2000100);
  });

  // ─── (3) presentada no vuelve ──────────────────────────────────────────────

  it("(3) después de presentarla, la hazaña no vuelve en la apertura siguiente", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedSessions(a.id, hundredthToday());

    const first = await getPrompt(a.token);
    expect(offered(first.body)?.ref).toBe(SESSIONS_100);

    const ev = await presented(a.token, "achievement", SESSIONS_100);
    expect(ev.statusCode, ev.body).toBe(200);

    const second = await getPrompt(a.token);
    expect(second.status).toBe(200);
    expect(second.body.prompt).toBeNull();
  });

  // ─── (4) todo ganado antes del estreno ─────────────────────────────────────

  it("(4) lo ganado antes del estreno no avisa: 110 sesiones y 25 meses de antigüedad", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await setCreatedOn(a.id, addMonths(today(), -25));
    await seedSessions(a.id, datesEndingBack(110, 2));

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (5) el día del estreno cuenta como ya ganado ──────────────────────────

  it("(5) con el estreno HOY y la sesión 100 hoy no hay aviso: el día del estreno ya cuenta como ganado", async () => {
    const a = await adult();
    await setLaunch(today());
    await seedSessions(a.id, [...datesEndingBack(99, 1), today()]);

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (6) podio primero, y uno por apertura ─────────────────────────────────

  it("(6) con un podio nuevo y sesiones nuevas ofrece el podio; presentado, en la apertura siguiente sale el de sesiones", async () => {
    const a = await adult();
    // Fase 227 (D-16): estreno el domingo pasado: la 100.ª (hoy) es posterior y el podio termina
    // ese día, así que los dos son nuevos y sale primero el podio.
    await setLaunch(lastClosedEnd("week"));
    await seedSessions(a.id, hundredthToday());
    const weekStart = lastClosed("week");
    await seedPodium(a.id, "week", weekStart, 1);
    const podiumRef = podiumRefOf("week", weekStart);
    expect(podiumRef).not.toBeNull();

    const first = await getPrompt(a.token);
    expect(offered(first.body)).toEqual({
      kind: "achievement",
      ref: podiumRef,
    });

    // Una sola por apertura: sin presentar nada, la segunda apertura repite la misma.
    const repeat = await getPrompt(a.token);
    expect(offered(repeat.body)).toEqual(offered(first.body));

    const ev = await presented(a.token, "achievement", podiumRef ?? -1);
    expect(ev.statusCode, ev.body).toBe(200);

    const second = await getPrompt(a.token);
    expect(offered(second.body)).toEqual({
      kind: "achievement",
      ref: SESSIONS_100,
    });
  });

  // ─── (7) un podio viejo no avisa ───────────────────────────────────────────

  it("(7) un podio de hace tres semanas y otro de hace dos meses, sin presentar, no avisan", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedPodium(a.id, "week", addDays(lastClosed("week"), -14), 1);
    await seedPodium(a.id, "month", addMonths(lastClosed("month"), -1), 2);

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (8) menores ───────────────────────────────────────────────────────────

  it("(8) un menor con un escalón nuevo y un podio nuevo no recibe el aviso (D-20)", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedSessions(a.id, hundredthToday());
    await seedPodium(a.id, "week", lastClosed("week"), 1);
    await makeMinor(app, a.id);

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (9) el año va primero y la hazaña no se pierde ────────────────────────

  it("(9) con el resumen del año pendiente sale primero el año; presentado, sale la hazaña", async () => {
    const a = await adult({ yearPending: true });
    // Fase 227 (D-16): las 10 sesiones son de febrero (anteriores) y el podio termina el día del
    // estreno, así que el podio es nuevo.
    await setLaunch(lastClosedEnd("week"));
    // 10 sesiones de 2026 (el piso del resumen del año), todas antes del estreno.
    await seedSessions(a.id, trainingDates(10, YEAR_FIRST_DATE));
    // Una hazaña nueva: el podio del último lunes cerrado.
    const weekStart = lastClosed("week");
    await seedPodium(a.id, "week", weekStart, 3);
    const podiumRef = podiumRefOf("week", weekStart);

    const first = await getPrompt(a.token);
    expect(offered(first.body)).toEqual({ kind: "year", ref: YEAR_ENTRY });

    const ev = await presented(a.token, "year", YEAR_ENTRY);
    expect(ev.statusCode, ev.body).toBe(200);

    const second = await getPrompt(a.token);
    expect(offered(second.body)).toEqual({
      kind: "achievement",
      ref: podiumRef,
    });
  });

  // ─── (10) aislamiento entre gimnasios ──────────────────────────────────────

  it("(10) el estreno y las hazañas de un gimnasio no avisan en el otro", async () => {
    const mine = await adult();
    const [socio] = gym2.socios;
    await setLaunch(addDays(today(), -1));
    await seedSessions(mine.id, hundredthToday());
    // El socio del otro gimnasio tiene la misma racha, pero su gimnasio no tiene estreno.
    await seedSessions(socio.id, hundredthToday(), {
      tenantId: TENANT_DOS,
      branch: gym2.branchId,
    });

    const mineRes = await getPrompt(mine.token);
    const theirRes = await getPrompt(socio.token);

    expect(offered(mineRes.body)).toEqual({
      kind: "achievement",
      ref: SESSIONS_100,
    });
    expect(theirRes.status).toBe(200);
    expect(theirRes.body.prompt?.piece?.kind).not.toBe("achievement");
    expect(
      await readAchievementsLaunchDate(app.db, { tenantId: TENANT_DOS }),
    ).toBeNull();
  });

  // ─── (11) ya compartida: no avisa ──────────────────────────────────────────

  it("(11) una hazaña que el alumno ya compartió desde «Mis hazañas» no se le ofrece como aviso", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedSessions(a.id, hundredthToday());
    await app.db.insert(schema.sharePieces).values(
      tenantValues(SHARE_CTX, {
        userId: a.id,
        pieceKind: "achievement",
        pieceRef: SESSIONS_100,
        firstSharedAt: new Date(),
        lastSharedAt: new Date(),
        shareCount: 1,
      }),
    );

    const res = await getPrompt(a.token);

    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (12) app vieja ────────────────────────────────────────────────────────

  it("(12) sin ?pieces=1 (app vieja) nunca llega el aviso de hazaña", async () => {
    const a = await adult();
    await setLaunch(addDays(today(), -1));
    await seedSessions(a.id, hundredthToday());

    const con = await getPrompt(a.token, "?pieces=1");
    const sin = await getPrompt(a.token, "");

    expect(offered(con.body)?.ref).toBe(SESSIONS_100);
    expect(sin.status).toBe(200);
    expect(sin.body.prompt).toBeNull();
  });

  // ─── (13) un podio anterior al estreno no avisa (D-16) ─────────────────────

  it("(13) un podio que terminó antes del estreno no avisa; con el estreno el último día del período sí (D-16)", async () => {
    const a = await adult();
    const weekStart = lastClosed("week");
    await seedPodium(a.id, "week", weekStart, 1);
    const podiumRef = podiumRefOf("week", weekStart);
    expect(podiumRef).not.toBeNull();

    // Estreno hoy: el período terminó antes (como mucho ayer), lo ganado antes de abrir no avisa.
    await setLaunch(today());
    const before = await getPrompt(a.token);
    expect(before.status).toBe(200);
    expect(before.body.prompt).toBeNull();

    // Estreno el último día del período: borde inclusivo, el podio avisa.
    await setLaunch(lastClosedEnd("week"));
    const sameDay = await getPrompt(a.token);
    expect(offered(sameDay.body)).toEqual({
      kind: "achievement",
      ref: podiumRef,
    });
  });
});
