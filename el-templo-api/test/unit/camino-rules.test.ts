/**
 * Unit tests de las reglas puras del camino nuevo (fase 228, plan 04).
 *
 * Sin base de datos ni reloj: las funciones reciben los datos ya cargados. Las fechas son strings
 * de ejemplo dentro de casos puros (las reglas no leen el reloj). Cada fila de las tablas de verdad
 * §3.1 a §3.6 de 228-PLAN-OUTLINE.md es un caso con nombre.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import {
  CAMINO_GOALS,
  CAMINO_PAIN_POINTS,
  CAMINO_STEP_COUNT,
  PRIMER_MES_ACTIVO_KEY,
  PRIMER_MES_DESDE_KEY,
  decideCaminoMode,
  isPrimerMesOn,
  isSplashPending,
  parsePrimerMesActivo,
  parsePrimerMesDesde,
  resolveCaminoCard,
  type CaminoMode,
  type CaminoStepStatus,
  type PrimerMesConfig,
} from "../../src/modules/camino/rules";

const FECHA = new Date("2026-12-10T12:00:00Z");
const ON: PrimerMesConfig = { desde: "2026-12-15", activo: true };

describe("constantes", () => {
  it("son las del contrato", () => {
    expect(CAMINO_STEP_COUNT).toBe(7);
    expect(PRIMER_MES_DESDE_KEY).toBe("primer_mes.desde");
    expect(PRIMER_MES_ACTIVO_KEY).toBe("primer_mes.activo");
    expect([...CAMINO_GOALS]).toEqual([
      "calistenia",
      "fuerza",
      "resistencia",
      "bajar_peso",
    ]);
  });

  it("CAMINO_PAIN_POINTS es igual, en el mismo orden, al enum del schema de onboarding", () => {
    const text = readFileSync(
      resolve(__dirname, "../../src/modules/onboarding/routes.ts"),
      "utf8",
    );
    const block = /painPoint:\s*\{\s*type:\s*"string",\s*enum:\s*\[([^\]]*)\]/.exec(
      text,
    );
    if (block === null) {
      throw new Error(
        "No se encontró el bloque painPoint en onboarding/routes.ts: la regex del test quedó vieja",
      );
    }
    const values = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(values.length).toBeGreaterThan(0);
    expect([...CAMINO_PAIN_POINTS]).toEqual(values);
  });
});

describe("parsePrimerMesDesde (T-06)", () => {
  it.each([
    ["2026-12-15", "2026-12-15"],
    [" 2026-12-15 ", "2026-12-15"],
    ["2026-02-30", null],
    ["", null],
    [null, null],
    [undefined, null],
    ["15/12/2026", null],
  ])("%j -> %j", (raw, esperado) => {
    expect(parsePrimerMesDesde(raw)).toBe(esperado);
  });
});

describe("parsePrimerMesActivo (T-06)", () => {
  it.each([
    ["1", true],
    [" 1 ", true],
    ["0", false],
    ["true", false],
    ["", false],
    [null, false],
    [undefined, false],
    ["11", false],
  ])("%j -> %j", (raw, esperado) => {
    expect(parsePrimerMesActivo(raw)).toBe(esperado);
  });
});

describe("isPrimerMesOn (T-05, T-06)", () => {
  it("desde con fecha y activo -> encendido", () => {
    expect(isPrimerMesOn({ desde: "2026-12-15", activo: true })).toBe(true);
  });
  it("desde nulo y activo -> apagado", () => {
    expect(isPrimerMesOn({ desde: null, activo: true })).toBe(false);
  });
  it("desde con fecha y no activo -> apagado", () => {
    expect(isPrimerMesOn({ desde: "2026-12-15", activo: false })).toBe(false);
  });
  it("desde nulo y no activo -> apagado", () => {
    expect(isPrimerMesOn({ desde: null, activo: false })).toBe(false);
  });
});

describe("decideCaminoMode §3.1 (F-01, T-04, T-05, T-06)", () => {
  const combos: Array<{ onboarding: Date | null; role: string; on: boolean }> =
    [];
  for (const onboarding of [null, FECHA]) {
    for (const role of ["member", "coach"]) {
      for (const on of [true, false]) {
        combos.push({ onboarding, role, on });
      }
    }
  }

  it("fila 1: caminoEnteredAt no nulo -> nuevo, sin estampar (8 combinaciones)", () => {
    expect(combos).toHaveLength(8);
    for (const c of combos) {
      expect(
        decideCaminoMode({
          role: c.role,
          onboardingCompletedAt: c.onboarding,
          caminoEnteredAt: FECHA,
          on: c.on,
        }),
      ).toEqual({ mode: "nuevo", stamp: false });
    }
  });

  it("fila 2: sin camino y con cuestionario viejo hecho -> viejo, sin estampar", () => {
    for (const role of ["member", "coach", null]) {
      for (const on of [true, false]) {
        expect(
          decideCaminoMode({
            role,
            onboardingCompletedAt: FECHA,
            caminoEnteredAt: null,
            on,
          }),
        ).toEqual({ mode: "viejo", stamp: false });
      }
    }
  });

  it("fila 3: member sin camino ni cuestionario, encendido -> nuevo y estampa", () => {
    expect(
      decideCaminoMode({
        role: "member",
        onboardingCompletedAt: null,
        caminoEnteredAt: null,
        on: true,
      }),
    ).toEqual({ mode: "nuevo", stamp: true });
  });

  it("fila 4: member sin camino ni cuestionario, apagado -> viejo, sin estampar", () => {
    expect(
      decideCaminoMode({
        role: "member",
        onboardingCompletedAt: null,
        caminoEnteredAt: null,
        on: false,
      }),
    ).toEqual({ mode: "viejo", stamp: false });
  });

  it("fila 5: otro rol (coach, admin, owner, null, vacio) -> viejo con encendido y apagado", () => {
    for (const role of ["coach", "admin", "owner", null, ""]) {
      for (const on of [true, false]) {
        expect(
          decideCaminoMode({
            role,
            onboardingCompletedAt: null,
            caminoEnteredAt: null,
            on,
          }),
        ).toEqual({ mode: "viejo", stamp: false });
      }
    }
  });
});

describe("isSplashPending §3.2 (T-05)", () => {
  const base: {
    mode: CaminoMode;
    on: boolean;
    splashOfferedAt: Date | null;
    step1: CaminoStepStatus;
  } = { mode: "nuevo", on: true, splashOfferedAt: null, step1: "disponible" };

  it("base: nuevo, encendido, sin ofrecer, paso 1 disponible -> pendiente", () => {
    expect(isSplashPending(base)).toBe(true);
  });
  it("paso 1 bloqueado -> pendiente (la regla solo excluye completado y salteado)", () => {
    expect(isSplashPending({ ...base, step1: "bloqueado" })).toBe(true);
  });
  it("modo viejo -> no", () => {
    expect(isSplashPending({ ...base, mode: "viejo" })).toBe(false);
  });
  it("apagado -> no", () => {
    expect(isSplashPending({ ...base, on: false })).toBe(false);
  });
  it("splash ya ofrecido -> no", () => {
    expect(isSplashPending({ ...base, splashOfferedAt: FECHA })).toBe(false);
  });
  it("paso 1 completado -> no", () => {
    expect(isSplashPending({ ...base, step1: "completado" })).toBe(false);
  });
  it("paso 1 salteado -> no", () => {
    expect(isSplashPending({ ...base, step1: "salteado" })).toBe(false);
  });
});

describe("resolveCaminoCard §3.3 (T-05, T-07, R-03)", () => {
  const OFF_NULL: PrimerMesConfig = { desde: null, activo: false };
  const OFF_FECHA: PrimerMesConfig = { desde: "2026-12-15", activo: false };

  it("fila 1: rol coach o null -> none", () => {
    for (const role of ["coach", null]) {
      expect(
        resolveCaminoCard({
          mode: "nuevo",
          role,
          firstStartDate: "2026-12-20",
          cfg: ON,
          completedCount: 0,
        }),
      ).toBe("none");
    }
  });

  it("fila 2: 7 completados -> none (modo nuevo, y modo viejo con fecha posterior)", () => {
    expect(
      resolveCaminoCard({
        mode: "nuevo",
        role: "member",
        firstStartDate: null,
        cfg: ON,
        completedCount: 7,
      }),
    ).toBe("none");
    expect(
      resolveCaminoCard({
        mode: "viejo",
        role: "member",
        firstStartDate: "2026-12-20",
        cfg: ON,
        completedCount: 7,
      }),
    ).toBe("none");
  });

  it("fila 3: modo nuevo, member, 0 completados -> pingpong con encendido y con apagado", () => {
    for (const cfg of [ON, OFF_NULL, OFF_FECHA]) {
      expect(
        resolveCaminoCard({
          mode: "nuevo",
          role: "member",
          firstStartDate: null,
          cfg,
          completedCount: 0,
        }),
      ).toBe("pingpong");
    }
  });

  it("fila 4: modo viejo, encendido, inicio igual a la fecha de corte (borde) -> pingpong", () => {
    expect(
      resolveCaminoCard({
        mode: "viejo",
        role: "member",
        firstStartDate: "2026-12-15",
        cfg: ON,
        completedCount: 0,
      }),
    ).toBe("pingpong");
  });

  it("fila 4: modo viejo, encendido, inicio posterior a la fecha de corte -> pingpong", () => {
    expect(
      resolveCaminoCard({
        mode: "viejo",
        role: "member",
        firstStartDate: "2026-12-20",
        cfg: ON,
        completedCount: 3,
      }),
    ).toBe("pingpong");
  });

  it("fila 5: modo viejo, encendido, inicio un dia antes de la fecha de corte -> viejo", () => {
    expect(
      resolveCaminoCard({
        mode: "viejo",
        role: "member",
        firstStartDate: "2026-12-14",
        cfg: ON,
        completedCount: 0,
      }),
    ).toBe("viejo");
  });

  it("fila 5: modo viejo, encendido, sin fecha de inicio -> viejo", () => {
    expect(
      resolveCaminoCard({
        mode: "viejo",
        role: "member",
        firstStartDate: null,
        cfg: ON,
        completedCount: 0,
      }),
    ).toBe("viejo");
  });

  it("fila 5: modo viejo, apagado con fecha de inicio posterior -> viejo", () => {
    for (const cfg of [OFF_NULL, OFF_FECHA]) {
      expect(
        resolveCaminoCard({
          mode: "viejo",
          role: "member",
          firstStartDate: "2026-12-20",
          cfg,
          completedCount: 0,
        }),
      ).toBe("viejo");
    }
  });
});
