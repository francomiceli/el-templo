/**
 * Migracion 0398: extension de 7 dias a las membresias de Argentina por el
 * cierre de fiestas (28/12/2026 al 3/1/2027).
 *
 * El SQL se lee de disco y se parte con `splitSqlStatements` (el mismo parser
 * del runner de produccion). Cada caso corre dentro de UNA transaccion sobre
 * una sola conexion y termina en ROLLBACK: la migracion toca TODAS las
 * membresias activas de Argentina del gimnasio, asi que sin el rollback le
 * moveria las fechas a los datos de los demas archivos del worker.
 *
 * "Hoy" queda fijo en 2026-12-29 con `SET timestamp` (vale para CURDATE() y
 * NOW() de esa conexion): la migracion compara contra la fecha del dia y sin
 * esto el archivo dejaria de pasar cuando termine el cierre.
 *
 * No siembra ids fijos: todo sale de `insertId`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { readFileSync } from "node:fs";
import path from "node:path";
import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { createTestApp } from "../helpers";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

const MIGRATION_PATH = path.resolve(
  __dirname,
  "../../src/db/migrations/0398_extension_7_dias_cierre_fiestas.sql",
);
const MARKER = "[cierre fiestas 2026-12: +7 dias]";
const TODAY = "2026-12-29";

type SubStatus = "active" | "paused" | "scheduled" | "expired";
type UserStatus = "activo" | "inactivo" | "prueba";

interface SubRow extends RowDataPacket {
  id: number;
  status: SubStatus;
  startDate: string;
  endDate: string;
  notes: string | null;
}

interface BookingRow extends RowDataPacket {
  scheduleId: number;
  bookingDate: string;
  status: string;
}

interface Base {
  conn: PoolConnection;
  arBranchId: number;
  esBranchId: number;
  planId: number;
  trialPlanId: number;
  activityId: number;
}

let app: FastifyInstance;
let statements: string[];
let seq = 0;

function readStatements(): string[] {
  const source = readFileSync(MIGRATION_PATH, "utf8");
  // Invariante del runner: ningun `;` dentro de un comentario `--`.
  const offending = source
    .split("\n")
    .filter((line) => /^\s*--/.test(line) && line.includes(";"));
  expect(offending).toEqual([]);
  return splitSqlStatements(source);
}

async function insert(
  conn: PoolConnection,
  sql: string,
  params: Array<string | number | null>,
): Promise<number> {
  const [res] = await conn.query<ResultSetHeader>(sql, params);
  return res.insertId;
}

async function applyMigration(conn: PoolConnection): Promise<void> {
  for (const stmt of statements) {
    await conn.query(stmt);
  }
}

/**
 * Abre la transaccion, fija "hoy", siembra lo comun (sede AR, sede ES, plan,
 * plan de prueba, actividad) y al terminar deshace todo.
 */
async function withScenario(
  body: (base: Base) => Promise<void>,
  today: string = TODAY,
): Promise<void> {
  const conn = await app.dbPool.getConnection();
  try {
    await conn.query(`SET timestamp = UNIX_TIMESTAMP('${today} 15:00:00')`);
    await conn.beginTransaction();
    seq += 1;
    const tag = `m398-${process.pid}-${seq}`;
    const arBranchId = await insert(
      conn,
      "INSERT INTO branches (tenant_id, name, code, country) VALUES (?, ?, ?, 'AR')",
      [TENANT_TEMPLO, `Sede AR ${tag}`, `A${seq}-${process.pid}`.slice(0, 20)],
    );
    const esBranchId = await insert(
      conn,
      "INSERT INTO branches (tenant_id, name, code, country) VALUES (?, ?, ?, 'ES')",
      [TENANT_TEMPLO, `Sede ES ${tag}`, `E${seq}-${process.pid}`.slice(0, 20)],
    );
    const planSql = `INSERT INTO subscription_plans
        (tenant_id, name, plan_tier, booking_mode, plan_category, price_regular, price_zero, duration_days, country, is_trial)
       VALUES (?, ?, 'flex', 'flexible', ?, 65000, 0, 30, 'AR', ?)`;
    const planId = await insert(conn, planSql, [
      TENANT_TEMPLO,
      `Plan ${tag}`,
      "presencial",
      0,
    ]);
    const trialPlanId = await insert(conn, planSql, [
      TENANT_TEMPLO,
      `Pase de prueba ${tag}`,
      "paquete",
      1,
    ]);
    const activityId = await insert(
      conn,
      "INSERT INTO activities (tenant_id, name, description) VALUES (?, ?, 'test 0398')",
      [TENANT_TEMPLO, `Actividad ${tag}`],
    );
    await body({
      conn,
      arBranchId,
      esBranchId,
      planId,
      trialPlanId,
      activityId,
    });
  } finally {
    await conn.rollback();
    await conn.query("SET timestamp = DEFAULT");
    conn.release();
  }
}

async function addUser(
  base: Base,
  status: UserStatus = "activo",
  branchId: number = base.arBranchId,
): Promise<number> {
  seq += 1;
  return insert(
    base.conn,
    `INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role, branch_id, level, status)
     VALUES (?, ?, 'x', 'Mig', 'Test', 'member', ?, 'alfa', ?)`,
    [TENANT_TEMPLO, `m398-${process.pid}-${seq}@test.local`, branchId, status],
  );
}

interface SubInput {
  userId: number;
  status: SubStatus;
  start: string;
  end: string;
  branchId?: number;
  planId?: number;
  notes?: string | null;
}

async function addSub(base: Base, input: SubInput): Promise<number> {
  return insert(
    base.conn,
    `INSERT INTO subscriptions
       (tenant_id, user_id, plan_id, branch_id, subscription_status, start_date, end_date, price_paid, currency, price_type_applied, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 65000, 'ARS', 'regular', ?)`,
    [
      TENANT_TEMPLO,
      input.userId,
      input.planId ?? base.planId,
      input.branchId ?? base.arBranchId,
      input.status,
      input.start,
      input.end,
      input.notes ?? null,
    ],
  );
}

/** Horario de la sede AR en el dia de la semana pedido (1 = lunes). */
async function addSchedule(
  base: Base,
  dayOfWeek: number,
  isActive = true,
): Promise<number> {
  return insert(
    base.conn,
    `INSERT INTO schedules (tenant_id, branch_id, activity_id, day_of_week, start_time, end_time, is_active)
     VALUES (?, ?, ?, ?, '08:00', '09:00', ?)`,
    [
      TENANT_TEMPLO,
      base.arBranchId,
      base.activityId,
      dayOfWeek,
      isActive ? 1 : 0,
    ],
  );
}

async function anchor(
  base: Base,
  subId: number,
  scheduleIds: number[],
): Promise<void> {
  for (const scheduleId of scheduleIds) {
    await insert(
      base.conn,
      "INSERT INTO subscription_schedules (tenant_id, subscription_id, schedule_id) VALUES (?, ?, ?)",
      [TENANT_TEMPLO, subId, scheduleId],
    );
  }
}

async function addBooking(
  base: Base,
  memberId: number,
  scheduleId: number,
  date: string,
  status = "reservado",
): Promise<void> {
  await insert(
    base.conn,
    "INSERT INTO bookings (tenant_id, member_id, schedule_id, booking_date, booking_status) VALUES (?, ?, ?, ?, ?)",
    [TENANT_TEMPLO, memberId, scheduleId, date, status],
  );
}

async function getSub(base: Base, id: number): Promise<SubRow> {
  const [rows] = await base.conn.query<SubRow[]>(
    `SELECT id, subscription_status AS status,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate, notes
     FROM subscriptions WHERE id = ? AND tenant_id = ?`,
    [id, TENANT_TEMPLO],
  );
  return rows[0];
}

async function getBookings(base: Base, memberId: number): Promise<string[]> {
  const [rows] = await base.conn.query<BookingRow[]>(
    `SELECT schedule_id AS scheduleId,
            DATE_FORMAT(booking_date, '%Y-%m-%d') AS bookingDate,
            booking_status AS status
     FROM bookings WHERE member_id = ? AND tenant_id = ?
     ORDER BY booking_date, schedule_id, id`,
    [memberId, TENANT_TEMPLO],
  );
  return rows.map((r) => `${r.bookingDate}|${r.scheduleId}|${r.status}`);
}

async function getUserStatus(base: Base, userId: number): Promise<string> {
  const [rows] = await base.conn.query<RowDataPacket[]>(
    "SELECT status FROM users WHERE id = ? AND tenant_id = ?",
    [userId, TENANT_TEMPLO],
  );
  return String(rows[0].status);
}

async function countHistory(base: Base, userId: number): Promise<number> {
  const [rows] = await base.conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM user_status_history
     WHERE user_id = ? AND tenant_id = ?
       AND from_status = 'inactivo' AND to_status = 'activo' AND source = 'mig_0398'`,
    [userId, TENANT_TEMPLO],
  );
  return Number(rows[0].n);
}

/** Los dias usados por los casos no tienen que ser feriado en la base del worker. */
async function clearHolidays(base: Base, dates: string[]): Promise<void> {
  await base.conn.query(
    "DELETE FROM holidays WHERE tenant_id = ? AND country = 'AR' AND date IN (?)",
    [TENANT_TEMPLO, dates],
  );
}

describe("Migracion 0398 — extension de 7 dias por el cierre de fiestas", () => {
  beforeAll(async () => {
    app = await createTestApp();
    statements = readStatements();
  });

  afterAll(async () => {
    await app.close();
  });

  it("se parte en 7 sentencias", () => {
    expect(statements).toHaveLength(7);
  });

  it("extiende las activas de Argentina y deja afuera pausadas, Espana y las que arrancan despues del cierre", async () => {
    await withScenario(async (base) => {
      const activa = await addSub(base, {
        userId: await addUser(base),
        status: "active",
        start: "2026-12-01",
        end: "2027-01-15",
      });
      const conNota = await addSub(base, {
        userId: await addUser(base),
        status: "active",
        start: "2026-11-30",
        end: "2026-12-30",
        notes: "nota previa",
      });
      const pausada = await addSub(base, {
        userId: await addUser(base),
        status: "paused",
        start: "2026-12-01",
        end: "2027-01-15",
      });
      const espana = await addSub(base, {
        userId: await addUser(base, "activo", base.esBranchId),
        status: "active",
        start: "2026-12-01",
        end: "2027-01-15",
        branchId: base.esBranchId,
      });
      const arrancaDespues = await addSub(base, {
        userId: await addUser(base),
        status: "active",
        start: "2027-01-04",
        end: "2027-02-03",
      });

      await applyMigration(base.conn);

      const a = await getSub(base, activa);
      expect(a.endDate).toBe("2027-01-22");
      expect(a.startDate).toBe("2026-12-01");
      expect(a.status).toBe("active");
      expect(a.notes).toBe(` ${MARKER}`);

      const n = await getSub(base, conNota);
      expect(n.endDate).toBe("2027-01-06");
      expect(n.notes).toBe(`nota previa ${MARKER}`);

      for (const id of [pausada, espana]) {
        const row = await getSub(base, id);
        expect(row.endDate).toBe("2027-01-15");
        expect(row.notes).toBeNull();
      }
      const d = await getSub(base, arrancaDespues);
      expect(d.endDate).toBe("2027-02-03");
      expect(d.notes).toBeNull();
    });
  });

  it("siembra una reserva por turno fijo en la semana agregada, con los mismos filtros que populateBookings", async () => {
    await withScenario(async (base) => {
      // Fin viernes 15/1 -> viernes 22/1. Semana agregada: sabado 16 a viernes 22.
      await clearHolidays(base, ["2027-01-16", "2027-01-18", "2027-01-21"]);
      await base.conn.query(
        "INSERT IGNORE INTO holidays (tenant_id, country, date, name) VALUES (?, 'AR', '2027-01-20', 'Feriado de prueba 0398')",
        [TENANT_TEMPLO],
      );
      const userId = await addUser(base);
      const subId = await addSub(base, {
        userId,
        status: "active",
        start: "2026-12-01",
        end: "2027-01-15",
      });
      const lunes = await addSchedule(base, 1);
      const miercolesFeriado = await addSchedule(base, 3);
      const juevesConFalta = await addSchedule(base, 4);
      const viernesInactivo = await addSchedule(base, 5, false);
      const sabadoYaReservado = await addSchedule(base, 6);
      await anchor(base, subId, [
        lunes,
        miercolesFeriado,
        juevesConFalta,
        viernesInactivo,
        sabadoYaReservado,
      ]);
      await addBooking(base, userId, juevesConFalta, "2027-01-21", "no_show");
      await addBooking(base, userId, sabadoYaReservado, "2027-01-16");

      // Pausada con turno fijo: ni se extiende ni se le siembra nada.
      const pausadoId = await addUser(base);
      const pausada = await addSub(base, {
        userId: pausadoId,
        status: "paused",
        start: "2026-12-01",
        end: "2027-01-15",
      });
      await anchor(base, pausada, [lunes]);

      await applyMigration(base.conn);

      expect(await getBookings(base, userId)).toEqual([
        `2027-01-16|${sabadoYaReservado}|reservado`,
        `2027-01-18|${lunes}|reservado`,
        `2027-01-21|${juevesConFalta}|no_show`,
      ]);
      expect(await getBookings(base, pausadoId)).toEqual([]);
    });
  });

  it("no siembra reservas en fechas que ya pasaron", async () => {
    // Corrida tardia: "hoy" es el 2/1. Fin martes 29/12 -> martes 5/1, la
    // semana agregada va del miercoles 30/12 al martes 5/1.
    await withScenario(async (base) => {
      await clearHolidays(base, ["2027-01-04"]);
      const userId = await addUser(base);
      const subId = await addSub(base, {
        userId,
        status: "active",
        start: "2026-11-29",
        end: "2026-12-29",
      });
      const lunes = await addSchedule(base, 1);
      const miercoles = await addSchedule(base, 3);
      await anchor(base, subId, [lunes, miercoles]);
      // Una activa con fin anterior al cierre no entra (fin < 28/12).
      const viejoId = await addUser(base);
      const vieja = await addSub(base, {
        userId: viejoId,
        status: "active",
        start: "2026-11-21",
        end: "2026-12-21",
      });
      await anchor(base, vieja, [lunes]);

      await applyMigration(base.conn);

      expect((await getSub(base, subId)).endDate).toBe("2027-01-05");
      // El miercoles 30/12 ya paso: solo queda el lunes 4/1.
      expect(await getBookings(base, userId)).toEqual([
        `2027-01-04|${lunes}|reservado`,
      ]);
      expect((await getSub(base, vieja)).endDate).toBe("2026-12-21");
      expect(await getBookings(base, viejoId)).toEqual([]);
    }, "2027-01-02");
  });

  it("corre 7 dias la renovacion encadenada y acomoda sus reservas", async () => {
    await withScenario(async (base) => {
      await clearHolidays(base, [
        "2027-01-04",
        "2027-01-05",
        "2027-02-01",
        "2027-02-02",
      ]);
      const userId = await addUser(base);
      const vigente = await addSub(base, {
        userId,
        status: "active",
        start: "2026-12-01",
        end: "2026-12-31",
      });
      const renovacion = await addSub(base, {
        userId,
        status: "scheduled",
        start: "2026-12-31",
        end: "2027-01-30",
      });
      const lunes = await addSchedule(base, 1);
      const martes = await addSchedule(base, 2);
      await anchor(base, vigente, [lunes]);
      await anchor(base, renovacion, [lunes, martes]);
      // Reservas que la renovacion ya tenia sembradas.
      await addBooking(base, userId, lunes, "2027-01-04");
      await addBooking(base, userId, martes, "2027-01-05");
      await addBooking(base, userId, lunes, "2027-01-11");
      await addBooking(base, userId, martes, "2027-01-12");

      // Alta que arranca el 4/1, sin membresia previa: no se toca.
      const altaId = await addUser(base, "inactivo");
      const alta = await addSub(base, {
        userId: altaId,
        status: "scheduled",
        start: "2027-01-04",
        end: "2027-02-03",
      });
      // Renovacion que arranca despues del nuevo fin de su vigente: no se toca.
      const conHuecoId = await addUser(base);
      const vigenteConHueco = await addSub(base, {
        userId: conHuecoId,
        status: "active",
        start: "2026-11-30",
        end: "2026-12-30",
      });
      const renovacionConHueco = await addSub(base, {
        userId: conHuecoId,
        status: "scheduled",
        start: "2027-01-10",
        end: "2027-02-09",
      });

      await applyMigration(base.conn);

      expect((await getSub(base, vigente)).endDate).toBe("2027-01-07");
      const r = await getSub(base, renovacion);
      expect(r.status).toBe("scheduled");
      expect(r.startDate).toBe("2027-01-07");
      expect(r.endDate).toBe("2027-02-06");
      expect(r.notes).toBe(` ${MARKER}`);

      expect(await getBookings(base, userId)).toEqual([
        // Lunes de la semana liberada: horario que la vigente tambien tiene, queda vivo.
        `2027-01-04|${lunes}|reservado`,
        // Martes de la semana liberada: horario solo de la renovacion, se cancela.
        `2027-01-05|${martes}|cancelado`,
        `2027-01-11|${lunes}|reservado`,
        `2027-01-12|${martes}|reservado`,
        // Semana agregada al final de la renovacion (31/1 al 6/2).
        `2027-02-01|${lunes}|reservado`,
        `2027-02-02|${martes}|reservado`,
      ]);

      const a = await getSub(base, alta);
      expect(a.startDate).toBe("2027-01-04");
      expect(a.endDate).toBe("2027-02-03");
      expect(a.notes).toBeNull();

      expect((await getSub(base, vigenteConHueco)).endDate).toBe("2027-01-06");
      const h = await getSub(base, renovacionConHueco);
      expect(h.startDate).toBe("2027-01-10");
      expect(h.endDate).toBe("2027-02-09");
      expect(h.notes).toBeNull();
    });
  });

  it("reactiva las vencidas durante el cierre y devuelve al alumno a activo", async () => {
    await withScenario(async (base) => {
      // Vencio el 28/12 y no tiene otra membresia: vuelve.
      const vuelveId = await addUser(base, "inactivo");
      const vuelve = await addSub(base, {
        userId: vuelveId,
        status: "expired",
        start: "2026-11-28",
        end: "2026-12-28",
      });
      // Vencio en el cierre pero ya tiene otra activa: la vencida no se toca.
      const renovoId = await addUser(base);
      const vencidaConOtra = await addSub(base, {
        userId: renovoId,
        status: "expired",
        start: "2026-11-28",
        end: "2026-12-28",
      });
      const laOtra = await addSub(base, {
        userId: renovoId,
        status: "active",
        start: "2026-12-28",
        end: "2027-01-27",
      });
      // Vencio antes del cierre: no entra.
      const antesId = await addUser(base, "inactivo");
      const antes = await addSub(base, {
        userId: antesId,
        status: "expired",
        start: "2026-11-27",
        end: "2026-12-27",
      });
      // Pase de prueba vencido en el cierre: vuelve el pase, el alumno sigue en prueba.
      const pruebaId = await addUser(base, "prueba");
      const pase = await addSub(base, {
        userId: pruebaId,
        status: "expired",
        start: "2026-12-22",
        end: "2026-12-28",
        planId: base.trialPlanId,
      });
      // Vencida en Espana: no entra.
      const espanaId = await addUser(base, "inactivo", base.esBranchId);
      const espana = await addSub(base, {
        userId: espanaId,
        status: "expired",
        start: "2026-11-28",
        end: "2026-12-28",
        branchId: base.esBranchId,
      });

      await applyMigration(base.conn);

      const v = await getSub(base, vuelve);
      expect(v.status).toBe("active");
      expect(v.endDate).toBe("2027-01-04");
      expect(v.notes).toBe(` ${MARKER}`);
      expect(await getUserStatus(base, vuelveId)).toBe("activo");
      expect(await countHistory(base, vuelveId)).toBe(1);

      const c = await getSub(base, vencidaConOtra);
      expect(c.status).toBe("expired");
      expect(c.endDate).toBe("2026-12-28");
      expect((await getSub(base, laOtra)).endDate).toBe("2027-02-03");
      expect(await countHistory(base, renovoId)).toBe(0);

      const x = await getSub(base, antes);
      expect(x.status).toBe("expired");
      expect(x.endDate).toBe("2026-12-27");
      expect(await getUserStatus(base, antesId)).toBe("inactivo");

      const p = await getSub(base, pase);
      expect(p.status).toBe("active");
      expect(p.endDate).toBe("2027-01-04");
      expect(await getUserStatus(base, pruebaId)).toBe("prueba");
      expect(await countHistory(base, pruebaId)).toBe(0);

      const e = await getSub(base, espana);
      expect(e.status).toBe("expired");
      expect(await getUserStatus(base, espanaId)).toBe("inactivo");
    });
  });

  it("reaplicarla no cambia nada", async () => {
    await withScenario(async (base) => {
      await clearHolidays(base, ["2027-01-04", "2027-02-01"]);
      const userId = await addUser(base);
      const vigente = await addSub(base, {
        userId,
        status: "active",
        start: "2026-12-01",
        end: "2026-12-31",
      });
      const renovacion = await addSub(base, {
        userId,
        status: "scheduled",
        start: "2026-12-31",
        end: "2027-01-30",
      });
      const lunes = await addSchedule(base, 1);
      await anchor(base, vigente, [lunes]);
      await anchor(base, renovacion, [lunes]);
      const vuelveId = await addUser(base, "inactivo");
      const vuelve = await addSub(base, {
        userId: vuelveId,
        status: "expired",
        start: "2026-11-28",
        end: "2026-12-28",
      });

      const snapshot = async (): Promise<unknown> => ({
        vigente: await getSub(base, vigente),
        renovacion: await getSub(base, renovacion),
        vuelve: await getSub(base, vuelve),
        reservas: await getBookings(base, userId),
        estado: await getUserStatus(base, vuelveId),
        historial: await countHistory(base, vuelveId),
      });

      await applyMigration(base.conn);
      const first = await snapshot();
      await applyMigration(base.conn);
      const second = await snapshot();

      expect(second).toEqual(first);
      expect((await getSub(base, vigente)).endDate).toBe("2027-01-07");
      expect((await getSub(base, renovacion)).endDate).toBe("2027-02-06");
      expect(await countHistory(base, vuelveId)).toBe(1);
    });
  });
});
