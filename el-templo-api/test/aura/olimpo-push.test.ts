/**
 * Fase 221 (plan 12, D-19 y D-20) — aviso del lunes a quienes llegaron al Olimpo.
 *
 * `runOlimpoWeeklyNotice` es un paso del tick de notificaciones. Acá se llama directo
 * con un "ahora" inyectado (sin fake timers). El lunes del test es el PRÓXIMO lunes
 * local: la semana que "terminó" es la semana en curso, y el libro se siembra con
 * `createdAt` del miércoles de esta semana. Nada de fechas fijas.
 *
 * Cobertura:
 *   Cuándo: 09:55 no, 19:55 sí, 20:05 y martes no (y no se reclama la semana).
 *   Qué sale: tres filas con puesto, Aura, ruta, destino y referencia; el texto no
 *     nombra a nadie; el puesto es el mismo que muestra la pantalla.
 *   Una sola vez: segunda corrida y dos corridas a la vez no duplican.
 *   Privacidad (un caso por motivo): oculto con 999, menor, sin plan y equipo.
 *   Puestos: diez de doce; empatados en el 10.º; sin Aura no recibe.
 *   Canales: sin teléfono solo bandeja; con "motivación" apagada, nada.
 *   Países y gimnasios: España a su hora sin tocar Argentina; otro gimnasio no
 *     cruza; sin el módulo de Aura no sale nada.
 *   D-29: la tabla mensual no cambia el aviso (sigue con la semana que terminó).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/aura/olimpo-push.test.ts --hookTimeout=480000
 */

process.env.DRY_RUN = "true";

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
import { and, eq, like } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestPlan,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  addDays,
  addMonths,
  buildClassDateTime,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import { giftWeekRange } from "../../src/modules/aura/gift-rules";
import {
  OLIMPO_NOTICE_INBOX_KIND,
  OLIMPO_NOTICE_ROUTE,
  OLIMPO_NOTICE_SETTING_PREFIX,
  olimpoNoticeRefId,
  olimpoNoticeSettingKey,
  runOlimpoWeeklyNotice,
} from "../../src/modules/aura/olimpo-push";
import { OlimpoService } from "../../src/modules/aura/olimpo-service";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import { setModuleFlag } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  ENC_CTX,
  firstBranch,
  ownerToken,
  seedActiveMember,
  seedMemberWithPlan,
} from "../encuentros/_fixtures";

const MADRID = "Europe/Madrid";
/** Misma hora que Buenos Aires, otra zona: un país con dos zonas. */
const CORDOBA = "America/Argentina/Cordoba";

const ACEPTO = {
  communityGeneral: true,
  communityVisible: true,
  communityOlimpo: true,
  communityConsent: "acepto" as const,
  communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
};

/** Nombres de pila de un test: solo letras y ninguno contiene a otro. */
const NOMBRES = [
  "Aldana",
  "Bruno",
  "Camila",
  "Dario",
  "Elena",
  "Fabian",
  "Gisela",
  "Hernan",
  "Ivana",
  "Julian",
  "Karina",
  "Lautaro",
  "Mariana",
  "Nicolas",
  "Olivia",
  "Pablo",
] as const;

type Perfil = Partial<typeof schema.memberProfiles.$inferInsert>;

interface Persona {
  id: number;
  nombre: string;
}

interface Aviso {
  userId: number;
  title: string;
  body: string;
  route: string | null;
  destinationType: string;
  destinationSection: string | null;
  inboxKind: string | null;
  inboxRefId: number | null;
}

/** Misma fecha con `years` años menos. */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

describe("Fase 221-12: aviso del lunes del Olimpo", () => {
  let app: FastifyInstance;
  let branchAr: number;
  let branchEs: number;
  let branchCordoba: number;
  let tz: string;
  let today: string;
  /** Lunes de la semana en curso: es la semana que "terminó" el próximo lunes. */
  let closedMonday: string;
  /** El PRÓXIMO lunes local. */
  let lunes: string;
  let planId: number | undefined;
  let nombreSeq = 0;
  let refSeq = 910000;
  let tokenSeq = 0;
  let mailSeq = 0;
  let secondTenantUsed = false;

  // ── Siembra ────────────────────────────────────────────────────────────────

  /** Instante del lunes de aviso en `zone`. */
  function lunesA(hhmm: string, zone = tz): Date {
    return buildClassDateTime(lunes, hhmm, zone);
  }

  /** Mediodía del miércoles de la semana cerrada, en `zone`. */
  function miercoles(zone = tz): Date {
    return buildClassDateTime(addDays(closedMonday, 2), "12:00", zone);
  }

  async function guardarPerfil(userId: number, set: Perfil): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ENC_CTX, { userId, ...set }))
      .onDuplicateKeyUpdate({ set });
  }

  async function darToken(
    userId: number,
    ctx: TenantContext = ENC_CTX,
  ): Promise<void> {
    tokenSeq += 1;
    await app.db.insert(schema.deviceTokens).values(
      tenantValues(ctx, {
        userId,
        token: `olimpo-push-tok-${userId}-${tokenSeq}-${Date.now().toString(36)}`,
        platform: "android" as const,
      }),
    );
  }

  /** Una fila del libro con `createdAt` explícito. */
  async function fila(
    userId: number,
    amount: number,
    createdAt: Date,
    ctx: TenantContext = ENC_CTX,
  ): Promise<void> {
    refSeq += 1;
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(ctx, {
        userId,
        sourceType: "attendance" as const,
        amount,
        referenceType: null,
        referenceId: refSeq,
        createdAt,
      }),
    );
  }

  /**
   * Alumno de una sede: por defecto con plan vigente, "Acepto", teléfono
   * registrado (device token) y `aura` sumados el miércoles de la semana cerrada.
   */
  async function alumno(
    opts: {
      aura?: number;
      branchId?: number;
      perfil?: Perfil | null;
      plan?: boolean;
      token?: boolean;
      nacimiento?: string;
      zone?: string;
    } = {},
  ): Promise<Persona> {
    const branchId = opts.branchId ?? branchAr;
    const nombre = NOMBRES[nombreSeq % NOMBRES.length];
    nombreSeq += 1;

    let seeded: { id: number };
    if (opts.plan === false) {
      seeded = await seedActiveMember(app, { branchId });
    } else {
      const withPlan = await seedMemberWithPlan(app, { branchId, planId });
      planId = withPlan.planId;
      seeded = withPlan;
    }
    await app.db
      .update(schema.users)
      .set({
        firstName: nombre,
        lastName: `Ap${nombre}`,
        ...(opts.nacimiento ? { dateOfBirth: opts.nacimiento } : {}),
      })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, seeded.id)),
      );
    const perfil =
      opts.perfil === undefined
        ? { ...ACEPTO, communityConsentAt: new Date() }
        : opts.perfil;
    if (perfil !== null) await guardarPerfil(seeded.id, perfil);
    if (opts.token !== false) await darToken(seeded.id);
    if (opts.aura !== undefined) {
      await fila(seeded.id, opts.aura, miercoles(opts.zone ?? tz));
    }
    return { id: seeded.id, nombre };
  }

  /** Alumno del equipo (coach) con plan vigente, "Acepto" y Aura. */
  async function equipo(aura: number): Promise<Persona> {
    mailSeq += 1;
    const email = `staff-221-12-${mailSeq}-${Date.now().toString(36)}@test.com`;
    const nombre = NOMBRES[nombreSeq % NOMBRES.length];
    nombreSeq += 1;
    const id = await createStaffUser(app, {
      email,
      password: "Test1234!",
      firstName: nombre,
      lastName: `Ap${nombre}`,
      role: "coach",
      branchId: branchAr,
    });
    await guardarPerfil(id, { ...ACEPTO, communityConsentAt: new Date() });
    if (planId === undefined) {
      const plan = await createTestPlan(app, await ownerToken(app), {
        name: `Plan equipo 221-12 ${Date.now()}`,
      });
      planId = plan.id;
    }
    await app.db.insert(schema.subscriptions).values(
      tenantValues(ENC_CTX, {
        userId: id,
        planId,
        branchId: branchAr,
        status: "active" as const,
        startDate: addDays(today, -10),
        endDate: addDays(today, 10),
        pricePaid: 0,
        currency: "ARS" as const,
        priceTypeApplied: "regular" as const,
      }),
    );
    await darToken(id);
    await fila(id, aura, miercoles());
    return { id, nombre };
  }

  // ── Lecturas ───────────────────────────────────────────────────────────────

  function correr(now: Date, ctx: TenantContext = ENC_CTX) {
    return runOlimpoWeeklyNotice(app.db, ctx, app.log, now);
  }

  /** Filas de la cola de este aviso, de un gimnasio. */
  async function avisos(ctx: TenantContext = ENC_CTX): Promise<Aviso[]> {
    return app.db
      .select({
        userId: schema.pendingNotifications.userId,
        title: schema.pendingNotifications.title,
        body: schema.pendingNotifications.body,
        route: schema.pendingNotifications.route,
        destinationType: schema.pendingNotifications.destinationType,
        destinationSection: schema.pendingNotifications.destinationSection,
        inboxKind: schema.pendingNotifications.inboxKind,
        inboxRefId: schema.pendingNotifications.inboxRefId,
      })
      .from(schema.pendingNotifications)
      .where(
        and(
          tenantWhere(schema.pendingNotifications, ctx),
          eq(schema.pendingNotifications.inboxKind, OLIMPO_NOTICE_INBOX_KIND),
        ),
      );
  }

  /** El aviso de una persona (exige que haya exactamente uno). */
  async function avisoDe(p: Persona): Promise<Aviso> {
    const mios = (await avisos()).filter((a) => a.userId === p.id);
    expect(mios, `avisos de ${p.nombre}`).toHaveLength(1);
    return mios[0];
  }

  /** Puesto que dice el cuerpo del aviso. */
  function puestoDe(aviso: Aviso): number {
    const match = /en el puesto (\d+) entre/.exec(aviso.body);
    expect(match, aviso.body).not.toBeNull();
    return Number(match![1]);
  }

  async function bandeja(
    userId: number,
    ctx: TenantContext = ENC_CTX,
  ): Promise<Array<{ kind: string; refId: number | null; body: string }>> {
    return app.db
      .select({
        kind: schema.memberNotifications.kind,
        refId: schema.memberNotifications.refId,
        body: schema.memberNotifications.body,
      })
      .from(schema.memberNotifications)
      .where(
        and(
          tenantWhere(schema.memberNotifications, ctx),
          eq(schema.memberNotifications.userId, userId),
          eq(schema.memberNotifications.kind, OLIMPO_NOTICE_INBOX_KIND),
        ),
      );
  }

  async function claveDe(
    settingKey: string,
    ctx: TenantContext = ENC_CTX,
  ): Promise<string | null> {
    const [row] = await app.db
      .select({ value: schema.tenantSettings.settingValue })
      .from(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, settingKey),
        ),
      );
    return row ? row.value : null;
  }

  async function borrarClaves(ctx: TenantContext): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          like(
            schema.tenantSettings.settingKey,
            `${OLIMPO_NOTICE_SETTING_PREFIX}%`,
          ),
        ),
      );
  }

  // ── Ciclo de vida ──────────────────────────────────────────────────────────

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchAr = branch.id;
    tz = branch.timezone;
    today = todayInTz(tz);
    closedMonday = giftWeekRange(today).start;
    lunes = addDays(closedMonday, 7);
    await borrarClaves(ENC_CTX);
    const [es] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede ES 221-12",
        code: "T22112-ES",
        country: "ES",
        timezone: MADRID,
      })
      .$returningId();
    branchEs = es.id;
    const [cordoba] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede AR Cordoba 221-12",
        code: "T22112-CB",
        country: "AR",
        timezone: CORDOBA,
      })
      .$returningId();
    branchCordoba = cordoba.id;
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    planId = undefined;
    nombreSeq = 0;
  });

  afterEach(async () => {
    await borrarClaves(ENC_CTX);
  });

  afterAll(async () => {
    await borrarClaves(ENC_CTX);
    await cleanAllTestData(app);
    if (secondTenantUsed) {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
      await limpiarSegundoGimnasio(app);
    }
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchEs));
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchCordoba));
    await app.close();
  });

  // ── Cuándo (D-20, DP-15) ───────────────────────────────────────────────────

  describe("cuándo sale", () => {
    it("lunes 09:55: no encola nada y no escribe la clave", async () => {
      await alumno({ aura: 30 });

      const res = await correr(lunesA("09:55"));

      // Las 09:55 de Buenos Aires son las 13:55 en Madrid: la sede de España que
      // arma este archivo sí está en franja (y sin alumnos no encola a nadie).
      expect(res.queued).toBe(0);
      expect(await avisos()).toHaveLength(0);
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBeNull();
    });

    it("lunes 19:55, dentro de la franja: encola", async () => {
      const a = await alumno({ aura: 30 });

      const res = await correr(lunesA("19:55"));

      expect(res.queued).toBe(1);
      expect((await avisoDe(a)).title).toBe("Llegaste al Olimpo");
    });

    it("lunes 20:05 sin haber corrido antes: la semana se pierde, ni cola ni clave", async () => {
      await alumno({ aura: 30 });

      const res = await correr(lunesA("20:05"));

      expect(res).toEqual({ zones: 0, queued: 0 });
      expect(await avisos()).toHaveLength(0);
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBeNull();
    });

    it("martes 10:05 sin haber corrido el lunes: no encola nada (DP-15)", async () => {
      await alumno({ aura: 30 });

      const res = await correr(
        buildClassDateTime(addDays(lunes, 1), "10:05", tz),
      );

      expect(res).toEqual({ zones: 0, queued: 0 });
      expect(await avisos()).toHaveLength(0);
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBeNull();
    });
  });

  // ── Qué sale y una sola vez ────────────────────────────────────────────────

  describe("qué sale y una sola vez", () => {
    it("lunes 10:05: tres alumnos reciben su puesto, su Aura, la ruta y el destino; el texto no nombra a nadie", async () => {
      const p1 = await alumno({ aura: 30 });
      const p2 = await alumno({ aura: 20 });
      const p3 = await alumno({ aura: 10 });

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(3);
      expect(res.zones).toBeGreaterThanOrEqual(1);
      const todos = await avisos();
      expect(todos).toHaveLength(3);
      const esperados: Array<[Persona, number, number]> = [
        [p1, 1, 30],
        [p2, 2, 20],
        [p3, 3, 10],
      ];
      for (const [persona, puesto, aura] of esperados) {
        const aviso = await avisoDe(persona);
        expect(aviso.title).toBe("Llegaste al Olimpo");
        expect(aviso.body).toBe(
          `Terminaste la semana en el puesto ${puesto} entre todas las sedes, con ${aura} de Aura. Mirá cómo quedó.`,
        );
        expect(aviso.route).toBe(OLIMPO_NOTICE_ROUTE);
        expect(aviso.destinationType).toBe("app_section");
        expect(aviso.destinationSection).toBe("mi_templo");
        expect(aviso.inboxKind).toBe(OLIMPO_NOTICE_INBOX_KIND);
        expect(aviso.inboxRefId).toBe(olimpoNoticeRefId(closedMonday));
      }
      // Ningún cuerpo nombra a otro alumno.
      for (const aviso of todos) {
        for (const otro of [p1, p2, p3]) {
          expect(aviso.body).not.toContain(otro.nombre);
          expect(aviso.title).not.toContain(otro.nombre);
        }
      }
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBe(
        closedMonday,
      );
    });

    it("segunda corrida cinco minutos después: no suma filas", async () => {
      await alumno({ aura: 30 });
      await alumno({ aura: 20 });

      const primera = await correr(lunesA("10:05"));
      expect(primera.queued).toBe(2);
      const segunda = await correr(lunesA("10:10"));

      expect(segunda).toEqual({ zones: 0, queued: 0 });
      expect(await avisos()).toHaveLength(2);
    });

    it("dos procesos a la vez: el reclamo deja pasar a uno solo", async () => {
      await alumno({ aura: 30 });
      await alumno({ aura: 20 });
      await alumno({ aura: 10 });

      const now = lunesA("10:05");
      const resultados = await Promise.allSettled([correr(now), correr(now)]);

      const ok = resultados.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
      expect(ok.length).toBeGreaterThanOrEqual(1);
      expect(ok.reduce((sum, r) => sum + r.queued, 0)).toBe(3);
      expect(await avisos()).toHaveLength(3);
    });

    it("el puesto del aviso es el mismo que muestra la pantalla en 'Semana pasada' y 'Todas las sedes'", async () => {
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 30 });
      const c = await alumno({ aura: 20 });
      const now = lunesA("10:05");

      await correr(now);

      const servicio = new OlimpoService(app);
      for (const persona of [a, b, c]) {
        const aviso = await avisoDe(persona);
        const pantalla = await servicio.getBoard(
          ENC_CTX,
          persona.id,
          { sede: "todas", periodo: "pasada" },
          now,
        );
        expect(pantalla.board?.me?.kind).toBe("puesto");
        expect(pantalla.board?.me?.rank).toBe(puestoDe(aviso));
      }
      // Con el empate: 1, 1 y 3.
      expect(puestoDe(await avisoDe(a))).toBe(1);
      expect(puestoDe(await avisoDe(b))).toBe(1);
      expect(puestoDe(await avisoDe(c))).toBe(3);
    });
  });

  // ── Privacidad (D-20, un caso por motivo) ──────────────────────────────────

  describe("a quién nunca le llega", () => {
    it("un oculto con 999 de Aura no recibe nada y el visible de más Aura lee 'puesto 1'", async () => {
      const oculto = await alumno({
        aura: 999,
        perfil: {
          ...ACEPTO,
          communityOlimpo: false,
          communityConsentAt: new Date(),
        },
      });
      const visible = await alumno({ aura: 30 });

      await correr(lunesA("10:05"));

      expect((await avisos()).filter((a) => a.userId === oculto.id)).toEqual(
        [],
      );
      expect(puestoDe(await avisoDe(visible))).toBe(1);
      expect(await bandeja(oculto.id)).toEqual([]);
    });

    it("un menor con 999 no recibe nada", async () => {
      const menor = await alumno({
        aura: 999,
        nacimiento: yearsAgo(today, 16),
      });
      const visible = await alumno({ aura: 30 });

      await correr(lunesA("10:05"));

      expect((await avisos()).filter((a) => a.userId === menor.id)).toEqual([]);
      expect(puestoDe(await avisoDe(visible))).toBe(1);
    });

    it("alguien sin plan con 999 no recibe nada", async () => {
      const sinPlan = await alumno({ aura: 999, plan: false });
      const visible = await alumno({ aura: 30 });

      await correr(lunesA("10:05"));

      expect((await avisos()).filter((a) => a.userId === sinPlan.id)).toEqual(
        [],
      );
      expect(puestoDe(await avisoDe(visible))).toBe(1);
    });

    it("alguien del equipo con 999 no recibe nada", async () => {
      const staff = await equipo(999);
      const visible = await alumno({ aura: 30 });

      await correr(lunesA("10:05"));

      expect((await avisos()).filter((a) => a.userId === staff.id)).toEqual([]);
      expect(puestoDe(await avisoDe(visible))).toBe(1);
    });

    it("WR-01: quien figura en el Olimpo pero nunca respondió el pop-up no recibe el aviso, y el otro sigue leyendo su puesto de la lista completa", async () => {
      const nunca = await alumno({ aura: 999, perfil: null });
      const respondio = await alumno({ aura: 30 });
      const now = lunesA("10:05");

      // Figura en la lista que ve el alumno: primero, con su Aura.
      const pantalla = await new OlimpoService(app).getBoard(
        ENC_CTX,
        respondio.id,
        { sede: "todas", periodo: "pasada" },
        now,
      );
      expect(pantalla.board?.rows[0]).toMatchObject({
        rank: 1,
        firstName: nunca.nombre,
        aura: 999,
      });

      const res = await correr(now);

      expect(res.queued).toBe(1);
      expect((await avisos()).filter((a) => a.userId === nunca.id)).toEqual([]);
      expect(await bandeja(nunca.id)).toEqual([]);
      expect((await avisos()).map((a) => a.userId)).toEqual([respondio.id]);
      expect(puestoDe(await avisoDe(respondio))).toBe(2);
    });

    it("WR-01: el mismo alumno, después de responder 'Acepto', sí recibe el aviso", async () => {
      const nunca = await alumno({ aura: 999, perfil: null });
      await alumno({ aura: 30 });

      await correr(lunesA("10:05"));
      expect((await avisos()).filter((a) => a.userId === nunca.id)).toEqual([]);

      await guardarPerfil(nunca.id, {
        ...ACEPTO,
        communityConsentAt: new Date(),
      });
      // La semana ya quedó reclamada: se libera para volver a mirar a quién le toca.
      await borrarClaves(ENC_CTX);
      await correr(lunesA("10:10"));

      const suyo = await avisoDe(nunca);
      expect(puestoDe(suyo)).toBe(1);
      expect(suyo.body).toContain("con 999 de Aura");
    });

    it("un visible sin Aura esa semana no recibe nada", async () => {
      const conAura = await alumno({ aura: 30 });
      const sinAura = await alumno();

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(1);
      expect((await avisos()).map((a) => a.userId)).toEqual([conAura.id]);
      expect(await bandeja(sinAura.id)).toEqual([]);
    });
  });

  // ── Puestos (Propuesta 13) ─────────────────────────────────────────────────

  describe("puestos del 1 al 10", () => {
    it("con doce visibles de Auras distintas reciben diez", async () => {
      const personas: Persona[] = [];
      for (let i = 0; i < 12; i += 1) {
        personas.push(await alumno({ aura: 120 - i * 10 }));
      }

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(10);
      for (let i = 0; i < 10; i += 1) {
        expect(puestoDe(await avisoDe(personas[i]))).toBe(i + 1);
      }
      for (const afuera of personas.slice(10)) {
        expect((await avisos()).some((a) => a.userId === afuera.id)).toBe(
          false,
        );
      }
    });

    it("con dos empatados en el 10.º puesto reciben once y los dos leen 'puesto 10'", async () => {
      const personas: Persona[] = [];
      for (let i = 0; i < 9; i += 1) {
        personas.push(await alumno({ aura: 100 - i * 5 }));
      }
      const empateA = await alumno({ aura: 40 });
      const empateB = await alumno({ aura: 40 });
      const afuera = await alumno({ aura: 5 });

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(11);
      expect(puestoDe(await avisoDe(empateA))).toBe(10);
      expect(puestoDe(await avisoDe(empateB))).toBe(10);
      expect((await avisos()).some((a) => a.userId === afuera.id)).toBe(false);
    });
  });

  // ── Canales (DP-16) ────────────────────────────────────────────────────────

  describe("canales", () => {
    it("sin teléfono registrado: no hay fila en la cola y sí una en la bandeja", async () => {
      const sinTel = await alumno({ aura: 30, token: false });

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(0);
      expect(await avisos()).toHaveLength(0);
      const enBandeja = await bandeja(sinTel.id);
      expect(enBandeja).toHaveLength(1);
      expect(enBandeja[0].refId).toBe(olimpoNoticeRefId(closedMonday));
      expect(enBandeja[0].body).toContain("puesto 1");
    });

    it("con 'motivación' apagada: ni cola ni bandeja", async () => {
      const callado = await alumno({ aura: 30 });
      await app.db.insert(schema.notificationPreferences).values(
        tenantValues(ENC_CTX, {
          userId: callado.id,
          category: "motivacion" as const,
          enabled: false,
        }),
      );
      const normal = await alumno({ aura: 20 });

      await correr(lunesA("10:05"));

      expect((await avisos()).map((a) => a.userId)).toEqual([normal.id]);
      expect(await bandeja(callado.id)).toEqual([]);
      // El que apagó la categoría sigue ocupando su puesto: el otro lee 'puesto 2'.
      expect(puestoDe(await avisoDe(normal))).toBe(2);
    });
  });

  // ── Países, gimnasios y módulo ─────────────────────────────────────────────

  describe("países, gimnasios y módulo", () => {
    it("a la hora de Madrid avisa a España y no a Argentina, y la clave de Argentina no se escribe", async () => {
      const espanol = await alumno({
        branchId: branchEs,
        aura: 30,
        zone: MADRID,
      });
      const argentino = await alumno({ aura: 50 });

      // 10:05 en Madrid: en Buenos Aires todavía es de madrugada.
      const res = await correr(lunesA("10:05", MADRID));

      expect(res.queued).toBe(1);
      expect((await avisos()).map((a) => a.userId)).toEqual([espanol.id]);
      expect(puestoDe(await avisoDe(espanol))).toBe(1);
      expect((await avisos()).some((a) => a.userId === argentino.id)).toBe(
        false,
      );
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBeNull();
      expect(await claveDe(olimpoNoticeSettingKey("ES", MADRID))).toBe(
        closedMonday,
      );
    });

    it("un país con dos zonas: cada alumno recibe un solo aviso, el de la zona de su sede", async () => {
      const deBuenosAires = await alumno({ aura: 30 });
      const deCordoba = await alumno({
        branchId: branchCordoba,
        aura: 20,
        zone: CORDOBA,
      });

      const res = await correr(lunesA("10:05"));

      expect(res.queued).toBe(2);
      expect(await avisos()).toHaveLength(2);
      expect(puestoDe(await avisoDe(deBuenosAires))).toBe(1);
      expect(puestoDe(await avisoDe(deCordoba))).toBe(2);
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBe(
        closedMonday,
      );
      expect(await claveDe(olimpoNoticeSettingKey("AR", CORDOBA))).toBe(
        closedMonday,
      );
    });

    it("otro gimnasio no cruza, y sin el módulo de Aura no sale nada", async () => {
      const delTemplo = await alumno({ aura: 30 });

      const gym2 = await seedSecondTenant(app);
      secondTenantUsed = true;
      const ctx2: TenantContext = { tenantId: TENANT_DOS };
      const socio = gym2.socios[0];
      const [sede2] = await app.db
        .select({ tz: schema.branches.timezone })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx2),
            eq(schema.branches.id, gym2.branchId),
          ),
        );
      await app.db.insert(schema.subscriptions).values(
        tenantValues(ctx2, {
          userId: socio.id,
          planId: gym2.planId,
          branchId: gym2.branchId,
          status: "active" as const,
          startDate: addDays(today, -10),
          endDate: addDays(today, 40),
          pricePaid: 15000,
          currency: "ARS" as const,
          priceTypeApplied: "regular" as const,
        }),
      );
      await app.db
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx2, { userId: socio.id, ...ACEPTO }));
      await darToken(socio.id, ctx2);
      await fila(socio.id, 999, miercoles(sede2.tz), ctx2);
      const ahoraGym2 = buildClassDateTime(lunes, "10:05", sede2.tz);

      try {
        // Sin el módulo: no hace nada, ni cola ni clave.
        await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
        expect(await correr(ahoraGym2, ctx2)).toEqual({ zones: 0, queued: 0 });
        expect(await avisos(ctx2)).toHaveLength(0);

        // Con el módulo: avisa al suyo; el de El Templo (con menos Aura) no lo cruza.
        await setModuleFlag(app, TENANT_DOS, "templo-gamification", true);
        const res2 = await correr(ahoraGym2, ctx2);
        expect(res2.queued).toBe(1);
        const delOtro = await avisos(ctx2);
        expect(delOtro.map((a) => a.userId)).toEqual([socio.id]);
        expect(delOtro[0].body).toContain("puesto 1");

        // El gimnasio de El Templo, con su propio contexto, sigue por su lado.
        const res1 = await correr(lunesA("10:05"));
        expect(res1.queued).toBe(1);
        const delTemploAvisos = await avisos();
        expect(delTemploAvisos.map((a) => a.userId)).toEqual([delTemplo.id]);
        expect(puestoDe(delTemploAvisos[0])).toBe(1);
      } finally {
        await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
        await borrarClaves(ctx2);
      }
    });
  });

  // ── La tabla mensual no cambia el aviso (D-29) ─────────────────────────────

  describe("la tabla mensual no cambia el aviso (D-29)", () => {
    it("con 999 de Aura en el mes y ninguna en la semana cerrada, solo recibe quien sumó esa semana", async () => {
      // El primer lunes entre los días 15 y 21 del MES SIGUIENTE: siempre en el futuro
      // y con la semana que termina entera adentro de ese mes.
      const primero = addMonths(`${today.slice(0, 7)}-01`, 1);
      const quince = addDays(primero, 14);
      const lunesDeSemana = giftWeekRange(quince).start;
      const lunesMes =
        lunesDeSemana < quince ? addDays(lunesDeSemana, 7) : lunesDeSemana;
      const cerrada = addDays(lunesMes, -7);
      const primeroDelMesDelAviso = `${lunesMes.slice(0, 7)}-01`;
      const ahora = buildClassDateTime(lunesMes, "10:05", tz);
      const alMediodia = (dia: string) => buildClassDateTime(dia, "12:00", tz);

      const w = await alumno();
      const m = await alumno();
      const e = await alumno();
      await fila(w.id, 50, alMediodia(addDays(cerrada, 2)));
      // Último día del mes anterior: "mes pasado" de la tabla mensual, fuera de la semana.
      await fila(m.id, 999, alMediodia(addDays(primeroDelMesDelAviso, -1)));
      // Día 2 del mes del aviso: "este mes" de la tabla mensual, fuera de la semana.
      await fila(e.id, 999, alMediodia(addDays(primeroDelMesDelAviso, 1)));

      const res = await correr(ahora);

      expect(res.queued).toBe(1);
      const todos = await avisos();
      expect(todos.map((a) => a.userId)).toEqual([w.id]);
      const aviso = await avisoDe(w);
      expect(aviso.body).toContain("puesto 1");
      expect(aviso.body).toContain("50 de Aura");
      expect(aviso.route).toBe(OLIMPO_NOTICE_ROUTE);
      expect(aviso.route).toBe("/agora?semana=pasada&sedes=todas");
      expect(aviso.destinationType).toBe("app_section");
      expect(aviso.destinationSection).toBe("mi_templo");
      expect(await claveDe(olimpoNoticeSettingKey("AR", tz))).toBe(cerrada);

      // Cada quien en la pantalla: el puesto de W es el del aviso, y los 999 viven
      // en la tabla mensual (el caso no es trivial).
      const servicio = new OlimpoService(app);
      const pantalla = await servicio.getBoard(
        ENC_CTX,
        w.id,
        { tabla: "semana", sede: "todas", periodo: "pasada" },
        ahora,
      );
      expect(pantalla.board?.me?.rank).toBe(puestoDe(aviso));
      const delMesPasado = await servicio.getBoard(
        ENC_CTX,
        w.id,
        { tabla: "mes", sede: "todas", periodo: "pasada" },
        ahora,
      );
      expect(delMesPasado.board?.rows.map((r) => r.firstName)).toEqual([
        m.nombre,
      ]);
      const delMesEste = await servicio.getBoard(
        ENC_CTX,
        w.id,
        { tabla: "mes", sede: "todas", periodo: "esta" },
        ahora,
      );
      // Este mes: el de 999 y, atrás, el de 50 (la semana cerrada cae dentro del mes).
      expect(delMesEste.board?.rows.map((r) => r.firstName)).toEqual([
        e.nombre,
        w.nombre,
      ]);
    });
  });
});
