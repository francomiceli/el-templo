/**
 * Unit tests de la espera de la clase del viernes para el aviso de «Mi semana» (2026-12-15).
 * Que rija SOLO el viernes lo cubren `share-period-closed-rules.test.ts` (`isWeekOfferStartDay`)
 * y `share-period-splash.test.ts` (el proveedor).
 *
 * `waitsForTodaysClass` es pura: recibe los fines de clase y «ahora». La consulta de reservas
 * (`loadBookedClassEnds`) la cubre la integración (`test/share/period-splash.test.ts`).
 */

import { describe, expect, it } from "vitest";
import {
  CLASS_WAIT_BOOKING_STATUSES,
  waitsForTodaysClass,
} from "../../src/modules/share/period-class-wait";
import { buildClassDateTime } from "../../src/modules/shared/date-utils";

const TZ = "America/Argentina/Buenos_Aires";
/** Viernes 18 de diciembre de 2026 a la hora local de Buenos Aires. */
const at = (hhmm: string) => buildClassDateTime("2026-12-18", hhmm, TZ);

describe("waitsForTodaysClass", () => {
  it("sin clases hoy no espera", () => {
    expect(waitsForTodaysClass([], at("10:00"))).toBe(false);
  });

  it("clase de 19 a 20: a las 10 espera, durante la clase espera", () => {
    expect(waitsForTodaysClass([at("20:00")], at("10:00"))).toBe(true);
    expect(waitsForTodaysClass([at("20:00")], at("19:30"))).toBe(true);
  });

  it("a la hora de fin exacta ya no espera, ni después", () => {
    expect(waitsForTodaysClass([at("20:00")], at("20:00"))).toBe(false);
    expect(waitsForTodaysClass([at("20:00")], at("23:59"))).toBe(false);
  });

  it("con dos clases alcanza con que termine la primera", () => {
    const ends = [at("09:00"), at("20:00")];
    expect(waitsForTodaysClass(ends, at("08:30"))).toBe(true);
    expect(waitsForTodaysClass(ends, at("09:00"))).toBe(false);
    expect(waitsForTodaysClass(ends, at("12:00"))).toBe(false);
  });

  it("el orden de las clases no importa", () => {
    expect(waitsForTodaysClass([at("20:00"), at("09:00")], at("12:00"))).toBe(
      false,
    );
  });
});

describe("CLASS_WAIT_BOOKING_STATUSES", () => {
  it("solo las reservas con lugar: ni cancelada, ni lista de espera, ni ausente", () => {
    expect([...CLASS_WAIT_BOOKING_STATUSES].sort()).toEqual([
      "confirmado",
      "qr_escaneado",
      "reservado",
    ]);
  });
});
