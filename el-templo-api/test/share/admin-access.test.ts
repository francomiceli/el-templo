/**
 * Fase 227, plan 03 (D-15, D-16): grupo de prueba de compartir en el admin, desde las rutas:
 *   GET /api/admin/share/access
 *   PUT /api/admin/share/access
 *
 * Casos:
 *   (1)  Dueño, cerrado: `GET` da `{ open: false, members: [] }` y ninguna clave extra.
 *   (2)  `PUT { userIds: [A, B] }` da 200 con los dos (nombre, apellido, DNI); `GET` los devuelve; en
 *        `tenant_settings` queda el JSON ordenado.
 *   (3)  `PUT { userIds: [A, staff] }` da 400 y la lista guardada sigue igual.
 *   (4)  `PUT { userIds: [alumno del segundo gimnasio] }` da 400.
 *   (5)  `PUT {}`, `PUT { userIds: [A, A] }`, claves extra e ids que no son enteros dan 400 (schema).
 *   (6)  Coach, admin_sede y alumno dan 403 en `GET` y `PUT`, y no cambian nada.
 *   (7)  Estreno fijado hace 30 días: `PUT { open: true }` abre y lo pasa a «hoy» (la zona más
 *        temprana de las sedes activas).
 *   (8)  Ya abierto y estreno movido a mano a hace 3 días: otro `PUT { open: true }` NO lo cambia.
 *   (9)  `PUT { open: false }` apaga y la fecha de estreno no cambia (supuesto 5).
 *   (10) El segundo gimnasio no ve la lista del primero ni su interruptor.
 *   (11) Cerrado, un solo `PUT { open: true, userIds: [A] }` deja las tres cosas guardadas.
 *
 * `tenant_settings` NO se limpia entre archivos: el acceso y `achievements.launch_date` se guardan
 * en `beforeAll` y se restauran en `afterAll`. Ningún id de `users` está escrito a mano y ninguna
 * fecha depende de la hora: el estreno esperado se calcula en el test con las mismas zonas de las
 * sedes. NO se corre local (necesita MySQL): corre en CI.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/share/admin-access.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import {
  closeShareAccess,
  readShareAccessRows,
  setShareAccessRows,
} from "../fixtures/share-access";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { ACHIEVEMENTS_LAUNCH_SETTING_KEY } from "../../src/modules/share/achievement-launch";
import { launchDateOf } from "../../src/modules/aura/olimpo-podium-rules";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../../src/modules/shared/date-utils";

const URL_ACCESS = "/api/admin/share/access";
const STAFF_PASSWORD = "staff-pass-share-access";
const CTX_UNO: TenantContext = { tenantId: TENANT_TEMPLO };

interface MemberBody {
  id: number;
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
}

interface AccessBody {
  open: boolean;
  members: MemberBody[];
}

interface ErrorBody {
  error: string;
  message: string;
}

let staffSeq = 0;

describe("Fase 227: grupo de prueba en el admin", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let ownerToken: string;
  let restoreAccess: () => Promise<void>;
  let savedLaunch: string | null;

  // ── Ayudas ─────────────────────────────────────────────────────────────────

  async function readLaunch(
    ctx: TenantContext = CTX_UNO,
  ): Promise<string | null> {
    const [row] = await app.db
      .select({ value: schema.tenantSettings.settingValue })
      .from(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, ACHIEVEMENTS_LAUNCH_SETTING_KEY),
        ),
      )
      .limit(1);
    return row?.value ?? null;
  }

  async function writeLaunch(value: string | null): Promise<void> {
    if (value === null) {
      await app.db
        .delete(schema.tenantSettings)
        .where(
          and(
            tenantWhere(schema.tenantSettings, CTX_UNO),
            eq(
              schema.tenantSettings.settingKey,
              ACHIEVEMENTS_LAUNCH_SETTING_KEY,
            ),
          ),
        );
      return;
    }
    await app.db
      .insert(schema.tenantSettings)
      .values(
        tenantValues(CTX_UNO, {
          settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
          settingValue: value,
        }),
      )
      .onDuplicateKeyUpdate({ set: { settingValue: value } });
  }

  /** «Hoy» de las sedes activas del gimnasio, y de ahí el más temprano (como el servicio). */
  async function expectedLaunchToday(): Promise<string> {
    const rows = await app.db
      .selectDistinct({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_UNO),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      );
    const todays = rows
      .map((row) => row.timezone)
      .filter((tz): tz is string => typeof tz === "string" && tz !== "")
      .map((tz) => todayInTz(tz));
    return launchDateOf(todays, todayInTz(DEFAULT_TENANT_TIMEZONE));
  }

  /** Las fechas de estreno aceptables: «hoy» antes y después del pedido (cruce de medianoche). */
  async function launchAfter(run: () => Promise<void>): Promise<{
    actual: string | null;
    accepted: string[];
  }> {
    const before = await expectedLaunchToday();
    await run();
    const after = await expectedLaunchToday();
    return { actual: await readLaunch(), accepted: [before, after] };
  }

  async function staffToken(role: string): Promise<string> {
    staffSeq += 1;
    const email = `staff-share-access-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Acceso${staffSeq}`,
      role,
      branchId,
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  async function staffWithId(
    role: string,
  ): Promise<{ id: number; token: string }> {
    staffSeq += 1;
    const email = `staff-share-access-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    const id = await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Acceso${staffSeq}`,
      role,
      branchId,
    });
    return { id, token: await getAuthToken(app, email, STAFF_PASSWORD) };
  }

  async function newMember(label: string) {
    return createTestMember(app, {
      branchId,
      firstName: `Alumno${label}`,
      lastName: `Prueba${label}`,
    });
  }

  async function memberDni(id: number): Promise<string | null> {
    const [row] = await app.db
      .select({ dni: schema.users.dni })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, CTX_UNO), eq(schema.users.id, id)))
      .limit(1);
    return row?.dni ?? null;
  }

  async function ver(token: string | null) {
    return app.inject({
      method: "GET",
      url: URL_ACCESS,
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    });
  }

  async function guardar(token: string, payload: unknown) {
    return app.inject({
      method: "PUT",
      url: URL_ACCESS,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as Record<string, unknown>,
    });
  }

  // ── Armado ─────────────────────────────────────────────────────────────────

  beforeAll(async () => {
    app = await createTestApp();
    // Se guarda el estado original UNA vez y se restaura al final.
    savedLaunch = null;
    await cleanAllTestData(app);
    savedLaunch = await readLaunch();
    restoreAccess = await closeShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    await setShareAccessRows(app, CTX_UNO, { open: null, testGroup: null });
    await writeLaunch(null);
    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_UNO),
          eq(schema.branches.isActive, true),
        ),
      )
      .limit(1);
    expect(branch, "el gimnasio 1 no tiene sedes activas").toBeDefined();
    branchId = branch.id;
    ownerToken = await staffToken("owner");
  });

  afterAll(async () => {
    await restoreAccess();
    await writeLaunch(savedLaunch);
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  // ── Casos ──────────────────────────────────────────────────────────────────

  it("(0) sin token: 401 en las dos rutas", async () => {
    expect((await ver(null)).statusCode).toBe(401);
    const put = await app.inject({
      method: "PUT",
      url: URL_ACCESS,
      payload: { open: true },
    });
    expect(put.statusCode).toBe(401);
    expect((await readShareAccessRows(app)).open).toBeNull();
  });

  it("(1) el dueño ve el estado cerrado: open false, sin alumnos y sin claves extra", async () => {
    const res = await ver(ownerToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ open: false, members: [] });
    expect(Object.keys(res.json() as AccessBody).sort()).toEqual([
      "members",
      "open",
    ]);
  });

  it("(1b) el admin también puede leer y guardar", async () => {
    const adminToken = await getAuthToken(
      app,
      "admin@test.com",
      "adminpass123",
    );
    const member = await newMember("Adm");
    expect((await ver(adminToken)).statusCode).toBe(200);
    const put = await guardar(adminToken, { userIds: [member.id] });
    expect(put.statusCode).toBe(200);
    expect((put.json() as AccessBody).members.map((m) => m.id)).toEqual([
      member.id,
    ]);
  });

  it("(2) guarda dos alumnos, los devuelve con nombre y DNI, y deja el JSON ordenado", async () => {
    const a = await newMember("A");
    const b = await newMember("B");
    const put = await guardar(ownerToken, { userIds: [b.id, a.id] });
    expect(put.statusCode).toBe(200);
    const body = put.json() as AccessBody;
    expect(body.open).toBe(false);
    expect(body.members).toHaveLength(2);
    const byId = new Map(body.members.map((m) => [m.id, m]));
    expect(byId.get(a.id)).toEqual({
      id: a.id,
      firstName: "AlumnoA",
      lastName: "PruebaA",
      dni: await memberDni(a.id),
    });
    expect(byId.get(b.id)?.firstName).toBe("AlumnoB");
    expect(byId.get(b.id)?.dni).toBe(await memberDni(b.id));
    // Orden por apellido: PruebaA antes que PruebaB.
    expect(body.members.map((m) => m.id)).toEqual([a.id, b.id]);

    const get = await ver(ownerToken);
    expect((get.json() as AccessBody).members.map((m) => m.id)).toEqual([
      a.id,
      b.id,
    ]);
    const sorted = [a.id, b.id].sort((x, y) => x - y);
    expect((await readShareAccessRows(app)).testGroup).toBe(
      JSON.stringify(sorted),
    );
  });

  it("(3) un id de staff da 400 y no cambia la lista guardada", async () => {
    const a = await newMember("A");
    await guardar(ownerToken, { userIds: [a.id] });
    const guardada = (await readShareAccessRows(app)).testGroup;
    const staff = await staffWithId("coach");

    const put = await guardar(ownerToken, { userIds: [a.id, staff.id] });
    expect(put.statusCode).toBe(400);
    expect((await readShareAccessRows(app)).testGroup).toBe(guardada);
    expect(
      ((await ver(ownerToken)).json() as AccessBody).members.map((m) => m.id),
    ).toEqual([a.id]);
  });

  it("(3b) un id que no existe da 400 y no escribe ni el interruptor", async () => {
    const a = await newMember("A");
    const put = await guardar(ownerToken, {
      open: true,
      userIds: [a.id, a.id + 1_000_000],
    });
    expect(put.statusCode).toBe(400);
    const rows = await readShareAccessRows(app);
    expect(rows.open).toBeNull();
    expect(rows.testGroup).toBeNull();
    expect(await readLaunch()).toBeNull();
  });

  it("(4) un alumno del segundo gimnasio da 400 y no se guarda", async () => {
    const put = await guardar(ownerToken, {
      userIds: [gym2.socios[0].id],
    });
    expect(put.statusCode).toBe(400);
    expect((put.json() as ErrorBody).message).toBe(
      "Hay alumnos que no son de este gimnasio",
    );
    expect((await readShareAccessRows(app)).testGroup).toBeNull();
  });

  // Las claves extra NO dan 400: Fastify arma Ajv con `removeAdditional`, así que con
  // `additionalProperties: false` la clave de más se descarta antes de llegar al servicio (nunca se
  // guarda). Por eso `{ open: true, otraCosa: 1 }` no va en esta lista: es un pedido válido.
  it("(5) el schema rechaza el pedido vacío, los repetidos y lo que no son enteros", async () => {
    const a = await newMember("A");
    for (const payload of [
      {},
      { userIds: [a.id, a.id] },
      { userIds: [1.5] },
      { userIds: [0] },
      { userIds: ["x"] },
      { open: "si" },
      { userIds: Array.from({ length: 201 }, (_, i) => i + 1) },
    ]) {
      const res = await guardar(ownerToken, payload);
      expect(res.statusCode, JSON.stringify(payload).slice(0, 60)).toBe(400);
    }
    const rows = await readShareAccessRows(app);
    expect(rows.open).toBeNull();
    expect(rows.testGroup).toBeNull();
  });

  it("(6) coach, admin_sede y alumno reciben 403 en GET y PUT y no cambian nada", async () => {
    const a = await newMember("A");
    const member = await newMember("Z");
    const tokens = [
      await staffToken("coach"),
      await staffToken("admin_sede"),
      member.token,
    ];
    for (const token of tokens) {
      const get = await ver(token);
      expect(get.statusCode).toBe(403);
      const put = await guardar(token, { open: true, userIds: [a.id] });
      expect(put.statusCode).toBe(403);
    }
    const rows = await readShareAccessRows(app);
    expect(rows.open).toBeNull();
    expect(rows.testGroup).toBeNull();
    expect(await readLaunch()).toBeNull();
  });

  it("(7) abrir a todos mueve el estreno a «hoy» (el de la zona más temprana)", async () => {
    await writeLaunch(addDays(todayInTz(DEFAULT_TENANT_TIMEZONE), -30));
    let body: AccessBody | null = null;
    const { actual, accepted } = await launchAfter(async () => {
      const put = await guardar(ownerToken, { open: true });
      expect(put.statusCode).toBe(200);
      body = put.json() as AccessBody;
    });
    expect(body).not.toBeNull();
    expect((body as unknown as AccessBody).open).toBe(true);
    expect((await readShareAccessRows(app)).open).toBe("1");
    expect(actual).not.toBeNull();
    expect(accepted).toContain(actual);
  });

  it("(8) con el interruptor ya abierto, otro `open: true` NO mueve el estreno", async () => {
    await setShareAccessRows(app, CTX_UNO, { open: "1" });
    const hace3 = addDays(todayInTz(DEFAULT_TENANT_TIMEZONE), -3);
    await writeLaunch(hace3);
    const put = await guardar(ownerToken, { open: true });
    expect(put.statusCode).toBe(200);
    expect((put.json() as AccessBody).open).toBe(true);
    expect(await readLaunch()).toBe(hace3);
  });

  it("(9) apagar el interruptor no mueve el estreno", async () => {
    await setShareAccessRows(app, CTX_UNO, { open: "1" });
    const hace3 = addDays(todayInTz(DEFAULT_TENANT_TIMEZONE), -3);
    await writeLaunch(hace3);
    const put = await guardar(ownerToken, { open: false });
    expect(put.statusCode).toBe(200);
    expect((put.json() as AccessBody).open).toBe(false);
    expect((await readShareAccessRows(app)).open).toBe("0");
    expect(await readLaunch()).toBe(hace3);
  });

  it("(9b) apagar y volver a encender mueve el estreno otra vez (reabrir es abrir)", async () => {
    await setShareAccessRows(app, CTX_UNO, { open: "1" });
    await guardar(ownerToken, { open: false });
    await writeLaunch(addDays(todayInTz(DEFAULT_TENANT_TIMEZONE), -3));
    const { actual, accepted } = await launchAfter(async () => {
      expect((await guardar(ownerToken, { open: true })).statusCode).toBe(200);
    });
    expect(accepted).toContain(actual);
  });

  it("(10) el segundo gimnasio no ve la lista ni el interruptor del primero", async () => {
    const a = await newMember("A");
    await guardar(ownerToken, { open: true, userIds: [a.id] });

    const res = await app.inject({
      method: "GET",
      url: URL_ACCESS,
      headers: { authorization: `Bearer ${gym2.adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ open: false, members: [] });

    // Y lo que guarda el segundo gimnasio queda en SU gimnasio.
    const put = await app.inject({
      method: "PUT",
      url: URL_ACCESS,
      headers: { authorization: `Bearer ${gym2.adminToken}` },
      payload: { userIds: [gym2.socios[0].id] },
    });
    expect(put.statusCode).toBe(200);
    const propio = await readShareAccessRows(app, { tenantId: TENANT_DOS });
    expect(propio.testGroup).toBe(JSON.stringify([gym2.socios[0].id]));
    const primero = await readShareAccessRows(app);
    expect(primero.testGroup).toBe(JSON.stringify([a.id]));
    expect(primero.open).toBe("1");
  });

  it("(10b) el segundo gimnasio no puede meter un alumno del primero", async () => {
    const a = await newMember("A");
    const put = await app.inject({
      method: "PUT",
      url: URL_ACCESS,
      headers: { authorization: `Bearer ${gym2.adminToken}` },
      payload: { userIds: [a.id] },
    });
    expect(put.statusCode).toBe(400);
    expect(
      (await readShareAccessRows(app, { tenantId: TENANT_DOS })).testGroup,
    ).toBeNull();
  });

  it("(11) cerrado, un solo PUT con open y userIds deja las tres cosas guardadas", async () => {
    const a = await newMember("A");
    await writeLaunch(addDays(todayInTz(DEFAULT_TENANT_TIMEZONE), -30));
    let body: AccessBody | null = null;
    const { actual, accepted } = await launchAfter(async () => {
      const put = await guardar(ownerToken, { open: true, userIds: [a.id] });
      expect(put.statusCode).toBe(200);
      body = put.json() as AccessBody;
    });
    const view = body as unknown as AccessBody;
    expect(view.open).toBe(true);
    expect(view.members.map((m) => m.id)).toEqual([a.id]);
    const rows = await readShareAccessRows(app);
    expect(rows.open).toBe("1");
    expect(rows.testGroup).toBe(JSON.stringify([a.id]));
    expect(accepted).toContain(actual);
  });
});
