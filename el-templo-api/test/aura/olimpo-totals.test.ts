/**
 * Fase 221 (plan 03; D-01 a D-05, D-09, DP-3) — `weeklyAuraTotals`: cuánto sumó
 * cada alumno en una semana, leído del libro de Aura.
 *
 * Cobertura:
 *   - Tabla "semana": suma cada uno de los ocho tipos de la lista cerrada y nada
 *     de lo que queda afuera; un canje no resta; la reversa de asistencia sí.
 *   - Tabla "recibida": solo el regalo recibido y su anulación; el punto de
 *     quien regala no entra.
 *   - Tabla "mes" (D-29): suma lo mismo que "semana" en una ventana de un mes.
 *   - Bordes (D-05): `from` entra, un segundo antes no, `to` no entra.
 *   - `lastAt` / `lastId` (D-14b): el último movimiento CONTADO.
 *   - Aislamiento: otro gimnasio no se suma.
 *   - Caminos reales (sin sembrar el libro a mano): regalo de alumno y su
 *     anulación, y asistencia registrada y deshecha por las rutas del admin.
 *   - `EXPLAIN`: la consulta puede usar el índice de la migración 0368.
 *
 * Filas del libro con `createdAt` explícito, armado con la zona de la sede
 * (`buildClassDateTime`) y relativo al lunes de la semana en curso: nada fijo.
 * Personas siempre por fábrica (ningún id de `users` hardcodeado).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/aura/olimpo-totals.test.ts --hookTimeout=480000
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
  dowInTz,
} from "../../src/modules/shared/date-utils";
import { AURA_AMOUNTS } from "../../src/modules/aura/amounts";
import { GIFT_REFERENCE } from "../../src/modules/aura/gift-rules";
import { GRANT_REFERENCE } from "../../src/modules/aura/grant-rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "../../src/modules/aura/ledger-references";
import {
  OLIMPO_WEEK_SOURCES,
  olimpoTable,
  type OlimpoTableDef,
} from "../../src/modules/aura/olimpo-tables";
import {
  olimpoWeekWindow,
  type OlimpoWeekWindow,
} from "../../src/modules/aura/olimpo-week";
import {
  olimpoMonthWindow,
  type OlimpoPeriodWindow,
} from "../../src/modules/aura/olimpo-period";
import {
  weeklyAuraTotals,
  weeklyAuraTotalsQuery,
  type OlimpoTotal,
} from "../../src/modules/aura/olimpo-totals";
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
  seedSchedule,
} from "../encuentros/_fixtures";
import {
  GIFT_CTX,
  seedGiftPlan,
  seedMember,
  seedMemberWithPlan,
  type GiftPerson,
} from "./_gift-fixtures";

type SourceType = typeof schema.auraTransactions.$inferInsert.sourceType;

/** Tipos que quedan AFUERA de "Aura de la semana" (D-02), sin referencia propia. */
const EXCLUDED_SOURCES: readonly SourceType[] = [
  "streak_bonus",
  "referral",
  "subscription_discount",
  "challenge",
  "onboarding_completion",
  "program_completion",
  "tenure_milestone",
  "profile_photo",
  "comienzo",
  "manual_adjustment",
];

const PASSWORD = "pass123456";

interface Giftable {
  person: GiftPerson;
  attendanceId: number;
}

describe("Fase 221-03: suma semanal del Olimpo (weeklyAuraTotals)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let tz: string;
  let today: string;
  let esta: OlimpoWeekWindow;
  let pasada: OlimpoWeekWindow;
  let semana: OlimpoTableDef;
  let recibida: OlimpoTableDef;
  let mes: OlimpoTableDef;
  let recibidaMes: OlimpoTableDef;
  let mesEsta: OlimpoPeriodWindow;
  let mesPasada: OlimpoPeriodWindow;
  let secondTenantUsed = false;
  let refSeq = 900000;

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchId = branch.id;
    tz = branch.timezone;
    today = localToday(tz);
    const now = new Date();
    esta = olimpoWeekWindow(tz, now, "esta");
    pasada = olimpoWeekWindow(tz, now, "pasada");
    const s = olimpoTable("semana");
    const r = olimpoTable("recibida");
    const m = olimpoTable("mes");
    const rm = olimpoTable("recibida_mes");
    if (!s || !r || !m || !rm) throw new Error("Faltan las tablas del Olimpo");
    semana = s;
    recibida = r;
    mes = m;
    recibidaMes = rm;
    mesEsta = olimpoMonthWindow(tz, now, "esta");
    mesPasada = olimpoMonthWindow(tz, now, "pasada");
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    if (secondTenantUsed) await limpiarSegundoGimnasio(app);
    await app.close();
  });

  // ── Siembra ────────────────────────────────────────────────────────────────

  async function alumno(): Promise<number> {
    const member = await createTestMember(app, { branchId });
    return member.id;
  }

  /** Mediodía local del día `offset` de la semana en curso (0 = lunes). */
  function atDay(offset: number, window: OlimpoWeekWindow = esta): Date {
    return buildClassDateTime(addDays(window.monday, offset), "12:00", tz);
  }

  /** Una fila del libro con `createdAt` explícito. Devuelve su id. */
  async function fila(
    userId: number,
    input: {
      sourceType: SourceType;
      amount: number;
      referenceType?: string | null;
      createdAt: Date;
      tenantId?: number;
    },
  ): Promise<number> {
    refSeq += 1;
    const [row] = await app.db
      .insert(schema.auraTransactions)
      .values(
        tenantValues(
          { tenantId: input.tenantId ?? ENC_CTX.tenantId },
          {
            userId,
            sourceType: input.sourceType,
            amount: input.amount,
            referenceType: input.referenceType ?? null,
            referenceId: refSeq,
            createdAt: input.createdAt,
          },
        ),
      )
      .$returningId();
    return row.id;
  }

  async function totales(
    table: OlimpoTableDef,
    window: { from: Date; to: Date } = esta,
  ): Promise<Map<number, OlimpoTotal>> {
    return weeklyAuraTotals(app.db, ENC_CTX, table, window);
  }

  // ── Tabla "Aura de la semana" ──────────────────────────────────────────────

  describe('tabla "semana"', () => {
    it.each(OLIMPO_WEEK_SOURCES.map((t) => [t]))(
      "cuenta una fila positiva de tipo %s",
      async (sourceType) => {
        const u = await alumno();
        await fila(u, {
          sourceType,
          amount: 7,
          referenceType: "prueba-221",
          createdAt: atDay(2),
        });
        const t = await totales(semana);
        expect(t.get(u)?.aura).toBe(7);
      },
    );

    it.each(EXCLUDED_SOURCES.map((t) => [t]))(
      "no cuenta una fila de tipo %s (queda afuera de la lista cerrada)",
      async (sourceType) => {
        const u = await alumno();
        await fila(u, {
          sourceType,
          amount: 9,
          referenceType: null,
          createdAt: atDay(2),
        });
        const t = await totales(semana);
        expect(t.has(u)).toBe(false);
      },
    );

    it("un canje (manual_adjustment con referencia subscription y monto negativo) no resta", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "attendance",
        amount: 5,
        referenceType: "attendance",
        createdAt: atDay(1),
      });
      await fila(u, {
        sourceType: "manual_adjustment",
        amount: -3,
        referenceType: "subscription",
        createdAt: atDay(2),
      });
      const t = await totales(semana);
      expect(t.get(u)?.aura).toBe(5);
    });

    it("la reversa de una asistencia resta y deja la suma en 0", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "attendance",
        amount: 5,
        referenceType: "attendance",
        createdAt: atDay(1),
      });
      await fila(u, {
        sourceType: "manual_adjustment",
        amount: -5,
        referenceType: ATTENDANCE_REVERSAL_REFERENCE,
        createdAt: atDay(2),
      });
      const t = await totales(semana);
      expect(t.get(u)?.aura).toBe(0);
    });

    it("el Aura que da el gimnasio cuenta y su anulación la deja en 0", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "manual_adjustment",
        amount: 20,
        referenceType: GRANT_REFERENCE.grant,
        createdAt: atDay(1),
      });
      expect((await totales(semana)).get(u)?.aura).toBe(20);
      await fila(u, {
        sourceType: "manual_adjustment",
        amount: -20,
        referenceType: GRANT_REFERENCE.void,
        createdAt: atDay(2),
      });
      expect((await totales(semana)).get(u)?.aura).toBe(0);
    });

    it("un movimiento social sin referencia (+3) cuenta", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 3,
        referenceType: null,
        createdAt: atDay(3),
      });
      const t = await totales(semana);
      expect(t.get(u)?.aura).toBe(3);
    });
  });

  // ── Tabla "Aura recibida" ──────────────────────────────────────────────────

  describe('tabla "recibida"', () => {
    it("el regalo recibido cuenta 2 y su anulación lo deja en 0", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: atDay(1),
      });
      expect((await totales(recibida)).get(u)?.aura).toBe(2);

      await fila(u, {
        sourceType: "social",
        amount: -2,
        referenceType: GIFT_REFERENCE.void,
        createdAt: atDay(2),
      });
      expect((await totales(recibida)).get(u)?.aura).toBe(0);
    });

    it("el punto de quien regala no figura en recibida y sí en semana", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: atDay(1),
      });
      expect((await totales(recibida)).has(u)).toBe(false);
      expect((await totales(semana)).get(u)?.aura).toBe(1);
    });

    it("el retiro del punto de quien regala tampoco entra en recibida", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: -1,
        referenceType: GIFT_REFERENCE.giverVoid,
        createdAt: atDay(1),
      });
      expect((await totales(recibida)).has(u)).toBe(false);
    });

    it("un movimiento social sin referencia no figura en recibida", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 3,
        referenceType: null,
        createdAt: atDay(1),
      });
      expect((await totales(recibida)).has(u)).toBe(false);
    });

    it("una asistencia (+5) no figura en recibida", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "attendance",
        amount: 5,
        referenceType: "attendance",
        createdAt: atDay(1),
      });
      expect((await totales(recibida)).has(u)).toBe(false);
    });
  });

  // ── Bordes de la semana (D-05) ─────────────────────────────────────────────

  describe("bordes de la semana", () => {
    it("una fila justo en `from` cuenta en la semana nueva, un segundo antes cuenta en la pasada, y en `to` no cuenta", async () => {
      const enFrom = await alumno();
      const unSegundoAntes = await alumno();
      const enTo = await alumno();
      await fila(enFrom, {
        sourceType: "attendance",
        amount: 5,
        createdAt: esta.from,
      });
      await fila(unSegundoAntes, {
        sourceType: "attendance",
        amount: 5,
        createdAt: new Date(esta.from.getTime() - 1000),
      });
      await fila(enTo, {
        sourceType: "attendance",
        amount: 5,
        createdAt: esta.to,
      });

      const deEsta = await totales(semana, esta);
      expect(deEsta.get(enFrom)?.aura).toBe(5);
      expect(deEsta.has(unSegundoAntes)).toBe(false);
      expect(deEsta.has(enTo)).toBe(false);

      const dePasada = await totales(semana, pasada);
      expect(dePasada.get(unSegundoAntes)?.aura).toBe(5);
      expect(dePasada.has(enFrom)).toBe(false);
    });
  });

  // ── Último movimiento contado (D-14b) ──────────────────────────────────────

  describe("lastAt y lastId", () => {
    it("son los del último movimiento contado, y una fila posterior que queda afuera no los mueve", async () => {
      const u = await alumno();
      const martes = atDay(1);
      const jueves = atDay(3);
      await fila(u, {
        sourceType: "attendance",
        amount: 5,
        createdAt: martes,
      });
      const idJueves = await fila(u, {
        sourceType: "training_completion",
        amount: 3,
        createdAt: jueves,
      });
      await fila(u, {
        sourceType: "streak_bonus",
        amount: 10,
        createdAt: atDay(4),
      });

      const total = (await totales(semana)).get(u);
      expect(total).toEqual({
        aura: 8,
        lastAt: jueves.getTime(),
        lastId: idJueves,
      });
    });
  });

  // ── Tabla "Aura del mes" (D-29) ────────────────────────────────────────────

  describe('tabla "mes" (D-29)', () => {
    /** Mediodía local del día `dia` (YYYY-MM-DD). */
    const enDia = (dia: string): Date => buildClassDateTime(dia, "12:00", tz);

    it.each(OLIMPO_WEEK_SOURCES.map((t) => [t]))(
      "cuenta una fila positiva de tipo %s dentro del mes",
      async (sourceType) => {
        const u = await alumno();
        await fila(u, {
          sourceType,
          amount: 7,
          referenceType: "prueba-221",
          createdAt: enDia(addDays(mesEsta.start, 3)),
        });
        const t = await totales(mes, mesEsta);
        expect(t.get(u)?.aura).toBe(7);
      },
    );

    it.each(EXCLUDED_SOURCES.map((t) => [t]))(
      "no cuenta una fila de tipo %s (queda afuera, igual que en la semanal)",
      async (sourceType) => {
        const u = await alumno();
        await fila(u, {
          sourceType,
          amount: 9,
          referenceType: null,
          createdAt: enDia(addDays(mesEsta.start, 3)),
        });
        const t = await totales(mes, mesEsta);
        expect(t.has(u)).toBe(false);
      },
    );

    it("la reversa de una asistencia resta y el punto de quien regala cuenta (a diferencia de 'recibida')", async () => {
      const reversa = await alumno();
      await fila(reversa, {
        sourceType: "attendance",
        amount: 5,
        referenceType: "attendance",
        createdAt: enDia(addDays(mesEsta.start, 1)),
      });
      await fila(reversa, {
        sourceType: "manual_adjustment",
        amount: -5,
        referenceType: ATTENDANCE_REVERSAL_REFERENCE,
        createdAt: enDia(addDays(mesEsta.start, 2)),
      });
      const quienRegala = await alumno();
      await fila(quienRegala, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: enDia(addDays(mesEsta.start, 2)),
      });

      const t = await totales(mes, mesEsta);
      expect(t.get(reversa)?.aura).toBe(0);
      expect(t.get(quienRegala)?.aura).toBe(1);
      expect((await totales(recibida, mesEsta)).has(quienRegala)).toBe(false);
    });

    it("suma el mes entero: los días 1, 15 y el último dan 18", async () => {
      const u = await alumno();
      for (const [dia, amount] of [
        [mesEsta.start, 5],
        [addDays(mesEsta.start, 14), 6],
        [mesEsta.end, 7],
      ] as const) {
        await fila(u, {
          sourceType: "attendance",
          amount,
          createdAt: enDia(dia),
        });
      }
      const t = await totales(mes, mesEsta);
      expect(t.get(u)?.aura).toBe(18);
    });

    it("una fila exactamente en `from` cuenta; un segundo antes y exactamente en `to` no", async () => {
      const enFrom = await alumno();
      const antes = await alumno();
      const enTo = await alumno();
      await fila(enFrom, {
        sourceType: "attendance",
        amount: 5,
        createdAt: mesEsta.from,
      });
      await fila(antes, {
        sourceType: "attendance",
        amount: 5,
        createdAt: new Date(mesEsta.from.getTime() - 1000),
      });
      await fila(enTo, {
        sourceType: "attendance",
        amount: 5,
        createdAt: mesEsta.to,
      });

      const deEste = await totales(mes, mesEsta);
      expect(deEste.get(enFrom)?.aura).toBe(5);
      expect(deEste.has(antes)).toBe(false);
      expect(deEste.has(enTo)).toBe(false);
      expect((await totales(mes, mesPasada)).get(antes)?.aura).toBe(5);
    });

    it("el mes pasado y este mes no se mezclan", async () => {
      const soloPasado = await alumno();
      const soloEste = await alumno();
      await fila(soloPasado, {
        sourceType: "attendance",
        amount: 5,
        createdAt: enDia(addDays(mesPasada.start, 4)),
      });
      await fila(soloEste, {
        sourceType: "attendance",
        amount: 6,
        createdAt: enDia(addDays(mesEsta.start, 4)),
      });

      const deEste = await totales(mes, mesEsta);
      expect(deEste.has(soloPasado)).toBe(false);
      expect(deEste.get(soloEste)?.aura).toBe(6);
      const dePasado = await totales(mes, mesPasada);
      expect(dePasado.has(soloEste)).toBe(false);
      expect(dePasado.get(soloPasado)?.aura).toBe(5);
    });

    it("lastAt y lastId son los del último movimiento contado del mes, y una fila posterior que queda afuera no los mueve", async () => {
      const u = await alumno();
      const dia1 = enDia(mesEsta.start);
      const ultimo = enDia(mesEsta.end);
      await fila(u, { sourceType: "attendance", amount: 5, createdAt: dia1 });
      const idUltimo = await fila(u, {
        sourceType: "training_completion",
        amount: 3,
        createdAt: ultimo,
      });
      await fila(u, {
        sourceType: "streak_bonus",
        amount: 10,
        createdAt: new Date(ultimo.getTime() + 60 * 1000),
      });

      const total = (await totales(mes, mesEsta)).get(u);
      expect(total).toEqual({
        aura: 8,
        lastAt: ultimo.getTime(),
        lastId: idUltimo,
      });
    });

    it("no suma las filas de otro gimnasio", async () => {
      const templo = await alumno();
      await fila(templo, {
        sourceType: "attendance",
        amount: 5,
        createdAt: enDia(addDays(mesEsta.start, 1)),
      });
      const gym2 = await seedSecondTenant(app);
      secondTenantUsed = true;
      const socio = gym2.socios[0];
      await fila(socio.id, {
        sourceType: "attendance",
        amount: 5,
        createdAt: enDia(addDays(mesEsta.start, 1)),
        tenantId: TENANT_DOS,
      });

      const deTemplo = await totales(mes, mesEsta);
      expect(deTemplo.get(templo)?.aura).toBe(5);
      expect(deTemplo.has(socio.id)).toBe(false);
    });
  });

  // ── Aislamiento entre gimnasios ────────────────────────────────────────────

  it("no suma las filas de otro gimnasio", async () => {
    const templo = await alumno();
    await fila(templo, {
      sourceType: "attendance",
      amount: 5,
      createdAt: atDay(1),
    });

    const gym2 = await seedSecondTenant(app);
    secondTenantUsed = true;
    const socio = gym2.socios[0];
    await fila(socio.id, {
      sourceType: "attendance",
      amount: 5,
      createdAt: atDay(1),
      tenantId: TENANT_DOS,
    });

    const deTemplo = await totales(semana);
    expect(deTemplo.get(templo)?.aura).toBe(5);
    expect(deTemplo.has(socio.id)).toBe(false);

    const deGym2 = await weeklyAuraTotals(
      app.db,
      { tenantId: TENANT_DOS },
      semana,
      esta,
    );
    expect(deGym2.get(socio.id)?.aura).toBe(5);
    expect(deGym2.has(templo)).toBe(false);
  });

  // ── Caminos reales ─────────────────────────────────────────────────────────

  describe("caminos reales (sin sembrar el libro a mano)", () => {
    /** Presente del profe por la ruta real: acredita Aura como en producción. */
    async function checkIn(
      adminToken: string,
      scheduleId: number,
      date: string,
      memberId: number,
    ): Promise<number> {
      const res = await app.inject({
        method: "POST",
        url: `/api/admin/attendance/slot/${scheduleId}/${date}/check-in`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { memberId, reason: "Prueba del Olimpo 221" },
      });
      expect(res.statusCode, res.body).toBe(201);
      return (JSON.parse(res.body) as { attendance: { id: number } }).attendance
        .id;
    }

    async function libro(userId: number) {
      return app.db
        .select({
          sourceType: schema.auraTransactions.sourceType,
          referenceType: schema.auraTransactions.referenceType,
          amount: schema.auraTransactions.amount,
        })
        .from(schema.auraTransactions)
        .where(
          and(
            tenantWhere(schema.auraTransactions, ENC_CTX),
            eq(schema.auraTransactions.userId, userId),
          ),
        );
    }

    it("regalo de alumno: recibida cuenta lo de quien recibe, semana cuenta a los dos, y anularlo lo deja como estaba", async () => {
      const adminToken = await ownerToken(app);
      const planId = await seedGiftPlan(app);
      const { scheduleId } = await seedSchedule(app, {
        branchId,
        dayOfWeek: dowInTz(tz),
      });
      // Clase de AYER: ya terminó, así que se puede regalar.
      const yesterday = addDays(today, -1);

      const dador: GiftPerson = await seedMemberWithPlan(app, {
        branchId,
        planId,
        today,
      });
      const receptor: GiftPerson = await seedMember(app, {
        branchId,
        status: "activo",
      });
      const pareja: Giftable[] = [];
      for (const person of [dador, receptor]) {
        pareja.push({
          person,
          attendanceId: await checkIn(
            adminToken,
            scheduleId,
            yesterday,
            person.id,
          ),
        });
      }
      const [d, r] = pareja;

      const antesSemana = await totales(semana);
      const dadorAntes = antesSemana.get(d.person.id)?.aura ?? 0;
      const receptorAntes = antesSemana.get(r.person.id)?.aura ?? 0;
      expect(dadorAntes).toBeGreaterThan(0);
      expect(receptorAntes).toBeGreaterThan(0);
      expect((await totales(recibida)).size).toBe(0);

      const res = await app.inject({
        method: "POST",
        url: "/api/members/aura/gifts",
        headers: {
          authorization: `Bearer ${await getAuthToken(app, d.person.email, PASSWORD)}`,
        },
        payload: {
          attendanceId: d.attendanceId,
          receiverAttendanceId: r.attendanceId,
          reason: "tecnica",
        },
      });
      expect(res.statusCode, res.body).toBe(201);

      const trasRegalo = await totales(semana);
      expect(trasRegalo.get(d.person.id)?.aura).toBe(
        dadorAntes + AURA_AMOUNTS.giftGiver,
      );
      expect(trasRegalo.get(r.person.id)?.aura).toBe(
        receptorAntes + AURA_AMOUNTS.giftMember,
      );
      const recibidaTras = await totales(recibida);
      expect(recibidaTras.get(r.person.id)?.aura).toBe(AURA_AMOUNTS.giftMember);
      expect(recibidaTras.has(d.person.id)).toBe(false);

      // Anular por la ruta real del admin.
      const [gift] = await app.db
        .select({ id: schema.auraGifts.id })
        .from(schema.auraGifts)
        .where(
          and(
            tenantWhere(schema.auraGifts, GIFT_CTX),
            eq(schema.auraGifts.giverAttendanceId, d.attendanceId),
          ),
        );
      const voided = await app.inject({
        method: "POST",
        url: `/api/admin/aura/gifts/${gift.id}/void`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(voided.statusCode, voided.body).toBe(204);

      const trasAnular = await totales(semana);
      expect(trasAnular.get(d.person.id)?.aura).toBe(dadorAntes);
      expect(trasAnular.get(r.person.id)?.aura).toBe(receptorAntes);
      const recibidaFinal = await totales(recibida);
      expect(recibidaFinal.get(r.person.id)?.aura).toBe(0);
      expect(recibidaFinal.has(d.person.id)).toBe(false);
    });

    it("asistencia: sube con el check-in y vuelve a lo que era al deshacerla (la reversa deja su fila)", async () => {
      const adminToken = await ownerToken(app);
      const planId = await seedGiftPlan(app);
      const { scheduleId } = await seedSchedule(app, {
        branchId,
        dayOfWeek: dowInTz(tz),
      });
      const persona = await seedMemberWithPlan(app, {
        branchId,
        planId,
        today,
      });

      const antes = (await totales(semana)).get(persona.id)?.aura ?? 0;
      expect(antes).toBe(0);

      const attendanceId = await checkIn(
        adminToken,
        scheduleId,
        today,
        persona.id,
      );
      const acreditado = (await libro(persona.id)).find(
        (f) => f.sourceType === "attendance",
      );
      expect(acreditado?.amount).toBeGreaterThan(0);
      const credited = acreditado?.amount ?? 0;
      expect((await totales(semana)).get(persona.id)?.aura).toBe(
        antes + credited,
      );

      const undo = await app.inject({
        method: "DELETE",
        url: `/api/admin/attendance/${attendanceId}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(undo.statusCode, undo.body).toBe(200);

      // Si la reversa no dejó fila, este caso no estaría probando nada.
      const reversas = (await libro(persona.id)).filter(
        (f) =>
          f.sourceType === "manual_adjustment" &&
          f.referenceType === ATTENDANCE_REVERSAL_REFERENCE,
      );
      expect(reversas).toHaveLength(1);
      expect(reversas[0].amount).toBe(-credited);

      expect((await totales(semana)).get(persona.id)?.aura).toBe(antes);
    });
  });

  // ── Tabla "Recibida · mes" (sketch 051) ────────────────────────────────────

  describe('tabla "recibida_mes"', () => {
    /** Mediodía local del día `dia` (YYYY-MM-DD). */
    const enDia = (dia: string): Date => buildClassDateTime(dia, "12:00", tz);

    it("un regalo de este mes cuenta y uno del mes pasado no", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: enDia(addDays(mesEsta.start, 3)),
      });
      await fila(u, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: enDia(addDays(mesPasada.start, 3)),
      });
      expect((await totales(recibidaMes, mesEsta)).get(u)?.aura).toBe(2);
      expect((await totales(recibidaMes, mesPasada)).get(u)?.aura).toBe(2);
    });

    it("un regalo del mes pasado no figura en el mes de ahora", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: enDia(addDays(mesPasada.start, 3)),
      });
      expect((await totales(recibidaMes, mesEsta)).has(u)).toBe(false);
    });

    it("regalo más anulación dentro del mes dan cero (el servicio descarta a quien suma 0)", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: enDia(addDays(mesEsta.start, 1)),
      });
      await fila(u, {
        sourceType: "social",
        amount: -2,
        referenceType: GIFT_REFERENCE.void,
        createdAt: enDia(addDays(mesEsta.start, 2)),
      });
      const t = await totales(recibidaMes, mesEsta);
      expect(t.get(u)?.aura).toBe(0);
    });

    it("el punto de quien regala no cuenta en recibida_mes y sí en mes", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: enDia(addDays(mesEsta.start, 2)),
      });
      expect((await totales(recibidaMes, mesEsta)).has(u)).toBe(false);
      expect((await totales(mes, mesEsta)).get(u)?.aura).toBe(1);
    });

    it("una asistencia no cuenta", async () => {
      const u = await alumno();
      await fila(u, {
        sourceType: "attendance",
        amount: 5,
        referenceType: "attendance",
        createdAt: enDia(addDays(mesEsta.start, 2)),
      });
      expect((await totales(recibidaMes, mesEsta)).has(u)).toBe(false);
    });
  });

  // ── Plan de la consulta (DP-3) ─────────────────────────────────────────────

  it("EXPLAIN: la consulta real puede usar el índice de la migración 0368", async () => {
    const { sql: text, params } = weeklyAuraTotalsQuery(
      app.db,
      ENC_CTX,
      semana,
      esta,
    ).toSQL();
    const [rows] = (await app.dbPool.query(`EXPLAIN ${text}`, params)) as [
      Array<RowDataPacket & { possible_keys: string | null }>,
      unknown,
    ];
    expect(rows.length).toBeGreaterThan(0);
    const possible = rows
      .map((r) => r.possible_keys ?? "")
      .join(",")
      .split(",");
    expect(possible).toContain("idx_aura_transactions_tenant_created");
  });

  it('EXPLAIN con la tabla "mes" y la ventana del mes: la consulta también puede usar el índice (D-29)', async () => {
    const { sql: text, params } = weeklyAuraTotalsQuery(
      app.db,
      ENC_CTX,
      mes,
      mesEsta,
    ).toSQL();
    const [rows] = (await app.dbPool.query(`EXPLAIN ${text}`, params)) as [
      Array<RowDataPacket & { possible_keys: string | null }>,
      unknown,
    ];
    expect(rows.length).toBeGreaterThan(0);
    const possible = rows
      .map((r) => r.possible_keys ?? "")
      .join(",")
      .split(",");
    expect(possible).toContain("idx_aura_transactions_tenant_created");
  });

  it('EXPLAIN con la tabla "recibida_mes" y la ventana del mes: la consulta también puede usar el índice', async () => {
    const { sql: text, params } = weeklyAuraTotalsQuery(
      app.db,
      ENC_CTX,
      recibidaMes,
      mesEsta,
    ).toSQL();
    const [rows] = (await app.dbPool.query(`EXPLAIN ${text}`, params)) as [
      Array<RowDataPacket & { possible_keys: string | null }>,
      unknown,
    ];
    expect(rows.length).toBeGreaterThan(0);
    const possible = rows
      .map((r) => r.possible_keys ?? "")
      .join(",")
      .split(",");
    expect(possible).toContain("idx_aura_transactions_tenant_created");
  });
});
