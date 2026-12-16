/**
 * Unit tests de las reglas puras del PERÍODO QUE SE OFRECE (fase 227, plan 04, D-01, D-02, D-04;
 * desde el 2026-12-15 la semana se ofrece desde su viernes).
 *
 * Todas reciben «hoy» como parámetro (texto 'YYYY-MM-DD' local de la sede): ninguna lee el reloj,
 * así que los bordes de calendario (jueves, viernes, lunes, día 1, días 10 y 11, cambio de año, febrero
 * bisiesto) se prueban con fechas fijas y no rompen con el paso del tiempo.
 */

import { describe, it, expect } from "vitest";
import {
  MONTH_NOTICE_LAST_DAY,
  PERIOD_MIN_SESSIONS,
  isOfferedRef,
  isWeekOfferStartDay,
  lastClosedMonthRef,
  offeredRef,
  offeredWeekRef,
  meetsPeriodMinimum,
  monthNoticeIsOpen,
  periodWindowOf,
} from "../../src/modules/share/period-rules";

describe("offeredWeekRef: la semana se ofrece desde su viernes hasta el jueves siguiente", () => {
  it.each([
    ["miércoles 16: todavía la semana anterior", "2026-12-16", 20261207],
    ["jueves 17: último día de la semana anterior", "2026-12-17", 20261207],
    ["viernes 18: ya la semana en curso", "2026-12-18", 20261214],
    ["sábado 19: la semana en curso", "2026-12-19", 20261214],
    ["domingo 20: la semana en curso, que termina hoy", "2026-12-20", 20261214],
    ["lunes 21: la semana 14 al 20, ya cerrada", "2026-12-21", 20261214],
    ["lunes 14: la semana 7 al 13", "2026-12-14", 20261207],
    ["domingo 13", "2026-12-13", 20261207],
    ["sábado 12", "2026-12-12", 20261207],
    ["viernes 11", "2026-12-11", 20261207],
    ["jueves 10: todavía la del 30 de noviembre", "2026-12-10", 20261130],
    ["lunes 7: la del 30 de noviembre", "2026-12-07", 20261130],
    ["cambio de año: lunes 4 de enero", "2027-01-04", 20261228],
    [
      "cambio de año: viernes 1 de enero, semana que empezó en diciembre",
      "2027-01-01",
      20261228,
    ],
    ["jueves 1 de enero de 2026", "2026-01-01", 20251222],
    ["29 de febrero bisiesto (martes)", "2028-02-29", 20280221],
    ["sábado 4 de marzo tras el bisiesto", "2028-03-04", 20280228],
    ["lunes 1 de marzo tras febrero bisiesto", "2027-03-01", 20270222],
    ["lunes 28 de febrero de 2028", "2028-02-28", 20280221],
    [
      "miércoles con el mes cambiando en la semana anterior",
      "2026-12-02",
      20261123,
    ],
    [
      "viernes con el mes cambiando en la semana en curso",
      "2026-12-04",
      20261130,
    ],
  ])("%s", (_name, today, expected) => {
    expect(offeredWeekRef(today)).toBe(expected);
  });

  it("de viernes a domingo la semana ofrecida contiene a hoy; de lunes a jueves ya cerró", () => {
    const cases: Array<[string, boolean]> = [
      ["2026-12-14", false],
      ["2026-12-17", false],
      ["2026-12-18", true],
      ["2026-12-20", true],
      ["2027-01-01", true],
      ["2027-01-04", false],
      ["2028-02-29", false],
      ["2028-03-04", true],
      ["2026-03-29", true],
    ];
    for (const [today, inProgress] of cases) {
      const window = periodWindowOf("week", offeredWeekRef(today));
      expect(window).not.toBeNull();
      expect(window!.firstDay < today).toBe(true);
      expect(window!.lastDay >= today).toBe(inProgress);
    }
  });

  it("del viernes al jueves siguiente se ofrece la misma semana, y el viernes cambia", () => {
    const days = [
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ];
    expect(new Set(days.map(offeredWeekRef))).toEqual(new Set([20261207]));
    expect(offeredWeekRef("2026-12-10")).toBe(20261130);
    expect(offeredWeekRef("2026-12-18")).toBe(20261214);
  });
});

describe("isWeekOfferStartDay: solo el viernes (el día en que la espera de la clase rige)", () => {
  it.each([
    ["lunes", "2026-12-14", false],
    ["jueves", "2026-12-17", false],
    ["viernes", "2026-12-18", true],
    ["sábado", "2026-12-19", false],
    ["domingo", "2026-12-20", false],
    ["viernes 1 de enero", "2027-01-01", true],
  ])("%s %s → %s", (_name, today, expected) => {
    expect(isWeekOfferStartDay(today)).toBe(expected);
  });

  it("el viernes es el primer día en que se ofrece la semana en curso", () => {
    expect(offeredWeekRef("2026-12-17")).not.toBe(offeredWeekRef("2026-12-18"));
    expect(isWeekOfferStartDay("2026-12-18")).toBe(true);
  });

  it("con un hoy inválido lanza", () => {
    expect(() => isWeekOfferStartDay("2026-02-30")).toThrow();
  });
});

describe("lastClosedMonthRef: el mes anterior al de hoy", () => {
  it.each([
    ["día 1 de diciembre", "2026-12-01", 202611],
    ["último día de diciembre", "2026-12-31", 202611],
    ["enero: diciembre del año anterior", "2027-01-15", 202612],
    ["1 de enero", "2027-01-01", 202612],
    ["31 de enero", "2027-01-31", 202612],
    ["marzo: febrero", "2026-03-01", 202602],
    ["marzo bisiesto: febrero de 2028", "2028-03-10", 202802],
    ["mitad de mes", "2026-06-15", 202605],
  ])("%s", (_name, today, expected) => {
    expect(lastClosedMonthRef(today)).toBe(expected);
  });

  it("el mes ofrecido tiene ventana y termina antes de hoy", () => {
    for (const today of ["2026-12-01", "2027-01-01", "2028-03-01"]) {
      const window = periodWindowOf("month", lastClosedMonthRef(today));
      expect(window).not.toBeNull();
      expect(window!.lastDay < today).toBe(true);
    }
  });
});

describe("offeredRef: elige por tipo", () => {
  it("semana y mes con el mismo hoy", () => {
    expect(offeredRef("week", "2026-12-16")).toBe(20261207);
    expect(offeredRef("month", "2026-12-16")).toBe(202611);
  });
});

describe("monthNoticeIsOpen: el aviso del mes vale del día 1 al 10 inclusive (D-02)", () => {
  it("la constante es 10", () => {
    expect(MONTH_NOTICE_LAST_DAY).toBe(10);
  });

  it.each([
    ["2026-12-01", true],
    ["2026-12-09", true],
    ["2026-12-10", true],
    ["2026-12-11", false],
    ["2026-12-31", false],
    ["2027-01-01", true],
    ["2027-01-10", true],
    ["2027-01-11", false],
    ["2028-02-29", false],
    ["2028-03-01", true],
  ])("%s -> %s", (today, expected) => {
    expect(monthNoticeIsOpen(today)).toBe(expected);
  });
});

describe("mínimos de sesiones (D-04)", () => {
  it("son 2 para la semana y 4 para el mes", () => {
    expect(PERIOD_MIN_SESSIONS).toEqual({ week: 2, month: 4 });
  });

  it.each([
    ["week", 0, false],
    ["week", 1, false],
    ["week", 2, true],
    ["week", 7, true],
    ["month", 3, false],
    ["month", 4, true],
    ["month", 20, true],
  ] as const)("%s con %i sesiones -> %s", (kind, sessions, expected) => {
    expect(meetsPeriodMinimum(kind, sessions)).toBe(expected);
  });
});

describe("isOfferedRef: solo el período que se ofrece es válido", () => {
  it("semana: la que se ofrece sí; la vieja, la en curso antes de su viernes y un día que no es lunes no", () => {
    expect(isOfferedRef("week", 20261207, "2026-12-16")).toBe(true);
    expect(isOfferedRef("week", 20261130, "2026-12-16")).toBe(false);
    expect(isOfferedRef("week", 20261214, "2026-12-16")).toBe(false);
    expect(isOfferedRef("week", 20261208, "2026-12-16")).toBe(false);
  });

  it("semana: el viernes la en curso pasa a valer y la anterior deja de valer", () => {
    expect(isOfferedRef("week", 20261207, "2026-12-17")).toBe(true);
    expect(isOfferedRef("week", 20261214, "2026-12-17")).toBe(false);
    expect(isOfferedRef("week", 20261214, "2026-12-18")).toBe(true);
    expect(isOfferedRef("week", 20261207, "2026-12-18")).toBe(false);
    expect(isOfferedRef("week", 20261214, "2026-12-24")).toBe(true);
    expect(isOfferedRef("week", 20261214, "2026-12-25")).toBe(false);
    expect(isOfferedRef("week", 20261221, "2026-12-25")).toBe(true);
  });

  it("mes: el último cerrado sí; el anterior y el en curso no", () => {
    expect(isOfferedRef("month", 202611, "2026-12-05")).toBe(true);
    expect(isOfferedRef("month", 202610, "2026-12-05")).toBe(false);
    expect(isOfferedRef("month", 202612, "2026-12-05")).toBe(false);
  });

  it("mes: no depende del día 10 (la tarjeta lo sigue mostrando todo el mes)", () => {
    expect(isOfferedRef("month", 202611, "2026-12-31")).toBe(true);
    expect(isOfferedRef("month", 202611, "2027-01-01")).toBe(false);
    expect(isOfferedRef("month", 202612, "2027-01-01")).toBe(true);
  });

  it("un ref futuro o un ref que no es entero da false", () => {
    expect(isOfferedRef("week", 20271227, "2026-12-16")).toBe(false);
    expect(isOfferedRef("month", 203001, "2026-12-16")).toBe(false);
    expect(isOfferedRef("week", 20261207.5, "2026-12-16")).toBe(false);
    expect(isOfferedRef("month", 202613, "2026-12-16")).toBe(false);
  });

  it("con un hoy inválido lanza, no devuelve false", () => {
    expect(() => isOfferedRef("week", 20261207, "2026-13-01")).toThrow();
  });
});

describe("periodWindowOf", () => {
  it("semana: del lunes al domingo", () => {
    expect(periodWindowOf("week", 20261207)).toEqual({
      firstDay: "2026-12-07",
      lastDay: "2026-12-13",
    });
  });

  it("mes: febrero normal y bisiesto", () => {
    expect(periodWindowOf("month", 202602)).toEqual({
      firstDay: "2026-02-01",
      lastDay: "2026-02-28",
    });
    expect(periodWindowOf("month", 202802)).toEqual({
      firstDay: "2028-02-01",
      lastDay: "2028-02-29",
    });
  });

  it("diciembre cierra el 31", () => {
    expect(periodWindowOf("month", 202612)).toEqual({
      firstDay: "2026-12-01",
      lastDay: "2026-12-31",
    });
  });

  it("un ref que no corresponde da null", () => {
    expect(periodWindowOf("week", 20261208)).toBeNull();
    expect(periodWindowOf("month", 202613)).toBeNull();
  });
});

describe("un hoy inválido lanza en las funciones del período ofrecido", () => {
  it.each(["2026-13-01", "", "2026-02-30", "hoy", "2026-1-1"])(
    "%j",
    (today) => {
      expect(() => offeredWeekRef(today)).toThrow();
      expect(() => lastClosedMonthRef(today)).toThrow();
      expect(() => offeredRef("week", today)).toThrow();
      expect(() => offeredRef("month", today)).toThrow();
      expect(() => monthNoticeIsOpen(today)).toThrow();
    },
  );
});

describe("pureza: las reglas no leen el reloj", () => {
  it("el mismo hoy da siempre lo mismo", () => {
    expect(offeredWeekRef("2026-12-16")).toBe(offeredWeekRef("2026-12-16"));
    expect(lastClosedMonthRef("2026-12-16")).toBe(
      lastClosedMonthRef("2026-12-16"),
    );
  });
});
