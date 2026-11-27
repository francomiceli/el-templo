/**
 * Encuentros (fase 219, plan 06) — lecturas del alumno y visibilidad contra
 * MySQL real.
 *
 * Cobertura (EVT-03, EVT-04, EVT-06):
 *   (1)  /next devuelve el más cercano convocado a la sede, con `goingCount`.
 *   (2)  /next sin encuentros → `{ encuentro: null }`.
 *   (3)  D-10: un "solo activos" no sale en /next para un no activo; /:id lo
 *        abre con `viewer.eligible` falso.
 *   (4)  UI-SPEC 9: un cancelado solo lo ve quien tenía inscripción viva.
 *   (5)  218 D-01: caras sin los ocultos, `goingCount` con todos, `isMe` primero.
 *   (6)  Reciprocidad: quien mira oculto ve el número pero no la lista.
 *   (7)  Sin plan vigente: `listReason` "sin_plan".
 *   (8)  `viewer.state` asiste (con Aura) y espera (la espera no suma en "van").
 *   (9)  D-29 / DP-23: `otherDates` con estado de quien mira y cupo lleno.
 *   (10) DP-31: `change` y `previousName` solo para quien está anotado.
 *   (11) D-07 / DP-21 / DP-22: reservable con reservas, espera y más de 31 días.
 *   (12) /:id/attendees: total, ocultos y reservable → 404.
 *   (13) 404 indistinguible: sede no convocada, otro gimnasio, id inexistente.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/member-read.test.ts
 */

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import type {
  EncuentroAttendeesView,
  MemberEncuentro,
} from "../../src/modules/encuentros/schemas";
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
  seedActiveMember,
  seedBooking,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
  seedSchedule,
  setUserStatus,
} from "./_fixtures";

const BASE = "/api/members/encuentros";

let app: FastifyInstance;
let branchA: number;
let tz: string;

interface Member {
  id: number;
  token: string;
}

function get(token: string, path: string) {
  return app.inject({
    method: "GET",
    url: `${BASE}${path}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function detail(token: string, id: number): Promise<MemberEncuentro> {
  const res = await get(token, `/${id}`);
  expect(res.statusCode).toBe(200);
  return res.json() as MemberEncuentro;
}

async function next(token: string): Promise<MemberEncuentro | null> {
  const res = await get(token, "/next");
  expect(res.statusCode).toBe(200);
  return (res.json() as { encuentro: MemberEncuentro | null }).encuentro;
}

async function attendees(
  token: string,
  id: number,
): Promise<EncuentroAttendeesView> {
  const res = await get(token, `/${id}/attendees`);
  expect(res.statusCode).toBe(200);
  return res.json() as EncuentroAttendeesView;
}

function newMember(): Promise<Member> {
  return seedActiveMember(app, { branchId: branchA });
}

function memberWithPlan(): Promise<Member> {
  return seedMemberWithPlan(app, { branchId: branchA });
}

/** Siembra las partes de la comunidad de un alumno (patrón `guardarPartes` de Reservas). */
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
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

afterEach(async () => {
  await restoreTemploFlags(app);
});

// ═══════════════════════════════════════════════════════════════════════════
// El próximo encuentro y elegibilidad (D-20, D-10, UI-SPEC 9)
// ═══════════════════════════════════════════════════════════════════════════

describe("lecturas del alumno — próximo encuentro", () => {
  it("(1) /next devuelve el más cercano convocado a la sede, con cuántos van", async () => {
    const today = localToday(tz);
    const far = await seedEncuentro(app, {
      dates: [addDays(today, 12)],
      title: "Lejano",
    });
    const near = await seedEncuentro(app, {
      dates: [addDays(today, 5)],
      title: "Cercano",
    });
    // Más cercano todavía, pero convoca a otra sede.
    await seedEncuentro(app, {
      dates: [addDays(today, 2)],
      scopeBranchIds: [branchA + 100000],
      title: "De otra sede",
    });
    // Ya empezó: ayer.
    await seedEncuentro(app, {
      dates: [addDays(today, -1)],
      startTime: "00:00",
      title: "Ya empezó",
    });
    const viewer = await newMember();
    const other = await newMember();
    await seedInscripcion(app, {
      encuentroId: near.encuentroIds[0],
      userId: other.id,
      status: "asiste",
    });

    const found = await next(viewer.token);

    expect(found).not.toBeNull();
    expect(found?.id).toBe(near.encuentroIds[0]);
    expect(found?.title).toBe("Cercano");
    expect(found?.goingCount).toBe(1);
    expect(found?.id).not.toBe(far.encuentroIds[0]);
  });

  it("(2) /next sin encuentros devuelve null", async () => {
    const viewer = await newMember();
    const res = await get(viewer.token, "/next");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ encuentro: null });
  });

  it("(3) D-10: un 'solo activos' no sale en /next para un no activo, pero /:id lo abre sin elegibilidad", async () => {
    const today = localToday(tz);
    const onlyActive = await seedEncuentro(app, {
      dates: [addDays(today, 5)],
      whoCanJoin: "activos",
    });
    const everyone = await seedEncuentro(app, {
      dates: [addDays(today, 8)],
      whoCanJoin: "todos",
    });
    const inactive = await newMember();
    await setUserStatus(app, inactive.id, "inactivo");

    const skipped = await next(inactive.token);
    expect(skipped?.id).toBe(everyone.encuentroIds[0]);

    const opened = await detail(inactive.token, onlyActive.encuentroIds[0]);
    expect(opened.viewer.eligible).toBe(false);
    const open = await detail(inactive.token, everyone.encuentroIds[0]);
    expect(open.viewer.eligible).toBe(true);

    // Con un solo "solo activos" y sin otro candidato, no hay tarjeta.
    await app.db
      .delete(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, everyone.encuentroIds[0]),
        ),
      );
    expect(await next(inactive.token)).toBeNull();
  });

  it("(4) UI-SPEC 9: un cancelado solo lo ve quien tenía inscripción viva", async () => {
    const seed = await seedEncuentro(app);
    const id = seed.encuentroIds[0];
    const enrolled = await newMember();
    const stranger = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: enrolled.id,
      status: "asiste",
    });
    await setEncuentro(id, { status: "cancelado", cancelledAt: new Date() });

    const seen = await next(enrolled.token);
    expect(seen?.id).toBe(id);
    expect(seen?.status).toBe("cancelado");
    expect((await detail(enrolled.token, id)).status).toBe("cancelado");

    expect(await next(stranger.token)).toBeNull();
    const res = await get(stranger.token, `/${id}`);
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Caras y visibilidad (218 D-01)
// ═══════════════════════════════════════════════════════════════════════════

describe("lecturas del alumno — caras y visibilidad", () => {
  it("(5) las caras dejan afuera a los ocultos, el número no, y quien mira va primero", async () => {
    const seed = await seedEncuentro(app);
    const id = seed.encuentroIds[0];
    const viewer = await memberWithPlan();
    const plain = await newMember();
    const hidden = await newMember();
    await guardarPartes(hidden.id, { general: false });
    // El orden de inscripción pone a quien mira al final: igual va primero.
    await seedInscripcion(app, {
      encuentroId: id,
      userId: plain.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: hidden.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: viewer.id,
      status: "asiste",
    });

    const view = await detail(viewer.token, id);

    expect(view.goingCount).toBe(3);
    expect(view.viewer.canSeeList).toBe(true);
    expect(view.viewer.listReason).toBe("ok");
    expect(view.faces).toHaveLength(2);
    expect(view.faces[0].isMe).toBe(true);
    expect(view.faces[1].isMe).toBe(false);
    expect(view.faces[1].firstName).toBe(await firstNameOf(plain.id));
    expect(JSON.stringify(view)).not.toContain(await firstNameOf(hidden.id));
  });

  it("(6) quien mira oculto ve el número pero no la lista", async () => {
    const seed = await seedEncuentro(app);
    const id = seed.encuentroIds[0];
    const viewer = await memberWithPlan();
    await guardarPartes(viewer.id, { general: false });
    const other = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: other.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: viewer.id,
      status: "asiste",
    });

    const view = await detail(viewer.token, id);

    expect(view.goingCount).toBe(2);
    expect(view.viewer.visible).toBe(false);
    expect(view.viewer.canSeeList).toBe(false);
    expect(view.viewer.listReason).toBe("oculto");
    expect(view.faces).toEqual([]);
  });

  it("(7) quien mira sin plan vigente ve 'sin_plan' (encuentro para todos)", async () => {
    const seed = await seedEncuentro(app, { whoCanJoin: "todos" });
    const id = seed.encuentroIds[0];
    // Un alumno recién registrado: no activo y sin suscripción.
    const registered = await createTestMember(app, { branchId: branchA });
    const other = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: other.id,
      status: "asiste",
    });

    const view = await detail(registered.token, id);

    expect(view.viewer.canSeeList).toBe(false);
    expect(view.viewer.listReason).toBe("sin_plan");
    expect(view.faces).toEqual([]);
    expect(view.goingCount).toBe(1);
    expect(view.viewer.eligible).toBe(true);
  });

  it("(12) /:id/attendees: total con todos, ocultos fuera de la lista, y un reservable da 404", async () => {
    const seed = await seedEncuentro(app, {
      capacity: 10,
      title: "Cena de cierre",
    });
    const id = seed.encuentroIds[0];
    const viewer = await memberWithPlan();
    const plain = await newMember();
    const hidden = await newMember();
    const waiting = await newMember();
    await guardarPartes(hidden.id, { attendees: false });
    for (const m of [viewer, plain, hidden]) {
      await seedInscripcion(app, {
        encuentroId: id,
        userId: m.id,
        status: "asiste",
      });
    }
    await seedInscripcion(app, {
      encuentroId: id,
      userId: waiting.id,
      status: "espera",
      waitlistPosition: 1,
    });

    const view = await attendees(viewer.token, id);

    expect(view.total).toBe(3);
    expect(view.hiddenCount).toBe(1);
    expect(view.canSeeList).toBe(true);
    expect(view.attendees).toHaveLength(2);
    expect(view.attendees[0].isMe).toBe(true);
    expect(view.capacity).toBe(10);
    expect(view.waitlistCount).toBe(1);
    expect(view.title).toBe("Cena de cierre");
    expect(view.date).toBe(addDays(localToday(tz), 10));
    expect(JSON.stringify(view)).not.toContain(await firstNameOf(hidden.id));

    // Quien mira oculto: solo el número.
    await guardarPartes(viewer.id, { attendees: false });
    const blind = await attendees(viewer.token, id);
    expect(blind.total).toBe(3);
    expect(blind.canSeeList).toBe(false);
    expect(blind.reason).toBe("oculto");
    expect(blind.attendees).toEqual([]);
    expect(blind.hiddenCount).toBe(0);

    // Un reservable no tiene esta lista: va por Reservas.
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [addDays(localToday(tz), 3)],
    });
    const res = await get(
      viewer.token,
      `/${reservable.encuentroIds[0]}/attendees`,
    );
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Estado de quien mira, otras fechas y cambios
// ═══════════════════════════════════════════════════════════════════════════

describe("lecturas del alumno — estado, otras fechas y cambios", () => {
  it("(8) viewer.state asiste (con Aura) y espera (la espera no suma en 'van')", async () => {
    const seed = await seedEncuentro(app, { capacity: 1, auraAmount: 1 });
    const id = seed.encuentroIds[0];
    const going = await newMember();
    const queued = await newMember();

    const attendRes = await app.inject({
      method: "POST",
      url: `${BASE}/${id}/attend`,
      headers: { authorization: `Bearer ${going.token}` },
      payload: {},
    });
    expect(attendRes.statusCode).toBe(200);

    const asGoing = await detail(going.token, id);
    expect(asGoing.viewer.state).toBe("asiste");
    expect(asGoing.viewer.auraEarned).toBe(1);
    expect(asGoing.viewer.waitlistPosition).toBeNull();
    expect(asGoing.goingCount).toBe(1);

    const waitRes = await app.inject({
      method: "POST",
      url: `${BASE}/${id}/attend`,
      headers: { authorization: `Bearer ${queued.token}` },
      payload: { waitlist: true },
    });
    expect(waitRes.statusCode).toBe(200);

    const asQueued = await detail(queued.token, id);
    expect(asQueued.viewer.state).toBe("espera");
    expect(asQueued.viewer.waitlistPosition).toBe(1);
    expect(asQueued.viewer.auraEarned).toBe(0);
    expect(asQueued.goingCount).toBe(1);
    expect(asQueued.waitlistCount).toBe(1);
    expect(asQueued.capacity).toBe(1);
  });

  it("(9) D-29 / DP-23: otherDates trae las demás fechas con su estado y cupo", async () => {
    const today = localToday(tz);
    const d = [5, 10, 15, 20].map((n) => addDays(today, n));
    const seed = await seedEncuentro(app, { dates: d, capacity: 1 });
    const [first, second, third, fourth] = seed.encuentroIds;
    const viewer = await newMember();
    const other = await newMember();
    // La segunda fecha está llena (cupo 1) y quien mira está anotado en la cuarta.
    await seedInscripcion(app, {
      encuentroId: second,
      userId: other.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: fourth,
      userId: viewer.id,
      status: "asiste",
    });
    // La tercera se cancela sin inscripción de quien mira; la cuarta, con ella.
    await setEncuentro(third, { status: "cancelado", cancelledAt: new Date() });
    await setEncuentro(fourth, {
      status: "cancelado",
      cancelledAt: new Date(),
    });

    const view = await detail(viewer.token, first);

    expect(view.groupSize).toBe(2);
    expect(view.otherDates.map((o) => o.id)).toEqual([second, fourth]);
    expect(view.otherDates[0]).toMatchObject({
      id: second,
      date: d[1],
      status: "activo",
      viewerState: "none",
      full: true,
    });
    expect(view.otherDates[1]).toMatchObject({
      id: fourth,
      status: "cancelado",
      viewerState: "asiste",
    });
  });

  it("(10) DP-31: el cambio y el lugar anterior solo los ve quien está anotado", async () => {
    const seed = await seedEncuentro(app);
    const id = seed.encuentroIds[0];
    const enrolled = await newMember();
    const stranger = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: enrolled.id,
      status: "asiste",
    });
    await setEncuentro(id, {
      changedFields: ["lugar"],
      changedAt: new Date(),
      previousPlace: "Plaza vieja",
    });

    const mine = await detail(enrolled.token, id);
    expect(mine.change?.fields).toEqual(["lugar"]);
    expect(typeof mine.change?.at).toBe("string");
    expect(mine.place.previousName).toBe("Plaza vieja");

    const theirs = await detail(stranger.token, id);
    expect(theirs.change).toBeNull();
    expect(theirs.place.previousName).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Reservable (D-07, DP-21, DP-22)
// ═══════════════════════════════════════════════════════════════════════════

describe("lecturas del alumno — reservable", () => {
  it("(11) los números salen de las reservas del horario; a más de 31 días no hay lista", async () => {
    const today = localToday(tz);
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
      maxCapacity: 12,
    });
    const soon = addDays(today, 3);
    const later = addDays(today, 40);
    const seed = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [soon, later],
      auraAmount: 3,
    });
    const [soonId, laterId] = seed.encuentroIds;
    const viewer = await memberWithPlan();
    const other = await newMember();
    const waiting = await memberWithPlan();
    await seedBooking(app, {
      userId: viewer.id,
      scheduleId: schedule.scheduleId,
      date: soon,
    });
    await seedBooking(app, {
      userId: other.id,
      scheduleId: schedule.scheduleId,
      date: soon,
    });
    await seedBooking(app, {
      userId: waiting.id,
      scheduleId: schedule.scheduleId,
      date: soon,
      status: "lista_espera",
    });
    await app.db
      .update(schema.bookings)
      .set({ waitlistPosition: 2 })
      .where(
        and(
          tenantWhere(schema.bookings, ENC_CTX),
          eq(schema.bookings.memberId, waiting.id),
        ),
      );

    const view = await detail(viewer.token, soonId);
    expect(view.mode).toBe("reservable");
    expect(view.goingCount).toBe(2);
    expect(view.capacity).toBe(12);
    expect(view.viewer.state).toBe("reservado");
    expect(view.auraAmount).toBe(0);
    expect(view.viewer.auraEarned).toBe(0);
    expect(view.listAvailable).toBe(true);
    expect(view.faces).toHaveLength(2);
    expect(view.faces[0].isMe).toBe(true);

    const queued = await detail(waiting.token, soonId);
    expect(queued.viewer.state).toBe("espera");
    expect(queued.viewer.waitlistPosition).toBe(2);
    expect(queued.goingCount).toBe(2);

    const far = await detail(viewer.token, laterId);
    expect(far.listAvailable).toBe(false);
    expect(far.faces).toEqual([]);
    expect(far.goingCount).toBe(0);
    expect(far.viewer.state).toBe("none");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 404 indistinguible (T-219-25)
// ═══════════════════════════════════════════════════════════════════════════

describe("lecturas del alumno — 404 indistinguible", () => {
  it("(13) sede no convocada, otro gimnasio e id inexistente dan el mismo 404", async () => {
    const viewer = await newMember();

    const elsewhere = await seedEncuentro(app, {
      scopeBranchIds: [branchA + 100000],
    });
    const gym2 = await seedSecondTenant(app);
    const [group] = await app.db
      .insert(schema.encuentroGrupos)
      .values(tenantValues({ tenantId: TENANT_DOS }, {}))
      .$returningId();
    const [foreign] = await app.db
      .insert(schema.encuentros)
      .values(
        tenantValues(
          { tenantId: TENANT_DOS },
          {
            groupId: group.id,
            title: "Encuentro del otro gimnasio",
            description: "No se ve desde El Templo.",
            encuentroDate: addDays(localToday(tz), 10),
            startTime: "21:00",
            branchId: gym2.branchId,
            scopeBranchIds: [gym2.branchId],
            timezone: tz,
          },
        ),
      )
      .$returningId();

    const ids = [elsewhere.encuentroIds[0], foreign.id, 999999999];
    for (const id of ids) {
      for (const path of [`/${id}`, `/${id}/attendees`]) {
        const res = await get(viewer.token, path);
        expect(res.statusCode).toBe(404);
        expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
      }
    }
    expect(await next(viewer.token)).toBeNull();
  });
});
