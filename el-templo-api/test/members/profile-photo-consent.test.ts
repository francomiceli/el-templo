/**
 * Fase 219.1 Plan 06 (VIS-08, D-16, D-17, DP-22, DP-23, DP-44): la foto que el
 * staff carga en la ficha solo les llega a los compañeros con "Acepto"; el
 * alumno ve SU foto como siempre (con `source` y `shared`) y la puede quitar
 * sin que se borre nada.
 *
 *   - pickCommunityPhotos / resolveCommunityPhotos (lo que ven los compañeros)
 *   - GET /api/auth/me (photo.source, photo.shared)
 *   - DELETE /api/members/profile-photo/ficha
 *
 * Integración contra el MySQL de tests. Usuarios SIEMPRE con fábricas.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  pickCommunityPhotos,
  resolveCommunityPhotos,
} from "../../src/modules/members/profile-photo-service";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import { mockPrivateMedia } from "../conquer/_helpers";
import {
  FOTO_PUBLIC_URL,
  photoRowById,
  readUserPhotoUrl,
  seedMemberPhoto,
  setUserPhotoUrl,
} from "./_profile-photo-helpers";

const CTX: TenantContext = { tenantId: 1 };
const FICHA_URL = "/api/members/profile-photo/ficha";

interface MeBody {
  photoUrl: string | null;
  photo: {
    url: string | null;
    status: "none" | "pendiente" | "aprobada" | "rechazada";
    source: "propia" | "ficha" | null;
    shared: boolean;
  };
}

let app: FastifyInstance;

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function readMe(token: string): Promise<MeBody> {
  const res = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: auth(token),
  });
  expect(res.statusCode).toBe(200);
  return res.json<MeBody>();
}

function quitarFicha(token: string) {
  return app.inject({
    method: "DELETE",
    url: FICHA_URL,
    headers: auth(token),
  });
}

/** Alumno con foto de ficha: `photo_url` vigente y su espejo privado aprobado. */
async function alumnoConFicha(): Promise<{
  id: number;
  token: string;
  publicUrl: string;
  mirrorId: number;
}> {
  const m = await createTestMember(app);
  const publicUrl = `${FOTO_PUBLIC_URL}/members/photos/${m.id}-1700000000000.jpg`;
  await setUserPhotoUrl(app, m.id, publicUrl);
  const mirror = await seedMemberPhoto(app, m.id, {
    origin: "ficha",
    status: "aprobada",
    sourceUrl: publicUrl,
  });
  return { id: m.id, token: m.token, publicUrl, mirrorId: mirror.id };
}

async function responder(
  userId: number,
  answer: "acepto" | "no_acepto",
): Promise<void> {
  const cols =
    answer === "acepto"
      ? {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
          communityConsent: answer,
          communityConsentVersion: "v1",
        }
      : {
          communityGeneral: false,
          communityConsent: answer,
          communityConsentVersion: "v1",
        };
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(CTX, { userId, ...cols }))
    .onDuplicateKeyUpdate({ set: cols });
}

async function perfilDe(userId: number) {
  const [row] = await app.db
    .select()
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, CTX),
        eq(schema.memberProfiles.userId, userId),
      ),
    );
  return row ?? null;
}

beforeAll(async () => {
  app = await createTestApp();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("foto de ficha y consentimiento (219.1-06)", () => {
  it("(a) sin respuesta: los compañeros no la ven, pero /me la muestra con source ficha y shared false (D-17, DP-44)", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();

    expect((await pickCommunityPhotos(app, CTX, [a.id])).size).toBe(0);
    expect((await resolveCommunityPhotos(app, CTX, [a.id])).size).toBe(0);

    const me = await readMe(a.token);
    expect(me.photo.url).not.toBeNull();
    expect(me.photoUrl).toBe(me.photo.url);
    expect(me.photo.source).toBe("ficha");
    expect(me.photo.shared).toBe(false);
    expect(me.photo.status).toBe("aprobada");
  });

  it("(b) con 'acepto': los compañeros la ven con source ficha y /me dice shared true (D-16)", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    await responder(a.id, "acepto");

    const picked = await pickCommunityPhotos(app, CTX, [a.id]);
    expect(picked.get(a.id)?.source).toBe("ficha");
    expect(picked.get(a.id)?.id).toBe(a.mirrorId);
    expect((await resolveCommunityPhotos(app, CTX, [a.id])).get(a.id)).toEqual(
      expect.objectContaining({ photoId: a.mirrorId }),
    );

    const me = await readMe(a.token);
    expect(me.photo.source).toBe("ficha");
    expect(me.photo.shared).toBe(true);
    expect(me.photo.status).toBe("aprobada");
  });

  it("(c) 'no_acepto' y después prende el general en Perfil: aparece sin la foto de ficha (DP-23)", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    await responder(a.id, "no_acepto");
    await app.db
      .update(schema.memberProfiles)
      .set({ communityGeneral: true })
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, a.id),
        ),
      );

    expect((await pickCommunityPhotos(app, CTX, [a.id])).size).toBe(0);
    const me = await readMe(a.token);
    expect(me.photo.source).toBe("ficha");
    expect(me.photo.shared).toBe(false);
  });

  it("(d) con 'acepto' y foto propia aprobada: gana la propia (source propia, shared true) y 'Quitar' la deja intacta", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    await responder(a.id, "acepto");
    const propia = await seedMemberPhoto(app, a.id, { status: "aprobada" });

    const picked = await pickCommunityPhotos(app, CTX, [a.id]);
    expect(picked.get(a.id)?.id).toBe(propia.id);
    expect(picked.get(a.id)?.source).toBe("propia");
    const me = await readMe(a.token);
    expect(me.photo.source).toBe("propia");
    expect(me.photo.shared).toBe(true);

    // "Quitar" es la ruta de la ficha: no toca la foto propia.
    expect((await quitarFicha(a.token)).statusCode).toBe(204);
    expect((await photoRowById(app, propia.id)).status).toBe("aprobada");
    expect((await pickCommunityPhotos(app, CTX, [a.id])).get(a.id)?.id).toBe(
      propia.id,
    );
  });

  it("(e) 'Quitar': oculta la de ficha sin borrar nada, es idempotente y vale para una foto nueva del staff (DP-22)", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    await responder(a.id, "acepto");
    expect((await pickCommunityPhotos(app, CTX, [a.id])).size).toBe(1);

    const res = await quitarFicha(a.token);

    expect(res.statusCode).toBe(204);
    expect((await pickCommunityPhotos(app, CTX, [a.id])).size).toBe(0);
    const me = await readMe(a.token);
    expect(me.photo.url).toBeNull();
    expect(me.photo.source).toBeNull();
    expect(me.photo.shared).toBe(false);
    // No se borra nada: ni users.photo_url ni el espejo.
    expect(await readUserPhotoUrl(app, a.id)).toBe(a.publicUrl);
    expect((await photoRowById(app, a.mirrorId)).status).toBe("aprobada");
    const marca = (await perfilDe(a.id))?.communityFichaHiddenAt ?? null;
    expect(marca).not.toBeNull();
    // Quitar no cambia lo que respondió ni el historial de consentimiento.
    expect((await perfilDe(a.id))?.communityConsent).toBe("acepto");
    const historial = await app.db
      .select({ id: schema.communityConsentLog.id })
      .from(schema.communityConsentLog)
      .where(
        and(
          tenantWhere(schema.communityConsentLog, CTX),
          eq(schema.communityConsentLog.userId, a.id),
        ),
      );
    expect(historial).toHaveLength(0);

    // Idempotente: otro DELETE responde igual y conserva la primera marca.
    expect((await quitarFicha(a.token)).statusCode).toBe(204);
    expect((await perfilDe(a.id))?.communityFichaHiddenAt?.getTime()).toBe(
      marca?.getTime(),
    );

    // El staff carga otra foto y se siembra su espejo: tampoco se muestra.
    const nueva = `${FOTO_PUBLIC_URL}/members/photos/${a.id}-1700000009999.jpg`;
    await setUserPhotoUrl(app, a.id, nueva);
    await seedMemberPhoto(app, a.id, {
      origin: "ficha",
      status: "aprobada",
      sourceUrl: nueva,
    });
    expect((await pickCommunityPhotos(app, CTX, [a.id])).size).toBe(0);
    const despues = await readMe(a.token);
    expect(despues.photo.url).toBeNull();
    expect(despues.photo.source).toBeNull();
  });

  it("(e2) 'Quitar' sin fila de perfil previa crea la marca (alumno que nunca respondió)", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    // El registro puede haber creado la fila: se parte sin ella.
    await app.db
      .delete(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, a.id),
        ),
      );
    expect(await perfilDe(a.id)).toBeNull();

    expect((await quitarFicha(a.token)).statusCode).toBe(204);

    expect((await perfilDe(a.id))?.communityFichaHiddenAt).not.toBeNull();
    const me = await readMe(a.token);
    expect(me.photo.url).toBeNull();
    expect(me.photo.source).toBeNull();
  });

  it("(f) el DELETE de una alumna no cambia nada de otra: solo vale la del token", async () => {
    mockPrivateMedia();
    const a = await alumnoConFicha();
    const b = await alumnoConFicha();
    await responder(a.id, "acepto");
    await responder(b.id, "acepto");

    expect((await quitarFicha(a.token)).statusCode).toBe(204);

    const picked = await pickCommunityPhotos(app, CTX, [a.id, b.id]);
    expect(picked.has(a.id)).toBe(false);
    expect(picked.get(b.id)?.source).toBe("ficha");
    expect((await perfilDe(b.id))?.communityFichaHiddenAt ?? null).toBeNull();
  });

  it("sin token: 401", async () => {
    const res = await app.inject({ method: "DELETE", url: FICHA_URL });
    expect(res.statusCode).toBe(401);
  });
});
