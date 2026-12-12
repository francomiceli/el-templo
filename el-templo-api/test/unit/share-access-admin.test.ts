/**
 * Fase 227, plan 03: servicio del admin del grupo de prueba (D-15, D-16).
 *
 * El `fakeDb` anota cada insert EN ORDEN y puede hacer rechazar el de una clave. NO evalúa el
 * `where`: tenancy y rol de la consulta de alumnos los prueba la integración contra MySQL.
 */

import { describe, expect, it } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as realSchema from "../../src/db/schema";
import type { TenantContext } from "../../src/modules/shared/tenant";
import {
  getShareAccessView,
  updateShareAccess,
} from "../../src/modules/share/access-admin";
import { SHARE_TEST_GROUP_MAX } from "../../src/modules/share/access";

const ctx = { tenantId: 7 } as unknown as TenantContext;

const LAUNCH_KEY = "achievements.launch_date";
const OPEN_KEY = "share.open_to_all";
const GROUP_KEY = "share.test_group";

interface FakeOptions {
  /** Filas de `tenant_settings` (acceso) que ve `readShareAccess`. */
  settings?: Array<{ settingKey: string; settingValue: string }>;
  /** Zonas de las sedes activas. */
  zones?: Array<string | null>;
  /** Alumnos que devuelve la consulta de `users`. */
  members?: Array<{
    id: number;
    firstName: string | null;
    lastName: string | null;
    dni: string | null;
  }>;
  /** Clave de `tenant_settings` cuyo insert rechaza. */
  failInsertOf?: string;
}

function fakeDb(opts: FakeOptions = {}) {
  const inserted: string[] = [];
  const values: Record<string, string> = {};
  const usersQueries: number[] = [];

  const rowsFor = (table: unknown): unknown[] => {
    if (table === realSchema.tenantSettings) return opts.settings ?? [];
    if (table === realSchema.users) {
      usersQueries.push(1);
      return opts.members ?? [];
    }
    return [];
  };

  const select = () => ({
    from: (table: unknown) => ({
      where: () => {
        const rows = rowsFor(table);
        const promise = Promise.resolve(rows);
        return Object.assign(promise, {
          orderBy: async () => rows,
          // `readAchievementsLaunchDate` (lectura del estreno recién escrito).
          limit: async () =>
            values[LAUNCH_KEY] === undefined
              ? []
              : [{ settingValue: values[LAUNCH_KEY] }],
        });
      },
    }),
  });

  const selectDistinct = () => ({
    from: () => ({
      where: async () => (opts.zones ?? []).map((timezone) => ({ timezone })),
    }),
  });

  const insert = () => ({
    values: (row: { settingKey: string; settingValue: string }) => ({
      onDuplicateKeyUpdate: async () => {
        if (opts.failInsertOf === row.settingKey) {
          throw new Error("escritura rechazada");
        }
        inserted.push(row.settingKey);
        values[row.settingKey] = row.settingValue;
      },
    }),
  });

  const db = { select, selectDistinct, insert } as unknown as MySql2Database<
    typeof realSchema
  >;
  return { db, inserted, values, usersQueries };
}

const log = { info: () => undefined };

/** Un instante en que Buenos Aires todavía está en el día D y Auckland ya en D+1. */
const NOW = new Date("2026-06-15T20:00:00Z");
const BUENOS_AIRES = "America/Argentina/Buenos_Aires";
const AUCKLAND = "Pacific/Auckland";

describe("Fase 227: grupo de prueba en el admin", () => {
  describe("getShareAccessView", () => {
    it("sin ids guardados devuelve la lista vacía sin consultar `users`", async () => {
      const { db, usersQueries } = fakeDb({
        settings: [{ settingKey: OPEN_KEY, settingValue: "0" }],
      });
      const view = await getShareAccessView(db, ctx);
      expect(view).toEqual({ open: false, members: [] });
      expect(usersQueries).toHaveLength(0);
    });

    it("con ids consulta `users` y devuelve los alumnos", async () => {
      const member = {
        id: 5,
        firstName: "Ana",
        lastName: "Paz",
        dni: "123",
      };
      const { db, usersQueries } = fakeDb({
        settings: [
          { settingKey: OPEN_KEY, settingValue: "1" },
          { settingKey: GROUP_KEY, settingValue: "[5]" },
        ],
        members: [member],
      });
      const view = await getShareAccessView(db, ctx);
      expect(view).toEqual({ open: true, members: [member] });
      expect(usersQueries).toHaveLength(1);
    });
  });

  describe("updateShareAccess: el estreno va ANTES de abrir (D-16, T-227-04)", () => {
    it("(a) cerrado: `open: true` escribe el estreno ANTES que el interruptor", async () => {
      const { db, inserted } = fakeDb({ zones: [BUENOS_AIRES] });
      await updateShareAccess(db, log, ctx, { open: true }, NOW);
      const launchAt = inserted.indexOf(LAUNCH_KEY);
      const openAt = inserted.indexOf(OPEN_KEY);
      expect(launchAt).toBeGreaterThanOrEqual(0);
      expect(openAt).toBeGreaterThanOrEqual(0);
      expect(launchAt).toBeLessThan(openAt);
    });

    it("(b) si la escritura del estreno rechaza, la promesa rechaza y NO se abre", async () => {
      const { db, inserted } = fakeDb({
        zones: [BUENOS_AIRES],
        failInsertOf: LAUNCH_KEY,
      });
      await expect(
        updateShareAccess(db, log, ctx, { open: true }, NOW),
      ).rejects.toThrow("escritura rechazada");
      expect(inserted).not.toContain(OPEN_KEY);
      expect(inserted).toEqual([]);
    });

    it("(c) ya abierto: `open: true` no vuelve a mover el estreno", async () => {
      const { db, inserted } = fakeDb({
        settings: [{ settingKey: OPEN_KEY, settingValue: "1" }],
        zones: [BUENOS_AIRES],
      });
      await updateShareAccess(db, log, ctx, { open: true }, NOW);
      expect(inserted).not.toContain(LAUNCH_KEY);
    });

    it("(d) `open: false` no toca el estreno (aunque estuviera abierto)", async () => {
      const { db, inserted, values } = fakeDb({
        settings: [{ settingKey: OPEN_KEY, settingValue: "1" }],
        zones: [BUENOS_AIRES],
      });
      await updateShareAccess(db, log, ctx, { open: false }, NOW);
      expect(inserted).not.toContain(LAUNCH_KEY);
      expect(values[OPEN_KEY]).toBe("0");
    });

    it("(e) con varias zonas, el estreno es el «hoy» más temprano", async () => {
      // Auckland va un día adelante: el más temprano es el de Buenos Aires.
      const { db, values } = fakeDb({ zones: [AUCKLAND, BUENOS_AIRES] });
      await updateShareAccess(db, log, ctx, { open: true }, NOW);
      expect(values[LAUNCH_KEY]).toBe("2026-06-15");

      // El orden de las zonas no cambia el resultado.
      const other = fakeDb({ zones: [BUENOS_AIRES, AUCKLAND] });
      await updateShareAccess(other.db, log, ctx, { open: true }, NOW);
      expect(other.values[LAUNCH_KEY]).toBe("2026-06-15");

      // Y Auckland solo, ya está en el día siguiente.
      const auckland = fakeDb({ zones: [AUCKLAND] });
      await updateShareAccess(auckland.db, log, ctx, { open: true }, NOW);
      expect(auckland.values[LAUNCH_KEY]).toBe("2026-06-16");
    });

    it("(f) sin sedes activas usa la zona por defecto del gimnasio", async () => {
      const { db, values } = fakeDb({ zones: [] });
      await updateShareAccess(db, log, ctx, { open: true }, NOW);
      expect(values[LAUNCH_KEY]).toBe("2026-06-15");
    });
  });

  describe("updateShareAccess: validación de la lista (T-227-10, T-227-11)", () => {
    it("un id que no es alumno de este gimnasio da 400 y no escribe nada", async () => {
      // La consulta devuelve 1 alumno de los 2 pedidos.
      const { db, inserted } = fakeDb({
        members: [{ id: 1, firstName: "A", lastName: "B", dni: null }],
      });
      await expect(
        updateShareAccess(db, log, ctx, { userIds: [1, 2], open: true }, NOW),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Hay alumnos que no son de este gimnasio",
      });
      expect(inserted).toEqual([]);
    });

    it("más de 200 ids da 400 y no escribe nada", async () => {
      const { db, inserted } = fakeDb();
      const ids = Array.from(
        { length: SHARE_TEST_GROUP_MAX + 1 },
        (_, i) => i + 1,
      );
      await expect(
        updateShareAccess(db, log, ctx, { userIds: ids }, NOW),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Son demasiados alumnos de prueba",
      });
      expect(inserted).toEqual([]);
    });

    it("los repetidos se cuentan una sola vez y se guarda la lista ordenada", async () => {
      const { db, values } = fakeDb({
        members: [
          { id: 2, firstName: "A", lastName: "B", dni: null },
          { id: 9, firstName: "C", lastName: "D", dni: null },
        ],
      });
      await updateShareAccess(db, log, ctx, { userIds: [9, 2, 9] }, NOW);
      expect(values[GROUP_KEY]).toBe("[2,9]");
    });

    it("solo guarda las claves que vinieron", async () => {
      const { db, inserted } = fakeDb();
      await updateShareAccess(db, log, ctx, { open: false }, NOW);
      expect(inserted).toEqual([OPEN_KEY]);
    });
  });
});
