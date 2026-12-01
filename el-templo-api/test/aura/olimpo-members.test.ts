/**
 * Fase 221 (plan 03, COM-05 / D-11) — `olimpoMemberRows`: quiénes pueden figurar
 * en el Olimpo de un país.
 *
 * Un caso por cada motivo por el que alguien NO está:
 *   (a) "Acepto"                                    -> ESTÁ
 *   (b) sin respuesta y sin fecha de corte (AR)     -> ESTÁ
 *   (c) general apagado                             -> NO
 *   (d) general y "quiénes van" prendidos, Olimpo apagado -> NO
 *   (e) "No acepto"                                 -> NO
 *   (f) sin respuesta con la fecha de corte cumplida -> NO (y "Acepto" sigue)
 *   (g) menor de 18 con las tres partes prendidas   -> NO
 *   (h) España con "Acepto": solo en la lista de ES
 *   (i) España sin respuesta                        -> NO
 *   (j) sin plan vigente                            -> NO
 *   (k) con un plan de prueba como único plan       -> NO
 *   (l) del equipo                                  -> NO
 *   (m) cuenta borrada                              -> NO
 *   (n) otro gimnasio: ninguna lista cruza a la del otro
 *   (o) filtro por ids: recorta y NUNCA saltea una regla
 *   forma: solo id, sede, zona, nombre e inicial del apellido
 *
 * Personas siempre por fábrica (nunca ids fijos). Las fechas salen del día local
 * de la sede (`localToday`), nada fijo.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/aura/olimpo-members.test.ts --hookTimeout=480000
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
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  getViewerCommunityState,
  olimpoMemberRows,
  type OlimpoMemberRow,
} from "../../src/modules/scheduling/community-service";
import { CONSENT_CUTOFF_SETTING_KEY } from "../../src/modules/scheduling/community-consent";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  ownerToken,
  seedActiveMember,
  seedMemberWithPlan,
} from "../encuentros/_fixtures";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";

/** Claves que NUNCA pueden salir de una lista de personas. */
const FORBIDDEN_KEYS = [
  "lastName",
  "phone",
  "email",
  "dateOfBirth",
  "role",
  "status",
  "memberId",
] as const;

const ROW_KEYS = [
  "branchId",
  "branchTimezone",
  "firstName",
  "lastInitial",
  "userId",
].sort();

const ACEPTO = {
  communityGeneral: true,
  communityVisible: true,
  communityOlimpo: true,
  communityConsent: "acepto" as const,
  communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
};

/** Misma fecha con `years` años menos. */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

describe("Fase 221-03: quiénes están en el Olimpo (olimpoMemberRows)", () => {
  let app: FastifyInstance;
  let branchAr: number;
  let branchEs: number;
  let tz: string;
  let today: string;
  let planId: number | undefined;
  let secondTenantUsed = false;
  let seq = 0;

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

  async function guardarPerfil(
    userId: number,
    set: Partial<typeof schema.memberProfiles.$inferInsert>,
  ): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ENC_CTX, { userId, ...set }))
      .onDuplicateKeyUpdate({ set });
  }

  /** Alumno con plan vigente. `perfil` undefined = sin fila de perfil. */
  async function alumno(
    branch: number,
    perfil?: Partial<typeof schema.memberProfiles.$inferInsert>,
  ): Promise<number> {
    const seeded = await seedMemberWithPlan(app, { branchId: branch, planId });
    planId = seeded.planId;
    if (perfil) await guardarPerfil(seeded.id, perfil);
    return seeded.id;
  }

  async function lista(
    country: "AR" | "ES",
    userIds?: readonly number[],
  ): Promise<OlimpoMemberRow[]> {
    return olimpoMemberRows(app.db, ENC_CTX, {
      country,
      ...(userIds === undefined ? {} : { userIds }),
    });
  }

  function ids(rows: readonly OlimpoMemberRow[]): number[] {
    return rows.map((r) => r.userId).sort((x, y) => x - y);
  }

  function sorted(values: readonly number[]): number[] {
    return [...values].sort((x, y) => x - y);
  }

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchAr = branch.id;
    tz = branch.timezone;
    today = localToday(tz);
    await limpiarCorte();
    const [{ id }] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede ES 221-03",
        code: "T22103-ES",
        country: "ES",
      })
      .$returningId();
    branchEs = id;
  });

  afterEach(async () => {
    await limpiarCorte();
  });

  afterAll(async () => {
    await limpiarCorte();
    await cleanAllTestData(app);
    if (secondTenantUsed) await limpiarSegundoGimnasio(app);
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchEs));
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    planId = undefined;
    seq += 1;
  });

  // ── Quién está ─────────────────────────────────────────────────────────────

  it('(a) Argentina, respondió "Acepto": está', async () => {
    const a = await alumno(branchAr, {
      ...ACEPTO,
      communityConsentAt: new Date(),
    });
    expect(ids(await lista("AR"))).toEqual([a]);
  });

  it("(b) Argentina, sin respuesta y sin fecha de corte: está (regla por defecto)", async () => {
    const b = await alumno(branchAr);
    expect(ids(await lista("AR"))).toEqual([b]);
  });

  it("(c) Argentina, general apagado: no está", async () => {
    const visible = await alumno(branchAr, ACEPTO);
    const apagado = await alumno(branchAr, { communityGeneral: false });
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([visible]);
    expect(rows).not.toContain(apagado);
  });

  it("(d) Argentina, general y quiénes van prendidos y Olimpo apagado: no está", async () => {
    const visible = await alumno(branchAr, ACEPTO);
    const sinOlimpo = await alumno(branchAr, {
      communityGeneral: true,
      communityVisible: true,
      communityOlimpo: false,
    });
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([visible]);
    expect(rows).not.toContain(sinOlimpo);
  });

  it('(e) Argentina, respondió "No acepto": no está', async () => {
    const visible = await alumno(branchAr, ACEPTO);
    const noAcepto = await alumno(branchAr, {
      communityGeneral: false,
      communityConsent: "no_acepto",
      communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
      communityConsentAt: new Date(),
    });
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([visible]);
    expect(rows).not.toContain(noAcepto);
  });

  it("(f) con la fecha de corte cumplida, quien no respondió no está y quien aceptó sigue", async () => {
    const acepto = await alumno(branchAr, ACEPTO);
    const sinRespuesta = await alumno(branchAr);
    expect(ids(await lista("AR"))).toEqual(sorted([acepto, sinRespuesta]));

    await ponerCorte(today);
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([acepto]);
    expect(rows).not.toContain(sinRespuesta);
  });

  it("(g) Argentina, menor de 18 con las tres partes prendidas a mano: no está", async () => {
    const adulto = await alumno(branchAr, ACEPTO);
    const menor = await alumno(branchAr, {
      communityGeneral: true,
      communityVisible: true,
      communityOlimpo: true,
    });
    await app.db
      .update(schema.users)
      .set({ dateOfBirth: yearsAgo(today, 16) })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, menor)),
      );
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([adulto]);
    expect(rows).not.toContain(menor);
  });

  it('(h) España, respondió "Acepto": no está en la lista de AR y sí en la de ES', async () => {
    const ar = await alumno(branchAr, ACEPTO);
    const es = await alumno(branchEs, ACEPTO);
    expect(ids(await lista("AR"))).toEqual([ar]);
    expect(ids(await lista("ES"))).toEqual([es]);
  });

  it("(i) España, sin respuesta: no está en la lista de ES", async () => {
    const aceptoEs = await alumno(branchEs, ACEPTO);
    const sinRespuestaEs = await alumno(branchEs);
    const rows = ids(await lista("ES"));
    expect(rows).toEqual([aceptoEs]);
    expect(rows).not.toContain(sinRespuestaEs);
  });

  it("(j) Argentina, sin plan vigente: no está", async () => {
    const conPlan = await alumno(branchAr, ACEPTO);
    const sinPlan = (await seedActiveMember(app, { branchId: branchAr })).id;
    await guardarPerfil(sinPlan, ACEPTO);
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([conPlan]);
    expect(rows).not.toContain(sinPlan);
  });

  it("(k) Argentina, con un plan de prueba como único plan: no está", async () => {
    const conPlan = await alumno(branchAr, ACEPTO);
    const trial = await createTestPlan(app, await ownerToken(app), {
      name: `Plan prueba 221-03 ${seq} ${Date.now()}`,
      isTrial: true,
    });
    const deLaPrueba = await seedMemberWithPlan(app, {
      branchId: branchAr,
      planId: trial.id,
    });
    await guardarPerfil(deLaPrueba.id, ACEPTO);
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([conPlan]);
    expect(rows).not.toContain(deLaPrueba.id);
  });

  it('(l) del equipo, con "Acepto" guardado y un plan vigente: no está', async () => {
    const alumnoId = await alumno(branchAr, ACEPTO);
    const staffId = await createStaffUser(app, {
      email: `staff-221-03-${seq}-${Date.now().toString(36)}@test.com`,
      password: "Test1234!",
      firstName: "Equipo",
      lastName: "Del Templo",
      role: "coach",
      branchId: branchAr,
    });
    await guardarPerfil(staffId, ACEPTO);
    // Con plan vigente: el único motivo para quedar afuera es el rol.
    await app.db.insert(schema.subscriptions).values(
      tenantValues(ENC_CTX, {
        userId: staffId,
        planId: planId as number,
        branchId: branchAr,
        status: "active" as const,
        startDate: addDays(today, -10),
        endDate: addDays(today, 10),
        pricePaid: 0,
        currency: "ARS" as const,
        priceTypeApplied: "regular" as const,
      }),
    );
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([alumnoId]);
    expect(rows).not.toContain(staffId);
  });

  it('(m) Argentina, "Acepto" y la cuenta borrada: no está', async () => {
    const vivo = await alumno(branchAr, ACEPTO);
    const borrado = await alumno(branchAr, ACEPTO);
    await app.db
      .update(schema.users)
      .set({ deletedAt: new Date() })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, borrado)),
      );
    const rows = ids(await lista("AR"));
    expect(rows).toEqual([vivo]);
    expect(rows).not.toContain(borrado);
  });

  it("(n) otro gimnasio: sus alumnos no están en la lista de El Templo y los de El Templo no están en la suya", async () => {
    const templo = await alumno(branchAr, ACEPTO);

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

    const deTemplo = ids(await lista("AR"));
    expect(deTemplo).toEqual([templo]);
    expect(deTemplo).not.toContain(socio.id);

    const deGym2 = ids(await olimpoMemberRows(app.db, ctx2, { country: "AR" }));
    expect(deGym2).toEqual([socio.id]);
    expect(deGym2).not.toContain(templo);
  });

  // ── Filtro por ids (rendimiento, lo usa el plan 04) ────────────────────────

  it("(o) userIds recorta pero nunca saltea una regla de visibilidad", async () => {
    const a = await alumno(branchAr, ACEPTO);
    const b = await alumno(branchAr, ACEPTO);
    const c = await alumno(branchAr, ACEPTO);
    const oculto = await alumno(branchAr, {
      communityGeneral: false,
      communityConsent: "no_acepto",
      communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
      communityConsentAt: new Date(),
    });

    expect(ids(await lista("AR", [a, b]))).toEqual(sorted([a, b]));
    expect(ids(await lista("AR", [a, oculto]))).toEqual([a]);
    expect(await lista("AR", [])).toEqual([]);
    expect(ids(await lista("AR"))).toEqual(sorted([a, b, c]));
    // Un id de otro país tampoco entra aunque se pida.
    const es = await alumno(branchEs, ACEPTO);
    expect(ids(await lista("AR", [a, es]))).toEqual([a]);
  });

  // ── Forma de la respuesta ──────────────────────────────────────────────────

  it("cada fila trae solo id, sede, zona, nombre de pila e inicial del apellido", async () => {
    const a = await alumno(branchAr, ACEPTO);
    const [row] = await app.db
      .select({
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, a)));
    expect(row.lastName).toBeTruthy();
    const apellido = row.lastName as string;

    const rows = await lista("AR");
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(ROW_KEYS);
    expect(rows[0].userId).toBe(a);
    expect(rows[0].branchId).toBe(branchAr);
    expect(rows[0].branchTimezone).toBe(tz);
    expect(rows[0].firstName).toBe(row.firstName);
    expect(rows[0].lastInitial).toBe(apellido.slice(0, 1));
    expect(rows[0].lastInitial).toHaveLength(1);

    for (const key of Object.keys(rows[0])) {
      expect((FORBIDDEN_KEYS as readonly string[]).includes(key)).toBe(false);
    }
    expect(JSON.stringify(rows)).not.toContain(apellido);
  });

  it("getViewerCommunityState devuelve la zona de la sede de quien mira", async () => {
    const a = await alumno(branchAr, ACEPTO);
    const state = await getViewerCommunityState(app.db, ENC_CTX, a);
    expect(state.branchTimezone).toBe(tz);
  });
});
