/**
 * Unit tests del aviso del lunes del Olimpo (fase 221, plan 12, D-19 y D-20).
 *
 * Funciones puras con `now` inyectado: fechas históricas escritas a mano (no
 * vencen). El lunes 2026-11-30 es lunes en el calendario real.
 *
 * Buenos Aires es UTC-3 todo el año; Madrid en noviembre es UTC+1.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import {
  OLIMPO_NOTICE_INBOX_KIND,
  OLIMPO_NOTICE_LATEST_LOCAL_TIME,
  OLIMPO_NOTICE_LOCAL_TIME,
  OLIMPO_NOTICE_MAX_RANK,
  OLIMPO_NOTICE_ROUTE,
  OLIMPO_NOTICE_SETTING_PREFIX,
  olimpoNoticeDue,
  olimpoNoticeRefId,
  olimpoNoticeSettingKey,
} from "../../src/modules/aura/olimpo-push";
import { OLIMPO_NOTICE_COPY } from "../../src/modules/notifications/types";

const BA = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";

/** Hora de Buenos Aires (UTC-3) del día `day` como instante. */
function ba(day: string, hhmm: string): Date {
  return new Date(`${day}T${hhmm}:00-03:00`);
}

describe("olimpoNoticeDue: franja de envío (D-20, DP-15)", () => {
  it("lunes en Buenos Aires: 09:59 no toca, 10:00 sí (incluida)", () => {
    expect(olimpoNoticeDue(BA, ba("2026-11-30", "09:59")).due).toBe(false);
    const at10 = olimpoNoticeDue(BA, ba("2026-11-30", "10:00"));
    expect(at10.due).toBe(true);
    expect(at10.closedMonday).toBe("2026-11-23");
  });

  it("lunes en Buenos Aires: 19:59 todavía toca, 20:00 no (el tope: se pierde la semana)", () => {
    expect(olimpoNoticeDue(BA, ba("2026-11-30", "19:59")).due).toBe(true);
    expect(olimpoNoticeDue(BA, ba("2026-11-30", "20:00")).due).toBe(false);
  });

  it("lunes a las 23:59: tras una caída del servidor no sale de noche", () => {
    expect(olimpoNoticeDue(BA, ba("2026-11-30", "23:59")).due).toBe(false);
  });

  it("los instantes en UTC del plan: 12:59Z no, 13:00Z sí, 22:59Z sí, 23:00Z no", () => {
    expect(olimpoNoticeDue(BA, new Date("2026-11-30T12:59:00Z")).due).toBe(
      false,
    );
    expect(olimpoNoticeDue(BA, new Date("2026-11-30T13:00:00Z")).due).toBe(
      true,
    );
    expect(olimpoNoticeDue(BA, new Date("2026-11-30T22:59:00Z")).due).toBe(
      true,
    );
    expect(olimpoNoticeDue(BA, new Date("2026-11-30T23:00:00Z")).due).toBe(
      false,
    );
  });

  it("martes a las 10:05 no toca (la semana no se recupera al día siguiente)", () => {
    expect(olimpoNoticeDue(BA, ba("2026-12-01", "10:05")).due).toBe(false);
  });

  it("domingo a las 23:59 no toca", () => {
    expect(olimpoNoticeDue(BA, ba("2026-11-29", "23:59")).due).toBe(false);
  });

  it("cada día de la semana menos el lunes no toca, a las 12:00", () => {
    for (const day of [
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]) {
      expect(olimpoNoticeDue(BA, ba(day, "12:00")).due).toBe(false);
    }
  });

  it("Madrid, lunes 10:05 local (09:05Z): toca; en ese mismo instante Buenos Aires no", () => {
    const now = new Date("2026-11-30T09:05:00Z");
    const madrid = olimpoNoticeDue(MADRID, now);
    expect(madrid.due).toBe(true);
    expect(madrid.closedMonday).toBe("2026-11-23");
    expect(olimpoNoticeDue(BA, now).due).toBe(false);
  });

  it("Madrid: 19:59 local (18:59Z) toca y 20:00 local (19:00Z) no", () => {
    expect(olimpoNoticeDue(MADRID, new Date("2026-11-30T18:59:00Z")).due).toBe(
      true,
    );
    expect(olimpoNoticeDue(MADRID, new Date("2026-11-30T19:00:00Z")).due).toBe(
      false,
    );
  });

  it("Madrid: 09:59 local (08:59Z) no toca", () => {
    expect(olimpoNoticeDue(MADRID, new Date("2026-11-30T08:59:00Z")).due).toBe(
      false,
    );
  });

  it("el lunes cerrado es el de la semana anterior aunque cambie el mes", () => {
    // Lunes 2026-12-07 a las 11:00 en Buenos Aires: cierra la semana del 30/11.
    expect(olimpoNoticeDue(BA, ba("2026-12-07", "11:00")).closedMonday).toBe(
      "2026-11-30",
    );
  });
});

describe("clave de la semana avisada y referencia de la bandeja", () => {
  it("la clave empieza con el prefijo, lleva país y zona, y mide 100 o menos", () => {
    const key = olimpoNoticeSettingKey("AR", BA);
    expect(key.startsWith(OLIMPO_NOTICE_SETTING_PREFIX)).toBe(true);
    expect(key).toContain("AR");
    expect(key).toContain(BA);
    expect(key.length).toBeLessThanOrEqual(100);
  });

  it("zonas distintas dan claves distintas, y países distintos también", () => {
    expect(olimpoNoticeSettingKey("AR", BA)).not.toBe(
      olimpoNoticeSettingKey("ES", MADRID),
    );
    expect(olimpoNoticeSettingKey("AR", BA)).not.toBe(
      olimpoNoticeSettingKey("AR", "America/Argentina/Cordoba"),
    );
  });

  it("la referencia del lunes es un número YYYYMMDD", () => {
    expect(olimpoNoticeRefId("2026-11-23")).toBe(20261123);
  });
});

describe("OLIMPO_NOTICE_COPY.weekly (D-20, Propuesta 13)", () => {
  it("devuelve exactamente el texto del contrato", () => {
    expect(OLIMPO_NOTICE_COPY.weekly({ rank: 3, aura: 45 })).toEqual({
      title: "Llegaste al Olimpo",
      body: "Terminaste la semana en el puesto 3 entre todas las sedes, con 45 de Aura. Mirá cómo quedó.",
    });
  });

  it("no contiene la palabra prohibida ni nombra a nadie", () => {
    const forbidden = ["ran", "king"].join("");
    const copy = OLIMPO_NOTICE_COPY.weekly({ rank: 10, aura: 7 });
    expect(copy.title.toLowerCase()).not.toContain(forbidden);
    expect(copy.body.toLowerCase()).not.toContain(forbidden);
    // Solo entran dos números: el texto no cambia de forma con ningún otro dato.
    expect(OLIMPO_NOTICE_COPY.weekly.length).toBe(1);
  });
});

describe("constantes del contrato", () => {
  it("valores exactos", () => {
    expect(OLIMPO_NOTICE_ROUTE).toBe("/agora?semana=pasada&sedes=todas");
    expect(OLIMPO_NOTICE_INBOX_KIND.length).toBeLessThanOrEqual(32);
    expect(OLIMPO_NOTICE_MAX_RANK).toBe(10);
    expect(OLIMPO_NOTICE_LOCAL_TIME).toBe("10:00");
    expect(OLIMPO_NOTICE_LATEST_LOCAL_TIME).toBe("20:00");
  });
});

describe("el paso está enganchado al tick (CON-04: sin cron propio)", () => {
  it("notification-cron llama a runOlimpoWeeklyNotice( antes de processQueue()", () => {
    const source = readFileSync(
      fileURLToPath(
        new URL("../../src/jobs/notification-cron.ts", import.meta.url),
      ),
      "utf8",
    );
    const call = source.indexOf("runOlimpoWeeklyNotice(");
    const process = source.indexOf("processQueue()");
    expect(call).toBeGreaterThan(-1);
    expect(process).toBeGreaterThan(-1);
    expect(call).toBeLessThan(process);
  });
});
