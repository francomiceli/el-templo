/**
 * Horarios muestra la foto de cada alumno en la lista de la clase (pedido de
 * Franco, 2026-12-10).
 *
 * Los dos rosters de Horarios traen `photoUrl` por fila:
 *   - vista de hoy/pasado (`GET /api/admin/attendance/slot/:scheduleId/:date`),
 *   - vista futura (`GET /api/admin/scheduling/schedules/:scheduleId/detail`).
 *
 * Regla = la de la ficha del admin (`resolveStaffListPhotos`): la foto cargada
 * por el staff (`users.photo_url`) gana; si no hay, la propia APROBADA del
 * alumno (`member_photos`, origen `alumno`), firmada. Nunca una pendiente ni
 * una rechazada. NO depende del consentimiento de la comunidad: eso decide lo
 * que ven los compañeros, no el staff. Via `app.inject` para ejercitar la
 * serialización (fast-json-stringify descarta lo no declarado).
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import {
  createTestApp,
  createTestMember,
  createStaffUser,
  cleanAllTestData,
  dateOffsetStr,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  seedSecondTenant,
  limpiarSegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  branchToday,
  insertActivityWithSchedule,
  insertAttendance,
  insertBooking,
} from "../fixtures/wellhub-personas";
import { mockPrivateMedia } from "../conquer/_helpers";
import {
  seedMemberPhoto,
  setUserPhotoUrl,
} from "../members/_profile-photo-helpers";

const BRANCH_ID = 1;
const FICHA_URL = "https://pub-test.r2.dev/members/photos/ficha-del-staff.jpg";

function firmada(storageKey: string): string {
  return `https://r2.test/get/${storageKey}`;
}

interface RosterBody {
  members: Array<{ memberId: number; photoUrl?: string | null }>;
}

interface DetailBody {
  bookings: Array<{ memberId: number; photoUrl?: string | null }>;
}

type Row = { memberId: number; photoUrl?: string | null };

describe("Horarios: foto de cada alumno en el roster", () => {
  let app: FastifyInstance;
  let coachToken: string;
  let adminToken: string;
  let today: string;
  let futuro: string;
  let scheduleId: number;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    mockPrivateMedia();
    today = await branchToday(app, BRANCH_ID);
    futuro = dateOffsetStr(7);
    ({ scheduleId } = await insertActivityWithSchedule(app, {
      branchId: BRANCH_ID,
    }));
    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const coachEmail = `coach-fotos-${suffix}@test.com`;
    await createStaffUser(app, {
      email: coachEmail,
      password: "coachpass123",
      firstName: "Pilar",
      lastName: "Profe",
      role: "coach",
      branchId: BRANCH_ID,
    });
    coachToken = await getAuthToken(app, coachEmail, "coachpass123");
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function getRoster(token: string): Promise<RosterBody> {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/attendance/slot/${scheduleId}/${today}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    return JSON.parse(res.body) as RosterBody;
  }

  async function getDetail(token: string): Promise<DetailBody> {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/scheduling/schedules/${scheduleId}/detail?date=${futuro}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    return JSON.parse(res.body) as DetailBody;
  }

  /** Alumno con reserva hoy (roster) y en la fecha futura (detalle). */
  async function alumnoReservado(): Promise<number> {
    const member = await createTestMember(app, { branchId: BRANCH_ID });
    await insertBooking(app, {
      memberId: member.id,
      scheduleId,
      bookingDate: today,
    });
    await insertBooking(app, {
      memberId: member.id,
      scheduleId,
      bookingDate: futuro,
    });
    return member.id;
  }

  /** La fila del alumno en cada vista; falla si no está. */
  async function filas(
    token: string,
    memberId: number,
  ): Promise<{ hoy: Row; futura: Row }> {
    const roster = await getRoster(token);
    const detail = await getDetail(token);
    const hoy = roster.members.find((m) => m.memberId === memberId);
    const futura = detail.bookings.find((b) => b.memberId === memberId);
    if (!hoy || !futura) throw new Error("el alumno no está en el roster");
    return { hoy, futura };
  }

  async function ponerPerfil(
    userId: number,
    values: Partial<typeof schema.memberProfiles.$inferInsert>,
  ): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues({ tenantId: 1 }, { userId, ...values }))
      .onDuplicateKeyUpdate({ set: values });
  }

  it("alumno con foto propia aprobada y sin foto de ficha: viaja firmada en las dos vistas", async () => {
    const memberId = await alumnoReservado();
    const foto = await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBe(firmada(foto.storageKey));
    expect(futura.photoUrl).toBe(firmada(foto.storageKey));
  });

  it("la foto de ficha (users.photo_url) gana sobre la propia aprobada", async () => {
    const memberId = await alumnoReservado();
    await setUserPhotoUrl(app, memberId, FICHA_URL);
    await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBe(FICHA_URL);
    expect(futura.photoUrl).toBe(FICHA_URL);
  });

  it("una foto propia pendiente no se muestra: photoUrl en null", async () => {
    const memberId = await alumnoReservado();
    await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "pendiente",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBeNull();
    expect(futura.photoUrl).toBeNull();
  });

  it("una foto propia rechazada no se muestra: photoUrl en null", async () => {
    const memberId = await alumnoReservado();
    await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "rechazada",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBeNull();
    expect(futura.photoUrl).toBeNull();
  });

  it("alumno sin ninguna foto: la clave photoUrl viaja en las dos vistas con null", async () => {
    const memberId = await alumnoReservado();

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy).toHaveProperty("photoUrl", null);
    expect(futura).toHaveProperty("photoUrl", null);
  });

  it("el espejo de la ficha (origen 'ficha') no cuenta como foto propia", async () => {
    const memberId = await alumnoReservado();
    await seedMemberPhoto(app, memberId, {
      origin: "ficha",
      status: "aprobada",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBeNull();
    expect(futura.photoUrl).toBeNull();
  });

  it("sin consentimiento de la comunidad el staff igual ve la foto propia aprobada", async () => {
    // Diferencia con la regla de la comunidad (`pickCommunityPhotos`): el
    // "no acepto" y el "Quitar" esconden la foto a los compañeros, no al staff,
    // que ya la ve en la ficha.
    const memberId = await alumnoReservado();
    await ponerPerfil(memberId, {
      communityConsent: "no_acepto",
      communityFichaHiddenAt: new Date(),
    });
    const foto = await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
    });

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBe(firmada(foto.storageKey));
    expect(futura.photoUrl).toBe(firmada(foto.storageKey));
  });

  it("con dos fotos propias aprobadas gana la más reciente (id más alto)", async () => {
    const memberId = await alumnoReservado();
    const vieja = await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
      storageKey: `test/roster-fotos/${memberId}-vieja.jpg`,
    });
    const nueva = await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
      storageKey: `test/roster-fotos/${memberId}-nueva.jpg`,
    });
    expect(nueva.id).toBeGreaterThan(vieja.id);

    const { hoy, futura } = await filas(coachToken, memberId);

    expect(hoy.photoUrl).toBe(firmada(nueva.storageKey));
    expect(futura.photoUrl).toBe(firmada(nueva.storageKey));
  });

  it("alumno presente sin reserva (walk-in) con foto aprobada: la lista de hoy trae su foto", async () => {
    const walkIn = await createTestMember(app, { branchId: BRANCH_ID });
    const sinFoto = await createTestMember(app, { branchId: BRANCH_ID });
    const foto = await seedMemberPhoto(app, walkIn.id, {
      origin: "alumno",
      status: "aprobada",
    });
    for (const member of [walkIn, sinFoto]) {
      await insertAttendance(app, {
        memberId: member.id,
        branchId: BRANCH_ID,
        scheduleId,
        sessionDate: today,
        source: "qr",
      });
    }

    const roster = await getRoster(coachToken);

    const fotos = new Map(roster.members.map((m) => [m.memberId, m.photoUrl]));
    expect(fotos.get(walkIn.id)).toBe(firmada(foto.storageKey));
    expect(fotos.get(sinFoto.id)).toBeNull();
  });

  it("cada alumno recibe la suya cuando la lista mezcla fotos de ficha, propias y ninguna", async () => {
    const conFicha = await alumnoReservado();
    const conPropia = await alumnoReservado();
    const sinNada = await alumnoReservado();
    await setUserPhotoUrl(app, conFicha, FICHA_URL);
    const foto = await seedMemberPhoto(app, conPropia, {
      origin: "alumno",
      status: "aprobada",
    });

    const roster = await getRoster(coachToken);
    const detail = await getDetail(coachToken);

    const esperado = new Map<number, string | null>([
      [conFicha, FICHA_URL],
      [conPropia, firmada(foto.storageKey)],
      [sinNada, null],
    ]);
    for (const [memberId, url] of esperado) {
      expect(
        roster.members.find((m) => m.memberId === memberId)?.photoUrl,
      ).toBe(url);
      expect(
        detail.bookings.find((b) => b.memberId === memberId)?.photoUrl,
      ).toBe(url);
    }
  });

  it("el admin también ve la foto, en las dos vistas", async () => {
    const memberId = await alumnoReservado();
    const foto = await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
    });

    const { hoy, futura } = await filas(adminToken, memberId);

    expect(hoy.photoUrl).toBe(firmada(foto.storageKey));
    expect(futura.photoUrl).toBe(firmada(foto.storageKey));
  });

  it("aislamiento: una foto aprobada estampada en otro gimnasio no aparece en el roster de El Templo", async () => {
    const gym2 = await seedSecondTenant(app);
    const memberId = await alumnoReservado();
    // Fila de foto del gimnasio 2 colgada del mismo user id: no es del tenant
    // del staff que consulta, así que no cuenta.
    await seedMemberPhoto(app, memberId, {
      origin: "alumno",
      status: "aprobada",
      ctx: { tenantId: TENANT_DOS },
    });
    await seedMemberPhoto(app, gym2.socios[0].id, {
      origin: "alumno",
      status: "aprobada",
      ctx: { tenantId: TENANT_DOS },
    });

    const { hoy, futura } = await filas(coachToken, memberId);
    const roster = await getRoster(coachToken);

    expect(hoy.photoUrl).toBeNull();
    expect(futura.photoUrl).toBeNull();
    expect(roster.members.some((m) => m.memberId === gym2.socios[0].id)).toBe(
      false,
    );
  });
});
