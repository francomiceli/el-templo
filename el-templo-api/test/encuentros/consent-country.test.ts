/**
 * Fase 219.1 (plan 04, VIS-07 / DP-19) — un encuentro con anotados de dos
 * países: cada alumno ve nombres y caras solo de su país, y "cuántos van" sigue
 * contando a todos.
 *
 * Fase 221 (plan 06): un encuentro ya no convoca a sedes de dos países (D-22:
 * tiene UN país). El único modo en que dos países coinciden es la inscripción
 * viva de quien se anotó antes del cambio: el escenario siembra un encuentro de
 * Argentina con una inscripción viva de un alumno de España.
 *
 * Cobertura:
 *   (1) /:id/attendees: el alumno de Argentina ve solo a los de Argentina;
 *       `total` cuenta a todos y `hiddenCount` suma al de España.
 *   (2) Lo mismo al revés para el alumno de España.
 *   (3) /:id: `goingCount` 2 y `faces` sin la cara del otro país.
 *   (4) Un tercer alumno de Argentina ve a A y no a E.
 *   (5) Un encuentro de un solo país: quien tocó "No acepto" no aparece ni ve
 *       la lista (consentimiento en encuentros, D-19); el total cuenta a todos.
 *   Todas: ninguna respuesta lleva claves de dato personal.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/consent-country.test.ts --hookTimeout=480000
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import type {
  EncuentroAttendeesView,
  MemberEncuentro,
} from "../../src/modules/encuentros/schemas";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
} from "./_fixtures";

const BASE = "/api/members/encuentros";

/** Claves que nunca pueden salir en una lista de quiénes van (mismas que Reservas). */
const FORBIDDEN_KEYS = [
  "lastName",
  "phone",
  "email",
  "userId",
  "memberId",
  "role",
  "kind",
  "source",
  "isStaff",
  "branchId",
  "dateOfBirth",
] as const;

function assertNoForbiddenKeys(json: unknown, path = "$"): void {
  if (Array.isArray(json)) {
    json.forEach((item, i) => assertNoForbiddenKeys(item, `${path}[${i}]`));
    return;
  }
  if (json !== null && typeof json === "object") {
    for (const [key, value] of Object.entries(json)) {
      expect(
        (FORBIDDEN_KEYS as readonly string[]).includes(key),
        `clave prohibida "${key}" en ${path}`,
      ).toBe(false);
      assertNoForbiddenKeys(value, `${path}.${key}`);
    }
  }
}

interface Member {
  id: number;
  token: string;
  firstName: string;
}

let app: FastifyInstance;
let branchAr: number;
let branchEs: number;
let tz: string;
let planId: number | undefined;

function get(token: string, path: string) {
  return app.inject({
    method: "GET",
    url: `${BASE}${path}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function firstNameOf(userId: number): Promise<string> {
  const [row] = await app.db
    .select({ firstName: schema.users.firstName })
    .from(schema.users)
    .where(
      and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, userId)),
    );
  return row?.firstName ?? "";
}

/** Alumno adulto con plan que tocó "No acepto" (general apagado). */
async function decliningMember(branchId: number): Promise<Member> {
  const seeded = await seedMemberWithPlan(app, { branchId, planId });
  planId = seeded.planId;
  const set = {
    communityGeneral: false,
    communityConsent: "no_acepto" as const,
    communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
    communityConsentAt: new Date(),
  };
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(ENC_CTX, { userId: seeded.id, ...set }))
    .onDuplicateKeyUpdate({ set });
  return {
    id: seeded.id,
    token: seeded.token,
    firstName: await firstNameOf(seeded.id),
  };
}

/** Alumno adulto con plan y con "Acepto" guardado (las tres partes en 1). */
async function acceptedMember(branchId: number): Promise<Member> {
  const seeded = await seedMemberWithPlan(app, { branchId, planId });
  planId = seeded.planId;
  const set = {
    communityGeneral: true,
    communityVisible: true,
    communityOlimpo: true,
    communityConsent: "acepto" as const,
    communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
    communityConsentAt: new Date(),
  };
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(ENC_CTX, { userId: seeded.id, ...set }))
    .onDuplicateKeyUpdate({ set });
  return {
    id: seeded.id,
    token: seeded.token,
    firstName: await firstNameOf(seeded.id),
  };
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchAr = branch.id;
  tz = branch.timezone;
  const [{ id }] = await app.db
    .insert(schema.branches)
    .values({
      name: "Sede ES 219.1-04",
      code: "T2191-04-ES",
      country: "ES",
    })
    .$returningId();
  branchEs = id;
});

afterAll(async () => {
  // Los encuentros (sin cascada sobre la sede) caen primero con la limpieza.
  await cleanAllTestData(app);
  await app.db.delete(schema.branches).where(eq(schema.branches.id, branchEs));
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
  planId = undefined;
});

describe("encuentro con anotados de dos países (VIS-07, DP-19; 221 D-22)", () => {
  async function scenario() {
    const seed = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 6)],
      country: "AR",
    });
    const id = seed.encuentroIds[0];
    const a = await acceptedMember(branchAr);
    const e = await acceptedMember(branchEs);
    for (const m of [a, e]) {
      await seedInscripcion(app, {
        encuentroId: id,
        userId: m.id,
        status: "asiste",
      });
    }
    return { id, a, e };
  }

  it("(1) el alumno de Argentina ve solo a los de Argentina; el total cuenta a todos", async () => {
    const { id, a, e } = await scenario();

    const res = await get(a.token, `/${id}/attendees`);
    expect(res.statusCode, res.body).toBe(200);
    const view = res.json() as EncuentroAttendeesView;

    expect(view.canSeeList).toBe(true);
    expect(view.total).toBe(2);
    expect(view.attendees).toHaveLength(1);
    expect(view.attendees[0].isMe).toBe(true);
    expect(view.attendees[0].firstName).toBe(a.firstName);
    expect(view.attendees.map((x) => x.firstName)).not.toContain(e.firstName);
    expect(view.hiddenCount).toBe(1);
    assertNoForbiddenKeys(view);
  });

  it("(2) el alumno de España ve solo a los de España", async () => {
    const { id, a, e } = await scenario();

    const res = await get(e.token, `/${id}/attendees`);
    expect(res.statusCode, res.body).toBe(200);
    const view = res.json() as EncuentroAttendeesView;

    expect(view.total).toBe(2);
    expect(view.attendees).toHaveLength(1);
    expect(view.attendees[0].isMe).toBe(true);
    expect(view.attendees[0].firstName).toBe(e.firstName);
    expect(view.attendees.map((x) => x.firstName)).not.toContain(a.firstName);
    expect(view.hiddenCount).toBe(1);
    assertNoForbiddenKeys(view);
  });

  it("(3) la ficha cuenta a los dos pero sus caras no cruzan países", async () => {
    const { id, a, e } = await scenario();

    for (const [viewer, other] of [
      [a, e],
      [e, a],
    ] as const) {
      const res = await get(viewer.token, `/${id}`);
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as MemberEncuentro;
      expect(body.goingCount).toBe(2);
      expect(body.faces).toHaveLength(1);
      expect(body.faces[0].isMe).toBe(true);
      expect(body.faces.map((f) => f.firstName)).not.toContain(other.firstName);
      assertNoForbiddenKeys(body.faces);
    }
  });

  it("(4) un tercer alumno de Argentina ve a A y no a E", async () => {
    const { id, a, e } = await scenario();
    const third = await acceptedMember(branchAr);

    const res = await get(third.token, `/${id}/attendees`);
    expect(res.statusCode, res.body).toBe(200);
    const view = res.json() as EncuentroAttendeesView;

    expect(view.total).toBe(2);
    const names = view.attendees.map((x) => x.firstName);
    expect(names).toEqual([a.firstName]);
    expect(names).not.toContain(e.firstName);
    expect(view.hiddenCount).toBe(1);

    const ficha = (await get(third.token, `/${id}`)).json() as MemberEncuentro;
    expect(ficha.goingCount).toBe(2);
    expect(ficha.faces.map((f) => f.firstName)).toEqual([a.firstName]);
  });

  it("(5) en un encuentro de un solo país, quien tocó 'No acepto' no aparece y tampoco ve la lista; el total cuenta a todos (D-19)", async () => {
    const seed = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 6)],
      country: "AR",
    });
    const id = seed.encuentroIds[0];
    const a = await acceptedMember(branchAr);
    const n = await decliningMember(branchAr);
    for (const m of [a, n]) {
      await seedInscripcion(app, {
        encuentroId: id,
        userId: m.id,
        status: "asiste",
      });
    }

    const comoA = await get(a.token, `/${id}/attendees`);
    expect(comoA.statusCode, comoA.body).toBe(200);
    const viewA = comoA.json() as EncuentroAttendeesView;
    expect(viewA.canSeeList).toBe(true);
    expect(viewA.total).toBe(2);
    expect(viewA.attendees.map((x) => x.firstName)).toEqual([a.firstName]);
    expect(viewA.attendees.map((x) => x.firstName)).not.toContain(n.firstName);
    expect(viewA.hiddenCount).toBe(1);

    const fichaA = (await get(a.token, `/${id}`)).json() as MemberEncuentro;
    expect(fichaA.goingCount).toBe(2);
    expect(fichaA.faces.map((f) => f.firstName)).toEqual([a.firstName]);

    const comoN = await get(n.token, `/${id}/attendees`);
    expect(comoN.statusCode, comoN.body).toBe(200);
    const viewN = comoN.json() as EncuentroAttendeesView;
    expect(viewN.canSeeList).toBe(false);
    expect(viewN.total).toBe(2);
    expect(viewN.attendees).toHaveLength(0);
    assertNoForbiddenKeys(viewN);
  });
});
