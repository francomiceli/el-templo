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
  decideCaminoStepWrite,
  isCaminoStepEnabled,
  isPrimerMesOn,
  isSplashPending,
  parsePrimerMesActivo,
  parsePrimerMesDesde,
  pickCaminoAutoStep,
  resolveCaminoCard,
  resolveCaminoSteps,
  type CaminoCardKind,
  type CaminoMode,
  type CaminoStepRow,
  type CaminoStepView,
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
    const block =
      /painPoint:\s*\{\s*type:\s*"string",\s*enum:\s*\[([^\]]*)\]/.exec(text);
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

describe("isCaminoStepEnabled §3.4 (T-23)", () => {
  it("paso 1 con 0 clases -> habilitado", () => {
    expect(isCaminoStepEnabled(1, 0)).toBe(true);
  });
  it.each([2, 3, 4, 5, 6, 7])("paso %i con N-1 clases -> habilitado", (n) => {
    expect(isCaminoStepEnabled(n, n - 1)).toBe(true);
  });
  it.each([2, 3, 4, 5, 6, 7])("paso %i con N-2 clases -> bloqueado", (n) => {
    expect(isCaminoStepEnabled(n, n - 2)).toBe(false);
  });
  it("paso 7 con 99 clases -> habilitado", () => {
    expect(isCaminoStepEnabled(7, 99)).toBe(true);
  });
  it.each([0, 8, 2.5, Number.NaN])(
    "paso fuera de rango o no entero (%s) -> no",
    (n) => {
      expect(isCaminoStepEnabled(n, 99)).toBe(false);
    },
  );
  it("clases negativas se toman como 0 (paso 2 con -3 -> bloqueado)", () => {
    expect(isCaminoStepEnabled(2, -3)).toBe(false);
  });
  it("clases NaN se toman como 0 (paso 1 -> habilitado, paso 2 -> bloqueado)", () => {
    expect(isCaminoStepEnabled(1, Number.NaN)).toBe(true);
    expect(isCaminoStepEnabled(2, Number.NaN)).toBe(false);
  });
});

const row = (step: number, p: Partial<CaminoStepRow> = {}): CaminoStepRow => ({
  step,
  offeredAt: null,
  skippedAt: null,
  completedAt: null,
  ...p,
});
const statuses = (v: CaminoStepView[]): CaminoStepStatus[] =>
  v.map((x) => x.status);

describe("resolveCaminoSteps §3.4 (F-02, T-23)", () => {
  it("sin filas, 0 clases -> [disponible, bloqueado x6], largo 7 y pasos 1..7 en orden", () => {
    const v = resolveCaminoSteps({ classesSinceStart: 0, rows: [] });
    expect(v.map((x) => x.step)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(statuses(v)).toEqual([
      "disponible",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
    ]);
  });
  it("completed manda sobre skipped", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 0,
      rows: [row(1, { completedAt: FECHA, skippedAt: FECHA })],
    });
    expect(v[0].status).toBe("completado");
  });
  it("salteado: fila con skippedAt", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 0,
      rows: [row(1, { skippedAt: FECHA })],
    });
    expect(v[0].status).toBe("salteado");
  });
  it("F-02: salteé el II y fui a otra clase -> el III queda disponible", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 2,
      rows: [row(2, { skippedAt: FECHA })],
    });
    expect(statuses(v)).toEqual([
      "disponible",
      "salteado",
      "disponible",
      "bloqueado",
      "bloqueado",
      "bloqueado",
      "bloqueado",
    ]);
  });
  it("varios disponibles a la vez (4 clases, sin filas) -> 1 a 5 disponibles, 6 y 7 bloqueados", () => {
    const v = resolveCaminoSteps({ classesSinceStart: 4, rows: [] });
    expect(statuses(v)).toEqual([
      "disponible",
      "disponible",
      "disponible",
      "disponible",
      "disponible",
      "bloqueado",
      "bloqueado",
    ]);
  });
  it("offeredAt solo no cambia el estado", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 1,
      rows: [row(2, { offeredAt: FECHA })],
    });
    expect(v[1].status).toBe("disponible");
  });
  it("completado aunque este bloqueado por clases (lo hecho no se deshace)", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 0,
      rows: [row(5, { completedAt: FECHA })],
    });
    expect(v[4].status).toBe("completado");
  });
  it("filas fuera de rango o duplicadas se ignoran o se combinan, sin crash", () => {
    const v = resolveCaminoSteps({
      classesSinceStart: 0,
      rows: [
        row(0, { completedAt: FECHA }),
        row(8, { completedAt: FECHA }),
        row(3),
        row(3, { completedAt: FECHA }),
      ],
    });
    expect(v).toHaveLength(7);
    expect(v[2].status).toBe("completado");
    expect(v.filter((x) => x.status === "completado")).toHaveLength(1);
  });
});

describe("decideCaminoStepWrite (F-02, T-23)", () => {
  const todos = (s: CaminoStepStatus): CaminoStepView[] =>
    [1, 2, 3, 4, 5, 6, 7].map((step) => ({ step, status: s }));
  const con = (
    cambios: Record<number, CaminoStepStatus>,
    base: CaminoStepStatus,
  ) => todos(base).map((x) => ({ ...x, status: cambios[x.step] ?? x.status }));

  it.each([0, 8, 1.5])("paso %s -> invalid con las dos acciones", (n) => {
    expect(decideCaminoStepWrite(todos("disponible"), n, "complete")).toEqual({
      kind: "invalid",
    });
    expect(decideCaminoStepWrite(todos("disponible"), n, "skip")).toEqual({
      kind: "invalid",
    });
  });
  it("paso bloqueado -> locked con las dos acciones", () => {
    const v = con({ 4: "bloqueado" }, "disponible");
    expect(decideCaminoStepWrite(v, 4, "complete")).toEqual({ kind: "locked" });
    expect(decideCaminoStepWrite(v, 4, "skip")).toEqual({ kind: "locked" });
  });
  it("complete sobre completado -> already", () => {
    expect(decideCaminoStepWrite(todos("completado"), 3, "complete")).toEqual({
      kind: "already",
    });
  });
  it("skip sobre completado -> already", () => {
    expect(decideCaminoStepWrite(todos("completado"), 3, "skip")).toEqual({
      kind: "already",
    });
  });
  it("skip sobre salteado -> already", () => {
    const v = con({ 3: "salteado" }, "disponible");
    expect(decideCaminoStepWrite(v, 3, "skip")).toEqual({ kind: "already" });
  });
  it("complete sobre disponible -> apply sin completar todo", () => {
    expect(decideCaminoStepWrite(todos("disponible"), 3, "complete")).toEqual({
      kind: "apply",
      completesAll: false,
    });
  });
  it("complete sobre salteado -> apply (P-03: se completa desde la tarjeta)", () => {
    const v = con({ 3: "salteado" }, "disponible");
    expect(decideCaminoStepWrite(v, 3, "complete")).toEqual({
      kind: "apply",
      completesAll: false,
    });
  });
  it("skip sobre disponible -> apply sin completar todo", () => {
    expect(decideCaminoStepWrite(todos("disponible"), 3, "skip")).toEqual({
      kind: "apply",
      completesAll: false,
    });
  });
  it.each([7, 1, 4])(
    "complete del ultimo que falta (el %i) con los otros 6 completados -> completesAll",
    (falta) => {
      const v = con({ [falta]: "disponible" }, "completado");
      expect(decideCaminoStepWrite(v, falta, "complete")).toEqual({
        kind: "apply",
        completesAll: true,
      });
    },
  );
  it("complete con 5 completados y 1 salteado ajeno -> completesAll false", () => {
    const v = con({ 2: "salteado", 4: "disponible" }, "completado");
    expect(decideCaminoStepWrite(v, 4, "complete")).toEqual({
      kind: "apply",
      completesAll: false,
    });
  });
  it("skip con los otros 6 completados -> completesAll false", () => {
    const v = con({ 4: "disponible" }, "completado");
    expect(decideCaminoStepWrite(v, 4, "skip")).toEqual({
      kind: "apply",
      completesAll: false,
    });
  });
});

describe("pickCaminoAutoStep §3.6 (P-12, T-11, T-23)", () => {
  const vista = (m: Record<number, CaminoStepStatus>): CaminoStepView[] =>
    [1, 2, 3, 4, 5, 6, 7].map((step) => ({
      step,
      status: m[step] ?? "bloqueado",
    }));
  const base = {
    on: true,
    card: "pingpong" as CaminoCardKind,
    steps: vista({ 1: "disponible", 2: "disponible" }),
    offered: new Set<number>(),
    lastOfferDay: null as string | null,
    today: "2026-12-15",
  };

  it("apagado -> null", () => {
    expect(pickCaminoAutoStep({ ...base, on: false })).toBeNull();
  });
  it("tarjeta vieja -> null", () => {
    expect(pickCaminoAutoStep({ ...base, card: "viejo" })).toBeNull();
  });
  it("tarjeta none -> null", () => {
    expect(pickCaminoAutoStep({ ...base, card: "none" })).toBeNull();
  });
  it("ya ofreció hoy -> null aunque haya disponibles", () => {
    expect(
      pickCaminoAutoStep({ ...base, lastOfferDay: "2026-12-15" }),
    ).toBeNull();
  });
  it("ofreció ayer con el paso 2 disponible -> 2", () => {
    expect(pickCaminoAutoStep({ ...base, lastOfferDay: "2026-12-14" })).toBe(2);
  });
  it("el paso 1 nunca salta solo", () => {
    expect(
      pickCaminoAutoStep({ ...base, steps: vista({ 1: "disponible" }) }),
    ).toBeNull();
  });
  it("el menor disponible no ofrecido (2, 3 y 4 disponibles, ofrecido el 2) -> 3", () => {
    expect(
      pickCaminoAutoStep({
        ...base,
        steps: vista({
          1: "disponible",
          2: "disponible",
          3: "disponible",
          4: "disponible",
        }),
        offered: new Set([2]),
      }),
    ).toBe(3);
  });
  it("salteado no salta (2 salteado, 3 disponible) -> 3", () => {
    expect(
      pickCaminoAutoStep({
        ...base,
        steps: vista({ 1: "disponible", 2: "salteado", 3: "disponible" }),
      }),
    ).toBe(3);
  });
  it("completado no salta", () => {
    expect(
      pickCaminoAutoStep({
        ...base,
        steps: vista({ 1: "disponible", 2: "completado" }),
      }),
    ).toBeNull();
  });
  it("todos ofrecidos -> null", () => {
    expect(pickCaminoAutoStep({ ...base, offered: new Set([2]) })).toBeNull();
  });
  it("bloqueados no saltan (0 clases) -> null", () => {
    expect(
      pickCaminoAutoStep({ ...base, steps: vista({ 1: "disponible" }) }),
    ).toBeNull();
  });
});
