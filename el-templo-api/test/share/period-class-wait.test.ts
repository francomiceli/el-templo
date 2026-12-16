// Integración: las clases reservadas del día que hacen esperar al aviso de «Mi semana» (2026-12-15).
//
// Prueba `loadBookedClassEnds` contra MySQL real, sin depender de la hora en que corre el test:
// las reservas se siembran en un día fijo y se compara el instante de fin que devuelve con el que
// arma `buildClassDateTime` en la zona de la sede. La decisión «esperar o no» (con «ahora») es
// pura y la cubre `test/unit/share-period-class-wait.test.ts`; el proveedor que las une, el unit
// `test/unit/share-period-splash.test.ts`.
//
//   (1) Una reserva del día: devuelve el fin de la clase en la zona de la sede.
//   (2) Reservado, QR escaneado y confirmado cuentan; cancelada, lista de espera y ausente no.
//   (3) Las reservas de otro día no cuentan.
//   (4) Las reservas de otro alumno no cuentan.
//   (5) Dos clases el mismo día: devuelve los dos fines.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import {
  TEMPLO_CTX,
  insertActivityWithSchedule,
  insertBooking,
} from "../fixtures/wellhub-personas";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  DEFAULT_TENANT_TIMEZONE,
  buildClassDateTime,
} from "../../src/modules/shared/date-utils";
import { loadBookedClassEnds } from "../../src/modules/share/period-class-wait";

/** Un viernes fijo: la consulta no mira el reloj, solo la fecha que recibe. */
const DAY = "2026-12-18";

describe("Aviso de Mi semana: clases reservadas del día (loadBookedClassEnds)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let sedeTz: string;
  let eveningScheduleId: number;
  let morningScheduleId: number;
  const createdActivityIds: number[] = [];
  let memberSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    const [branch] = await app.db
      .select({
        id: schema.branches.id,
        timezone: schema.branches.timezone,
      })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, TEMPLO_CTX),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .limit(1);
    expect(branch, "el gimnasio 1 no tiene sedes activas").toBeDefined();
    branchId = branch.id;
    sedeTz = branch.timezone ?? DEFAULT_TENANT_TIMEZONE;

    const evening = await insertActivityWithSchedule(app, {
      branchId,
      name: `Clase espera aviso 19 ${Date.now().toString(36)}`,
      startTime: "19:00",
      endTime: "20:00",
      dayOfWeek: 5,
    });
    const morning = await insertActivityWithSchedule(app, {
      branchId,
      name: `Clase espera aviso 8 ${Date.now().toString(36)}`,
      startTime: "08:00",
      endTime: "09:00",
      dayOfWeek: 5,
    });
    eveningScheduleId = evening.scheduleId;
    morningScheduleId = morning.scheduleId;
    createdActivityIds.push(evening.activityId, morning.activityId);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    for (const scheduleId of [eveningScheduleId, morningScheduleId]) {
      await app.db
        .delete(schema.schedules)
        .where(
          and(
            tenantWhere(schema.schedules, TEMPLO_CTX),
            eq(schema.schedules.id, scheduleId),
          ),
        );
    }
    for (const activityId of createdActivityIds) {
      await app.db
        .delete(schema.activities)
        .where(
          and(
            tenantWhere(schema.activities, TEMPLO_CTX),
            eq(schema.activities.id, activityId),
          ),
        );
    }
    await app.close();
  });

  async function member(): Promise<number> {
    memberSeq += 1;
    const m = await createTestMember(app, {
      branchId,
      firstName: "Espera",
      lastName: `Clase${memberSeq}X`,
    });
    return m.id;
  }

  const endAt = (hhmm: string) => buildClassDateTime(DAY, hhmm, sedeTz);

  it("(1) una reserva del día devuelve el fin de la clase en la zona de la sede", async () => {
    const userId = await member();
    await insertBooking(app, {
      memberId: userId,
      scheduleId: eveningScheduleId,
      bookingDate: DAY,
    });

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends.map((d) => d.getTime())).toEqual([endAt("20:00").getTime()]);
  });

  it.each([
    ["reservado", true],
    ["qr_escaneado", true],
    ["confirmado", true],
    ["cancelado", false],
    ["no_show", false],
  ] as const)("(2) una reserva %s cuenta: %s", async (status, counts) => {
    const userId = await member();
    await insertBooking(app, {
      memberId: userId,
      scheduleId: eveningScheduleId,
      bookingDate: DAY,
      status,
    });

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends.length).toBe(counts ? 1 : 0);
  });

  it("(2b) la lista de espera no cuenta", async () => {
    const userId = await member();
    await app.db.insert(schema.bookings).values(
      tenantValues(TEMPLO_CTX, {
        memberId: userId,
        scheduleId: eveningScheduleId,
        bookingDate: DAY,
        status: "lista_espera" as const,
        waitlistPosition: 1,
      }),
    );

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends).toEqual([]);
  });

  it("(3) las reservas de otro día no cuentan", async () => {
    const userId = await member();
    await insertBooking(app, {
      memberId: userId,
      scheduleId: eveningScheduleId,
      bookingDate: "2026-12-11",
    });

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends).toEqual([]);
  });

  it("(4) las reservas de otro alumno no cuentan", async () => {
    const userId = await member();
    const other = await member();
    await insertBooking(app, {
      memberId: other,
      scheduleId: eveningScheduleId,
      bookingDate: DAY,
    });

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends).toEqual([]);
  });

  it("(5) dos clases el mismo día devuelven los dos fines", async () => {
    const userId = await member();
    await insertBooking(app, {
      memberId: userId,
      scheduleId: eveningScheduleId,
      bookingDate: DAY,
    });
    await insertBooking(app, {
      memberId: userId,
      scheduleId: morningScheduleId,
      bookingDate: DAY,
    });

    const ends = await loadBookedClassEnds(app.db, TEMPLO_CTX, userId, DAY);

    expect(ends.map((d) => d.getTime()).sort((a, b) => a - b)).toEqual([
      endAt("09:00").getTime(),
      endAt("20:00").getTime(),
    ]);
  });
});
