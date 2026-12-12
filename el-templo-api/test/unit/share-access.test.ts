/**
 * Fase 227, plan 01: grupo de prueba de compartir (D-13, D-14, D-17).
 *
 * Reglas puras (`parseShareAccess`, `isShareEnabledFor`, `isTestGroupExempt`) y la forma de la
 * lectura y la escritura contra un `fakeDb` que anota las llamadas. El `fakeDb` NO evalúa el
 * `where`: que la consulta filtre por gimnasio lo prueba la integración contra MySQL.
 */

import { describe, expect, it } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../src/db/schema";
import type { TenantContext } from "../../src/modules/shared/tenant";
import {
  CLOSED_SHARE_ACCESS,
  SHARE_OPEN_SETTING_KEY,
  SHARE_TEST_GROUP_MAX,
  SHARE_TEST_GROUP_SETTING_KEY,
  isShareEnabledFor,
  isTestGroupExempt,
  parseShareAccess,
  readShareAccess,
  writeShareAccess,
} from "../../src/modules/share/access";

const ctx = { tenantId: 7 } as unknown as TenantContext;

function row(settingKey: string, settingValue: string) {
  return { settingKey, settingValue };
}

function distinctIds(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

interface InsertCall {
  values: Record<string, unknown>;
  onDuplicate: { set: Record<string, unknown> } | null;
}

/** `fakeDb` mínimo: `select().from().where()` devuelve las filas; `insert()` anota. */
function fakeDb(opts: { rows?: unknown[]; selectError?: Error } = {}) {
  const selects: number[] = [];
  const inserts: InsertCall[] = [];
  const db = {
    select: () => {
      selects.push(1);
      return {
        from: () => ({
          where: async () => {
            if (opts.selectError) throw opts.selectError;
            return opts.rows ?? [];
          },
        }),
      };
    },
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        const call: InsertCall = { values, onDuplicate: null };
        inserts.push(call);
        return {
          onDuplicateKeyUpdate: async (arg: {
            set: Record<string, unknown>;
          }) => {
            call.onDuplicate = arg;
          },
        };
      },
    }),
  } as unknown as MySql2Database<typeof schema>;
  return { db, selects, inserts };
}

describe("Fase 227: grupo de prueba de compartir", () => {
  describe("claves y tope", () => {
    it("usa dos claves `share.*` por gimnasio y un tope de 200", () => {
      expect(SHARE_OPEN_SETTING_KEY).toBe("share.open_to_all");
      expect(SHARE_TEST_GROUP_SETTING_KEY).toBe("share.test_group");
      expect(SHARE_TEST_GROUP_MAX).toBe(200);
    });

    it("el acceso cerrado está congelado y no deja pasar a nadie", () => {
      expect(CLOSED_SHARE_ACCESS).toEqual({ open: false, testUserIds: [] });
      expect(Object.isFrozen(CLOSED_SHARE_ACCESS)).toBe(true);
      expect(isShareEnabledFor(CLOSED_SHARE_ACCESS, 1)).toBe(false);
    });
  });

  describe("parseShareAccess: cerrado por defecto (T-227-01)", () => {
    it("sin filas: cerrado y sin grupo", () => {
      expect(parseShareAccess([])).toEqual({ open: false, testUserIds: [] });
    });

    it("open_to_all es true SOLO con el valor exacto «1»", () => {
      const open = (v: string) =>
        parseShareAccess([row(SHARE_OPEN_SETTING_KEY, v)]).open;
      expect(open("1")).toBe(true);
      for (const raro of ["0", "true", "", "1 ", " 1", "11", "yes", "01"]) {
        expect(open(raro)).toBe(false);
      }
    });

    it("test_group: ordena, saca repetidos y deja solo enteros seguros positivos", () => {
      const ids = (v: string) =>
        parseShareAccess([row(SHARE_TEST_GROUP_SETTING_KEY, v)]).testUserIds;
      expect(ids("[3,1,3,2]")).toEqual([1, 2, 3]);
      expect(ids('[1,"2",-4,0,1.5,9007199254740993]')).toEqual([1]);
      expect(ids("[null,true,[7],{}]")).toEqual([]);
    });

    it("test_group roto o que no es una lista da lista vacía", () => {
      const ids = (v: string) =>
        parseShareAccess([row(SHARE_TEST_GROUP_SETTING_KEY, v)]).testUserIds;
      expect(ids("no es json")).toEqual([]);
      expect(ids('{"a":1}')).toEqual([]);
      expect(ids("")).toEqual([]);
      expect(ids("7")).toEqual([]);
      expect(ids('"[1,2]"')).toEqual([]);
    });

    it("test_group con 250 ids distintos se corta en 200 (los menores)", () => {
      const raw = JSON.stringify(distinctIds(250).reverse());
      const ids = parseShareAccess([
        row(SHARE_TEST_GROUP_SETTING_KEY, raw),
      ]).testUserIds;
      expect(ids).toHaveLength(SHARE_TEST_GROUP_MAX);
      expect(ids[0]).toBe(1);
      expect(ids[199]).toBe(200);
    });

    it("una clave ajena no cambia nada y las dos claves conviven", () => {
      const parsed = parseShareAccess([
        row("share.otra_cosa", "1"),
        row(SHARE_OPEN_SETTING_KEY, "1"),
        row(SHARE_TEST_GROUP_SETTING_KEY, "[4,2]"),
      ]);
      expect(parsed).toEqual({ open: true, testUserIds: [2, 4] });
      expect(parseShareAccess([row("share.otra_cosa", "1")])).toEqual({
        open: false,
        testUserIds: [],
      });
    });
  });

  describe("isShareEnabledFor (D-13, D-15)", () => {
    it("abierto a todos: comparte cualquiera", () => {
      const access = { open: true, testUserIds: [] };
      expect(isShareEnabledFor(access, 1)).toBe(true);
      expect(isShareEnabledFor(access, 999)).toBe(true);
    });

    it("cerrado con grupo: solo los del grupo", () => {
      const access = { open: false, testUserIds: [5] };
      expect(isShareEnabledFor(access, 5)).toBe(true);
      expect(isShareEnabledFor(access, 6)).toBe(false);
    });

    it("cerrado y sin grupo: nadie", () => {
      expect(isShareEnabledFor({ open: false, testUserIds: [] }, 5)).toBe(
        false,
      );
    });
  });

  describe("isTestGroupExempt: la invitación es para todos (D-14, T-227-03)", () => {
    it("sin pieza y la pieza `invite` quedan exentas", () => {
      expect(isTestGroupExempt(null)).toBe(true);
      expect(isTestGroupExempt("invite")).toBe(true);
    });

    it("toda otra pieza (y el vacío) NO está exenta", () => {
      for (const kind of [
        "week",
        "month",
        "year",
        "achievement",
        "",
        "Invite",
      ]) {
        expect(isTestGroupExempt(kind)).toBe(false);
      }
    });
  });

  describe("readShareAccess", () => {
    it("hace UNA sola consulta y devuelve lo parseado", async () => {
      const { db, selects } = fakeDb({
        rows: [
          row(SHARE_OPEN_SETTING_KEY, "1"),
          row(SHARE_TEST_GROUP_SETTING_KEY, "[9,8]"),
        ],
      });
      await expect(readShareAccess(db, ctx)).resolves.toEqual({
        open: true,
        testUserIds: [8, 9],
      });
      expect(selects).toHaveLength(1);
    });

    it("sin filas: cerrado", async () => {
      const { db } = fakeDb({ rows: [] });
      await expect(readShareAccess(db, ctx)).resolves.toEqual({
        open: false,
        testUserIds: [],
      });
    });

    it("si la consulta falla, la promesa rechaza (nunca devuelve abierto)", async () => {
      const { db } = fakeDb({ selectError: new Error("base caída") });
      await expect(readShareAccess(db, ctx)).rejects.toThrow("base caída");
    });
  });

  describe("writeShareAccess", () => {
    it("open: true guarda «1» con el gimnasio del ctx y pisa si ya había", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, { open: true });
      expect(inserts).toHaveLength(1);
      expect(inserts[0].values).toMatchObject({
        tenantId: 7,
        settingKey: SHARE_OPEN_SETTING_KEY,
        settingValue: "1",
      });
      expect(inserts[0].onDuplicate).toEqual({ set: { settingValue: "1" } });
    });

    it("open: false guarda «0»", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, { open: false });
      expect(inserts[0].values).toMatchObject({ settingValue: "0" });
    });

    it("testUserIds se guarda limpio: sin repetidos y ordenado", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, { testUserIds: [3, 1, 3] });
      expect(inserts).toHaveLength(1);
      expect(inserts[0].values).toMatchObject({
        tenantId: 7,
        settingKey: SHARE_TEST_GROUP_SETTING_KEY,
        settingValue: "[1,3]",
      });
      expect(inserts[0].onDuplicate).toEqual({
        set: { settingValue: "[1,3]" },
      });
    });

    it("con las dos claves escribe dos filas", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, { open: true, testUserIds: [2] });
      expect(inserts.map((i) => i.values.settingKey).sort()).toEqual([
        SHARE_OPEN_SETTING_KEY,
        SHARE_TEST_GROUP_SETTING_KEY,
      ]);
    });

    it("sin open ni testUserIds no escribe nada", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, {});
      expect(inserts).toHaveLength(0);
    });

    it("200 ids distintos entran; 201 rechaza sin escribir", async () => {
      const ok = fakeDb();
      await writeShareAccess(ok.db, ctx, {
        testUserIds: distinctIds(SHARE_TEST_GROUP_MAX),
      });
      expect(ok.inserts).toHaveLength(1);

      const bad = fakeDb();
      await expect(
        writeShareAccess(bad.db, ctx, {
          testUserIds: distinctIds(SHARE_TEST_GROUP_MAX + 1),
        }),
      ).rejects.toThrow(Error);
      expect(bad.inserts).toHaveLength(0);
    });

    it("201 ids con repetidos que quedan en 200 distintos no rechaza", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, {
        testUserIds: [...distinctIds(SHARE_TEST_GROUP_MAX), 1, 2],
      });
      expect(inserts).toHaveLength(1);
    });

    it("lo escrito vuelve igual al leerlo (ida y vuelta con parseShareAccess)", async () => {
      const { db, inserts } = fakeDb();
      await writeShareAccess(db, ctx, { open: true, testUserIds: [9, 4, 9] });
      const rows = inserts.map((i) =>
        row(String(i.values.settingKey), String(i.values.settingValue)),
      );
      expect(parseShareAccess(rows)).toEqual({
        open: true,
        testUserIds: [4, 9],
      });
    });
  });
});
