/**
 * Gate de fuente de `notification-cron.ts` (fase 227, plan 10, D-03).
 *
 * El push de los sábados «Tu resumen semanal» ya no se envía: el resumen de la semana llega con
 * la app abierta (aviso y tarjeta de Ágora). Se borró el cron y las funciones que lo encolaban;
 * la plantilla `weekly_summary` se queda porque los avisos viejos de la bandeja la necesitan.
 *
 * Corre local (sin base): lee los archivos como texto, sin los comentarios.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SRC = resolve(__dirname, "../../src");

function leerSinComentarios(relativo: string): string {
  return readFileSync(resolve(SRC, relativo), "utf8")
    .split("\n")
    .filter((linea) => !/^\s*(\/\/|\*|\/\*)/.test(linea))
    .join("\n");
}

describe("Fase 227 (D-03): sin push del sábado", () => {
  const cron = leerSinComentarios("jobs/notification-cron.ts");

  it("no hay cron del sábado a las 15:00", () => {
    expect(cron).not.toContain("0 15 * * 6");
  });

  it("no quedan las funciones que encolaban el resumen semanal", () => {
    expect(cron).not.toContain("runWeeklySummary");
  });

  it("no se encola la plantilla weekly_summary desde el cron", () => {
    expect(cron).not.toContain('templateKey: "weekly_summary"');
    expect(cron).not.toContain("weekly_summary");
    expect(cron).not.toContain("notification-weekly-summary");
  });

  it("el archivo sigue siendo un job por gimnasio (forEachActiveTenant)", () => {
    expect(cron).toContain("forEachActiveTenant");
  });

  it("el cron de la mañana sigue programado por zona horaria", () => {
    expect(cron).toContain('"0 8 * * *"');
  });

  it("toda mención restante en comentarios dice que ya no se envía", () => {
    const bruto = readFileSync(
      resolve(SRC, "jobs/notification-cron.ts"),
      "utf8",
    );
    const menciones = bruto
      .split("\n")
      .filter((linea) => /weekly summary|weekly_summary/i.test(linea));
    for (const linea of menciones) {
      expect(linea).toMatch(/ya no|no se env|fase 227|D-03/i);
    }
  });
});

describe("Fase 227 (D-03): la plantilla weekly_summary se queda", () => {
  const tipos = readFileSync(
    resolve(SRC, "modules/notifications/types.ts"),
    "utf8",
  );

  it("la plantilla sigue para mostrar los avisos viejos de la bandeja", () => {
    expect(tipos).toContain('templateKey: "weekly_summary"');
    expect(tipos).toContain("ya no se envía");
  });

  it("la ruta GET /progression/weekly-summary sigue", () => {
    const rutas = readFileSync(
      resolve(SRC, "modules/progression/routes.ts"),
      "utf8",
    );
    expect(rutas).toContain("/weekly-summary");
  });
});
