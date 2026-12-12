/**
 * Fase 227, plan 01 (D-16): la escritura forzada de la fecha de estreno.
 *
 * `setAchievementsLaunchDate` es el segundo escritor de `achievements.launch_date`: el admin lo
 * usa el día que abre compartir a todos, y PISA. El primero (`ensureAchievementsLaunchDate`, el
 * tick) sigue sin pisar. El `fakeDb` anota las llamadas; no evalúa el `where`.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../src/db/schema";
import type { TenantContext } from "../../src/modules/shared/tenant";
import {
  ACHIEVEMENTS_LAUNCH_SETTING_KEY,
  setAchievementsLaunchDate,
} from "../../src/modules/share/achievement-launch";

const ctx = { tenantId: 7 } as unknown as TenantContext;

interface InsertCall {
  values: Record<string, unknown>;
  onDuplicate: { set: Record<string, unknown> } | null;
}

/** Guarda lo insertado y lo devuelve al leer, como lo haría la fila de `tenant_settings`. */
function fakeDb() {
  const inserts: InsertCall[] = [];
  let stored: string | null = null;
  let selects = 0;
  const db = {
    select: () => {
      selects += 1;
      return {
        from: () => ({
          where: () => ({
            limit: async () =>
              stored === null ? [] : [{ settingValue: stored }],
          }),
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
            stored = String(arg.set.settingValue ?? values.settingValue);
          },
        };
      },
    }),
  } as unknown as MySql2Database<typeof schema>;
  return { db, inserts, selectCount: () => selects };
}

describe("Fase 227: estreno forzado de las hazañas (D-16)", () => {
  it("inserta la fecha con el gimnasio del ctx y PISA si ya había una", async () => {
    const { db, inserts } = fakeDb();
    const result = await setAchievementsLaunchDate(db, ctx, "2026-12-15");
    expect(result).toBe("2026-12-15");
    expect(inserts).toHaveLength(1);
    expect(inserts[0].values).toMatchObject({
      tenantId: 7,
      settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
      settingValue: "2026-12-15",
    });
    expect(ACHIEVEMENTS_LAUNCH_SETTING_KEY).toBe("achievements.launch_date");
    expect(inserts[0].onDuplicate).toEqual({
      set: { settingValue: "2026-12-15" },
    });
  });

  it("rechaza una fecha inexistente o con otro formato sin tocar la base", async () => {
    for (const bad of ["2026-02-30", "15/12/2026", "", "2026-1-5", "mañana"]) {
      const { db, inserts, selectCount } = fakeDb();
      await expect(setAchievementsLaunchDate(db, ctx, bad)).rejects.toThrow(
        "Fecha de estreno inválida",
      );
      expect(inserts).toHaveLength(0);
      expect(selectCount()).toBe(0);
    }
  });
});

describe("fuente de achievement-launch.ts", () => {
  const text = readFileSync(
    resolve(__dirname, "../../src/modules/share/achievement-launch.ts"),
    "utf8",
  );

  it("conserva ensureAchievementsLaunchDate sin pisar (reasigna su propia clave)", () => {
    expect(text).toContain(
      "export async function ensureAchievementsLaunchDate",
    );
    expect(text).toMatch(
      /set:\s*\{\s*settingKey:\s*ACHIEVEMENTS_LAUNCH_SETTING_KEY\s*\}/,
    );
  });

  it("exporta la escritura forzada", () => {
    expect(text).toContain("export async function setAchievementsLaunchDate");
  });
});
