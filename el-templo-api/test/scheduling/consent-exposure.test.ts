/**
 * Fase 219.1 (plan 04, VIS-07) — un alumno oculto por cualquier motivo no
 * aparece en NINGUNA lista donde un alumno ve a otro; el profe sigue viendo a
 * todos.
 *
 * Una clase con cinco personas (cada una creada por fábrica, sin ids fijos):
 *   - `acepto`         adulto que respondió "Acepto" (las tres partes en 1).
 *   - `noAcepto`       adulto que respondió "No acepto" (general 0).
 *   - `sinRespuesta`   adulto de Argentina sin nada guardado.
 *   - `previa`         adulto que ya se mostraba antes de la fase (D-23).
 *   - `menorPrendido`  16 años con quiénes van prendido (D-13, D-14).
 * más quien mira (adulto que aceptó, con plan). Todos reservaron la clase de
 * HOY y asistieron a la de AYER, así las mismas personas llenan las cuatro
 * listas: quiénes van de un horario, caras del día, candidatos para regalar
 * (con la ruta del alumno) y `hiddenCommunityUserIds` (la regla de "a quién le
 * diste hoy", "quién te regaló", la bandeja y la push).
 *
 * Cobertura (casos de PATTERNS):
 *   (a) sin corte: ven a acepto, sinRespuesta y previa; nunca a noAcepto ni al menor.
 *   (b) noAcepto como quien mira: `canSeeList: false`, `reason: "oculto"` (D-19).
 *   (c) con corte = hoy: sinRespuesta desaparece, previa y acepto siguen (D-03, D-23).
 *   (d) `hiddenCommunityUserIds`: noAcepto y menor; con corte suma sinRespuesta.
 *   (e) el profe sigue viendo a todos para regalar Aura (218 D-06, DP-39).
 *   (f) sede de España: sin respuesta oculto; con "Acepto" aparece para otro que aceptó.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/scheduling/consent-exposure.test.ts --hookTimeout=480000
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
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays, dowInTz } from "../../src/modules/shared/date-utils";
import { hiddenCommunityUserIds } from "../../src/modules/scheduling/community-service";
import {
  CONSENT_CUTOFF_SETTING_KEY,
  getConsentCutoff,
} from "../../src/modules/scheduling/community-consent";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import { listEligibleClassmates } from "../../src/modules/aura/gift-eligibility";
import { seedAttendance } from "../aura/_gift-fixtures";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  seedBooking,
  seedMemberWithPlan,
  seedSchedule,
} from "../encuentros/_fixtures";

const MEMBER_URL = "/api/members/scheduling";

/** Claves que NUNCA pueden aparecer en la respuesta (mismas que Reservas). */
const FORBIDDEN_KEYS = [
  "lastName",
  "phone",
  "email",
  "userId",
  "memberId",
  "role",
  "status",
  "kind",
  "source",
  "isStaff",
  "isWellhub",
  "branchId",
  "dateOfBirth",
] as const;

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

/** Misma fecha con `years` años menos (la fecha local de la sede es la de hoy). */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

interface SlotBody {
  total: number;
  canSeeList: boolean;
  reason: "ok" | "sin_plan" | "oculto";
  attendees: Array<{ firstName: string; isMe: boolean }>;
  hiddenCount: number;
}

interface DayBody {
  canSeeFaces: boolean;
  slots: Array<{
    scheduleId: number;
    total: number;
    faces: Array<{ firstName: string; isMe: boolean }>;
  }>;
}

interface CandidatesBody {
  candidates: Array<{ receiverAttendanceId: number; firstName: string }>;
}

type Kind = "acepto" | "noAcepto" | "sinRespuesta" | "previa" | "menorPrendido";

interface Persona {
  id: number;
  token: string;
  firstName: string;
  attendanceId: number;
}

type Escena = Record<Kind, Persona> & { viewer: Persona };

describe("Fase 219.1-04: exposición de alumnos ocultos (VIS-07)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let tz: string;
  let today: string;
  let yesterday: string;
  let planId: number | undefined;
  let esBranchId: number | null = null;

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

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchId = branch.id;
    tz = branch.timezone;
    today = localToday(tz);
    yesterday = addDays(today, -1);
    await limpiarCorte();
  });

  afterEach(async () => {
    await limpiarCorte();
  });

  afterAll(async () => {
    await limpiarCorte();
    await cleanAllTestData(app);
    if (esBranchId !== null) {
      await app.db
        .delete(schema.schedules)
        .where(
          and(
            tenantWhere(schema.schedules, ENC_CTX),
            eq(schema.schedules.branchId, esBranchId),
          ),
        );
      await app.db
        .delete(schema.branches)
        .where(eq(schema.branches.id, esBranchId));
    }
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    planId = undefined;
  });

  // ── Fábricas ───────────────────────────────────────────────────────────────

  /** Alumno adulto con plan; el perfil lo arma cada caso. */
  async function alumno(
    branch: number,
  ): Promise<{ id: number; token: string }> {
    const seeded = await seedMemberWithPlan(app, { branchId: branch, planId });
    planId = seeded.planId;
    return { id: seeded.id, token: seeded.token };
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

  async function firstNameOf(userId: number): Promise<string> {
    const [row] = await app.db
      .select({ firstName: schema.users.firstName })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, userId)),
      );
    return row?.firstName ?? "";
  }

  const ACEPTO = {
    communityGeneral: true,
    communityVisible: true,
    communityOlimpo: true,
    communityConsent: "acepto" as const,
    communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
  };

  async function crear(
    kind: Kind | "viewer",
    branch: number,
  ): Promise<Persona> {
    const base = await alumno(branch);
    if (kind === "acepto" || kind === "viewer") {
      await guardarPerfil(base.id, {
        ...ACEPTO,
        communityConsentAt: new Date(),
      });
    } else if (kind === "noAcepto") {
      await guardarPerfil(base.id, {
        communityGeneral: false,
        communityConsent: "no_acepto",
        communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
        communityConsentAt: new Date(),
      });
    } else if (kind === "previa") {
      await guardarPerfil(base.id, {
        communityGeneral: true,
        communityVisible: true,
        communityPriorShown: true,
      });
    } else if (kind === "menorPrendido") {
      await guardarPerfil(base.id, {
        communityGeneral: true,
        communityVisible: true,
      });
      await app.db
        .update(schema.users)
        .set({ dateOfBirth: yearsAgo(today, 16) })
        .where(
          and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, base.id)),
        );
    }
    return {
      ...base,
      firstName: await firstNameOf(base.id),
      attendanceId: 0,
    };
  }

  /** Reserva de HOY y asistencia de AYER en el horario dado. */
  async function anotar(
    persona: Persona,
    scheduleId: number,
    branch: number,
  ): Promise<void> {
    await seedBooking(app, {
      userId: persona.id,
      scheduleId,
      date: today,
    });
    persona.attendanceId = await seedAttendance(app, {
      memberId: persona.id,
      branchId: branch,
      scheduleId,
      sessionDate: yesterday,
    });
  }

  async function escena(): Promise<{ scheduleId: number } & Escena> {
    const { scheduleId } = await seedSchedule(app, {
      branchId,
      dayOfWeek: dowInTz(tz),
    });
    const viewer = await crear("viewer", branchId);
    const acepto = await crear("acepto", branchId);
    const noAcepto = await crear("noAcepto", branchId);
    const sinRespuesta = await crear("sinRespuesta", branchId);
    const previa = await crear("previa", branchId);
    const menorPrendido = await crear("menorPrendido", branchId);
    for (const p of [
      viewer,
      acepto,
      noAcepto,
      sinRespuesta,
      previa,
      menorPrendido,
    ]) {
      await anotar(p, scheduleId, branchId);
    }
    return {
      scheduleId,
      viewer,
      acepto,
      noAcepto,
      sinRespuesta,
      previa,
      menorPrendido,
    };
  }

  // ── Pedidos ────────────────────────────────────────────────────────────────

  async function slot(
    token: string,
    scheduleId: number,
    date: string = today,
  ): Promise<SlotBody> {
    const res = await app.inject({
      method: "GET",
      url: `${MEMBER_URL}/slots/${scheduleId}/${date}/attendees`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = JSON.parse(res.body) as SlotBody;
    assertNoForbiddenKeys(body);
    return body;
  }

  async function dia(
    token: string,
    branch: number,
    date: string = today,
  ): Promise<DayBody> {
    const res = await app.inject({
      method: "GET",
      url: `${MEMBER_URL}/day-attendees?date=${date}&branchId=${branch}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = JSON.parse(res.body) as DayBody;
    assertNoForbiddenKeys(body);
    return body;
  }

  async function regalos(
    token: string,
    attendanceId: number,
  ): Promise<CandidatesBody> {
    const res = await app.inject({
      method: "GET",
      url: `/api/members/aura/gifts/candidates?attendanceId=${attendanceId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = JSON.parse(res.body) as CandidatesBody;
    assertNoForbiddenKeys(body);
    return body;
  }

  const sorted = (xs: string[]): string[] => [...xs].sort();

  // ── (a) sin corte ──────────────────────────────────────────────────────────

  it("(a) sin corte: la lista, las caras del día y los candidatos para regalar muestran a acepto, sinRespuesta y previa; nunca a noAcepto ni al menor", async () => {
    const e = await escena();
    const visibles = [
      e.viewer.firstName,
      e.acepto.firstName,
      e.sinRespuesta.firstName,
      e.previa.firstName,
    ];

    const lista = await slot(e.viewer.token, e.scheduleId);
    expect(lista.canSeeList).toBe(true);
    expect(lista.total).toBe(6);
    expect(sorted(lista.attendees.map((a) => a.firstName))).toEqual(
      sorted(visibles),
    );
    expect(lista.hiddenCount).toBe(2);

    const caras = await dia(e.viewer.token, branchId);
    const delHorario = caras.slots.find((s) => s.scheduleId === e.scheduleId);
    expect(delHorario?.total).toBe(6);
    expect(sorted((delHorario?.faces ?? []).map((f) => f.firstName))).toEqual(
      sorted(visibles),
    );

    const candidatos = await regalos(e.viewer.token, e.viewer.attendanceId);
    expect(sorted(candidatos.candidates.map((c) => c.firstName))).toEqual(
      sorted([
        e.acepto.firstName,
        e.sinRespuesta.firstName,
        e.previa.firstName,
      ]),
    );
    const idsDeRegalo = candidatos.candidates.map(
      (c) => c.receiverAttendanceId,
    );
    expect(idsDeRegalo).not.toContain(e.noAcepto.attendanceId);
    expect(idsDeRegalo).not.toContain(e.menorPrendido.attendanceId);
  });

  // ── (b) quien no acepta tampoco ve ────────────────────────────────────────

  it("(b) noAcepto como quien mira: no ve la lista (reason oculto) pero sí el total (D-19)", async () => {
    const e = await escena();

    const lista = await slot(e.noAcepto.token, e.scheduleId);

    expect(lista.canSeeList).toBe(false);
    expect(lista.reason).toBe("oculto");
    expect(lista.total).toBe(6);
    expect(lista.attendees).toEqual([]);

    const caras = await dia(e.noAcepto.token, branchId);
    expect(caras.canSeeFaces).toBe(false);
    expect(
      caras.slots.find((s) => s.scheduleId === e.scheduleId)?.faces,
    ).toEqual([]);
  });

  // ── (c) con corte ──────────────────────────────────────────────────────────

  it("(c) con el corte en hoy: sinRespuesta desaparece de las tres vistas, previa y acepto siguen (D-03, D-23); y sinRespuesta ya no ve la lista", async () => {
    const e = await escena();
    await ponerCorte(today);
    const visibles = [
      e.viewer.firstName,
      e.acepto.firstName,
      e.previa.firstName,
    ];

    const lista = await slot(e.viewer.token, e.scheduleId);
    expect(sorted(lista.attendees.map((a) => a.firstName))).toEqual(
      sorted(visibles),
    );
    expect(lista.total).toBe(6);
    expect(lista.hiddenCount).toBe(3);

    const caras = await dia(e.viewer.token, branchId);
    const delHorario = caras.slots.find((s) => s.scheduleId === e.scheduleId);
    expect(sorted((delHorario?.faces ?? []).map((f) => f.firstName))).toEqual(
      sorted(visibles),
    );

    const candidatos = await regalos(e.viewer.token, e.viewer.attendanceId);
    expect(sorted(candidatos.candidates.map((c) => c.firstName))).toEqual(
      sorted([e.acepto.firstName, e.previa.firstName]),
    );

    const comoSinRespuesta = await slot(e.sinRespuesta.token, e.scheduleId);
    expect(comoSinRespuesta.canSeeList).toBe(false);
    expect(comoSinRespuesta.reason).toBe("oculto");

    // La foto previa sigue viendo la lista después del corte.
    const comoPrevia = await slot(e.previa.token, e.scheduleId);
    expect(comoPrevia.canSeeList).toBe(true);
  });

  // ── (d) hiddenCommunityUserIds ─────────────────────────────────────────────

  it("(d) hiddenCommunityUserIds: noAcepto y menor; con corte suma sinRespuesta; nunca acepto ni previa", async () => {
    const e = await escena();
    const ids = [
      e.acepto.id,
      e.noAcepto.id,
      e.sinRespuesta.id,
      e.previa.id,
      e.menorPrendido.id,
    ];

    const sinCorte = await hiddenCommunityUserIds(app.db, ENC_CTX, ids);
    expect([...sinCorte].sort((a, b) => a - b)).toEqual(
      [e.noAcepto.id, e.menorPrendido.id].sort((a, b) => a - b),
    );

    await ponerCorte(today);
    expect(await getConsentCutoff(app.db, ENC_CTX)).toBe(today);
    const conCorte = await hiddenCommunityUserIds(app.db, ENC_CTX, ids);
    expect([...conCorte].sort((a, b) => a - b)).toEqual(
      [e.noAcepto.id, e.sinRespuesta.id, e.menorPrendido.id].sort(
        (a, b) => a - b,
      ),
    );
    expect(conCorte.has(e.acepto.id)).toBe(false);
    expect(conCorte.has(e.previa.id)).toBe(false);
  });

  // ── (e) el profe ve a todos ────────────────────────────────────────────────

  it("(e) el profe sigue viendo a noAcepto y al menor para regalar Aura (218 D-06, DP-39), aun con el corte", async () => {
    const e = await escena();
    await ponerCorte(today);

    const entrada = {
      scheduleId: e.scheduleId,
      sessionDate: yesterday,
      excludeUserId: null,
      todayLocal: today,
    };
    const entreCompaneros = await listEligibleClassmates(
      app.db,
      ENC_CTX,
      entrada,
    );
    const delProfe = await listEligibleClassmates(app.db, ENC_CTX, {
      ...entrada,
      includeHidden: true,
    });

    const idsCompaneros = entreCompaneros.map((c) => c.userId);
    expect(idsCompaneros).not.toContain(e.noAcepto.id);
    expect(idsCompaneros).not.toContain(e.menorPrendido.id);
    expect(idsCompaneros).not.toContain(e.sinRespuesta.id);

    expect(delProfe.map((c) => c.userId).sort((a, b) => a - b)).toEqual(
      [
        e.viewer.id,
        e.acepto.id,
        e.noAcepto.id,
        e.sinRespuesta.id,
        e.previa.id,
        e.menorPrendido.id,
      ].sort((a, b) => a - b),
    );
  });

  // ── (f) sede de España ─────────────────────────────────────────────────────

  it("(f) sede de España: el adulto sin respuesta no aparece y el que aceptó sí, para otro de España que aceptó", async () => {
    if (esBranchId === null) {
      const [{ id }] = await app.db
        .insert(schema.branches)
        .values({
          name: "Sede ES 219.1-04b",
          code: "T2191-04B-ES",
          country: "ES",
        })
        .$returningId();
      esBranchId = id;
    }
    const [esBranch] = await app.db
      .select({ tz: schema.branches.timezone })
      .from(schema.branches)
      .where(eq(schema.branches.id, esBranchId));
    const esTz = esBranch?.tz ?? tz;
    const esToday = localToday(esTz);
    const { scheduleId } = await seedSchedule(app, {
      branchId: esBranchId,
      dayOfWeek: dowInTz(esTz),
    });

    const viewerEs = await crear("viewer", esBranchId);
    const aceptoEs = await crear("acepto", esBranchId);
    const sinRespuestaEs = await crear("sinRespuesta", esBranchId);
    for (const p of [viewerEs, aceptoEs, sinRespuestaEs]) {
      await seedBooking(app, {
        userId: p.id,
        scheduleId,
        date: esToday,
      });
    }

    const lista = await slot(viewerEs.token, scheduleId, esToday);

    expect(lista.canSeeList).toBe(true);
    expect(lista.total).toBe(3);
    expect(sorted(lista.attendees.map((a) => a.firstName))).toEqual(
      sorted([viewerEs.firstName, aceptoEs.firstName]),
    );
    expect(lista.hiddenCount).toBe(1);

    // Los ids de España siguen la misma regla en el helper de ocultos.
    const ocultos = await hiddenCommunityUserIds(app.db, ENC_CTX, [
      viewerEs.id,
      aceptoEs.id,
      sinRespuestaEs.id,
    ]);
    expect([...ocultos]).toEqual([sinRespuestaEs.id]);
  });
});
