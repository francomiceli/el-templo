/**
 * Encuentros (fase 219, plan 08) — avisos programados contra MySQL real.
 *
 * El paso `queueDueEncuentroPushes` (`src/modules/encuentros/push.ts`) corre
 * dentro del tick de notificaciones. Acá se llama directo con un "ahora"
 * inyectado (sin fake timers), armado con `buildClassDateTime` en la zona de la
 * sede.
 *
 * Cobertura (EVT-02, EVT-06):
 *   (a) D-21.1 / 221 D-21: publicar → un aviso por activo CON TOKEN de todo el
 *       país del encuentro (de cualquier sede); ni otro país, ni inactivo, ni
 *       opt-out `anuncios`, ni sin token; dos ticks no duplican.
 *   (b) D-27: grupo de varias fechas → UN aviso por alumno, ruta a la primera.
 *   (c) "Avisar al publicar" apagado → nada.
 *   (d) D-21.2 / DP-27: recordatorio a las 10:00 del día anterior, solo a
 *       `asiste`, una vez; grupo publicado tarde → se reclama sin encolar; no
 *       sale después del inicio; una fecha cancelada no avisa.
 *   (e) D-27: un reservable no tiene recordatorio ni último llamado.
 *   (f) D-21.4 / DP-26 / 221 D-21: último llamado a los alumnos activos del país
 *       sin inscripción; ni de otro país, ni con cupo lleno ni publicado menos de
 *       48 h antes.
 *   (g) DP-26: grupo de varias fechas con muchos anotados no manda último llamado.
 *   (h) Segundo gimnasio: el tick de un gimnasio no toca al otro.
 *   (i) Hallazgo 1 / DP-33: `mi_templo` y ruta `/encuentros/<id>` en cada fila.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/push.test.ts
 */

process.env.DRY_RUN = "true";

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
} from "../../src/modules/shared/date-utils";
import { queueDueEncuentroPushes } from "../../src/modules/encuentros/push";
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
  seedEncuentro,
  seedInscripcion,
  seedSchedule,
  setUserStatus,
} from "./_fixtures";

const CTX_DOS: TenantContext = { tenantId: TENANT_DOS };

let app: FastifyInstance;
let branchA: number;
let branchB: number;
let branchEs: number;
let tz: string;
let today: string;
let seq = 0;

/** Instante de la sede: `date` en formato `YYYY-MM-DD` y `time` en `HH:MM`. */
const at = (date: string, time: string): Date =>
  buildClassDateTime(date, time, tz);

function tick(now?: Date, ctx: TenantContext = ENC_CTX) {
  return queueDueEncuentroPushes(app.db, ctx, app.log, now);
}

async function giveToken(
  userId: number,
  ctx: TenantContext = ENC_CTX,
): Promise<void> {
  seq += 1;
  await app.db.insert(schema.deviceTokens).values(
    tenantValues(ctx, {
      userId,
      token: `enc-push-tok-${userId}-${seq}-${Date.now().toString(36)}`,
      platform: "android" as const,
    }),
  );
}

async function setPreference(
  userId: number,
  category: "anuncios" | "entrenamiento",
  enabled: boolean,
): Promise<void> {
  await app.db
    .insert(schema.notificationPreferences)
    .values(tenantValues(ENC_CTX, { userId, category, enabled }));
}

/** Alumno activo de la sede pedida y, por defecto, con device token. */
async function reachableMember(
  opts: { branchId?: number; token?: boolean } = {},
): Promise<number> {
  const member = await seedActiveMember(app, {
    branchId: opts.branchId ?? branchA,
  });
  if (opts.token !== false) await giveToken(member.id);
  return member.id;
}

/** Relleno barato (INSERT directo) para llenar una fecha sin pagar un registro por alumno. */
async function fillerMemberIds(count: number): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 0; i < count; i += 1) {
    seq += 1;
    const [row] = await app.db
      .insert(schema.users)
      .values(
        tenantValues(ENC_CTX, {
          email: `enc-push-filler-${seq}-${Date.now().toString(36)}@test.com`,
          passwordHash: "x",
          firstName: "Relleno",
          lastName: `Push ${seq}`,
          role: "member" as const,
          status: "activo" as const,
          branchId: branchA,
        }),
      )
      .$returningId();
    ids.push(row.id);
  }
  return ids;
}

async function pending(
  ctx: TenantContext = ENC_CTX,
  inboxKind?: string,
): Promise<Array<typeof schema.pendingNotifications.$inferSelect>> {
  const rows = await app.db
    .select()
    .from(schema.pendingNotifications)
    .where(tenantWhere(schema.pendingNotifications, ctx));
  return inboxKind ? rows.filter((r) => r.inboxKind === inboxKind) : rows;
}

const idsOf = (rows: Array<{ userId: number }>): number[] =>
  rows.map((r) => r.userId).sort((a, b) => a - b);
const sorted = (ids: number[]): number[] => [...ids].sort((a, b) => a - b);

async function encuentroRow(id: number, ctx: TenantContext = ENC_CTX) {
  const [row] = await app.db
    .select()
    .from(schema.encuentros)
    .where(
      and(tenantWhere(schema.encuentros, ctx), eq(schema.encuentros.id, id)),
    );
  return row;
}

async function groupRow(id: number, ctx: TenantContext = ENC_CTX) {
  const [row] = await app.db
    .select()
    .from(schema.encuentroGrupos)
    .where(
      and(
        tenantWhere(schema.encuentroGrupos, ctx),
        eq(schema.encuentroGrupos.id, id),
      ),
    );
  return row;
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchA = branch.id;
  tz = branch.timezone;
  today = localToday(tz);

  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede B enc push ${suffix}`,
        code: `EP${suffix}`.slice(0, 20),
        country: "AR" as const,
        isActive: true,
        timezone: tz,
        isVirtual: false,
      }),
    )
    .$returningId();
  branchB = row.id;

  // Fase 221: una sede de España para los casos de país del aviso.
  const [rowEs] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES enc push ${suffix}`,
        code: `EQ${suffix}`.slice(0, 20),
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

// ═══════════════════════════════════════════════════════════════════════════
// (a)(b)(c) Al publicar
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — al publicar", () => {
  it("(a) avisa a los activos del país con token, de cualquier sede, una sola vez", async () => {
    const ok1 = await reachableMember();
    const ok2 = await reachableMember();
    // 221 D-21: antes solo llegaba a las sedes convocadas; ahora a todo el país.
    const otraSede = await reachableMember({ branchId: branchB });
    const deEspana = await reachableMember({ branchId: branchEs });
    const inactivo = await reachableMember();
    await setUserStatus(app, inactivo, "inactivo");
    const optOut = await reachableMember();
    await setPreference(optOut, "anuncios", false);
    // Apagar "entrenamiento" no le saca los anuncios.
    const otraCategoria = await reachableMember();
    await setPreference(otraCategoria, "entrenamiento", false);
    const sinToken = await reachableMember({ token: false });

    const { groupId, encuentroIds } = await seedEncuentro(app, {
      notifyOnPublish: true,
      title: "Asado de fin de año",
    });

    const first = await tick();
    expect(first).toMatchObject({ published: 1, queued: 4, failed: 0 });

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(idsOf(rows)).toEqual(sorted([ok1, ok2, otraSede, otraCategoria]));
    for (const excluded of [deEspana, inactivo, optOut, sinToken]) {
      expect(idsOf(rows)).not.toContain(excluded);
    }
    const [row] = rows;
    expect(row.title).toContain("Asado de fin de año");
    expect(row.route).toBe(`/encuentros/${encuentroIds[0]}`);
    expect(row.destinationType).toBe("app_section");
    expect(row.destinationSection).toBe("mi_templo");
    expect(row.whatsappText).toBeNull();
    expect(row.inboxRefId).toBe(groupId);
    expect(row.status).toBe("pending");
    expect((await groupRow(groupId)).publishPushQueuedAt).not.toBeNull();

    // Segundo tick: no vuelve a salir.
    const second = await tick();
    expect(second).toMatchObject({ published: 0, queued: 0, failed: 0 });
    expect(await pending(ENC_CTX, "encuentro_publicado")).toHaveLength(4);
  });

  it("(b) un grupo de 3 fechas manda UN aviso por alumno, con la ruta a la primera", async () => {
    const member = await reachableMember();
    const dates = [addDays(today, 14), addDays(today, 10), addDays(today, 12)];
    const { encuentroIds } = await seedEncuentro(app, {
      notifyOnPublish: true,
      dates,
    });

    await tick();

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(member);
    expect(rows[0].body).toContain("3 fechas desde el");
    // `seedEncuentro` ordena las fechas: la primera es la más próxima.
    expect(rows[0].route).toBe(`/encuentros/${encuentroIds[0]}`);
  });

  it("(c) con 'Avisar al publicar' apagado no sale nada", async () => {
    await reachableMember();
    const { groupId } = await seedEncuentro(app, { notifyOnPublish: false });

    const result = await tick();

    expect(result).toMatchObject({ published: 0, queued: 0, failed: 0 });
    expect(await pending()).toHaveLength(0);
    expect((await groupRow(groupId)).publishPushQueuedAt).toBeNull();
  });

  it("(c2) la audiencia es el país del encuentro: la lista vieja de sedes de cada fecha no cuenta", async () => {
    const enA = await reachableMember();
    const enB = await reachableMember({ branchId: branchB });
    const enEs = await reachableMember({ branchId: branchEs });
    const { groupId } = await seedEncuentro(app, {
      notifyOnPublish: true,
      dates: [addDays(today, 10), addDays(today, 12)],
      // Datos viejos: una fecha con una sola sede y la otra con una lista de otro país.
      scopeBranchIds: [branchA],
    });
    await app.db
      .update(schema.encuentros)
      .set({ scopeBranchIds: [branchEs] })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.groupId, groupId),
          eq(schema.encuentros.encuentroDate, addDays(today, 12)),
        ),
      );

    await tick();

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(idsOf(rows)).toEqual(sorted([enA, enB]));
    expect(idsOf(rows)).not.toContain(enEs);
    expect(rows.every((r) => r.inboxRefId === groupId)).toBe(true);
  });

  it("(c3) un encuentro de España avisa a los alumnos de España y a nadie de Argentina", async () => {
    const enA = await reachableMember();
    const enEs1 = await reachableMember({ branchId: branchEs });
    const enEs2 = await reachableMember({ branchId: branchEs });
    await seedEncuentro(app, {
      notifyOnPublish: true,
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });

    const result = await tick();

    expect(result).toMatchObject({ published: 1, queued: 2, failed: 0 });
    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(idsOf(rows)).toEqual(sorted([enEs1, enEs2]));
    expect(idsOf(rows)).not.toContain(enA);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (d) Recordatorio
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — recordatorio", () => {
  it("(d) sale a las 10:00 del día anterior solo a quienes asisten, una vez", async () => {
    const date = addDays(today, 10);
    // Publicado el día -2 a las 12:00: el último llamado (día -3) ya no corresponde
    // (DP-26) y el recordatorio sí (DP-27), así este caso mide solo el recordatorio.
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Salida al cerro",
      createdAt: at(addDays(date, -2), "12:00"),
    });
    const [id] = encuentroIds;
    await app.db
      .update(schema.encuentros)
      .set({ arrivalTime: "20:30" })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, id),
        ),
      );
    const asiste1 = await reachableMember();
    const asiste2 = await reachableMember();
    const espera = await reachableMember();
    const baja = await reachableMember();
    const optOut = await reachableMember();
    await setPreference(optOut, "entrenamiento", false);
    const sinToken = await reachableMember({ token: false });
    const noAnotado = await reachableMember();
    for (const userId of [asiste1, asiste2, optOut, sinToken]) {
      await seedInscripcion(app, {
        encuentroId: id,
        userId,
        status: "asiste",
      });
    }
    await seedInscripcion(app, {
      encuentroId: id,
      userId: espera,
      status: "espera",
      waitlistPosition: 1,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: baja,
      status: "baja",
    });

    // Antes de las 10:00 del día anterior: nada.
    const early = await tick(at(addDays(date, -1), "09:55"));
    expect(early).toMatchObject({ reminders: 0, queued: 0 });
    expect(await pending()).toHaveLength(0);
    expect((await encuentroRow(id)).reminderQueuedAt).toBeNull();

    // A las 10:05: una fila por inscripción que asiste y se puede avisar.
    const on = await tick(at(addDays(date, -1), "10:05"));
    expect(on).toMatchObject({ reminders: 1, queued: 2, failed: 0 });
    const rows = await pending(ENC_CTX, "encuentro_recordatorio");
    expect(idsOf(rows)).toEqual(sorted([asiste1, asiste2]));
    for (const excluded of [espera, baja, optOut, sinToken, noAnotado]) {
      expect(idsOf(rows)).not.toContain(excluded);
    }
    const [row] = rows;
    expect(row.title).toContain("Salida al cerro");
    expect(row.body).toContain("Llegá a las 20:30");
    expect(row.route).toBe(`/encuentros/${id}`);
    expect(row.destinationSection).toBe("mi_templo");
    expect(row.inboxRefId).toBe(id);
    expect((await encuentroRow(id)).reminderQueuedAt).not.toBeNull();

    // Segundo tick: nada nuevo.
    const again = await tick(at(addDays(date, -1), "10:10"));
    expect(again).toMatchObject({ reminders: 0, queued: 0 });
    expect(await pending(ENC_CTX, "encuentro_recordatorio")).toHaveLength(2);
  });

  it("(d2) DP-27: un grupo publicado después de esa hora no avisa, pero la fecha queda reclamada", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      // Publicado a las 12:00 del día anterior: el recordatorio de las 10:00 ya pasó.
      createdAt: at(addDays(date, -1), "12:00"),
    });
    const userId = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId,
      status: "asiste",
    });

    const result = await tick(at(addDays(date, -1), "12:30"));

    // `skipped: 2`: el recordatorio (DP-27) y el último llamado (DP-26), ambos descartados.
    expect(result).toMatchObject({ reminders: 0, queued: 0, skipped: 2 });
    expect(await pending()).toHaveLength(0);
    expect(
      (await encuentroRow(encuentroIds[0])).reminderQueuedAt,
    ).not.toBeNull();
  });

  it("(d3) no sale una vez empezado el encuentro, ni para una fecha cancelada", async () => {
    const date = addDays(today, 10);
    // Publicados el día -2: el último llamado queda descartado y no ensucia el caso.
    const createdAt = at(addDays(date, -2), "12:00");
    const late = await seedEncuentro(app, {
      dates: [date],
      startTime: "21:00",
      createdAt,
    });
    const cancelled = await seedEncuentro(app, { dates: [date], createdAt });
    await app.db
      .update(schema.encuentros)
      .set({ status: "cancelado", cancelledAt: new Date() })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, cancelled.encuentroIds[0]),
        ),
      );
    const userId = await reachableMember();
    for (const encuentroId of [
      late.encuentroIds[0],
      cancelled.encuentroIds[0],
    ]) {
      await seedInscripcion(app, { encuentroId, userId, status: "asiste" });
    }

    // Ya empezó: 21:30 del mismo día.
    const afterStart = await tick(at(date, "21:30"));
    expect(afterStart).toMatchObject({ reminders: 0, queued: 0, skipped: 0 });
    expect(
      (await encuentroRow(late.encuentroIds[0])).reminderQueuedAt,
    ).toBeNull();
    // La cancelada no avisa aunque sea la hora.
    const onTime = await tick(at(addDays(date, -1), "10:05"));
    expect(onTime).toMatchObject({ reminders: 1, queued: 1 });
    const rows = await pending(ENC_CTX, "encuentro_recordatorio");
    expect(rows.map((r) => r.inboxRefId)).toEqual([late.encuentroIds[0]]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (e) Reservables
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — reservables", () => {
  it("(e) un reservable no tiene recordatorio ni último llamado propios", async () => {
    // Una fecha a 10 días de hoy caería cualquier día: buscar el lunes siguiente.
    let date = addDays(today, 10);
    while (new Date(`${date}T12:00:00Z`).getUTCDay() !== 1) {
      date = addDays(date, 1);
    }
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 1,
    });
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
      dates: [date],
      startTime: schedule.startTime,
    });
    const userId = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId,
      status: "asiste",
    });
    await reachableMember();

    const reminderTime = await tick(at(addDays(date, -1), "10:05"));
    const lastCallTime = await tick(at(addDays(date, -3), "10:05"));

    expect(reminderTime).toMatchObject({
      reminders: 0,
      lastCalls: 0,
      queued: 0,
    });
    expect(lastCallTime).toMatchObject({
      reminders: 0,
      lastCalls: 0,
      queued: 0,
    });
    expect(await pending()).toHaveLength(0);
    const row = await encuentroRow(encuentroIds[0]);
    expect(row.reminderQueuedAt).toBeNull();
    expect(row.lastCallQueuedAt).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (f)(g) Último llamado
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — último llamado", () => {
  it("(f) sale 3 días antes a los activos del país sin inscripción viva", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Trekking",
    });
    const [id] = encuentroIds;
    const libre1 = await reachableMember();
    const libre2 = await reachableMember();
    const anotado = await reachableMember();
    const enEspera = await reachableMember();
    const bajaPrevia = await reachableMember();
    const otraSede = await reachableMember({ branchId: branchB });
    const deEspana = await reachableMember({ branchId: branchEs });
    const optOut = await reachableMember();
    await setPreference(optOut, "anuncios", false);
    const sinToken = await reachableMember({ token: false });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: anotado,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: enEspera,
      status: "espera",
      waitlistPosition: 1,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: bajaPrevia,
      status: "baja",
    });

    const early = await tick(at(addDays(date, -3), "09:55"));
    expect(early).toMatchObject({ lastCalls: 0, queued: 0 });

    const result = await tick(at(addDays(date, -3), "10:05"));
    expect(result).toMatchObject({ lastCalls: 1, failed: 0 });

    const rows = await pending(ENC_CTX, "encuentro_ultimo_llamado");
    expect(idsOf(rows)).toEqual(sorted([libre1, libre2, bajaPrevia, otraSede]));
    for (const excluded of [anotado, enEspera, deEspana, optOut, sinToken]) {
      expect(idsOf(rows)).not.toContain(excluded);
    }
    const [row] = rows;
    expect(row.title).toContain("Trekking");
    expect(row.route).toBe(`/encuentros/${id}`);
    expect(row.destinationSection).toBe("mi_templo");
    expect(row.inboxRefId).toBe(id);
    expect((await encuentroRow(id)).lastCallQueuedAt).not.toBeNull();

    // Una sola vez por fecha.
    const again = await tick(at(addDays(date, -3), "10:10"));
    expect(again).toMatchObject({ lastCalls: 0, queued: 0 });
    expect(await pending(ENC_CTX, "encuentro_ultimo_llamado")).toHaveLength(4);
  });

  it("(f1b) el último llamado de un encuentro de España llega a España y a nadie de Argentina", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const enEs = await reachableMember({ branchId: branchEs });
    const enEsAnotado = await reachableMember({ branchId: branchEs });
    const enA = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: enEsAnotado,
      status: "asiste",
    });

    const madridNow = buildClassDateTime(
      addDays(date, -3),
      "10:05",
      "Europe/Madrid",
    );
    const result = await tick(madridNow);

    expect(result).toMatchObject({ lastCalls: 1, failed: 0 });
    const rows = await pending(ENC_CTX, "encuentro_ultimo_llamado");
    expect(idsOf(rows)).toEqual([enEs]);
    expect(idsOf(rows)).not.toContain(enA);
  });

  it("(f2) con el cupo lleno no sale (y la fecha queda reclamada)", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      capacity: 1,
    });
    const going = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: going,
      status: "asiste",
    });
    await reachableMember();

    const result = await tick(at(addDays(date, -3), "10:05"));

    expect(result).toMatchObject({ lastCalls: 0, queued: 0, skipped: 1 });
    expect(await pending(ENC_CTX, "encuentro_ultimo_llamado")).toHaveLength(0);
    expect(
      (await encuentroRow(encuentroIds[0])).lastCallQueuedAt,
    ).not.toBeNull();
  });

  it("(f3) publicado menos de 48 h antes de esa hora no sale", async () => {
    const date = addDays(today, 10);
    // Publicado el día -4 a las 12:00: 22 h antes de la hora del llamado (día -3, 10:00).
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      createdAt: at(addDays(date, -4), "12:00"),
    });
    await reachableMember();

    const result = await tick(at(addDays(date, -3), "10:05"));

    expect(result).toMatchObject({ lastCalls: 0, queued: 0, skipped: 1 });
    expect(await pending()).toHaveLength(0);
    expect(
      (await encuentroRow(encuentroIds[0])).lastCallQueuedAt,
    ).not.toBeNull();
  });

  it("(g) DP-26: grupo de 2 fechas sin cupo con 12 anotados no manda; con 3 sí", async () => {
    const dates = [addDays(today, 10), addDays(today, 17)];
    const { encuentroIds } = await seedEncuentro(app, { dates });
    const [busy, quiet] = encuentroIds;
    for (const userId of await fillerMemberIds(12)) {
      await seedInscripcion(app, {
        encuentroId: busy,
        userId,
        status: "asiste",
      });
    }
    for (const userId of await fillerMemberIds(3)) {
      await seedInscripcion(app, {
        encuentroId: quiet,
        userId,
        status: "asiste",
      });
    }
    const target = await reachableMember();

    // Mismo instante para las dos: el llamado de cada una sale 3 días antes de su fecha.
    const busyTick = await tick(at(addDays(dates[0], -3), "10:05"));
    expect(busyTick).toMatchObject({ lastCalls: 0, queued: 0, skipped: 1 });
    expect(await pending(ENC_CTX, "encuentro_ultimo_llamado")).toHaveLength(0);

    const quietTick = await tick(at(addDays(dates[1], -3), "10:05"));
    expect(quietTick).toMatchObject({ lastCalls: 1 });
    const rows = await pending(ENC_CTX, "encuentro_ultimo_llamado");
    expect(idsOf(rows)).toEqual([target]);
    expect(rows[0].inboxRefId).toBe(quiet);
    expect(rows[0].body).toContain("Ya hay 3 en lista");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (h) Segundo gimnasio
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — segundo gimnasio", () => {
  it("(h) el tick de un gimnasio no encola nada del otro", async () => {
    const date = addDays(today, 10);
    const gym2 = await seedSecondTenant(app);
    const [socio] = gym2.socios;
    await app.db
      .update(schema.users)
      .set({ status: "activo" })
      .where(
        and(tenantWhere(schema.users, CTX_DOS), eq(schema.users.id, socio.id)),
      );
    await giveToken(socio.id, CTX_DOS);
    const [group] = await app.db
      .insert(schema.encuentroGrupos)
      .values(tenantValues(CTX_DOS, { notifyOnPublish: true }))
      .$returningId();
    const [foreign] = await app.db
      .insert(schema.encuentros)
      .values(
        tenantValues(CTX_DOS, {
          groupId: group.id,
          title: "Encuentro del otro gimnasio",
          description: "No es de El Templo.",
          encuentroDate: date,
          startTime: "21:00",
          branchId: gym2.branchId,
          scopeBranchIds: [],
          country: "AR",
          timezone: tz,
        }),
      )
      .$returningId();
    await app.db.insert(schema.encuentroInscripciones).values(
      tenantValues(CTX_DOS, {
        encuentroId: foreign.id,
        userId: socio.id,
        status: "asiste" as const,
      }),
    );
    // Y uno propio, para comprobar que el tick de El Templo sí trabaja.
    const own = await reachableMember();
    await seedEncuentro(app, { notifyOnPublish: true });

    const mine = await tick(at(addDays(date, -1), "10:05"));

    expect(mine.failed).toBe(0);
    const mineRows = await pending(ENC_CTX);
    expect(mineRows.length).toBeGreaterThanOrEqual(1);
    expect(mineRows.every((r) => r.userId === own)).toBe(true);
    expect(await pending(CTX_DOS)).toHaveLength(0);
    expect((await groupRow(group.id, CTX_DOS)).publishPushQueuedAt).toBeNull();
    expect(
      (await encuentroRow(foreign.id, CTX_DOS)).reminderQueuedAt,
    ).toBeNull();

    // El mismo paso con el ctx del gimnasio 2 sí encola lo suyo: la siembra es válida.
    const theirs = await tick(at(addDays(date, -1), "10:05"), CTX_DOS);
    expect(theirs.failed).toBe(0);
    expect(theirs.published).toBe(1);
    expect(theirs.reminders).toBe(1);
    const theirRows = await pending(CTX_DOS);
    expect(theirRows.length).toBeGreaterThanOrEqual(2);
    expect(theirRows.every((r) => r.userId === socio.id)).toBe(true);
    // El gimnasio 1 sigue con sus filas de antes.
    expect(await pending(ENC_CTX)).toHaveLength(mineRows.length);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (i) Textos propios de los avisos (mig 0374)
// ═══════════════════════════════════════════════════════════════════════════

describe("avisos de encuentros — textos propios del grupo", () => {
  it("(i1) al publicar: título y cuerpo propios reemplazan al texto automático", async () => {
    const member = await reachableMember();
    const { encuentroIds } = await seedEncuentro(app, {
      notifyOnPublish: true,
      title: "Asado de fin de año",
      publishPushTitle: "¡Se viene el asado!",
      publishPushBody: "Sábado en la terraza. Anotate antes de que se llene.",
    });

    await tick();

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(member);
    expect(rows[0].title).toBe("¡Se viene el asado!");
    expect(rows[0].body).toBe(
      "Sábado en la terraza. Anotate antes de que se llene.",
    );
    // El destino no cambia.
    expect(rows[0].route).toBe(`/encuentros/${encuentroIds[0]}`);
    expect(rows[0].destinationSection).toBe("mi_templo");
  });

  it("(i2) al publicar: solo título propio deja el cuerpo automático, y al revés", async () => {
    await reachableMember();
    await seedEncuentro(app, {
      notifyOnPublish: true,
      title: "Solo título",
      publishPushTitle: "Título propio",
    });
    await seedEncuentro(app, {
      notifyOnPublish: true,
      title: "Solo cuerpo",
      publishPushBody: "Cuerpo propio",
    });

    await tick();

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(rows).toHaveLength(2);
    const soloTitulo = rows.find((r) => r.title === "Título propio");
    expect(soloTitulo).toBeDefined();
    expect(soloTitulo!.body).toContain("Sumate a la lista.");
    const soloCuerpo = rows.find((r) => r.body === "Cuerpo propio");
    expect(soloCuerpo).toBeDefined();
    expect(soloCuerpo!.title).toBe("Nuevo encuentro: Solo cuerpo");
  });

  it("(i3) al publicar un grupo de varias fechas también usa el texto propio", async () => {
    await reachableMember();
    await seedEncuentro(app, {
      notifyOnPublish: true,
      dates: [addDays(today, 10), addDays(today, 17)],
      publishPushTitle: "Ciclo de encuentros",
      publishPushBody: "Dos fechas, elegí las que puedas.",
    });

    await tick();

    const rows = await pending(ENC_CTX, "encuentro_publicado");
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Ciclo de encuentros");
    expect(rows[0].body).toBe("Dos fechas, elegí las que puedas.");
  });

  it("(i4) último llamado: el texto propio sale igual aunque haya anotados", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Trekking",
      lastCallPushTitle: "Últimos lugares para el trekking",
      lastCallPushBody: "Quedan pocos cupos, sumate.",
    });
    const libre = await reachableMember();
    const anotado = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: anotado,
      status: "asiste",
    });

    const result = await tick(at(addDays(date, -3), "10:05"));

    expect(result).toMatchObject({ lastCalls: 1, failed: 0 });
    const rows = await pending(ENC_CTX, "encuentro_ultimo_llamado");
    expect(idsOf(rows)).toEqual([libre]);
    expect(rows[0].title).toBe("Últimos lugares para el trekking");
    expect(rows[0].body).toBe("Quedan pocos cupos, sumate.");
    expect(rows[0].route).toBe(`/encuentros/${encuentroIds[0]}`);
  });

  it("(i5) último llamado: solo título propio deja el cuerpo automático con los anotados", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Trekking",
      lastCallPushTitle: "Trekking en 3 días",
    });
    await reachableMember();
    const anotado = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: anotado,
      status: "asiste",
    });

    await tick(at(addDays(date, -3), "10:05"));

    const rows = await pending(ENC_CTX, "encuentro_ultimo_llamado");
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Trekking en 3 días");
    expect(rows[0].body).toBe("Ya hay 1 en lista. ¿Te sumás?");
  });

  it("(i6) recordatorio: el texto propio reemplaza al automático", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Salida al cerro",
      createdAt: at(addDays(date, -2), "12:00"),
      reminderPushTitle: "Mañana nos vemos",
      reminderPushBody: "Traé agua y buena onda.",
    });
    const asiste = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: asiste,
      status: "asiste",
    });

    const result = await tick(at(addDays(date, -1), "10:05"));

    expect(result).toMatchObject({ reminders: 1, failed: 0 });
    const rows = await pending(ENC_CTX, "encuentro_recordatorio");
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Mañana nos vemos");
    expect(rows[0].body).toBe("Traé agua y buena onda.");
    expect(rows[0].route).toBe(`/encuentros/${encuentroIds[0]}`);
  });

  it("(i7) recordatorio: solo cuerpo propio deja el título automático", async () => {
    const date = addDays(today, 10);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [date],
      title: "Salida al cerro",
      createdAt: at(addDays(date, -2), "12:00"),
      reminderPushBody: "Cuerpo propio del recordatorio",
    });
    const asiste = await reachableMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: asiste,
      status: "asiste",
    });

    await tick(at(addDays(date, -1), "10:05"));

    const rows = await pending(ENC_CTX, "encuentro_recordatorio");
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Mañana: Salida al cerro");
    expect(rows[0].body).toBe("Cuerpo propio del recordatorio");
  });

  it("(i8) un grupo de varias fechas usa el mismo texto propio en cada fecha", async () => {
    const d1 = addDays(today, 10);
    const d2 = addDays(today, 11);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [d1, d2],
      title: "Ciclo",
      createdAt: at(addDays(d1, -2), "12:00"),
      reminderPushTitle: "Mañana es el encuentro",
    });
    const asiste = await reachableMember();
    for (const id of encuentroIds) {
      await seedInscripcion(app, {
        encuentroId: id,
        userId: asiste,
        status: "asiste",
      });
    }

    await tick(at(addDays(d1, -1), "10:05"));
    await tick(at(addDays(d2, -1), "10:05"));

    const rows = await pending(ENC_CTX, "encuentro_recordatorio");
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.title === "Mañana es el encuentro")).toBe(true);
  });
});
