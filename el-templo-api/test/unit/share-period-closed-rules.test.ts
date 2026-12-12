/**
 * Unit tests de las reglas puras del ÚLTIMO PERÍODO CERRADO (fase 227, plan 04, D-01, D-02, D-04).
 *
 * Todas reciben «hoy» como parámetro (texto 'YYYY-MM-DD' local de la sede): ninguna lee el reloj,
 * así que los bordes de calendario (lunes, domingo, día 1, días 10 y 11, cambio de año, febrero
 * bisiesto) se prueban con fechas fijas y no rompen con el paso del tiempo.
 */

import { describe, it, expect } from "vitest";
import {
  MONTH_NOTICE_LAST_DAY,
  PERIOD_MIN_SESSIONS,
  isLastClosedRef,
  lastClosedMonthRef,
  lastClosedRef,
  lastClosedWeekRef,
  meetsPeriodMinimum,
  monthNoticeIsOpen,
  periodWindowOf,
} from "../../src/modules/share/period-rules";

describe("lastClosedWeekRef: el lunes de la semana anterior a la de hoy", () => {
  it.each([
    ["miércoles 16 (ejemplo de D-01)", "2026-12-16", 20261207],
    ["lunes 21: ya es la semana 14 al 20", "2026-12-21", 20261214],
    ["lunes 14: recién cerró la semana 7 al 13", "2026-12-14", 20261207],
    ["domingo 13: la semana en curso todavía no cerró", "2026-12-13", 20261130],
    ["sábado 12", "2026-12-12", 20261130],
    ["lunes 7: recién cerró la del 30 de noviembre", "2026-12-07", 20261130],
    ["cambio de año: lunes 4 de enero", "2027-01-04", 20261228],
    ["cambio de año: viernes 1 de enero", "2027-01-01", 20261221],
    ["jueves 1 de enero de 2026", "2026-01-01", 20251222],
    ["29 de febrero bisiesto (martes)", "2028-02-29", 20280221],
    ["sábado 4 de marzo tras el bisiesto", "2028-03-04", 20280221],
    ["lunes 1 de marzo tras febrero bisiesto", "2027-03-01", 20270222],
    ["lunes 28 de febrero de 2028", "2028-02-28", 20280221],
    ["mes que cambia dentro de la semana", "2026-12-02", 20261123],
  ])("%s", (_name, today, expected) => {
    expect(lastClosedWeekRef(today)).toBe(expected);
  });

  it("el resultado siempre tiene una ventana válida de lunes a domingo", () => {
    for (const today of [
      "2026-12-16",
      "2027-01-04",
      "2028-02-29",
      "2026-03-29",
    ]) {
      const window = periodWindowOf("week", lastClosedWeekRef(today));
      expect(window).not.toBeNull();
      // la ventana cerrada termina ANTES de hoy
      expect(window!.lastDay < today).toBe(true);
    }
  });

  it("todos los días de una misma semana dan la misma semana ofrecida", () => {
    const days = [
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ];
    expect(new Set(days.map(lastClosedWeekRef))).toEqual(new Set([20261207]));
    // y el lunes siguiente cambia
    expect(lastClosedWeekRef("2026-12-21")).toBe(20261214);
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

describe("lastClosedRef: elige por tipo", () => {
  it("semana y mes con el mismo hoy", () => {
    expect(lastClosedRef("week", "2026-12-16")).toBe(20261207);
    expect(lastClosedRef("month", "2026-12-16")).toBe(202611);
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

describe("isLastClosedRef: solo el último período cerrado es válido", () => {
  it("semana: la última cerrada sí; la vieja, la en curso y un día que no es lunes no", () => {
    expect(isLastClosedRef("week", 20261207, "2026-12-16")).toBe(true);
    expect(isLastClosedRef("week", 20261130, "2026-12-16")).toBe(false);
    expect(isLastClosedRef("week", 20261214, "2026-12-16")).toBe(false);
    expect(isLastClosedRef("week", 20261208, "2026-12-16")).toBe(false);
  });

  it("semana: el lunes siguiente la anterior deja de valer", () => {
    expect(isLastClosedRef("week", 20261207, "2026-12-20")).toBe(true);
    expect(isLastClosedRef("week", 20261207, "2026-12-21")).toBe(false);
    expect(isLastClosedRef("week", 20261214, "2026-12-21")).toBe(true);
  });

  it("mes: el último cerrado sí; el anterior y el en curso no", () => {
    expect(isLastClosedRef("month", 202611, "2026-12-05")).toBe(true);
    expect(isLastClosedRef("month", 202610, "2026-12-05")).toBe(false);
    expect(isLastClosedRef("month", 202612, "2026-12-05")).toBe(false);
  });

  it("mes: no depende del día 10 (la tarjeta lo sigue mostrando todo el mes)", () => {
    expect(isLastClosedRef("month", 202611, "2026-12-31")).toBe(true);
    expect(isLastClosedRef("month", 202611, "2027-01-01")).toBe(false);
    expect(isLastClosedRef("month", 202612, "2027-01-01")).toBe(true);
  });

  it("un ref futuro o un ref que no es entero da false", () => {
    expect(isLastClosedRef("week", 20271227, "2026-12-16")).toBe(false);
    expect(isLastClosedRef("month", 203001, "2026-12-16")).toBe(false);
    expect(isLastClosedRef("week", 20261207.5, "2026-12-16")).toBe(false);
    expect(isLastClosedRef("month", 202613, "2026-12-16")).toBe(false);
  });

  it("con un hoy inválido lanza, no devuelve false", () => {
    expect(() => isLastClosedRef("week", 20261207, "2026-13-01")).toThrow();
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

describe("un hoy inválido lanza en las funciones de «último cerrado»", () => {
  it.each(["2026-13-01", "", "2026-02-30", "hoy", "2026-1-1"])(
    "%j",
    (today) => {
      expect(() => lastClosedWeekRef(today)).toThrow();
      expect(() => lastClosedMonthRef(today)).toThrow();
      expect(() => lastClosedRef("week", today)).toThrow();
      expect(() => lastClosedRef("month", today)).toThrow();
      expect(() => monthNoticeIsOpen(today)).toThrow();
    },
  );
});

describe("pureza: las reglas no leen el reloj", () => {
  it("el mismo hoy da siempre lo mismo", () => {
    expect(lastClosedWeekRef("2026-12-16")).toBe(
      lastClosedWeekRef("2026-12-16"),
    );
    expect(lastClosedMonthRef("2026-12-16")).toBe(
      lastClosedMonthRef("2026-12-16"),
    );
  });
});
