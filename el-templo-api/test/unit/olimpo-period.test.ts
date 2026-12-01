/**
 * Unit tests del período de cada tabla del Olimpo (fase 221, plan 22, D-29).
 *
 * Puro: el reloj se inyecta (`now`). Las fechas históricas escritas a mano no
 * vencen porque las funciones no leen el reloj del sistema.
 */

import { describe, it, expect } from "vitest";
import {
  OLIMPO_PERIOD_KEYS,
  olimpoMonthWindow,
  olimpoPeriodWindow,
} from "../../src/modules/aura/olimpo-period";
import { olimpoWeekWindow } from "../../src/modules/aura/olimpo-week";

const BUENOS_AIRES = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const HOUR_MS = 60 * 60 * 1000;

const iso = (d: Date) => d.toISOString();

describe("olimpoMonthWindow", () => {
  it("Buenos Aires, último segundo del mes: sigue en noviembre", () => {
    const w = olimpoMonthWindow(
      BUENOS_AIRES,
      new Date("2026-12-01T02:59:59Z"),
      "esta",
    );
    expect(w.key).toBe("esta");
    expect(w.start).toBe("2026-11-01");
    expect(w.end).toBe("2026-11-30");
    expect(iso(w.from)).toBe("2026-11-01T03:00:00.000Z");
    expect(iso(w.to)).toBe("2026-12-01T03:00:00.000Z");
  });

  it("Buenos Aires, primer segundo del mes: esta es diciembre y la pasada es noviembre", () => {
    const now = new Date("2026-12-01T03:00:00Z");
    const esta = olimpoMonthWindow(BUENOS_AIRES, now, "esta");
    expect(esta.start).toBe("2026-12-01");
    expect(esta.end).toBe("2026-12-31");
    expect(iso(esta.from)).toBe("2026-12-01T03:00:00.000Z");
    expect(iso(esta.to)).toBe("2027-01-01T03:00:00.000Z");

    const pasada = olimpoMonthWindow(BUENOS_AIRES, now, "pasada");
    expect(pasada.key).toBe("pasada");
    expect(pasada.start).toBe("2026-11-01");
    expect(pasada.end).toBe("2026-11-30");
    expect(iso(pasada.from)).toBe("2026-11-01T03:00:00.000Z");
    expect(iso(pasada.to)).toBe("2026-12-01T03:00:00.000Z");
  });

  it("el último día del mes sigue en diciembre y el 1 de enero cambia de año", () => {
    for (const at of ["2026-12-31T20:00:00Z", "2027-01-01T02:59:59Z"]) {
      const w = olimpoMonthWindow(BUENOS_AIRES, new Date(at), "esta");
      expect(w.start).toBe("2026-12-01");
      expect(w.end).toBe("2026-12-31");
    }
    const now = new Date("2027-01-01T03:00:00Z");
    const esta = olimpoMonthWindow(BUENOS_AIRES, now, "esta");
    expect(esta.start).toBe("2027-01-01");
    expect(esta.end).toBe("2027-01-31");
    const pasada = olimpoMonthWindow(BUENOS_AIRES, now, "pasada");
    expect(pasada.start).toBe("2026-12-01");
    expect(pasada.end).toBe("2026-12-31");
  });

  it("febrero: 28 días, 29 en año bisiesto, y la pasada de marzo termina en febrero", () => {
    const feb = olimpoMonthWindow(
      BUENOS_AIRES,
      new Date("2027-02-10T15:00:00Z"),
      "esta",
    );
    expect(feb.end).toBe("2027-02-28");
    expect(iso(feb.to)).toBe("2027-03-01T03:00:00.000Z");

    const bisiesto = olimpoMonthWindow(
      BUENOS_AIRES,
      new Date("2028-02-10T15:00:00Z"),
      "esta",
    );
    expect(bisiesto.end).toBe("2028-02-29");
    expect(iso(bisiesto.to)).toBe("2028-03-01T03:00:00.000Z");

    const pasada = olimpoMonthWindow(
      BUENOS_AIRES,
      new Date("2027-03-10T15:00:00Z"),
      "pasada",
    );
    expect(pasada.start).toBe("2027-02-01");
    expect(pasada.end).toBe("2027-02-28");
  });

  it("Madrid, mes del cambio de hora de primavera: dura 743 horas, no 744", () => {
    const w = olimpoMonthWindow(
      MADRID,
      new Date("2026-03-15T12:00:00Z"),
      "esta",
    );
    expect(w.start).toBe("2026-03-01");
    expect(w.end).toBe("2026-03-31");
    expect(iso(w.from)).toBe("2026-02-28T23:00:00.000Z");
    expect(iso(w.to)).toBe("2026-03-31T22:00:00.000Z");
    expect((w.to.getTime() - w.from.getTime()) / HOUR_MS).toBe(743);
  });

  it("Madrid, mes del cambio de hora de otoño: dura 745 horas", () => {
    const w = olimpoMonthWindow(
      MADRID,
      new Date("2026-10-15T12:00:00Z"),
      "esta",
    );
    expect(w.start).toBe("2026-10-01");
    expect(w.end).toBe("2026-10-31");
    expect(iso(w.from)).toBe("2026-09-30T22:00:00.000Z");
    expect(iso(w.to)).toBe("2026-10-31T23:00:00.000Z");
    expect((w.to.getTime() - w.from.getTime()) / HOUR_MS).toBe(745);
  });

  it("dos zonas, el mismo instante: ya es marzo en Madrid y todavía febrero en Buenos Aires", () => {
    const now = new Date("2026-02-28T23:00:00Z");
    expect(olimpoMonthWindow(MADRID, now, "esta").start).toBe("2026-03-01");
    expect(olimpoMonthWindow(BUENOS_AIRES, now, "esta").start).toBe(
      "2026-02-01",
    );
  });

  it("el fin de la pasada es el comienzo de esta: no se pisan ni dejan hueco", () => {
    const instants = [
      "2026-12-01T02:59:59Z",
      "2026-12-01T03:00:00Z",
      "2027-01-01T03:00:00Z",
      "2027-02-10T15:00:00Z",
      "2028-02-10T15:00:00Z",
      "2026-03-15T12:00:00Z",
      "2026-10-15T12:00:00Z",
    ];
    for (const tz of [BUENOS_AIRES, MADRID]) {
      for (const at of instants) {
        const now = new Date(at);
        const esta = olimpoMonthWindow(tz, now, "esta");
        const pasada = olimpoMonthWindow(tz, now, "pasada");
        expect(pasada.to.getTime()).toBe(esta.from.getTime());
      }
    }
  });
});

describe("OLIMPO_PERIOD_KEYS", () => {
  it("es esta y pasada, en ese orden", () => {
    expect([...OLIMPO_PERIOD_KEYS]).toEqual(["esta", "pasada"]);
  });
});

describe("olimpoPeriodWindow", () => {
  it('"month" devuelve lo mismo que olimpoMonthWindow', () => {
    const now = new Date("2026-12-01T03:00:00Z");
    for (const key of OLIMPO_PERIOD_KEYS) {
      expect(olimpoPeriodWindow("month", BUENOS_AIRES, now, key)).toEqual(
        olimpoMonthWindow(BUENOS_AIRES, now, key),
      );
    }
  });

  it('"week" da el lunes y el domingo, con los mismos límites que olimpoWeekWindow', () => {
    const now = new Date("2026-11-30T03:00:00Z");
    const esta = olimpoPeriodWindow("week", BUENOS_AIRES, now, "esta");
    const base = olimpoWeekWindow(BUENOS_AIRES, now, "esta");
    expect(esta.start).toBe("2026-11-30");
    expect(esta.end).toBe("2026-12-06");
    expect(esta.from).toEqual(base.from);
    expect(esta.to).toEqual(base.to);

    const pasada = olimpoPeriodWindow("week", BUENOS_AIRES, now, "pasada");
    expect(pasada.start).toBe("2026-11-23");
    expect(pasada.end).toBe("2026-11-29");
  });
});
