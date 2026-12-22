/**
 * Fase 231 (plan 06, tarea 2) — embudo por encuentro (B-5) y cierre de la
 * respuesta de números.
 *
 * Contra MySQL real. Cada regla se prueba en su propia sede, con su propio
 * encuentro, y se lee por `key`: un encuentro es de todo el país, así que en
 * cada pedido aparecen también los de los otros casos. Lo esperado se escribe a
 * mano a partir de la siembra. Ninguna fecha ni id de persona fijo: las
 * quincenas salen de `periodsFor`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { addDays } from "../../src/modules/shared/date-utils";
import { UNMEASURED } from "../../src/modules/analytics/community-unmeasured";
import { CommunityNumbersService } from "../../src/modules/analytics/community-numbers-service";
import type {
  CommunityNumbers,
  EncuentrosBlock,
  Quincena,
  StepValue,
} from "../../src/modules/analytics/community-types";
import {
  assertPctHasBase,
  COM_CTX,
  cleanupCommunity,
  dayInQuincena,
  expectHttpMatchesService,
  getNumbers,
  periodsFor,
  seedBranch,
  seedClass,
  seedEncuentroOf,
  seedInGroup,
  seedNotice,
  seedPerson,
  seedSharePiece,
  seedSignup,
  seedVisit,
  instant,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const AR = "AR" as const;
const ES = "ES" as const;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Id lejano para fijar a mano el id de un grupo y el de un encuentro. */
const FAR_ID = 800_000;

let app: FastifyInstance;
let token: string;
let cur: Quincena;

const D = (offset: number): string => dayInQuincena(cur, offset);
const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);

type Row = EncuentrosBlock["rows"][number];

async function scene(): Promise<{
  branch: ComBranch;
  person: () => Promise<ComPerson>;
}> {
  const branch = await seedBranch(app, { tz: TZ });
  return {
    branch,
    person: () => seedPerson(app, { branchId: branch.id }),
  };
}

/** El bloque de encuentros visto por el dueño en una sede. */
async function blockOf(
  branch: ComBranch,
  country: "AR" | "ES" = AR,
): Promise<EncuentrosBlock> {
  const res = await getNumbers(app, token, {
    country,
    branchId: branch.id,
    quincena: cur.start,
  });
  expect(res.status, res.raw).toBe(200);
  return res.body.encuentros;
}

function rowOf(block: EncuentrosBlock, encuentroId: number): Row {
  const row = block.rows.find(
    (candidate) => candidate.key === `enc_${encuentroId}`,
  );
  if (row === undefined) throw new Error(`falta enc_${encuentroId}`);
  return row;
}

function stepOf(row: Row, key: Row["steps"][number]["key"]) {
  const step = row.steps.find((candidate) => candidate.key === key);
  if (step === undefined) throw new Error(`falta el paso ${key}`);
  return step;
}

function valueOf(row: Row, key: Row["steps"][number]["key"]): StepValue {
  const step = stepOf(row, key);
  if (step.measured !== true) throw new Error(`${key} sin medir`);
  return step.value;
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  ({ current: cur } = periodsFor(TZ));
  token = await ownerToken(app);
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

describe("B-5 encuentros: sin encuentros", () => {
  it("con una quincena sin encuentros, rows viene vacío", async () => {
    // Una fecha lejana: la última quincena cerrada de entonces no tiene ninguno.
    const later = new Date(Date.now() + 400 * DAY_MS);
    const numbers = await new CommunityNumbersService(
      app.db,
      app.log,
    ).getNumbers(COM_CTX, { country: AR }, later);
    expect(numbers.encuentros).toEqual({ rows: [] });
  });
});

describe("B-5 encuentros: los números de un encuentro", () => {
  it("avisados 3, leyeron 2 (publicación y recordatorio), anotados 3 con uno sin aviso, siguen 1 de 3", async () => {
    const { branch, person } = await scene();
    const [p1, p2, p3, outsider] = [
      await person(),
      await person(),
      await person(),
      await person(),
    ];
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    const encuentro = encuentroIds[0];
    for (const who of [p1, p2, p3]) {
      await seedNotice(app, {
        userId: who.id,
        kind: "encuentro_publicado",
        refId: groupId,
        // p1 leyó la publicación.
        readAt: who.id === p1.id ? daysAgo(2) : null,
      });
    }
    // p2 no abrió la publicación pero sí el recordatorio.
    await seedNotice(app, {
      userId: p2.id,
      kind: "encuentro_recordatorio",
      refId: encuentro,
      readAt: daysAgo(1),
    });
    await seedSignup(app, {
      encuentroId: encuentro,
      userId: p1.id,
      status: "asiste",
    });
    await seedSignup(app, {
      encuentroId: encuentro,
      userId: p2.id,
      status: "baja",
    });
    await seedSignup(app, {
      encuentroId: encuentro,
      userId: outsider.id,
      status: "espera",
    });

    const row = rowOf(await blockOf(branch), encuentro);
    expect(row.steps.map((step) => step.key)).toEqual([
      "notified",
      "read",
      "viewed",
      "signed",
      "listed",
      "attended",
    ]);
    expect(row.steps.map((step) => step.label)).toEqual([
      "Recibieron el aviso",
      "Leyeron algún aviso",
      "Vieron el encuentro",
      "Se anotaron",
      "Siguen en lista",
      "Fueron",
    ]);
    expect(valueOf(row, "notified")).toEqual({ count: 3, ratio: null });
    expect(valueOf(row, "read")).toEqual({
      count: 2,
      ratio: { numerator: 2, denominator: 3, pct: 67 },
    });
    expect(valueOf(row, "signed")).toEqual({ count: 3, ratio: null });
    expect(valueOf(row, "listed")).toEqual({
      count: 1,
      ratio: { numerator: 1, denominator: 3, pct: 33 },
    });
    expect(row.notNotified).toBe(1);
    expect(row.title).toMatch(/^Encuentro231 /);
    expect(row.date).toBe(D(5));
  });

  it("un recordatorio leído por quien no recibió la publicación no suma en leyeron", async () => {
    const { branch, person } = await scene();
    const notified = await person();
    const stranger = await person();
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    await seedNotice(app, {
      userId: notified.id,
      kind: "encuentro_publicado",
      refId: groupId,
    });
    await seedNotice(app, {
      userId: stranger.id,
      kind: "encuentro_recordatorio",
      refId: encuentroIds[0],
      readAt: daysAgo(1),
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(valueOf(row, "notified").count).toBe(1);
    expect(valueOf(row, "read")).toEqual({
      count: 0,
      ratio: { numerator: 0, denominator: 1, pct: 0 },
    });
  });

  it("el último llamado leído también cuenta como leído", async () => {
    const { branch, person } = await scene();
    const who = await person();
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    await seedNotice(app, {
      userId: who.id,
      kind: "encuentro_publicado",
      refId: groupId,
    });
    await seedNotice(app, {
      userId: who.id,
      kind: "encuentro_ultimo_llamado",
      refId: encuentroIds[0],
      readAt: daysAgo(1),
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(valueOf(row, "read").count).toBe(1);
  });

  it("dos encuentros del mismo grupo: la publicación vale para los dos; el recordatorio, solo para el suyo", async () => {
    const { branch, person } = await scene();
    const reader = await person();
    const reminded = await person();
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(4), D(11)],
      publishQueuedAt: daysAgo(3),
    });
    const [first, second] = encuentroIds;
    for (const who of [reader, reminded]) {
      await seedNotice(app, {
        userId: who.id,
        kind: "encuentro_publicado",
        refId: groupId,
        readAt: who.id === reader.id ? daysAgo(2) : null,
      });
    }
    await seedNotice(app, {
      userId: reminded.id,
      kind: "encuentro_recordatorio",
      refId: first,
      readAt: daysAgo(1),
    });
    const block = await blockOf(branch);
    expect(valueOf(rowOf(block, first), "notified").count).toBe(2);
    expect(valueOf(rowOf(block, second), "notified").count).toBe(2);
    expect(valueOf(rowOf(block, first), "read").count).toBe(2);
    expect(valueOf(rowOf(block, second), "read").count).toBe(1);
  });

  it("un encuentro cuyo id coincide con el id del grupo de otro no se confunde", async () => {
    const { branch, person } = await scene();
    const grouped = await person(); // recibió la publicación del grupo FAR_ID
    const reminded = await person(); // recibió la publicación del grupo del encuentro FAR_ID y leyó su recordatorio
    // Grupo FAR_ID, con su encuentro Z.
    const z = await seedEncuentroOf(app, {
      dates: [D(6)],
      groupId: FAR_ID,
      publishQueuedAt: daysAgo(3),
    });
    // Otro grupo, con un encuentro X cuyo id es FAR_ID, igual al del grupo de Z.
    const x = await seedEncuentroOf(app, {
      dates: [D(7)],
      encuentroId: FAR_ID,
      publishQueuedAt: daysAgo(3),
    });
    expect(x.encuentroIds[0]).toBe(z.groupId);
    expect(x.groupId).not.toBe(z.groupId);

    await seedNotice(app, {
      userId: grouped.id,
      kind: "encuentro_publicado",
      refId: z.groupId,
    });
    await seedNotice(app, {
      userId: reminded.id,
      kind: "encuentro_publicado",
      refId: x.groupId,
    });
    await seedNotice(app, {
      userId: reminded.id,
      kind: "encuentro_publicado",
      refId: z.groupId,
    });
    await seedNotice(app, {
      userId: reminded.id,
      kind: "encuentro_recordatorio",
      refId: x.encuentroIds[0],
      readAt: daysAgo(1),
    });

    const block = await blockOf(branch);
    const rowZ = rowOf(block, z.encuentroIds[0]);
    const rowX = rowOf(block, x.encuentroIds[0]);
    // Z: quienes recibieron la publicación de SU grupo; el recordatorio de X no es suyo.
    expect(valueOf(rowZ, "notified").count).toBe(2);
    expect(valueOf(rowZ, "read").count).toBe(0);
    // X: solo quien recibió la publicación del grupo de X, y su recordatorio sí suma.
    expect(valueOf(rowX, "notified").count).toBe(1);
    expect(valueOf(rowX, "read").count).toBe(1);
  });

  it("quien se dio de baja y se volvió a anotar cuenta una vez en anotados y una en siguen", async () => {
    const { branch, person } = await scene();
    const who = await person();
    const { encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: who.id,
      status: "baja",
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: who.id,
      status: "asiste",
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(valueOf(row, "signed")).toEqual({ count: 1, ratio: null });
    expect(valueOf(row, "listed")).toEqual({
      count: 1,
      ratio: { numerator: 1, denominator: 1, pct: 100 },
    });
  });

  it("anotados sin ningún aviso: notNotified los cuenta y la base de avisados queda en 0", async () => {
    const { branch, person } = await scene();
    const who = await person();
    const { encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: who.id,
      status: "asiste",
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(row.notNotified).toBe(1);
    expect(valueOf(row, "notified")).toEqual({ count: 0, ratio: null });
    expect(valueOf(row, "read")).toEqual({
      count: 0,
      ratio: { numerator: 0, denominator: 0, pct: null },
    });
  });
});

describe("B-5 encuentros: lo que no se mide", () => {
  it("REQ-07: vieron el encuentro y fueron, sin medir con su razón y sin números", async () => {
    const { branch } = await scene();
    const { encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(stepOf(row, "viewed")).toEqual({
      key: "viewed",
      label: "Vieron el encuentro",
      measured: false,
      reason: UNMEASURED["encuentros.viewed"].reason,
      since: UNMEASURED["encuentros.viewed"].since,
      value: null,
    });
    expect(stepOf(row, "attended")).toEqual({
      key: "attended",
      label: "Fueron",
      measured: false,
      reason: UNMEASURED["encuentros.attended"].reason,
      since: null,
      value: null,
    });
  });

  it("P-03: con el aviso de hace 91 días, avisados, leyeron y notNotified sin medir; anotados y siguen con número", async () => {
    const { branch, person } = await scene();
    const who = await person();
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(91),
    });
    await seedNotice(app, {
      userId: who.id,
      kind: "encuentro_publicado",
      refId: groupId,
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: who.id,
      status: "asiste",
    });
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    for (const key of ["notified", "read"] as const) {
      expect(stepOf(row, key)).toMatchObject({
        measured: false,
        reason: UNMEASURED["encuentros.notice"].reason,
        value: null,
      });
    }
    expect(row.notNotified).toBeNull();
    expect(valueOf(row, "signed")).toEqual({ count: 1, ratio: null });
    expect(valueOf(row, "listed").count).toBe(1);
  });

  it("con el aviso de hace 89 días todo se mide, y sin aviso encolado manda la creación del grupo", async () => {
    const { branch } = await scene();
    const recent = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(89),
    });
    const oldGroup = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: null,
      groupCreatedAt: daysAgo(91),
    });
    const newGroup = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: null,
      groupCreatedAt: daysAgo(2),
    });
    const block = await blockOf(branch);
    expect(
      stepOf(rowOf(block, recent.encuentroIds[0]), "notified").measured,
    ).toBe(true);
    expect(
      stepOf(rowOf(block, oldGroup.encuentroIds[0]), "notified").measured,
    ).toBe(false);
    expect(
      stepOf(rowOf(block, newGroup.encuentroIds[0]), "notified").measured,
    ).toBe(true);
  });
});

describe("B-5 encuentros: cuáles aparecen", () => {
  it("cancelado, de otra quincena o de otro país: no aparece", async () => {
    const { branch } = await scene();
    const shown = await seedEncuentroOf(app, { dates: [D(5)] });
    const cancelled = await seedEncuentroOf(app, {
      dates: [D(5)],
      status: "cancelado",
    });
    const before = await seedEncuentroOf(app, {
      dates: [addDays(cur.start, -2)],
    });
    const after = await seedEncuentroOf(app, {
      dates: [addDays(cur.end, 2)],
    });
    const spain = await seedEncuentroOf(app, { dates: [D(5)], country: ES });
    const block = await blockOf(branch);
    const keys = block.rows.map((row) => row.key);
    expect(keys).toContain(`enc_${shown.encuentroIds[0]}`);
    for (const hidden of [cancelled, before, after, spain]) {
      expect(keys).not.toContain(`enc_${hidden.encuentroIds[0]}`);
    }
    // Y el de España sí aparece desde una sede de España.
    const madrid = await seedBranch(app, { tz: MADRID, country: ES });
    const inSpain = (await blockOf(madrid, ES)).rows.map((row) => row.key);
    expect(inSpain).toContain(`enc_${spain.encuentroIds[0]}`);
    expect(inSpain).not.toContain(`enc_${shown.encuentroIds[0]}`);
  });

  it("los encuentros salen ordenados por fecha", async () => {
    const { branch } = await scene();
    const late = await seedEncuentroOf(app, { dates: [D(12)] });
    const early = await seedEncuentroOf(app, { dates: [D(1)] });
    const keys = (await blockOf(branch)).rows.map((row) => row.key);
    expect(keys.indexOf(`enc_${early.encuentroIds[0]}`)).toBeLessThan(
      keys.indexOf(`enc_${late.encuentroIds[0]}`),
    );
  });
});

describe("B-5 encuentros: quién cuenta", () => {
  it("con una sede elegida, solo cuentan las personas de esa sede", async () => {
    const a = await scene();
    const b = await scene();
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    const inA = [await a.person(), await a.person()];
    const inB = [await b.person()];
    for (const who of [...inA, ...inB]) {
      await seedNotice(app, {
        userId: who.id,
        kind: "encuentro_publicado",
        refId: groupId,
      });
      await seedSignup(app, {
        encuentroId: encuentroIds[0],
        userId: who.id,
        status: "asiste",
      });
    }
    const rowA = rowOf(await blockOf(a.branch), encuentroIds[0]);
    const rowB = rowOf(await blockOf(b.branch), encuentroIds[0]);
    expect(valueOf(rowA, "notified").count).toBe(2);
    expect(valueOf(rowA, "signed").count).toBe(2);
    expect(valueOf(rowB, "notified").count).toBe(1);
    expect(valueOf(rowB, "signed").count).toBe(1);
  });

  it("D-10: quien asistió en otra sede esa quincena entra por la sede de la quincena, no por la de ficha", async () => {
    const home = await scene();
    const away = await scene();
    const classAway = await seedClass(app, { branchId: away.branch.id });
    const who = await home.person();
    await seedVisit(app, {
      userId: who.id,
      branchId: away.branch.id,
      scheduleId: classAway,
      sessionDate: D(1),
    });
    const { encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: who.id,
      status: "asiste",
    });
    expect(
      valueOf(rowOf(await blockOf(away.branch), encuentroIds[0]), "signed")
        .count,
    ).toBe(1);
    expect(
      valueOf(rowOf(await blockOf(home.branch), encuentroIds[0]), "signed")
        .count,
    ).toBe(0);
  });

  it("staff y cuentas borradas, avisados o anotados, no cuentan", async () => {
    const { branch, person } = await scene();
    const student = await person();
    const coach = await seedPerson(app, { branchId: branch.id, role: "coach" });
    const gone = await seedPerson(app, { branchId: branch.id, deleted: true });
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    for (const who of [student, coach, gone]) {
      await seedNotice(app, {
        userId: who.id,
        kind: "encuentro_publicado",
        refId: groupId,
        readAt: daysAgo(1),
      });
      await seedSignup(app, {
        encuentroId: encuentroIds[0],
        userId: who.id,
        status: "asiste",
      });
    }
    const row = rowOf(await blockOf(branch), encuentroIds[0]);
    expect(valueOf(row, "notified").count).toBe(1);
    expect(valueOf(row, "read").count).toBe(1);
    expect(valueOf(row, "signed").count).toBe(1);
    expect(valueOf(row, "listed").count).toBe(1);
  });

  it("T-231-20: ni el título ni el cuerpo de los avisos viajan en la respuesta", async () => {
    const { branch, person } = await scene();
    const who = await person();
    const { groupId } = await seedEncuentroOf(app, {
      dates: [D(5)],
      publishQueuedAt: daysAgo(3),
    });
    const noticeTitle = `TituloSecreto231${Date.now().toString(36)}`;
    await seedNotice(app, {
      userId: who.id,
      kind: "encuentro_publicado",
      refId: groupId,
      title: noticeTitle,
    });
    const res = await getNumbers(app, token, {
      country: AR,
      branchId: branch.id,
      quincena: cur.start,
    });
    expect(res.status, res.raw).toBe(200);
    expect(res.raw).not.toContain(noticeTitle);
    expect(res.raw).not.toContain("Cuerpo de un aviso");
  });
});

// ---------------------------------------------------------------------------
// La respuesta completa
// ---------------------------------------------------------------------------

/** Recorre toda la respuesta y exige que lo que no se mide diga por qué y no traiga ningún número. */
function expectUnmeasuredHasReasonAndNoNumbers(
  json: unknown,
  path = "$",
): number {
  let seen = 0;
  if (Array.isArray(json)) {
    json.forEach((item, index) => {
      seen += expectUnmeasuredHasReasonAndNoNumbers(item, `${path}[${index}]`);
    });
    return seen;
  }
  if (json === null || typeof json !== "object") return seen;
  const record = json as Record<string, unknown>;
  if (record.measured === false) {
    seen += 1;
    expect(typeof record.reason, `${path}.reason`).toBe("string");
    expect(
      (record.reason as string).trim().length,
      `${path}.reason vacía`,
    ).toBeGreaterThan(0);
    for (const [key, value] of Object.entries(record)) {
      expect(typeof value, `${path}.${key} trae un número sin medir`).not.toBe(
        "number",
      );
    }
  } else if (record.measured === true) {
    expect(record.reason, `${path}.reason de lo medido`).toBeNull();
  }
  for (const [key, value] of Object.entries(record)) {
    seen += expectUnmeasuredHasReasonAndNoNumbers(value, `${path}.${key}`);
  }
  return seen;
}

describe("la respuesta de números, completa", () => {
  it("los diez bloques con datos, igual por HTTP y por el servicio; porcentajes con base y sin medir sin números", async () => {
    // Una sede con gente en los cuatro grupos en las dos quincenas.
    const prev = periodsFor(TZ).previous;
    const branch = await seedBranch(app, { tz: TZ });
    const schedule = await seedClass(app, { branchId: branch.id });
    const receiver = await seedPerson(app, { branchId: branch.id });
    const members: ComPerson[] = [];
    for (const group of [
      "gives",
      "gives",
      "watches",
      "watches",
      "app_only",
      "no_app",
    ] as const) {
      const who = await seedPerson(app, { branchId: branch.id });
      members.push(who);
      for (const quincena of [cur, prev]) {
        await seedInGroup(app, {
          userId: who.id,
          quincena,
          group,
          branchId: branch.id,
          scheduleId: schedule,
          attendances: 3,
          receiverUserId: receiver.id,
          tz: TZ,
        });
      }
    }
    // Compartir y encuentros.
    await seedSharePiece(app, {
      userId: members[0].id,
      kind: "week",
      presentedAt: instant(D(2), "10:00", TZ),
      openedAt: instant(D(2), "10:05", TZ),
      sharedAt: instant(D(2), "10:10", TZ),
    });
    const { groupId, encuentroIds } = await seedEncuentroOf(app, {
      dates: [D(6)],
      publishQueuedAt: daysAgo(2),
    });
    await seedNotice(app, {
      userId: members[0].id,
      kind: "encuentro_publicado",
      refId: groupId,
      readAt: daysAgo(1),
    });
    await seedSignup(app, {
      encuentroId: encuentroIds[0],
      userId: members[0].id,
      status: "asiste",
    });

    const body: CommunityNumbers = await expectHttpMatchesService(
      app,
      token,
      { country: AR },
      [
        "groups.items",
        "movement.rows",
        "traits.rows",
        "near.rows",
        "comeback.rows",
        "giftFunnel.steps",
        "listFunnel.steps",
        "shareFunnel.rows",
        "encuentros.rows",
        "cuts.dimensions",
      ],
    );
    expect(assertPctHasBase(body)).toBeGreaterThan(0);
    // Hay cosas sin medir en la respuesta (la vuelta, la hoja de regalar, compartir, encuentros).
    expect(expectUnmeasuredHasReasonAndNoNumbers(body)).toBeGreaterThan(0);
  });
});
