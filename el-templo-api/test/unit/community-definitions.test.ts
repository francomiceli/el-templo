/**
 * Unit tests de las definiciones de Comunidad (fase 231, plan 01).
 *
 * Todo es puro, sin DB: quincenas (D-01, PD-01, PD-02), grupos (D-02), franjas
 * (D-06), sede de la quincena (PD-05), plan (PD-11), teléfono (PD-12) y la tabla
 * única de "sin medir" (T-06). Las fechas fijas son solo argumentos de
 * funciones puras.
 */

import { describe, it, expect } from "vitest";
import {
  ATTENDANCE_BANDS,
  FIRST_DATA_QUINCENA,
  FIRST_SELECTABLE_QUINCENA,
  GROUPS,
  PLAN_ROWS,
  PLATFORMS,
  QUINCENA_DAYS,
  TENURE_BANDS,
  attendanceBand,
  branchOfPeriod,
  closedQuincenas,
  consentOf,
  groupOf,
  hasAppGroup,
  isWithin,
  planReferenceDay,
  planRowOf,
  platformOf,
  previousQuincena,
  quincenaFrom,
  quincenaLabel,
  subscriptionOn,
  tenureBand,
  tenureDays,
  weeksOf,
  type PlanSubscription,
} from "../../src/modules/analytics/community-definitions";
import {
  SHARE_SINCE,
  UNMEASURED,
  unmeasured,
  type UnmeasuredKey,
} from "../../src/modules/analytics/community-unmeasured";
import * as definitions from "../../src/modules/analytics/community-definitions";

function dayOfWeek(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

describe("closedQuincenas (D-01, PD-01, PD-02)", () => {
  it("el domingo de cierre la quincena todavía no está", () => {
    // La que arranca el 2026-12-07 termina el domingo 2026-12-20.
    expect(closedQuincenas("2026-12-20")).toEqual([]);
  });

  it("el lunes siguiente al cierre la quincena sí está", () => {
    const list = closedQuincenas("2026-12-21");
    expect(list.map((q) => q.start)).toEqual(["2026-12-07"]);
    expect(list[0].end).toBe("2026-12-20");
  });

  it("el 2026-12-22 devuelve solo la que empieza el 2026-12-07", () => {
    const list = closedQuincenas("2026-12-22");
    expect(list).toEqual([
      { start: "2026-12-07", end: "2026-12-20", label: "7 al 20 de diciembre" },
    ]);
  });

  it("la más nueva primero, y cada una arranca 14 días después de la anterior", () => {
    const list = closedQuincenas("2027-02-15");
    expect(list.length).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < list.length - 1; i++) {
      expect(list[i].start > list[i + 1].start).toBe(true);
    }
    expect(list.map((q) => q.start).slice(0, 2)).toEqual([
      "2027-02-01",
      "2027-01-18",
    ]);
  });

  it("ninguna arranca antes de FIRST_SELECTABLE_QUINCENA, aunque haya datos de antes", () => {
    const list = closedQuincenas("2027-06-01");
    expect(list[list.length - 1].start).toBe(FIRST_SELECTABLE_QUINCENA);
    expect(list.every((q) => q.start >= FIRST_SELECTABLE_QUINCENA)).toBe(true);
    // La del ancla (23-11) tiene datos pero no se ofrece: no tendría anterior.
    expect(list.some((q) => q.start === FIRST_DATA_QUINCENA)).toBe(false);
    expect(closedQuincenas("2026-11-30")).toEqual([]);
  });

  it("todas empiezan en lunes, terminan en domingo y duran 14 días", () => {
    for (const q of closedQuincenas("2027-06-01")) {
      expect(dayOfWeek(q.start)).toBe(1);
      expect(dayOfWeek(q.end)).toBe(0);
    }
    expect(QUINCENA_DAYS).toBe(14);
  });

  it("las quincenas caen en el ritmo de 14 días desde el ancla del 23-11", () => {
    expect(dayOfWeek(FIRST_DATA_QUINCENA)).toBe(1);
    expect(previousQuincena({ start: FIRST_SELECTABLE_QUINCENA }).start).toBe(
      FIRST_DATA_QUINCENA,
    );
  });
});

describe("previousQuincena y weeksOf (D-01, D-19)", () => {
  it("la anterior dura 14 días de lunes a domingo", () => {
    const previous = previousQuincena({ start: "2026-12-21" });
    expect(previous).toEqual({
      start: "2026-12-07",
      end: "2026-12-20",
      label: "7 al 20 de diciembre",
    });
  });

  it("cruza el año sin perder días", () => {
    const previous = previousQuincena({ start: "2027-01-04" });
    expect(previous.start).toBe("2026-12-21");
    expect(previous.end).toBe("2027-01-03");
    expect(dayOfWeek(previous.start)).toBe(1);
    expect(dayOfWeek(previous.end)).toBe(0);
  });

  it("weeksOf devuelve dos semanas de 7 días de lunes a domingo", () => {
    const [first, second] = weeksOf({ start: "2026-12-21" });
    expect(first).toEqual({ start: "2026-12-21", end: "2026-12-27" });
    expect(second).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(dayOfWeek(first.start)).toBe(1);
    expect(dayOfWeek(first.end)).toBe(0);
    expect(dayOfWeek(second.start)).toBe(1);
    expect(dayOfWeek(second.end)).toBe(0);
  });

  it("isWithin incluye los dos extremos", () => {
    const q = quincenaFrom("2026-12-07");
    expect(isWithin("2026-12-06", q)).toBe(false);
    expect(isWithin("2026-12-07", q)).toBe(true);
    expect(isWithin("2026-12-20", q)).toBe(true);
    expect(isWithin("2026-12-21", q)).toBe(false);
  });
});

describe("quincenaLabel", () => {
  it("mismo mes: '7 al 20 de diciembre'", () => {
    expect(quincenaLabel("2026-12-07", "2026-12-20")).toBe(
      "7 al 20 de diciembre",
    );
  });

  it("dos meses: '21 de diciembre al 3 de enero'", () => {
    expect(quincenaLabel("2026-12-21", "2027-01-03")).toBe(
      "21 de diciembre al 3 de enero",
    );
  });

  it("quincenaFrom arma la etiqueta con el mismo criterio", () => {
    expect(quincenaFrom("2026-12-21").label).toBe(
      "21 de diciembre al 3 de enero",
    );
    expect(quincenaFrom("2027-03-01").label).toBe("1 al 14 de marzo");
  });
});

describe("groupOf (D-02, PD-09)", () => {
  const facts = (gave: boolean, openedList: boolean, openedApp: boolean) => ({
    gave,
    openedList,
    openedApp,
  });

  it("los cuatro grupos", () => {
    expect(groupOf(facts(true, false, true))).toBe("gives");
    expect(groupOf(facts(false, true, true))).toBe("watches");
    expect(groupOf(facts(false, false, true))).toBe("app_only");
    expect(groupOf(facts(false, false, false))).toBe("no_app");
  });

  it("regaló y miró: Da gana (se decide en ese orden)", () => {
    expect(groupOf(facts(true, true, true))).toBe("gives");
  });

  it("miró y no consta que abrió la app: Mira", () => {
    expect(groupOf(facts(false, true, false))).toBe("watches");
  });

  it("dio y no consta que abrió la app: Da", () => {
    expect(groupOf(facts(true, false, false))).toBe("gives");
    expect(groupOf(facts(true, true, false))).toBe("gives");
  });

  it("cada combinación de las 8 cae en uno solo de los cuatro grupos", () => {
    const keys = new Set(GROUPS.map((g) => g.key));
    for (const gave of [true, false]) {
      for (const list of [true, false]) {
        for (const app of [true, false]) {
          expect(keys.has(groupOf(facts(gave, list, app)))).toBe(true);
        }
      }
    }
  });

  it("GROUPS trae plural, singular y definición, en el orden de decisión", () => {
    expect(GROUPS.map((g) => g.key)).toEqual([
      "gives",
      "watches",
      "app_only",
      "no_app",
    ]);
    expect(GROUPS.map((g) => g.label)).toEqual([
      "Dan",
      "Miran",
      "Con app, sin comunidad",
      "Sin app",
    ]);
    expect(GROUPS.map((g) => g.singular)).toEqual([
      "Da",
      "Mira",
      "Con app, sin comunidad",
      "Sin app",
    ]);
    for (const g of GROUPS) expect(g.definition.length).toBeGreaterThan(0);
  });

  it("'con app' son los tres primeros grupos (PD-09)", () => {
    expect(hasAppGroup("gives")).toBe(true);
    expect(hasAppGroup("watches")).toBe(true);
    expect(hasAppGroup("app_only")).toBe(true);
    expect(hasAppGroup("no_app")).toBe(false);
  });

  it("D-03: no existe núcleo, ocasional ni escala por cantidad de listas", () => {
    const names = Object.keys(definitions).join(" ").toLowerCase();
    expect(names).not.toMatch(/nucleo|núcleo|ocasional|core|occasional/);
    expect(names).not.toMatch(/listcount|listscale|onegift|singlegift/);
    expect(GROUPS).toHaveLength(4);
  });
});

describe("franjas de asistencia (D-06)", () => {
  it.each([
    [1, "1_2"],
    [2, "1_2"],
    [3, "3_4"],
    [4, "3_4"],
    [5, "5_6"],
    [6, "5_6"],
    [7, "7_plus"],
    [15, "7_plus"],
  ])("%i asistencias caen en %s", (attendances, band) => {
    expect(attendanceBand(attendances)).toBe(band);
  });

  it("hay cuatro franjas con su texto", () => {
    expect(ATTENDANCE_BANDS.map((b) => b.label)).toEqual([
      "1 a 2",
      "3 a 4",
      "5 a 6",
      "7 o más",
    ]);
  });
});

describe("franjas de antigüedad (D-06, PD-10)", () => {
  it.each([
    [-3, "lt1m"],
    [0, "lt1m"],
    [29, "lt1m"],
    [30, "1to3m"],
    [89, "1to3m"],
    [90, "3to12m"],
    [364, "3to12m"],
    [365, "gt12m"],
    [2000, "gt12m"],
  ])("%i días caen en %s", (days, band) => {
    expect(tenureBand(days)).toBe(band);
  });

  it("hay cuatro franjas con su texto", () => {
    expect(TENURE_BANDS.map((b) => b.label)).toEqual([
      "Menos de 1 mes",
      "1 a 3 meses",
      "3 a 12 meses",
      "Más de 12 meses",
    ]);
  });

  it("tenureDays toma la fecha más temprana y cuenta hasta el inicio de la quincena", () => {
    expect(tenureDays(["2026-11-07", "2026-10-08"], "2026-12-07")).toBe(60);
    expect(tenureDays([null, "2026-11-07"], "2026-12-07")).toBe(30);
  });

  it("tenureDays: primera fecha dentro de la quincena es negativa y cae en menos de 1 mes", () => {
    const days = tenureDays(["2026-12-10"], "2026-12-07");
    expect(days).toBe(-3);
    expect(tenureBand(days)).toBe("lt1m");
  });

  it("tenureDays: sin ninguna fecha cuenta 0", () => {
    expect(tenureDays([null, null], "2026-12-07")).toBe(0);
    expect(tenureDays([], "2026-12-07")).toBe(0);
  });
});

describe("branchOfPeriod (PD-05)", () => {
  it("gana la sede con más asistencias", () => {
    expect(
      branchOfPeriod([
        { branchId: 7, sessionDate: "2026-12-07" },
        { branchId: 3, sessionDate: "2026-12-08" },
        { branchId: 3, sessionDate: "2026-12-09" },
      ]),
    ).toBe(3);
  });

  it("si empatan, la de la asistencia más reciente", () => {
    expect(
      branchOfPeriod([
        { branchId: 3, sessionDate: "2026-12-08" },
        { branchId: 9, sessionDate: "2026-12-10" },
        { branchId: 3, sessionDate: "2026-12-07" },
        { branchId: 9, sessionDate: "2026-12-09" },
      ]),
    ).toBe(9);
  });

  it("si siguen empatadas, el id menor", () => {
    expect(
      branchOfPeriod([
        { branchId: 9, sessionDate: "2026-12-10" },
        { branchId: 4, sessionDate: "2026-12-10" },
      ]),
    ).toBe(4);
  });

  it("sin asistencias no hay sede", () => {
    expect(branchOfPeriod([])).toBeNull();
  });
});

describe("plan (D-16, PD-11)", () => {
  const sub = (
    overrides: Partial<PlanSubscription> = {},
  ): PlanSubscription => ({
    id: 1,
    startDate: "2026-12-01",
    endDate: "2027-01-01",
    status: "active",
    cancelledOn: null,
    durationDays: 30,
    isTrial: false,
    membershipKind: "paga",
    ...overrides,
  });

  it("el día de referencia es el inicio de la quincena más 7", () => {
    expect(planReferenceDay("2026-12-07")).toBe("2026-12-14");
  });

  it("PLAN_ROWS son las siete filas, con su texto", () => {
    expect(PLAN_ROWS.map((r) => r.label)).toEqual([
      "Mensual",
      "3 a 4 meses",
      "6 meses o más",
      "De prueba",
      "Bonificado",
      "Wellhub",
      "Sin plan vigente",
    ]);
  });

  it.each([
    [30, "monthly"],
    [31, "monthly"],
    [32, "3to4m"],
    [120, "3to4m"],
    [121, "6m_plus"],
    [365, "6m_plus"],
  ])("planRowOf: %i días es %s", (durationDays, row) => {
    expect(planRowOf(sub({ durationDays }), false)).toBe(row);
  });

  it("planRowOf: de prueba y bonificado", () => {
    expect(planRowOf(sub({ isTrial: true }), false)).toBe("trial");
    expect(planRowOf(sub({ membershipKind: "bonificada" }), false)).toBe(
      "bonus",
    );
    expect(planRowOf(sub({ membershipKind: "staff" }), false)).toBe("bonus");
  });

  it("planRowOf: de prueba gana sobre bonificada", () => {
    expect(
      planRowOf(sub({ isTrial: true, membershipKind: "bonificada" }), false),
    ).toBe("trial");
  });

  it("planRowOf: sin suscripción, Wellhub si asistió por Wellhub y si no Sin plan vigente (D-17)", () => {
    expect(planRowOf(null, true)).toBe("wellhub");
    expect(planRowOf(null, false)).toBe("none");
  });

  it("planRowOf: con suscripción vigente, Wellhub no pisa el plan", () => {
    expect(planRowOf(sub(), true)).toBe("monthly");
  });

  it("subscriptionOn: vale inicio <= día <= fin, extremos incluidos", () => {
    const s = sub({ startDate: "2026-12-07", endDate: "2026-12-20" });
    expect(subscriptionOn([s], "2026-12-06")).toBeNull();
    expect(subscriptionOn([s], "2026-12-07")).toBe(s);
    expect(subscriptionOn([s], "2026-12-20")).toBe(s);
    expect(subscriptionOn([s], "2026-12-21")).toBeNull();
  });

  it("subscriptionOn: sin fin (end_date NULL) vale para siempre", () => {
    const s = sub({ endDate: null });
    expect(subscriptionOn([s], "2030-01-01")).toBe(s);
  });

  it("subscriptionOn: cancelada, el fin es el menor entre end_date y el día de la baja", () => {
    const s = sub({
      status: "cancelled",
      cancelledOn: "2026-12-10",
      endDate: "2027-01-01",
    });
    expect(subscriptionOn([s], "2026-12-10")).toBe(s);
    expect(subscriptionOn([s], "2026-12-11")).toBeNull();
    const sinFin = sub({
      status: "cancelled",
      cancelledOn: "2026-12-10",
      endDate: null,
    });
    expect(subscriptionOn([sinFin], "2026-12-11")).toBeNull();
  });

  it("subscriptionOn: la baja posterior al end_date no lo alarga", () => {
    const s = sub({
      status: "cancelled",
      cancelledOn: "2027-02-01",
      endDate: "2026-12-15",
    });
    expect(subscriptionOn([s], "2026-12-16")).toBeNull();
  });

  it("subscriptionOn: cancelada el día de inicio o antes se descarta", () => {
    const sameDay = sub({
      status: "cancelled",
      startDate: "2026-12-05",
      cancelledOn: "2026-12-05",
    });
    const before = sub({
      id: 2,
      status: "cancelled",
      startDate: "2026-12-05",
      cancelledOn: "2026-12-01",
    });
    expect(subscriptionOn([sameDay, before], "2026-12-05")).toBeNull();
    expect(subscriptionOn([sameDay, before], "2026-12-10")).toBeNull();
  });

  it("subscriptionOn: una que termina antes de empezar se descarta", () => {
    const s = sub({ startDate: "2026-12-10", endDate: "2026-12-05" });
    expect(subscriptionOn([s], "2026-12-10")).toBeNull();
  });

  it("subscriptionOn: con dos planes gana la mayor duración", () => {
    const monthly = sub({ id: 5, durationDays: 30 });
    const long = sub({ id: 2, durationDays: 180 });
    expect(subscriptionOn([monthly, long], "2026-12-14")).toBe(long);
    expect(
      planRowOf(subscriptionOn([monthly, long], "2026-12-14"), false),
    ).toBe("6m_plus");
  });

  it("subscriptionOn: a igual duración gana la que no es de prueba, y después el id mayor", () => {
    const trial = sub({ id: 9, isTrial: true });
    const paid = sub({ id: 3 });
    expect(subscriptionOn([trial, paid], "2026-12-14")).toBe(paid);
    const paidNewer = sub({ id: 4 });
    expect(subscriptionOn([paid, paidNewer], "2026-12-14")).toBe(paidNewer);
    expect(subscriptionOn([paidNewer, paid], "2026-12-14")).toBe(paidNewer);
  });

  it("subscriptionOn: sin suscripciones no hay plan", () => {
    expect(subscriptionOn([], "2026-12-14")).toBeNull();
  });
});

describe("platformOf (D-11, PD-12)", () => {
  it("manda la plataforma del último ingreso que la trae", () => {
    expect(
      platformOf({ loginPlatform: "ios", tokenPlatforms: ["android"] }),
    ).toBe("ios");
    expect(platformOf({ loginPlatform: "web", tokenPlatforms: [] })).toBe(
      "web",
    );
  });

  it("sin ingreso con plataforma, la del token cuando es una sola", () => {
    expect(
      platformOf({ loginPlatform: null, tokenPlatforms: ["android"] }),
    ).toBe("android");
    expect(
      platformOf({ loginPlatform: null, tokenPlatforms: ["ios", "ios"] }),
    ).toBe("ios");
  });

  it("dos plataformas de token: sin dato (no se adivina)", () => {
    expect(
      platformOf({ loginPlatform: null, tokenPlatforms: ["android", "ios"] }),
    ).toBe("unknown");
  });

  it("nada: sin dato", () => {
    expect(platformOf({ loginPlatform: null, tokenPlatforms: [] })).toBe(
      "unknown",
    );
  });

  it("un valor que no es plataforma conocida no cuenta como dato", () => {
    expect(platformOf({ loginPlatform: "", tokenPlatforms: [] })).toBe(
      "unknown",
    );
    expect(
      platformOf({ loginPlatform: "symbian", tokenPlatforms: ["android"] }),
    ).toBe("android");
  });

  it("PLATFORMS: Android, iPhone, Web y Sin dato", () => {
    expect(PLATFORMS.map((p) => p.label)).toEqual([
      "Android",
      "iPhone",
      "Web",
      "Sin dato",
    ]);
  });
});

describe("consentOf (D-04)", () => {
  it("acepto, no_acepto y sin responder", () => {
    expect(consentOf("acepto")).toBe("accepted");
    expect(consentOf("no_acepto")).toBe("declined");
    expect(consentOf(null)).toBe("unanswered");
  });
});

describe("tabla única de sin medir (T-06)", () => {
  const keys = Object.keys(UNMEASURED) as UnmeasuredKey[];

  it("trae las nueve claves del plan", () => {
    expect(keys.sort()).toEqual(
      [
        "comeback.share",
        "comeback.encuentros",
        "comeback.agora",
        "comeback.olimpo",
        "gift.sheet",
        "share.step",
        "encuentros.viewed",
        "encuentros.attended",
        "encuentros.notice",
      ].sort(),
    );
  });

  it.each(Object.keys(UNMEASURED) as UnmeasuredKey[])(
    "%s: razón no vacía, de una línea y sin contar encuentros",
    (key) => {
      const { reason } = unmeasured(key);
      expect(reason.trim().length).toBeGreaterThan(0);
      expect(reason).not.toMatch(/\n/);
      expect(reason).not.toMatch(/hubo|solo un encuentro|un solo encuentro/i);
      expect(reason).not.toMatch(/\d+ encuentros/i);
    },
  );

  it("unmeasured devuelve el objeto 'sin medir' con razón y desde cuándo", () => {
    expect(unmeasured("encuentros.attended")).toEqual({
      measured: false,
      reason: "No se toma asistencia en los encuentros.",
      since: null,
    });
    expect(unmeasured("comeback.share").since).toBe(SHARE_SINCE);
  });

  it("las razones fijadas por el plan", () => {
    expect(unmeasured("comeback.encuentros").reason).toBe(
      "Se sabe quién se anotó, no quién lo abrió.",
    );
    expect(unmeasured("share.step").reason).toBe(
      "La app no registra este paso en esta pieza.",
    );
    expect(unmeasured("encuentros.viewed").reason).toBe(
      "Se sabrá cuando haya cuatro semanas del registro nuevo.",
    );
    expect(unmeasured("encuentros.notice").reason).toBe(
      "Los avisos se borran a los 90 días.",
    );
    expect(unmeasured("gift.sheet").reason).toMatch(
      /^Se sabrá cuando haya cuatro semanas del registro nuevo\./,
    );
  });

  it("'desde' es una fecha o null: 15-12 compartir, 22-12 lo que mide la 230", () => {
    expect(SHARE_SINCE).toBe("2026-12-15");
    expect(unmeasured("comeback.agora").since).toBe("2026-12-22");
    expect(unmeasured("comeback.olimpo").since).toBe("2026-12-22");
    expect(unmeasured("gift.sheet").since).toBe("2026-12-22");
    for (const key of keys) {
      const { since } = unmeasured(key);
      expect(since === null || /^\d{4}-\d{2}-\d{2}$/.test(since)).toBe(true);
    }
  });
});
