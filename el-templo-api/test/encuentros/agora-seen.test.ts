/**
 * Encuentros (fase 221, plan 08) — el "visto" de Ágora y la regla de "nuevo"
 * contra MySQL real (D-24, Propuesta 8, DP-13).
 *
 * Cobertura:
 *   (1)  Quien nunca entró tiene como nuevos todos los próximos de su país.
 *   (2)  No cuenta uno de otro país, en los DOS sentidos.
 *   (3)  No cuenta un cancelado.
 *   (4)  No cuenta uno que ya empezó.
 *   (5)  No cuenta un "solo activos" para quien no es activo.
 *   (6)  No cuenta uno con inscripción `asiste`, ni `espera`; sí uno con una
 *        inscripción en `baja`.
 *   (7)  Un reservable con reserva viva en su horario y fecha no cuenta (los
 *        cuatro estados vivos); con reserva de otra fecha, de otro horario o
 *        cancelada, sí.
 *   (8)  `POST /seen` da 204 sin cuerpo y apaga el conteo; un encuentro publicado
 *        después lo vuelve a prender.
 *   (9)  `markAgoraSeen`: recorta al segundo, es `>=` (DP-13), crea el perfil que
 *        falta y no pisa las otras columnas.
 *   (10) Marcar visto no cambia el conteo de otro alumno.
 *   (11) Del equipo: 0 y el POST no escribe nada.
 *   (12) Sin token: 401. Otro gimnasio: no cuenta.
 *   (13) `unseenEncuentroIds` devuelve exactamente los ids esperados.
 *
 * Fechas siempre relativas al día local de la sede y `createdAt` explícito en
 * los casos que lo comparan con la marca de visto.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/encuentros/agora-seen.test.ts --hookTimeout=480000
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
import {
  markAgoraSeen,
  unseenEncuentroIds,
} from "../../src/modules/encuentros/agora-seen";
import { loadMemberViewer } from "../../src/modules/encuentros/queries";
import { isoWeekday } from "../../src/modules/encuentros/rules";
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
/** Sede de España (221 D-21: un encuentro de otro país no cuenta). */
let branchEs: number;
let tz: string;

interface Member {
  id: number;
  token: string;
}

function auth(token: string) {
  return { authorization: `Bearer ${token}` };
}

async function unseenCount(token: string): Promise<number> {
  const res = await app.inject({
    method: "GET",
    url: `${BASE}/unseen-count`,
    headers: auth(token),
  });
  expect(res.statusCode).toBe(200);
  return (res.json() as { count: number }).count;
}

function postSeen(token: string) {
  return app.inject({
    method: "POST",
    url: `${BASE}/seen`,
    headers: auth(token),
  });
}

/** Los ids que el servicio considera nuevos para ese alumno. */
async function unseenIds(userId: number, now?: Date): Promise<number[]> {
  const viewer = await loadMemberViewer(app.db, ENC_CTX, userId);
  const ids = await unseenEncuentroIds(app.db, ENC_CTX, viewer, now);
  return [...ids].sort((a, b) => a - b);
}

function newMember(): Promise<Member> {
  return seedActiveMember(app, { branchId: branchA });
}

/** Un instante pasado: el encuentro queda publicado ANTES de cualquier "visto" de hoy. */
function longAgo(): Date {
  return new Date(Date.now() - 60 * 60 * 1000);
}

/** Primer día desde `from` (en días) que no es domingo: un reservable no abre en domingo. */
function weekdayDate(from: number): string {
  let date = addDays(localToday(tz), from);
  while (isoWeekday(date) === 7) date = addDays(date, 1);
  return date;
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

async function seenAtOf(userId: number): Promise<Date | null | undefined> {
  const [row] = await app.db
    .select({ agoraSeenAt: schema.memberProfiles.agoraSeenAt })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, ENC_CTX),
        eq(schema.memberProfiles.userId, userId),
      ),
    );
  return row ? row.agoraSeenAt : undefined;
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
        name: `Sede ES agora-seen ${suffix}`,
        code: `AS${suffix}`.slice(0, 20),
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
// La regla de "nuevo", caso por caso
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros nuevos — qué cuenta (Propuesta 8)", () => {
  it("(1) quien nunca entró a Ágora tiene como nuevos todos los próximos de su país", async () => {
    const viewer = await newMember();
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 4)] });
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 9)] });

    const res = await app.inject({
      method: "GET",
      url: `${BASE}/unseen-count`,
      headers: auth(viewer.token),
    });
    expect(res.statusCode).toBe(200);
    // La respuesta es solo el número: ni nombres ni fotos ni ids.
    expect(res.json()).toEqual({ count: 2 });
  });

  it("(2a) a un alumno de Argentina no le cuenta un encuentro de España", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(2b) a un alumno de España con 'Acepto' no le cuenta un encuentro de Argentina", async () => {
    const viewer = await seedActiveMember(app, { branchId: branchEs });
    await acceptProfile(viewer.id);
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 4)] });
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(2c) de cualquier sede del país cuenta: el lugar no importa, el país sí", async () => {
    const viewer = await newMember();
    // El lugar es "otro lugar" sin sede: igual es de Argentina.
    const seed = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      branchId: null,
      placeName: "Parque",
    });

    expect(await unseenIds(viewer.id)).toEqual(seed.encuentroIds);
  });

  it("(3) no cuenta un cancelado", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    const cancelled = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
    });
    await setEncuentro(cancelled.encuentroIds[0], {
      status: "cancelado",
      cancelledAt: new Date(),
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(4) no cuenta uno que ya empezó (la fecha de ayer)", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), -1)],
      startTime: "00:00",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(5) no cuenta un 'solo alumnos activos' para quien no es activo", async () => {
    const viewer = await newMember();
    await setUserStatus(app, viewer.id, "inactivo");
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      whoCanJoin: "activos",
    });
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
      whoCanJoin: "todos",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(6a) no cuenta uno donde el alumno está anotado ('asiste')", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    const enrolled = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
    });
    await seedInscripcion(app, {
      encuentroId: enrolled.encuentroIds[0],
      userId: viewer.id,
      status: "asiste",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(6b) no cuenta uno donde el alumno está en la lista de espera", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    const waiting = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
      capacity: 1,
    });
    await seedInscripcion(app, {
      encuentroId: waiting.encuentroIds[0],
      userId: viewer.id,
      status: "espera",
      waitlistPosition: 1,
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(6c) sí cuenta uno donde tuvo una inscripción que ya está en 'baja'", async () => {
    const viewer = await newMember();
    const left = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
    });
    await seedInscripcion(app, {
      encuentroId: left.encuentroIds[0],
      userId: viewer.id,
      status: "baja",
    });

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(left.encuentroIds);
  });

  it("(7a) un reservable con reserva viva en su horario y fecha no cuenta, en cada uno de los cuatro estados", async () => {
    const viewer = await newMember();
    const control = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 3)],
    });
    for (const status of [
      "reservado",
      "qr_escaneado",
      "confirmado",
      "lista_espera",
    ] as const) {
      const date = weekdayDate(4);
      const schedule = await seedSchedule(app, {
        branchId: branchA,
        dayOfWeek: isoWeekday(date),
      });
      await seedEncuentro(app, {
        mode: "reservable",
        scheduleId: schedule.scheduleId,
        dates: [date],
        startTime: schedule.startTime,
      });
      await seedBooking(app, {
        userId: viewer.id,
        scheduleId: schedule.scheduleId,
        date,
        status,
      });
    }

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(control.encuentroIds);
  });

  it("(7b) un reservable sin reserva cuenta, también con una reserva de otra fecha, de otro horario o cancelada", async () => {
    const viewer = await newMember();
    const date = weekdayDate(4);
    const otherDate = addDays(date, 1);
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: isoWeekday(date),
    });
    const otherSchedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: isoWeekday(date),
    });
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [date],
      startTime: schedule.startTime,
    });
    // Reserva del mismo horario pero de otra fecha, del mismo día en otro
    // horario y una cancelada del horario y la fecha del encuentro.
    await seedBooking(app, {
      userId: viewer.id,
      scheduleId: schedule.scheduleId,
      date: otherDate,
    });
    await seedBooking(app, {
      userId: viewer.id,
      scheduleId: otherSchedule.scheduleId,
      date,
    });
    const cancelledId = await seedBooking(app, {
      userId: viewer.id,
      scheduleId: schedule.scheduleId,
      date,
    });
    await app.db
      .update(schema.bookings)
      .set({ status: "cancelado" })
      .where(
        and(
          tenantWhere(schema.bookings, ENC_CTX),
          eq(schema.bookings.id, cancelledId),
        ),
      );

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(reservable.encuentroIds);
  });

  it("(7c) la reserva de OTRO alumno no apaga el encuentro de quien mira", async () => {
    const viewer = await newMember();
    const other = await newMember();
    const date = weekdayDate(4);
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: isoWeekday(date),
    });
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [date],
      startTime: schedule.startTime,
    });
    await seedBooking(app, {
      userId: other.id,
      scheduleId: schedule.scheduleId,
      date,
    });

    expect(await unseenIds(viewer.id)).toEqual(reservable.encuentroIds);
    expect(await unseenIds(other.id)).toEqual([]);
  });

  it("(13) el caso mixto devuelve exactamente los ids esperados", async () => {
    const viewer = await newMember();
    const base = new Date(Math.floor(Date.now() / 1000) * 1000);
    await markAgoraSeen(app.db, ENC_CTX, viewer.id, base);
    const afterSeen = new Date(base.getTime() + 5000);
    const beforeSeen = new Date(base.getTime() - 60_000);
    const today = localToday(tz);

    // Cuentan: uno común, uno reservable sin reserva, uno con la inscripción en baja.
    const plain = await seedEncuentro(app, {
      dates: [addDays(today, 4)],
      createdAt: afterSeen,
    });
    const reservableDate = weekdayDate(5);
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: isoWeekday(reservableDate),
    });
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [reservableDate],
      startTime: schedule.startTime,
      createdAt: afterSeen,
    });
    const left = await seedEncuentro(app, {
      dates: [addDays(today, 6)],
      createdAt: afterSeen,
    });
    await seedInscripcion(app, {
      encuentroId: left.encuentroIds[0],
      userId: viewer.id,
      status: "baja",
    });

    // No cuentan: publicado antes de la marca, anotado, de España, cancelado.
    await seedEncuentro(app, {
      dates: [addDays(today, 7)],
      createdAt: beforeSeen,
    });
    const enrolled = await seedEncuentro(app, {
      dates: [addDays(today, 8)],
      createdAt: afterSeen,
    });
    await seedInscripcion(app, {
      encuentroId: enrolled.encuentroIds[0],
      userId: viewer.id,
      status: "asiste",
    });
    await seedEncuentro(app, {
      dates: [addDays(today, 9)],
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
      createdAt: afterSeen,
    });
    const cancelled = await seedEncuentro(app, {
      dates: [addDays(today, 10)],
      createdAt: afterSeen,
    });
    await setEncuentro(cancelled.encuentroIds[0], {
      status: "cancelado",
      cancelledAt: new Date(),
    });

    const expected = [
      ...plain.encuentroIds,
      ...reservable.encuentroIds,
      ...left.encuentroIds,
    ].sort((a, b) => a - b);
    expect(await unseenIds(viewer.id)).toEqual(expected);
    expect(await unseenCount(viewer.token)).toBe(3);
  });

  it("sin quien mira o sin país, el conjunto es vacío", async () => {
    await seedEncuentro(app, { dates: [addDays(localToday(tz), 4)] });
    expect(await unseenEncuentroIds(app.db, ENC_CTX, null)).toEqual(new Set());
    expect(
      await unseenEncuentroIds(app.db, ENC_CTX, {
        userId: 1,
        status: "activo",
        branchId: null,
        country: null,
      }),
    ).toEqual(new Set());
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Marcar visto
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros nuevos — marcar visto (D-24)", () => {
  it("(8a) POST /seen da 204 sin cuerpo y el conteo pasa a 0", async () => {
    const viewer = await newMember();
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      createdAt: longAgo(),
    });
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 9)],
      createdAt: longAgo(),
    });
    expect(await unseenCount(viewer.token)).toBe(2);

    const res = await postSeen(viewer.token);

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
    expect(await unseenCount(viewer.token)).toBe(0);
    expect(await seenAtOf(viewer.id)).toBeInstanceOf(Date);
  });

  it("(8b) un encuentro publicado después de marcar visto vuelve a prender el conteo", async () => {
    const viewer = await newMember();
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      createdAt: longAgo(),
    });
    expect((await postSeen(viewer.token)).statusCode).toBe(204);
    expect(await unseenCount(viewer.token)).toBe(0);

    // Publicado unos segundos después de la marca.
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 9)],
      createdAt: new Date(Date.now() + 10_000),
    });

    expect(await unseenCount(viewer.token)).toBe(1);
  });

  it("(9a) markAgoraSeen guarda la marca recortada al segundo", async () => {
    const viewer = await newMember();
    const base = new Date(Math.floor(Date.now() / 1000) * 1000);
    const now = new Date(base.getTime() + 789);

    await markAgoraSeen(app.db, ENC_CTX, viewer.id, now);

    const stored = await seenAtOf(viewer.id);
    expect(stored?.getTime()).toBe(base.getTime());
  });

  it("(9b) DP-13: un encuentro con createdAt en el mismo segundo de la marca cuenta como nuevo, uno de un segundo antes no", async () => {
    const viewer = await newMember();
    const base = new Date(Math.floor(Date.now() / 1000) * 1000);
    await markAgoraSeen(
      app.db,
      ENC_CTX,
      viewer.id,
      new Date(base.getTime() + 789),
    );
    const sameSecond = await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      createdAt: base,
    });
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 5)],
      createdAt: new Date(base.getTime() - 1000),
    });

    expect(await unseenIds(viewer.id)).toEqual(sameSecond.encuentroIds);
  });

  it("(9c) sobre un alumno sin fila en member_profiles la crea, y una segunda marca la pisa", async () => {
    const viewer = await newMember();
    expect(await seenAtOf(viewer.id)).toBeUndefined();
    const first = new Date(Math.floor(Date.now() / 1000) * 1000);

    await markAgoraSeen(app.db, ENC_CTX, viewer.id, first);
    expect((await seenAtOf(viewer.id))?.getTime()).toBe(first.getTime());

    const later = new Date(first.getTime() + 60_000);
    await markAgoraSeen(app.db, ENC_CTX, viewer.id, later);
    expect((await seenAtOf(viewer.id))?.getTime()).toBe(later.getTime());
  });

  it("(9d) sobre un alumno con fila no pisa sus otras columnas", async () => {
    const viewer = await newMember();
    await acceptProfile(viewer.id);

    await markAgoraSeen(app.db, ENC_CTX, viewer.id);

    const [row] = await app.db
      .select({
        communityVisible: schema.memberProfiles.communityVisible,
        communityGeneral: schema.memberProfiles.communityGeneral,
        communityOlimpo: schema.memberProfiles.communityOlimpo,
        communityConsent: schema.memberProfiles.communityConsent,
        communityConsentVersion: schema.memberProfiles.communityConsentVersion,
        agoraSeenAt: schema.memberProfiles.agoraSeenAt,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, ENC_CTX),
          eq(schema.memberProfiles.userId, viewer.id),
        ),
      );
    expect(row.communityVisible).toBe(true);
    expect(row.communityGeneral).toBe(true);
    expect(row.communityOlimpo).toBe(true);
    expect(row.communityConsent).toBe("acepto");
    expect(row.communityConsentVersion).toBe(COMMUNITY_CONSENT_CURRENT_VERSION);
    expect(row.agoraSeenAt).toBeInstanceOf(Date);
  });

  it("(10) marcar visto no cambia el conteo de otro alumno", async () => {
    const viewer = await newMember();
    const other = await newMember();
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      createdAt: longAgo(),
    });
    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenCount(other.token)).toBe(1);

    expect((await postSeen(viewer.token)).statusCode).toBe(204);

    expect(await unseenCount(viewer.token)).toBe(0);
    expect(await unseenCount(other.token)).toBe(1);
    expect(await seenAtOf(other.id)).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Equipo, sin sesión y otro gimnasio
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros nuevos — equipo, sin sesión y otro gimnasio", () => {
  it("(11) del equipo: el conteo da 0 y el POST da 204 sin crear ni cambiar ninguna fila de member_profiles", async () => {
    await seedEncuentro(app, {
      dates: [addDays(localToday(tz), 4)],
      createdAt: longAgo(),
    });
    const member = await newMember();
    await acceptProfile(member.id);
    const snapshot = async () =>
      app.db
        .select()
        .from(schema.memberProfiles)
        .where(tenantWhere(schema.memberProfiles, ENC_CTX));
    const before = await snapshot();
    const owner = await ownerToken(app);

    expect(await unseenCount(owner)).toBe(0);
    const res = await postSeen(owner);

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
    expect(await snapshot()).toEqual(before);
  });

  it("(12a) sin token: 401 en las dos rutas", async () => {
    const count = await app.inject({
      method: "GET",
      url: `${BASE}/unseen-count`,
    });
    const seen = await app.inject({ method: "POST", url: `${BASE}/seen` });
    expect(count.statusCode).toBe(401);
    expect(seen.statusCode).toBe(401);
  });

  it("(12b) otro gimnasio: sus encuentros no cuentan", async () => {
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
          description: "No cuenta desde El Templo.",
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

    expect(await unseenCount(viewer.token)).toBe(1);
    expect(await unseenIds(viewer.id)).toEqual(own.encuentroIds);
  });
});
