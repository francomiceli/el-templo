/**
 * Unit de `resolveSharingViewer` (fase 227, plan 02): la ramificación del grupo de prueba.
 *
 * El `fakeDb` NO evalúa el `where`: ventanas y tenancy solo las prueba la integración contra
 * MySQL (`test/share/access.test.ts`, plan 02b). Acá se prueba lo que SÍ es lógica del servicio:
 *   - D-14: la invitación y el pedido sin pieza pasan SIEMPRE y ni siquiera leen el acceso.
 *   - D-13: cerrado por defecto; solo el valor exacto "1" o estar en la lista abre.
 *   - 223 D-20: el menor corta antes que la lista de prueba.
 *   - un error leyendo el acceso se propaga: nunca abre.
 */
import { describe, it, expect } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../src/db/schema";
import { resolveSharingViewer } from "../../src/modules/share/service";

type Db = MySql2Database<typeof schema>;

interface FakeDb {
  db: Db;
  /** Cuántas consultas se hicieron. */
  selects: () => number;
}

/** Cada `select()` toma el próximo resultado de la cola; un `Error` en la cola rechaza. */
function fakeDb(queue: Array<unknown[] | Error>): FakeDb {
  let taken = 0;
  const chain = () => {
    const result = queue[taken];
    taken += 1;
    const self: Record<string, unknown> = {};
    for (const name of ["from", "leftJoin", "where", "limit"]) {
      self[name] = () => self;
    }
    self.then = (
      resolve: (value: unknown) => unknown,
      reject: (reason: unknown) => unknown,
    ) =>
      result instanceof Error
        ? Promise.reject(result).then(resolve, reject)
        : Promise.resolve(result ?? []).then(resolve, reject);
    return self;
  };
  const db = { select: chain } as unknown as Db;
  return { db, selects: () => taken };
}

const CTX = { tenantId: 1 };
const MEMBER = { userId: 501, role: "member" };

const ADULT_ROW = [
  { dateOfBirth: null, branchId: 7, timezone: null, country: "AR" },
];
const MINOR_ROW = [
  {
    dateOfBirth: `${new Date().getFullYear() - 10}-01-01`,
    branchId: 7,
    timezone: null,
    country: "AR",
  },
];

function accessRows(open: string | null, group: number[] | string | null) {
  const rows: Array<{ settingKey: string; settingValue: string }> = [];
  if (open !== null) {
    rows.push({ settingKey: "share.open_to_all", settingValue: open });
  }
  if (group !== null) {
    rows.push({
      settingKey: "share.test_group",
      settingValue: typeof group === "string" ? group : JSON.stringify(group),
    });
  }
  return rows;
}

describe("resolveSharingViewer (fase 227, D-13 y D-14)", () => {
  it("D-14: la invitación pasa con el acceso cerrado y no lee el acceso", async () => {
    const { db, selects } = fakeDb([ADULT_ROW, accessRows(null, null)]);
    const viewer = await resolveSharingViewer(db, CTX, MEMBER, "invite");
    expect(viewer).not.toBeNull();
    expect(selects()).toBe(1);
  });

  it("D-14: el pedido sin pieza pasa con el acceso cerrado y no lee el acceso", async () => {
    const { db, selects } = fakeDb([ADULT_ROW, accessRows(null, null)]);
    const viewer = await resolveSharingViewer(db, CTX, MEMBER, null);
    expect(viewer).not.toBeNull();
    expect(selects()).toBe(1);
  });

  it("D-14: la invitación pasa aunque la lista de prueba exista y no incluya al alumno", async () => {
    const { db } = fakeDb([ADULT_ROW, accessRows("0", [999])]);
    expect(
      await resolveSharingViewer(db, CTX, MEMBER, "invite"),
    ).not.toBeNull();
  });

  it("D-13: cualquier otra pieza con el acceso cerrado da null", async () => {
    for (const kind of [
      "week",
      "month",
      "year",
      "achievement",
      "desconocida",
    ]) {
      const { db, selects } = fakeDb([ADULT_ROW, accessRows(null, null)]);
      expect(
        await resolveSharingViewer(db, CTX, MEMBER, kind),
        kind,
      ).toBeNull();
      expect(selects(), kind).toBe(2);
    }
  });

  it("D-13: el alumno que está en la lista de prueba comparte", async () => {
    const { db } = fakeDb([ADULT_ROW, accessRows(null, [12, 501, 900])]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "week")).not.toBeNull();
  });

  it("D-13: otro alumno que no está en la lista no comparte", async () => {
    const { db } = fakeDb([ADULT_ROW, accessRows(null, [12, 900])]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "week")).toBeNull();
  });

  it("D-15: con el interruptor abierto comparte aunque la lista no lo incluya", async () => {
    const { db } = fakeDb([ADULT_ROW, accessRows("1", [900])]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "month")).not.toBeNull();
  });

  it("solo el valor exacto «1» abre: «true» o «0» no abren", async () => {
    for (const value of ["true", "0", "", "yes"]) {
      const { db } = fakeDb([ADULT_ROW, accessRows(value, null)]);
      expect(
        await resolveSharingViewer(db, CTX, MEMBER, "week"),
        value,
      ).toBeNull();
    }
  });

  it("una lista con JSON roto no abre", async () => {
    const { db } = fakeDb([ADULT_ROW, accessRows(null, "[501,")]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "week")).toBeNull();
  });

  it("223 D-20: un menor en la lista de prueba no comparte y no se lee el acceso", async () => {
    const { db, selects } = fakeDb([MINOR_ROW, accessRows("1", [501])]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "week")).toBeNull();
    expect(selects()).toBe(1);
  });

  it("un menor no recibe ni siquiera la invitación (el menor corta primero)", async () => {
    const { db } = fakeDb([MINOR_ROW]);
    expect(await resolveSharingViewer(db, CTX, MEMBER, "invite")).toBeNull();
  });

  it("quien no es alumno no comparte y no se consulta nada", async () => {
    const { db, selects } = fakeDb([ADULT_ROW, accessRows("1", null)]);
    const coach = { userId: 501, role: "coach" };
    expect(await resolveSharingViewer(db, CTX, coach, "week")).toBeNull();
    expect(selects()).toBe(0);
  });

  it("un error de la base al leer el acceso se propaga: nunca abre", async () => {
    const { db } = fakeDb([ADULT_ROW, new Error("ER_LOCK_DEADLOCK")]);
    await expect(resolveSharingViewer(db, CTX, MEMBER, "week")).rejects.toThrow(
      "ER_LOCK_DEADLOCK",
    );
  });

  it("el error de la base no afecta a la invitación (no la lee)", async () => {
    const { db } = fakeDb([ADULT_ROW, new Error("ER_LOCK_DEADLOCK")]);
    expect(
      await resolveSharingViewer(db, CTX, MEMBER, "invite"),
    ).not.toBeNull();
  });
});
