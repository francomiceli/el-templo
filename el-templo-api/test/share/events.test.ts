// Fase 223, plan 06 — POST /api/members/share/events contra MySQL real.
//
// Casos:
//   (1)  Sin token: 401.
//   (2)  Menor: 403 en los cuatro eventos y ninguna fila en share_pieces.
//   (3)  opened: crea la fila con las dos marcas; el segundo opened no mueve la primera.
//   (4)  presented: la marca se pone una sola vez.
//   (5)  shared de invite/0 dos veces: cuenta 2, primera marca fija, sin Aura ni libro.
//   (6)  shared de una pieza con monto: +2 una sola vez, con su fila de libro; el segundo da 0.
//   (7)  Dos shared a la vez: los dos 200, un solo movimiento de Aura.
//   (7b) Diez shared seguidos: un solo movimiento de Aura.
//   (8)  Anti-farmeo: ref inventado, tipo sin validador, ref de OTRO alumno y tipo fuera del
//        catálogo dan 400 sin fila y sin Aura.
//   (8b) El monto lo decide el servidor: un campo extra en el body no cambia el crédito.
//   (9)  Aura apagada: shared da 0, queda la marca y el libro vacío.
//   (10) shared_result guarda el canal; un canal con caracteres raros da 400.
//   (10b) El canal es opcional: shared sin canal acredita igual.
//   (11) Un userId de otro alumno en el body no afecta a ese alumno.
//   (12) Alumno del segundo gimnasio: su fila queda con su tenant y el primero no la ve.
//   (13) Staff (coach): 403.
//   (14) shared con foto guarda 'photo' y deja el fondo en NULL aunque llegue uno.
//   (14b) shared sin foto guarda 'none' y el fondo elegido. Un video guarda 'video'.
//   (14c) Una app vieja (sin el dato) no pisa lo que había. Sin dato nunca, queda NULL.
//   (14d) Un medio fuera de la lista o un fondo con caracteres raros dan 400 y no registran.
//   (14e) El dato solo se guarda con shared: en opened y shared_result se ignora.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/events.test.ts --hookTimeout=480000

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
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  SHARE_CTX,
  countSharePieces,
  makeAdultWithDob,
  makeMinor,
  readShareLedger,
  readSharePiece,
  registerFakeMonthOwnedBy,
  registerFakeWeek,
} from "./_helpers";

const BASE = "/api/members/share";

interface EventBody {
  auraAwarded: number;
}

describe("Compartir: eventos del alumno (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let addrSeq = 0;
  let memberSeq = 0;
  const unregisters: Array<() => void> = [];

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Fase 227: el grupo de prueba está cerrado por defecto
    restoreShareAccess = await openShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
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

  // Los tipos falsos se quitan siempre: el registro es de módulo y se comparte
  // con los demás archivos del mismo worker.
  afterEach(async () => {
    while (unregisters.length > 0) {
      const unregister = unregisters.pop();
      if (unregister) unregister();
    }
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

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  async function post(token: string | null, payload: Record<string, unknown>) {
    addrSeq += 1;
    return app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: `10.225.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload,
    });
  }

  function awarded(res: { body: string }): number {
    return (JSON.parse(res.body) as EventBody).auraAwarded;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Evento",
      lastName: `Compartir${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  function fakeWeek(): number {
    const fake = registerFakeWeek();
    unregisters.push(fake.unregister);
    return fake.ref;
  }

  /** Retrocede una marca de la fila a ayer: así se ve si un segundo evento la pisa. */
  async function backdate(
    userId: number,
    kind: string,
    ref: number,
    column: "firstOpenedAt" | "firstPresentedAt" | "firstSharedAt",
  ): Promise<number> {
    const yesterday = new Date(
      Math.floor((Date.now() - 24 * 60 * 60 * 1000) / 1000) * 1000,
    );
    await app.db
      .update(schema.sharePieces)
      .set({ [column]: yesterday })
      .where(
        and(
          tenantWhere(schema.sharePieces, SHARE_CTX),
          eq(schema.sharePieces.userId, userId),
          eq(schema.sharePieces.pieceKind, kind),
          eq(schema.sharePieces.pieceRef, ref),
        ),
      );
    return yesterday.getTime();
  }

  // ─── (1) sin token ────────────────────────────────────────────────────────

  it("(1) sin token da 401", async () => {
    const res = await post(null, { kind: "invite", ref: 0, event: "opened" });
    expect(res.statusCode).toBe(401);
  });

  // ─── (2) menor ────────────────────────────────────────────────────────────

  it("(2) un menor recibe 403 en los cuatro eventos y no deja ninguna fila", async () => {
    const a = await adult();
    await makeMinor(app, a.id);
    for (const event of [
      "presented",
      "opened",
      "shared",
      "shared_result",
    ] as const) {
      const res = await post(a.token, {
        kind: "invite",
        ref: 0,
        event,
        ...(event === "shared_result"
          ? { target: "com.instagram.android" }
          : {}),
      });
      expect(res.statusCode, event).toBe(403);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (3) opened ───────────────────────────────────────────────────────────

  it("(3) opened crea la fila y el segundo no mueve la primera apertura", async () => {
    const a = await adult();
    const first = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "opened",
    });
    expect(first.statusCode).toBe(200);
    expect(awarded(first)).toBe(0);
    const row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.firstOpenedAt).toBeInstanceOf(Date);
    expect(row?.lastOpenedAt).toBeInstanceOf(Date);
    expect(row?.firstSharedAt).toBeNull();

    const fixed = await backdate(a.id, "invite", 0, "firstOpenedAt");
    const second = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "opened",
    });
    expect(second.statusCode).toBe(200);
    const after = await readSharePiece(app, a.id, "invite", 0);
    expect(after?.firstOpenedAt?.getTime()).toBe(fixed);
    expect(after?.lastOpenedAt?.getTime()).toBeGreaterThan(fixed);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  // ─── (4) presented ────────────────────────────────────────────────────────

  it("(4) presented pone la marca una sola vez", async () => {
    const a = await adult();
    const first = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "presented",
    });
    expect(first.statusCode).toBe(200);
    expect(
      (await readSharePiece(app, a.id, "invite", 0))?.firstPresentedAt,
    ).toBeInstanceOf(Date);

    const fixed = await backdate(a.id, "invite", 0, "firstPresentedAt");
    await post(a.token, { kind: "invite", ref: 0, event: "presented" });
    const after = await readSharePiece(app, a.id, "invite", 0);
    expect(after?.firstPresentedAt?.getTime()).toBe(fixed);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  // ─── (5) shared de la invitación ──────────────────────────────────────────

  it("(5) compartir la invitación dos veces cuenta 2, no suma Aura y no deja libro", async () => {
    const a = await adult();
    const first = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(first.statusCode).toBe(200);
    expect(awarded(first)).toBe(0);
    const fixed = await backdate(a.id, "invite", 0, "firstSharedAt");

    const second = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(second.statusCode).toBe(200);
    expect(awarded(second)).toBe(0);

    const row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.shareCount).toBe(2);
    expect(row?.firstSharedAt?.getTime()).toBe(fixed);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (6) Aura una vez ─────────────────────────────────────────────────────

  it("(6) el primer shared de una pieza con monto suma +2 con su fila de libro y el segundo da 0", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const first = await post(a.token, { kind: "week", ref, event: "shared" });
    expect(first.statusCode).toBe(200);
    expect(awarded(first)).toBe(2);

    const row = await readSharePiece(app, a.id, "week", ref);
    expect(row).toBeDefined();
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toEqual([
      {
        amount: 2,
        sourceType: "manual_adjustment",
        referenceType: "share_piece",
        referenceId: row?.id ?? -1,
      },
    ]);

    const second = await post(a.token, { kind: "week", ref, event: "shared" });
    expect(second.statusCode).toBe(200);
    expect(awarded(second)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect((await readSharePiece(app, a.id, "week", ref))?.shareCount).toBe(2);

    const [balance] = await app.db
      .select({ balance: schema.auraBalances.balance })
      .from(schema.auraBalances)
      .where(
        and(
          tenantWhere(schema.auraBalances, SHARE_CTX),
          eq(schema.auraBalances.userId, a.id),
        ),
      );
    expect(balance?.balance).toBe(2);
  });

  // ─── (7) concurrencia ─────────────────────────────────────────────────────

  it("(7) dos shared a la vez de la misma pieza suman el Aura una sola vez", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const [r1, r2] = await Promise.all([
      post(a.token, { kind: "week", ref, event: "shared" }),
      post(a.token, { kind: "week", ref, event: "shared" }),
    ]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(awarded(r1) + awarded(r2)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect((await readSharePiece(app, a.id, "week", ref))?.shareCount).toBe(2);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  it("(7b) diez shared a la vez dejan un solo movimiento de Aura", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        post(a.token, { kind: "week", ref, event: "shared" }),
      ),
    );
    for (const res of results) expect(res.statusCode).toBe(200);
    const total = results.reduce((sum, res) => sum + awarded(res), 0);
    expect(total).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect((await readSharePiece(app, a.id, "week", ref))?.shareCount).toBe(10);
  });

  // ─── (8) anti-farmeo ──────────────────────────────────────────────────────

  it("(8) una pieza inventada da 400 sin fila y sin Aura", async () => {
    const a = await adult();

    // Sin ningún validador registrado, `week` no existe para el servidor.
    const unregistered = await post(a.token, {
      kind: "week",
      ref: 20250106,
      event: "shared",
    });
    expect(unregistered.statusCode).toBe(400);
    // `month` no tiene validador; `year` y `achievement` si, pero ref 1 esta mal formado para ambos (225, 226).
    for (const kind of ["month", "year", "achievement"] as const) {
      const res = await post(a.token, { kind, ref: 1, event: "shared" });
      expect(res.statusCode, kind).toBe(400);
    }
    // Tipo fuera del catálogo y ref de la invitación que no es 0.
    expect(
      (await post(a.token, { kind: "otro", ref: 0, event: "shared" }))
        .statusCode,
    ).toBe(400);
    expect(
      (await post(a.token, { kind: "invite", ref: 7, event: "shared" }))
        .statusCode,
    ).toBe(400);

    // Con `week` registrado, un ref que no es el de esta semana tampoco vale.
    const ref = fakeWeek();
    const wrongRef = await post(a.token, {
      kind: "week",
      ref: ref + 1,
      event: "shared",
    });
    expect(wrongRef.statusCode).toBe(400);

    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  it("(8b) una pieza real pero de otro alumno da 400 y no registra ni acredita nada", async () => {
    const owner = await adult();
    const intruder = await adult();
    const fake = registerFakeMonthOwnedBy(owner.id);
    unregisters.push(fake.unregister);

    const denied = await post(intruder.token, {
      kind: "month",
      ref: fake.ref,
      event: "shared",
    });
    expect(denied.statusCode).toBe(400);
    expect(await countSharePieces(app, intruder.id)).toBe(0);
    expect(await readShareLedger(app, intruder.id)).toHaveLength(0);

    // La dueña sí la comparte.
    const ok = await post(owner.token, {
      kind: "month",
      ref: fake.ref,
      event: "shared",
    });
    expect(ok.statusCode).toBe(200);
    expect(awarded(ok)).toBe(2);
    expect(await readShareLedger(app, owner.id)).toHaveLength(1);
  });

  it("(8c) el monto lo decide el servidor: un campo extra en el body no cambia el crédito", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const res = await post(a.token, {
      kind: "week",
      ref,
      event: "shared",
      amount: 5000,
      auraAmount: 5000,
    });
    // Fastify quita los campos extra del body: lo que importa es el efecto.
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(2);
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
  });

  // ─── (9) Aura apagada ─────────────────────────────────────────────────────

  it("(9) con el Aura apagada shared da 0, deja la marca y no deja libro", async () => {
    const ref = fakeWeek();
    const a = await adult();
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const res = await post(a.token, { kind: "week", ref, event: "shared" });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(0);
    const row = await readSharePiece(app, a.id, "week", ref);
    expect(row?.firstSharedAt).toBeInstanceOf(Date);
    expect(row?.shareCount).toBe(1);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (10) canal ───────────────────────────────────────────────────────────

  it("(10) shared_result guarda el canal y un canal con caracteres raros da 400", async () => {
    const a = await adult();
    await post(a.token, { kind: "invite", ref: 0, event: "shared" });
    const ok = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared_result",
      target: "com.instagram.android",
    });
    expect(ok.statusCode).toBe(200);
    expect(awarded(ok)).toBe(0);
    expect((await readSharePiece(app, a.id, "invite", 0))?.lastTarget).toBe(
      "com.instagram.android",
    );

    const bad = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared_result",
      target: "<script>",
    });
    expect(bad.statusCode).toBe(400);
    expect((await readSharePiece(app, a.id, "invite", 0))?.lastTarget).toBe(
      "com.instagram.android",
    );
  });

  it("(10b) el canal es opcional: shared sin canal acredita igual", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const res = await post(a.token, { kind: "week", ref, event: "shared" });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(2);
    expect(
      (await readSharePiece(app, a.id, "week", ref))?.lastTarget,
    ).toBeNull();
  });

  it("(10c) shared_result sin fila previa no crea nada", async () => {
    const a = await adult();
    const res = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared_result",
      target: "com.whatsapp",
    });
    expect(res.statusCode).toBe(200);
    expect(await countSharePieces(app, a.id)).toBe(0);
  });

  // ─── (11) un id ajeno en el body ──────────────────────────────────────────

  it("(11) un userId de otro alumno en el body no lo afecta", async () => {
    const ref = fakeWeek();
    const a = await adult();
    const b = await adult();
    const res = await post(a.token, {
      kind: "week",
      ref,
      event: "shared",
      userId: b.id,
    });
    // Fastify quita el campo extra (200): lo que importa es que B no recibió nada.
    expect([200, 400]).toContain(res.statusCode);
    expect(await countSharePieces(app, b.id)).toBe(0);
    expect(await readShareLedger(app, b.id)).toHaveLength(0);
    expect(await countSharePieces(app, a.id)).toBe(1);
  });

  // ─── (12) segundo gimnasio ────────────────────────────────────────────────

  it("(12) un alumno del segundo gimnasio deja su fila en su gimnasio y el primero no la ve", async () => {
    const socio = gym2.socios[0];
    const res = await post(socio.token, {
      kind: "invite",
      ref: 0,
      event: "opened",
    });
    expect(res.statusCode).toBe(200);

    const own = await readSharePiece(app, socio.id, "invite", 0, {
      tenantId: TENANT_DOS,
    });
    expect(own?.tenantId).toBe(TENANT_DOS);
    const seenFromFirst = await readSharePiece(
      app,
      socio.id,
      "invite",
      0,
      SHARE_CTX,
    );
    expect(seenFromFirst).toBeUndefined();
  });

  // ─── (13) staff ───────────────────────────────────────────────────────────

  it("(13) un coach recibe 403 y no deja fila", async () => {
    const email = `share-coach-ev-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: "staffpass223",
      firstName: "Coach",
      lastName: "Eventos",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass223");
    const res = await post(token, { kind: "invite", ref: 0, event: "opened" });
    expect(res.statusCode).toBe(403);
    expect(await countSharePieces(app, coachId)).toBe(0);
  });

  // ─── (14) con qué salió la pieza: foto, video o fondo ─────────────────────

  it("(14) shared con foto guarda 'photo' y deja el fondo en NULL aunque llegue uno", async () => {
    const a = await adult();
    const res = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "photo",
      background: "anillas",
    });
    expect(res.statusCode).toBe(200);
    const row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBe("photo");
    expect(row?.lastBackground).toBeNull();
  });

  it("(14b) shared sin foto guarda 'none' con su fondo, y un video guarda 'video'", async () => {
    const a = await adult();
    const none = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "none",
      background: "templo",
    });
    expect(none.statusCode).toBe(200);
    let row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBe("none");
    expect(row?.lastBackground).toBe("templo");

    // El siguiente compartido de la misma pieza sale con video: pisa el medio y
    // limpia el fondo del anterior.
    const video = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "video",
    });
    expect(video.statusCode).toBe(200);
    row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBe("video");
    expect(row?.lastBackground).toBeNull();
    expect(row?.shareCount).toBe(2);
  });

  it("(14c) una app que no manda el dato no pisa lo que había, y sin dato nunca queda NULL", async () => {
    const a = await adult();
    const first = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(first.statusCode).toBe(200);
    let row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBeNull();
    expect(row?.lastBackground).toBeNull();

    await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "none",
      background: "barra",
    });
    const old = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
    });
    expect(old.statusCode).toBe(200);
    row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBe("none");
    expect(row?.lastBackground).toBe("barra");
    expect(row?.shareCount).toBe(3);
  });

  it("(14d) un medio fuera de la lista o un fondo con caracteres raros dan 400 y no registran", async () => {
    const a = await adult();
    const badMedia = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "gif",
    });
    expect(badMedia.statusCode).toBe(400);
    const badBackground = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "none",
      background: "<script>",
    });
    expect(badBackground.statusCode).toBe(400);
    const longBackground = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "none",
      background: "a".repeat(21),
    });
    expect(longBackground.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
  });

  it("(14e) el dato solo se guarda con shared: opened y shared_result lo ignoran", async () => {
    const a = await adult();
    await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "opened",
      media: "photo",
    });
    let row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBeNull();

    await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared",
      media: "none",
      background: "anillas",
    });
    const result = await post(a.token, {
      kind: "invite",
      ref: 0,
      event: "shared_result",
      target: "com.whatsapp",
      media: "video",
    });
    expect(result.statusCode).toBe(200);
    row = await readSharePiece(app, a.id, "invite", 0);
    expect(row?.lastMedia).toBe("none");
    expect(row?.lastBackground).toBe("anillas");
    expect(row?.lastTarget).toBe("com.whatsapp");
  });
});
