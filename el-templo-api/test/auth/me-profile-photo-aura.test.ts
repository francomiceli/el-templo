/**
 * Fase 220.1 (plan 05, D-13, DP-13) — `profilePhotoAuraAvailable` en `GET /api/auth/me`.
 *
 * La app muestra un "+5" en la zona de la foto solo a quien todavía puede cobrar el Aura de la foto
 * (la primera foto aprobada). El servidor lo dice con un booleano aparte de `photo`: `true` si el
 * gimnasio tiene `templo-gamification` prendido y el usuario NO tiene la fila del libro
 * `profile_photo` / `profile_photo` / referencia = su id. Si no, `false`. Nunca `undefined`.
 *
 * Como correrlo (un archivo por vez, tarda varios minutos):
 *   pnpm exec vitest run test/auth/me-profile-photo-aura.test.ts --hookTimeout=480000
 */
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
import {
  createTestApp,
  cleanAllTestData,
  createTestMember,
  createStaffUser,
  getAuthToken,
} from "../helpers";
import { setModuleFlag, restoreTemploFlags } from "../fixtures/module-flags";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { AuraService } from "../../src/modules/aura/service";
import { AURA_AMOUNTS } from "../../src/modules/aura/amounts";

let app: FastifyInstance;
let auraService: AuraService;

beforeAll(async () => {
  app = await createTestApp();
  auraService = new AuraService(app.db);
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

afterEach(async () => {
  await restoreTemploFlags(app);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await app.close();
});

interface MeBody {
  profilePhotoAuraAvailable?: unknown;
  auraEarned?: number | null;
}

async function getMe(
  token: string,
): Promise<{ statusCode: number; body: MeBody }> {
  const res = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: { authorization: `Bearer ${token}` },
  });
  return { statusCode: res.statusCode, body: res.json() as MeBody };
}

/** La MISMA llamada que usa el servicio de fotos al aprobar la primera foto. */
async function awardProfilePhoto(userId: number): Promise<void> {
  await auraService.award({
    userId,
    sourceType: "profile_photo",
    referenceType: "profile_photo",
    referenceId: userId,
    amount: AURA_AMOUNTS.profilePhoto,
    description: "Foto de perfil aprobada",
  });
}

describe("GET /api/auth/me — profilePhotoAuraAvailable (fase 220.1, D-13)", () => {
  it("caso 1: un alumno sin filas en el libro todavía puede cobrarla (true)", async () => {
    const member = await createTestMember(app);

    const res = await getMe(member.token);

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.profilePhotoAuraAvailable).toBe("boolean");
    expect(res.body.profilePhotoAuraAvailable).toBe(true);
  });

  it("caso 2: después de cobrarla ya no está disponible (false) y el Aura ganada la incluye", async () => {
    const member = await createTestMember(app);
    await awardProfilePhoto(member.id);

    const res = await getMe(member.token);

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.profilePhotoAuraAvailable).toBe("boolean");
    expect(res.body.profilePhotoAuraAvailable).toBe(false);
    expect(res.body.auraEarned).toBe(AURA_AMOUNTS.profilePhoto);
  });

  it("caso 3: que otro alumno la haya cobrado no cambia nada para este (true)", async () => {
    const other = await createTestMember(app);
    const member = await createTestMember(app);
    await awardProfilePhoto(other.id);

    const res = await getMe(member.token);

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.profilePhotoAuraAvailable).toBe("boolean");
    expect(res.body.profilePhotoAuraAvailable).toBe(true);
  });

  it("caso 4: con templo-gamification apagado viene false y auraEarned null", async () => {
    const member = await createTestMember(app);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);

    const res = await getMe(member.token);

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.profilePhotoAuraAvailable).toBe("boolean");
    expect(res.body.profilePhotoAuraAvailable).toBe(false);
    expect(res.body.auraEarned).toBeNull();
  });

  it("caso 5: una cuenta del staff también recibe el campo, como booleano", async () => {
    const email = `coach-photo-aura-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "coach-pass-123",
      firstName: "Coach",
      lastName: "Foto",
      role: "coach",
      branchId: 1,
    });
    const coachToken = await getAuthToken(app, email, "coach-pass-123");

    const res = await getMe(coachToken);

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.profilePhotoAuraAvailable).toBe("boolean");
  });
});
