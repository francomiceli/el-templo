/**
 * Unit tests de las piezas `week` y `month` (fase 227, plan 05).
 *
 * El `fakeDb` no evalua SQL: las dos lecturas (el "hoy" de la sede del alumno y la cuenta de
 * sesiones) se reemplazan por funciones simuladas. Aca se prueba SOLO la decision del validador
 * (ultimo periodo cerrado + minimo de sesiones). Que las sesiones sean del alumno, de su gimnasio
 * y de la ventana lo prueba la integracion (`test/share/period-events.test.ts`, corre en CI).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  getPieceKind,
  pieceAuraAmount,
  registerPieceKind,
  replacePieceKindForTests,
  type PieceKindDefinition,
} from "../../src/modules/share/piece-kinds";
import {
  isShareablePeriodRef,
  registerPeriodPieces,
} from "../../src/modules/share/period-piece";
import { branchToday } from "../../src/modules/share/year-summary";
import { countPeriodSessions } from "../../src/modules/share/period-summary";

vi.mock("../../src/modules/share/year-summary", () => ({
  branchToday: vi.fn(async () => "2026-12-16"),
  loadYearSummary: vi.fn(),
}));

vi.mock("../../src/modules/share/period-summary", () => ({
  countPeriodSessions: vi.fn(),
}));

const noDb = null as never;
const noCtx = null as never;

// "Hoy" = miercoles 2026-12-16: la ultima semana cerrada es la del lunes 2026-12-07 al domingo
// 2026-12-13 y el ultimo mes cerrado es noviembre de 2026.
const LAST_WEEK = 20261207;
const LAST_MONTH = 202611;

async function validate(kind: "week" | "month", ref: number): Promise<boolean> {
  const def = getPieceKind(kind);
  expect(def, kind).not.toBeNull();
  return (await def?.validateRef(noDb, noCtx, 1, ref)) ?? false;
}

describe("piezas week y month: registro (fase 227)", () => {
  it("week y month estan registradas con su texto de libro y sin awardsAura", () => {
    const week = getPieceKind("week");
    const month = getPieceKind("month");
    expect(week?.kind).toBe("week");
    expect(week?.ledgerDescription).toBe("Compartiste tu semana");
    expect(week?.awardsAura).toBeUndefined();
    expect(month?.kind).toBe("month");
    expect(month?.ledgerDescription).toBe("Compartiste tu mes");
    expect(month?.awardsAura).toBeUndefined();
  });

  it("compartir una pieza de semana o de mes suma 2", () => {
    expect(pieceAuraAmount("week")).toBe(2);
    expect(pieceAuraAmount("month")).toBe(2);
  });

  it("registrar las piezas otra vez lanza ya registrado", () => {
    expect(() => registerPeriodPieces()).toThrow(/ya registrado/);
  });
});

describe("piezas week y month: replacePieceKindForTests (fase 227)", () => {
  it("reemplaza week y la restauracion deja el registro real", async () => {
    const real = getPieceKind("week");
    expect(real).not.toBeNull();
    const fake: PieceKindDefinition = {
      kind: "week",
      ledgerDescription: "de mentira",
      validateRef: async (_db, _ctx, _userId, ref) => ref === 1,
    };
    const restore = replacePieceKindForTests(fake);
    expect(getPieceKind("week")).toBe(fake);
    expect(await getPieceKind("week")?.validateRef(noDb, noCtx, 1, 1)).toBe(
      true,
    );
    restore();
    expect(getPieceKind("week")).toBe(real);
  });

  it("los tipos reales siguen sin dejarse registrar con registerPieceKind", () => {
    expect(() =>
      registerPieceKind({
        kind: "month",
        ledgerDescription: "otra",
        validateRef: async () => true,
      }),
    ).toThrow(/ya registrado/);
  });
});

describe("pieza week: validateRef (fase 227, D-01, D-04)", () => {
  beforeEach(() => {
    vi.mocked(branchToday).mockClear();
    vi.mocked(countPeriodSessions).mockReset();
  });

  it("acepta la ultima semana cerrada con 2 sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(2);
    expect(await validate("week", LAST_WEEK)).toBe(true);
  });

  it("acepta con mas de 2 sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(5);
    expect(await validate("week", LAST_WEEK)).toBe(true);
  });

  it("rechaza la ultima semana cerrada con 1 sesion (D-04) y con 0", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(1);
    expect(await validate("week", LAST_WEEK)).toBe(false);
    vi.mocked(countPeriodSessions).mockResolvedValue(0);
    expect(await validate("week", LAST_WEEK)).toBe(false);
  });

  it("rechaza la semana en curso, una vieja, una futura, un dia que no es lunes, un decimal y un negativo aunque tengan muchas sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(7);
    for (const ref of [
      20261214, // en curso
      20261130, // vieja (la anterior a la ultima cerrada)
      20261221, // futura
      20261208, // martes: no es el inicio de una semana
      20261207.5,
      -20261207,
    ]) {
      expect(await validate("week", ref), String(ref)).toBe(false);
    }
  });

  it("un ref mal formado no toca la base: ni el hoy de la sede ni la cuenta", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(7);
    for (const ref of [1.5, -1, 0, 20261208, 20261340, Number.NaN]) {
      expect(await validate("week", ref), String(ref)).toBe(false);
    }
    expect(branchToday).not.toHaveBeenCalled();
    expect(countPeriodSessions).not.toHaveBeenCalled();
  });

  it("un ref que no es el ultimo cerrado no cuenta sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(7);
    for (const ref of [20261214, 20261130, 20261221]) {
      await validate("week", ref);
    }
    expect(branchToday).toHaveBeenCalledTimes(3);
    expect(countPeriodSessions).not.toHaveBeenCalled();
  });

  it("cuenta las sesiones de la semana del lunes al domingo, del alumno que pide", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(3);
    const def = getPieceKind("week");
    await def?.validateRef(noDb, noCtx, 77, LAST_WEEK);
    expect(countPeriodSessions).toHaveBeenCalledTimes(1);
    const [db, ctx, userId, window] =
      vi.mocked(countPeriodSessions).mock.calls[0] ?? [];
    expect(db).toBe(noDb);
    expect(ctx).toBe(noCtx);
    expect(userId).toBe(77);
    expect(window).toEqual({ firstDay: "2026-12-07", lastDay: "2026-12-13" });
  });

  it("el hoy sale de la sede del alumno: el viernes la semana ofrecida cambia", async () => {
    // Lunes 2026-12-14: se ofrece la del 07 (cerrada) y la del 14 está en curso antes de su viernes.
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-14");
    vi.mocked(countPeriodSessions).mockResolvedValue(4);
    expect(await validate("week", LAST_WEEK)).toBe(true);
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-14");
    expect(await validate("week", 20261214)).toBe(false);
    // Jueves 2026-12-17: todavía la del 07.
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-17");
    expect(await validate("week", LAST_WEEK)).toBe(true);
    // Viernes 2026-12-18: pasa a ofrecerse la del 14, en curso, y la del 07 deja de valer.
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-18");
    expect(await validate("week", 20261214)).toBe(true);
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-18");
    expect(await validate("week", LAST_WEEK)).toBe(false);
    // Domingo 2026-12-13: ya se ofrece la del 07, que termina hoy; la del 30/11 no.
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-13");
    expect(await validate("week", LAST_WEEK)).toBe(true);
    vi.mocked(branchToday).mockResolvedValueOnce("2026-12-13");
    expect(await validate("week", 20261130)).toBe(false);
  });
});

describe("pieza month: validateRef (fase 227, D-02, D-04)", () => {
  beforeEach(() => {
    vi.mocked(branchToday).mockClear();
    vi.mocked(countPeriodSessions).mockReset();
  });

  it("acepta el ultimo mes cerrado con 4 sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(4);
    expect(await validate("month", LAST_MONTH)).toBe(true);
  });

  it("rechaza el ultimo mes cerrado con 3 sesiones (D-04)", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(3);
    expect(await validate("month", LAST_MONTH)).toBe(false);
  });

  it("rechaza el mes en curso, uno viejo, uno futuro y un mes que no existe", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(20);
    for (const ref of [202612, 202610, 202701, 202613, 202600, 202611.5, -1]) {
      expect(await validate("month", ref), String(ref)).toBe(false);
    }
  });

  it("un ref mal formado no toca la base y uno viejo no cuenta sesiones", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(20);
    await validate("month", 202613);
    await validate("month", 1.5);
    expect(branchToday).not.toHaveBeenCalled();
    await validate("month", 202610);
    expect(branchToday).toHaveBeenCalledTimes(1);
    expect(countPeriodSessions).not.toHaveBeenCalled();
  });

  it("cuenta las sesiones de todo noviembre", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(4);
    await getPieceKind("month")?.validateRef(noDb, noCtx, 9, LAST_MONTH);
    const window = vi.mocked(countPeriodSessions).mock.calls[0]?.[3];
    expect(window).toEqual({ firstDay: "2026-11-01", lastDay: "2026-11-30" });
  });

  it("en enero el ultimo mes cerrado es diciembre del anio anterior", async () => {
    vi.mocked(branchToday).mockResolvedValue("2027-01-05");
    vi.mocked(countPeriodSessions).mockResolvedValue(6);
    expect(await validate("month", 202612)).toBe(true);
    expect(await validate("month", 202701)).toBe(false);
    vi.mocked(branchToday).mockResolvedValue("2026-12-16");
  });
});

describe("isShareablePeriodRef (fase 227)", () => {
  beforeEach(() => {
    vi.mocked(branchToday).mockClear();
    vi.mocked(countPeriodSessions).mockReset();
  });

  it("la semana y el mes se validan con su propio minimo", async () => {
    // 3 sesiones: alcanza para la semana (2) y no para el mes (4).
    vi.mocked(countPeriodSessions).mockResolvedValue(3);
    expect(await isShareablePeriodRef(noDb, noCtx, 1, "week", LAST_WEEK)).toBe(
      true,
    );
    expect(
      await isShareablePeriodRef(noDb, noCtx, 1, "month", LAST_MONTH),
    ).toBe(false);
  });

  it("un tipo no se valida con el ref del otro", async () => {
    vi.mocked(countPeriodSessions).mockResolvedValue(10);
    expect(await isShareablePeriodRef(noDb, noCtx, 1, "week", LAST_MONTH)).toBe(
      false,
    );
    expect(await isShareablePeriodRef(noDb, noCtx, 1, "month", LAST_WEEK)).toBe(
      false,
    );
  });
});

describe("la API de tests no existe en produccion (T-227-18)", () => {
  /** Todos los archivos .ts de `src/`. */
  function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
      else if (full.endsWith(".ts")) out.push(full);
    }
    return out;
  }

  it("ningun archivo de src/ salvo piece-kinds.ts y splash-providers.ts nombra una funcion ForTests(", () => {
    const src = join(__dirname, "../../src");
    const offenders = sourceFiles(src)
      .filter((file) => readFileSync(file, "utf8").includes("ForTests("))
      .map((file) => file.slice(src.length + 1));
    // Fase 227 (plan 07): `replaceSplashProviderForTests` vive en el registro de proveedores.
    expect(offenders.sort()).toEqual([
      "modules/share/piece-kinds.ts",
      "modules/share/splash-providers.ts",
    ]);
  });

  it("ningun archivo de src/ salvo splash-providers.ts nombra replaceSplashProviderForTests", () => {
    const src = join(__dirname, "../../src");
    const offenders = sourceFiles(src)
      .filter((file) =>
        readFileSync(file, "utf8").includes("replaceSplashProviderForTests"),
      )
      .map((file) => file.slice(src.length + 1));
    expect(offenders).toEqual(["modules/share/splash-providers.ts"]);
  });

  it("solo la cola de avisos carga period-splash.ts (fase 227, plan 08)", () => {
    const src = join(__dirname, "../../src");
    const offenders = sourceFiles(src)
      .filter((file) => readFileSync(file, "utf8").includes("period-splash"))
      .map((file) => file.slice(src.length + 1));
    expect(offenders).toEqual(["modules/communications/prompt-service.ts"]);
  });
});
