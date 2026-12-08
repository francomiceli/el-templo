/**
 * Fase 221 (plan 04, COM-01 a COM-05) — `GET /api/members/aura/olimpo`.
 *
 * Por HTTP, con el token de cada persona. La privacidad se prueba motivo por
 * motivo, sin mirar el código:
 *
 *   Acceso (D-17, reciprocidad)
 *     - visible con plan: ve; oculto, menor y sin plan: reciben el motivo y NINGÚN
 *       nombre, ni tablas, ni sedes, ni períodos; el equipo ve y no figura; sin
 *       token 401.
 *   Sedes (COM-02, D-12, DP-22)
 *     - plan de una sede: la suya y "Todas las sedes"; plan de todas las sedes:
 *       además cada sede del país, por orden alfabético; una sede que no le toca
 *       da 403; una sede ajena de otro país también.
 *   Lista (COM-05, D-04, D-06, D-07, D-11, D-14, D-14b, D-15, D-16)
 *     - cinco motivos distintos (oculto, menor, sin plan, equipo, otro país) más
 *       "No acepto" y "sin consentimiento vigente", todos con 999 de Aura:
 *       ninguno figura, ni en la lista de su sede ni en la general;
 *     - cruce de países EN LOS DOS SENTIDOS;
 *     - empates (1, 1, 3), corte en 10, puesto propio, semana pasada, tabla
 *       "recibida", sin Aura y reversa.
 *   Forma y aislamiento
 *     - cada fila trae exactamente nueve claves y nunca un dato personal; otro
 *       gimnasio no se cruza; sin el módulo de Aura la ruta da 404; tope por
 *       usuario.
 *   Desglose de una fila (2026-12-08, `GET .../olimpo/desglose`)
 *     - la suma de los renglones es el Aura de la fila; lo del gimnasio va con su
 *       motivo; de un regalo entre personas NUNCA sale quién dio ni el motivo;
 *       la clave de la fila no sirve en otra tabla, otro período ni otra sede;
 *       quien dejó de figurar no tiene desglose; quien no ve el Olimpo, 403.
 *
 * Personas siempre por fábrica (nunca ids fijos). El libro se siembra con
 * `createdAt` explícito dentro de la semana de la zona de cada país.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/aura/olimpo-route.test.ts --hookTimeout=480000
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
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestPlan,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
} from "../../src/modules/shared/date-utils";
import { GIFT_REFERENCE } from "../../src/modules/aura/gift-rules";
import { GRANT_REFERENCE } from "../../src/modules/aura/grant-rules";
import type { OlimpoBreakdownView } from "../../src/modules/aura/olimpo-breakdown";
import { OLIMPO_ROW_REF_PATTERN } from "../../src/modules/aura/olimpo-row-ref";
import { ATTENDANCE_REVERSAL_REFERENCE } from "../../src/modules/aura/ledger-references";
import { OLIMPO_NOTICE_ROUTE } from "../../src/modules/aura/olimpo-push";
import { OLIMPO_TABLES } from "../../src/modules/aura/olimpo-tables";
import {
  olimpoWeekWindow,
  type OlimpoWeekWindow,
} from "../../src/modules/aura/olimpo-week";
import {
  olimpoMonthWindow,
  type OlimpoPeriodWindow,
} from "../../src/modules/aura/olimpo-period";
import type { OlimpoResponse } from "../../src/modules/aura/olimpo-service";
import { CONSENT_CUTOFF_SETTING_KEY } from "../../src/modules/scheduling/community-consent";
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
  localToday,
  ownerToken,
  seedActiveMember,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
} from "../encuentros/_fixtures";
import { ENCUENTRO_AURA_REFERENCE } from "../../src/modules/encuentros/rules";

const URL_OLIMPO = "/api/members/aura/olimpo";
const URL_DESGLOSE = "/api/members/aura/olimpo/desglose";
/** Clave con el formato correcto que no es de nadie. */
const REF_INVENTADA = "A".repeat(22);

/** Claves que NUNCA pueden salir en una respuesta con personas. */
const FORBIDDEN_KEYS = [
  "lastName",
  "phone",
  "email",
  "userId",
  "memberId",
  "role",
  "status",
  "branchId",
  "dateOfBirth",
] as const;

const ROW_KEYS = [
  "aura",
  "firstName",
  "isMe",
  "lastInitial",
  "photoUrl",
  "rank",
  "ref",
  "repeat",
  "shared",
].sort();

/** Nombres de pila de las personas de un test: solo letras y ninguno contiene a otro. */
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
  "Quimey",
  "Rocio",
  "Sofia",
  "Tomas",
  "Ulises",
  "Valeria",
  "Wanda",
  "Ximena",
] as const;

const ACEPTO = {
  communityGeneral: true,
  communityVisible: true,
  communityOlimpo: true,
  communityConsent: "acepto" as const,
  communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
};

/** Pedidos con la sede por defecto y con la general. */
const CON_Y_SIN_SEDE: Array<Record<string, string>> = [{}, { sede: "todas" }];

type Perfil = Partial<typeof schema.memberProfiles.$inferInsert>;
type SourceType = typeof schema.auraTransactions.$inferInsert.sourceType;

interface Persona {
  id: number;
  token: string;
  nombre: string;
  apellido: string;
  branchId: number;
}

function assertNoForbiddenKeys(json: unknown, path = "$"): void {
  if (Array.isArray(json)) {
    json.forEach((item, i) => assertNoForbiddenKeys(item, `${path}[${i}]`));
    return;
  }
  if (json !== null && typeof json === "object") {
    for (const [key, value] of Object.entries(json)) {
      expect(
        (FORBIDDEN_KEYS as readonly string[]).includes(key),
        `clave prohibida "${key}" en ${path}`,
      ).toBe(false);
      assertNoForbiddenKeys(value, `${path}.${key}`);
    }
  }
}

/** Misma fecha con `years` años menos. */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

describe("Fase 221-04: GET /api/members/aura/olimpo", () => {
  let app: FastifyInstance;
  let branchAr: number;
  let branchAr2: number;
  let branchEs: number;
  let tz: string;
  let today: string;
  let esta: OlimpoWeekWindow;
  let pasada: OlimpoWeekWindow;
  let estaEs: OlimpoWeekWindow;
  let planId: number | undefined;
  let planMultiId: number | undefined;
  let secondTenantUsed = false;
  let nombreSeq = 0;
  let refSeq = 700000;
  let ipSeq = 0;
  let mailSeq = 0;

  // ── Siembra ────────────────────────────────────────────────────────────────

  function nextIp(): string {
    ipSeq += 1;
    return `10.221.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
  }

  async function limpiarCorte(): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ENC_CTX),
          eq(schema.tenantSettings.settingKey, CONSENT_CUTOFF_SETTING_KEY),
        ),
      );
  }

  async function ponerCorte(desde: string): Promise<void> {
    await limpiarCorte();
    await app.db.insert(schema.tenantSettings).values(
      tenantValues(ENC_CTX, {
        settingKey: CONSENT_CUTOFF_SETTING_KEY,
        settingValue: desde,
      }),
    );
  }

  async function guardarPerfil(userId: number, set: Perfil): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ENC_CTX, { userId, ...set }))
      .onDuplicateKeyUpdate({ set });
  }

  /**
   * Alumno de una sede. Por defecto con plan vigente y "Acepto". `perfil: null` =
   * sin fila de perfil; `plan: false` = sin plan; `multi` = plan de todas las
   * sedes; `nacimiento` = fecha de nacimiento.
   */
  async function alumno(
    opts: {
      branchId?: number;
      perfil?: Perfil | null;
      plan?: boolean;
      multi?: boolean;
      nacimiento?: string;
    } = {},
  ): Promise<Persona> {
    const branchId = opts.branchId ?? branchAr;
    const nombre = NOMBRES[nombreSeq % NOMBRES.length];
    nombreSeq += 1;
    const apellido = `Ap${nombre}`;

    let seeded: { id: number; token: string };
    if (opts.plan === false) {
      seeded = await seedActiveMember(app, { branchId });
    } else if (opts.multi) {
      if (planMultiId === undefined) {
        const plan = await createTestPlan(app, await ownerToken(app), {
          name: `Plan todas las sedes 221-04 ${Date.now()}`,
        });
        await app.db
          .update(schema.subscriptionPlans)
          .set({ multiBranch: true })
          .where(
            and(
              tenantWhere(schema.subscriptionPlans, ENC_CTX),
              eq(schema.subscriptionPlans.id, plan.id),
            ),
          );
        planMultiId = plan.id;
      }
      seeded = await seedMemberWithPlan(app, {
        branchId,
        planId: planMultiId,
      });
    } else {
      const withPlan = await seedMemberWithPlan(app, { branchId, planId });
      planId = withPlan.planId;
      seeded = withPlan;
    }

    await app.db
      .update(schema.users)
      .set({
        firstName: nombre,
        lastName: apellido,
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
    return { id: seeded.id, token: seeded.token, nombre, apellido, branchId };
  }

  /** Alumno del equipo (coach) con plan vigente y "Acepto": solo el rol lo deja afuera. */
  async function equipo(branchId = branchAr): Promise<Persona> {
    mailSeq += 1;
    const email = `staff-221-04-${mailSeq}-${Date.now().toString(36)}@test.com`;
    const nombre = NOMBRES[nombreSeq % NOMBRES.length];
    nombreSeq += 1;
    const apellido = `Ap${nombre}`;
    const id = await createStaffUser(app, {
      email,
      password: "Test1234!",
      firstName: nombre,
      lastName: apellido,
      role: "coach",
      branchId,
    });
    await guardarPerfil(id, { ...ACEPTO, communityConsentAt: new Date() });
    if (planId === undefined) {
      const plan = await createTestPlan(app, await ownerToken(app), {
        name: `Plan equipo 221-04 ${Date.now()}`,
      });
      planId = plan.id;
    }
    await app.db.insert(schema.subscriptions).values(
      tenantValues(ENC_CTX, {
        userId: id,
        planId,
        branchId,
        status: "active" as const,
        startDate: addDays(today, -10),
        endDate: addDays(today, 10),
        pricePaid: 0,
        currency: "ARS" as const,
        priceTypeApplied: "regular" as const,
      }),
    );
    const token = await getAuthToken(app, email, "Test1234!");
    return { id, token, nombre, apellido, branchId };
  }

  /** Una fila del libro con `createdAt` explícito. */
  async function fila(
    userId: number,
    input: {
      sourceType?: SourceType;
      amount: number;
      referenceType?: string | null;
      /** Sin esto, un número de la secuencia. */
      referenceId?: number;
      description?: string;
      createdAt: Date;
      tenantId?: number;
    },
  ): Promise<void> {
    refSeq += 1;
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(
        { tenantId: input.tenantId ?? ENC_CTX.tenantId },
        {
          userId,
          sourceType: input.sourceType ?? "attendance",
          amount: input.amount,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? refSeq,
          description: input.description ?? null,
          createdAt: input.createdAt,
        },
      ),
    );
  }

  /** Mediodía del día `offset` de la semana, en la zona de esa semana. */
  function en(window: OlimpoWeekWindow, offset: number, zone = tz): Date {
    return buildClassDateTime(addDays(window.monday, offset), "12:00", zone);
  }

  /** Suma `amount` de asistencia en el día `offset` de la semana (esta, por defecto). */
  async function suma(
    p: Persona,
    amount: number,
    offset = 2,
    window: OlimpoWeekWindow = esta,
  ): Promise<void> {
    await fila(p.id, { amount, createdAt: en(window, offset) });
  }

  /** Suma `amount` de asistencia el día `dia` (YYYY-MM-DD) a mediodía de la zona (D-29). */
  async function sumaEn(
    p: Persona,
    amount: number,
    dia: string,
    zone = tz,
  ): Promise<void> {
    await fila(p.id, {
      amount,
      createdAt: buildClassDateTime(dia, "12:00", zone),
    });
  }

  // ── Pedidos ────────────────────────────────────────────────────────────────

  function pedir(
    token: string | undefined,
    query: Record<string, string> = {},
  ) {
    return app.inject({
      method: "GET",
      url: URL_OLIMPO,
      query,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      remoteAddress: nextIp(),
    });
  }

  /** Pide, exige 200 y 0 claves prohibidas, y devuelve el cuerpo tipado y su texto. */
  async function ver(
    p: Persona | { token: string },
    query: Record<string, string> = {},
  ): Promise<{ body: OlimpoResponse; raw: string }> {
    const res = await pedir(p.token, query);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as OlimpoResponse;
    assertNoForbiddenKeys(body);
    return { body, raw: res.body };
  }

  function pedirDesglose(
    token: string | undefined,
    query: Record<string, string>,
  ) {
    return app.inject({
      method: "GET",
      url: URL_DESGLOSE,
      query,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      remoteAddress: nextIp(),
    });
  }

  /** La clave de la fila de `quien` en una lista ya pedida. */
  function refDe(body: OlimpoResponse, quien: Persona): string {
    const row = (body.board?.rows ?? []).find(
      (r) => r.firstName === quien.nombre,
    );
    expect(row, `${quien.nombre} no está en la lista`).toBeDefined();
    return row?.ref ?? "";
  }

  /** Pide el desglose de la fila de `quien`, exige 200 y 0 claves prohibidas. */
  async function desglose(
    quienMira: Persona,
    quien: Persona,
    query: { tabla: string; sede: string; periodo: string },
  ): Promise<{ body: OlimpoBreakdownView; raw: string; filaAura: number }> {
    const lista = (await ver(quienMira, query)).body;
    const filaAura =
      lista.board?.rows.find((r) => r.firstName === quien.nombre)?.aura ?? NaN;
    const res = await pedirDesglose(quienMira.token, {
      ...query,
      ref: refDe(lista, quien),
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as OlimpoBreakdownView;
    assertNoForbiddenKeys(body);
    return { body, raw: res.body, filaAura };
  }

  /** Una entrega de Aura del gimnasio: la fila de `aura_grants` y su alta en el libro. */
  async function entregaDelGimnasio(
    p: Persona,
    amount: number,
    reason: string,
    createdAt: Date,
  ): Promise<number> {
    refSeq += 1;
    const [grant] = await app.db
      .insert(schema.auraGrants)
      .values(
        tenantValues(ENC_CTX, {
          batchKey: `00000000-0000-4000-8000-${String(refSeq).padStart(12, "0")}`,
          userId: p.id,
          amount,
          reason,
        }),
      )
      .$returningId();
    await fila(p.id, {
      sourceType: "manual_adjustment",
      amount,
      referenceType: GRANT_REFERENCE.grant,
      referenceId: grant.id,
      description: `El Templo te dio Aura · ${reason}`,
      createdAt,
    });
    return grant.id;
  }

  function nombres(body: OlimpoResponse): string[] {
    return (body.board?.rows ?? []).map((r) => r.firstName);
  }

  function esVacia(body: OlimpoResponse, reason: string): void {
    expect(body.access).toEqual({ canSee: false, reason });
    expect(body.tables).toEqual([]);
    expect(body.scopes).toEqual([]);
    expect(body.periods).toEqual([]);
    expect(body.selected).toBeNull();
    expect(body.board).toBeNull();
  }

  async function nombreDeSede(branchId: number): Promise<string> {
    const [row] = await app.db
      .select({ name: schema.branches.name })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ENC_CTX),
          eq(schema.branches.id, branchId),
        ),
      );
    return row.name;
  }

  // ── Ciclo de vida ──────────────────────────────────────────────────────────

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchAr = branch.id;
    tz = branch.timezone;
    today = localToday(tz);
    const now = new Date();
    esta = olimpoWeekWindow(tz, now, "esta");
    pasada = olimpoWeekWindow(tz, now, "pasada");
    estaEs = olimpoWeekWindow("Europe/Madrid", now, "esta");
    await limpiarCorte();
    const [ar2] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede AR2 221-04",
        code: "T22104-AR2",
        country: "AR",
        timezone: tz,
      })
      .$returningId();
    branchAr2 = ar2.id;
    const [es] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede ES 221-04",
        code: "T22104-ES",
        country: "ES",
        timezone: "Europe/Madrid",
      })
      .$returningId();
    branchEs = es.id;
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    planId = undefined;
    planMultiId = undefined;
    nombreSeq = 0;
  });

  afterEach(async () => {
    await limpiarCorte();
  });

  afterAll(async () => {
    await limpiarCorte();
    await cleanAllTestData(app);
    if (secondTenantUsed) {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
      await limpiarSegundoGimnasio(app);
    }
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchAr2));
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchEs));
    await app.close();
  });

  // ── Acceso (D-17, reciprocidad) ────────────────────────────────────────────

  describe("acceso", () => {
    it("un alumno visible con plan vigente ve el Olimpo", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(otro, 10);

      const { body } = await ver(yo);

      expect(body.access).toEqual({ canSee: true, reason: "ok" });
      expect(nombres(body)).toEqual([otro.nombre]);
    });

    const SIN_VER: Array<{
      titulo: string;
      reason: string;
      perfil?: Perfil;
      plan?: boolean;
      menor?: boolean;
    }> = [
      {
        titulo: "oculto (Olimpo apagado)",
        reason: "oculto",
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      },
      {
        titulo: "menor de 18",
        reason: "menor",
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
        },
        menor: true,
      },
      { titulo: "sin plan vigente", reason: "sin_plan", plan: false },
    ];

    it.each(SIN_VER)(
      "$titulo: recibe el motivo y ningún nombre, ni tablas, ni sedes, ni períodos",
      async ({ reason, perfil, plan, menor }) => {
        const otros = [await alumno(), await alumno(), await alumno()];
        for (const o of otros) await suma(o, 50);
        const yo = await alumno({
          ...(perfil ? { perfil } : {}),
          ...(plan === undefined ? {} : { plan }),
          ...(menor ? { nacimiento: yearsAgo(today, 16) } : {}),
        });
        await suma(yo, 99);

        const { body, raw } = await ver(yo);

        esVacia(body, reason);
        for (const o of otros) {
          expect(raw).not.toContain(o.nombre);
          expect(raw).not.toContain(o.apellido);
        }
        // Con la tabla pedida: lo mismo, el corte va antes que cualquier lectura.
        const { body: pedida } = await ver(yo, { tabla: "recibida" });
        esVacia(pedida, reason);
      },
    );

    it("el equipo ve el Olimpo, no figura y no tiene puesto propio (DP-20)", async () => {
      const visible = await alumno();
      await suma(visible, 10);
      const profe = await equipo();
      await suma(profe, 500);

      const { body } = await ver(profe);

      expect(body.access).toEqual({ canSee: true, reason: "ok" });
      expect(nombres(body)).toEqual([visible.nombre]);
      expect(body.board?.me).toBeNull();
      expect(body.board?.rows.every((r) => !r.isMe)).toBe(true);
    });

    it("sin token responde 401", async () => {
      const res = await pedir(undefined);
      expect(res.statusCode).toBe(401);
    });
  });

  // ── Selección y sedes (COM-01, COM-02, D-12, DP-22) ────────────────────────

  describe("sedes y selección", () => {
    it("sin parámetros: la primera tabla, su sede y esta semana, con las tablas (y su período) y los períodos de la tabla", async () => {
      const yo = await alumno();

      const { body } = await ver(yo);

      expect(body.selected).toEqual({
        table: "semana",
        scope: String(branchAr),
        period: "esta",
      });
      expect(body.tables).toEqual(
        OLIMPO_TABLES.map(
          ({ key, measure, measureName, name, blurb, rule, period }) => ({
            key,
            measure,
            measureName,
            name,
            blurb,
            rule,
            period,
          }),
        ),
      );
      expect(body.periods).toEqual([
        { key: "esta", start: esta.monday, end: addDays(esta.monday, 6) },
        {
          key: "pasada",
          start: pasada.monday,
          end: addDays(pasada.monday, 6),
        },
      ]);
    });

    it("plan de una sede: solo la suya y 'Todas las sedes'", async () => {
      const yo = await alumno();

      const { body } = await ver(yo);

      expect(body.scopes).toEqual([
        {
          key: String(branchAr),
          name: await nombreDeSede(branchAr),
          mine: true,
        },
        { key: "todas", name: "Todas las sedes", mine: false },
      ]);
    });

    it("plan de todas las sedes: 'Todas las sedes', la suya y las demás del país por orden alfabético, sin la de España", async () => {
      const yo = await alumno({ multi: true });

      const { body } = await ver(yo);

      const delPais = await app.db
        .select({ id: schema.branches.id, name: schema.branches.name })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ENC_CTX),
            eq(schema.branches.country, "AR"),
            eq(schema.branches.isActive, true),
            eq(schema.branches.isVirtual, false),
          ),
        );
      const otras = delPais
        .filter((b) => b.id !== branchAr)
        .sort((a, b) => a.name.localeCompare(b.name, "es"));
      expect(otras.map((b) => b.id)).toContain(branchAr2);
      expect(body.scopes).toEqual([
        { key: "todas", name: "Todas las sedes", mine: false },
        {
          key: String(branchAr),
          name: await nombreDeSede(branchAr),
          mine: true,
        },
        ...otras.map((b) => ({ key: String(b.id), name: b.name, mine: false })),
      ]);
      expect(body.scopes.map((s) => s.key)).not.toContain(String(branchEs));
      expect(body.selected?.scope).toBe(String(branchAr));
    });

    it("plan de una sede que pide otra sede de su país: 403; la general sí puede", async () => {
      const yo = await alumno();

      const otra = await pedir(yo.token, { sede: String(branchAr2) });
      expect(otra.statusCode).toBe(403);
      expect(otra.body).not.toContain("Sede AR2 221-04");

      const deEspana = await pedir(yo.token, { sede: String(branchEs) });
      expect(deEspana.statusCode).toBe(403);

      const { body } = await ver(yo, { sede: "todas" });
      expect(body.selected?.scope).toBe("todas");
    });

    it("plan de todas las sedes que pide otra sede de su país: 200 y 'otra_sede' con el nombre de SU sede; pedir la de España da 403", async () => {
      const yo = await alumno({ multi: true });
      const deLaOtra = await alumno({ branchId: branchAr2 });
      await suma(yo, 80);
      await suma(deLaOtra, 20);

      const { body } = await ver(yo, { sede: String(branchAr2) });

      expect(body.selected?.scope).toBe(String(branchAr2));
      expect(nombres(body)).toEqual([deLaOtra.nombre]);
      expect(body.board?.rows.some((r) => r.isMe)).toBe(false);
      expect(body.board?.me).toEqual({
        kind: "otra_sede",
        rank: null,
        aura: 0,
        tiedWith: 0,
        above: null,
        branchName: await nombreDeSede(branchAr),
        ref: null,
      });

      const deEspana = await pedir(yo.token, { sede: String(branchEs) });
      expect(deEspana.statusCode).toBe(403);
    });

    it("una tabla inventada da 400 y una sede que no es 'todas' ni un id también", async () => {
      const yo = await alumno();
      expect((await pedir(yo.token, { tabla: "inventada" })).statusCode).toBe(
        400,
      );
      expect((await pedir(yo.token, { sede: "abc" })).statusCode).toBe(400);
      expect((await pedir(yo.token, { periodo: "futuro" })).statusCode).toBe(
        400,
      );
      expect((await pedir(yo.token, { tabla: "mes" })).statusCode).toBe(200);
    });

    it("el parámetro viejo de la semana ya no existe: se ignora y no cambia el período", async () => {
      const yo = await alumno();
      const viejo = ["sema", "na"].join("");
      const { body } = await ver(yo, { [viejo]: "pasada" });
      expect(body.selected?.period).toBe("esta");
    });

    it("'todas' suma a los alumnos de dos sedes y la sede concreta solo a los suyos", async () => {
      const yo = await alumno();
      const deLaMia = await alumno();
      const deLaOtra = await alumno({ branchId: branchAr2 });
      await suma(deLaMia, 30);
      await suma(deLaOtra, 40);

      const propia = await ver(yo);
      expect(nombres(propia.body)).toEqual([deLaMia.nombre]);

      const general = await ver(yo, { sede: "todas" });
      expect(nombres(general.body)).toEqual([deLaOtra.nombre, deLaMia.nombre]);
    });
  });

  // ── Lista (COM-05, D-04, D-06, D-07, D-11, D-14, D-14b, D-15, D-16) ───────

  describe("la lista", () => {
    it("Auras 30, 30 y 25: puestos 1, 1 y 3, con la marca de empate y orden de llegada; cada uno ve solo su fila propia", async () => {
      const a = await alumno();
      const b = await alumno();
      const c = await alumno();
      await suma(a, 30, 0);
      await suma(b, 30, 1);
      await suma(c, 25, 2);

      const comoC = (await ver(c)).body;
      expect(comoC.board?.rows.map((r) => r.firstName)).toEqual([
        a.nombre,
        b.nombre,
        c.nombre,
      ]);
      expect(comoC.board?.rows.map((r) => r.rank)).toEqual([1, 1, 3]);
      expect(comoC.board?.rows.map((r) => r.aura)).toEqual([30, 30, 25]);
      expect(comoC.board?.rows.map((r) => r.shared)).toEqual([
        true,
        true,
        false,
      ]);
      expect(comoC.board?.rows.map((r) => r.repeat)).toEqual([
        false,
        true,
        false,
      ]);
      expect(comoC.board?.rows.map((r) => r.isMe)).toEqual([
        false,
        false,
        true,
      ]);
      expect(comoC.board?.cut).toBeNull();
      expect(comoC.board?.me).toEqual({
        kind: "puesto",
        rank: 3,
        aura: 25,
        tiedWith: 0,
        above: { rank: 1, aura: 30 },
        branchName: null,
        ref: expect.any(String),
      });

      const comoA = (await ver(a)).body;
      expect(comoA.board?.rows.map((r) => r.isMe)).toEqual([
        true,
        false,
        false,
      ]);
      expect(comoA.board?.me).toEqual({
        kind: "puesto",
        rank: 1,
        aura: 30,
        tiedWith: 1,
        above: null,
        branchName: null,
        ref: expect.any(String),
      });
    });

    it("oculto, menor, 'No acepto', sin consentimiento vigente, sin plan, del equipo y de España con 999 de Aura: ninguno figura", async () => {
      const visibleAlto = await alumno();
      const yo = await alumno();
      await suma(visibleAlto, 40);
      await suma(yo, 10);

      const oculto = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      });
      const menor = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
        },
        nacimiento: yearsAgo(today, 16),
      });
      const noAcepto = await alumno({
        perfil: {
          communityGeneral: false,
          communityConsent: "no_acepto",
          communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
          communityConsentAt: new Date(),
        },
      });
      const sinConsentimiento = await alumno({ perfil: null });
      const sinPlan = await alumno({ plan: false });
      const profe = await equipo();
      const deEspana = await alumno({ branchId: branchEs });

      // Quien no respondió queda afuera recién con la fecha de corte cumplida.
      await ponerCorte(today);

      const motivos: Array<[string, Persona]> = [
        ["oculto", oculto],
        ["menor", menor],
        ["no acepto", noAcepto],
        ["sin consentimiento vigente", sinConsentimiento],
        ["sin plan", sinPlan],
        ["equipo", profe],
        ["otro país", deEspana],
      ];
      for (const [, p] of motivos) {
        await fila(p.id, {
          amount: 999,
          createdAt:
            p === deEspana ? en(estaEs, 2, "Europe/Madrid") : en(esta, 2),
        });
      }

      for (const query of CON_Y_SIN_SEDE) {
        const { body, raw } = await ver(yo, query);
        for (const [motivo, p] of motivos) {
          expect(raw, `${motivo} figura en la respuesta`).not.toContain(
            p.nombre,
          );
          expect(raw, `${motivo}: apellido`).not.toContain(p.apellido);
        }
        expect(nombres(body)).toEqual([visibleAlto.nombre, yo.nombre]);
        expect(body.board?.rows.map((r) => r.rank)).toEqual([1, 2]);
        expect(body.board?.rows.map((r) => r.aura)).toEqual([40, 10]);
        expect(body.board?.me?.rank).toBe(2);
      }
    });

    it("cruce de países (1): quien mira desde Argentina no ve a uno de España con 'Acepto' y 999 de Aura", async () => {
      const yo = await alumno();
      const otro = await alumno();
      const espanol = await alumno({ branchId: branchEs });
      await suma(yo, 10);
      await suma(otro, 20);
      await fila(espanol.id, {
        amount: 999,
        createdAt: en(estaEs, 2, "Europe/Madrid"),
      });

      for (const query of CON_Y_SIN_SEDE) {
        const { body, raw } = await ver(yo, query);
        expect(raw).not.toContain(espanol.nombre);
        expect(nombres(body)).toEqual([otro.nombre, yo.nombre]);
        expect(body.board?.rows.map((r) => r.rank)).toEqual([1, 2]);
        expect(body.scopes.map((s) => s.key)).not.toContain(String(branchEs));
      }
      expect(
        (await pedir(yo.token, { sede: String(branchEs) })).statusCode,
      ).toBe(403);
    });

    it("cruce de países (2): quien mira desde España ve a otro de España y no al de Argentina con más Aura; sus sedes son solo las de España", async () => {
      const yo = await alumno({ branchId: branchEs });
      const otroEs = await alumno({ branchId: branchEs });
      const argentino = await alumno({ branchId: branchAr });
      await fila(yo.id, {
        amount: 10,
        createdAt: en(estaEs, 2, "Europe/Madrid"),
      });
      await fila(otroEs.id, {
        amount: 20,
        createdAt: en(estaEs, 2, "Europe/Madrid"),
      });
      await fila(argentino.id, { amount: 999, createdAt: en(esta, 2) });

      for (const query of CON_Y_SIN_SEDE) {
        const { body, raw } = await ver(yo, query);
        expect(raw).not.toContain(argentino.nombre);
        expect(nombres(body)).toEqual([otroEs.nombre, yo.nombre]);
        expect(body.board?.rows.map((r) => r.rank)).toEqual([1, 2]);
        expect(body.scopes).toEqual([
          {
            key: String(branchEs),
            name: "Sede ES 221-04",
            mine: true,
          },
          { key: "todas", name: "Todas las sedes", mine: false },
        ]);
      }
      expect(
        (await pedir(yo.token, { sede: String(branchAr) })).statusCode,
      ).toBe(403);
    });

    it("cruce de países (3): un alumno de España sin respuesta al pop-up no ve el Olimpo (oculto por defecto)", async () => {
      const otro = await alumno({ branchId: branchEs });
      await fila(otro.id, {
        amount: 10,
        createdAt: en(estaEs, 2, "Europe/Madrid"),
      });
      const yo = await alumno({ branchId: branchEs, perfil: null });

      const { body, raw } = await ver(yo);

      esVacia(body, "oculto");
      expect(raw).not.toContain(otro.nombre);
    });

    it("quien mira no sumó nada: 'sin_aura' y la lista de los demás es la misma que ve otro alumno; una reversa suelta tampoco lo hace figurar", async () => {
      const a = await alumno();
      const b = await alumno();
      const otroVisible = await alumno();
      const sinNada = await alumno();
      const soloReversa = await alumno();
      await suma(a, 30, 0);
      await suma(b, 20, 1);
      await suma(otroVisible, 10, 2);
      await fila(soloReversa.id, {
        sourceType: "manual_adjustment",
        amount: -5,
        referenceType: ATTENDANCE_REVERSAL_REFERENCE,
        createdAt: en(esta, 2),
      });

      const comoSinNada = (await ver(sinNada)).body;
      const comoOtro = (await ver(otroVisible)).body;
      const comoReversa = (await ver(soloReversa)).body;

      const sinMarca = (body: OlimpoResponse) =>
        (body.board?.rows ?? []).map(({ isMe: _isMe, ...resto }) => resto);
      expect(nombres(comoSinNada)).toEqual([
        a.nombre,
        b.nombre,
        otroVisible.nombre,
      ]);
      expect(sinMarca(comoSinNada)).toEqual(sinMarca(comoOtro));
      expect(sinMarca(comoReversa)).toEqual(sinMarca(comoOtro));
      expect(comoSinNada.board?.rows.some((r) => r.isMe)).toBe(false);
      for (const body of [comoSinNada, comoReversa]) {
        expect(body.board?.me).toEqual({
          kind: "sin_aura",
          rank: null,
          aura: 0,
          tiedWith: 0,
          above: null,
          branchName: null,
          ref: null,
        });
      }
    });

    it("doce visibles, tres empatados en el corte: 10 filas, la línea del corte, y el puesto real de quien quedó afuera", async () => {
      const valores = [100, 90, 80, 70, 60, 50, 40, 30, 20, 20, 20, 5];
      const gente: Persona[] = [];
      for (const valor of valores) {
        const p = await alumno();
        // Los tres de 20 llegan en días distintos: el tercero queda afuera.
        const offset = valor === 20 ? 2 + (gente.length - 8) : 1;
        await suma(p, valor, Math.min(offset, 6));
        gente.push(p);
      }
      const sinAura = await alumno();
      const tercerEmpatado = gente[10];
      const ultimo = gente[11];

      const comoSinAura = (await ver(sinAura)).body;
      expect(comoSinAura.board?.rows).toHaveLength(10);
      expect(comoSinAura.board?.cut).toEqual({ more: 1, aura: 20 });
      expect(comoSinAura.board?.rows.map((r) => r.rank)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 9,
      ]);
      expect(nombres(comoSinAura).slice(8)).toEqual([
        gente[8].nombre,
        gente[9].nombre,
      ]);
      expect(nombres(comoSinAura)).not.toContain(tercerEmpatado.nombre);
      expect(comoSinAura.board?.me?.kind).toBe("sin_aura");

      const comoTercero = (await ver(tercerEmpatado)).body;
      expect(comoTercero.board?.rows).toHaveLength(10);
      expect(comoTercero.board?.rows.some((r) => r.isMe)).toBe(false);
      expect(comoTercero.board?.me).toEqual({
        kind: "puesto",
        rank: 9,
        aura: 20,
        tiedWith: 2,
        // Fuera de los 10: el puesto de arriba es el 8.º (30 de Aura); viaja
        // solo el número, nunca quién es.
        above: { rank: 8, aura: 30 },
        branchName: null,
        ref: expect.any(String),
      });

      const comoUltimo = (await ver(ultimo)).body;
      expect(comoUltimo.board?.rows.some((r) => r.isMe)).toBe(false);
      expect(comoUltimo.board?.me).toEqual({
        kind: "puesto",
        rank: 12,
        aura: 5,
        tiedWith: 0,
        above: { rank: 9, aura: 20 },
        branchName: null,
        ref: expect.any(String),
      });
    });

    it("tabla 'recibida': quien solo asistió no figura; quien recibió un regalo sí, y el punto de quien regaló o un regalo anulado no cuentan", async () => {
      const asistio = await alumno();
      const recibio = await alumno();
      const quienRegalo = await alumno();
      const anulado = await alumno();
      await suma(asistio, 30);
      await fila(recibio.id, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: en(esta, 2),
      });
      await fila(quienRegalo.id, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: en(esta, 2),
      });
      await fila(anulado.id, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: en(esta, 2),
      });
      await fila(anulado.id, {
        sourceType: "social",
        amount: -2,
        referenceType: GIFT_REFERENCE.void,
        createdAt: en(esta, 3),
      });

      const recibida = (await ver(asistio, { tabla: "recibida" })).body;
      expect(recibida.selected?.table).toBe("recibida");
      expect(nombres(recibida)).toEqual([recibio.nombre]);
      expect(recibida.board?.rows[0].aura).toBe(2);
      expect(recibida.board?.me?.kind).toBe("sin_aura");

      const semana = (await ver(asistio, { tabla: "semana" })).body;
      expect(nombres(semana)).toEqual([
        asistio.nombre,
        recibio.nombre,
        quienRegalo.nombre,
      ]);
    });

    it("semana pasada: figura quien sumó la semana anterior y no quien sumó solo esta; el primer y el último día de cada semana llegan en la respuesta", async () => {
      const soloPasada = await alumno();
      const soloEsta = await alumno();
      const ambas = await alumno();
      const ocultoHoy = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      });
      const yo = await alumno();
      await suma(soloPasada, 10, 2, pasada);
      await suma(soloEsta, 20, 2, esta);
      await suma(ambas, 5, 3, pasada);
      await suma(ambas, 7, 3, esta);
      await suma(ocultoHoy, 50, 1, pasada);

      const anterior = (await ver(yo, { periodo: "pasada" })).body;
      expect(anterior.selected?.period).toBe("pasada");
      expect(nombres(anterior)).toEqual([soloPasada.nombre, ambas.nombre]);
      expect(anterior.board?.rows.map((r) => r.aura)).toEqual([10, 5]);
      expect(anterior.periods).toEqual([
        { key: "esta", start: esta.monday, end: addDays(esta.monday, 6) },
        {
          key: "pasada",
          start: pasada.monday,
          end: addDays(pasada.monday, 6),
        },
      ]);

      const actual = (await ver(yo, { periodo: "esta" })).body;
      expect(nombres(actual)).toEqual([soloEsta.nombre, ambas.nombre]);
      expect(actual.board?.rows.map((r) => r.aura)).toEqual([20, 7]);
    });
  });

  // ── Tabla mensual (D-29) ───────────────────────────────────────────────────

  describe("tabla mensual (D-29)", () => {
    const MADRID = "Europe/Madrid";
    let mesEsta: OlimpoPeriodWindow;
    let mesPasada: OlimpoPeriodWindow;
    let mesEstaEs: OlimpoPeriodWindow;
    const MES = { tabla: "mes" };
    const MES_Y_SEDE: Array<Record<string, string>> = [
      { tabla: "mes" },
      { tabla: "mes", sede: "todas" },
    ];

    beforeAll(() => {
      const now = new Date();
      mesEsta = olimpoMonthWindow(tz, now, "esta");
      mesPasada = olimpoMonthWindow(tz, now, "pasada");
      mesEstaEs = olimpoMonthWindow(MADRID, now, "esta");
    });

    it("las cuatro tablas y su período: las mensuales eligen el mes y sus fechas; la semanal y la recibida, la semana", async () => {
      const yo = await alumno();

      const mes = (await ver(yo, MES)).body;
      expect(mes.tables.map((t) => [t.key, t.period])).toEqual([
        ["semana", "week"],
        ["mes", "month"],
        ["recibida", "week"],
        ["recibida_mes", "month"],
      ]);
      expect(mes.selected).toEqual({
        table: "mes",
        scope: String(branchAr),
        period: "esta",
      });
      expect(mes.periods).toEqual([
        { key: "esta", start: mesEsta.start, end: mesEsta.end },
        { key: "pasada", start: mesPasada.start, end: mesPasada.end },
      ]);
      expect(mesEsta.start.endsWith("-01")).toBe(true);

      const recibida = (await ver(yo, { tabla: "recibida" })).body;
      expect(recibida.periods).toEqual([
        { key: "esta", start: esta.monday, end: addDays(esta.monday, 6) },
        {
          key: "pasada",
          start: pasada.monday,
          end: addDays(pasada.monday, 6),
        },
      ]);
    });

    it("Aura del mes suma todo el mes: los días 1, 15 y el último suman 18, y la semanal no llega", async () => {
      const yo = await alumno();
      const p = await alumno();
      await sumaEn(p, 5, mesEsta.start);
      await sumaEn(p, 6, addDays(mesEsta.start, 14));
      await sumaEn(p, 7, mesEsta.end);

      const mes = (await ver(yo, MES)).body;
      expect(nombres(mes)).toEqual([p.nombre]);
      expect(mes.board?.rows.map((r) => r.aura)).toEqual([18]);

      const semana = (await ver(yo, { tabla: "semana" })).body;
      for (const r of semana.board?.rows ?? []) {
        expect(r.aura).toBeLessThan(18);
      }
    });

    it("'Este mes' y 'Mes pasado': cada fila cae en su mes y selected.period acompaña", async () => {
      const yo = await alumno();
      const soloPasado = await alumno();
      const soloEste = await alumno();
      await sumaEn(soloPasado, 10, addDays(mesPasada.start, 9));
      await sumaEn(soloEste, 20, mesEsta.start);

      const pasado = (await ver(yo, { ...MES, periodo: "pasada" })).body;
      expect(pasado.selected?.period).toBe("pasada");
      expect(nombres(pasado)).toEqual([soloPasado.nombre]);

      const actual = (await ver(yo, { ...MES, periodo: "esta" })).body;
      expect(actual.selected?.period).toBe("esta");
      expect(nombres(actual)).toEqual([soloEste.nombre]);
    });

    it("el mes empieza a la medianoche de la sede de quien mira, en Buenos Aires y en España", async () => {
      const yo = await alumno();
      const justo = await alumno();
      const antes = await alumno();
      await fila(justo.id, { amount: 10, createdAt: mesEsta.from });
      await fila(antes.id, {
        amount: 20,
        createdAt: new Date(mesEsta.from.getTime() - 1000),
      });

      const actual = (await ver(yo, MES)).body;
      expect(nombres(actual)).toEqual([justo.nombre]);
      const pasado = (await ver(yo, { ...MES, periodo: "pasada" })).body;
      expect(nombres(pasado)).toEqual([antes.nombre]);

      const yoEs = await alumno({ branchId: branchEs });
      const justoEs = await alumno({ branchId: branchEs });
      const antesEs = await alumno({ branchId: branchEs });
      await fila(justoEs.id, { amount: 10, createdAt: mesEstaEs.from });
      await fila(antesEs.id, {
        amount: 20,
        createdAt: new Date(mesEstaEs.from.getTime() - 1000),
      });

      const actualEs = (await ver(yoEs, MES)).body;
      expect(nombres(actualEs)).toEqual([justoEs.nombre]);
      expect(actualEs.periods[0]).toEqual({
        key: "esta",
        start: mesEstaEs.start,
        end: mesEstaEs.end,
      });
      const pasadoEs = (await ver(yoEs, { ...MES, periodo: "pasada" })).body;
      expect(nombres(pasadoEs)).toEqual([antesEs.nombre]);
    });

    it.each([
      {
        titulo: "oculto (Olimpo apagado)",
        reason: "oculto",
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        } as Perfil,
      },
      {
        titulo: "menor de 18",
        reason: "menor",
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
        } as Perfil,
        menor: true,
      },
      { titulo: "sin plan vigente", reason: "sin_plan", plan: false },
    ])(
      "con la tabla del mes, $titulo recibe el motivo y ningún nombre, ni tablas, ni sedes, ni períodos",
      async ({ reason, perfil, plan, menor }) => {
        const otros = [await alumno(), await alumno()];
        for (const o of otros) await sumaEn(o, 50, mesEsta.start);
        const yo = await alumno({
          ...(perfil ? { perfil } : {}),
          ...(plan === undefined ? {} : { plan }),
          ...(menor ? { nacimiento: yearsAgo(today, 16) } : {}),
        });
        await sumaEn(yo, 99, mesEsta.start);

        for (const query of [MES, { ...MES, periodo: "pasada" }]) {
          const { body, raw } = await ver(yo, query);
          esVacia(body, reason);
          for (const o of otros) {
            expect(raw).not.toContain(o.nombre);
            expect(raw).not.toContain(o.apellido);
          }
        }
      },
    );

    it("oculto, menor, 'No acepto', sin consentimiento vigente, sin plan, del equipo y de España con 999 de Aura: ninguno figura en la tabla del mes", async () => {
      const visibleAlto = await alumno();
      const yo = await alumno();
      await sumaEn(visibleAlto, 40, mesEsta.start);
      await sumaEn(yo, 10, addDays(mesEsta.start, 1));

      const oculto = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      });
      const menor = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
        },
        nacimiento: yearsAgo(today, 16),
      });
      const noAcepto = await alumno({
        perfil: {
          communityGeneral: false,
          communityConsent: "no_acepto",
          communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
          communityConsentAt: new Date(),
        },
      });
      const sinConsentimiento = await alumno({ perfil: null });
      const sinPlan = await alumno({ plan: false });
      const profe = await equipo();
      const deEspana = await alumno({ branchId: branchEs });
      await ponerCorte(today);

      const motivos: Array<[string, Persona]> = [
        ["oculto", oculto],
        ["menor", menor],
        ["no acepto", noAcepto],
        ["sin consentimiento vigente", sinConsentimiento],
        ["sin plan", sinPlan],
        ["equipo", profe],
        ["otro país", deEspana],
      ];
      for (const [, p] of motivos) {
        await fila(p.id, {
          amount: 999,
          createdAt:
            p === deEspana
              ? buildClassDateTime(addDays(mesEstaEs.start, 1), "12:00", MADRID)
              : buildClassDateTime(addDays(mesEsta.start, 1), "12:00", tz),
        });
      }

      for (const query of MES_Y_SEDE) {
        const { body, raw } = await ver(yo, query);
        for (const [motivo, p] of motivos) {
          expect(raw, `${motivo} figura en la respuesta`).not.toContain(
            p.nombre,
          );
          expect(raw, `${motivo}: apellido`).not.toContain(p.apellido);
        }
        expect(nombres(body)).toEqual([visibleAlto.nombre, yo.nombre]);
        expect(body.board?.rows.map((r) => r.rank)).toEqual([1, 2]);
        expect(body.board?.rows.map((r) => r.aura)).toEqual([40, 10]);
        expect(body.board?.me?.rank).toBe(2);
      }
    });

    it("cruce de países con la tabla del mes, en los dos sentidos", async () => {
      // Argentina mira: no ve al de España ni su sede.
      const yo = await alumno();
      const otro = await alumno();
      const espanol = await alumno({ branchId: branchEs });
      await sumaEn(yo, 10, mesEsta.start);
      await sumaEn(otro, 20, mesEsta.start);
      await sumaEn(espanol, 999, mesEstaEs.start, MADRID);

      for (const query of MES_Y_SEDE) {
        const { body, raw } = await ver(yo, query);
        expect(raw).not.toContain(espanol.nombre);
        expect(nombres(body)).toEqual([otro.nombre, yo.nombre]);
        expect(body.scopes.map((s) => s.key)).not.toContain(String(branchEs));
      }
      expect(
        (await pedir(yo.token, { ...MES, sede: String(branchEs) })).statusCode,
      ).toBe(403);

      // España mira: ve a los de España (también al de 999) y no a los de Argentina.
      const yoEs = await alumno({ branchId: branchEs });
      const otroEs = await alumno({ branchId: branchEs });
      await sumaEn(yoEs, 10, mesEstaEs.start, MADRID);
      await sumaEn(otroEs, 20, mesEstaEs.start, MADRID);
      for (const query of MES_Y_SEDE) {
        const { body, raw } = await ver(yoEs, query);
        for (const p of [yo, otro]) {
          expect(raw).not.toContain(p.nombre);
        }
        expect(nombres(body)).toEqual([
          espanol.nombre,
          otroEs.nombre,
          yoEs.nombre,
        ]);
        expect(body.scopes.map((s) => s.key)).not.toContain(String(branchAr));
      }
      expect(
        (await pedir(yoEs.token, { ...MES, sede: String(branchAr) }))
          .statusCode,
      ).toBe(403);
    });

    it("quien se ocultó hoy no figura en 'Mes pasado' aunque haya sumado ese mes (DP-7)", async () => {
      const yo = await alumno();
      const visible = await alumno();
      const ocultoHoy = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      });
      await sumaEn(visible, 10, addDays(mesPasada.start, 3));
      await sumaEn(ocultoHoy, 500, addDays(mesPasada.start, 3));

      const { body, raw } = await ver(yo, { ...MES, periodo: "pasada" });
      expect(nombres(body)).toEqual([visible.nombre]);
      expect(raw).not.toContain(ocultoHoy.nombre);
    });

    it("un alumno de otro gimnasio no figura en la tabla del mes", async () => {
      const yo = await alumno();
      const delTemplo = await alumno();
      await sumaEn(delTemplo, 10, mesEsta.start);

      const gym2 = await seedSecondTenant(app);
      secondTenantUsed = true;
      const ctx2 = { tenantId: TENANT_DOS };
      const socio = gym2.socios[0];
      await app.db.insert(schema.subscriptions).values(
        tenantValues(ctx2, {
          userId: socio.id,
          planId: gym2.planId,
          branchId: gym2.branchId,
          status: "active" as const,
          startDate: addDays(today, -10),
          endDate: addDays(today, 10),
          pricePaid: 15000,
          currency: "ARS" as const,
          priceTypeApplied: "regular" as const,
        }),
      );
      await app.db
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx2, { userId: socio.id, ...ACEPTO }));
      const [socioRow] = await app.db
        .select({ firstName: schema.users.firstName })
        .from(schema.users)
        .where(
          and(tenantWhere(schema.users, ctx2), eq(schema.users.id, socio.id)),
        );
      await fila(socio.id, {
        amount: 999,
        createdAt: buildClassDateTime(mesEsta.start, "12:00", tz),
        tenantId: TENANT_DOS,
      });
      expect(socioRow.firstName).toBeTruthy();

      for (const query of MES_Y_SEDE) {
        const { body, raw } = await ver(yo, query);
        expect(raw).not.toContain(socioRow.firstName as string);
        expect(nombres(body)).toEqual([delTemplo.nombre]);
      }
    });
  });

  // ── Recibida · mes y las cuatro tablas (sketch 051) ────────────────────────

  describe("las cuatro tablas (sketch 051)", () => {
    const RECIBIDA_MES = { tabla: "recibida_mes" };

    /** Un regalo recibido el día `dia` (YYYY-MM-DD) a mediodía de la zona. */
    async function regalo(p: Persona, amount: number, dia: string) {
      await fila(p.id, {
        sourceType: "social",
        amount,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: buildClassDateTime(dia, "12:00", tz),
      });
    }

    it("recibida_mes responde 200 con los períodos del mes (día 1 y último día) y selected.table", async () => {
      const yo = await alumno();
      const mesEsta = olimpoMonthWindow(tz, new Date(), "esta");
      const mesPasada = olimpoMonthWindow(tz, new Date(), "pasada");
      const { body } = await ver(yo, RECIBIDA_MES);
      expect(body.selected).toEqual({
        table: "recibida_mes",
        scope: String(branchAr),
        period: "esta",
      });
      expect(body.periods).toEqual([
        { key: "esta", start: mesEsta.start, end: mesEsta.end },
        { key: "pasada", start: mesPasada.start, end: mesPasada.end },
      ]);
      expect(mesEsta.start.endsWith("-01")).toBe(true);
    });

    it("recibida_mes suma el regalo del mes y no el del mes pasado; periodo=pasada trae el mes anterior", async () => {
      const yo = await alumno();
      const esteMes = await alumno();
      const mesAnterior = await alumno();
      const mesEsta = olimpoMonthWindow(tz, new Date(), "esta");
      const mesPasada = olimpoMonthWindow(tz, new Date(), "pasada");
      await regalo(esteMes, 2, addDays(mesEsta.start, 1));
      await regalo(mesAnterior, 3, addDays(mesPasada.start, 1));
      await suma(yo, 40);

      const actual = (await ver(yo, RECIBIDA_MES)).body;
      expect(nombres(actual)).toEqual([esteMes.nombre]);
      expect(actual.board?.rows[0].aura).toBe(2);

      const pasado = (await ver(yo, { ...RECIBIDA_MES, periodo: "pasada" }))
        .body;
      expect(pasado.selected?.period).toBe("pasada");
      expect(nombres(pasado)).toEqual([mesAnterior.nombre]);
      expect(pasado.board?.rows[0].aura).toBe(3);
    });

    it("cada tabla de la respuesta trae measure y measureName", async () => {
      const yo = await alumno();
      const { body } = await ver(yo, {});
      expect(
        body.tables.map((t) => [t.key, t.measure, t.measureName, t.period]),
      ).toEqual([
        ["semana", "sumada", "Sumada", "week"],
        ["mes", "sumada", "Sumada", "month"],
        ["recibida", "recibida", "Recibida", "week"],
        ["recibida_mes", "recibida", "Recibida", "month"],
      ]);
    });

    it("quien no puede ver el Olimpo no recibe nada con recibida_mes", async () => {
      const otro = await alumno();
      await regalo(otro, 5, olimpoMonthWindow(tz, new Date(), "esta").start);
      const oculto = await alumno({
        perfil: {
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: false,
        },
      });
      for (const query of [
        RECIBIDA_MES,
        { ...RECIBIDA_MES, periodo: "pasada" },
      ]) {
        const { body, raw } = await ver(oculto, query);
        esVacia(body, "oculto");
        expect(raw).not.toContain(otro.nombre);
      }
    });

    it("recibida_mes con una tabla desconocida o sin sesión sigue rechazada", async () => {
      const yo = await alumno();
      expect(
        (await pedir(yo.token, { tabla: "recibida_anio" })).statusCode,
      ).toBe(400);
      expect((await pedir(undefined, RECIBIDA_MES)).statusCode).toBe(401);
    });

    it("COMPATIBILIDAD CON LA APP 1.9.9: periodo=pasada responde en las cuatro tablas y el aviso del lunes sigue siendo /agora?semana=pasada&sedes=todas", async () => {
      // La app 1.9.9 de las tiendas usa periodo=pasada en sus flechas y valida el
      // aviso con una expresión exacta. Si este test falla, NO se cambia el test:
      // se vuelve atrás el cambio (rompería las apps que ya están instaladas).
      const yo = await alumno();
      for (const t of OLIMPO_TABLES) {
        const { body } = await ver(yo, { tabla: t.key, periodo: "pasada" });
        expect(body.selected?.table).toBe(t.key);
        expect(body.selected?.period).toBe("pasada");
        expect(body.periods.map((p) => p.key)).toEqual(["esta", "pasada"]);
      }
      expect(OLIMPO_NOTICE_ROUTE).toBe("/agora?semana=pasada&sedes=todas");
    });
  });

  // ── Forma y aislamiento ────────────────────────────────────────────────────

  // ── Desglose de una fila (2026-12-08) ──────────────────────────────────────

  describe("desglose de una fila", () => {
    const SEMANA = { tabla: "semana", sede: "todas", periodo: "esta" };

    it("la suma de los renglones es el Aura de la fila, agrupada por tipo y con lo del gimnasio por su motivo", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      for (const offset of [0, 1, 2, 3]) await suma(otro, 5, offset);
      await fila(otro.id, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: en(esta, 1),
      });
      await fila(otro.id, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        createdAt: en(esta, 2),
      });
      await fila(otro.id, {
        sourceType: "social",
        amount: 4,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: en(esta, 2),
      });
      const caminata = await entregaDelGimnasio(
        otro,
        10,
        "Caminata sierra de los difuntos",
        en(esta, 3),
      );
      const master = await entregaDelGimnasio(
        otro,
        10,
        "Masterclass de verticales",
        en(esta, 3),
      );
      // Un premio de una sola vez no cuenta en la tabla: tampoco en el desglose.
      await fila(otro.id, {
        sourceType: "profile_photo",
        amount: 50,
        createdAt: en(esta, 3),
      });

      const { body, filaAura } = await desglose(yo, otro, SEMANA);

      expect(body.lines).toEqual([
        { key: "asistencia", label: "Asistencia a clase", aura: 20 },
        { key: "dada", label: "Aura dada", aura: 2 },
        { key: "recibida", label: "Aura recibida", aura: 4 },
        {
          key: `gimnasio:${caminata}`,
          label: "Caminata sierra de los difuntos",
          aura: 10,
        },
        {
          key: `gimnasio:${master}`,
          label: "Masterclass de verticales",
          aura: 10,
        },
      ]);
      expect(body.total).toBe(46);
      expect(filaAura).toBe(46);
      expect(Object.keys(body).sort()).toEqual(["lines", "total"]);
      for (const line of body.lines) {
        expect(Object.keys(line).sort()).toEqual(["aura", "key", "label"]);
      }
    });

    it("cada encuentro va en su renglón con su título (la referencia del libro es la inscripción)", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      const fiesta = await seedEncuentro(app, {
        title: "Fiesta de fin de año",
      });
      const retiro = await seedEncuentro(app, { title: "Retiro de verano" });
      const inscFiesta = await seedInscripcion(app, {
        encuentroId: fiesta.encuentroIds[0],
        userId: otro.id,
        status: "asiste",
      });
      const inscRetiro = await seedInscripcion(app, {
        encuentroId: retiro.encuentroIds[0],
        userId: otro.id,
        status: "asiste",
      });
      await fila(otro.id, {
        sourceType: "encuentro",
        amount: 10,
        referenceType: ENCUENTRO_AURA_REFERENCE.asisto,
        referenceId: inscFiesta,
        createdAt: en(esta, 1),
      });
      await fila(otro.id, {
        sourceType: "encuentro",
        amount: 5,
        referenceType: ENCUENTRO_AURA_REFERENCE.asisto,
        referenceId: inscRetiro,
        createdAt: en(esta, 2),
      });

      const { body, filaAura } = await desglose(yo, otro, SEMANA);

      expect(body.lines).toEqual([
        {
          key: `encuentro:${fiesta.encuentroIds[0]}`,
          label: "Fiesta de fin de año",
          aura: 10,
        },
        {
          key: `encuentro:${retiro.encuentroIds[0]}`,
          label: "Retiro de verano",
          aura: 5,
        },
      ]);
      expect(body.total).toBe(15);
      expect(filaAura).toBe(15);
    });

    it("PRIVACIDAD: de un regalo entre personas no sale quién dio ni el motivo, ni siquiera el texto del libro", async () => {
      const yo = await alumno();
      const recibio = await alumno();
      const quienRegalo = await alumno();
      await suma(yo, 1);
      await fila(recibio.id, {
        sourceType: "social",
        amount: 3,
        referenceType: GIFT_REFERENCE.gift,
        description: `${quienRegalo.nombre} te regalo Aura · MOTIVOSECRETO`,
        createdAt: en(esta, 2),
      });
      await fila(quienRegalo.id, {
        sourceType: "social",
        amount: 1,
        referenceType: GIFT_REFERENCE.giver,
        description: `Por regalar Aura a ${recibio.nombre}`,
        createdAt: en(esta, 2),
      });

      const deQuienRecibio = await desglose(yo, recibio, SEMANA);
      expect(deQuienRecibio.body).toEqual({
        total: 3,
        lines: [{ key: "recibida", label: "Aura recibida", aura: 3 }],
      });
      expect(deQuienRecibio.raw).not.toContain(quienRegalo.nombre);
      expect(deQuienRecibio.raw).not.toContain("MOTIVOSECRETO");

      const deQuienRegalo = await desglose(yo, quienRegalo, SEMANA);
      expect(deQuienRegalo.body).toEqual({
        total: 1,
        lines: [{ key: "dada", label: "Aura dada", aura: 1 }],
      });
      expect(deQuienRegalo.raw).not.toContain(recibio.nombre);
    });

    it("una asistencia anulada y una entrega del gimnasio anulada en la misma semana no dejan renglón", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      await suma(otro, 5, 1);
      await fila(otro.id, {
        sourceType: "manual_adjustment",
        amount: -5,
        referenceType: ATTENDANCE_REVERSAL_REFERENCE,
        createdAt: en(esta, 2),
      });
      const grantId = await entregaDelGimnasio(
        otro,
        10,
        "Caminata",
        en(esta, 2),
      );
      await fila(otro.id, {
        sourceType: "manual_adjustment",
        amount: -10,
        referenceType: GRANT_REFERENCE.void,
        referenceId: grantId,
        createdAt: en(esta, 3),
      });
      await fila(otro.id, {
        sourceType: "stretch",
        amount: 2,
        createdAt: en(esta, 3),
      });

      const { body, filaAura } = await desglose(yo, otro, SEMANA);

      expect(body).toEqual({
        total: 2,
        lines: [{ key: "estiramiento", label: "Estiramiento", aura: 2 }],
      });
      expect(filaAura).toBe(2);
    });

    it("tabla 'recibida': un solo renglón con lo recibido, sin la asistencia ni lo del gimnasio", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      await suma(otro, 30);
      await entregaDelGimnasio(otro, 10, "Caminata", en(esta, 2));
      await fila(otro.id, {
        sourceType: "social",
        amount: 2,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: en(esta, 2),
      });
      await fila(otro.id, {
        sourceType: "social",
        amount: 3,
        referenceType: GIFT_REFERENCE.gift,
        createdAt: en(esta, 3),
      });

      const { body, filaAura } = await desglose(yo, otro, {
        tabla: "recibida",
        sede: "todas",
        periodo: "esta",
      });

      expect(body).toEqual({
        total: 5,
        lines: [{ key: "recibida", label: "Aura recibida", aura: 5 }],
      });
      expect(filaAura).toBe(5);
    });

    it("semana pasada y mes: cada desglose usa la ventana de su tabla y suma lo que dice su fila", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      await suma(yo, 1, 2, pasada);
      await suma(otro, 5, 2, pasada);
      await fila(otro.id, {
        sourceType: "training_completion",
        amount: 3,
        createdAt: en(pasada, 4),
      });
      await suma(otro, 7, 2, esta);

      const vieja = await desglose(yo, otro, {
        tabla: "semana",
        sede: "todas",
        periodo: "pasada",
      });
      expect(vieja.body).toEqual({
        total: 8,
        lines: [
          { key: "asistencia", label: "Asistencia a clase", aura: 5 },
          { key: "entrenamiento", label: "Entrenamiento en la app", aura: 3 },
        ],
      });
      expect(vieja.filaAura).toBe(8);

      const mes = await desglose(yo, otro, {
        tabla: "mes",
        sede: "todas",
        periodo: "esta",
      });
      expect(mes.body.total).toBe(mes.filaAura);
      expect(mes.body.lines.reduce((sum, l) => sum + l.aura, 0)).toBe(
        mes.filaAura,
      );
    });

    it("el desglose propio: la fila de quien mira trae la misma clave en 'me' y con ella pide el suyo; sin Aura no hay clave", async () => {
      const yo = await alumno();
      const sinAura = await alumno();
      await suma(yo, 12);

      const lista = (await ver(yo, SEMANA)).body;
      expect(lista.board?.me?.kind).toBe("puesto");
      expect(lista.board?.me?.ref).toBe(refDe(lista, yo));
      const res = await pedirDesglose(yo.token, {
        ...SEMANA,
        ref: lista.board?.me?.ref ?? "",
      });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toEqual({
        total: 12,
        lines: [{ key: "asistencia", label: "Asistencia a clase", aura: 12 }],
      });

      const otra = (await ver(sinAura, SEMANA)).body;
      expect(otra.board?.me?.kind).toBe("sin_aura");
      expect(otra.board?.me?.ref).toBeNull();
    });

    it("la clave de una fila no sirve en otra tabla ni en otro período, y una inventada tampoco: 404 sin datos", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      await suma(otro, 9);
      await suma(otro, 9, 2, pasada);

      const lista = (await ver(yo, SEMANA)).body;
      const ref = refDe(lista, otro);

      for (const query of [
        { ...SEMANA, tabla: "mes", ref },
        { ...SEMANA, periodo: "pasada", ref },
        { ...SEMANA, ref: REF_INVENTADA },
      ]) {
        const res = await pedirDesglose(yo.token, query);
        expect(res.statusCode, JSON.stringify(query)).toBe(404);
        expect(res.body).not.toContain("lines");
        expect(res.body).not.toContain(otro.nombre);
      }
    });

    it("la clave de un alumno de otra sede no sirve en la lista de mi sede: 404; en 'Todas las sedes' sí", async () => {
      const yo = await alumno();
      const deOtraSede = await alumno({ branchId: branchAr2 });
      await suma(yo, 1);
      await suma(deOtraSede, 9);

      const general = (await ver(yo, SEMANA)).body;
      const ref = refDe(general, deOtraSede);

      const enMiSede = await pedirDesglose(yo.token, {
        ...SEMANA,
        sede: String(branchAr),
        ref,
      });
      expect(enMiSede.statusCode, enMiSede.body).toBe(404);

      const enLaSuya = await pedirDesglose(yo.token, {
        ...SEMANA,
        sede: String(branchAr2),
        ref,
      });
      expect(enLaSuya.statusCode, enLaSuya.body).toBe(403);

      const enTodas = await pedirDesglose(yo.token, { ...SEMANA, ref });
      expect(enTodas.statusCode, enTodas.body).toBe(200);
    });

    it("quien se ocultó después de mostrarse ya no tiene desglose: la clave vieja da 404", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 1);
      await suma(otro, 9);
      const ref = refDe((await ver(yo, SEMANA)).body, otro);

      await guardarPerfil(otro.id, {
        communityGeneral: false,
        communityOlimpo: false,
      });

      const res = await pedirDesglose(yo.token, { ...SEMANA, ref });
      expect(res.statusCode, res.body).toBe(404);
      expect(res.body).not.toContain("lines");
    });

    it("quien no puede ver el Olimpo no recibe ningún desglose aunque tenga una clave válida: 403", async () => {
      const yo = await alumno();
      const otro = await alumno();
      const oculto = await alumno({
        perfil: {
          ...ACEPTO,
          communityGeneral: false,
          communityOlimpo: false,
          communityConsentAt: new Date(),
        },
      });
      await suma(yo, 1);
      await suma(otro, 9);
      const ref = refDe((await ver(yo, SEMANA)).body, otro);

      const res = await pedirDesglose(oculto.token, { ...SEMANA, ref });
      expect(res.statusCode, res.body).toBe(403);
      expect(res.body).not.toContain("lines");
      expect(res.body).not.toContain("Asistencia");
    });

    it("el equipo también ve el desglose de una fila (ve el Olimpo y no figura)", async () => {
      const profe = await equipo();
      const otro = await alumno();
      await suma(otro, 9);

      const lista = (await ver(profe, SEMANA)).body;
      const res = await pedirDesglose(profe.token, {
        ...SEMANA,
        ref: refDe(lista, otro),
      });
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as OlimpoBreakdownView).total).toBe(9);
    });

    it("pedidos mal armados: sin token 401; sin clave, con una clave de otro formato o sin tabla, sede o período, 400; un id de usuario de más se ignora", async () => {
      const yo = await alumno();
      await suma(yo, 5);
      const ref = refDe((await ver(yo, SEMANA)).body, yo);

      expect(
        (await pedirDesglose(undefined, { ...SEMANA, ref })).statusCode,
      ).toBe(401);
      const malos: Array<Record<string, string>> = [
        { ...SEMANA },
        { ...SEMANA, ref: "corta" },
        { ...SEMANA, ref: `${ref}=` },
        { sede: "todas", periodo: "esta", ref },
        { tabla: "semana", periodo: "esta", ref },
        { tabla: "semana", sede: "todas", ref },
      ];
      for (const query of malos) {
        const res = await pedirDesglose(yo.token, query);
        expect(res.statusCode, JSON.stringify(query)).toBe(400);
      }

      // La ruta no acepta ids: uno de más se descarta y manda la clave.
      const otro = await alumno();
      await suma(otro, 9);
      const conId = await pedirDesglose(yo.token, {
        ...SEMANA,
        ref,
        userId: String(otro.id),
      });
      expect(conId.statusCode, conId.body).toBe(200);
      expect((conId.json() as OlimpoBreakdownView).total).toBe(5);
    });
  });

  describe("forma y aislamiento", () => {
    it("cada fila tiene exactamente nueve claves, sin datos personales, y 'isMe' en una sola", async () => {
      const yo = await alumno();
      const otro = await alumno();
      await suma(yo, 12);
      await suma(otro, 30);

      const { body, raw } = await ver(yo);

      const filas = body.board?.rows ?? [];
      expect(filas).toHaveLength(2);
      for (const fila of filas) {
        expect(Object.keys(fila).sort()).toEqual(ROW_KEYS);
        expect(fila.ref).toMatch(new RegExp(OLIMPO_ROW_REF_PATTERN));
        expect(fila.photoUrl).toBeNull();
        expect(fila.lastInitial).toHaveLength(1);
      }
      expect(filas.filter((r) => r.isMe)).toHaveLength(1);
      expect(Object.keys(body).sort()).toEqual([
        "access",
        "board",
        "periods",
        "scopes",
        "selected",
        "tables",
      ]);
      expect(raw).not.toContain(yo.apellido);
      expect(raw).not.toContain(otro.apellido);
    });

    it("un alumno de otro gimnasio no figura, y desde el otro gimnasio no se ve a los de El Templo; sin el módulo de Aura da 404", async () => {
      const yo = await alumno();
      const delTemplo = await alumno();
      await suma(delTemplo, 10);

      const gym2 = await seedSecondTenant(app);
      secondTenantUsed = true;
      const ctx2 = { tenantId: TENANT_DOS };
      const socio = gym2.socios[0];
      await app.db.insert(schema.subscriptions).values(
        tenantValues(ctx2, {
          userId: socio.id,
          planId: gym2.planId,
          branchId: gym2.branchId,
          status: "active" as const,
          startDate: addDays(today, -10),
          endDate: addDays(today, 10),
          pricePaid: 15000,
          currency: "ARS" as const,
          priceTypeApplied: "regular" as const,
        }),
      );
      await app.db
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx2, { userId: socio.id, ...ACEPTO }));
      const [socioRow] = await app.db
        .select({
          firstName: schema.users.firstName,
          lastName: schema.users.lastName,
        })
        .from(schema.users)
        .where(
          and(tenantWhere(schema.users, ctx2), eq(schema.users.id, socio.id)),
        );
      const [sede2] = await app.db
        .select({ tz: schema.branches.timezone })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx2),
            eq(schema.branches.id, gym2.branchId),
          ),
        );
      const ventana2 = olimpoWeekWindow(sede2.tz, new Date(), "esta");
      await fila(socio.id, {
        amount: 999,
        createdAt: en(ventana2, 2, sede2.tz),
        tenantId: TENANT_DOS,
      });
      expect(socioRow.firstName).toBeTruthy();

      // Desde El Templo: el del otro gimnasio no figura.
      for (const query of CON_Y_SIN_SEDE) {
        const { body, raw } = await ver(yo, query);
        expect(raw).not.toContain(socioRow.firstName as string);
        expect(nombres(body)).toEqual([delTemplo.nombre]);
      }

      // Sin el módulo de Aura en el gimnasio 2: 404 del guard del módulo.
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
      const sinModulo = await pedir(socio.token);
      expect(sinModulo.statusCode).toBe(404);

      // Con el módulo prendido: ve solo lo suyo, nada de El Templo.
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", true);
      try {
        const { body, raw } = await ver({ token: socio.token });
        expect(nombres(body)).toEqual([socioRow.firstName]);
        expect(raw).not.toContain(delTemplo.nombre);
      } finally {
        await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
      }
    });

    it("el tope por usuario corta con 429 después de 40 pedidos en un minuto", async () => {
      const yo = await alumno();
      for (let i = 0; i < 40; i += 1) {
        const res = await pedir(yo.token);
        expect(res.statusCode, `pedido ${i + 1}`).toBe(200);
      }
      const excedido = await pedir(yo.token);
      expect(excedido.statusCode).toBe(429);
    });
  });
});
