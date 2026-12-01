/**
 * Encuentros (fase 221, plan 11) — `GET /api/members/encuentros/upcoming`, la
 * lista de próximos de Ágora, contra MySQL real (D-21 a D-24, Propuestas 8, 10 y
 * 24, DP-18).
 *
 * Cobertura:
 *   (1)  Todos los del país de cualquier sede, ordenados por fecha, hora e id.
 *   (2)  Cruce de países en los DOS sentidos.
 *   (3)  No llega uno que ya empezó; un cancelado llega solo a quien estaba
 *        anotado.
 *   (4)  Un "solo activos" no llega a un alumno no activo.
 *   (5)  Un encuentro con tres fechas ocupa tres elementos (Propuesta 10).
 *   (6)  Del equipo: lista vacía. Sin token: 401. Otro gimnasio: no llega.
 *   (7)  Cada `encuentro` es igual, campo por campo, al de `GET /:id`; cada
 *        elemento tiene solo `encuentro` e `isNew`.
 *   (8)  "Nuevo" (D-24): quien nunca entró, y después de `POST /seen`.
 *   (9)  Privacidad de las caras: un oculto, quien mira oculto y otro país.
 *   (10) La cantidad de consultas no crece con la cantidad de encuentros (DP-18).
 *
 * Fechas siempre relativas al día local de la sede y `createdAt` explícito en los
 * casos de "nuevo".
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/encuentros/agora-upcoming.test.ts --hookTimeout=480000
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
import { and, eq, inArray } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import type { MemberEncuentro } from "../../src/modules/encuentros/schemas";
import { restoreTemploFlags } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  ownerToken,
  seedActiveMember,
  seedBooking,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
  seedSchedule,
  setUserStatus,
} from "./_fixtures";

const BASE = "/api/members/encuentros";

/**
 * Claves que identifican a una persona. `branchId` y `kind` NO se buscan en toda
 * la respuesta porque son campos legítimos del encuentro (`place.branchId`,
 * `cover.kind`): ahí solo se revisan las caras.
 */
const PERSON_KEYS = [
  "lastName",
  "phone",
  "email",
  "userId",
  "memberId",
  "role",
  "source",
  "isStaff",
  "dateOfBirth",
] as const;
const PERSON_KEYS_IN_FACES = [
  ...PERSON_KEYS,
  "kind",
  "branchId",
  "aura",
] as const;

function assertNoKeys(json: unknown, keys: readonly string[], path = "$") {
  if (Array.isArray(json)) {
    json.forEach((item, i) => assertNoKeys(item, keys, `${path}[${i}]`));
    return;
  }
  if (json !== null && typeof json === "object") {
    for (const [key, value] of Object.entries(json)) {
      expect(keys.includes(key), `clave prohibida "${key}" en ${path}`).toBe(
        false,
      );
      assertNoKeys(value, keys, `${path}.${key}`);
    }
  }
}

interface UpcomingItem {
  encuentro: MemberEncuentro;
  isNew: boolean;
}
interface UpcomingResponse {
  items: UpcomingItem[];
  unseenCount: number;
}
interface Member {
  id: number;
  token: string;
}

let app: FastifyInstance;
let branchA: number;
/** Otra sede de Argentina (D-21: de cualquier sede del país). */
let branchB: number;
/** Sede de España. */
let branchEs: number;
let tz: string;
let calls = 0;

function auth(token: string) {
  // Cada pedido con su propio origen: los topes por IP no se pisan entre casos.
  calls += 1;
  return {
    headers: { authorization: `Bearer ${token}` },
    remoteAddress: `10.221.${Math.floor(calls / 250)}.${(calls % 250) + 1}`,
  };
}

function get(token: string, path: string) {
  return app.inject({ method: "GET", url: `${BASE}${path}`, ...auth(token) });
}

async function upcoming(token: string): Promise<UpcomingResponse> {
  const res = await get(token, "/upcoming");
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as UpcomingResponse;
}

async function detail(token: string, id: number): Promise<MemberEncuentro> {
  const res = await get(token, `/${id}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as MemberEncuentro;
}

function ids(list: UpcomingResponse): number[] {
  return list.items.map((item) => item.encuentro.id);
}

function newMember(branchId: number = branchA): Promise<Member> {
  return seedActiveMember(app, { branchId });
}

function memberWithPlan(branchId: number = branchA): Promise<Member> {
  return seedMemberWithPlan(app, { branchId });
}

/** Un instante pasado: el encuentro queda publicado ANTES de cualquier "visto" de hoy. */
function longAgo(): Date {
  return new Date(Date.now() - 60 * 60 * 1000);
}

/** Siembra las partes de la comunidad de un alumno. */
async function guardarPartes(
  userId: number,
  partes: { general?: boolean; attendees?: boolean },
): Promise<void> {
  const cols: { communityGeneral?: boolean; communityVisible?: boolean } = {};
  if (partes.general !== undefined) cols.communityGeneral = partes.general;
  if (partes.attendees !== undefined) cols.communityVisible = partes.attendees;
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(ENC_CTX, { userId, ...cols }))
    .onDuplicateKeyUpdate({ set: cols });
}

/** Perfil con "acepto" (las tres partes en 1), como un alumno de España que ya respondió. */
async function acceptProfile(userId: number): Promise<void> {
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
    .values(tenantValues(ENC_CTX, { userId, ...set }))
    .onDuplicateKeyUpdate({ set });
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

async function setEncuentro(
  id: number,
  set: Partial<typeof schema.encuentros.$inferInsert>,
): Promise<void> {
  await app.db
    .update(schema.encuentros)
    .set(set)
    .where(
      and(
        tenantWhere(schema.encuentros, ENC_CTX),
        eq(schema.encuentros.id, id),
      ),
    );
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchA = branch.id;
  tz = branch.timezone;
  const suffix = Date.now().toString(36).slice(-6);
  const [rowB] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede B upcoming ${suffix}`,
        code: `UB${suffix}`.slice(0, 20),
        country: "AR" as const,
        isActive: true,
        timezone: tz,
        isVirtual: false,
      }),
    )
    .$returningId();
  branchB = rowB.id;
  const [rowEs] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES upcoming ${suffix}`,
        code: `UE${suffix}`.slice(0, 20),
        country: "ES" as const,
        isActive: true,
        timezone: "Europe/Madrid",
        isVirtual: false,
      }),
    )
    .$returningId();
  branchEs = rowEs.id;
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  // Las sedes se borran DESPUÉS de la limpieza: los encuentros no tienen cascada.
  await app.db
    .delete(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ENC_CTX),
        inArray(schema.branches.id, [branchB, branchEs]),
      ),
    );
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await restoreTemploFlags(app);
});

// ═══════════════════════════════════════════════════════════════════════════
// Qué llega y en qué orden
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — qué llega y en qué orden", () => {
  it("(1) todos los del país de cualquier sede, ordenados por fecha y hora, para un alumno de cualquiera de las dos sedes", async () => {
    const today = localToday(tz);
    // Sembrados a propósito en desorden: por fecha, después hora, después id.
    const late = await seedEncuentro(app, {
      dates: [addDays(today, 9)],
      branchId: branchA,
    });
    const earlyBranchB = await seedEncuentro(app, {
      dates: [addDays(today, 3)],
      branchId: branchB,
      startTime: "21:00",
    });
    const middle = await seedEncuentro(app, {
      dates: [addDays(today, 6)],
      branchId: branchA,
    });
    const sameDayEarlier = await seedEncuentro(app, {
      dates: [addDays(today, 3)],
      branchId: branchA,
      startTime: "08:00",
    });
    const expected = [
      sameDayEarlier.encuentroIds[0],
      earlyBranchB.encuentroIds[0],
      middle.encuentroIds[0],
      late.encuentroIds[0],
    ];

    const fromA = await newMember(branchA);
    const fromB = await newMember(branchB);

    expect(ids(await upcoming(fromA.token))).toEqual(expected);
    expect(ids(await upcoming(fromB.token))).toEqual(expected);
  });

  it("(2a) a un alumno de Argentina no le llega un encuentro de España", async () => {
    const today = localToday(tz);
    const control = await seedEncuentro(app, {
      dates: [addDays(today, 4)],
    });
    await seedEncuentro(app, {
      dates: [addDays(today, 5)],
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });
    const viewer = await newMember();

    expect(ids(await upcoming(viewer.token))).toEqual(control.encuentroIds);
  });

  it("(2b) a un alumno de España le llega solo el de España, no los de Argentina", async () => {
    const today = localToday(tz);
    await seedEncuentro(app, { dates: [addDays(today, 4)] });
    await seedEncuentro(app, {
      dates: [addDays(today, 6)],
      branchId: branchB,
    });
    const spain = await seedEncuentro(app, {
      dates: [addDays(today, 5)],
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });
    const viewer = await newMember(branchEs);
    await acceptProfile(viewer.id);

    expect(ids(await upcoming(viewer.token))).toEqual(spain.encuentroIds);
  });

  it("(3a) uno que ya empezó (fecha de ayer) no llega", async () => {
    const today = localToday(tz);
    await seedEncuentro(app, { dates: [addDays(today, -1)] });
    const future = await seedEncuentro(app, { dates: [addDays(today, 2)] });
    const viewer = await newMember();

    expect(ids(await upcoming(viewer.token))).toEqual(future.encuentroIds);
  });

  it("(3b) uno cancelado no llega, salvo a quien tenía inscripción viva", async () => {
    const today = localToday(tz);
    const cancelled = await seedEncuentro(app, { dates: [addDays(today, 3)] });
    const control = await seedEncuentro(app, { dates: [addDays(today, 4)] });
    await setEncuentro(cancelled.encuentroIds[0], { status: "cancelado" });
    const outsider = await newMember();
    const enrolled = await newMember();
    const left = await newMember();
    await seedInscripcion(app, {
      encuentroId: cancelled.encuentroIds[0],
      userId: enrolled.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: cancelled.encuentroIds[0],
      userId: left.id,
      status: "baja",
    });

    expect(ids(await upcoming(outsider.token))).toEqual(control.encuentroIds);
    expect(ids(await upcoming(left.token))).toEqual(control.encuentroIds);
    const mine = await upcoming(enrolled.token);
    expect(ids(mine)).toEqual([
      cancelled.encuentroIds[0],
      control.encuentroIds[0],
    ]);
    expect(mine.items[0].encuentro.status).toBe("cancelado");
  });

  it("(4) un 'solo alumnos activos' no le llega a un alumno no activo; uno abierto a todos sí", async () => {
    const today = localToday(tz);
    await seedEncuentro(app, {
      dates: [addDays(today, 3)],
      whoCanJoin: "activos",
    });
    const open = await seedEncuentro(app, {
      dates: [addDays(today, 4)],
      whoCanJoin: "todos",
    });
    const inactive = await newMember();
    await setUserStatus(app, inactive.id, "inactivo", branchA);

    expect(ids(await upcoming(inactive.token))).toEqual(open.encuentroIds);
  });

  it("(5) un encuentro con tres fechas ocupa tres elementos, cada uno con su id y groupSize 3", async () => {
    const today = localToday(tz);
    const seed = await seedEncuentro(app, {
      dates: [addDays(today, 5), addDays(today, 2), addDays(today, 8)],
    });
    const viewer = await newMember();

    const list = await upcoming(viewer.token);

    expect(ids(list)).toEqual(seed.encuentroIds);
    expect(list.items).toHaveLength(3);
    for (const item of list.items) {
      expect(item.encuentro.groupSize).toBe(3);
      expect(item.encuentro.groupId).toBe(seed.groupId);
      expect(item.encuentro.otherDates).toHaveLength(2);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Equipo, sin sesión y otro gimnasio
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — equipo, sin sesión y otro gimnasio", () => {
  it("(6a) del equipo: lista vacía y 0", async () => {
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 3)] });
    const owner = await ownerToken(app);

    expect(await upcoming(owner)).toEqual({ items: [], unseenCount: 0 });
  });

  it("(6b) sin token: 401", async () => {
    const res = await app.inject({ method: "GET", url: `${BASE}/upcoming` });
    expect(res.statusCode).toBe(401);
  });

  it("(6c) otro gimnasio: sus encuentros no llegan", async () => {
    const viewer = await newMember();
    const gym2 = await seedSecondTenant(app);
    const [group] = await app.db
      .insert(schema.encuentroGrupos)
      .values(tenantValues({ tenantId: TENANT_DOS }, {}))
      .$returningId();
    await app.db.insert(schema.encuentros).values(
      tenantValues(
        { tenantId: TENANT_DOS },
        {
          groupId: group.id,
          title: "Encuentro del otro gimnasio",
          description: "No llega desde El Templo.",
          encuentroDate: addDays(localToday(tz), 10),
          startTime: "21:00",
          branchId: gym2.branchId,
          scopeBranchIds: [gym2.branchId],
          country: "AR",
          timezone: tz,
        },
      ),
    );
    const own = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });

    const list = await upcoming(viewer.token);

    expect(ids(list)).toEqual(own.encuentroIds);
    expect(JSON.stringify(list)).not.toContain("Encuentro del otro gimnasio");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Una sola forma de armar un encuentro
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — el mismo encuentro que GET /:id", () => {
  it("(7) cada elemento trae solo `encuentro` e `isNew`, y el encuentro es igual al de GET /:id", async () => {
    const today = localToday(tz);
    const viewer = await memberWithPlan();
    const plain = await newMember();
    const hidden = await newMember();
    await guardarPartes(hidden.id, { general: false });

    // "Asisto" con anotados, con quien mira anotado y con cupo.
    const asisto = await seedEncuentro(app, {
      dates: [addDays(today, 3), addDays(today, 7)],
      capacity: 10,
      title: "Cena de cierre",
    });
    for (const u of [plain, hidden, viewer]) {
      await seedInscripcion(app, {
        encuentroId: asisto.encuentroIds[0],
        userId: u.id,
        status: "asiste",
      });
    }
    await seedInscripcion(app, {
      encuentroId: asisto.encuentroIds[1],
      userId: plain.id,
      status: "asiste",
    });
    // "Asisto" vacío.
    await seedEncuentro(app, { dates: [addDays(today, 5)] });
    // Reservable con reservas de quien mira y de otro.
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
      maxCapacity: 12,
    });
    const slot = addDays(today, 4);
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [slot],
    });
    await seedBooking(app, {
      userId: viewer.id,
      scheduleId: schedule.scheduleId,
      date: slot,
    });
    await seedBooking(app, {
      userId: plain.id,
      scheduleId: schedule.scheduleId,
      date: slot,
    });

    const list = await upcoming(viewer.token);

    expect(list.items).toHaveLength(4);
    expect(ids(list)).toContain(reservable.encuentroIds[0]);
    for (const item of list.items) {
      expect(Object.keys(item).sort()).toEqual(["encuentro", "isNew"]);
      expect(item.encuentro).toEqual(
        await detail(viewer.token, item.encuentro.id),
      );
    }
    // El de la página trae las caras: la comparación no es de dos listas vacías.
    const first = list.items.find(
      (item) => item.encuentro.id === asisto.encuentroIds[0],
    );
    expect(first?.encuentro.faces.length).toBeGreaterThan(0);
    expect(first?.encuentro.viewer.state).toBe("asiste");
    const booked = list.items.find(
      (item) => item.encuentro.id === reservable.encuentroIds[0],
    );
    expect(booked?.encuentro.viewer.state).toBe("reservado");
    expect(booked?.encuentro.goingCount).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// "Nuevo" (D-24)
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — nuevo para cada alumno (D-24)", () => {
  it("(8a) quien nunca entró: todos son nuevos salvo aquel donde ya está anotado, y el conteo es el de /unseen-count", async () => {
    const today = localToday(tz);
    const viewer = await newMember();
    const joined = await seedEncuentro(app, {
      dates: [addDays(today, 3)],
      createdAt: longAgo(),
    });
    const other1 = await seedEncuentro(app, {
      dates: [addDays(today, 4)],
      createdAt: longAgo(),
    });
    const other2 = await seedEncuentro(app, {
      dates: [addDays(today, 5)],
      createdAt: longAgo(),
    });
    await seedInscripcion(app, {
      encuentroId: joined.encuentroIds[0],
      userId: viewer.id,
      status: "asiste",
    });

    const list = await upcoming(viewer.token);

    expect(list.items).toHaveLength(3);
    const isNewById = new Map(
      list.items.map((item) => [item.encuentro.id, item.isNew]),
    );
    expect(isNewById.get(joined.encuentroIds[0])).toBe(false);
    expect(isNewById.get(other1.encuentroIds[0])).toBe(true);
    expect(isNewById.get(other2.encuentroIds[0])).toBe(true);
    expect(list.unseenCount).toBe(2);
    const count = await get(viewer.token, "/unseen-count");
    expect((count.json() as { count: number }).count).toBe(list.unseenCount);
  });

  it("(8b) después de POST /seen: todos con isNew false y unseenCount 0; uno publicado después vuelve a ser nuevo", async () => {
    const today = localToday(tz);
    const viewer = await newMember();
    await seedEncuentro(app, {
      dates: [addDays(today, 3)],
      createdAt: longAgo(),
    });
    await seedEncuentro(app, {
      dates: [addDays(today, 4)],
      createdAt: longAgo(),
    });
    expect((await upcoming(viewer.token)).unseenCount).toBe(2);

    const seen = await app.inject({
      method: "POST",
      url: `${BASE}/seen`,
      ...auth(viewer.token),
    });
    expect(seen.statusCode).toBe(204);

    const after = await upcoming(viewer.token);
    expect(after.items).toHaveLength(2);
    expect(after.items.every((item) => !item.isNew)).toBe(true);
    expect(after.unseenCount).toBe(0);

    // Un encuentro publicado dos segundos después de la marca vuelve a ser nuevo.
    const fresh = await seedEncuentro(app, {
      dates: [addDays(today, 6)],
      createdAt: new Date(Date.now() + 2000),
    });
    const again = await upcoming(viewer.token);
    expect(again.unseenCount).toBe(1);
    expect(
      again.items.find((item) => item.encuentro.id === fresh.encuentroIds[0])
        ?.isNew,
    ).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Privacidad de las caras (218 D-01, 219.1)
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — las caras respetan la visibilidad", () => {
  async function scenario() {
    const today = localToday(tz);
    const viewer = await memberWithPlan();
    const plain = await newMember();
    const hidden = await newMember();
    const spain = await newMember(branchEs);
    await guardarPartes(hidden.id, { general: false });
    await acceptProfile(spain.id);
    const first = await seedEncuentro(app, { dates: [addDays(today, 3)] });
    const second = await seedEncuentro(app, {
      dates: [addDays(today, 4)],
      branchId: branchB,
    });
    const encuentroIds = [first.encuentroIds[0], second.encuentroIds[0]];
    for (const encuentroId of encuentroIds) {
      for (const u of [plain, hidden, spain]) {
        await seedInscripcion(app, {
          encuentroId,
          userId: u.id,
          status: "asiste",
        });
      }
    }
    return {
      viewer,
      encuentroIds,
      plainName: await firstNameOf(plain.id),
      hiddenName: await firstNameOf(hidden.id),
      spainName: await firstNameOf(spain.id),
    };
  }

  it("(9a) un anotado oculto no aparece en `faces` de ningún elemento, pero goingCount lo cuenta", async () => {
    const { viewer, encuentroIds, plainName, hiddenName } = await scenario();

    const list = await upcoming(viewer.token);

    expect(ids(list)).toEqual(encuentroIds);
    for (const { encuentro } of list.items) {
      expect(encuentro.goingCount).toBe(3);
      expect(encuentro.faces.map((f) => f.firstName)).toEqual([plainName]);
    }
    expect(JSON.stringify(list)).not.toContain(hiddenName);
  });

  it("(9b) quien mira estando oculto recibe `faces` vacío en todos los elementos y canSeeList false", async () => {
    const { viewer, encuentroIds } = await scenario();
    await guardarPartes(viewer.id, { attendees: false });

    const list = await upcoming(viewer.token);

    expect(ids(list)).toEqual(encuentroIds);
    for (const { encuentro } of list.items) {
      expect(encuentro.faces).toEqual([]);
      expect(encuentro.viewer.canSeeList).toBe(false);
      expect(encuentro.viewer.listReason).toBe("oculto");
      expect(encuentro.goingCount).toBe(3);
    }
  });

  it("(9c) un anotado de otro país no aparece en `faces`, pero goingCount lo cuenta", async () => {
    const { viewer, plainName, spainName } = await scenario();

    const list = await upcoming(viewer.token);

    for (const { encuentro } of list.items) {
      const names = encuentro.faces.map((f) => f.firstName);
      expect(names).toContain(plainName);
      expect(names).not.toContain(spainName);
      expect(encuentro.goingCount).toBe(3);
    }
    expect(JSON.stringify(list)).not.toContain(spainName);
  });

  it("(9d) ninguna clave que identifique a una persona, en ningún nivel", async () => {
    const { viewer } = await scenario();

    const list = await upcoming(viewer.token);

    expect(list.items.length).toBeGreaterThan(0);
    assertNoKeys(list, PERSON_KEYS);
    for (const { encuentro } of list.items) {
      expect(encuentro.faces.length).toBeGreaterThan(0);
      assertNoKeys(encuentro.faces, PERSON_KEYS_IN_FACES);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// La cantidad de consultas no crece con la cantidad de encuentros (DP-18)
// ═══════════════════════════════════════════════════════════════════════════

describe("próximos de Ágora — consultas por pedido (DP-18)", () => {
  it("(10) con 2 y con 6 encuentros 'Asisto' con anotados el pedido hace la misma cantidad de consultas", async () => {
    const today = localToday(tz);
    const viewer = await memberWithPlan();
    const plain = await newMember();
    const hidden = await newMember();
    await guardarPartes(hidden.id, { general: false });

    async function seedOne(offset: number, enrolled: boolean): Promise<number> {
      const seed = await seedEncuentro(app, {
        dates: [addDays(today, offset)],
        createdAt: longAgo(),
      });
      const id = seed.encuentroIds[0];
      for (const u of [plain, hidden]) {
        await seedInscripcion(app, {
          encuentroId: id,
          userId: u.id,
          status: "asiste",
        });
      }
      if (enrolled) {
        await seedInscripcion(app, {
          encuentroId: id,
          userId: viewer.id,
          status: "asiste",
        });
      }
      return id;
    }

    // Quien mira está anotado en uno de los dos primeros y en uno de los últimos
    // cuatro: la lectura del Aura de sus inscripciones corre en las dos medidas.
    await seedOne(2, true);
    await seedOne(3, false);
    // Calentar cachés (módulos, corte de consentimiento) antes de medir.
    expect((await upcoming(viewer.token)).items).toHaveLength(2);

    const spy = vi.spyOn(app.db, "select");
    spy.mockClear();
    const small = await upcoming(viewer.token);
    const smallCalls = spy.mock.calls.length;

    await seedOne(4, true);
    await seedOne(5, false);
    await seedOne(6, false);
    await seedOne(7, false);
    spy.mockClear();
    const large = await upcoming(viewer.token);
    const largeCalls = spy.mock.calls.length;
    spy.mockRestore();

    expect(small.items).toHaveLength(2);
    expect(large.items).toHaveLength(6);
    // El espía vio consultas de verdad: la igualdad no es 0 = 0.
    expect(smallCalls).toBeGreaterThan(5);
    expect(largeCalls).toBe(smallCalls);
  });
});
