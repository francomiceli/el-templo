// Fase 223, plan 06 — GET /api/members/share/context contra MySQL real.
//
// Casos:
//   (1)  Sin token: 401.
//   (2)  Adulto sin pieza: elegible, código con guion, link base sin query, sin oferta de Aura y
//        exactamente las seis claves.
//   (3)  Adulto con invite/0: el link lleva los cuatro utm; la invitación no suma Aura.
//   (4)  Menor: no elegible, todo en null, y su código en la base no cambió.
//   (5)  Sin fecha de nacimiento: elegible (D-20).
//   (6)  Adulto oculto de la comunidad: elegible, con código y link (D-21).
//   (7)  Staff (coach): no elegible.
//   (8)  Cuenta de Instagram de la sede: vacía o la cargada.
//   (9)  Sesiones gratis por invitación: las del plan Invitación del país de la sede.
//   (10) Pieza que no existe: 400 (tipo sin validador, ref ajeno, tipo inventado, kind sin ref).
//   (11) Oferta de Aura de una pieza con monto: 2, null tras compartirla y null con Aura apagado.
//   (12) Un alumno del segundo gimnasio recibe el código y la sede del suyo, nunca los del primero.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/context.test.ts --hookTimeout=480000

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
import { getInvitationAccessesPerCountry } from "../../src/modules/referrals/invitation-settings";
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
  clearDob,
  hideFromCommunity,
  makeAdultWithDob,
  makeMinor,
  registerFakeWeek,
  setBranchHandle,
} from "./_helpers";

const BASE = "/api/members/share";
const CONTEXT_KEYS = [
  "accessesPerInvitation",
  "auraOffer",
  "code",
  "eligible",
  "instagramHandle",
  "shareUrl",
];

interface ContextBody {
  eligible: boolean;
  code: string | null;
  shareUrl: string | null;
  instagramHandle: string | null;
  accessesPerInvitation: number | null;
  auraOffer: number | null;
}

describe("Compartir: contexto del alumno (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let branchCountry: string;
  let addrSeq = 0;
  let memberSeq = 0;
  let unregister: (() => void) | null = null;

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
      .select({ id: schema.branches.id, country: schema.branches.country })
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
    branchCountry = branch.country;
  });

  afterEach(async () => {
    if (unregister) {
      unregister();
      unregister = null;
    }
    await restoreTemploFlags(app);
    // `cleanAllTestData` no limpia `branches`: se devuelve la cuenta a NULL.
    await setBranchHandle(app, branchId, null);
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
  async function call(token: string | null, query = "") {
    addrSeq += 1;
    return app.inject({
      method: "GET",
      url: `${BASE}/context${query}`,
      remoteAddress: `10.223.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  function bodyOf(res: { body: string }): ContextBody {
    return JSON.parse(res.body) as ContextBody;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Contexto",
      lastName: `Compartir${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  async function codeInDb(userId: number): Promise<string | null> {
    const [row] = await app.db
      .select({ code: schema.users.referralCode })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
      )
      .limit(1);
    return row?.code ?? null;
  }

  // ─── (1) sin token ────────────────────────────────────────────────────────

  it("(1) sin token da 401", async () => {
    expect((await call(null)).statusCode).toBe(401);
  });

  // ─── (2) adulto sin pieza ─────────────────────────────────────────────────

  it("(2) un adulto sin pieza recibe código con guion y el link base, con las seis claves", async () => {
    const a = await adult();
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(Object.keys(body).sort()).toEqual(CONTEXT_KEYS);
    expect(body.eligible).toBe(true);
    expect(body.code).not.toBeNull();
    expect(body.code).toContain("-");
    expect(body.shareUrl).not.toBeNull();
    expect(
      body.shareUrl?.endsWith(
        `/invitacion/${encodeURIComponent(body.code ?? "")}`,
      ),
    ).toBe(true);
    expect(body.shareUrl).not.toContain("?");
    expect(body.auraOffer).toBeNull();
  });

  // ─── (3) invite/0 ─────────────────────────────────────────────────────────

  it("(3) con invite/0 el link lleva los cuatro utm y no ofrece Aura", async () => {
    const a = await adult();
    const res = await call(a.token, "?kind=invite&ref=0");
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.shareUrl).toContain(
      "utm_source=app&utm_medium=compartir&utm_campaign=invite&utm_content=invite-0",
    );
    expect(body.auraOffer).toBeNull();
  });

  // ─── (4) menor ────────────────────────────────────────────────────────────

  it("(4) un menor no es elegible, no recibe ningún dato y su código no cambia", async () => {
    const a = await adult();
    await makeMinor(app, a.id);
    const before = await codeInDb(a.id);
    const res = await call(a.token, "?kind=invite&ref=0");
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({
      eligible: false,
      code: null,
      shareUrl: null,
      instagramHandle: null,
      accessesPerInvitation: null,
      auraOffer: null,
    });
    expect(await codeInDb(a.id)).toBe(before);
  });

  // ─── (5) sin fecha de nacimiento ──────────────────────────────────────────

  it("(5) un alumno sin fecha de nacimiento cuenta como adulto (D-20)", async () => {
    const a = await adult();
    await clearDob(app, a.id);
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.eligible).toBe(true);
    expect(body.code).not.toBeNull();
  });

  // ─── (6) oculto de la comunidad ───────────────────────────────────────────

  it("(6) un adulto oculto de la comunidad comparte como cualquiera (D-21)", async () => {
    const a = await adult();
    await hideFromCommunity(app, a.id);
    const res = await call(a.token, "?kind=invite&ref=0");
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.eligible).toBe(true);
    expect(body.code).not.toBeNull();
    expect(body.shareUrl).not.toBeNull();
  });

  // ─── (7) staff ────────────────────────────────────────────────────────────

  it("(7) un coach no es elegible", async () => {
    const email = `share-coach-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "staffpass223",
      firstName: "Coach",
      lastName: "Compartir",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass223");
    const res = await call(token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.eligible).toBe(false);
    expect(body.code).toBeNull();
    expect(body.shareUrl).toBeNull();
  });

  // ─── (8) cuenta de Instagram ──────────────────────────────────────────────

  it("(8) la cuenta de Instagram es la de la sede del alumno y puede venir vacía", async () => {
    const a = await adult();
    expect(bodyOf(await call(a.token)).instagramHandle).toBeNull();
    await setBranchHandle(app, branchId, "eltemplomdp");
    expect(bodyOf(await call(a.token)).instagramHandle).toBe("eltemplomdp");
  });

  it("(8b) la sede virtual también nombra su cuenta (Franco, 2026-12-15: el alumno online etiqueta la cuenta de su país)", async () => {
    const [virtual] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, SHARE_CTX),
          eq(schema.branches.isVirtual, true),
        ),
      )
      .limit(1);
    expect(virtual, "el gimnasio 1 no tiene sede virtual").toBeDefined();
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId: virtual.id,
      firstName: "Contexto",
      lastName: `Online${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    try {
      expect(bodyOf(await call(member.token)).instagramHandle).toBeNull();
      await setBranchHandle(app, virtual.id, "eltemplomdp");
      expect(bodyOf(await call(member.token)).instagramHandle).toBe(
        "eltemplomdp",
      );
    } finally {
      await setBranchHandle(app, virtual.id, null);
    }
  });

  // ─── (9) sesiones gratis por invitación ───────────────────────────────────

  it("(9) las sesiones gratis salen del plan Invitación del país de la sede", async () => {
    const a = await adult();
    const perCountry = await getInvitationAccessesPerCountry(app.db, SHARE_CTX);
    const expected =
      branchCountry === "AR" || branchCountry === "ES"
        ? perCountry[branchCountry]
        : null;
    expect(bodyOf(await call(a.token)).accessesPerInvitation).toBe(expected);
  });

  // ─── (10) pieza que no existe ─────────────────────────────────────────────

  it("(10) una pieza que no existe da 400", async () => {
    const a = await adult();
    // Tipo del catálogo pero sin validador registrado.
    expect((await call(a.token, "?kind=week&ref=20250106")).statusCode).toBe(
      400,
    );
    // Tipo registrado con una referencia que no le corresponde.
    expect((await call(a.token, "?kind=invite&ref=5")).statusCode).toBe(400);
    // Tipo inventado: lo rechaza el schema.
    expect((await call(a.token, "?kind=otro&ref=0")).statusCode).toBe(400);
    // Solo el tipo, o solo la referencia.
    expect((await call(a.token, "?kind=invite")).statusCode).toBe(400);
    expect((await call(a.token, "?ref=0")).statusCode).toBe(400);
  });

  // ─── (11) oferta de Aura ──────────────────────────────────────────────────

  it("(11) una pieza con monto ofrece 2, ya no tras compartirla, y nada con el Aura apagada", async () => {
    const fake = registerFakeWeek();
    unregister = fake.unregister;
    const a = await adult();
    const query = `?kind=week&ref=${fake.ref}`;

    expect(bodyOf(await call(a.token, query)).auraOffer).toBe(2);

    addrSeq += 1;
    const shared = await app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: `10.224.0.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${a.token}` },
      payload: { kind: "week", ref: fake.ref, event: "shared" },
    });
    expect(shared.statusCode).toBe(200);
    expect(bodyOf(await call(a.token, query)).auraOffer).toBeNull();

    // Otra alumna que no compartió todavía: con el Aura apagada tampoco hay oferta.
    const b = await adult();
    expect(bodyOf(await call(b.token, query)).auraOffer).toBe(2);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    expect(bodyOf(await call(b.token, query)).auraOffer).toBeNull();
  });

  // ─── (12) segundo gimnasio ────────────────────────────────────────────────

  it("(12) un alumno del segundo gimnasio recibe su propio código y no la cuenta del primero", async () => {
    await setBranchHandle(app, branchId, "eltemplomdp");
    const socio = gym2.socios[0];
    await app.db
      .update(schema.users)
      .set({ dateOfBirth: null })
      .where(
        and(
          tenantWhere(schema.users, { tenantId: TENANT_DOS }),
          eq(schema.users.id, socio.id),
        ),
      );
    const res = await call(socio.token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.eligible).toBe(true);
    expect(body.instagramHandle).toBeNull();
    expect(body.code).not.toBeNull();
    const [row] = await app.db
      .select({ tenantId: schema.users.tenantId })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, { tenantId: TENANT_DOS }),
          eq(schema.users.referralCode, body.code ?? ""),
        ),
      )
      .limit(1);
    expect(row?.tenantId).toBe(TENANT_DOS);
  });
});
