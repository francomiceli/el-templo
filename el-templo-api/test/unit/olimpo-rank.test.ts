/**
 * Unit tests de los puestos del Olimpo (fase 221, D-04, D-06, D-07, D-14, D-14b, D-15).
 *
 * Puro: solo ids y números. `lastAt` y `lastId` son ms y id del último movimiento
 * contado: deciden quién entra de un empate cuando no caben todos.
 */

import { describe, it, expect } from "vitest";
import {
  olimpoTopRanks,
  rankOlimpo,
  type OlimpoEntry,
} from "../../src/modules/aura/olimpo-rank";

const SIZE = 10;

/** `lastAt` por defecto: el mismo para todos, así no desempata nadie salvo `lastId`. */
function entry(
  userId: number,
  aura: number,
  lastAt = 1_000,
  lastId = userId,
): OlimpoEntry {
  return { userId, aura, lastAt, lastId };
}

/**
 * Ejemplo del UI-SPEC: uno con 8, tres con 6, cuatro con 4 y diecisiete con 2.
 * Los ids van de 1 a 25 en ese orden; los de 2 de Aura llegaron en orden de id
 * (`lastAt` creciente), así que entran primero los de id más chico.
 */
function uiSpecEntries(): OlimpoEntry[] {
  const out: OlimpoEntry[] = [];
  let id = 1;
  const add = (count: number, aura: number) => {
    for (let i = 0; i < count; i++) {
      out.push(entry(id, aura, 1_000 + id, id));
      id++;
    }
  };
  add(1, 8);
  add(3, 6);
  add(4, 4);
  add(17, 2);
  return out;
}

describe("rankOlimpo", () => {
  it("lista vacía: sin filas, sin corte y sin puesto propio", () => {
    expect(rankOlimpo([], { size: SIZE, meUserId: 1 })).toEqual({
      rows: [],
      cut: null,
      me: null,
    });
  });

  it("D-07: dos con 30 y uno con 25 dan puestos 1, 1 y 3, con shared y repeat", () => {
    const board = rankOlimpo([entry(1, 30), entry(2, 30), entry(3, 25)], {
      size: SIZE,
      meUserId: null,
    });
    expect(board.rows.map((r) => r.rank)).toEqual([1, 1, 3]);
    expect(board.rows.map((r) => r.shared)).toEqual([true, true, false]);
    expect(board.rows.map((r) => r.repeat)).toEqual([false, true, false]);
    expect(board.rows.map((r) => r.aura)).toEqual([30, 30, 25]);
  });

  it("D-04: quien tiene 0 o un total negativo no figura, no cuenta para el puesto de nadie y no tiene puesto propio", () => {
    const entries = [entry(1, 5), entry(2, 0), entry(3, -4), entry(4, 3)];
    const board = rankOlimpo(entries, { size: SIZE, meUserId: 2 });
    expect(board.rows.map((r) => r.userId)).toEqual([1, 4]);
    expect(board.rows.map((r) => r.rank)).toEqual([1, 2]);
    expect(board.me).toBeNull();

    const negative = rankOlimpo(entries, { size: SIZE, meUserId: 3 });
    expect(negative.me).toBeNull();
  });

  it("menos de 10 con Aura: se devuelven los que hay y no hay corte", () => {
    const entries = [1, 2, 3, 4, 5, 6, 7].map((i) => entry(i, 20 - i));
    const board = rankOlimpo(entries, { size: SIZE, meUserId: null });
    expect(board.rows).toHaveLength(7);
    expect(board.cut).toBeNull();
  });

  it("exactamente 10 sin empates: 10 filas y sin corte", () => {
    const entries = Array.from({ length: 10 }, (_, i) => entry(i + 1, 50 - i));
    const board = rankOlimpo(entries, { size: SIZE, meUserId: null });
    expect(board.rows).toHaveLength(10);
    expect(board.rows.map((r) => r.rank)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(board.cut).toBeNull();
  });

  it("un undécimo con MENOS Aura que la décima fila no genera corte", () => {
    const entries = [
      ...Array.from({ length: 10 }, (_, i) => entry(i + 1, 50 - i)),
      entry(11, 1),
    ];
    const board = rankOlimpo(entries, { size: SIZE, meUserId: null });
    expect(board.rows).toHaveLength(10);
    expect(board.cut).toBeNull();
  });

  it("el ejemplo del UI-SPEC: puestos 1, 2, 2, 2, 5, 5, 5, 5, 9, 9 y corte de 15 con 2 de Aura", () => {
    const board = rankOlimpo(uiSpecEntries(), { size: SIZE, meUserId: null });
    expect(board.rows).toHaveLength(10);
    expect(board.rows.map((r) => r.rank)).toEqual([
      1, 2, 2, 2, 5, 5, 5, 5, 9, 9,
    ]);
    expect(board.cut).toEqual({ more: 15, aura: 2 });
    expect(board.rows.map((r) => r.repeat)).toEqual([
      false, // 1.º
      false, // 2.º
      true,
      true,
      false, // 5.º
      true,
      true,
      true,
      false, // 9.º
      true,
    ]);
  });

  it("D-14b: de un empate que no cabe entran primero los que llegaron antes a esa Aura", () => {
    // Cuatro con 10 de Aura y un lugar: gana el de `lastAt` más chico.
    const entries = [
      entry(1, 10, 4_000),
      entry(2, 10, 1_000),
      entry(3, 10, 3_000),
      entry(4, 10, 2_000),
    ];
    const board = rankOlimpo(entries, { size: 2, meUserId: null });
    expect(board.rows.map((r) => r.userId)).toEqual([2, 4]);
    expect(board.cut).toEqual({ more: 2, aura: 10 });
  });

  it("D-14b: con el mismo lastAt entra el de lastId más chico, y con todo igual el de userId más chico", () => {
    const sameInstant = [
      entry(30, 10, 1_000, 900),
      entry(20, 10, 1_000, 100),
      entry(10, 10, 1_000, 500),
    ];
    const byLastId = rankOlimpo(sameInstant, { size: 2, meUserId: null });
    expect(byLastId.rows.map((r) => r.userId)).toEqual([20, 10]);

    const sameMovement = [
      entry(7, 10, 1_000, 5),
      entry(3, 10, 1_000, 5),
      entry(5, 10, 1_000, 5),
    ];
    const byUser = rankOlimpo(sameMovement, { size: 2, meUserId: null });
    expect(byUser.rows.map((r) => r.userId)).toEqual([3, 5]);
  });

  it("D-14b: quién entra no depende del orden en que llegan las entries", () => {
    const entries = uiSpecEntries();
    const forward = rankOlimpo(entries, { size: SIZE, meUserId: null });
    const reversed = rankOlimpo([...entries].reverse(), {
      size: SIZE,
      meUserId: null,
    });
    expect(reversed).toEqual(forward);
    // Los dos de 2 de Aura que entraron son los de id 9 y 10 (llegaron antes).
    expect(forward.rows.slice(-2).map((r) => r.userId)).toEqual([9, 10]);
  });

  it("la última fila visible queda shared aunque su compañero de empate haya quedado afuera", () => {
    const entries = [
      ...Array.from({ length: 9 }, (_, i) => entry(i + 1, 50 - i)),
      entry(10, 7, 1_000),
      entry(11, 7, 2_000),
    ];
    const board = rankOlimpo(entries, { size: SIZE, meUserId: null });
    expect(board.rows).toHaveLength(10);
    const last = board.rows[9];
    expect(last.userId).toBe(10);
    expect(last.shared).toBe(true);
    expect(board.cut).toEqual({ more: 1, aura: 7 });
  });

  it("D-15: fuera de los 10, el puesto propio se calcula igual (puesto 9, empatado con 16)", () => {
    const entries = uiSpecEntries();
    const board = rankOlimpo(entries, { size: SIZE, meUserId: 25 });
    expect(board.rows.some((r) => r.userId === 25)).toBe(false);
    expect(board.me).toEqual({
      rank: 9,
      aura: 2,
      tiedWith: 16,
      // Los 4 con 4 de Aura comparten el puesto 5: ese es el de arriba.
      above: { rank: 5, aura: 4 },
    });
  });

  it("D-15: dentro de los 10, trae su puesto y su fila figura en rows", () => {
    const entries = uiSpecEntries();
    const board = rankOlimpo(entries, { size: SIZE, meUserId: 3 });
    expect(board.rows.some((r) => r.userId === 3)).toBe(true);
    expect(board.me).toEqual({
      rank: 2,
      aura: 6,
      tiedWith: 2,
      above: { rank: 1, aura: 8 },
    });
  });

  it("puesto lejano: 40 personas con Auras distintas, la de menos Aura es la 40 y no empata", () => {
    const entries = Array.from({ length: 40 }, (_, i) => entry(i + 1, 100 - i));
    const board = rankOlimpo(entries, { size: SIZE, meUserId: 40 });
    expect(board.me).toEqual({
      rank: 40,
      aura: 61,
      tiedWith: 0,
      above: { rank: 39, aura: 62 },
    });
    expect(board.rows).toHaveLength(10);
    expect(board.cut).toBeNull();
  });

  it("above: quien va primero (solo o empatado en el 1.º) no tiene puesto de arriba", () => {
    const solo = rankOlimpo([entry(1, 9), entry(2, 5)], {
      size: SIZE,
      meUserId: 1,
    });
    expect(solo.me).toEqual({ rank: 1, aura: 9, tiedWith: 0, above: null });

    const empatado = rankOlimpo([entry(1, 9), entry(2, 9), entry(3, 5)], {
      size: SIZE,
      meUserId: 2,
    });
    expect(empatado.me?.above).toBeNull();
  });

  it("above: con empates arriba es el puesto distinto inmediato, no la persona de al lado", () => {
    // Auras 30, 30, 25, 25, 25, 10: quien tiene 10 va 6.º y el de arriba es el puesto 3 con 25.
    const entries = [30, 30, 25, 25, 25, 10].map((a, i) => entry(i + 1, a));
    const board = rankOlimpo(entries, { size: SIZE, meUserId: 6 });
    expect(board.me).toEqual({
      rank: 6,
      aura: 10,
      tiedWith: 0,
      above: { rank: 3, aura: 25 },
    });
    // Un empatado en el puesto 3 mira al puesto 1, no a su compañero de 25.
    const medio = rankOlimpo(entries, { size: SIZE, meUserId: 4 });
    expect(medio.me?.above).toEqual({ rank: 1, aura: 30 });
  });

  it("above: quien tiene 0 de Aura no figura ni cuenta como 'el de arriba' de nadie", () => {
    const board = rankOlimpo([entry(1, 5), entry(2, 0), entry(3, 3)], {
      size: SIZE,
      meUserId: 3,
    });
    expect(board.me).toEqual({
      rank: 2,
      aura: 3,
      tiedWith: 0,
      above: { rank: 1, aura: 5 },
    });
  });

  it("meUserId null (quien mira es del equipo): sin puesto propio", () => {
    const board = rankOlimpo([entry(1, 5), entry(2, 4)], {
      size: SIZE,
      meUserId: null,
    });
    expect(board.me).toBeNull();
  });

  it("quien mira y no figura en las entries no tiene puesto propio", () => {
    const board = rankOlimpo([entry(1, 5)], { size: SIZE, meUserId: 99 });
    expect(board.me).toBeNull();
  });
});

describe("olimpoTopRanks", () => {
  it("el ejemplo del UI-SPEC con maxRank 10: devuelve las 25 personas (todas comparten un puesto del 1 al 9)", () => {
    const top = olimpoTopRanks(uiSpecEntries(), 10);
    expect(top).toHaveLength(25);
    expect(Math.max(...top.map((t) => t.rank))).toBe(9);
  });

  it("con 12 personas de Auras distintas devuelve 10", () => {
    const entries = Array.from({ length: 12 }, (_, i) => entry(i + 1, 30 - i));
    const top = olimpoTopRanks(entries, 10);
    expect(top).toHaveLength(10);
    expect(top.map((t) => t.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("nunca incluye a quien tiene 0 o menos, y cada elemento trae su puesto y su Aura", () => {
    const top = olimpoTopRanks(
      [entry(1, 5), entry(2, 0), entry(3, -2), entry(4, 5)],
      10,
    );
    expect(top.map((t) => t.userId).sort()).toEqual([1, 4]);
    expect(top).toEqual(
      expect.arrayContaining([
        { userId: 1, rank: 1, aura: 5 },
        { userId: 4, rank: 1, aura: 5 },
      ]),
    );
  });
});
