/**
 * Unit tests de las reglas puras de El comienzo (fase 222.1, plan 01).
 *
 * Sin base de datos ni reloj: las funciones reciben los datos ya cargados. Fechas fijas a propósito.
 * Cubre D-04, D-11, D-12, D-13 y DP-2, DP-4, DP-6, DP-10.
 */

import { describe, it, expect } from "vitest";
import {
  COMIENZO_DESDE_SETTING_KEY,
  COMIENZO_MUSCULOS_SECTION,
  COMIENZO_SECTION_COUNT,
  COMIENZO_SKIP_FROM_SECTION,
  COMIENZO_STEP_TITLES,
  comienzoProfeLabel,
  decideComienzoRead,
  isComienzoEligible,
  parseComienzoDesde,
  resolveComienzoProgress,
  type ComienzoProgress,
} from "../../src/modules/comienzo/rules";

describe("constantes", () => {
  it("son las del contrato", () => {
    expect(COMIENZO_SECTION_COUNT).toBe(7);
    expect(COMIENZO_MUSCULOS_SECTION).toBe(6);
    expect(COMIENZO_SKIP_FROM_SECTION).toBe(5);
    expect(COMIENZO_DESDE_SETTING_KEY).toBe("comienzo.desde");
  });
});

describe("parseComienzoDesde (DP-4)", () => {
  it.each<[string | null | undefined, string | null]>([
    ["2026-11-05", "2026-11-05"],
    [" 2026-11-05 ", "2026-11-05"],
    ["2028-02-29", "2028-02-29"],
    ["2026-02-30", null],
    ["2026-02-29", null],
    ["2026-13-01", null],
    ["2026-00-10", null],
    ["2026-11-31", null],
    ["2026-11-5", null],
    ["2026-11-05T10:00:00", null],
    ["", null],
    [null, null],
    [undefined, null],
    ["mañana", null],
  ])("%j → %j", (raw, expected) => {
    expect(parseComienzoDesde(raw)).toBe(expected);
  });
});

describe("isComienzoEligible (D-11, D-12, DP-4)", () => {
  const DESDE = "2026-11-05";
  const base = { role: "member", firstStartDate: "2026-11-05", desde: DESDE };

  it("inicio igual a la fecha de corte → elegible (borde)", () => {
    expect(isComienzoEligible(base)).toBe(true);
  });
  it("un día antes de la fecha de corte → no", () => {
    expect(isComienzoEligible({ ...base, firstStartDate: "2026-11-04" })).toBe(
      false,
    );
  });
  it("un día después → sí", () => {
    expect(isComienzoEligible({ ...base, firstStartDate: "2026-11-06" })).toBe(
      true,
    );
  });
  it("sin fecha de corte nadie es elegible", () => {
    expect(isComienzoEligible({ ...base, desde: null })).toBe(false);
  });
  it("sin fecha de inicio (freemium, bonificado, staff) → no", () => {
    expect(isComienzoEligible({ ...base, firstStartDate: null })).toBe(false);
  });
  it.each(["coach", "admin", "staff", "owner", "MEMBER", ""])(
    "rol %j → no",
    (role) => {
      expect(isComienzoEligible({ ...base, role })).toBe(false);
    },
  );
  it("rol null → no", () => {
    expect(isComienzoEligible({ ...base, role: null })).toBe(false);
  });
});

describe("resolveComienzoProgress (D-04, DP-2)", () => {
  type Case = {
    input: [number, number | null, number];
    current: number | null;
    ready: boolean;
    readCount?: number;
    completed?: boolean;
  };
  const cases: Case[] = [
    { input: [0, null, 0], current: 1, ready: true },
    { input: [0, null, 5], current: 1, ready: true },
    { input: [0, 0, 0], current: 1, ready: true },
    { input: [1, 0, 0], current: 2, ready: false },
    { input: [1, 0, 1], current: 2, ready: true },
    // alumno del lanzamiento: ya tenía 5 clases al leer la I (DP-2)
    { input: [1, 5, 5], current: 2, ready: false },
    { input: [1, 5, 6], current: 2, ready: true },
    { input: [3, 4, 4], current: 4, ready: false },
    { input: [3, 4, 5], current: 4, ready: true },
    { input: [6, 9, 9], current: 7, ready: false },
    { input: [6, 9, 10], current: 7, ready: true },
    // null se toma como 0
    { input: [1, null, 0], current: 2, ready: false },
    { input: [1, null, 1], current: 2, ready: true },
    // una clase de menos que al leer (datos raros) no abre
    { input: [2, 5, 3], current: 3, ready: false },
  ];

  it.each(cases)("%j", ({ input, current, ready }) => {
    const [readCount, classesAtLastRead, classesNow] = input;
    const p = resolveComienzoProgress({
      readCount,
      classesAtLastRead,
      classesNow,
    });
    expect(p.current).toBe(current);
    expect(p.currentReady).toBe(ready);
    expect(p.completed).toBe(false);
    expect(p.readCount).toBe(readCount);
  });

  it("7 leídas → terminó: current null, no lista, completed", () => {
    expect(
      resolveComienzoProgress({
        readCount: 7,
        classesAtLastRead: 9,
        classesNow: 9,
      }),
    ).toEqual({
      readCount: 7,
      current: null,
      currentReady: false,
      completed: true,
    });
  });

  it.each<[number, number]>([
    [-2, 0],
    [9, 7],
    [2.7, 2],
    [Number.NaN, 0],
  ])("readCount %j se acota a %j", (raw, expected) => {
    const p = resolveComienzoProgress({
      readCount: raw,
      classesAtLastRead: 0,
      classesNow: 0,
    });
    expect(p.readCount).toBe(expected);
  });

  it("nunca hay más de una pendiente: current = readCount + 1", () => {
    for (let k = 0; k < 7; k++) {
      const p = resolveComienzoProgress({
        readCount: k,
        classesAtLastRead: 0,
        classesNow: 100,
      });
      expect(p.current).toBe(k + 1);
    }
  });
});

describe("decideComienzoRead (D-04, DP-6, T-222.1-02)", () => {
  const progress = (readCount: number, ready: boolean): ComienzoProgress =>
    resolveComienzoProgress({
      readCount,
      classesAtLastRead: 0,
      classesNow: ready ? 1 : 0,
    });

  it.each([1, 2, 3])("sección %i ya leída → already-read", (s) => {
    expect(decideComienzoRead(progress(3, true), s, false)).toEqual({
      kind: "already-read",
    });
  });
  it("ya leída tampoco avanza con skipMusculos", () => {
    expect(decideComienzoRead(progress(6, true), 5, true)).toEqual({
      kind: "already-read",
    });
  });
  it("la pendiente y lista → advance con newReadCount = sección", () => {
    expect(decideComienzoRead(progress(2, true), 3, false)).toEqual({
      kind: "advance",
      newReadCount: 3,
      completes: false,
    });
  });
  it("la pendiente no lista → locked", () => {
    expect(decideComienzoRead(progress(2, false), 3, false)).toEqual({
      kind: "locked",
    });
  });
  it("una más adelante → ahead (lista o no)", () => {
    expect(decideComienzoRead(progress(2, true), 4, false)).toEqual({
      kind: "ahead",
    });
    expect(decideComienzoRead(progress(2, false), 5, false)).toEqual({
      kind: "ahead",
    });
  });
  it.each<number>([0, 8, 2.5, -1, 100, Number.NaN])(
    "sección %j → ahead (nunca avanza)",
    (s) => {
      expect(decideComienzoRead(progress(2, true), s, false)).toEqual({
        kind: "ahead",
      });
    },
  );
  it("sección 0 o fuera de rango es ahead aunque ya haya lecturas", () => {
    expect(decideComienzoRead(progress(7, false), 0, false)).toEqual({
      kind: "ahead",
    });
    expect(decideComienzoRead(progress(7, false), 8, false)).toEqual({
      kind: "ahead",
    });
  });
  it("la I con 0 leídas está lista y avanza", () => {
    expect(decideComienzoRead(progress(0, true), 1, false)).toEqual({
      kind: "advance",
      newReadCount: 1,
      completes: false,
    });
  });
  it("la VII lista → advance con completes", () => {
    expect(decideComienzoRead(progress(6, true), 7, false)).toEqual({
      kind: "advance",
      newReadCount: 7,
      completes: true,
    });
  });
  it("terminado: cualquier sección 1 a 7 ya está leída", () => {
    expect(decideComienzoRead(progress(7, false), 7, false)).toEqual({
      kind: "already-read",
    });
  });
  it("la V con skipMusculos deja 6 leídas, sin completar (DP-6)", () => {
    expect(decideComienzoRead(progress(4, true), 5, true)).toEqual({
      kind: "advance",
      newReadCount: 6,
      completes: false,
    });
  });
  it("la V sin skipMusculos deja 5", () => {
    expect(decideComienzoRead(progress(4, true), 5, false)).toEqual({
      kind: "advance",
      newReadCount: 5,
      completes: false,
    });
  });
  it("la IV con skipMusculos no cambia nada (queda en 4)", () => {
    expect(decideComienzoRead(progress(3, true), 4, true)).toEqual({
      kind: "advance",
      newReadCount: 4,
      completes: false,
    });
  });
  it("la VI pendiente con skipMusculos → 6", () => {
    expect(decideComienzoRead(progress(5, true), 6, true)).toEqual({
      kind: "advance",
      newReadCount: 6,
      completes: false,
    });
  });
  it("la VII con skipMusculos → 7 y completa", () => {
    expect(decideComienzoRead(progress(6, true), 7, true)).toEqual({
      kind: "advance",
      newReadCount: 7,
      completes: true,
    });
  });
  it("la V con skipMusculos no lista sigue bloqueada", () => {
    expect(decideComienzoRead(progress(4, false), 5, true)).toEqual({
      kind: "locked",
    });
  });
});

describe("comienzoProfeLabel (D-13, DP-10, 222.1-13)", () => {
  it.each<[number, string]>([
    [0, "Tu camino 0/7"],
    [1, "Tu camino 1/7 · último: Tu app"],
    [2, "Tu camino 2/7 · último: Cómo es una clase"],
    [3, "Tu camino 3/7 · último: Tu semana"],
    [4, "Tu camino 4/7 · último: Niveles y rutas"],
    [5, "Tu camino 5/7 · último: Los formatos"],
    // Con la anatomía apagada la app saltea la VI y el contador pasa de 5 a 6.
    [6, "Tu camino 6/7 · último: Tus músculos"],
    [7, "Tu camino completo ✓"],
  ])("%i → %j", (n, label) => {
    expect(comienzoProfeLabel(n)).toBe(label);
  });

  it("acota lo que no tiene sentido: negativo → 0, más de 7 → completo, decimal → piso, NaN → 0", () => {
    expect(comienzoProfeLabel(-2)).toBe("Tu camino 0/7");
    expect(comienzoProfeLabel(9)).toBe("Tu camino completo ✓");
    expect(comienzoProfeLabel(3.9)).toBe("Tu camino 3/7 · último: Tu semana");
    expect(comienzoProfeLabel(Number.NaN)).toBe("Tu camino 0/7");
  });

  it("hay un título por capítulo", () => {
    expect(COMIENZO_STEP_TITLES).toHaveLength(COMIENZO_SECTION_COUNT);
  });
});
