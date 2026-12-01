/**
 * Encuentros (fase 221, plan 09) — los encuentros que ya pasaron, con cuántos
 * fueron o cuántos se anotaron, contra MySQL real (D-25, Propuestas 11 y 12,
 * DP-19).
 *
 * Cobertura (`GET /api/members/encuentros/past`):
 *   (1)  Un "Asisto": `count` = anotados vivos (`asiste`), sin la espera ni la baja.
 *   (2)  Un "Asisto" sin anotados: 0 "anotados".
 *   (3)  Un reservable con asistencia tomada: "fueron" con las asistencias.
 *   (4)  Un reservable sin asistencia: "anotados" con las reservas (también las
 *        que el cierre del día dejó en `no_show`), sin la espera ni las
 *        canceladas.
 *   (5)  Ventana de 30 días, tope de 5 y orden del más reciente al más viejo.
 *   (6)  No figuran: cancelado, futuro, otro país (en los dos sentidos) y un
 *        "solo activos" para quien no es activo.
 *   (7)  Del equipo: lista vacía. Sin token: 401. Otro gimnasio: no figura.
 *   (8)  Forma exacta de la respuesta y ningún nombre de persona.
 *
 * Fechas siempre relativas al día local de la sede.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/encuentros/agora-past.test.ts --hookTimeout=480000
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
import { and, eq, inArray } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import { isoWeekday } from "../../src/modules/encuentros/rules";
import type { PastEncuentro } from "../../src/modules/encuentros/schemas";
import { seedAttendance } from "../aura/_gift-fixtures";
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
  seedSchedule,
  setUserStatus,
} from "./_fixtures";

const BASE = "/api/members/encuentros";

let app: FastifyInstance;
let branchA: number;
/** Sede de España (221 D-21: un encuentro de otro país no figura). */
let branchEs: number;
let tz: string;

interface Member {
  id: number;
  token: string;
}

async function past(token: string): Promise<PastEncuentro[]> {
  const res = await app.inject({
    method: "GET",
    url: `${BASE}/past`,
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.statusCode).toBe(200);
  return (res.json() as { items: PastEncuentro[] }).items;
}

function newMember(): Promise<Member> {
  return seedActiveMember(app, { branchId: branchA });
}

function daysAgo(n: number): string {
  return addDays(localToday(tz), -n);
}

/** Alumno de España con "Acepto" (como el de los demás tests de país). */
async function memberEs(): Promise<Member> {
  const member = await seedActiveMember(app, { branchId: branchEs });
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
    .values(tenantValues(ENC_CTX, { userId: member.id, ...set }))
    .onDuplicateKeyUpdate({ set });
  return member;
}

/** Un reservable ya pasado (ayer por defecto) con su horario. */
async function seedPastReservable(
  date: string,
): Promise<{ encuentroId: number; scheduleId: number }> {
  const schedule = await seedSchedule(app, {
    branchId: branchA,
    dayOfWeek: Math.min(isoWeekday(date), 6),
  });
  const seed = await seedEncuentro(app, {
    mode: "reservable",
    scheduleId: schedule.scheduleId,
    dates: [date],
    startTime: schedule.startTime,
  });
  return { encuentroId: seed.encuentroIds[0], scheduleId: schedule.scheduleId };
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
  const [rowEs] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES agora-past ${suffix}`,
        code: `AP${suffix}`.slice(0, 20),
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
  // La sede se borra DESPUÉS de la limpieza: los encuentros no tienen cascada.
  await app.db
    .delete(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ENC_CTX),
        inArray(schema.branches.id, [branchEs]),
      ),
    );
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

afterEach(async () => {
  await restoreTemploFlags(app);
});

// ═══════════════════════════════════════════════════════════════════════════
// El número y de qué tipo es (D-25, Propuestas 11 y 12)
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros que ya pasaron — el número dice la verdad", () => {
  it("(1) un 'Asisto' de ayer cuenta los anotados vivos: sin la espera ni la baja", async () => {
    const viewer = await newMember();
    const seed = await seedEncuentro(app, {
      dates: [daysAgo(1)],
      startTime: "00:00",
      title: "Asado de ayer",
    });
    const id = seed.encuentroIds[0];
    for (let i = 0; i < 3; i += 1) {
      const m = await newMember();
      await seedInscripcion(app, {
        encuentroId: id,
        userId: m.id,
        status: "asiste",
      });
    }
    const waiting = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: waiting.id,
      status: "espera",
      waitlistPosition: 1,
    });
    const left = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: left.id,
      status: "baja",
    });

    const items = await past(viewer.token);

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(id);
    expect(items[0].title).toBe("Asado de ayer");
    expect(items[0].date).toBe(daysAgo(1));
    expect(items[0].count).toBe(3);
    expect(items[0].countKind).toBe("anotados");
  });

  it("(2) un 'Asisto' de ayer sin anotados dice 0 anotados", async () => {
    const viewer = await newMember();
    await seedEncuentro(app, { dates: [daysAgo(1)], startTime: "00:00" });

    const items = await past(viewer.token);

    expect(items).toHaveLength(1);
    expect(items[0].count).toBe(0);
    expect(items[0].countKind).toBe("anotados");
  });

  it("(3) un reservable con asistencia tomada dice 'fueron' con las asistencias de ese horario y esa fecha", async () => {
    const viewer = await newMember();
    const date = daysAgo(1);
    const { encuentroId, scheduleId } = await seedPastReservable(date);
    const a = await newMember();
    const b = await newMember();
    const c = await newMember();
    // Tres reservas y dos asistencias: el número es el de las asistencias.
    for (const m of [a, b, c]) {
      await seedBooking(app, { userId: m.id, scheduleId, date });
    }
    for (const m of [a, b]) {
      await seedAttendance(app, {
        memberId: m.id,
        branchId: branchA,
        scheduleId,
        sessionDate: date,
      });
    }
    // Una asistencia de OTRA fecha del mismo horario no suma.
    await seedAttendance(app, {
      memberId: c.id,
      branchId: branchA,
      scheduleId,
      sessionDate: daysAgo(8),
    });

    const items = await past(viewer.token);

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(encuentroId);
    expect(items[0].count).toBe(2);
    expect(items[0].countKind).toBe("fueron");
  });

  it("(4) un reservable sin asistencia dice 'anotados' con las reservas, también las que el cierre dejó en no_show", async () => {
    const viewer = await newMember();
    const date = daysAgo(1);
    const { encuentroId, scheduleId } = await seedPastReservable(date);
    const statuses = [
      "reservado",
      "confirmado",
      // `mark-no-shows` (22:00) pasa a no_show la reserva de un día anterior.
      "no_show",
      // Estas dos no son anotados.
      "lista_espera",
      "cancelado",
    ] as const;
    for (const status of statuses) {
      const m = await newMember();
      await seedBooking(app, {
        userId: m.id,
        scheduleId,
        date,
        // `seedBooking` de encuentros solo conoce los estados vivos: el resto va después.
        status: "reservado",
      });
      if (status !== "reservado") {
        await app.db
          .update(schema.bookings)
          .set({ status })
          .where(
            and(
              tenantWhere(schema.bookings, ENC_CTX),
              eq(schema.bookings.memberId, m.id),
              eq(schema.bookings.scheduleId, scheduleId),
            ),
          );
      }
    }

    const items = await past(viewer.token);

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(encuentroId);
    expect(items[0].count).toBe(3);
    expect(items[0].countKind).toBe("anotados");
  });

  it("(4b) un reservable sin horario dice 0 anotados", async () => {
    const viewer = await newMember();
    await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: null,
      dates: [daysAgo(1)],
      startTime: "00:00",
    });

    const items = await past(viewer.token);

    expect(items).toHaveLength(1);
    expect(items[0].count).toBe(0);
    expect(items[0].countKind).toBe("anotados");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Ventana, tope y orden
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros que ya pasaron — ventana, tope y orden", () => {
  it("(5a) uno de hace 29 días figura, uno de hace 31 días no, y uno de hoy que ya empezó sí", async () => {
    const viewer = await newMember();
    const inside = await seedEncuentro(app, { dates: [daysAgo(29)] });
    await seedEncuentro(app, { dates: [daysAgo(31)] });
    const today = await seedEncuentro(app, {
      dates: [localToday(tz)],
      startTime: "00:00",
    });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual([
      today.encuentroIds[0],
      inside.encuentroIds[0],
    ]);
  });

  it("(5b) con seis pasados dentro de la ventana llegan cinco, del más reciente al más viejo", async () => {
    const viewer = await newMember();
    const seeded: number[] = [];
    // Sembrados desordenados: el orden no es el de los ids.
    for (const n of [3, 6, 1, 5, 2, 4]) {
      const seed = await seedEncuentro(app, { dates: [daysAgo(n)] });
      seeded[n] = seed.encuentroIds[0];
    }

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual([
      seeded[1],
      seeded[2],
      seeded[3],
      seeded[4],
      seeded[5],
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Lo que no figura
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros que ya pasaron — lo que no figura", () => {
  it("(6a) no figura un cancelado ni uno futuro", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [daysAgo(2)],
      startTime: "00:00",
    });
    const cancelled = await seedEncuentro(app, {
      dates: [daysAgo(3)],
      startTime: "00:00",
    });
    await setEncuentro(cancelled.encuentroIds[0], {
      status: "cancelado",
      cancelledAt: new Date(),
    });
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 3)] });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual(control.encuentroIds);
  });

  it("(6b) a un alumno de Argentina no le figura un encuentro pasado de España", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [daysAgo(2)],
      startTime: "00:00",
    });
    await seedEncuentro(app, {
      dates: [daysAgo(3)],
      startTime: "00:00",
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual(control.encuentroIds);
  });

  it("(6c) a un alumno de España con 'Acepto' no le figura un encuentro pasado de Argentina", async () => {
    const viewer = await memberEs();
    await seedEncuentro(app, { dates: [daysAgo(2)], startTime: "00:00" });
    const control = await seedEncuentro(app, {
      dates: [daysAgo(3)],
      startTime: "00:00",
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual(control.encuentroIds);
  });

  it("(6d) un 'solo alumnos activos' no figura para quien no es activo, y uno para todos sí", async () => {
    const viewer = await newMember();
    await setUserStatus(app, viewer.id, "inactivo");
    await seedEncuentro(app, {
      dates: [daysAgo(2)],
      startTime: "00:00",
      whoCanJoin: "activos",
    });
    const control = await seedEncuentro(app, {
      dates: [daysAgo(3)],
      startTime: "00:00",
      whoCanJoin: "todos",
    });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual(control.encuentroIds);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Equipo, sin sesión, otro gimnasio y forma
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros que ya pasaron — equipo, sin sesión, otro gimnasio y forma", () => {
  it("(7a) del equipo: la lista viene vacía", async () => {
    await seedEncuentro(app, { dates: [daysAgo(2)], startTime: "00:00" });
    const owner = await ownerToken(app);

    const res = await app.inject({
      method: "GET",
      url: `${BASE}/past`,
      headers: { authorization: `Bearer ${owner}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [] });
  });

  it("(7b) sin token: 401", async () => {
    const res = await app.inject({ method: "GET", url: `${BASE}/past` });
    expect(res.statusCode).toBe(401);
  });

  it("(7c) otro gimnasio: sus encuentros pasados no figuran", async () => {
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
          title: "Pasado del otro gimnasio",
          description: "No figura desde El Templo.",
          encuentroDate: daysAgo(2),
          startTime: "00:00",
          branchId: gym2.branchId,
          scopeBranchIds: [gym2.branchId],
          country: "AR",
          timezone: tz,
        },
      ),
    );
    const own = await seedEncuentro(app, {
      dates: [daysAgo(3)],
      startTime: "00:00",
    });

    const items = await past(viewer.token);

    expect(items.map((i) => i.id)).toEqual(own.encuentroIds);
  });

  it("(8) forma exacta de la respuesta y ningún nombre de persona", async () => {
    const viewer = await newMember();
    const seed = await seedEncuentro(app, {
      dates: [daysAgo(1)],
      startTime: "00:00",
    });
    const people: number[] = [];
    for (let i = 0; i < 2; i += 1) {
      const m = await newMember();
      people.push(m.id);
      await seedInscripcion(app, {
        encuentroId: seed.encuentroIds[0],
        userId: m.id,
        status: "asiste",
      });
    }
    const names = await app.db
      .select({
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ENC_CTX),
          inArray(schema.users.id, people),
        ),
      );
    expect(names).toHaveLength(2);

    const res = await app.inject({
      method: "GET",
      url: `${BASE}/past`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: Array<Record<string, unknown>> };
    expect(Object.keys(body)).toEqual(["items"]);
    expect(body.items).toHaveLength(1);
    expect(Object.keys(body.items[0]).sort()).toEqual([
      "count",
      "countKind",
      "cover",
      "date",
      "id",
      "title",
    ]);
    expect(Object.keys(body.items[0].cover as object).sort()).toEqual([
      "key",
      "kind",
      "url",
    ]);
    for (const name of names) {
      expect(res.body).not.toContain(name.firstName ?? "__sin_nombre__");
      expect(res.body).not.toContain(name.lastName ?? "__sin_apellido__");
    }
    for (const key of ["firstName", "lastName", "photoUrl", "userId"]) {
      expect(res.body).not.toContain(key);
    }
  });
});
