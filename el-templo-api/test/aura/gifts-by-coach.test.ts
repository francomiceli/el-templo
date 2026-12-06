/**
 * Fase 215 (ajustes, plan C; ME-06) — regalos de cada profe por semana:
 *   GET /api/admin/aura/gifts/by-coach?branchId&weeksBack
 *
 * Los regalos se siembran por SQL (`seedGift`): este test mide la lectura. Fechas
 * relativas al día local de la sede (nada fijo) y personas por fábrica (ningún id
 * de `users` hardcodeado). Corre en CI.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { inArray } from "drizzle-orm";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
} from "../helpers";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import { giftWeekRange } from "../../src/modules/aura/gift-rules";
import {
  COACH_GIFT_SETTING_KEY,
  COACH_GIFT_WARN_SETTING_KEY,
  setCoachGiftWarnAfter,
} from "../../src/modules/aura/gift-settings";
import { tenantSettings } from "../../src/db/schema";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  clearModuleFlags,
  restoreTemploFlags,
  setModuleFlag,
} from "../fixtures/module-flags";
import {
  GIFT_CTX,
  cleanupGiftClasses,
  seedGift,
  seedGiftClass,
  seedMember,
  type GiftClass,
} from "./_gift-fixtures";

const STAFF_PASSWORD = "staff-pass-215";
const ADMIN_EMAIL = "admin@test.com";
const ADMIN_PASSWORD = "adminpass123";

interface OverSession {
  sessionDate: string;
  startTime: string | null;
  gifts: number;
}

interface CoachRow {
  userId: number;
  name: string;
  gifts: number;
  overSessions: OverSession[];
}

interface ByCoachBody {
  weekStart: string;
  weekEnd: string;
  warnAfter: number;
  total: number;
  coaches: CoachRow[];
}

interface ErrorBody {
  error: string;
  message: string;
  code?: string;
}

interface StaffUser {
  id: number;
  token: string;
  fullName: string;
}

let staffSeq = 0;

describe("Fase 215 ajustes (plan C): regalos por profe y por semana", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let cls: GiftClass;
  const extraClasses: GiftClass[] = [];
  let adminToken: string;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    cls = await seedGiftClass(app);
    adminToken = await getAuthToken(app, ADMIN_EMAIL, ADMIN_PASSWORD);
  });

  afterEach(async () => {
    await clearModuleFlags(app, TENANT_DOS);
    // `cleanAllTestData` no limpia `tenant_settings`: se borran las dos claves
    // del regalo del profe que algún caso pudo escribir.
    await app.db
      .delete(tenantSettings)
      .where(
        inArray(tenantSettings.settingKey, [
          COACH_GIFT_SETTING_KEY,
          COACH_GIFT_WARN_SETTING_KEY,
        ]),
      );
  });

  afterAll(async () => {
    await restoreTemploFlags(app);
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await cleanupGiftClasses(app, extraClasses);
    await app.close();
  });

  // ── Siembra ────────────────────────────────────────────────────────────────

  /** Empleado de la sede indicada, ya autenticado. */
  async function staff(role: string, branchId: number): Promise<StaffUser> {
    staffSeq += 1;
    const email = `staff-215-bycoach-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    const lastName = `Porprofe${staffSeq}`;
    const id = await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Prof",
      lastName,
      role,
      branchId,
    });
    const token = await getAuthToken(app, email, STAFF_PASSWORD);
    return { id, token, fullName: `Prof ${lastName}` };
  }

  async function otraClase(
    opts: Parameters<typeof seedGiftClass>[1] = {},
  ): Promise<GiftClass> {
    const nueva = await seedGiftClass(app, opts);
    extraClasses.push(nueva);
    return nueva;
  }

  async function alumno(clase: GiftClass = cls) {
    return seedMember(app, { branchId: clase.branchId, status: "activo" });
  }

  /** Regalo de un profe a un alumno nuevo en la fecha indicada. */
  async function regaloDeProfe(
    coach: StaffUser,
    sessionDate: string,
    clase: GiftClass = cls,
    status: "vigente" | "anulado" = "vigente",
  ): Promise<number> {
    const receptor = await alumno(clase);
    return seedGift(app, {
      giverUserId: coach.id,
      receiverUserId: receptor.id,
      giverKind: "profe",
      branchId: clase.branchId,
      scheduleId: clase.scheduleId,
      sessionDate,
      status,
      voidCause: status === "anulado" ? "staff" : undefined,
    });
  }

  // ── Pedido ─────────────────────────────────────────────────────────────────

  async function porProfe(
    token: string,
    query: Record<string, string | number> = {},
  ): Promise<{ statusCode: number; body: ByCoachBody & ErrorBody }> {
    const qs = new URLSearchParams(
      Object.entries(query).map(([k, v]) => [k, String(v)]),
    ).toString();
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/aura/gifts/by-coach${qs ? `?${qs}` : ""}`,
      headers: { authorization: `Bearer ${token}` },
    });
    return {
      statusCode: res.statusCode,
      body: res.json() as ByCoachBody & ErrorBody,
    };
  }

  // ── 1. el conteo ──────────────────────────────────────────────────────────

  describe("conteo (ME-06)", () => {
    it("(1) cuenta por profe los regalos vigentes de la semana, del que más dio al que menos, con el total", async () => {
      const semana = giftWeekRange(cls.today).start;
      const ana = await staff("coach", cls.branchId);
      const beto = await staff("coach", cls.branchId);
      await regaloDeProfe(ana, semana);
      await regaloDeProfe(beto, semana);
      await regaloDeProfe(beto, addDays(semana, 1));
      await regaloDeProfe(beto, addDays(semana, 2));

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(res.statusCode).toBe(200);
      expect(res.body.weekStart).toBe(semana);
      expect(res.body.weekEnd).toBe(addDays(semana, 6));
      expect(res.body.total).toBe(4);
      expect(res.body.coaches).toEqual([
        { userId: beto.id, name: beto.fullName, gifts: 3, overSessions: [] },
        { userId: ana.id, name: ana.fullName, gifts: 1, overSessions: [] },
      ]);
    });

    it("(2) no cuenta los regalos de alumnos, los anulados ni los de otras semanas", async () => {
      const semana = giftWeekRange(cls.today).start;
      const coach = await staff("coach", cls.branchId);
      const g = await alumno();
      const a = await alumno();
      await regaloDeProfe(coach, semana);
      // Anulado: no cuenta.
      await regaloDeProfe(coach, addDays(semana, 1), cls, "anulado");
      // Semana anterior y siguiente: no cuentan en la actual.
      await regaloDeProfe(coach, addDays(semana, -1));
      await regaloDeProfe(coach, addDays(semana, 7));
      // De un alumno: no es de un profe.
      await seedGift(app, {
        giverUserId: g.id,
        receiverUserId: a.id,
        branchId: cls.branchId,
        scheduleId: cls.scheduleId,
        sessionDate: semana,
      });

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(res.body.total).toBe(1);
      expect(res.body.coaches).toEqual([
        { userId: coach.id, name: coach.fullName, gifts: 1, overSessions: [] },
      ]);
    });

    it("(3) sin regalos en la semana responde 200 con la lista vacía y total 0", async () => {
      const res = await porProfe(adminToken);

      expect(res.statusCode).toBe(200);
      expect(res.body.coaches).toEqual([]);
      expect(res.body.total).toBe(0);
      expect(res.body.weekStart).toBe(
        giftWeekRange(todayInTz(DEFAULT_TENANT_TIMEZONE)).start,
      );
    });

    it("(4) weeksBack navega a las semanas anteriores: lunes y domingo de esa semana", async () => {
      const actual = giftWeekRange(cls.today).start;
      const coach = await staff("coach", cls.branchId);
      await regaloDeProfe(coach, addDays(actual, -7));
      await regaloDeProfe(coach, addDays(actual, -3));
      await regaloDeProfe(coach, addDays(actual, -14));

      const anterior = await porProfe(adminToken, {
        branchId: cls.branchId,
        weeksBack: 1,
      });
      const haceDos = await porProfe(adminToken, {
        branchId: cls.branchId,
        weeksBack: 2,
      });
      const hoy = await porProfe(adminToken, { branchId: cls.branchId });

      expect(anterior.body.weekStart).toBe(addDays(actual, -7));
      expect(anterior.body.weekEnd).toBe(addDays(actual, -1));
      expect(anterior.body.total).toBe(2);
      expect(haceDos.body.weekStart).toBe(addDays(actual, -14));
      expect(haceDos.body.total).toBe(1);
      expect(hoy.body.total).toBe(0);
    });

    it("(5) un weeksBack negativo, mayor a 52 o no entero da 400", async () => {
      const negativo = await porProfe(adminToken, { weeksBack: -1 });
      const enorme = await porProfe(adminToken, { weeksBack: 53 });
      const decimal = await porProfe(adminToken, { weeksBack: "1.5" });

      expect(negativo.statusCode).toBe(400);
      expect(enorme.statusCode).toBe(400);
      expect(decimal.statusCode).toBe(400);
    });

    it("(6) la semana se mide con el día de la sede filtrada (Auckland)", async () => {
      const otra = await otraClase({ tz: "Pacific/Auckland" });

      const res = await porProfe(adminToken, { branchId: otra.branchId });

      expect(res.statusCode).toBe(200);
      expect(res.body.weekStart).toBe(
        giftWeekRange(todayInTz("Pacific/Auckland")).start,
      );
    });
  });

  // ── Alcance y permisos ────────────────────────────────────────────────────

  describe("alcance y permisos", () => {
    it("(7) el admin_sede sin branchId ve solo sus sedes, y con una sede ajena recibe 403", async () => {
      const semana = giftWeekRange(cls.today).start;
      const adminSede = await staff("admin_sede", cls.branchId);
      const propio = await staff("coach", cls.branchId);
      await regaloDeProfe(propio, semana);
      const otra = await otraClase({ tz: "Pacific/Auckland" });
      const ajeno = await staff("coach", otra.branchId);
      // La semana de Auckland va con SU día: el domingo a la tarde de Buenos
      // Aires, Auckland ya está en el lunes de la semana siguiente.
      await regaloDeProfe(ajeno, giftWeekRange(otra.today).start, otra);

      const sinSede = await porProfe(adminSede.token);
      const conSuSede = await porProfe(adminSede.token, {
        branchId: cls.branchId,
      });
      const conSedeAjena = await porProfe(adminSede.token, {
        branchId: otra.branchId,
      });
      const delAdmin = await porProfe(adminToken);

      expect(sinSede.statusCode).toBe(200);
      expect(sinSede.body.coaches.map((c) => c.userId)).toEqual([propio.id]);
      expect(sinSede.body.total).toBe(1);
      expect(conSuSede.body.coaches.map((c) => c.userId)).toEqual([propio.id]);
      expect(conSedeAjena.statusCode).toBe(403);
      expect(conSedeAjena.body.code).toBe("BRANCH_OUT_OF_SCOPE");
      expect(conSedeAjena.body.coaches).toBeUndefined();
      // El admin del gimnasio ve las dos sedes (la semana de Buenos Aires puede
      // no coincidir con la de Auckland: se acota por sede para comparar).
      const sedeAjena = await porProfe(adminToken, { branchId: otra.branchId });
      expect(delAdmin.statusCode).toBe(200);
      expect(sedeAjena.body.coaches.map((c) => c.userId)).toEqual([ajeno.id]);
    });

    it("(8) un profe y la recepción reciben 403 y no ven el conteo", async () => {
      const coach = await staff("coach", cls.branchId);
      const recepcion = await staff("recepcion", cls.branchId);
      await regaloDeProfe(coach, giftWeekRange(cls.today).start);

      const delProfe = await porProfe(coach.token);
      const deRecepcion = await porProfe(recepcion.token);

      expect(delProfe.statusCode).toBe(403);
      expect(delProfe.body.code).toBe("REGALO_SIN_PERMISO");
      expect(delProfe.body.coaches).toBeUndefined();
      expect(deRecepcion.statusCode).toBe(403);
      expect(deRecepcion.body.coaches).toBeUndefined();
    });

    it("(9) el admin del gimnasio 2 no ve los regalos de los profes del gimnasio 1", async () => {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", true);
      const coach = await staff("coach", cls.branchId);
      await regaloDeProfe(coach, giftWeekRange(cls.today).start);

      const res = await porProfe(gym2.adminToken);

      expect(res.statusCode).toBe(200);
      expect(res.body.coaches).toEqual([]);
      expect(res.body.total).toBe(0);
    });

    it("(10) con el módulo de gamificación apagado en el gimnasio 2 responde 404", async () => {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);

      const res = await porProfe(gym2.adminToken);

      expect(res.statusCode).toBe(404);
    });

    it("(11) sin sesión responde 401", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/aura/gifts/by-coach",
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // ── Marca de gerencia ─────────────────────────────────────────────────────

  describe("marca de gerencia (D-13 de la 218)", () => {
    /** `cantidad` regalos de un profe en una misma sesión (horario + día). */
    async function regalos(
      coach: StaffUser,
      cantidad: number,
      sessionDate: string,
      clase: GiftClass,
      anulados = 0,
    ): Promise<void> {
      for (let i = 0; i < cantidad; i += 1) {
        await regaloDeProfe(
          coach,
          sessionDate,
          clase,
          i < anulados ? "anulado" : "vigente",
        );
      }
    }

    function fila(body: ByCoachBody, coach: StaffUser): CoachRow | undefined {
      return body.coaches.find((c) => c.userId === coach.id);
    }

    it("(12) el profe que dio 4 regalos vigentes en la misma sesión queda marcado con esa sesión, su hora y 4", async () => {
      const semana = giftWeekRange(cls.today).start;
      const otra = await otraClase({ startTime: "09:30", endTime: "10:30" });
      const ana = await staff("coach", cls.branchId);
      const beto = await staff("coach", cls.branchId);
      await regalos(ana, 4, semana, cls);
      // Beto pasa el umbral en dos sesiones: salen ordenadas por día y hora.
      await regalos(beto, 4, addDays(semana, 1), cls);
      await regalos(beto, 5, addDays(semana, 1), otra);
      await regalos(beto, 4, semana, cls);

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(res.statusCode).toBe(200);
      expect(res.body.warnAfter).toBe(3);
      expect(fila(res.body, ana)?.overSessions).toEqual([
        { sessionDate: semana, startTime: cls.startTime, gifts: 4 },
      ]);
      expect(fila(res.body, ana)?.gifts).toBe(4);
      expect(fila(res.body, beto)?.overSessions).toEqual([
        { sessionDate: semana, startTime: cls.startTime, gifts: 4 },
        { sessionDate: addDays(semana, 1), startTime: "09:30", gifts: 5 },
        { sessionDate: addDays(semana, 1), startTime: cls.startTime, gifts: 4 },
      ]);
    });

    it("(13) 3 regalos en tres sesiones distintas, o exactamente 3 en una, no marcan", async () => {
      const semana = giftWeekRange(cls.today).start;
      const otra = await otraClase({ startTime: "09:30", endTime: "10:30" });
      const repartido = await staff("coach", cls.branchId);
      const justo = await staff("coach", cls.branchId);
      const dosSesiones = await staff("coach", cls.branchId);
      await regalos(repartido, 1, semana, cls);
      await regalos(repartido, 1, addDays(semana, 1), cls);
      await regalos(repartido, 1, semana, otra);
      await regalos(justo, 3, semana, cls);
      // 3 + 3 el mismo día en dos horarios: 6 en la semana, ninguna sesión pasa.
      await regalos(dosSesiones, 3, semana, cls);
      await regalos(dosSesiones, 3, semana, otra);

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(res.body.total).toBe(3 + 3 + 6);
      expect(fila(res.body, repartido)?.overSessions).toEqual([]);
      expect(fila(res.body, justo)?.overSessions).toEqual([]);
      expect(fila(res.body, dosSesiones)?.gifts).toBe(6);
      expect(fila(res.body, dosSesiones)?.overSessions).toEqual([]);
    });

    it("(14) los anulados no cuentan: 4 en una sesión con uno anulado no marca", async () => {
      const semana = giftWeekRange(cls.today).start;
      const noMarca = await staff("coach", cls.branchId);
      const marca = await staff("coach", cls.branchId);
      await regalos(noMarca, 4, semana, cls, 1);
      // 5 con uno anulado: quedan 4 vigentes y marca con 4, no con 5.
      await regalos(marca, 5, semana, cls, 1);

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(fila(res.body, noMarca)?.gifts).toBe(3);
      expect(fila(res.body, noMarca)?.overSessions).toEqual([]);
      expect(fila(res.body, marca)?.overSessions).toEqual([
        { sessionDate: semana, startTime: cls.startTime, gifts: 4 },
      ]);
    });

    it("(15) con el umbral en 2, la sesión de 3 regalos queda marcada", async () => {
      const semana = giftWeekRange(cls.today).start;
      const tres = await staff("coach", cls.branchId);
      const dos = await staff("coach", cls.branchId);
      await regalos(tres, 3, semana, cls);
      await regalos(dos, 2, semana, cls);
      await setCoachGiftWarnAfter(app.db, GIFT_CTX, 2);

      const res = await porProfe(adminToken, { branchId: cls.branchId });

      expect(res.body.warnAfter).toBe(2);
      expect(fila(res.body, tres)?.overSessions).toEqual([
        { sessionDate: semana, startTime: cls.startTime, gifts: 3 },
      ]);
      expect(fila(res.body, dos)?.overSessions).toEqual([]);
    });

    it("(16) el admin_sede no ve marcadas las sesiones de una sede ajena", async () => {
      const adminSede = await staff("admin_sede", cls.branchId);
      const propio = await staff("coach", cls.branchId);
      const otra = await otraClase({ tz: "Pacific/Auckland" });
      const ajeno = await staff("coach", otra.branchId);
      const semanaPropia = giftWeekRange(cls.today).start;
      const semanaAjena = giftWeekRange(otra.today).start;
      await regalos(propio, 4, semanaPropia, cls);
      await regalos(ajeno, 4, semanaAjena, otra);

      const delAdminSede = await porProfe(adminSede.token);
      // Control: el admin del gimnasio sí ve la marca de la sede ajena.
      const delAdmin = await porProfe(adminToken, { branchId: otra.branchId });

      expect(delAdminSede.statusCode).toBe(200);
      expect(fila(delAdminSede.body, propio)?.overSessions).toEqual([
        { sessionDate: semanaPropia, startTime: cls.startTime, gifts: 4 },
      ]);
      expect(fila(delAdminSede.body, ajeno)).toBeUndefined();
      expect(fila(delAdmin.body, ajeno)?.overSessions).toEqual([
        { sessionDate: semanaAjena, startTime: otra.startTime, gifts: 4 },
      ]);
    });

    it("(17) el gimnasio 2 no ve la marca de los profes del gimnasio 1", async () => {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", true);
      const semana = giftWeekRange(cls.today).start;
      const coach = await staff("coach", cls.branchId);
      await regalos(coach, 4, semana, cls);
      // El umbral del gimnasio 1 no se filtra al gimnasio 2.
      await setCoachGiftWarnAfter(app.db, GIFT_CTX, 2);

      const propio = await porProfe(adminToken, { branchId: cls.branchId });
      const ajeno = await porProfe(gym2.adminToken);

      expect(fila(propio.body, coach)?.overSessions).toHaveLength(1);
      expect(ajeno.statusCode).toBe(200);
      expect(ajeno.body.coaches).toEqual([]);
      expect(ajeno.body.warnAfter).toBe(3);
    });
  });
});
