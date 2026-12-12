/**
 * Unit tests del registro de proveedores del aviso a pantalla completa (fase 223, plan 07) y de la
 * tanda de avisos (fase 227, plan 07).
 *
 * El orden y el recorte de la tanda los prueba `share-splash-order.test.ts` (función pura). Acá:
 *   - el registro (registrar, quitar, `replaceSplashProviderForTests`);
 *   - la orquestación de `resolveSplashPieces` con proveedores de mentira y un `fakeDb` por cola
 *     (copiado de `share-sharing-viewer.test.ts`): cortes de menor y de acceso, proveedor que
 *     falla, lista o pieza suelta, presentados.
 * El `fakeDb` NO evalúa el `where`: que la consulta de presentados filtre por alumno y gimnasio
 * lo prueba la integración (`test/share/splash-prompt.test.ts`, corre en CI).
 */

import { describe, it, expect, afterEach } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../src/db/schema";
import {
  hasSplashProviders,
  registerSplashProvider,
  replaceSplashProviderForTests,
  resolveSplashPieces,
  type SplashProvider,
} from "../../src/modules/share/splash-providers";
import type { PieceKind, SplashPiece } from "../../src/modules/share/types";

type Db = MySql2Database<typeof schema>;

function piece(kind: PieceKind, ref: number): SplashPiece {
  return {
    kind,
    ref,
    title: "Título",
    subtitle: "Subtítulo",
    content: {
      kicker: "Tu semana",
      hero: { value: "4", unit: "sesiones" },
      exercises: [{ family: "pullUps", unit: "reps", atLeast: 15 }],
      messageLead: "Mirá lo que hice",
    },
  };
}

/** Limpieza de lo que cada caso registra: el registro es de módulo. */
const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

describe("proveedores del aviso de pieza (fase 223)", () => {
  it("sin proveedores registrados, hasSplashProviders es false", () => {
    expect(hasSplashProviders()).toBe(false);
  });

  it("registrar dos veces el mismo tipo lanza y la función devuelta lo quita", () => {
    const provider = async () => null;
    const unregister = registerSplashProvider("week", provider);
    try {
      expect(hasSplashProviders()).toBe(true);
      expect(() => registerSplashProvider("week", provider)).toThrow();
    } finally {
      unregister();
    }
    expect(hasSplashProviders()).toBe(false);
    const again = registerSplashProvider("week", provider);
    again();
  });
});

describe("replaceSplashProviderForTests (fase 227)", () => {
  it("sobre un tipo registrado: pone el nuevo y al restaurar vuelve el original", async () => {
    const original: SplashProvider = async () => piece("achievement", 1);
    const fake: SplashProvider = async () => piece("achievement", 2);
    const unregister = registerSplashProvider("achievement", original);
    cleanups.push(unregister);

    // `registerSplashProvider` lanza: por eso existe el reemplazo.
    expect(() => registerSplashProvider("achievement", fake)).toThrow(
      /ya registrado: achievement/,
    );
    const restore = replaceSplashProviderForTests("achievement", fake);
    expect(await runKind("achievement")).toEqual([piece("achievement", 2)]);

    restore();
    expect(await runKind("achievement")).toEqual([piece("achievement", 1)]);
    expect(hasSplashProviders()).toBe(true);
  });

  it("sobre un tipo sin proveedor: al restaurar el tipo queda sin proveedor", () => {
    expect(hasSplashProviders()).toBe(false);
    const restore = replaceSplashProviderForTests("week", async () => null);
    expect(hasSplashProviders()).toBe(true);
    restore();
    expect(hasSplashProviders()).toBe(false);
  });

  it("restaurar un reemplazo no pisa un registro posterior de otro tipo", () => {
    const restore = replaceSplashProviderForTests("week", async () => null);
    cleanups.push(registerSplashProvider("month", async () => null));
    restore();
    expect(hasSplashProviders()).toBe(true); // `month` sigue
  });
});

// ─── resolveSplashPieces: la orquestación (fase 227, D-05, D-06) ──────────────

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
const OPEN = [{ settingKey: "share.open_to_all", settingValue: "1" }];
const CLOSED: unknown[] = [];

function presentedRows(...keys: Array<[PieceKind, number]>) {
  return keys.map(([pieceKind, pieceRef]) => ({ pieceKind, pieceRef }));
}

interface FakeLog {
  log: FastifyBaseLogger;
  warns: unknown[][];
}

function fakeLog(): FakeLog {
  const warns: unknown[][] = [];
  const log = { warn: (...args: unknown[]) => warns.push(args) };
  return { log: log as unknown as FastifyBaseLogger, warns };
}

/** Pone proveedores de mentira (y los quita al terminar el caso). */
function provide(kind: PieceKind, provider: SplashProvider): void {
  cleanups.push(replaceSplashProviderForTests(kind, provider));
}

/** Corre la tanda de un alumno adulto con acceso abierto y nada presentado. */
async function runKind(kind: PieceKind): Promise<SplashPiece[]> {
  const { db } = fakeDb([ADULT_ROW, OPEN, []]);
  const { log } = fakeLog();
  const all = await resolveSplashPieces(db, log, CTX, 7);
  return all.filter((p) => p.kind === kind);
}

describe("resolveSplashPieces (fase 227, D-05, D-06)", () => {
  it("sin proveedores no consulta la base", async () => {
    const { db, selects } = fakeDb([ADULT_ROW, OPEN, []]);
    expect(await resolveSplashPieces(db, fakeLog().log, CTX, 7)).toEqual([]);
    expect(selects()).toBe(0);
  });

  it("aplana lo que devuelven los proveedores (lista y pieza suelta) y los ordena: hazañas, mes, semana", async () => {
    provide("week", async () => piece("week", 20261207));
    provide("month", async () => [piece("month", 202611)]);
    provide("achievement", async () => [
      piece("achievement", 30),
      piece("achievement", 10),
    ]);
    const { db } = fakeDb([ADULT_ROW, OPEN, []]);

    const out = await resolveSplashPieces(db, fakeLog().log, CTX, 7);
    expect(out.map((p) => `${p.kind}:${p.ref}`)).toEqual([
      "achievement:30",
      "achievement:10",
      "month:202611",
      "week:20261207",
    ]);
  });

  it("un aviso presentado no entra en la tanda (D-07)", async () => {
    provide("week", async () => piece("week", 20261207));
    provide("achievement", async () => [
      piece("achievement", 1),
      piece("achievement", 2),
    ]);
    const { db } = fakeDb([
      ADULT_ROW,
      OPEN,
      presentedRows(["achievement", 1], ["week", 20261207]),
    ]);

    const out = await resolveSplashPieces(db, fakeLog().log, CTX, 7);
    expect(out.map((p) => `${p.kind}:${p.ref}`)).toEqual(["achievement:2"]);
  });

  it("con el año pendiente la tanda es solo el año (A3)", async () => {
    provide("year", async () => piece("year", 20260));
    provide("achievement", async () => [piece("achievement", 1)]);
    provide("month", async () => piece("month", 202611));
    const { db } = fakeDb([ADULT_ROW, OPEN, []]);

    const out = await resolveSplashPieces(db, fakeLog().log, CTX, 7);
    expect(out.map((p) => `${p.kind}:${p.ref}`)).toEqual(["year:20260"]);
  });

  it("un proveedor que lanza se registra y se saltea: los demás aportan igual", async () => {
    provide("week", async () => {
      throw new Error("proveedor roto");
    });
    provide("month", async () => piece("month", 202611));
    const { db } = fakeDb([ADULT_ROW, OPEN, []]);
    const { log, warns } = fakeLog();

    const out = await resolveSplashPieces(db, log, CTX, 7);
    expect(out.map((p) => p.kind)).toEqual(["month"]);
    expect(warns).toHaveLength(1);
  });

  it("un proveedor que devuelve una lista vacía no aporta nada", async () => {
    provide("achievement", async () => []);
    const { db, selects } = fakeDb([ADULT_ROW, OPEN, []]);
    expect(await resolveSplashPieces(db, fakeLog().log, CTX, 7)).toEqual([]);
    // Sin piezas no hace falta leer los presentados.
    expect(selects()).toBe(2);
  });

  it("un menor no recibe nada y los proveedores ni se corren", async () => {
    let calls = 0;
    provide("week", async () => {
      calls += 1;
      return piece("week", 20261207);
    });
    const { db } = fakeDb([MINOR_ROW, OPEN, []]);
    expect(await resolveSplashPieces(db, fakeLog().log, CTX, 7)).toEqual([]);
    expect(calls).toBe(0);
  });

  it("un alumno inexistente no recibe nada", async () => {
    provide("week", async () => piece("week", 20261207));
    const { db } = fakeDb([[], OPEN, []]);
    expect(await resolveSplashPieces(db, fakeLog().log, CTX, 7)).toEqual([]);
  });

  it("con el acceso cerrado no recibe nada, no corre proveedores y no lee los presentados (D-13)", async () => {
    let calls = 0;
    provide("week", async () => {
      calls += 1;
      return piece("week", 20261207);
    });
    const { db, selects } = fakeDb([ADULT_ROW, CLOSED, []]);
    expect(await resolveSplashPieces(db, fakeLog().log, CTX, 7)).toEqual([]);
    expect(calls).toBe(0);
    expect(selects()).toBe(2);
  });

  it("un error leyendo el acceso cuenta como cerrado: se registra y no ofrece nada", async () => {
    let calls = 0;
    provide("week", async () => {
      calls += 1;
      return piece("week", 20261207);
    });
    const { db } = fakeDb([ADULT_ROW, new Error("base caída"), []]);
    const { log, warns } = fakeLog();

    expect(await resolveSplashPieces(db, log, CTX, 7)).toEqual([]);
    expect(calls).toBe(0);
    expect(warns).toHaveLength(1);
  });

  it("un alumno de la lista de prueba con el acceso cerrado para el resto recibe la tanda", async () => {
    provide("week", async () => piece("week", 20261207));
    const group = [{ settingKey: "share.test_group", settingValue: "[7]" }];
    const { db } = fakeDb([ADULT_ROW, group, []]);
    const out = await resolveSplashPieces(db, fakeLog().log, CTX, 7);
    expect(out.map((p) => p.kind)).toEqual(["week"]);
  });

  it("no corre dos veces un proveedor y no cambia lo que aportó (la tanda es una copia)", async () => {
    let calls = 0;
    const offered = [piece("achievement", 1), piece("achievement", 2)];
    provide("achievement", async () => {
      calls += 1;
      return offered;
    });
    const { db } = fakeDb([ADULT_ROW, OPEN, []]);
    const out = await resolveSplashPieces(db, fakeLog().log, CTX, 7);
    expect(calls).toBe(1);
    expect(out).toEqual(offered);
    expect(out).not.toBe(offered);
    expect(offered).toHaveLength(2);
  });
});
