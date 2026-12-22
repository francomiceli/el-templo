/**
 * Fase 230 Plan 01: `recordCommunityUse` contra MySQL real.
 *
 * La hora entra por el parámetro `now` (sin reloj falso) y siempre es relativa
 * al día de hoy de la sede. Los casos que escriben afirman que la fila EXISTE:
 * el helper se traga los errores (incluido el del sentinel de tenancy), así que
 * solo la fila demuestra que guardó.
 */
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterAll,
} from "vitest";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import {
  COMMUNITY_USE,
  COMMUNITY_USE_EVENTS,
  type CommunityUse,
} from "../../src/modules/community-usage/events";
import {
  recordCommunityUse,
  type CommunityUseDb,
} from "../../src/modules/community-usage/record-use";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
} from "../helpers";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import { USO_CTX, arrancarApp, cortarRegistroDeUso, usosDe } from "./_helpers";

const AR_TZ = "America/Argentina/Buenos_Aires";
const ES_TZ = "Europe/Madrid";
const G2_CTX: TenantContext = { tenantId: TENANT_DOS };
const AGORA: CommunityUse = { event: COMMUNITY_USE.agoraOpen };

/** Un instante de la sede de Buenos Aires: hoy más `dias`, a la hora dada. */
function instante(hhmm: string, dias = 0): Date {
  return buildClassDateTime(addDays(todayInTz(AR_TZ), dias), hhmm, AR_TZ);
}

function logFalso(): {
  warn: ReturnType<typeof vi.fn>;
  log: FastifyBaseLogger;
} {
  const warn = vi.fn();
  return { warn, log: { warn } as unknown as FastifyBaseLogger };
}

describe("recordCommunityUse (fase 230)", () => {
  let app: FastifyInstance;
  let branchAr: number;
  let branchEs: number;

  async function crearSede(
    nombre: string,
    country: "AR" | "ES",
    timezone: string,
  ): Promise<number> {
    const sufijo = `${Date.now().toString(36).slice(-6)}${country}`;
    const [row] = await app.db
      .insert(schema.branches)
      .values(
        tenantValues(USO_CTX, {
          name: `${nombre} ${sufijo}`,
          code: `U${sufijo}`,
          country,
          isActive: true,
          timezone,
          isVirtual: false,
        }),
      )
      .$returningId();
    return row.id;
  }

  function alumno(branchId = branchAr) {
    return createTestMember(app, { branchId });
  }

  /** Registra con la base real y devuelve el `warn` para poder mirarlo. */
  async function registrar(
    userId: number,
    use: CommunityUse = AGORA,
    now?: Date,
    ctx: TenantContext = USO_CTX,
  ): Promise<ReturnType<typeof vi.fn>> {
    const { warn, log } = logFalso();
    await recordCommunityUse(app.db, ctx, log, userId, use, now);
    return warn;
  }

  beforeAll(async () => {
    app = await createTestApp();
    branchAr = await crearSede("Sede AR uso", "AR", AR_TZ);
    branchEs = await crearSede("Sede ES uso", "ES", ES_TZ);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    // Las sedes se borran DESPUÉS de la limpieza, cuando ya nadie las usa.
    for (const id of [branchAr, branchEs]) {
      await app.db
        .delete(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, USO_CTX),
            eq(schema.branches.id, id),
          ),
        );
    }
    await app.close();
  });

  // ── Una fila por día, con contador ────────────────────────────────────────

  it("T-02: el primer uso crea la fila y el segundo del mismo día suma en la misma", async () => {
    const yo = await alumno();
    // Ayer y sin milisegundos: `first_at` y `last_at` tienen que valer
    // exactamente el reloj que se pasó, no el de la base.
    const primera = instante("10:00", -1);
    const segunda = instante("18:00", -1);

    const warn1 = await registrar(yo.id, AGORA, primera);
    const tras1 = await usosDe(app, yo.id);
    expect(tras1).toHaveLength(1);
    expect(tras1[0]).toMatchObject({
      tenantId: USO_CTX.tenantId,
      userId: yo.id,
      localDate: addDays(todayInTz(AR_TZ), -1),
      event: "agora_open",
      refId: 0,
      useCount: 1,
    });
    expect(tras1[0].firstAt).toEqual(primera);
    expect(tras1[0].lastAt).toEqual(primera);

    const warn2 = await registrar(yo.id, AGORA, segunda);
    const tras2 = await usosDe(app, yo.id);
    expect(tras2).toHaveLength(1);
    expect(tras2[0].id).toBe(tras1[0].id);
    expect(tras2[0].useCount).toBe(2);
    expect(tras2[0].firstAt).toEqual(primera);
    expect(tras2[0].lastAt).toEqual(segunda);

    expect(warn1).not.toHaveBeenCalled();
    expect(warn2).not.toHaveBeenCalled();
  });

  it("T-02: al día siguiente nace otra fila", async () => {
    const yo = await alumno();

    await registrar(yo.id, AGORA, instante("12:00", -1));
    await registrar(yo.id, AGORA, instante("12:00"));

    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => [f.localDate, f.useCount])).toEqual([
      [addDays(todayInTz(AR_TZ), -1), 1],
      [todayInTz(AR_TZ), 1],
    ]);
  });

  // ── El día es el de la sede (REQ-11) ──────────────────────────────────────

  it("REQ-11: a las 23:30 de Buenos Aires el uso cae en ese día, no en el de UTC", async () => {
    const yo = await alumno();
    const hoy = todayInTz(AR_TZ);
    const now = instante("23:30");
    // Premisa del caso: en UTC ya es el día siguiente.
    expect(now.toISOString().slice(0, 10)).toBe(addDays(hoy, 1));

    await registrar(yo.id, AGORA, now);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].localDate).toBe(hoy);
  });

  it("REQ-11: con el mismo instante, un alumno de una sede en Madrid ya está en el día siguiente", async () => {
    const yo = await alumno(branchEs);
    const hoy = todayInTz(AR_TZ);

    await registrar(yo.id, AGORA, instante("23:30"));

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].localDate).toBe(addDays(hoy, 1));
  });

  // ── Plataforma y versión del último arranque (REQ-06, REQ-07) ─────────────

  it("REQ-06: si cambia de teléfono, el uso nuevo lleva la plataforma nueva y la fila vieja no cambia", async () => {
    const yo = await alumno();
    const now = instante("12:00");

    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.0",
    });
    await registrar(yo.id, AGORA, now);
    await arrancarApp(app, yo.token, {
      platform: "ios",
      appVersion: "1.11.1",
    });
    await registrar(yo.id, AGORA, now);

    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => [f.platform, f.appVersion, f.useCount])).toEqual([
      ["android", "1.11.0", 1],
      ["ios", "1.11.1", 1],
    ]);
  });

  it("REQ-06: un arranque posterior sin plataforma no borra la última conocida", async () => {
    const yo = await alumno();

    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.0",
    });
    await arrancarApp(app, yo.token);
    await registrar(yo.id);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      platform: "android",
      appVersion: "1.11.0",
    });
  });

  it("REQ-06: el mismo teléfono con versión nueva el mismo día actualiza la versión de la fila", async () => {
    const yo = await alumno();
    const now = instante("12:00");

    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.0",
    });
    await registrar(yo.id, AGORA, now);
    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.1",
    });
    await registrar(yo.id, AGORA, now);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ appVersion: "1.11.1", useCount: 2 });
  });

  it("REQ-06: un arranque sin versión no borra la versión que la fila ya tenía", async () => {
    const yo = await alumno();
    const now = instante("12:00");

    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.0",
    });
    await registrar(yo.id, AGORA, now);
    await arrancarApp(app, yo.token, { platform: "android" });
    await registrar(yo.id, AGORA, now);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ appVersion: "1.11.0", useCount: 2 });
  });

  it("REQ-07: sin ningún arranque con plataforma la fila queda como sin_dato y sin versión", async () => {
    const yo = await alumno();
    // Una app anterior a la 1.11.0 arranca y no manda nada.
    await arrancarApp(app, yo.token);

    const warn = await registrar(yo.id);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].platform).toBe("sin_dato");
    expect(filas[0].appVersion).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it("REQ-07: una plataforma fuera de la lista cuenta como sin_dato, sin versión", async () => {
    const yo = await alumno();
    await app.db.insert(schema.memberLogins).values(
      tenantValues(USO_CTX, {
        userId: yo.id,
        platform: "windows",
        appVersion: "9.9.9",
      }),
    );

    await registrar(yo.id);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].platform).toBe("sin_dato");
    expect(filas[0].appVersion).toBeNull();
  });

  // ── Solo alumnos (REQ-08) ─────────────────────────────────────────────────

  it("REQ-08: un coach no genera filas ni warns", async () => {
    const coachId = await createStaffUser(app, {
      email: `coach-uso-${Date.now().toString(36)}@test.com`,
      password: "coach-uso-123",
      firstName: "Coach",
      lastName: "Uso",
      role: "coach",
      branchId: branchAr,
    });

    const warn = await registrar(coachId);

    expect(await usosDe(app, coachId)).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();
  });

  // ── Lista cerrada de eventos y ref (T-01, T-05, T-06) ─────────────────────

  it("T-05/T-06: la lista cerrada tiene los doce eventos y todos entran en la columna", () => {
    expect([...COMMUNITY_USE_EVENTS].sort()).toEqual(
      [
        "agora_open",
        "encuentro_leave",
        "encuentro_open",
        "encuentro_signup",
        "gift_given",
        "gift_sheet_open",
        "list_open",
        "olimpo_breakdown",
        "olimpo_detail",
        "share_opened",
        "share_presented",
        "share_shared",
      ].sort(),
    );
    // El largo sale del tipo declarado de la columna ("varchar(30)").
    const largo = Number(
      schema.communityUsageDays.event.getSQLType().replace(/\D/g, ""),
    );
    for (const event of COMMUNITY_USE_EVENTS) {
      expect(event.length, event).toBeLessThanOrEqual(largo);
    }
  });

  it("T-01: un evento de encuentro guarda su id en ref_id y el resto guarda 0", async () => {
    const yo = await alumno();
    const now = instante("12:00");

    await registrar(yo.id, { event: "encuentro_open", encuentroId: 101 }, now);
    await registrar(yo.id, { event: "encuentro_open", encuentroId: 202 }, now);
    await registrar(yo.id, AGORA, now);

    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => [f.event, f.refId, f.useCount])).toEqual([
      ["encuentro_open", 101, 1],
      ["encuentro_open", 202, 1],
      ["agora_open", 0, 1],
    ]);
  });

  const INVALIDOS: Array<[string, unknown]> = [
    ["un evento fuera de la lista", { event: "otra_cosa" }],
    ["un encuentro con id 0", { event: "encuentro_open", encuentroId: 0 }],
    [
      "un encuentro con id negativo",
      { event: "encuentro_leave", encuentroId: -1 },
    ],
    [
      "un encuentro con id decimal",
      { event: "encuentro_signup", encuentroId: 1.5 },
    ],
    ["un encuentro sin id", { event: "encuentro_open" }],
  ];

  it.each(INVALIDOS)(
    "T-01: %s no deja fila y deja un warn",
    async (_caso, use) => {
      const yo = await alumno();

      const warn = await registrar(yo.id, use as CommunityUse);

      expect(await usosDe(app, yo.id)).toHaveLength(0);
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  // ── Una falla del registro nunca sale del helper (REQ-09) ─────────────────

  async function esperarWarnDeFalla(
    db: CommunityUseDb,
    userId: number,
  ): Promise<void> {
    const { warn, log } = logFalso();

    await expect(
      recordCommunityUse(db, USO_CTX, log, userId, AGORA),
    ).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(1);
    const [contexto] = warn.mock.calls[0] as [Record<string, unknown>, string];
    expect(contexto).toMatchObject({
      tenantId: USO_CTX.tenantId,
      userId,
      event: "agora_open",
    });
  }

  it("REQ-09: si falla la lectura, resuelve y deja un warn solo con ids", async () => {
    await esperarWarnDeFalla(
      {
        select: () => {
          throw new Error("boom: base caida");
        },
        insert: app.db.insert.bind(app.db),
      } as unknown as CommunityUseDb,
      7,
    );
  });

  it("REQ-09: si el insert lanza, resuelve y deja un warn solo con ids", async () => {
    // La lectura es la real: se llega al insert porque la persona es alumna.
    const yo = await alumno();
    const insert = vi.fn(() => {
      throw new Error("boom: base caida");
    });

    await esperarWarnDeFalla(
      {
        select: app.db.select.bind(app.db),
        insert,
      } as unknown as CommunityUseDb,
      yo.id,
    );
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("REQ-09: una promesa rechazada en el upsert también se absorbe", async () => {
    const yo = await alumno();
    const upsert = vi.fn(() => Promise.reject(new Error("deadlock")));

    await esperarWarnDeFalla(
      {
        select: app.db.select.bind(app.db),
        insert: () => ({
          values: () => ({ onDuplicateKeyUpdate: upsert }),
        }),
      } as unknown as CommunityUseDb,
      yo.id,
    );
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("REQ-09: cortarRegistroDeUso corta solo el guardado del uso y se puede restaurar", async () => {
    const yo = await alumno();
    const corte = cortarRegistroDeUso(app);
    try {
      // Otro insert de la app (el arranque en member_logins) sigue andando.
      await arrancarApp(app, yo.token, { platform: "android" });
      const warn = await registrar(yo.id);

      expect(corte.intentos()).toBe(1);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(await usosDe(app, yo.id)).toHaveLength(0);
    } finally {
      corte.restaurar();
    }

    await registrar(yo.id);
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].platform).toBe("android");
  });

  // ── Tenancy (REQ-13) ──────────────────────────────────────────────────────

  it("REQ-13: un socio del gimnasio 2 queda con su gimnasio y su plataforma", async () => {
    const otro = (await seedSecondTenant(app)).socios[0];
    await arrancarApp(app, otro.token, { platform: "ios" });

    const warn = await registrar(otro.id, AGORA, undefined, G2_CTX);

    const filas = await usosDe(app, otro.id, G2_CTX);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ tenantId: TENANT_DOS, platform: "ios" });
    expect(await usosDe(app, otro.id, USO_CTX)).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();
  });

  it("REQ-13: un socio con el contexto de otro gimnasio no deja fila en ninguno", async () => {
    const otro = (await seedSecondTenant(app)).socios[0];

    await registrar(otro.id, AGORA, undefined, USO_CTX);

    expect(await usosDe(app, otro.id, USO_CTX)).toHaveLength(0);
    expect(await usosDe(app, otro.id, G2_CTX)).toHaveLength(0);
  });

  it("REQ-13: un arranque guardado en otro gimnasio no le presta la plataforma", async () => {
    const otro = (await seedSecondTenant(app)).socios[0];
    // Fila cruzada puesta a mano: gimnasio 1 con un usuario del gimnasio 2.
    await app.db.insert(schema.memberLogins).values(
      tenantValues(USO_CTX, {
        userId: otro.id,
        platform: "ios",
        appVersion: "1.11.0",
      }),
    );

    try {
      await registrar(otro.id, AGORA, undefined, G2_CTX);

      const filas = await usosDe(app, otro.id, G2_CTX);
      expect(filas).toHaveLength(1);
      expect(filas[0].platform).toBe("sin_dato");
      expect(filas[0].appVersion).toBeNull();
    } finally {
      await app.db
        .delete(schema.memberLogins)
        .where(
          and(
            tenantWhere(schema.memberLogins, USO_CTX),
            eq(schema.memberLogins.userId, otro.id),
          ),
        );
    }
  });
});
