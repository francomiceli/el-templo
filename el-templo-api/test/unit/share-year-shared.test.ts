/**
 * Unit tests de `withSharedFlag` (entrada «Tu 2026» de Mi Templo): la marca `shared` de cada tarjeta
 * del resumen del año. La consulta (`readYearSharedRefs`) se prueba contra MySQL en
 * `test/share/year.test.ts` (caso 23).
 */

import { describe, expect, it } from "vitest";
import { withSharedFlag } from "../../src/modules/share/year-shared";

describe("withSharedFlag", () => {
  const cards = [
    { n: 1, ref: 20261, sessions: 12 },
    { n: 2, ref: 20262, hour: "19:00" },
    { n: 6, ref: 20266, sessions: 12 },
  ];

  it("sin nada compartido todas salen en false", () => {
    const out = withSharedFlag(cards, new Set());
    expect(out.map((c) => c.shared)).toEqual([false, false, false]);
  });

  it("marca solo las tarjetas cuyo ref está compartido", () => {
    const out = withSharedFlag(cards, new Set([20262, 20266]));
    expect(out.map((c) => [c.ref, c.shared])).toEqual([
      [20261, false],
      [20262, true],
      [20266, true],
    ]);
  });

  it("un ref compartido que no es de ninguna tarjeta (la entrada, 20260) no agrega nada", () => {
    const out = withSharedFlag(cards, new Set([20260]));
    expect(out).toHaveLength(3);
    expect(out.every((c) => c.shared === false)).toBe(true);
  });

  it("conserva los hechos de la tarjeta y no muta la original", () => {
    const out = withSharedFlag(cards, new Set([20261]));
    expect(out[0]).toEqual({ n: 1, ref: 20261, sessions: 12, shared: true });
    expect(cards[0]).toEqual({ n: 1, ref: 20261, sessions: 12 });
  });

  it("sin tarjetas devuelve una lista vacía", () => {
    expect(withSharedFlag([], new Set([20261]))).toEqual([]);
  });
});
