// Fase 227, plan 02b — los cortes del grupo de prueba de compartir contra MySQL real.
//
// El plan 02 puso los cortes en el servidor (`resolveSharingViewer`, `/achievements`, la cola de
// avisos). Acá se prueban de punta a punta: cada caso tiene que FALLAR si se quita su corte.
//
// Casos (todos con compartir CERRADO de fábrica salvo que el caso diga otra cosa):
//   (1)  Cerrado: `GET /context?kind=year&ref=20260` da `eligible: false`, sin código.
//   (2)  Cerrado: `GET /context` sin pieza (y con invite/0) da `eligible: true` con código (D-14).
//   (3)  Cerrado: `POST /events` invite/0 `shared` da 200 y deja la fila (D-14).
//   (4)  Cerrado: `POST /events` year/20260 `presented` da 403 y no deja fila.
//   (5)  Cerrado: `GET /year` da `{ eligible: false }`.
//   (6)  Cerrado: `GET /achievements` da `eligible: true`, `canShare: false`, sus monedas completas
//        y ningún `shareRef` (D-13: ve sus monedas, no comparte).
//   (7)  Cerrado, con 30 sesiones de 2026: la cola de avisos con `?pieces=1` no trae `share_piece`.
//   (8)  Alumno A en `share.test_group`: (1), (4), (5), (6) y (7) cambian para A y NO para B.
//   (9)  `share.open_to_all` en "1": B también comparte.
//   (10) JSON roto en `share.test_group` con `open` en "0": nadie comparte (cerrado ante la duda);
//        un valor que no es exactamente "1" tampoco abre.
//   (11) Un menor en la lista: no comparte (ni la invitación) y no recibe avisos.
//   (12) Abierto en El Templo: un alumno del segundo gimnasio sigue cerrado; y al revés.
//
// Ninguna fecha depende de «hoy»: las sesiones caen en días fijos de 2026 (los mismos que usa
// `splash-prompt.test.ts`) y los alumnos salen de la base.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/access.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import {
  closeShareAccess,
  openShareAccess,
  setShareAccessRows,
} from "../fixtures/share-access";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  SHARE_CTX,
  countSharePieces,
  makeAdultWithDob,
  makeMinor,
  pauseSeededAvisos,
  restoreSeededAvisos,
  readSharePiece,
} from "./_helpers";

const BASE = "/api/members/share";
const PROMPT = "/api/communications/me/prompt?pieces=1";
const YEAR_ENTRY = 20260;
const YEAR_FIRST_DAY = "2026-02-01";
/** Sesiones de 2026 que lleva cada alumno: alcanzan para el aviso del año y la medalla de 25. */
const SESSIONS = 30;
const SESSIONS_STEP = 25;

interface ContextBody {
  eligible: boolean;
  code: string | null;
  shareUrl: string | null;
}

interface YearBody {
  eligible: boolean;
}

interface AchievementsBody {
  eligible: boolean;
  canShare?: boolean;
  medals?: {
    tenure: { shareRef: number | null };
    sessions: {
      count: number;
      step: number | null;
      shareRef: number | null;
    };
    specials: { shareRef: number | null };
  };
}

interface PromptBody {
  prompt: {
    kind: string;
    piece?: { kind: string; ref: number };
    pieces?: Array<{ kind: string; ref: number }>;
  } | null;
}

/** Un alumno de prueba: id y token vienen de la base, nunca escritos a mano. */
interface Student {
  id: number;
  token: string;
  tenantId: number;
}

/** Lo que ve un alumno en cada ruta de compartir. */
interface Probe {
  contextYear: ContextBody;
  contextPlain: ContextBody;
  year: YearBody;
  achievements: AchievementsBody;
  prompt: PromptBody["prompt"];
  /** `POST /events` year/20260 `presented`. */
  eventStatus: number;
  /** Filas de `share_pieces` del alumno al terminar. */
  pieceRows: number;
}

describe("Fase 227: grupo de prueba de compartir", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let addrSeq = 0;
  let memberSeq = 0;
  let dayIdSeq = 0;

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Cerrado de fábrica; se restaura lo que había en el afterAll.
    restoreShareAccess = await closeShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await pauseSeededAvisos(app);
    // Cada caso parte cerrado, haya dejado lo que haya dejado el anterior.
    await setShareAccessRows(app, SHARE_CTX, { open: null, testGroup: null });
    // Después de sembrar: `seedSecondTenant` borra los ajustes del segundo gimnasio (queda cerrado).
    gym2 = await seedSecondTenant(app);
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
    await restoreSeededAvisos(app);
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  /** Una IP propia por pedido: los topes por IP no se pisan entre casos. */
  function nextAddress(): string {
    addrSeq += 1;
    return `10.227.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function get(token: string, url: string) {
    return app.inject({
      method: "GET",
      url,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function postEvent(
    token: string,
    payload: { kind: string; ref: number; event: string },
  ) {
    return app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  function parse<T>(res: { body: string }): T {
    return JSON.parse(res.body) as T;
  }

  /** `count` sesiones de 2026, en días distintos (una cada dos días), del gimnasio indicado. */
  async function seedSessions(
    userId: number,
    count: number,
    where: { tenantId: number; branch: number } = {
      tenantId: SHARE_CTX.tenantId,
      branch: branchId,
    },
  ): Promise<void> {
    const at = new Date(`${YEAR_FIRST_DAY}T15:00:00Z`);
    await app.db.insert(schema.completedSessions).values(
      Array.from({ length: count }, (_, i) =>
        tenantValues(
          { tenantId: where.tenantId },
          {
            userId,
            branchId: where.branch,
            dayId: `acceso-${(dayIdSeq += 1)}`,
            sessionLevel: "sigma" as const,
            date: addDays(YEAR_FIRST_DAY, i * 2),
            startedAt: at,
            completedAt: at,
            blocksCompleted: ["NUCLEUS"],
            goalPlanType: "presencial",
          },
        ),
      ),
    );
  }

  /** Un alumno adulto de El Templo con sus sesiones de 2026. */
  async function adult(count: number = SESSIONS): Promise<Student> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Acceso",
      lastName: `Prueba${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    await seedSessions(member.id, count);
    return {
      id: member.id,
      token: member.token,
      tenantId: SHARE_CTX.tenantId,
    };
  }

  /** Un alumno del segundo gimnasio con sus sesiones de 2026. */
  async function gym2Student(): Promise<Student> {
    const [socio] = gym2.socios;
    await seedSessions(socio.id, SESSIONS, {
      tenantId: TENANT_DOS,
      branch: gym2.branchId,
    });
    return { id: socio.id, token: socio.token, tenantId: TENANT_DOS };
  }

  /** La lista de prueba de El Templo, tal cual se guarda: un JSON con los ids. */
  async function setTestGroup(...ids: number[]): Promise<void> {
    await setShareAccessRows(app, SHARE_CTX, {
      testGroup: JSON.stringify(ids),
    });
  }

  /**
   * Recorre todas las rutas de compartir como ese alumno. El evento va ÚLTIMO: `presented` saca el
   * aviso del año de la cola, y la cola se mira antes.
   */
  async function probe(student: Student): Promise<Probe> {
    const contextYear = parse<ContextBody>(
      await get(student.token, `${BASE}/context?kind=year&ref=${YEAR_ENTRY}`),
    );
    const contextPlain = parse<ContextBody>(
      await get(student.token, `${BASE}/context`),
    );
    const year = parse<YearBody>(await get(student.token, `${BASE}/year`));
    const achievements = parse<AchievementsBody>(
      await get(student.token, `${BASE}/achievements`),
    );
    const prompt = parse<PromptBody>(await get(student.token, PROMPT)).prompt;
    const event = await postEvent(student.token, {
      kind: "year",
      ref: YEAR_ENTRY,
      event: "presented",
    });
    return {
      contextYear,
      contextPlain,
      year,
      achievements,
      prompt,
      eventStatus: event.statusCode,
      pieceRows: await countSharePieces(app, student.id, {
        tenantId: student.tenantId,
      }),
    };
  }

  function medalsOf(
    body: AchievementsBody,
  ): NonNullable<AchievementsBody["medals"]> {
    expect(body.eligible, "la respuesta no es elegible").toBe(true);
    if (body.medals === undefined)
      throw new Error("falta `medals` en la respuesta");
    return body.medals;
  }

  /** Sale en la cola de avisos la pieza del año (como `piece` y dentro de `pieces`). */
  function offersYear(prompt: PromptBody["prompt"]): boolean {
    if (prompt === null || prompt.kind !== "share_piece") return false;
    const all = prompt.pieces ?? (prompt.piece ? [prompt.piece] : []);
    return (
      prompt.piece?.kind === "year" &&
      prompt.piece.ref === YEAR_ENTRY &&
      all.some((p) => p.kind === "year" && p.ref === YEAR_ENTRY)
    );
  }

  /** Todo lo que cierra el grupo de prueba, cerrado. La invitación sigue abierta (D-14). */
  function expectClosed(p: Probe): void {
    // (1)
    expect(p.contextYear.eligible).toBe(false);
    expect(p.contextYear.code).toBeNull();
    // (2)
    expect(p.contextPlain.eligible).toBe(true);
    expect(p.contextPlain.code).not.toBeNull();
    // (4)
    expect(p.eventStatus).toBe(403);
    expect(p.pieceRows).toBe(0);
    // (5)
    expect(p.year).toEqual({ eligible: false });
    // (6)
    expect(p.achievements.eligible).toBe(true);
    expect(p.achievements.canShare).toBe(false);
    const medals = medalsOf(p.achievements);
    expect(medals.tenure.shareRef).toBeNull();
    expect(medals.sessions.shareRef).toBeNull();
    expect(medals.specials.shareRef).toBeNull();
    // (7)
    expect(p.prompt?.kind).not.toBe("share_piece");
  }

  /** Todo lo que abre el grupo de prueba, abierto. */
  function expectOpen(
    p: Probe,
    options: { prompt: boolean } = { prompt: true },
  ) {
    expect(p.contextYear.eligible).toBe(true);
    expect(p.contextYear.code).not.toBeNull();
    expect(p.contextPlain.eligible).toBe(true);
    expect(p.eventStatus).toBe(200);
    expect(p.pieceRows).toBe(1);
    expect(p.year.eligible).toBe(true);
    expect(p.achievements.canShare).toBe(true);
    expect(medalsOf(p.achievements).sessions.shareRef).not.toBeNull();
    if (options.prompt) expect(offersYear(p.prompt)).toBe(true);
  }

  // ─── (1) a (7) cerrado: cada ruta corta ───────────────────────────────────

  it("(1) cerrado: el contexto de una pieza del año no es elegible y no trae código", async () => {
    const a = await adult();
    const res = await get(
      a.token,
      `${BASE}/context?kind=year&ref=${YEAR_ENTRY}`,
    );
    expect(res.statusCode).toBe(200);
    const body = parse<ContextBody>(res);
    expect(body.eligible).toBe(false);
    expect(body.code).toBeNull();
    expect(body.shareUrl).toBeNull();
  });

  it("(2) cerrado: el contexto sin pieza y el de la invitación SÍ son elegibles, con código (D-14)", async () => {
    const a = await adult();
    const plain = parse<ContextBody>(await get(a.token, `${BASE}/context`));
    expect(plain.eligible).toBe(true);
    expect(plain.code).not.toBeNull();
    expect(plain.shareUrl).not.toBeNull();

    const invite = parse<ContextBody>(
      await get(a.token, `${BASE}/context?kind=invite&ref=0`),
    );
    expect(invite.eligible).toBe(true);
    expect(invite.code).toBe(plain.code);
    expect(invite.shareUrl).toContain("utm_content=invite-0");
  });

  it("(3) cerrado: compartir la invitación da 200 y deja la fila (D-14)", async () => {
    const a = await adult();
    const res = await postEvent(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(res.statusCode, res.body).toBe(200);
    const row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.shareCount).toBe(1);
  });

  it("(4) cerrado: presentar el resumen del año da 403 y no deja ninguna fila", async () => {
    const a = await adult();
    const res = await postEvent(a.token, {
      kind: "year",
      ref: YEAR_ENTRY,
      event: "presented",
    });
    expect(res.statusCode).toBe(403);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readSharePiece(app, a.id, "year", YEAR_ENTRY)).toBeUndefined();
  });

  it("(5) cerrado: el resumen del año da { eligible: false } sin ningún dato", async () => {
    const a = await adult();
    const res = await get(a.token, `${BASE}/year`);
    expect(res.statusCode).toBe(200);
    expect(parse<YearBody>(res)).toEqual({ eligible: false });
    expect(res.body).toBe(JSON.stringify({ eligible: false }));
  });

  it("(6) cerrado: las hazañas muestran las monedas, sin nada para compartir (D-13)", async () => {
    const a = await adult();
    const res = await get(a.token, `${BASE}/achievements`);
    expect(res.statusCode).toBe(200);
    const body = parse<AchievementsBody>(res);
    expect(body.eligible).toBe(true);
    expect(body.canShare).toBe(false);
    const medals = medalsOf(body);
    // Ve su moneda completa: la medalla de 25 sesiones ganada...
    expect(medals.sessions.count).toBe(SESSIONS);
    expect(medals.sessions.step).toBe(SESSIONS_STEP);
    // ...pero ninguna se puede compartir.
    expect(medals.tenure.shareRef).toBeNull();
    expect(medals.sessions.shareRef).toBeNull();
    expect(medals.specials.shareRef).toBeNull();
  });

  it("(7) cerrado: un alumno con 30 sesiones de 2026 no recibe la pieza del año en la cola de avisos", async () => {
    const a = await adult();
    const res = await get(a.token, PROMPT);
    expect(res.statusCode).toBe(200);
    const prompt = parse<PromptBody>(res).prompt;
    expect(prompt?.kind).not.toBe("share_piece");
    expect(offersYear(prompt)).toBe(false);
  });

  // ─── (8) a (10) quién abre ────────────────────────────────────────────────

  it("(8) con el alumno A en la lista de prueba, todo cambia para A y nada para B", async () => {
    const a = await adult();
    const b = await adult();
    await setTestGroup(a.id);

    const forA = await probe(a);
    const forB = await probe(b);

    expectOpen(forA);
    expectClosed(forB);
  });

  it("(9) con share.open_to_all en 1, B también comparte", async () => {
    const a = await adult();
    const b = await adult();
    await setTestGroup(a.id);
    await setShareAccessRows(app, SHARE_CTX, { open: "1" });

    expectOpen(await probe(a));
    expectOpen(await probe(b));
  });

  it("(10) un JSON roto en la lista con open en 0 deja a todos afuera, también al que estaba", async () => {
    const a = await adult();
    const b = await adult();
    await setShareAccessRows(app, SHARE_CTX, {
      open: "0",
      testGroup: `[${a.id},`,
    });

    expectClosed(await probe(a));
    expectClosed(await probe(b));
  });

  it("(10b) solo el valor exacto 1 abre: true, 01 o texto vacío no abren", async () => {
    const a = await adult();
    for (const raw of ["true", "01", "", " 1"]) {
      await setShareAccessRows(app, SHARE_CTX, { open: raw });
      const res = await get(
        a.token,
        `${BASE}/context?kind=year&ref=${YEAR_ENTRY}`,
      );
      expect(
        parse<ContextBody>(res).eligible,
        `open=${JSON.stringify(raw)}`,
      ).toBe(false);
    }
  });

  it("(10c) una lista que no es un arreglo, o está vacía, no deja pasar a nadie", async () => {
    const a = await adult();
    for (const raw of ["{}", `"${a.id}"`, "[]", "null"]) {
      await setShareAccessRows(app, SHARE_CTX, { open: "0", testGroup: raw });
      const res = await get(
        a.token,
        `${BASE}/context?kind=year&ref=${YEAR_ENTRY}`,
      );
      expect(parse<ContextBody>(res).eligible, `test_group=${raw}`).toBe(false);
    }
  });

  // ─── (11) menores ─────────────────────────────────────────────────────────

  it("(11) un menor en la lista de prueba no comparte nada, ni la invitación, ni recibe avisos", async () => {
    const kid = await adult();
    await makeMinor(app, kid.id);
    await setTestGroup(kid.id);

    const yearCtx = await get(
      kid.token,
      `${BASE}/context?kind=year&ref=${YEAR_ENTRY}`,
    );
    expect(parse<ContextBody>(yearCtx).eligible).toBe(false);
    const plain = await get(kid.token, `${BASE}/context`);
    expect(parse<ContextBody>(plain).eligible).toBe(false);
    expect(parse<ContextBody>(plain).code).toBeNull();

    expect(parse<YearBody>(await get(kid.token, `${BASE}/year`))).toEqual({
      eligible: false,
    });

    const medals = await get(kid.token, `${BASE}/achievements`);
    const body = parse<AchievementsBody>(medals);
    expect(body.eligible).toBe(true);
    expect(body.canShare).toBe(false);
    expect(medalsOf(body).sessions.count).toBe(SESSIONS);
    expect(medalsOf(body).sessions.shareRef).toBeNull();

    expect(
      offersYear(parse<PromptBody>(await get(kid.token, PROMPT)).prompt),
    ).toBe(false);

    const year = await postEvent(kid.token, {
      kind: "year",
      ref: YEAR_ENTRY,
      event: "presented",
    });
    expect(year.statusCode).toBe(403);
    const invite = await postEvent(kid.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(invite.statusCode).toBe(403);
    expect(await countSharePieces(app, kid.id)).toBe(0);
  });

  // ─── (12) un gimnasio no abre el otro ─────────────────────────────────────

  it("(12) abierto en El Templo: un alumno del segundo gimnasio sigue cerrado", async () => {
    const mine = await adult();
    const theirs = await gym2Student();
    await setShareAccessRows(app, SHARE_CTX, { open: "1" });

    expectOpen(await probe(mine));

    const other = await probe(theirs);
    expect(other.contextYear.eligible).toBe(false);
    expect(other.year).toEqual({ eligible: false });
    expect(other.achievements.canShare).toBe(false);
    expect(other.eventStatus).toBe(403);
    expect(other.prompt?.kind).not.toBe("share_piece");
    // La invitación sigue siendo de todos, en cada gimnasio (D-14).
    expect(other.contextPlain.eligible).toBe(true);
    expect(other.contextPlain.code).not.toBeNull();
    // Y su lista de prueba, la de El Templo, no lo alcanza aunque lo nombre.
    await setShareAccessRows(app, SHARE_CTX, { open: null });
    await setTestGroup(theirs.id);
    expect((await probe(theirs)).contextYear.eligible).toBe(false);
  });

  it("(12b) abierto en el segundo gimnasio: un alumno de El Templo sigue cerrado", async () => {
    const mine = await adult();
    const theirs = await gym2Student();
    const restore = await openShareAccess(app, { tenantId: TENANT_DOS });
    try {
      const other = await probe(theirs);
      expectOpen(other, { prompt: false });
      expectClosed(await probe(mine));
    } finally {
      await restore();
    }
  });
});
