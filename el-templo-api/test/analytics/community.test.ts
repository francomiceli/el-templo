/**
 * Analíticas → pestaña "Comunidad": `GET /api/admin/analytics/community`.
 *
 * Cubre permisos, los cuatro bloques con datos sembrados (visible / oculto /
 * sin responder / menor, foto aprobada y pendiente, regalos vigentes y
 * anulados, entregas de El Templo, encuentros con en lista / espera / baja,
 * Ágora y aperturas de lista), el filtro por sede y por rango, y que la
 * respuesta NO trae nombres ni ids de alumnos.
 *
 * Las fechas son relativas a hoy en la zona de la sede (nunca fijas) y las
 * personas salen de las fábricas (ningún id de usuario fijo).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestPlan,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { mondayOf } from "../../src/modules/analytics/community-service";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import {
  ENC_CTX,
  localToday,
  ownerToken,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
  seedSchedule,
} from "../encuentros/_fixtures";
import { seedGift } from "../aura/_gift-fixtures";

const URL = "/api/admin/analytics/community";
const TZ = "America/Argentina/Buenos_Aires";

interface Comunidad {
  participation: {
    activeMembers: number;
    appearing: number;
    hidden: number;
    minors: number;
    consentPending: number;
    photosApproved: number;
    photosPending: number;
  };
  aura: {
    weeks: Array<{
      weekStart: string;
      studentGifts: number;
      coachGifts: number;
      grants: number;
      grantsAura: number;
      givers: number;
      receivers: number;
    }>;
    totals: {
      studentGifts: number;
      coachGifts: number;
      grants: number;
      grantsAura: number;
      givers: number;
      receivers: number;
    };
  };
  encuentros: Array<{
    title: string;
    date: string;
    cancelled: boolean;
    going: number;
    waiting: number;
    left: number;
    capacity: number | null;
  }>;
  agora: {
    visitedLast7Days: number;
    visitedLast30Days: number;
    listOpeners: number;
  };
}

let app: FastifyInstance;
let ownerTok: string;
let adminSedeTok: string;
let today: string;
let from: string;
let to: string;
let branchA: number;
let branchB: number;
let visible: { id: number; token: string };
let oculto: { id: number; token: string };
let sinResponder: { id: number; token: string };
let menor: { id: number; token: string };
let enBSede: { id: number; token: string };

function diasAtras(dias: number): Date {
  return new Date(Date.now() - dias * 86_400_000);
}

async function perfil(
  userId: number,
  set: Partial<typeof schema.memberProfiles.$inferInsert>,
): Promise<void> {
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(ENC_CTX, { userId, ...set }))
    .onDuplicateKeyUpdate({ set });
}

async function get(
  token: string | null,
  query: Record<string, string> = {},
): Promise<{ status: number; body: Comunidad; raw: string }> {
  const params = new URLSearchParams({ dateFrom: from, dateTo: to, ...query });
  const res = await app.inject({
    method: "GET",
    url: `${URL}?${params.toString()}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return {
    status: res.statusCode,
    body:
      res.statusCode === 200 ? (res.json() as Comunidad) : ({} as Comunidad),
    raw: res.body,
  };
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  ownerTok = await ownerToken(app);
  today = localToday(TZ);
  from = addDays(today, -30);
  to = addDays(today, 30);

  const u = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const crearSede = async (nombre: string): Promise<number> => {
    const [row] = await app.db
      .insert(schema.branches)
      .values({
        name: `Comunidad ${nombre} ${u}`,
        code: `CM${nombre}-${u}`.slice(0, 20),
        country: "AR",
        isActive: true,
        timezone: TZ,
        isVirtual: false,
      })
      .$returningId();
    return row.id;
  };
  branchA = await crearSede("A");
  branchB = await crearSede("B");

  const adminEmail = `admin-sede-com-${u}@test.local`;
  await createStaffUser(app, {
    email: adminEmail,
    password: "pass123456",
    firstName: "Admin",
    lastName: "Sede",
    role: "admin_sede",
    branchId: branchA,
  });
  adminSedeTok = await getAuthToken(app, adminEmail, "pass123456");
  const coachEmail = `coach-com-${u}@test.local`;
  const coachId = await createStaffUser(app, {
    email: coachEmail,
    password: "pass123456",
    firstName: "Coach",
    lastName: "Comunidad",
    role: "coach",
    branchId: branchA,
  });

  const plan = await createTestPlan(app, ownerTok, {
    name: `Plan comunidad ${u}`,
  });
  visible = await seedMemberWithPlan(app, {
    branchId: branchA,
    planId: plan.id,
  });
  oculto = await seedMemberWithPlan(app, {
    branchId: branchA,
    planId: plan.id,
  });
  sinResponder = await seedMemberWithPlan(app, {
    branchId: branchA,
    planId: plan.id,
  });
  menor = await seedMemberWithPlan(app, { branchId: branchA, planId: plan.id });
  enBSede = await seedMemberWithPlan(app, {
    branchId: branchB,
    planId: plan.id,
  });
  // Sin plan en vigor: no es alumno activo, aunque haya entrado a Ágora.
  const sinPlan = await seedMemberWithPlan(app, {
    branchId: branchA,
    planId: plan.id,
  });
  await app.db
    .update(schema.subscriptions)
    .set({ status: "cancelled" })
    .where(
      and(
        tenantWhere(schema.subscriptions, ENC_CTX),
        eq(schema.subscriptions.userId, sinPlan.id),
      ),
    );

  // Consentimiento y visibilidad.
  const respondio = {
    communityConsent: "acepto" as const,
    communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
    communityConsentAt: new Date(),
  };
  await perfil(visible.id, { ...respondio, agoraSeenAt: diasAtras(3) });
  await perfil(oculto.id, {
    communityConsent: "no_acepto",
    communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
    communityConsentAt: new Date(),
    communityGeneral: false,
    agoraSeenAt: diasAtras(20),
  });
  await perfil(enBSede.id, { agoraSeenAt: diasAtras(2) });
  await perfil(sinPlan.id, { agoraSeenAt: diasAtras(1) });
  // `sinResponder` y `menor` no tienen perfil: sin respuesta y sin Ágora.
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: addDays(today, -365 * 10) })
    .where(
      and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, menor.id)),
    );

  // Fotos: una aprobada, una pendiente de revisión.
  await app.db.insert(schema.memberPhotos).values([
    tenantValues(ENC_CTX, {
      userId: visible.id,
      storageKey: `comunidad/${u}-a.jpg`,
      status: "aprobada" as const,
    }),
    tenantValues(ENC_CTX, {
      userId: sinResponder.id,
      storageKey: `comunidad/${u}-p.jpg`,
      status: "pendiente" as const,
    }),
  ]);

  // Regalos: de alumno, de profe y anulado (este NO cuenta); más uno de la
  // sede B y uno fuera de rango.
  const regalo = (
    over: Partial<Parameters<typeof seedGift>[1]> &
      Pick<Parameters<typeof seedGift>[1], "giverUserId" | "receiverUserId">,
  ) =>
    seedGift(app, {
      branchId: branchA,
      scheduleId: null,
      sessionDate: today,
      ...over,
    });
  await regalo({ giverUserId: visible.id, receiverUserId: sinResponder.id });
  await regalo({ giverUserId: oculto.id, receiverUserId: visible.id });
  await regalo({
    giverUserId: coachId,
    receiverUserId: visible.id,
    giverKind: "profe",
  });
  await regalo({
    giverUserId: visible.id,
    receiverUserId: oculto.id,
    status: "anulado",
  });
  await regalo({
    giverUserId: visible.id,
    receiverUserId: sinResponder.id,
    sessionDate: addDays(today, -8),
  });
  await regalo({
    giverUserId: visible.id,
    receiverUserId: sinResponder.id,
    sessionDate: addDays(today, -60),
  });
  await regalo({
    giverUserId: enBSede.id,
    receiverUserId: sinResponder.id,
    branchId: branchB,
  });

  // Entregas de El Templo: vigente, anulada y una de la sede B.
  await app.db.insert(schema.auraGrants).values([
    tenantValues(ENC_CTX, {
      batchKey: randomUUID(),
      userId: visible.id,
      amount: 5,
      reason: "Entrega vigente",
    }),
    tenantValues(ENC_CTX, {
      batchKey: randomUUID(),
      userId: visible.id,
      amount: 100,
      reason: "Entrega anulada",
      status: "anulado" as const,
    }),
    tenantValues(ENC_CTX, {
      batchKey: randomUUID(),
      userId: enBSede.id,
      amount: 3,
      reason: "Entrega de la otra sede",
    }),
  ]);

  // Encuentros: uno dentro del rango y otro fuera.
  const dentro = await seedEncuentro(app, {
    dates: [addDays(today, 5)],
    title: "Encuentro dentro del rango",
    capacity: 10,
  });
  const fuera = await seedEncuentro(app, {
    dates: [addDays(today, 90)],
    title: "Encuentro fuera del rango",
  });
  const encuentroId = dentro.encuentroIds[0];
  await seedInscripcion(app, {
    encuentroId,
    userId: visible.id,
    status: "asiste",
  });
  await seedInscripcion(app, {
    encuentroId,
    userId: sinResponder.id,
    status: "asiste",
  });
  await seedInscripcion(app, {
    encuentroId,
    userId: enBSede.id,
    status: "asiste",
  });
  await seedInscripcion(app, {
    encuentroId,
    userId: oculto.id,
    status: "espera",
    waitlistPosition: 1,
  });
  await seedInscripcion(app, {
    encuentroId,
    userId: menor.id,
    status: "baja",
  });
  await seedInscripcion(app, {
    encuentroId: fuera.encuentroIds[0],
    userId: visible.id,
    status: "asiste",
  });

  // Aperturas de la lista de "quién va a su clase".
  const { scheduleId } = await seedSchedule(app, {
    branchId: branchA,
    dayOfWeek: 1,
  });
  await app.db.insert(schema.communityListOpens).values([
    tenantValues(ENC_CTX, {
      userId: visible.id,
      scheduleId,
      sessionDate: today,
    }),
    tenantValues(ENC_CTX, {
      userId: visible.id,
      scheduleId,
      sessionDate: addDays(today, -1),
    }),
    tenantValues(ENC_CTX, {
      userId: sinResponder.id,
      scheduleId,
      sessionDate: today,
    }),
    tenantValues(ENC_CTX, {
      userId: enBSede.id,
      scheduleId,
      sessionDate: today,
    }),
    tenantValues(ENC_CTX, {
      userId: oculto.id,
      scheduleId,
      sessionDate: addDays(today, -60),
    }),
  ]);
}, 120_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await app.db
    .delete(schema.branches)
    .where(inArray(schema.branches.id, [branchA, branchB]))
    .catch(() => undefined);
  await app.close();
});

describe("GET /api/admin/analytics/community — permisos", () => {
  it("sin token da 401", async () => {
    expect((await get(null)).status).toBe(401);
  });

  it("un alumno recibe 403", async () => {
    expect((await get(visible.token)).status).toBe(403);
  });

  it("el dueño recibe 200", async () => {
    expect((await get(ownerTok, { branchId: String(branchA) })).status).toBe(
      200,
    );
  });

  it("admin_sede: su sede da 200 y otra sede da 403 BRANCH_OUT_OF_SCOPE", async () => {
    const propia = await get(adminSedeTok, { branchId: String(branchA) });
    expect(propia.status, propia.raw).toBe(200);
    expect(propia.body.participation.activeMembers).toBe(4);

    const ajena = await get(adminSedeTok, { branchId: String(branchB) });
    expect(ajena.status).toBe(403);
    expect(JSON.parse(ajena.raw).code).toBe("BRANCH_OUT_OF_SCOPE");
  });
});

describe("GET /api/admin/analytics/community — sede A", () => {
  let a: Comunidad;
  beforeAll(async () => {
    a = (await get(ownerTok, { branchId: String(branchA) })).body;
  });

  it("participación: aparecen, ocultos, menores y sin responder", () => {
    expect(a.participation).toMatchObject({
      // visible, oculto, sinResponder y menor; sin plan no cuenta.
      activeMembers: 4,
      appearing: 2,
      hidden: 1,
      minors: 1,
      // Solo `sinResponder` (el menor no responde el cartel).
      consentPending: 1,
      photosApproved: 1,
      photosPending: 1,
    });
  });

  it("Aura: cuenta regalos vigentes de alumnos y de profes; ignora anulados, otra sede y fuera de rango", () => {
    expect(a.aura.totals).toMatchObject({
      studentGifts: 3,
      coachGifts: 1,
      grants: 1,
      grantsAura: 5,
      givers: 2,
      receivers: 2,
    });
    const semanaHoy = a.aura.weeks.find((w) => w.weekStart === mondayOf(today));
    expect(semanaHoy).toMatchObject({
      studentGifts: 2,
      coachGifts: 1,
      givers: 2,
      receivers: 2,
    });
    // El rango completo trae también las semanas sin movimiento, en orden.
    const inicios = a.aura.weeks.map((w) => w.weekStart);
    expect(inicios).toEqual([...inicios].sort());
    expect(inicios[0]).toBe(mondayOf(from));
  });

  it("encuentros: en lista, espera, bajas y cupo; deja afuera el que está fuera del rango", () => {
    expect(a.encuentros).toHaveLength(1);
    // Con filtro de sede los anotados son igual el total del encuentro (de
    // todas las sedes): 2 de la sede A y 1 de la sede B.
    expect(a.encuentros[0]).toMatchObject({
      title: "Encuentro dentro del rango",
      date: addDays(today, 5),
      cancelled: false,
      going: 3,
      waiting: 1,
      left: 1,
      capacity: 10,
    });
  });

  it("Ágora: visitas de los últimos 7 y 30 días y aperturas de la lista", () => {
    // visible (hace 3 días) y oculto (hace 20 días); sinPlan no cuenta.
    expect(a.agora).toEqual({
      visitedLast7Days: 1,
      visitedLast30Days: 2,
      listOpeners: 2,
    });
  });
});

describe("GET /api/admin/analytics/community — otra sede, todas las sedes y rango", () => {
  it("la sede B ve solo lo suyo", async () => {
    const { body } = await get(ownerTok, { branchId: String(branchB) });
    expect(body.participation).toMatchObject({
      activeMembers: 1,
      appearing: 1,
      hidden: 0,
      minors: 0,
      consentPending: 1,
      photosApproved: 0,
      photosPending: 0,
    });
    expect(body.aura.totals).toMatchObject({
      studentGifts: 1,
      coachGifts: 0,
      grants: 1,
      grantsAura: 3,
    });
    // Los anotados son el total del encuentro: filtrar por sede no los baja.
    expect(body.encuentros[0]).toMatchObject({ going: 3, waiting: 1, left: 1 });
    expect(body.agora).toEqual({
      visitedLast7Days: 1,
      visitedLast30Days: 1,
      listOpeners: 1,
    });
  });

  it("sin sede suma las sedes del alcance y cuenta una persona una sola vez", async () => {
    const { body } = await get(ownerTok);
    expect(body.participation.activeMembers).toBeGreaterThanOrEqual(5);
    expect(body.encuentros[0]).toMatchObject({ going: 3, waiting: 1, left: 1 });
    expect(body.aura.totals.grantsAura).toBeGreaterThanOrEqual(8);
  });

  it("un rango que no incluye nada devuelve ceros y listas vacías", async () => {
    const { body } = await get(ownerTok, {
      branchId: String(branchA),
      dateFrom: addDays(today, 200),
      dateTo: addDays(today, 230),
    });
    expect(body.encuentros).toEqual([]);
    expect(body.aura.totals).toMatchObject({
      studentGifts: 0,
      coachGifts: 0,
      grants: 0,
      grantsAura: 0,
      givers: 0,
      receivers: 0,
    });
    expect(body.agora.listOpeners).toBe(0);
  });
});

describe("GET /api/admin/analytics/community — privacidad", () => {
  it("la respuesta no trae nombres, mails ni ids de alumnos ni motivos de regalo", async () => {
    const { raw } = await get(ownerTok, { branchId: String(branchA) });
    for (const persona of [visible, oculto, sinResponder, menor]) {
      expect(raw).not.toContain(`"userId"`);
      expect(raw).not.toContain(`"id":${persona.id},`);
    }
    for (const prohibido of [
      "firstName",
      "lastName",
      "email",
      "reason",
      "Entrega vigente",
      "Alumno",
    ]) {
      expect(raw).not.toContain(prohibido);
    }
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual([
      "agora",
      "aura",
      "encuentros",
      "participation",
    ]);
  });
});
