/**
 * Encuentros (fase 219, plan 07) — edición, cancelación, sumar fechas y anotados
 * del admin contra MySQL real.
 *
 * Cobertura (EVT-01, EVT-02, EVT-05):
 *   (1) Cambiar el lugar de UNA fecha: marca de cambio, lugar anterior y un aviso
 *       `encuentro_cambio` por anotado y por persona en espera.
 *   (2) Hora y lugar juntos: "Cambiaron los datos" y los avisos de recordatorio
 *       vuelven a quedar pendientes (DP-29).
 *   (3) Hallazgo 7: dos cambios seguidos llegan los dos a la bandeja.
 *   (4) DP-19: subir o quitar el cupo hace entrar a la lista de espera, con Aura.
 *   (5) Campos fijos (DP-36), cupo menor a los anotados, body vacío.
 *   (6) 221 D-22: scopeBranchIds de un panel viejo se acepta y se ignora.
 *   (7) Reservable: hora y lugar son del horario; la fecha cae el día del horario.
 *   (8) Cancelar una fecha: las demás siguen, el Aura no se toca, avisos.
 *   (9) Sumar fechas: copia la fecha, sin aviso de publicación, tope de 6.
 *   (10) Anotados para gerencia (ocultos marcados) y números de un reservable.
 *   (11) Roles: admin_sede no escribe, y lee las de su país.
 *   (12) Segundo gimnasio: 404 en todo.
 *   (13) Una fecha cancelada o empezada no se edita ni se cancela.
 *   221 CR-01: un `admin` que no es dueño solo ve y toca encuentros de su país
 *       (404 en detalle, anotados, editar, cancelar y sumar fechas).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/admin-edit.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  ENCUENTRO_AURA_REFERENCE,
  isoWeekday,
} from "../../src/modules/encuentros/rules";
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
} from "./_fixtures";

const BASE = "/api/admin/encuentros";
const MEMBERS = "/api/members/encuentros";

let app: FastifyInstance;
let branchA: number;
let branchB: number;
let branchEs: number;
let tz: string;
let owner: string;
let adminSede: string;
let coach: string;
let seq = 0;

interface Member {
  id: number;
  token: string;
}

interface Detail {
  id: number;
  title: string;
  placeLabel: string;
  placeName: string | null;
  placeBranchId: number | null;
  startTime: string;
  date: string;
  capacity: number | null;
  goingCount: number;
  waitlistCount: number;
  scopeBranchIds: number[];
  auraAmount: number;
  mode: string;
  scheduleDayOfWeek: number | null;
  groupDates: Array<{ id: number; date: string; status: string }>;
}

function authed(token: string) {
  return { authorization: `Bearer ${token}` };
}

function patch(token: string, id: number, payload: object) {
  return app.inject({
    method: "PATCH",
    url: `${BASE}/${id}`,
    headers: authed(token),
    payload,
  });
}

function cancel(token: string, id: number) {
  return app.inject({
    method: "POST",
    url: `${BASE}/${id}/cancel`,
    headers: authed(token),
  });
}

function addDatesReq(token: string, id: number, dates: string[]) {
  return app.inject({
    method: "POST",
    url: `${BASE}/${id}/dates`,
    headers: authed(token),
    payload: { dates },
  });
}

function attendeesReq(token: string, id: number) {
  return app.inject({
    method: "GET",
    url: `${BASE}/${id}/attendees`,
    headers: authed(token),
  });
}

function memberAttend(token: string, id: number) {
  return app.inject({
    method: "POST",
    url: `${MEMBERS}/${id}/attend`,
    headers: authed(token),
    payload: {},
  });
}

function newMember(): Promise<Member> {
  return seedActiveMember(app, { branchId: branchA });
}

function today(): string {
  return localToday(tz);
}

/** Fecha a partir de hoy+7 cuyo día de la semana ISO es `isoDay` (1 lun .. 7 dom). */
function nextWeekday(isoDay: number): string {
  let date = addDays(today(), 7);
  while (isoWeekday(date) !== isoDay) date = addDays(date, 1);
  return date;
}

async function encuentroRow(id: number) {
  const [row] = await app.db
    .select()
    .from(schema.encuentros)
    .where(
      and(
        tenantWhere(schema.encuentros, ENC_CTX),
        eq(schema.encuentros.id, id),
      ),
    );
  return row;
}

async function groupRow(id: number) {
  const [row] = await app.db
    .select()
    .from(schema.encuentroGrupos)
    .where(
      and(
        tenantWhere(schema.encuentroGrupos, ENC_CTX),
        eq(schema.encuentroGrupos.id, id),
      ),
    );
  return row;
}

async function inscripcion(encuentroId: number, userId: number) {
  const [row] = await app.db
    .select()
    .from(schema.encuentroInscripciones)
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ENC_CTX),
        eq(schema.encuentroInscripciones.encuentroId, encuentroId),
        eq(schema.encuentroInscripciones.userId, userId),
      ),
    );
  return row;
}

async function branchName(id: number): Promise<string> {
  const [row] = await app.db
    .select({ name: schema.branches.name })
    .from(schema.branches)
    .where(
      and(tenantWhere(schema.branches, ENC_CTX), eq(schema.branches.id, id)),
    );
  return row.name;
}

async function balance(userId: number): Promise<number> {
  const [row] = await app.db
    .select({ balance: schema.auraBalances.balance })
    .from(schema.auraBalances)
    .where(
      and(
        tenantWhere(schema.auraBalances, ENC_CTX),
        eq(schema.auraBalances.userId, userId),
      ),
    );
  return row?.balance ?? 0;
}

async function ledger(userId: number) {
  return app.db
    .select()
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, ENC_CTX),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.sourceType, "encuentro"),
      ),
    )
    .orderBy(asc(schema.auraTransactions.id));
}

/** Avisos de un tipo: van a la cola (con token) o a la bandeja (sin token). */
async function notices(userId: number, kind: string) {
  const inbox = await app.db
    .select({
      route: schema.memberNotifications.route,
      title: schema.memberNotifications.title,
      body: schema.memberNotifications.body,
    })
    .from(schema.memberNotifications)
    .where(
      and(
        tenantWhere(schema.memberNotifications, ENC_CTX),
        eq(schema.memberNotifications.userId, userId),
        eq(schema.memberNotifications.kind, kind),
      ),
    );
  const queued = await app.db
    .select({
      route: schema.pendingNotifications.route,
      title: schema.pendingNotifications.title,
      body: schema.pendingNotifications.body,
    })
    .from(schema.pendingNotifications)
    .where(
      and(
        tenantWhere(schema.pendingNotifications, ENC_CTX),
        eq(schema.pendingNotifications.userId, userId),
        eq(schema.pendingNotifications.inboxKind, kind),
      ),
    );
  return [...inbox, ...queued];
}

/** Siembra las partes de la comunidad de un alumno (patrón de member-read). */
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

async function staffToken(
  role: "admin" | "admin_sede" | "coach",
): Promise<string> {
  seq += 1;
  const email = `enc-edit-${role}-${seq}-${Date.now().toString(36)}@test.com`;
  await createStaffUser(app, {
    email,
    password: "pass123456",
    firstName: "Enc",
    lastName: role,
    role,
    branchId: branchA,
  });
  return getAuthToken(app, email, "pass123456");
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchA = branch.id;
  tz = branch.timezone;
  const suffix = Date.now().toString(36).slice(-6);
  const [branchBRow] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede B encuentros edit ${suffix}`,
        code: `EE${suffix}`.slice(0, 20),
        country: "AR" as const,
        isActive: true,
        timezone: tz,
        isVirtual: false,
      }),
    )
    .$returningId();
  branchB = branchBRow.id;

  // Fase 221: una sede de España para los casos de país del encuentro.
  const [branchEsRow] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES encuentros edit ${suffix}`,
        code: `EF${suffix}`.slice(0, 20),
        country: "ES" as const,
        isActive: true,
        timezone: "Europe/Madrid",
        isVirtual: false,
      }),
    )
    .$returningId();
  branchEs = branchEsRow.id;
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
  // PRIMERO limpiar, DESPUÉS sembrar el gimnasio 2 (ver second-tenant.ts).
  await cleanAllTestData(app);
  owner = await ownerToken(app);
  adminSede = await staffToken("admin_sede");
  coach = await staffToken("coach");
});

// ═══════════════════════════════════════════════════════════════════════════
// (1)-(3) Cambios de lugar, hora y fecha
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — cambios y avisos", () => {
  it("(1) cambiar el lugar marca el cambio, guarda el lugar anterior y avisa a anotados y espera", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      capacity: 2,
      dates: [addDays(today(), 10), addDays(today(), 11)],
    });
    const [first, second] = encuentroIds;
    const going1 = await newMember();
    const going2 = await newMember();
    const waiting = await newMember();
    await seedInscripcion(app, {
      encuentroId: first,
      userId: going1.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: first,
      userId: going2.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: first,
      userId: waiting.id,
      status: "espera",
      waitlistPosition: 1,
    });
    const bystander = await newMember();
    await seedInscripcion(app, {
      encuentroId: second,
      userId: bystander.id,
      status: "asiste",
    });

    const res = await patch(owner, first, {
      placeBranchId: null,
      placeName: "Parque Central",
    });

    expect(res.statusCode).toBe(200);
    const detail = res.json() as Detail;
    expect(detail.placeLabel).toBe("Parque Central");
    expect(detail.placeBranchId).toBeNull();

    const row = await encuentroRow(first);
    expect(row.changedFields).toEqual(["lugar"]);
    expect(row.previousPlace).toBe(await branchName(branchA));
    expect(row.changedAt).not.toBeNull();

    for (const person of [going1, going2, waiting]) {
      const found = await notices(person.id, "encuentro_cambio");
      expect(found).toHaveLength(1);
      expect(found[0].route).toBe(`/encuentros/${first}`);
      expect(found[0].title).toContain("Cambió el lugar");
    }

    // Las otras fechas del grupo no cambian ni avisan.
    const other = await encuentroRow(second);
    expect(other.changedFields).toBeNull();
    expect(other.branchId).toBe(branchA);
    expect(await notices(bystander.id, "encuentro_cambio")).toHaveLength(0);
  });

  it("(2) hora y lugar juntos dicen 'Cambiaron los datos' y reabren los avisos de recordatorio", async () => {
    const { encuentroIds } = await seedEncuentro(app, { startTime: "21:00" });
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });
    const stamp = new Date();
    await app.db
      .update(schema.encuentros)
      .set({ reminderQueuedAt: stamp, lastCallQueuedAt: stamp })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, id),
        ),
      );

    const res = await patch(owner, id, {
      startTime: "20:00",
      placeBranchId: null,
      placeName: "Plaza",
    });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.changedFields).toEqual(["hora", "lugar"]);
    expect(row.reminderQueuedAt).toBeNull();
    expect(row.lastCallQueuedAt).toBeNull();
    const found = await notices(member.id, "encuentro_cambio");
    expect(found).toHaveLength(1);
    expect(found[0].title).toContain("Cambiaron los datos");
  });

  it("(2b) un cambio de fecha mueve la fecha y reabre los avisos; un cambio solo de título no marca nada", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });
    const stamp = new Date();
    await app.db
      .update(schema.encuentros)
      .set({ reminderQueuedAt: stamp })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, id),
        ),
      );

    const titleOnly = await patch(owner, id, { title: "Otro título" });
    expect(titleOnly.statusCode).toBe(200);
    let row = await encuentroRow(id);
    expect(row.title).toBe("Otro título");
    expect(row.changedFields).toBeNull();
    expect(row.reminderQueuedAt).not.toBeNull();
    expect(await notices(member.id, "encuentro_cambio")).toHaveLength(0);

    const newDate = addDays(today(), 12);
    const moved = await patch(owner, id, { date: newDate });
    expect(moved.statusCode).toBe(200);
    expect((moved.json() as Detail).date).toBe(newDate);
    row = await encuentroRow(id);
    expect(row.changedFields).toEqual(["fecha"]);
    expect(row.reminderQueuedAt).toBeNull();
    const found = await notices(member.id, "encuentro_cambio");
    expect(found).toHaveLength(1);
    expect(found[0].title).toContain("Cambió la fecha");

    const past = await patch(owner, id, { date: addDays(today(), -1) });
    expect(past.statusCode).toBe(400);
  });

  it("(3) Hallazgo 7: dos cambios seguidos del mismo encuentro llegan los dos a la bandeja", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });

    const first = await patch(owner, id, {
      placeBranchId: null,
      placeName: "Parque Uno",
    });
    const second = await patch(owner, id, { placeName: "Parque Dos" });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    const found = await notices(member.id, "encuentro_cambio");
    expect(found).toHaveLength(2);
    // El lugar anterior es el inmediato (DP-31).
    expect((await encuentroRow(id)).previousPlace).toBe("Parque Uno");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (4)-(6) Cupo, campos fijos y sedes
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — cupo, campos fijos y sedes", () => {
  it("(4) DP-19: subir el cupo hace entrar a la espera en orden, con Aura y aviso; quitarlo hace entrar al resto", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      capacity: 2,
      auraAmount: 2,
    });
    const id = encuentroIds[0];
    const holder1 = await newMember();
    const holder2 = await newMember();
    const w1 = await newMember();
    const w2 = await newMember();
    const w3 = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: holder1.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: holder2.id,
      status: "asiste",
    });
    // Se siembran en desorden: manda el puesto, no el id.
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w3.id,
      status: "espera",
      waitlistPosition: 3,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w1.id,
      status: "espera",
      waitlistPosition: 1,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w2.id,
      status: "espera",
      waitlistPosition: 2,
    });

    const up = await patch(owner, id, { capacity: 3 });

    expect(up.statusCode).toBe(200);
    const upDetail = up.json() as Detail;
    expect(upDetail.capacity).toBe(3);
    expect(upDetail.goingCount).toBe(3);
    expect(upDetail.waitlistCount).toBe(2);
    expect((await inscripcion(id, w1.id)).status).toBe("asiste");
    expect((await inscripcion(id, w2.id)).waitlistPosition).toBe(1);
    expect((await inscripcion(id, w3.id)).waitlistPosition).toBe(2);
    const w1Ledger = await ledger(w1.id);
    expect(w1Ledger).toHaveLength(1);
    expect(w1Ledger[0].referenceType).toBe(ENCUENTRO_AURA_REFERENCE.asisto);
    expect(w1Ledger[0].amount).toBe(2);
    expect(await balance(w1.id)).toBe(2);
    expect(await notices(w1.id, "encuentro_lugar")).toHaveLength(1);
    expect(await notices(w2.id, "encuentro_lugar")).toHaveLength(0);

    const none = await patch(owner, id, { capacity: null });

    expect(none.statusCode).toBe(200);
    const noneDetail = none.json() as Detail;
    expect(noneDetail.capacity).toBeNull();
    expect(noneDetail.goingCount).toBe(5);
    expect(noneDetail.waitlistCount).toBe(0);
    expect(await balance(w2.id)).toBe(2);
    expect(await balance(w3.id)).toBe(2);
    expect(await notices(w3.id, "encuentro_lugar")).toHaveLength(1);
  });

  it("(5) el cupo no baja de los anotados, un body vacío da 400 y los campos fijos no se editan", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      capacity: 2,
      auraAmount: 1,
    });
    const id = encuentroIds[0];
    const a = await newMember();
    const b = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: a.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: b.id,
      status: "asiste",
    });

    const lower = await patch(owner, id, { capacity: 1 });
    expect(lower.statusCode).toBe(400);
    expect(lower.json().message).toContain("Ya hay 2");
    expect((await encuentroRow(id)).capacity).toBe(2);

    const empty = await patch(owner, id, {});
    expect(empty.statusCode).toBe(400);

    // Modo y Aura no están en el cuerpo de edición: si es lo único, 400.
    const fixedOnly = await patch(owner, id, {
      auraAmount: 5,
      mode: "reservable",
      whoCanJoin: "todos",
    });
    expect(fixedOnly.statusCode).toBe(400);

    // Mezclado con un campo válido, el válido se guarda y los fijos se descartan.
    const mixed = await patch(owner, id, {
      title: "Con extras",
      auraAmount: 5,
    });
    expect(mixed.statusCode).toBe(200);
    const group = await groupRow(groupId);
    expect(group.auraAmount).toBe(1);
    expect(group.signupMode).toBe("asisto");
    expect(group.whoCanJoin).toBe("activos");
  });

  it("(6) un PATCH con SOLO scopeBranchIds da 400 y no cambia nada", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { scopeBranchIds: [branchB] });

    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe("No hay nada para cambiar.");
    expect((await encuentroRow(id)).scopeBranchIds).toEqual([branchA]);
  });

  it("(6b) un PATCH con un título y scopeBranchIds cambia el título y deja la lista guardada como estaba", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, {
      title: "Nuevo título",
      scopeBranchIds: [branchB, branchB + 100000],
    });

    expect(res.statusCode, res.body).toBe(200);
    const detail = res.json() as Detail & { country: string };
    expect(detail.title).toBe("Nuevo título");
    // El detalle sigue trayendo la lista guardada y el país.
    expect(detail.scopeBranchIds).toEqual([branchA]);
    expect(detail.country).toBe("AR");
    expect((await encuentroRow(id)).scopeBranchIds).toEqual([branchA]);
  });

  it("(6c) cambiar el lugar de una sede a 'otro lugar' deja la zona del país del encuentro", async () => {
    const spain = await seedEncuentro(app, {
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const argentina = await seedEncuentro(app, {
      branchId: branchA,
      scopeBranchIds: [],
      // Se siembra con una zona que no es la del país para ver que la edición la corrige.
      timezone: "America/Montevideo",
    });

    const toSpainPark = await patch(owner, spain.encuentroIds[0], {
      placeBranchId: null,
      placeName: "Parque de Madrid",
    });
    expect(toSpainPark.statusCode, toSpainPark.body).toBe(200);
    expect((toSpainPark.json() as Detail & { timezone: string }).timezone).toBe(
      "Europe/Madrid",
    );
    expect((await encuentroRow(spain.encuentroIds[0])).timezone).toBe(
      "Europe/Madrid",
    );

    const toArgentinaPark = await patch(owner, argentina.encuentroIds[0], {
      placeBranchId: null,
      placeName: "Plaza del barrio",
    });
    expect(toArgentinaPark.statusCode, toArgentinaPark.body).toBe(200);
    expect((await encuentroRow(argentina.encuentroIds[0])).timezone).toBe(tz);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (7) Reservable
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — reservable", () => {
  it("(7) la hora, el lugar y el cupo son del horario y la fecha cae el día del horario", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const date = nextWeekday(2);
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
      dates: [date],
      startTime: schedule.startTime,
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];

    const time = await patch(owner, id, { startTime: "20:00" });
    expect(time.statusCode).toBe(400);
    const place = await patch(owner, id, { placeName: "Otro lugar" });
    expect(place.statusCode).toBe(400);
    const cap = await patch(owner, id, { capacity: 5 });
    expect(cap.statusCode).toBe(400);

    const wrongDay = await patch(owner, id, { date: nextWeekday(3) });
    expect(wrongDay.statusCode).toBe(400);

    const sameDay = await patch(owner, id, { date: addDays(date, 7) });
    expect(sameDay.statusCode).toBe(200);
    expect((sameDay.json() as Detail).date).toBe(addDays(date, 7));
  });

  it("(7b) una fecha con reservas no se mueve (las reservas quedarían en el día viejo)", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const date = nextWeekday(2);
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
      dates: [date],
      startTime: schedule.startTime,
      scopeBranchIds: [branchA],
    });
    const member = await newMember();
    await seedBooking(app, {
      userId: member.id,
      scheduleId: schedule.scheduleId,
      date,
    });

    const res = await patch(owner, encuentroIds[0], {
      date: addDays(date, 7),
    });

    expect(res.statusCode).toBe(400);
    expect((await encuentroRow(encuentroIds[0])).encuentroDate).toBe(date);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (8) Cancelar
// ═══════════════════════════════════════════════════════════════════════════

describe("cancelar una fecha", () => {
  it("(8) cancela solo esa fecha, avisa a los anotados y no toca el Aura", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11), addDays(today(), 12)],
      auraAmount: 1,
      whoCanJoin: "todos",
    });
    const [first] = encuentroIds;
    const m1 = await newMember();
    const m2 = await newMember();
    expect((await memberAttend(m1.token, first)).statusCode).toBe(200);
    expect((await memberAttend(m2.token, first)).statusCode).toBe(200);
    const ledgerBefore = [await ledger(m1.id), await ledger(m2.id)];
    expect(ledgerBefore[0]).toHaveLength(1);
    const balancesBefore = [await balance(m1.id), await balance(m2.id)];

    const res = await cancel(owner, first);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: first, status: "cancelado", notified: 2 });
    const rows = await Promise.all(encuentroIds.map((e) => encuentroRow(e)));
    expect(rows.map((r) => r.status)).toEqual([
      "cancelado",
      "activo",
      "activo",
    ]);
    expect(rows[0].cancelledAt).not.toBeNull();

    // El Aura no se retira (UI-SPEC decisión 7): mismas filas y mismo saldo.
    expect([await ledger(m1.id), await ledger(m2.id)]).toEqual(ledgerBefore);
    expect([await balance(m1.id), await balance(m2.id)]).toEqual(
      balancesBefore,
    );
    expect((await inscripcion(first, m1.id)).status).toBe("asiste");

    for (const person of [m1, m2]) {
      const found = await notices(person.id, "encuentro_cancelado");
      expect(found).toHaveLength(1);
      expect(found[0].title).toContain("Se canceló");
      expect(found[0].route).toBe(`/encuentros/${first}`);
    }

    const again = await cancel(owner, first);
    expect(again.statusCode).toBe(400);
    // Cancelar dos veces no duplica los avisos.
    expect(await notices(m1.id, "encuentro_cancelado")).toHaveLength(1);
  });

  it("(13) una fecha cancelada o ya empezada no se edita ni se cancela", async () => {
    const cancelled = await seedEncuentro(app);
    expect((await cancel(owner, cancelled.encuentroIds[0])).statusCode).toBe(
      200,
    );
    const editCancelled = await patch(owner, cancelled.encuentroIds[0], {
      title: "Cambio tardío",
    });
    expect(editCancelled.statusCode).toBe(400);
    expect(editCancelled.json().message).toContain("cancelada");

    const started = await seedEncuentro(app, {
      dates: [today()],
      startTime: "00:00",
    });
    const editStarted = await patch(owner, started.encuentroIds[0], {
      title: "Cambio tardío",
    });
    expect(editStarted.statusCode).toBe(400);
    expect(editStarted.json().message).toContain("empezó");
    const cancelStarted = await cancel(owner, started.encuentroIds[0]);
    expect(cancelStarted.statusCode).toBe(400);
    expect((await encuentroRow(started.encuentroIds[0])).status).toBe("activo");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (9) Sumar fechas
// ═══════════════════════════════════════════════════════════════════════════

describe("sumar fechas a un grupo", () => {
  it("(9) copia la fecha elegida, no manda aviso de publicación y respeta el tope de 6", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      title: "Entrenamiento en grupo",
      capacity: 5,
      dates: [addDays(today(), 10), addDays(today(), 11), addDays(today(), 12)],
    });
    const published = new Date("2026-01-15T12:00:00Z");
    await app.db
      .update(schema.encuentroGrupos)
      .set({ publishPushQueuedAt: published })
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, groupId),
        ),
      );

    const res = await addDatesReq(owner, encuentroIds[1], [
      addDays(today(), 14),
      addDays(today(), 13),
    ]);

    expect(res.statusCode).toBe(201);
    const created = (res.json() as { encuentroIds: number[] }).encuentroIds;
    expect(created).toHaveLength(2);
    const copies = await Promise.all(created.map((c) => encuentroRow(c)));
    expect(copies.map((c) => c.encuentroDate)).toEqual([
      addDays(today(), 13),
      addDays(today(), 14),
    ]);
    const original = await encuentroRow(encuentroIds[1]);
    for (const copy of copies) {
      expect(copy.groupId).toBe(groupId);
      expect(copy.title).toBe("Entrenamiento en grupo");
      expect(copy.capacity).toBe(5);
      expect(copy.branchId).toBe(branchA);
      expect(copy.startTime).toBe(original.startTime);
      expect(copy.status).toBe("activo");
      expect(copy.changedFields).toBeNull();
    }
    // Sin aviso de publicación (UI-SPEC decisión 8): el grupo no se toca.
    expect((await groupRow(groupId)).publishPushQueuedAt?.getTime()).toBe(
      published.getTime(),
    );

    // 5 activas: dos más pasarían el tope, una más llega justo a 6.
    const tooMany = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 15),
      addDays(today(), 16),
    ]);
    expect(tooMany.statusCode).toBe(400);
    expect(tooMany.json().message).toContain("tope de 6");
    const sixth = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 15),
    ]);
    expect(sixth.statusCode).toBe(201);
    const seventh = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 16),
    ]);
    expect(seventh.statusCode).toBe(400);
  });

  it("(9b) una fecha repetida o pasada da 400 y no guarda nada", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
    });

    const repeated = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 11),
    ]);
    expect(repeated.statusCode).toBe(400);
    const past = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), -2),
    ]);
    expect(past.statusCode).toBe(400);
    const dup = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 20),
      addDays(today(), 20),
    ]);
    expect(dup.statusCode).toBe(400);

    const all = await app.db
      .select({ id: schema.encuentros.id })
      .from(schema.encuentros)
      .where(tenantWhere(schema.encuentros, ENC_CTX));
    expect(all).toHaveLength(2);
  });

  it("(9c) una fecha cancelada no cuenta para el tope", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [
        addDays(today(), 10),
        addDays(today(), 11),
        addDays(today(), 12),
        addDays(today(), 13),
        addDays(today(), 14),
        addDays(today(), 15),
      ],
    });
    expect(
      (await addDatesReq(owner, encuentroIds[0], [addDays(today(), 16)]))
        .statusCode,
    ).toBe(400);

    expect((await cancel(owner, encuentroIds[5])).statusCode).toBe(200);
    const res = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 16),
    ]);
    expect(res.statusCode).toBe(201);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (10) Anotados y números de un reservable
// ═══════════════════════════════════════════════════════════════════════════

describe("anotados para gerencia", () => {
  it("(10) trae a los ocultos marcados, con nombre completo, y la espera con su puesto", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 2 });
    const id = encuentroIds[0];
    const shown = await newMember();
    const hidden = await newMember();
    const w1 = await newMember();
    const w2 = await newMember();
    await guardarPartes(shown.id, { general: true, attendees: true });
    await guardarPartes(hidden.id, { general: false });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: shown.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: hidden.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w2.id,
      status: "espera",
      waitlistPosition: 2,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w1.id,
      status: "espera",
      waitlistPosition: 1,
    });
    // Una baja no figura en ninguna lista.
    const left = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: left.id,
      status: "baja",
    });

    const res = await attendeesReq(owner, id);

    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      going: Array<{
        userId: number;
        lastName: string;
        branchName: string;
        signedAt: string;
        hidden: boolean;
      }>;
      waitlist: Array<{ userId: number; lastName: string; position: number }>;
    };
    expect(body.going.map((g) => g.userId).sort()).toEqual(
      [shown.id, hidden.id].sort(),
    );
    expect(body.going.find((g) => g.userId === shown.id)?.hidden).toBe(false);
    expect(body.going.find((g) => g.userId === hidden.id)?.hidden).toBe(true);
    for (const row of body.going) {
      expect(row.lastName.startsWith("Alumno")).toBe(true);
      expect(row.branchName).not.toBe("");
      expect(Number.isNaN(Date.parse(row.signedAt))).toBe(false);
    }
    expect(body.waitlist.map((w) => [w.userId, w.position])).toEqual([
      [w1.id, 1],
      [w2.id, 2],
    ]);
  });

  it("(10b) un reservable da 400 en anotados y su PATCH trae los números de las reservas y el día del horario", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
      maxCapacity: 12,
    });
    const date = nextWeekday(2);
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
      dates: [date],
      startTime: schedule.startTime,
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];
    const b1 = await newMember();
    const b2 = await newMember();
    const b3 = await newMember();
    await seedBooking(app, {
      userId: b1.id,
      scheduleId: schedule.scheduleId,
      date,
    });
    await seedBooking(app, {
      userId: b2.id,
      scheduleId: schedule.scheduleId,
      date,
      status: "confirmado",
    });
    await seedBooking(app, {
      userId: b3.id,
      scheduleId: schedule.scheduleId,
      date,
      status: "lista_espera",
    });

    const attendees = await attendeesReq(owner, id);
    expect(attendees.statusCode).toBe(400);

    const res = await patch(owner, id, { title: "Reservable renombrado" });

    expect(res.statusCode).toBe(200);
    const detail = res.json() as Detail;
    expect(detail.title).toBe("Reservable renombrado");
    expect(detail.mode).toBe("reservable");
    expect(detail.goingCount).toBe(2);
    expect(detail.waitlistCount).toBe(1);
    expect(detail.capacity).toBe(12);
    expect(detail.scheduleDayOfWeek).toBe(2);
    // Un reservable no tiene inscripciones: nadie recibe aviso de cambio por título.
    expect(await notices(b1.id, "encuentro_cambio")).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (11) Roles
// ═══════════════════════════════════════════════════════════════════════════

describe("gestión de encuentros — roles", () => {
  it("(11) admin_sede y coach no escriben; admin_sede ve los anotados de los encuentros de su país y no los de otro país", async () => {
    const mine = await seedEncuentro(app, {
      branchId: branchA,
      scopeBranchIds: [],
    });
    const other = await seedEncuentro(app, {
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const sameCountry = await seedEncuentro(app, {
      branchId: branchB,
      scopeBranchIds: [],
    });
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: mine.encuentroIds[0],
      userId: member.id,
      status: "asiste",
    });
    const id = mine.encuentroIds[0];

    for (const token of [adminSede, coach]) {
      expect((await patch(token, id, { title: "Hackeado" })).statusCode).toBe(
        403,
      );
      expect((await cancel(token, id)).statusCode).toBe(403);
      expect(
        (await addDatesReq(token, id, [addDays(today(), 20)])).statusCode,
      ).toBe(403);
    }
    const row = await encuentroRow(id);
    expect(row.title).not.toBe("Hackeado");
    expect(row.status).toBe("activo");

    const seen = await attendeesReq(adminSede, id);
    expect(seen.statusCode).toBe(200);
    expect(
      (seen.json() as { going: Array<{ userId: number }> }).going.map(
        (g) => g.userId,
      ),
    ).toEqual([member.id]);
    expect(
      (await attendeesReq(adminSede, sameCountry.encuentroIds[0])).statusCode,
    ).toBe(200);
    expect(
      (await attendeesReq(adminSede, other.encuentroIds[0])).statusCode,
    ).toBe(404);
    expect((await attendeesReq(coach, id)).statusCode).toBe(403);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (12) Segundo gimnasio
// ═══════════════════════════════════════════════════════════════════════════

describe("gestión de encuentros — segundo gimnasio", () => {
  it("(12) un encuentro del gimnasio 2 da 404 en editar, cancelar, sumar fechas y anotados", async () => {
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
            description: "No se toca desde El Templo.",
            encuentroDate: addDays(today(), 10),
            startTime: "21:00",
            branchId: gym2.branchId,
            scopeBranchIds: [gym2.branchId],
            timezone: tz,
          },
        ),
      )
      .$returningId();

    expect(
      (await patch(owner, foreign.id, { title: "Robado" })).statusCode,
    ).toBe(404);
    expect((await cancel(owner, foreign.id)).statusCode).toBe(404);
    expect(
      (await addDatesReq(owner, foreign.id, [addDays(today(), 20)])).statusCode,
    ).toBe(404);
    expect((await attendeesReq(owner, foreign.id)).statusCode).toBe(404);

    const [row] = await app.db
      .select({
        title: schema.encuentros.title,
        status: schema.encuentros.status,
      })
      .from(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, { tenantId: TENANT_DOS }),
          eq(schema.encuentros.id, foreign.id),
        ),
      );
    expect(row).toEqual({
      title: "Encuentro del otro gimnasio",
      status: "activo",
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Fase 221 (plan 05): el país del encuentro no cambia
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 221: país del encuentro al editar", () => {
  it("sumar fechas a un encuentro de España deja las fechas nuevas con país ES", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      branchId: branchEs,
      scopeBranchIds: [branchEs],
      country: "ES",
      timezone: "Europe/Madrid",
    });

    const res = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 20),
      addDays(today(), 21),
    ]);

    expect(res.statusCode, res.body).toBe(201);
    const created = (res.json() as { encuentroIds: number[] }).encuentroIds;
    expect(created).toHaveLength(2);
    for (const id of created) {
      expect((await encuentroRow(id)).country).toBe("ES");
    }
  });

  it("cambiar el lugar a una sede de otro país da 400 y el encuentro no cambia", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      branchId: branchA,
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { placeBranchId: branchEs });

    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe(
      "El lugar tiene que ser del mismo país del encuentro.",
    );
    const row = await encuentroRow(id);
    expect(row.branchId).toBe(branchA);
    expect(row.country).toBe("AR");
  });

  it("cambiar el lugar a otra sede del mismo país da 200 y el país sigue igual", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      branchId: branchA,
      scopeBranchIds: [branchA],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { placeBranchId: branchB });

    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { country: string }).country).toBe("AR");
    const row = await encuentroRow(id);
    expect(row.branchId).toBe(branchB);
    expect(row.country).toBe("AR");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Fase 221 (plan 23, CR-01): un `admin` que no es dueño queda en su país
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 221 CR-01: el admin que no es dueño solo toca los encuentros de su país", () => {
  /** Un encuentro de España con un alumno de España anotado. */
  async function seedSpain(): Promise<{ id: number; member: Member }> {
    const { encuentroIds } = await seedEncuentro(app, {
      title: "Encuentro de España",
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const member = await seedActiveMember(app, { branchId: branchEs });
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: member.id,
      status: "asiste",
    });
    return { id: encuentroIds[0], member };
  }

  async function countGroupRows(groupId: number): Promise<number> {
    const rows = await app.db
      .select({ id: schema.encuentros.id })
      .from(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.groupId, groupId),
        ),
      );
    return rows.length;
  }

  it("detalle y anotados de un encuentro de España dan 404 al admin de Argentina, sin ningún apellido; el dueño los ve", async () => {
    const admin = await staffToken("admin");
    const spain = await seedSpain();

    const detail = await app.inject({
      method: "GET",
      url: `${BASE}/${spain.id}`,
      headers: authed(admin),
    });
    expect(detail.statusCode).toBe(404);
    expect(detail.body).not.toContain("Encuentro de España");

    const attendees = await attendeesReq(admin, spain.id);
    expect(attendees.statusCode).toBe(404);
    expect(attendees.body).not.toContain("Alumno");

    // Controles: el dueño lee ambos (aunque su ?country= diga otra cosa: es un
    // filtro de pantalla, no un permiso).
    const ownerDetail = await app.inject({
      method: "GET",
      url: `${BASE}/${spain.id}?country=AR`,
      headers: authed(owner),
    });
    expect(ownerDetail.statusCode).toBe(200);
    const ownerSees = await attendeesReq(owner, spain.id);
    expect(ownerSees.statusCode).toBe(200);
    expect(ownerSees.body).toContain("Alumno");
  });

  it("editar un encuentro de España da 404 al admin de Argentina y no cambia nada; el dueño sí edita", async () => {
    const admin = await staffToken("admin");
    const spain = await seedSpain();

    const denied = await patch(admin, spain.id, { title: "Hackeado" });
    expect(denied.statusCode).toBe(404);
    expect((await encuentroRow(spain.id)).title).toBe("Encuentro de España");
    expect(await notices(spain.member.id, "encuentro_cambio")).toHaveLength(0);

    const allowed = await patch(owner, spain.id, { title: "Cambiado" });
    expect(allowed.statusCode).toBe(200);
    expect((await encuentroRow(spain.id)).title).toBe("Cambiado");
  });

  it("cancelar un encuentro de España da 404 al admin de Argentina, sigue activo y sin avisos; el dueño sí cancela", async () => {
    const admin = await staffToken("admin");
    const spain = await seedSpain();

    const denied = await cancel(admin, spain.id);
    expect(denied.statusCode).toBe(404);
    expect((await encuentroRow(spain.id)).status).toBe("activo");
    expect(await notices(spain.member.id, "encuentro_cancelado")).toHaveLength(
      0,
    );

    const allowed = await cancel(owner, spain.id);
    expect(allowed.statusCode).toBe(200);
    expect((await encuentroRow(spain.id)).status).toBe("cancelado");
    expect(await notices(spain.member.id, "encuentro_cancelado")).toHaveLength(
      1,
    );
  });

  it("sumar fechas a un encuentro de España da 404 al admin de Argentina y no crea ninguna; el dueño sí suma", async () => {
    const admin = await staffToken("admin");
    const spain = await seedSpain();
    const groupId = (await encuentroRow(spain.id)).groupId;
    expect(await countGroupRows(groupId)).toBe(1);

    const denied = await addDatesReq(admin, spain.id, [addDays(today(), 20)]);
    expect(denied.statusCode).toBe(404);
    expect(await countGroupRows(groupId)).toBe(1);

    const allowed = await addDatesReq(owner, spain.id, [addDays(today(), 20)]);
    expect(allowed.statusCode).toBe(201);
    expect(await countGroupRows(groupId)).toBe(2);
  });

  it("el mismo admin de Argentina sí puede todo sobre un encuentro de Argentina", async () => {
    const admin = await staffToken("admin");
    const { encuentroIds } = await seedEncuentro(app, {
      title: "Encuentro de Argentina",
      branchId: branchA,
      scopeBranchIds: [],
    });
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });

    expect(
      (
        await app.inject({
          method: "GET",
          url: `${BASE}/${id}`,
          headers: authed(admin),
        })
      ).statusCode,
    ).toBe(200);
    const attendees = await attendeesReq(admin, id);
    expect(attendees.statusCode).toBe(200);
    expect(attendees.body).toContain("Alumno");
    expect((await patch(admin, id, { title: "Editado" })).statusCode).toBe(200);
    expect(
      (await addDatesReq(admin, id, [addDays(today(), 20)])).statusCode,
    ).toBe(201);
    expect((await cancel(admin, id)).statusCode).toBe(200);
    expect((await encuentroRow(id)).status).toBe("cancelado");
  });

  it("un admin sin país resuelto no ve ni toca nada, ni siquiera lo de Argentina", async () => {
    seq += 1;
    const email = `enc-edit-sin-pais-${seq}-${Date.now().toString(36)}@test.com`;
    const adminId = await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: "Sin",
      lastName: "Pais",
      role: "admin",
      branchId: branchA,
    });
    const adminNoCountry = await getAuthToken(app, email, "pass123456");
    const { encuentroIds } = await seedEncuentro(app, {
      title: "Encuentro de Argentina",
      branchId: branchA,
      scopeBranchIds: [],
    });
    const id = encuentroIds[0];
    // Control: con su país (Argentina) lo ve.
    expect(
      (
        await app.inject({
          method: "GET",
          url: `${BASE}/${id}`,
          headers: authed(adminNoCountry),
        })
      ).statusCode,
    ).toBe(200);

    // Datos corruptos: el admin pierde su país.
    await app.db
      .update(schema.users)
      .set({ country: null })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, adminId)),
      );

    expect(
      (
        await app.inject({
          method: "GET",
          url: `${BASE}/${id}`,
          headers: authed(adminNoCountry),
        })
      ).statusCode,
    ).toBe(404);
    expect((await attendeesReq(adminNoCountry, id)).statusCode).toBe(404);
    expect((await patch(adminNoCountry, id, { title: "X" })).statusCode).toBe(
      404,
    );
    expect((await cancel(adminNoCountry, id)).statusCode).toBe(404);
    expect(
      (await addDatesReq(adminNoCountry, id, [addDays(today(), 20)]))
        .statusCode,
    ).toBe(404);
    const row = await encuentroRow(id);
    expect(row.title).toBe("Encuentro de Argentina");
    expect(row.status).toBe("activo");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// "Mostrar cuántos van" y enlace externo al editar (migración 0371)
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — mostrar cuántos van y enlace externo", () => {
  it("(m1) agrega el enlace y el texto a UNA fecha, y las otras no cambian", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
    });

    const res = await patch(owner, encuentroIds[0], {
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Comprar entradas",
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Comprar entradas",
    });
    const edited = await encuentroRow(encuentroIds[0]);
    expect(edited.linkUrl).toBe("https://venti.com.ar/evento/9");
    const sibling = await encuentroRow(encuentroIds[1]);
    expect(sibling.linkUrl).toBeNull();
    expect(sibling.linkLabel).toBeNull();
  });

  it("(m2) mandar null o vacío quita el enlace", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Entradas",
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { linkUrl: null, linkLabel: "  " });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.linkUrl).toBeNull();
    expect(row.linkLabel).toBeNull();
  });

  it("(m2b) el botón destacado se prende y se apaga en UNA fecha, sin tocar el enlace", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Entradas",
    });
    const id = encuentroIds[0];

    const on = await patch(owner, id, { linkPremium: true });

    expect(on.statusCode).toBe(200);
    expect(on.json()).toMatchObject({ linkPremium: true });
    const edited = await encuentroRow(id);
    expect(edited.linkPremium).toBe(true);
    expect(edited.linkUrl).toBe("https://venti.com.ar/evento/9");
    expect((await encuentroRow(encuentroIds[1])).linkPremium).toBe(false);

    const off = await patch(owner, id, { linkPremium: false });

    expect(off.statusCode).toBe(200);
    expect((await encuentroRow(id)).linkPremium).toBe(false);
  });

  it("(m2c) «Voy» reemplazado por el enlace se prende y se apaga en UNA fecha, sin tocar el enlace ni el botón destacado", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Entradas",
      linkPremium: true,
    });
    const id = encuentroIds[0];

    const on = await patch(owner, id, { linkReplacesGoing: true });

    expect(on.statusCode).toBe(200);
    expect(on.json()).toMatchObject({ linkReplacesGoing: true });
    const edited = await encuentroRow(id);
    expect(edited.linkReplacesGoing).toBe(true);
    expect(edited.linkUrl).toBe("https://venti.com.ar/evento/9");
    expect(edited.linkPremium).toBe(true);
    expect((await encuentroRow(encuentroIds[1])).linkReplacesGoing).toBe(false);

    const off = await patch(owner, id, { linkReplacesGoing: false });

    expect(off.statusCode).toBe(200);
    expect((await encuentroRow(id)).linkReplacesGoing).toBe(false);
  });

  it("(m2d) cambiar solo esa opción no marca el encuentro como cambiado ni avisa a los anotados", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Entradas",
    });
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });

    const res = await patch(owner, id, { linkReplacesGoing: true });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.linkReplacesGoing).toBe(true);
    expect(row.changedFields).toBeNull();
    expect(row.changedAt).toBeNull();
    expect(await notices(member.id, "encuentro_cambio")).toHaveLength(0);
  });

  it("(m2e) el texto del botón de anotarse se cambia en UNA fecha y vuelve al de siempre con null o vacío", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
      goingLabel: "Anotame",
    });
    const id = encuentroIds[0];

    const set = await patch(owner, id, { goingLabel: "  Sumame a la lista " });

    expect(set.statusCode).toBe(200);
    expect(set.json()).toMatchObject({ goingLabel: "Sumame a la lista" });
    expect((await encuentroRow(id)).goingLabel).toBe("Sumame a la lista");
    expect((await encuentroRow(encuentroIds[1])).goingLabel).toBe("Anotame");

    for (const goingLabel of [null, "  ", ""]) {
      await patch(owner, id, { goingLabel: "Otro texto" });
      const res = await patch(owner, id, { goingLabel });
      expect(res.statusCode, JSON.stringify(goingLabel)).toBe(200);
      expect((await encuentroRow(id)).goingLabel).toBeNull();
    }
  });

  it("(m2f) cambiar solo el texto del botón de anotarse no marca el encuentro como cambiado ni avisa a los anotados", async () => {
    const { encuentroIds } = await seedEncuentro(app, {});
    const id = encuentroIds[0];
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: member.id,
      status: "asiste",
    });

    const res = await patch(owner, id, { goingLabel: "Sumame a la lista" });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.goingLabel).toBe("Sumame a la lista");
    expect(row.changedFields).toBeNull();
    expect(row.changedAt).toBeNull();
    expect(await notices(member.id, "encuentro_cambio")).toHaveLength(0);
  });

  it("(m2g) un texto de botón de 41 letras o que no es texto (un objeto) da 400 y no cambia nada", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      goingLabel: "Anotame",
    });
    const id = encuentroIds[0];

    for (const payload of [
      { goingLabel: "a".repeat(41) },
      { goingLabel: { texto: "Anotame" } },
    ]) {
      const res = await patch(owner, id, payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await encuentroRow(id)).goingLabel).toBe("Anotame");
  });

  it("(m3) http://, texto de 41 letras o URL inválida dan 400 y no cambian nada", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      linkUrl: "https://venti.com.ar/evento/9",
    });
    const id = encuentroIds[0];

    for (const payload of [
      { linkUrl: "http://venti.com.ar/evento" },
      { linkUrl: "no es una url" },
      { linkLabel: "a".repeat(41) },
    ]) {
      const res = await patch(owner, id, payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await encuentroRow(id)).linkUrl).toBe(
      "https://venti.com.ar/evento/9",
    );
  });

  it("(m4) sin cupo se puede ocultar y volver a mostrar el número", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: null });
    const id = encuentroIds[0];

    const hide = await patch(owner, id, { showGoingCount: false });
    expect(hide.statusCode).toBe(200);
    expect(hide.json()).toMatchObject({ showGoingCount: false });
    expect((await encuentroRow(id)).showGoingCount).toBe(false);

    const show = await patch(owner, id, { showGoingCount: true });
    expect(show.statusCode).toBe(200);
    expect((await encuentroRow(id)).showGoingCount).toBe(true);
  });

  it("(m5) con cupo el servidor guarda true aunque el cuerpo mande false", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 10 });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { showGoingCount: false });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ showGoingCount: true });
    expect((await encuentroRow(id)).showGoingCount).toBe(true);
  });

  it("(m6) ponerle cupo a un encuentro con el número oculto lo vuelve a mostrar", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      capacity: null,
      showGoingCount: false,
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { capacity: 15 });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.capacity).toBe(15);
    expect(row.showGoingCount).toBe(true);
  });

  it("(m7) ocultar y quitar el cupo en el mismo pedido deja el número oculto", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 15 });
    const id = encuentroIds[0];

    const res = await patch(owner, id, {
      capacity: null,
      showGoingCount: false,
    });

    expect(res.statusCode).toBe(200);
    const row = await encuentroRow(id);
    expect(row.capacity).toBeNull();
    expect(row.showGoingCount).toBe(false);
  });

  it("(m8) un reservable guarda true aunque se mande false", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
    });
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [nextWeekday(3)],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { showGoingCount: false });

    expect(res.statusCode).toBe(200);
    expect((await encuentroRow(id)).showGoingCount).toBe(true);
  });

  it("(m9) sumar fechas copia el número oculto, el enlace, el botón destacado, el reemplazo de «Quiero ir» y su texto", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      showGoingCount: false,
      linkUrl: "https://venti.com.ar/evento/9",
      linkLabel: "Entradas",
      linkPremium: true,
      linkReplacesGoing: true,
      goingLabel: "Sumame a la lista",
    });

    const res = await addDatesReq(owner, encuentroIds[0], [
      addDays(today(), 20),
    ]);

    expect(res.statusCode).toBe(201);
    const [copyId] = (res.json() as { encuentroIds: number[] }).encuentroIds;
    const copy = await encuentroRow(copyId);
    expect(copy.showGoingCount).toBe(false);
    expect(copy.linkUrl).toBe("https://venti.com.ar/evento/9");
    expect(copy.linkLabel).toBe("Entradas");
    expect(copy.linkPremium).toBe(true);
    expect(copy.linkReplacesGoing).toBe(true);
    expect(copy.goingLabel).toBe("Sumame a la lista");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Textos propios de los avisos al editar (migración 0374)
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — textos del último llamado y del recordatorio", () => {
  it("(p1) el PATCH guarda los cuatro textos en el GRUPO y el detalle los devuelve", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 12)],
    });

    const res = await patch(owner, encuentroIds[0], {
      lastCallPushTitle: "  Último llamado propio  ",
      lastCallPushBody: "Quedan lugares",
      reminderPushTitle: "Mañana nos vemos",
      reminderPushBody: "Llegá temprano",
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      lastCallPushTitle: "Último llamado propio",
      lastCallPushBody: "Quedan lugares",
      reminderPushTitle: "Mañana nos vemos",
      reminderPushBody: "Llegá temprano",
      publishPushTitle: null,
      publishPushBody: null,
    });
    const group = await groupRow(groupId);
    expect(group.lastCallPushTitle).toBe("Último llamado propio");
    expect(group.reminderPushBody).toBe("Llegá temprano");

    // Vale para todas las fechas del grupo: la otra fecha lo ve igual.
    const other = await app.inject({
      method: "GET",
      url: `${BASE}/${encuentroIds[1]}`,
      headers: authed(owner),
    });
    expect(other.json()).toMatchObject({
      lastCallPushTitle: "Último llamado propio",
    });
  });

  it("(p2) un texto vacío o null vuelve al automático y lo que no viene no se toca", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      lastCallPushTitle: "Propio",
      lastCallPushBody: "Propio cuerpo",
      reminderPushTitle: "Recordatorio propio",
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, {
      lastCallPushTitle: "   ",
      reminderPushBody: null,
    });

    expect(res.statusCode).toBe(200);
    const group = await groupRow(groupId);
    expect(group.lastCallPushTitle).toBeNull();
    expect(group.reminderPushBody).toBeNull();
    // Lo que no vino queda como estaba.
    expect(group.lastCallPushBody).toBe("Propio cuerpo");
    expect(group.reminderPushTitle).toBe("Recordatorio propio");
  });

  it("(p3) un PATCH con solo textos no cambia los datos de la fecha ni marca cambio", async () => {
    const { encuentroIds } = await seedEncuentro(app, { title: "Intacto" });
    const id = encuentroIds[0];
    const before = await encuentroRow(id);

    const res = await patch(owner, id, { reminderPushTitle: "Solo texto" });

    expect(res.statusCode).toBe(200);
    const after = await encuentroRow(id);
    expect(after.title).toBe("Intacto");
    expect(after.changedFields).toBeNull();
    expect(after.reminderQueuedAt).toBeNull();
    expect(after.startTime).toBe(before.startTime);
  });

  it("(p4) los textos de publicación no se aceptan al editar: solos dan 400, con otro campo se descartan", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      notifyOnPublish: true,
    });
    const id = encuentroIds[0];

    // Solos, Ajv los deja sin ningún campo válido: 400 ("No hay nada para cambiar").
    const title = await patch(owner, id, { publishPushTitle: "Tarde" });
    expect(title.statusCode).toBe(400);
    const body = await patch(owner, id, { publishPushBody: "Tarde" });
    expect(body.statusCode).toBe(400);

    // Mezclados con un campo válido el servidor los descarta, igual que el modo,
    // el Aura y "quién puede anotarse" (DP-36): el válido se guarda y el aviso
    // de publicación (que ya salió) no cambia.
    const mixed = await patch(owner, id, {
      title: "Con extra",
      publishPushTitle: "Tarde",
      publishPushBody: "Tarde",
    });
    expect(mixed.statusCode).toBe(200);
    expect(mixed.json()).toMatchObject({
      title: "Con extra",
      publishPushTitle: null,
      publishPushBody: null,
    });

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBeNull();
    expect(group.publishPushBody).toBeNull();
    expect((await encuentroRow(id)).title).toBe("Con extra");
  });

  it("(p5) 66 letras de título o 181 de cuerpo dan 400", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const id = encuentroIds[0];

    expect(
      (await patch(owner, id, { lastCallPushTitle: "t".repeat(66) }))
        .statusCode,
    ).toBe(400);
    expect(
      (await patch(owner, id, { reminderPushBody: "c".repeat(181) }))
        .statusCode,
    ).toBe(400);
    expect(
      (await patch(owner, id, { reminderPushBody: "c".repeat(180) }))
        .statusCode,
    ).toBe(200);
  });

  it("(p6) en un reservable los textos de último llamado y recordatorio dan 400", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [nextWeekday(2)],
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, { lastCallPushTitle: "No aplica" });
    expect(res.statusCode).toBe(400);

    // Dejarlos en null (volver al automático) no es un error.
    const ok = await patch(owner, id, { lastCallPushTitle: null });
    expect(ok.statusCode).toBe(200);
  });

  it("(p7) una fecha ya empezada no acepta cambiar los textos", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [addDays(today(), -1)],
    });

    const res = await patch(owner, encuentroIds[0], {
      reminderPushTitle: "Tarde",
    });

    expect(res.statusCode).toBe(400);
  });

  it("(p8) un admin_sede no cambia los textos y un encuentro inexistente da 404", async () => {
    const { encuentroIds } = await seedEncuentro(app);

    const denied = await patch(adminSede, encuentroIds[0], {
      reminderPushTitle: "No",
    });
    expect(denied.statusCode).toBe(403);

    const missing = await patch(owner, 987654321, { reminderPushTitle: "No" });
    expect(missing.statusCode).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Textos propios de cambio, cancelación y "conseguiste lugar" (migración 0380)
// ═══════════════════════════════════════════════════════════════════════════

describe("editar una fecha — textos de cambio, cancelación y conseguiste lugar", () => {
  const SIX = {
    changePushTitle: "  Ojo, cambió  ",
    changePushBody: "Mirá la ficha",
    cancelPushTitle: "Se cae",
    cancelPushBody: "Otra vez será",
    promotedPushTitle: "¡Entraste!",
    promotedPushBody: "Te guardamos el lugar",
  };

  /** Un encuentro con un anotado y el texto propio pedido en el grupo. */
  async function seedWithMember(
    opts: Parameters<typeof seedEncuentro>[1] = {},
  ) {
    const seeded = await seedEncuentro(app, opts);
    const member = await newMember();
    await seedInscripcion(app, {
      encuentroId: seeded.encuentroIds[0],
      userId: member.id,
      status: "asiste",
    });
    return { ...seeded, member };
  }

  it("(q1) el PATCH guarda los seis textos recortados en el GRUPO y el detalle los devuelve", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 12)],
    });

    const res = await patch(owner, encuentroIds[0], SIX);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      changePushTitle: "Ojo, cambió",
      changePushBody: "Mirá la ficha",
      cancelPushTitle: "Se cae",
      cancelPushBody: "Otra vez será",
      promotedPushTitle: "¡Entraste!",
      promotedPushBody: "Te guardamos el lugar",
    });
    const group = await groupRow(groupId);
    expect(group.changePushTitle).toBe("Ojo, cambió");
    expect(group.promotedPushBody).toBe("Te guardamos el lugar");

    // Vale para todas las fechas del grupo.
    const other = await app.inject({
      method: "GET",
      url: `${BASE}/${encuentroIds[1]}`,
      headers: authed(owner),
    });
    expect(other.json()).toMatchObject({ cancelPushTitle: "Se cae" });
  });

  it("(q2) un texto vacío o null vuelve al automático y lo que no viene no se toca", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      changePushTitle: "Propio",
      changePushBody: "Propio cuerpo",
      cancelPushTitle: "Cancelación propia",
      promotedPushBody: "Lugar propio",
    });

    const res = await patch(owner, encuentroIds[0], {
      changePushTitle: "   ",
      cancelPushTitle: null,
    });

    expect(res.statusCode).toBe(200);
    const group = await groupRow(groupId);
    expect(group.changePushTitle).toBeNull();
    expect(group.cancelPushTitle).toBeNull();
    expect(group.changePushBody).toBe("Propio cuerpo");
    expect(group.promotedPushBody).toBe("Lugar propio");
  });

  it("(q3) un PATCH con solo textos no marca cambio ni manda ningún aviso", async () => {
    const { encuentroIds, member } = await seedWithMember({
      title: "Intacto",
    });
    const id = encuentroIds[0];

    const res = await patch(owner, id, SIX);

    expect(res.statusCode).toBe(200);
    const after = await encuentroRow(id);
    expect(after.changedFields).toBeNull();
    expect(after.changedAt).toBeNull();
    expect(await notices(member.id, "encuentro_cambio")).toHaveLength(0);
  });

  it("(q4) 66 letras de título o 181 de cuerpo dan 400, 65 y 180 pasan", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const id = encuentroIds[0];

    for (const field of [
      "changePushTitle",
      "cancelPushTitle",
      "promotedPushTitle",
    ]) {
      expect(
        (await patch(owner, id, { [field]: "t".repeat(66) })).statusCode,
        field,
      ).toBe(400);
      expect(
        (await patch(owner, id, { [field]: "t".repeat(65) })).statusCode,
        field,
      ).toBe(200);
    }
    for (const field of [
      "changePushBody",
      "cancelPushBody",
      "promotedPushBody",
    ]) {
      expect(
        (await patch(owner, id, { [field]: "c".repeat(181) })).statusCode,
        field,
      ).toBe(400);
      expect(
        (await patch(owner, id, { [field]: "c".repeat(180) })).statusCode,
        field,
      ).toBe(200);
    }
  });

  it("(q5) un texto que no es string (un objeto o una lista) es 400", async () => {
    const { encuentroIds } = await seedEncuentro(app);

    for (const value of [{ a: 1 }, ["x"]]) {
      for (const field of Object.keys(SIX)) {
        const res = await patch(owner, encuentroIds[0], { [field]: value });
        expect(res.statusCode, field).toBe(400);
      }
    }
  });

  it("(q6) en un reservable los seis textos dan 400 y null no es un error", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const { encuentroIds } = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [nextWeekday(2)],
    });
    const id = encuentroIds[0];

    for (const field of Object.keys(SIX)) {
      const res = await patch(owner, id, { [field]: "No aplica" });
      expect(res.statusCode, field).toBe(400);
    }
    const ok = await patch(owner, id, { changePushTitle: null });
    expect(ok.statusCode).toBe(200);
  });

  it("(q7) cambio: con texto propio sale el propio, igual para lugar, hora y fecha", async () => {
    // Un encuentro por tipo de cambio: dos avisos idénticos del mismo día a una
    // misma persona se guardan una sola vez en la bandeja (clave anti-duplicado).
    const own = {
      changePushTitle: "Ojo, cambió",
      changePushBody: "Mirá la ficha",
      dates: [addDays(today(), 10)],
    };
    const place = await seedWithMember(own);
    const time = await seedWithMember(own);
    const date = await seedWithMember(own);

    expect(
      (
        await patch(owner, place.encuentroIds[0], {
          placeBranchId: null,
          placeName: "Plaza",
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await patch(owner, time.encuentroIds[0], { startTime: "20:00" }))
        .statusCode,
    ).toBe(200);
    expect(
      (await patch(owner, date.encuentroIds[0], { date: addDays(today(), 12) }))
        .statusCode,
    ).toBe(200);

    for (const { member, encuentroIds } of [place, time, date]) {
      const found = await notices(member.id, "encuentro_cambio");
      expect(found).toHaveLength(1);
      expect(found[0].title).toBe("Ojo, cambió");
      expect(found[0].body).toBe("Mirá la ficha");
      expect(found[0].route).toBe(`/encuentros/${encuentroIds[0]}`);
    }
  });

  it("(q8) cambio: título y cuerpo se pisan por separado", async () => {
    const onlyTitle = await seedWithMember({ changePushTitle: "Solo título" });
    expect(
      (
        await patch(owner, onlyTitle.encuentroIds[0], {
          placeBranchId: null,
          placeName: "Plaza",
        })
      ).statusCode,
    ).toBe(200);
    const [a] = await notices(onlyTitle.member.id, "encuentro_cambio");
    expect(a.title).toBe("Solo título");
    expect(a.body).toBe("Ahora es en Plaza.");

    const onlyBody = await seedWithMember({ changePushBody: "Solo cuerpo" });
    expect(
      (await patch(owner, onlyBody.encuentroIds[0], { startTime: "20:00" }))
        .statusCode,
    ).toBe(200);
    const [b] = await notices(onlyBody.member.id, "encuentro_cambio");
    expect(b.title).toContain("Cambió la hora");
    expect(b.body).toBe("Solo cuerpo");
  });

  it("(q9) cambio: sin texto propio sale el automático de siempre", async () => {
    const { encuentroIds, member } = await seedWithMember();

    expect(
      (
        await patch(owner, encuentroIds[0], {
          placeBranchId: null,
          placeName: "Plaza",
        })
      ).statusCode,
    ).toBe(200);

    const [found] = await notices(member.id, "encuentro_cambio");
    expect(found.title).toContain("Cambió el lugar");
    expect(found.body).toBe("Ahora es en Plaza.");
  });

  it("(q10) cambio: el mismo PATCH que cambia el lugar y trae texto nuevo avisa con el nuevo", async () => {
    const { encuentroIds, member, groupId } = await seedWithMember({
      changePushTitle: "Texto viejo",
      changePushBody: "Cuerpo viejo",
    });

    const res = await patch(owner, encuentroIds[0], {
      placeBranchId: null,
      placeName: "Plaza",
      changePushTitle: "Texto nuevo",
      changePushBody: null,
    });

    expect(res.statusCode).toBe(200);
    const [found] = await notices(member.id, "encuentro_cambio");
    expect(found.title).toBe("Texto nuevo");
    // null del mismo PATCH = vuelve al automático
    expect(found.body).toBe("Ahora es en Plaza.");
    expect((await groupRow(groupId)).changePushTitle).toBe("Texto nuevo");
  });

  it("(q11) cancelación: con texto propio sale el propio, y usa el texto del grupo en cualquier fecha", async () => {
    const { encuentroIds, groupId } = await seedEncuentro(app, {
      dates: [addDays(today(), 10), addDays(today(), 11)],
      cancelPushTitle: "Se cae",
      cancelPushBody: "Otra vez será",
    });
    const m1 = await newMember();
    const m2 = await newMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: m1.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: encuentroIds[1],
      userId: m2.id,
      status: "asiste",
    });

    expect((await cancel(owner, encuentroIds[0])).statusCode).toBe(200);
    expect((await cancel(owner, encuentroIds[1])).statusCode).toBe(200);

    for (const person of [m1, m2]) {
      const [found] = await notices(person.id, "encuentro_cancelado");
      expect(found.title).toBe("Se cae");
      expect(found.body).toBe("Otra vez será");
    }
    // Cancelar no toca los textos del grupo.
    expect((await groupRow(groupId)).cancelPushTitle).toBe("Se cae");
  });

  it("(q12) cancelación: título y cuerpo por separado y sin texto propio sale el automático", async () => {
    const onlyBody = await seedWithMember({ cancelPushBody: "Solo cuerpo" });
    expect((await cancel(owner, onlyBody.encuentroIds[0])).statusCode).toBe(
      200,
    );
    const [a] = await notices(onlyBody.member.id, "encuentro_cancelado");
    expect(a.title).toContain("Se canceló");
    expect(a.body).toBe("Solo cuerpo");

    const onlyTitle = await seedWithMember({ cancelPushTitle: "Solo título" });
    expect((await cancel(owner, onlyTitle.encuentroIds[0])).statusCode).toBe(
      200,
    );
    const [b] = await notices(onlyTitle.member.id, "encuentro_cancelado");
    expect(b.title).toBe("Solo título");
    expect(b.body).toContain("no se hace");

    const plain = await seedWithMember();
    expect((await cancel(owner, plain.encuentroIds[0])).statusCode).toBe(200);
    const [c] = await notices(plain.member.id, "encuentro_cancelado");
    expect(c.title).toContain("Se canceló");
    expect(c.body).toContain("no se hace");
  });

  it("(q13) conseguiste lugar por suba de cupo: con texto propio sale el propio, por separado", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      capacity: 1,
      promotedPushTitle: "¡Entraste!",
    });
    const id = encuentroIds[0];
    const holder = await newMember();
    const w1 = await newMember();
    const w2 = await newMember();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: holder.id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w1.id,
      status: "espera",
      waitlistPosition: 1,
    });
    await seedInscripcion(app, {
      encuentroId: id,
      userId: w2.id,
      status: "espera",
      waitlistPosition: 2,
    });

    expect((await patch(owner, id, { capacity: 3 })).statusCode).toBe(200);

    for (const person of [w1, w2]) {
      const [found] = await notices(person.id, "encuentro_lugar");
      expect(found.title).toBe("¡Entraste!");
      expect(found.body).toContain("Se liberó un lugar");
    }
  });

  it("(q14) conseguiste lugar: sin texto propio sale el automático, y un texto nuevo del mismo PATCH que sube el cupo ya se usa", async () => {
    const plain = await seedEncuentro(app, { capacity: 1 });
    const p1 = await newMember();
    await seedInscripcion(app, {
      encuentroId: plain.encuentroIds[0],
      userId: (await newMember()).id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: plain.encuentroIds[0],
      userId: p1.id,
      status: "espera",
      waitlistPosition: 1,
    });
    expect(
      (await patch(owner, plain.encuentroIds[0], { capacity: 2 })).statusCode,
    ).toBe(200);
    const [auto] = await notices(p1.id, "encuentro_lugar");
    expect(auto.title).toBe("¡Conseguiste lugar!");

    const fresh = await seedEncuentro(app, { capacity: 1 });
    const p2 = await newMember();
    await seedInscripcion(app, {
      encuentroId: fresh.encuentroIds[0],
      userId: (await newMember()).id,
      status: "asiste",
    });
    await seedInscripcion(app, {
      encuentroId: fresh.encuentroIds[0],
      userId: p2.id,
      status: "espera",
      waitlistPosition: 1,
    });
    expect(
      (
        await patch(owner, fresh.encuentroIds[0], {
          capacity: 2,
          promotedPushBody: "Cuerpo del mismo PATCH",
        })
      ).statusCode,
    ).toBe(200);
    const [own] = await notices(p2.id, "encuentro_lugar");
    expect(own.title).toBe("¡Conseguiste lugar!");
    expect(own.body).toBe("Cuerpo del mismo PATCH");
  });

  it("(q15) un admin_sede no cambia estos textos", async () => {
    const { encuentroIds } = await seedEncuentro(app);

    const denied = await patch(adminSede, encuentroIds[0], {
      changePushTitle: "No",
    });

    expect(denied.statusCode).toBe(403);
  });
});
