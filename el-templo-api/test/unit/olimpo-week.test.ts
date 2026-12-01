/**
 * Unit tests de la semana del Olimpo por zona horaria (fase 221, D-05).
 *
 * Puro: el reloj se inyecta (`now`). Las fechas históricas escritas a mano no
 * vencen porque la función no lee el reloj del sistema.
 */

import { describe, it, expect } from "vitest";
import {
  OLIMPO_WEEK_KEYS,
  olimpoWeekWindow,
} from "../../src/modules/aura/olimpo-week";

const BUENOS_AIRES = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const HOUR_MS = 60 * 60 * 1000;

const iso = (d: Date) => d.toISOString();

describe("olimpoWeekWindow", () => {
  it("Buenos Aires, domingo 23:59:59 local: sigue en la semana del lunes 23", () => {
    const w = olimpoWeekWindow(
      BUENOS_AIRES,
      new Date("2026-11-30T02:59:59Z"),
      "esta",
    );
    expect(w.key).toBe("esta");
    expect(w.monday).toBe("2026-11-23");
    expect(iso(w.from)).toBe("2026-11-23T03:00:00.000Z");
    expect(iso(w.to)).toBe("2026-11-30T03:00:00.000Z");
  });

  it("Buenos Aires, lunes 00:00 local: arranca la semana nueva y la pasada es la que terminó", () => {
    const now = new Date("2026-11-30T03:00:00Z");
    const esta = olimpoWeekWindow(BUENOS_AIRES, now, "esta");
    expect(esta.monday).toBe("2026-11-30");
    expect(iso(esta.from)).toBe("2026-11-30T03:00:00.000Z");
    expect(iso(esta.to)).toBe("2026-12-07T03:00:00.000Z");

    const pasada = olimpoWeekWindow(BUENOS_AIRES, now, "pasada");
    expect(pasada.key).toBe("pasada");
    expect(pasada.monday).toBe("2026-11-23");
    expect(iso(pasada.from)).toBe("2026-11-23T03:00:00.000Z");
    expect(iso(pasada.to)).toBe("2026-11-30T03:00:00.000Z");
  });

  it("el fin de la pasada es el comienzo de esta: no se pisan ni dejan hueco", () => {
    for (const [tz, now] of [
      [BUENOS_AIRES, new Date("2026-11-30T03:00:00Z")],
      [MADRID, new Date("2026-03-25T12:00:00Z")],
      [MADRID, new Date("2026-10-21T12:00:00Z")],
    ] as const) {
      const esta = olimpoWeekWindow(tz, now, "esta");
      const pasada = olimpoWeekWindow(tz, now, "pasada");
      expect(pasada.to.getTime()).toBe(esta.from.getTime());
    }
  });

  it("Madrid: a la medianoche local del lunes ya es la semana nueva, mientras Buenos Aires sigue en la anterior", () => {
    const now = new Date("2026-11-29T23:00:00Z");
    const madrid = olimpoWeekWindow(MADRID, now, "esta");
    expect(madrid.monday).toBe("2026-11-30");
    expect(iso(madrid.from)).toBe("2026-11-29T23:00:00.000Z");

    const buenosAires = olimpoWeekWindow(BUENOS_AIRES, now, "esta");
    expect(buenosAires.monday).toBe("2026-11-23");
  });

  it("Madrid, semana del cambio de hora: dura 167 horas y los bordes son las 00:00 locales", () => {
    const w = olimpoWeekWindow(
      MADRID,
      new Date("2026-03-25T12:00:00Z"),
      "esta",
    );
    expect(w.monday).toBe("2026-03-23");
    expect(iso(w.from)).toBe("2026-03-22T23:00:00.000Z");
    expect(iso(w.to)).toBe("2026-03-29T22:00:00.000Z");
    expect((w.to.getTime() - w.from.getTime()) / HOUR_MS).toBe(167);
  });

  it("Madrid, semana del cambio de hora de otoño: dura 169 horas", () => {
    const w = olimpoWeekWindow(
      MADRID,
      new Date("2026-10-21T12:00:00Z"),
      "esta",
    );
    expect(w.monday).toBe("2026-10-19");
    expect(iso(w.from)).toBe("2026-10-18T22:00:00.000Z");
    expect(iso(w.to)).toBe("2026-10-25T23:00:00.000Z");
    expect((w.to.getTime() - w.from.getTime()) / HOUR_MS).toBe(169);
  });

  it("OLIMPO_WEEK_KEYS es esta y pasada, en ese orden", () => {
    expect([...OLIMPO_WEEK_KEYS]).toEqual(["esta", "pasada"]);
  });
});
