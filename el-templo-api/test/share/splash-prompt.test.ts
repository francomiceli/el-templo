// Fase 223, plan 07 — la pieza lista para compartir en la cola de pop-ups
// (GET /api/communications/me/prompt?pieces=1) contra MySQL real.
//
// Los casos 1 a 13 ponen proveedores de prueba (`week` y `month`) y los restauran en el `afterEach`.
// Desde la fase 225 el proveedor REAL de `year` está registrado siempre (lo carga `prompt-service`):
// con alumnos sin sesiones de 2026 devuelve null y no cambia esos casos. Desde la 227 (plan 08)
// también están registrados los REALES de `week` y `month`: por eso los de prueba se ponen con
// `replaceSplashProviderForTests` (registrar otro lanzaría «ya registrado») y, con alumnos sin
// sesiones en la última semana ni el último mes cerrados, los reales devuelven null.
//
// Casos:
//   (1)  Sin proveedores y con `?pieces=1`: la misma respuesta que sin el parámetro.
//   (2)  Proveedor de `week` y `?pieces=1`: `share_piece` con la pieza completa (el schema no borra nada).
//   (3)  El mismo alumno sin `?pieces=1`: nunca recibe `share_piece` (app vieja).
//   (4)  Tras el evento `presented`: la pieza no vuelve a salir.
//   (5)  `week` y `month` a la vez: sale `month`; presentada esa, en el pedido siguiente sale `week`.
//   (6)  Plan por vencer + pieza lista: gana el vencimiento del plan.
//   (7)  Aviso vigente del staff + pieza lista: gana la pieza (y sin `pieces` gana el aviso).
//   (8)  Menor: no recibe la pieza y los proveedores ni se corren.
//   (9)  Un proveedor que lanza: 200 y la cola sigue con lo que tocaba.
//   (10) `?pieces=2` y `?pieces=true`: 400, nunca `share_piece`.
//   (11) Una pieza que no se llegó a presentar (ganó otro aviso) sigue esperando.
//   (12) Staff (coach) con `?pieces=1`: nunca recibe la pieza.
//   (13) Otra pieza distinta del mismo tipo sí se ofrece después de presentar la primera.
//   (14) Fase 225: adulto con 10 sesiones de 2026 recibe `share_piece` year/20260 (proveedor REAL, el
//        que registra `share/year-splash.ts` al cargar la app: ya no hay un registro vacío).
//   (15) Fase 225: tras el evento `presented` de year/20260 el aviso no vuelve a salir.
//   (16) Fase 225: con 9 sesiones no recibe el aviso.
//   (17) Fase 225: un menor con 10 sesiones tampoco.
//   (18) Fase 227: la tanda: hazañas, mes y semana juntos y en ese orden (`pieces`); `piece` es
//        `pieces[0]`. La hazaña de mentira se pone con `replaceSplashProviderForTests` (el
//        proveedor REAL de `achievement` ya está registrado).
//   (19) Fase 227: con el año pendiente la tanda es SOLO el año; presentado el año, vuelve el resto.
//   (20) Fase 227: un aviso presentado de la tanda no vuelve a entrar; los demás siguen.
//   (21) Fase 227: con el acceso a compartir cerrado no hay `share_piece` ni tanda.
//   (22) Fase 227: sin tope: seis hazañas más mes y semana entran las ocho.
//
// Los casos 2 a 13 también afirman el contrato nuevo: `prompt.pieces[0]` es igual a `prompt.piece`.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/splash-prompt.test.ts --hookTimeout=480000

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
import { createPlan } from "../subscriptions/_helpers";
import { closeShareAccess, openShareAccess } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  replaceSplashProviderForTests,
  type SplashProvider,
} from "../../src/modules/share/splash-providers";
import type { PieceKind, SplashPiece } from "../../src/modules/share/types";
import {
  SHARE_CTX,
  localToday,
  makeAdultWithDob,
  pauseSeededAvisos,
  restoreSeededAvisos,
  makeMinor,
  readSharePiece,
  registerFakeMonthOwnedBy,
  registerFakeWeek,
} from "./_helpers";

const PROMPT = "/api/communications/me/prompt";
const EVENTS = "/api/members/share/events";
const YEAR_ENTRY = 20260;
const YEAR_FIRST_DAY = "2026-02-01";

interface PromptBody {
  prompt: {
    kind: string;
    aviso?: { id: number; title: string };
    daysRemaining?: number;
    piece?: SplashPiece;
    pieces?: SplashPiece[];
  } | null;
}

/** Una pieza completa de prueba. */
function samplePiece(kind: PieceKind, ref: number): SplashPiece {
  return {
    kind,
    ref,
    title: `Título ${kind}`,
    subtitle: `Subtítulo ${kind}`,
    content: {
      kicker: "Tu período",
      hero: { value: "12", unit: "sesiones" },
      exercises: [
        { family: "pullUps", unit: "reps", atLeast: 15 },
        { family: "plank", unit: "minutes", atLeast: 1 },
      ],
      messageLead: "Mirá lo que entrené",
    },
  };
}

describe("Compartir: la pieza lista en la cola de pop-ups (HTTP)", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let addrSeq = 0;
  let memberSeq = 0;
  const cleanups: Array<() => void> = [];
  const avisoIds: number[] = [];

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Fase 227: el grupo de prueba está cerrado por defecto
    restoreShareAccess = await openShareAccess(app);
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await pauseSeededAvisos(app);
  });

  // Los proveedores y los tipos falsos se quitan siempre: son de módulo y se comparten con los
  // demás archivos del mismo worker.
  afterEach(async () => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop();
      if (cleanup) cleanup();
    }
    while (avisoIds.length > 0) {
      const id = avisoIds.pop();
      if (id === undefined) continue;
      await app.db
        .delete(schema.avisos)
        .where(
          and(tenantWhere(schema.avisos, SHARE_CTX), eq(schema.avisos.id, id)),
        );
    }
  });

  afterAll(async () => {
    await restoreSeededAvisos(app);
    await cleanAllTestData(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId: 1,
      firstName: "Aviso",
      lastName: `Pieza${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  async function getPrompt(
    token: string,
    query = "",
  ): Promise<{ status: number; body: PromptBody }> {
    addrSeq += 1;
    const res = await app.inject({
      method: "GET",
      url: `${PROMPT}${query}`,
      remoteAddress: `10.226.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
    });
    return { status: res.statusCode, body: JSON.parse(res.body) as PromptBody };
  }

  async function presented(token: string, kind: PieceKind, ref: number) {
    addrSeq += 1;
    return app.inject({
      method: "POST",
      url: EVENTS,
      remoteAddress: `10.226.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { kind, ref, event: "presented" },
    });
  }

  /** Reemplaza el proveedor REAL de `kind` por uno de mentira y lo restaura al terminar el caso. */
  function replaceProvider(kind: PieceKind, provider: SplashProvider): void {
    cleanups.push(replaceSplashProviderForTests(kind, provider));
  }

  /** Pone un proveedor de prueba en lugar del real y se asegura de restaurarlo (fase 227). */
  function provide(kind: PieceKind, provider: SplashProvider): void {
    replaceProvider(kind, provider);
  }

  function provideFixed(kind: PieceKind, ref: number): void {
    provide(kind, async () => samplePiece(kind, ref));
  }

  function fakeWeek(): number {
    const fake = registerFakeWeek();
    cleanups.push(fake.unregister);
    return fake.ref;
  }

  function fakeMonth(ownerId: number): number {
    const fake = registerFakeMonthOwnedBy(ownerId);
    cleanups.push(fake.unregister);
    return fake.ref;
  }

  /** Un aviso vigente del staff (pop-up, sin alcance, cada apertura). */
  async function staffAviso(title: string): Promise<number> {
    const [result] = await app.db.insert(schema.avisos).values(
      tenantValues(SHARE_CTX, {
        kind: "custom" as const,
        code: null,
        placement: "popup" as const,
        title,
        body: `Cuerpo de ${title}`,
        buttonText: "Ver",
        destinationType: "app_section" as const,
        destinationSection: "mi_templo",
        whatsappText: null,
        frequencyType: "every_open" as const,
        frequencyDays: null,
        status: "active" as const,
        startsOn: null,
        endsOn: null,
        scopeBranchIds: null,
        scopeCountries: null,
        scopeSegments: null,
        sortOrder: 0,
      }),
    );
    const id = Number(result.insertId);
    avisoIds.push(id);
    return id;
  }

  /** Cobertura activa que vence en dos días: dispara el aviso de vencimiento del plan. */
  async function expiringPlan(userId: number): Promise<void> {
    const plan = await createPlan(app, adminToken);
    const today = localToday();
    await app.db.insert(schema.subscriptions).values({
      userId,
      planId: plan.id,
      branchId: 1,
      status: "active",
      startDate: addDays(today, -10),
      endDate: addDays(today, 2),
      pricePaid: 15000,
      priceTypeApplied: "regular",
    });
  }

  let dayIdSeq = 0;

  /** `count` sesiones de 2026 en fechas distintas (una cada dos días). */
  async function seedYearSessions(
    userId: number,
    count: number,
  ): Promise<void> {
    const at = new Date("2026-02-01T15:00:00Z");
    await app.db.insert(schema.completedSessions).values(
      Array.from({ length: count }, (_, i) =>
        tenantValues(SHARE_CTX, {
          userId,
          branchId: 1,
          dayId: `year-splash-${(dayIdSeq += 1)}`,
          sessionLevel: "sigma" as const,
          date: addDays(YEAR_FIRST_DAY, i * 2),
          startedAt: at,
          completedAt: at,
          blocksCompleted: ["NUCLEUS"],
          goalPlanType: "presencial",
        }),
      ),
    );
  }

  // ─── (1) sin proveedores ──────────────────────────────────────────────────

  it("(1) sin piezas listas, ?pieces=1 da la misma respuesta que sin el parámetro", async () => {
    const a = await adult();
    const sin = await getPrompt(a.token);
    const con = await getPrompt(a.token, "?pieces=1");
    expect(sin.status).toBe(200);
    expect(con.status).toBe(200);
    expect(sin.body.prompt).toBeNull();
    expect(con.body).toEqual(sin.body);
  });

  // ─── (2) la pieza completa ────────────────────────────────────────────────

  it("(2) con un proveedor y ?pieces=1 llega share_piece con la pieza completa", async () => {
    const a = await adult();
    const ref = fakeWeek();
    provideFixed("week", ref);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("share_piece");
    expect(res.body.prompt?.aviso).toBeUndefined();
    expect(res.body.prompt?.piece).toEqual(samplePiece("week", ref));
    expect(res.body.prompt?.pieces).toEqual([samplePiece("week", ref)]);
    expect(res.body.prompt?.pieces?.[0]).toEqual(res.body.prompt?.piece);
  });

  // ─── (3) app vieja ────────────────────────────────────────────────────────

  it("(3) sin ?pieces=1 nunca recibe share_piece", async () => {
    const a = await adult();
    provideFixed("week", fakeWeek());

    const res = await getPrompt(a.token);
    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (4) una vez por pieza ────────────────────────────────────────────────

  it("(4) tras el evento presented la pieza no vuelve a salir", async () => {
    const a = await adult();
    const ref = fakeWeek();
    provideFixed("week", ref);

    const first = await getPrompt(a.token, "?pieces=1");
    expect(first.body.prompt?.kind).toBe("share_piece");

    const ev = await presented(a.token, "week", ref);
    expect(ev.statusCode).toBe(200);

    const second = await getPrompt(a.token, "?pieces=1");
    expect(second.status).toBe(200);
    expect(second.body.prompt).toBeNull();
  });

  // ─── (5) gana el período más largo ────────────────────────────────────────

  it("(5) con semana y mes salen juntos (el mes primero), y presentado el mes queda la semana", async () => {
    const a = await adult();
    const weekRef = fakeWeek();
    const monthRef = fakeMonth(a.id);
    provideFixed("week", weekRef);
    provideFixed("month", monthRef);

    const first = await getPrompt(a.token, "?pieces=1");
    expect(first.body.prompt?.piece?.kind).toBe("month");
    expect(first.body.prompt?.piece?.ref).toBe(monthRef);
    // Fase 227: salen las dos juntas, el mes primero; `piece` es `pieces[0]`.
    expect(first.body.prompt?.pieces?.map((p) => p.kind)).toEqual([
      "month",
      "week",
    ]);
    expect(first.body.prompt?.pieces?.[0]).toEqual(first.body.prompt?.piece);

    expect((await presented(a.token, "month", monthRef)).statusCode).toBe(200);

    const second = await getPrompt(a.token, "?pieces=1");
    expect(second.body.prompt?.piece?.kind).toBe("week");
    expect(second.body.prompt?.piece?.ref).toBe(weekRef);
    expect(second.body.prompt?.pieces?.map((p) => p.ref)).toEqual([weekRef]);

    expect((await presented(a.token, "week", weekRef)).statusCode).toBe(200);

    const third = await getPrompt(a.token, "?pieces=1");
    expect(third.body.prompt).toBeNull();
  });

  // ─── (6) el vencimiento del plan va primero ───────────────────────────────

  it("(6) con el plan por vencer gana plan_expiry y la pieza espera", async () => {
    const a = await adult();
    await expiringPlan(a.id);
    const ref = fakeWeek();
    provideFixed("week", ref);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.body.prompt?.kind).toBe("plan_expiry");

    // La pieza no se marcó como presentada: no se pierde.
    const row = await readSharePiece(app, a.id, "week", ref);
    expect(row?.firstPresentedAt ?? null).toBeNull();
  });

  // ─── (7) la pieza va antes que los avisos del staff ───────────────────────

  it("(7) con un aviso del staff y una pieza lista gana la pieza; sin pieces gana el aviso", async () => {
    const a = await adult();
    const avisoId = await staffAviso("Aviso del staff 223-07");
    provideFixed("week", fakeWeek());

    const con = await getPrompt(a.token, "?pieces=1");
    expect(con.body.prompt?.kind).toBe("share_piece");
    expect(con.body.prompt?.pieces?.[0]).toEqual(con.body.prompt?.piece);

    const sin = await getPrompt(a.token);
    expect(sin.body.prompt?.kind).toBe("aviso");
    expect(sin.body.prompt?.aviso?.id).toBe(avisoId);
  });

  // ─── (8) menores ──────────────────────────────────────────────────────────

  it("(8) un menor no recibe la pieza y los proveedores ni se corren", async () => {
    const a = await adult();
    await makeMinor(app, a.id);
    let calls = 0;
    provide("week", async () => {
      calls += 1;
      return samplePiece("week", anyRef());
    });

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
    expect(calls).toBe(0);
  });

  // ─── (9) un proveedor que falla ───────────────────────────────────────────

  it("(9) un proveedor que lanza no tumba la cola: 200 y sigue con lo que tocaba", async () => {
    const a = await adult();
    const avisoId = await staffAviso("Aviso tras el fallo 223-07");
    provide("week", async () => {
      throw new Error("proveedor roto");
    });

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("aviso");
    expect(res.body.prompt?.aviso?.id).toBe(avisoId);
  });

  it("(9b) si falla uno pero otro tiene pieza, sale la del que anda", async () => {
    const a = await adult();
    const monthRef = fakeMonth(a.id);
    provide("week", async () => {
      throw new Error("proveedor roto");
    });
    provideFixed("month", monthRef);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.piece?.kind).toBe("month");
    expect(res.body.prompt?.pieces?.map((p) => p.kind)).toEqual(["month"]);
  });

  // ─── (10) valores raros del parámetro ─────────────────────────────────────

  it("(10) ?pieces=2 y ?pieces=true dan 400 y nunca share_piece", async () => {
    const a = await adult();
    provideFixed("week", fakeWeek());

    for (const query of ["?pieces=2", "?pieces=true"]) {
      const res = await getPrompt(a.token, query);
      expect(res.status, query).toBe(400);
      expect(res.body.prompt?.kind).not.toBe("share_piece");
    }
  });

  // ─── (11) lo que no se presentó espera ────────────────────────────────────

  it("(11) una pieza que no se presentó sigue ofreciéndose en la próxima apertura", async () => {
    const a = await adult();
    provideFixed("week", fakeWeek());

    const first = await getPrompt(a.token, "?pieces=1");
    const again = await getPrompt(a.token, "?pieces=1");
    expect(first.body.prompt?.kind).toBe("share_piece");
    expect(again.body.prompt?.kind).toBe("share_piece");
  });

  // ─── (12) staff ───────────────────────────────────────────────────────────

  it("(12) un coach con ?pieces=1 nunca recibe la pieza", async () => {
    await createStaffUser(app, {
      email: "coach-223-07@test.com",
      password: "coachpass123",
      firstName: "Coach",
      lastName: "Pieza",
      role: "coach",
      branchId: 1,
    });
    const token = await getAuthToken(
      app,
      "coach-223-07@test.com",
      "coachpass123",
    );
    let calls = 0;
    provide("week", async () => {
      calls += 1;
      return samplePiece("week", anyRef());
    });

    const res = await getPrompt(token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).not.toBe("share_piece");
    expect(calls).toBe(0);
  });

  // ─── (13) otra pieza distinta ─────────────────────────────────────────────

  it("(13) presentada una pieza, otra distinta del mismo tipo sí se ofrece", async () => {
    const a = await adult();
    const ref = fakeWeek();
    // La semana pasada: otra pieza del mismo tipo. El validador falso solo acepta la actual,
    // así que se la marca presentada directo en la base.
    const previous = Number(
      addDays(
        String(ref).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3"),
        -7,
      ).replaceAll("-", ""),
    );
    await app.db.insert(schema.sharePieces).values(
      tenantValues(SHARE_CTX, {
        userId: a.id,
        pieceKind: "week",
        pieceRef: previous,
        firstPresentedAt: new Date(),
      }),
    );
    let offered = previous;
    provide("week", async () => samplePiece("week", offered));

    const none = await getPrompt(a.token, "?pieces=1");
    expect(none.body.prompt).toBeNull();

    offered = ref;
    const next = await getPrompt(a.token, "?pieces=1");
    expect(next.body.prompt?.piece?.ref).toBe(ref);
    expect(next.body.prompt?.pieces?.[0]?.ref).toBe(ref);
  });

  // ─── (14) a (17) el aviso del resumen del año (fase 225) ──────────────────

  it("(14) un adulto con 10 sesiones de 2026 recibe el aviso year/20260", async () => {
    const a = await adult();
    await seedYearSessions(a.id, 10);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("share_piece");
    expect(res.body.prompt?.piece?.kind).toBe("year");
    expect(res.body.prompt?.piece?.ref).toBe(YEAR_ENTRY);
    expect(res.body.prompt?.pieces?.map((p) => `${p.kind}/${p.ref}`)).toEqual([
      `year/${YEAR_ENTRY}`,
    ]);

    // Sin ?pieces=1 (app vieja) no se ofrece.
    const sin = await getPrompt(a.token);
    expect(sin.body.prompt).toBeNull();
  });

  it("(15) tras presentarlo, el aviso del año no vuelve a salir", async () => {
    const a = await adult();
    await seedYearSessions(a.id, 10);

    const first = await getPrompt(a.token, "?pieces=1");
    expect(first.body.prompt?.piece?.ref).toBe(YEAR_ENTRY);

    const ev = await presented(a.token, "year", YEAR_ENTRY);
    expect(ev.statusCode).toBe(200);

    const second = await getPrompt(a.token, "?pieces=1");
    expect(second.status).toBe(200);
    expect(second.body.prompt).toBeNull();
  });

  it("(16) con 9 sesiones no recibe el aviso del año", async () => {
    const a = await adult();
    await seedYearSessions(a.id, 9);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  it("(17) un menor con 10 sesiones no recibe el aviso del año", async () => {
    const a = await adult();
    await seedYearSessions(a.id, 10);
    await makeMinor(app, a.id);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt).toBeNull();
  });

  // ─── (18) a (22) la tanda de avisos (fase 227) ────────────────────────────

  /** Hazañas de mentira con los refs dados: reemplazan al proveedor real de `achievement`. */
  function fakeAchievements(refs: number[]): void {
    replaceProvider("achievement", async () =>
      refs.map((ref) => samplePiece("achievement", ref)),
    );
  }

  const tanda = (res: { body: PromptBody }): string[] =>
    (res.body.prompt?.pieces ?? []).map((p) => `${p.kind}/${p.ref}`);

  it("(18) hazañas, mes y semana llegan juntos y en ese orden; `piece` es el primero", async () => {
    const a = await adult();
    const weekRef = fakeWeek();
    const monthRef = fakeMonth(a.id);
    provideFixed("week", weekRef);
    provideFixed("month", monthRef);
    fakeAchievements([101, 102]);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(res.status).toBe(200);
    expect(res.body.prompt?.kind).toBe("share_piece");
    expect(tanda(res)).toEqual([
      "achievement/101",
      "achievement/102",
      `month/${monthRef}`,
      `week/${weekRef}`,
    ]);
    expect(res.body.prompt?.piece).toEqual(res.body.prompt?.pieces?.[0]);
    expect(res.body.prompt?.piece?.kind).toBe("achievement");

    // Una app vieja (sin pieces=1) no recibe nada de esto.
    expect((await getPrompt(a.token)).body.prompt).toBeNull();
  });

  it("(19) con el año pendiente la tanda es solo el año; presentado, vuelve el resto", async () => {
    const a = await adult();
    await seedYearSessions(a.id, 10);
    const weekRef = fakeWeek();
    const monthRef = fakeMonth(a.id);
    provideFixed("week", weekRef);
    provideFixed("month", monthRef);
    fakeAchievements([101]);

    const first = await getPrompt(a.token, "?pieces=1");
    expect(tanda(first)).toEqual([`year/${YEAR_ENTRY}`]);
    expect(first.body.prompt?.piece?.ref).toBe(YEAR_ENTRY);

    expect((await presented(a.token, "year", YEAR_ENTRY)).statusCode).toBe(200);

    const second = await getPrompt(a.token, "?pieces=1");
    expect(tanda(second)).toEqual([
      "achievement/101",
      `month/${monthRef}`,
      `week/${weekRef}`,
    ]);
  });

  it("(20) un aviso ya presentado no vuelve a entrar en la tanda y los demás siguen", async () => {
    const a = await adult();
    const weekRef = fakeWeek();
    const monthRef = fakeMonth(a.id);
    provideFixed("week", weekRef);
    provideFixed("month", monthRef);
    fakeAchievements([101]);

    expect(tanda(await getPrompt(a.token, "?pieces=1"))).toEqual([
      "achievement/101",
      `month/${monthRef}`,
      `week/${weekRef}`,
    ]);

    expect((await presented(a.token, "month", monthRef)).statusCode).toBe(200);

    const after = await getPrompt(a.token, "?pieces=1");
    expect(tanda(after)).toEqual(["achievement/101", `week/${weekRef}`]);
    expect(after.body.prompt?.piece?.kind).toBe("achievement");
  });

  it("(21) con el acceso a compartir cerrado no hay share_piece ni tanda", async () => {
    const a = await adult();
    provideFixed("week", fakeWeek());
    fakeAchievements([101]);

    const restore = await closeShareAccess(app);
    try {
      const res = await getPrompt(a.token, "?pieces=1");
      expect(res.status).toBe(200);
      expect(res.body.prompt).toBeNull();
    } finally {
      await restore();
    }

    // Reabierto, la misma tanda vuelve.
    const open = await getPrompt(a.token, "?pieces=1");
    expect(open.body.prompt?.kind).toBe("share_piece");
  });

  it("(22) sin tope: seis hazañas más mes y semana entran las ocho", async () => {
    const a = await adult();
    const weekRef = fakeWeek();
    const monthRef = fakeMonth(a.id);
    provideFixed("week", weekRef);
    provideFixed("month", monthRef);
    fakeAchievements([1, 2, 3, 4, 5, 6]);

    const res = await getPrompt(a.token, "?pieces=1");
    expect(tanda(res)).toEqual([
      "achievement/1",
      "achievement/2",
      "achievement/3",
      "achievement/4",
      "achievement/5",
      "achievement/6",
      `month/${monthRef}`,
      `week/${weekRef}`,
    ]);
  });
});

/** Un ref cualquiera para los proveedores que no deberían correr. */
function anyRef(): number {
  return Number(localToday().replaceAll("-", ""));
}
