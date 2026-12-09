/**
 * Fase 223 Plan 02 — código de invitación NOMBRE-APELLIDO (D-26), alias del
 * código anterior (D-28) e invitaciones ya activadas que no cambian de dueño
 * (D-27).
 *
 * Integración contra MySQL real. Cada alumno nace por el registro (que ya le
 * asigna un código) y el helper `newMember` lo deja "sin código" para ejercitar
 * la generación. Fechas siempre relativas a hoy. Ningún `users.id` escrito a
 * mano: todos salen del registro.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp, getAuthToken, cleanAllTestData } from "../helpers";
import { createMember } from "../subscriptions/_helpers";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  TENANT_TEMPLO,
} from "../fixtures/second-tenant";
import {
  createActiveSub,
  createInvitedUser,
  createMembershipPlan,
  createTrialPlan,
  ensurePhysicalBranch,
  fixtureCtx,
  resetInvitationSettings,
} from "../invitations/_helpers";
import { insertPartner } from "../referral-partners/_helpers";
import * as schema from "../../src/db/schema";
import { ReferralService } from "../../src/modules/referrals/service";
import type { ReferralOverview } from "../../src/modules/referrals/types";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const PASSWORD = "pass123456";
const OLD_FORMAT = /^[A-Z]{1,4}-[A-Z0-9]{4}$/;

let app: FastifyInstance;
let service: ReferralService;
let seq = 0;

beforeAll(async () => {
  app = await createTestApp();
  service = new ReferralService(app.db, app.log);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

type UserPatch = Partial<typeof schema.users.$inferInsert>;

/** UPDATE directo sobre `users` del gimnasio de El Templo. */
async function patchUser(
  userId: number,
  values: UserPatch,
  ctx: TenantContext = CTX,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set(values)
    .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));
}

async function readCodes(
  userId: number,
): Promise<{ code: string | null; legacy: string | null }> {
  const [row] = await app.db
    .select({
      code: schema.users.referralCode,
      legacy: schema.users.referralCodeLegacy,
    })
    .from(schema.users)
    .where(and(tenantWhere(schema.users, CTX), eq(schema.users.id, userId)));
  return row;
}

/**
 * Alumno registrado por la API y dejado SIN código ni alias, para que la
 * primera llamada a `generateReferralCode` sea la que asigna.
 */
async function newMember(
  firstName: string,
  lastName: string,
  extra: UserPatch = {},
): Promise<{ id: number; email: string }> {
  seq += 1;
  const email = `cn-${Date.now().toString(36)}-${seq}@test.com`;
  // El registro exige apellido: se registra con uno provisorio y después se
  // fija el real (puede ser vacío o de otro alfabeto, casos que prueban el
  // camino de reserva).
  const member = await createMember(app, {
    email,
    firstName,
    lastName: "Provisorio",
  });
  await patchUser(member.id, {
    lastName,
    referralCode: null,
    referralCodeLegacy: null,
    ...extra,
  });
  return { id: member.id, email };
}

function todayAr(): string {
  return todayInTz("America/Argentina/Buenos_Aires");
}

/** Fecha de nacimiento de alguien de unos 10 años (menor), relativa a hoy. */
function minorBirthDate(): string {
  return addDays(todayAr(), -3650);
}

/** Fecha de nacimiento de un adulto de unos 30 años, relativa a hoy. */
function adultBirthDate(): string {
  return addDays(todayAr(), -365 * 30);
}

describe("generateReferralCode — código por nombre (D-26)", () => {
  it("1. adulto con nombre y apellido recibe NOMBRE-APELLIDO y la 2da llamada devuelve lo mismo", async () => {
    const member = await newMember("Franco", "Miceli", {
      dateOfBirth: adultBirthDate(),
    });

    const first = await service.generateReferralCode(CTX, member.id);
    const second = await service.generateReferralCode(CTX, member.id);

    expect(first).toBe("FRANCO-MICELI");
    expect(second).toBe(first);
  });

  it("2. un alumno con código viejo pasa al código por nombre, el alias queda y los dos resuelven al mismo alumno", async () => {
    const member = await newMember("Laura", "Gomez");
    await patchUser(member.id, {
      referralCode: "TEST-AB12",
      referralCodeLegacy: "TEST-AB12",
    });

    const code = await service.generateReferralCode(CTX, member.id);

    expect(code).toBe("LAURA-GOMEZ");
    expect(await readCodes(member.id)).toEqual({
      code: "LAURA-GOMEZ",
      legacy: "TEST-AB12",
    });
    expect(await service.resolveReferralCode(CTX, "LAURA-GOMEZ")).toBe(
      member.id,
    );
    expect(await service.resolveReferralCode(CTX, "TEST-AB12")).toBe(member.id);
  });

  it("3. tres alumnos con el mismo nombre y apellido reciben ANA-PAZ, ANA-PAZ-2 y ANA-PAZ-3", async () => {
    const a = await newMember("Ana", "Paz");
    const b = await newMember("Ana", "Paz");
    const c = await newMember("Ana", "Paz");

    const codes = [
      await service.generateReferralCode(CTX, a.id),
      await service.generateReferralCode(CTX, b.id),
      await service.generateReferralCode(CTX, c.id),
    ];

    expect(codes).toEqual(["ANA-PAZ", "ANA-PAZ-2", "ANA-PAZ-3"]);
  });

  it("4. sin tildes ni eñe: José Muñoz da JOSE-MUNOZ (pasa por la base)", async () => {
    const member = await newMember("José", "Muñoz");

    expect(await service.generateReferralCode(CTX, member.id)).toBe(
      "JOSE-MUNOZ",
    );
  });

  it("5. un menor conserva el formato viejo y su alias queda igual al código", async () => {
    const member = await newMember("Mateo", "Gomez", {
      dateOfBirth: minorBirthDate(),
    });

    const code = await service.generateReferralCode(CTX, member.id);

    expect(code).toMatch(OLD_FORMAT);
    expect(code.startsWith("MATE-")).toBe(true);
    expect(await readCodes(member.id)).toEqual({ code, legacy: code });
  });

  it("6. un menor que ya tenía código por nombre vuelve al formato viejo al cargarle la fecha", async () => {
    const member = await newMember("Lucia", "Rios");
    const named = await service.generateReferralCode(CTX, member.id);
    expect(named).toBe("LUCIA-RIOS");

    await patchUser(member.id, { dateOfBirth: minorBirthDate() });
    const back = await service.generateReferralCode(CTX, member.id);

    expect(back).toMatch(OLD_FORMAT);
    expect(back).not.toBe(named);
    // Privacidad antes que continuidad: el código con su nombre completo deja de resolver.
    expect(await service.resolveReferralCode(CTX, named)).toBeNull();
    expect(await service.resolveReferralCode(CTX, back)).toBe(member.id);
  });

  it("6b. un menor con alias vuelve exactamente a su código anterior", async () => {
    const member = await newMember("Bruno", "Diaz");
    await patchUser(member.id, {
      referralCode: "BRUN-OLD1",
      referralCodeLegacy: "BRUN-OLD1",
    });
    expect(await service.generateReferralCode(CTX, member.id)).toBe(
      "BRUNO-DIAZ",
    );

    await patchUser(member.id, { dateOfBirth: minorBirthDate() });
    const back = await service.generateReferralCode(CTX, member.id);

    expect(back).toBe("BRUN-OLD1");
    expect(await readCodes(member.id)).toEqual({
      code: "BRUN-OLD1",
      legacy: "BRUN-OLD1",
    });
  });

  it("7. un alumno sin apellido recibe formato viejo y, al cargarle el apellido, pasa al código por nombre con el viejo como alias", async () => {
    const member = await newMember("Sofia", "", {});

    const old = await service.generateReferralCode(CTX, member.id);
    expect(old).toMatch(OLD_FORMAT);
    // El código de formato viejo es idempotente mientras siga sin apellido.
    expect(await service.generateReferralCode(CTX, member.id)).toBe(old);

    await patchUser(member.id, { lastName: "Perez" });
    const named = await service.generateReferralCode(CTX, member.id);

    expect(named).toBe("SOFIA-PEREZ");
    expect(await readCodes(member.id)).toEqual({ code: named, legacy: old });
    expect(await service.resolveReferralCode(CTX, old)).toBe(member.id);
    expect(await service.resolveReferralCode(CTX, named)).toBe(member.id);
  });

  it("7b. un adulto con código por nombre que se queda sin apellido usable lo conserva", async () => {
    const member = await newMember("Diego", "Luna");
    const named = await service.generateReferralCode(CTX, member.id);
    expect(named).toBe("DIEGO-LUNA");

    await patchUser(member.id, { lastName: "" });

    expect(await service.generateReferralCode(CTX, member.id)).toBe(named);
  });

  it("7c. un apellido solo en otro alfabeto no da código por nombre y conserva el formato viejo", async () => {
    const member = await newMember("Wei", "王");

    const code = await service.generateReferralCode(CTX, member.id);

    expect(code).toMatch(OLD_FORMAT);
  });

  it("8. ante un empate gana el código vigente sobre el alias de otro alumno", async () => {
    const a = await newMember("Marta", "Vega");
    const b = await newMember("Pablo", "Soto");
    await patchUser(a.id, { referralCode: "SHARED-X1" });
    await patchUser(b.id, {
      referralCode: "PABL-0001",
      referralCodeLegacy: "SHARED-X1",
    });

    expect(await service.resolveReferralCode(CTX, "SHARED-X1")).toBe(a.id);
    expect(await service.resolveReferralCode(CTX, "PABL-0001")).toBe(b.id);
  });

  it("9. un código por nombre no toma el alias de otro alumno", async () => {
    const newcomer = await newMember("Ana", "Paz");
    const other = await newMember("Ruben", "Ibarra");
    await patchUser(other.id, {
      referralCode: "RUBE-0001",
      referralCodeLegacy: "ANA-PAZ",
    });

    expect(await service.generateReferralCode(CTX, newcomer.id)).toBe(
      "ANA-PAZ-2",
    );
    // El link viejo de `other` sigue llegando a `other`.
    expect(await service.resolveReferralCode(CTX, "ANA-PAZ")).toBe(other.id);
  });

  it("9b. un código por nombre no toma el código vigente de otro alumno de formato viejo", async () => {
    const newcomer = await newMember("Ana", "Paz");
    const other = await newMember("Ruben", "Ibarra");
    await patchUser(other.id, { referralCode: "ANA-PAZ" });

    expect(await service.generateReferralCode(CTX, newcomer.id)).toBe(
      "ANA-PAZ-2",
    );
  });

  it("10. D-27: tras el renombre la invitación activada sigue atada al mismo invitador y el invitado sigue en su lista", async () => {
    const ctx = fixtureCtx(app);
    await resetInvitationSettings(ctx);
    const branch = await ensurePhysicalBranch(ctx, "AR");
    const trialPlan = await createTrialPlan(ctx);
    const membershipPlan = await createMembershipPlan(ctx);
    const inviter = await createMember(app, {
      email: "cn-inviter@test.com",
      firstName: "Valeria",
      lastName: "Sosa",
      branchId: branch.id,
    });
    await createActiveSub(ctx, {
      userId: inviter.id,
      planId: membershipPlan.id,
      branchId: branch.id,
      pricePaid: 10000,
    });
    await patchUser(inviter.id, {
      referralCode: "VALE-OLD1",
      referralCodeLegacy: "VALE-OLD1",
    });
    const invited = await createInvitedUser(
      ctx,
      {
        branchId: branch.id,
        today: todayInTz(branch.timezone),
        trialPlanId: trialPlan.id,
        membershipPlanId: membershipPlan.id,
      },
      inviter.id,
    );

    const token = await getAuthToken(app, "cn-inviter@test.com", PASSWORD);
    const res = await app.inject({
      method: "GET",
      url: "/api/members/referrals",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as ReferralOverview;
    expect(body.referralCode).toBe("VALERIA-SOSA");
    expect(body.invitations.invitees.map((i) => i.userId)).toContain(
      invited.userId,
    );
    const [row] = await app.db
      .select({ inviterId: schema.invitations.inviterId })
      .from(schema.invitations)
      .where(
        and(
          tenantWhere(schema.invitations, CTX),
          eq(schema.invitations.id, invited.invitationId),
        ),
      );
    expect(row.inviterId).toBe(inviter.id);
    // El link viejo sigue llevando al mismo invitador.
    expect(await service.resolveReferralCode(CTX, "VALE-OLD1")).toBe(
      inviter.id,
    );
  });

  it("11. aislamiento: el alias de un alumno de otro gimnasio no resuelve con el ctx de El Templo", async () => {
    const gym2 = await seedSecondTenant(app);
    const dos: TenantContext = { tenantId: gym2.tenantId };
    await patchUser(
      gym2.socios[0].id,
      { referralCode: "OTRO-0001", referralCodeLegacy: "ZETA-AAAA" },
      dos,
    );

    expect(await service.resolveReferralCode(CTX, "ZETA-AAAA")).toBeNull();
    expect(await service.resolveReferralCode(dos, "ZETA-AAAA")).toBe(
      gym2.socios[0].id,
    );
  });

  it("11b. un homónimo de otro gimnasio no corre el sufijo en El Templo", async () => {
    const gym2 = await seedSecondTenant(app);
    const dos: TenantContext = { tenantId: gym2.tenantId };
    await patchUser(
      gym2.socios[0].id,
      { referralCode: "ANA-PAZ", referralCodeLegacy: "ANA-PAZ" },
      dos,
    );
    const member = await newMember("Ana", "Paz");

    expect(await service.generateReferralCode(CTX, member.id)).toBe("ANA-PAZ");
  });

  it("12. con homónimos de nombres largos todos los códigos miden 24 o menos", async () => {
    const members = [
      await newMember("Maximiliano", "Fernandezlargo"),
      await newMember("Maximiliano", "Fernandezlargo"),
      await newMember("Maximiliano", "Fernandezlargo"),
    ];

    for (const member of members) {
      const code = await service.generateReferralCode(CTX, member.id);
      expect(code).toMatch(/^[A-Z0-9-]{1,24}$/);
    }
  });

  it("13. GET /api/members/referrals devuelve el código por nombre y un inviteUrl que lo lleva", async () => {
    const member = await newMember("Camila", "Torres");
    const token = await getAuthToken(app, member.email, PASSWORD);

    const res = await app.inject({
      method: "GET",
      url: "/api/members/referrals",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as ReferralOverview;
    expect(body.referralCode).toBe("CAMILA-TORRES");
    expect(body.invitations.inviteUrl).toMatch(
      new RegExp(`/invitacion/${body.referralCode}$`),
    );
  });

  it("14. un código de formato viejo no toma el alias de otro alumno", async () => {
    const owner = await newMember("Alfa", "Uno");
    await patchUser(owner.id, {
      referralCode: "ALFA-UNO",
      referralCodeLegacy: "TEST-AAAA",
    });
    const sinApellido = await newMember("Test", "");
    let call = 0;
    const forced = new ReferralService(app.db, app.log, () =>
      call++ === 0 ? "AAAA" : "BBBB",
    );

    const code = await forced.generateReferralCode(CTX, sinApellido.id);

    expect(code).toBe("TEST-BBBB");
    expect(await service.resolveReferralCode(CTX, "TEST-AAAA")).toBe(owner.id);
  });

  it("14b. un código de formato viejo no toma el código vigente de otro alumno", async () => {
    const owner = await newMember("Alfa", "Uno");
    await patchUser(owner.id, { referralCode: "TEST-AAAA" });
    const sinApellido = await newMember("Test", "");
    let call = 0;
    const forced = new ReferralService(app.db, app.log, () =>
      call++ === 0 ? "AAAA" : "BBBB",
    );

    expect(await forced.generateReferralCode(CTX, sinApellido.id)).toBe(
      "TEST-BBBB",
    );
  });
});

describe("generateReferralCode — códigos de partner (T-223-05)", () => {
  it("15. un código por nombre no coincide con un partner del gimnasio, tampoco sin contar el guion", async () => {
    await insertPartner(app, { code: "ANAPAZ" });
    const member = await newMember("Ana", "Paz");

    // ANA-PAZ sin guion es ANAPAZ: se salta. ANA-PAZ-2 sin guion es ANAPAZ2.
    expect(await service.generateReferralCode(CTX, member.id)).toBe(
      "ANA-PAZ-2",
    );
  });

  it("16. un código de formato viejo no coincide con un partner del gimnasio, tampoco sin contar el guion", async () => {
    await insertPartner(app, { code: "TESTAAAA" });
    const sinApellido = await newMember("Test", "");
    let call = 0;
    const forced = new ReferralService(app.db, app.log, () =>
      call++ === 0 ? "AAAA" : "BBBB",
    );

    expect(await forced.generateReferralCode(CTX, sinApellido.id)).toBe(
      "TEST-BBBB",
    );
  });

  it("17. el código de un partner de otro gimnasio no bloquea el código por nombre", async () => {
    const gym2 = await seedSecondTenant(app);
    await insertPartner(app, {
      code: "ANAPAZ",
      tenantId: gym2.tenantId,
      branchId: gym2.branchId,
    });
    const member = await newMember("Ana", "Paz");

    expect(await service.generateReferralCode(CTX, member.id)).toBe("ANA-PAZ");
  });
});
