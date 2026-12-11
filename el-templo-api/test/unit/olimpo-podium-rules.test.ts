/**
 * Unit tests de las reglas del cierre de podios del Olimpo (fase 226, plan 03, D-07 y D-08).
 *
 * Puro: sin base, sin reloj. Los puestos salen de `olimpoTopRanks` (la regla de la
 * pantalla del Olimpo); acá solo se prueba lo que suma el cierre: agrupar por sede,
 * filtrar por zona, decidir qué períodos se guardan y la marca del tick.
 */

import { describe, it, expect } from "vitest";
import {
  PODIUM_TABLE_KEY,
  PODIUM_TOP,
  buildPodiumRows,
  isPeriodSavable,
  launchDateOf,
  needsClose,
  podiumMarkKey,
} from "../../src/modules/aura/olimpo-podium-rules";
import {
  PODIUM_KINDS,
  periodEndOf,
} from "../../src/modules/aura/olimpo-podium-store";
import type { OlimpoCountryEntry } from "../../src/modules/aura/olimpo-service";

const BA = "America/Argentina/Buenos_Aires";
const LIMA = "America/Lima";

function entry(
  userId: number,
  branchId: number | null,
  aura: number,
): OlimpoCountryEntry {
  // `lastAt` creciente con el id: a igual Aura, quien tiene el id menor llegó antes.
  return { userId, branchId, aura, lastAt: 1_000 + userId, lastId: userId };
}

function members(
  pairs: Array<[number, string]>,
): Map<number, { branchTimezone: string }> {
  return new Map(pairs.map(([id, tz]) => [id, { branchTimezone: tz }]));
}

describe("constantes", () => {
  it("el podio son 3 puestos y semana/mes usan las tablas de Aura SUMADA", () => {
    expect(PODIUM_TOP).toBe(3);
    expect(PODIUM_TABLE_KEY).toEqual({ week: "semana", month: "mes" });
    expect(PODIUM_KINDS).toEqual(["week", "month"]);
  });
});

describe("buildPodiumRows", () => {
  it("30, 30, 20, 10 en una sede: puestos 1, 1, 3 y el de 10 queda afuera", () => {
    const rows = buildPodiumRows(
      [entry(1, 7, 30), entry(2, 7, 30), entry(3, 7, 20), entry(4, 7, 10)],
      members([
        [1, BA],
        [2, BA],
        [3, BA],
        [4, BA],
      ]),
      BA,
    );
    expect(rows).toEqual([
      { userId: 1, branchId: 7, place: 1, aura: 30 },
      { userId: 2, branchId: 7, place: 1, aura: 30 },
      { userId: 3, branchId: 7, place: 3, aura: 20 },
    ]);
  });

  it("50, 40, 40, 40, 5: puestos 1, 2, 2, 2 (entran los cuatro) y el de 5 afuera", () => {
    const rows = buildPodiumRows(
      [
        entry(1, 7, 50),
        entry(2, 7, 40),
        entry(3, 7, 40),
        entry(4, 7, 40),
        entry(5, 7, 5),
      ],
      members([
        [1, BA],
        [2, BA],
        [3, BA],
        [4, BA],
        [5, BA],
      ]),
      BA,
    );
    expect(rows.map((r) => [r.userId, r.place])).toEqual([
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 2],
    ]);
  });

  it("una sede con un solo alumno: una fila, puesto 1", () => {
    const rows = buildPodiumRows([entry(9, 4, 12)], members([[9, BA]]), BA);
    expect(rows).toEqual([{ userId: 9, branchId: 4, place: 1, aura: 12 }]);
  });

  it("dos sedes: rankings separados (el 4.º de A con más Aura que el 1.º de B no entra)", () => {
    const rows = buildPodiumRows(
      [
        // Sede 1: cuatro alumnos con mucha Aura.
        entry(1, 1, 100),
        entry(2, 1, 90),
        entry(3, 1, 80),
        entry(4, 1, 70),
        // Sede 2: uno solo, con menos Aura que el 4.º de la sede 1.
        entry(5, 2, 10),
      ],
      members([
        [1, BA],
        [2, BA],
        [3, BA],
        [4, BA],
        [5, BA],
      ]),
      BA,
    );
    expect(rows.map((r) => [r.branchId, r.place, r.userId])).toEqual([
      [1, 1, 1],
      [1, 2, 2],
      [1, 3, 3],
      [2, 1, 5],
    ]);
    expect(rows.find((r) => r.userId === 4)).toBeUndefined();
  });

  it("descarta a quien no tiene sede (branchId null)", () => {
    const rows = buildPodiumRows(
      [entry(1, null, 99), entry(2, 3, 5)],
      members([
        [1, BA],
        [2, BA],
      ]),
      BA,
    );
    expect(rows).toEqual([{ userId: 2, branchId: 3, place: 1, aura: 5 }]);
  });

  it("descarta a un alumno de otra zona o que no está en la lista de miembros", () => {
    const rows = buildPodiumRows(
      [entry(1, 3, 50), entry(2, 3, 40), entry(3, 3, 30)],
      members([
        [1, LIMA],
        [2, BA],
      ]),
      BA,
    );
    expect(rows).toEqual([{ userId: 2, branchId: 3, place: 1, aura: 40 }]);
  });

  it("sin entradas devuelve []", () => {
    expect(buildPodiumRows([], new Map(), BA)).toEqual([]);
  });

  it("el orden de salida es por sede, puesto y alumno, sin importar el de entrada", () => {
    const rows = buildPodiumRows(
      [entry(8, 2, 5), entry(3, 1, 20), entry(6, 1, 20), entry(1, 2, 9)],
      members([
        [8, BA],
        [3, BA],
        [6, BA],
        [1, BA],
      ]),
      BA,
    );
    expect(rows.map((r) => [r.branchId, r.place, r.userId])).toEqual([
      [1, 1, 3],
      [1, 1, 6],
      [2, 1, 1],
      [2, 2, 8],
    ]);
  });

  it("respeta el tope recibido", () => {
    const rows = buildPodiumRows(
      [entry(1, 1, 30), entry(2, 1, 20), entry(3, 1, 10)],
      members([
        [1, BA],
        [2, BA],
        [3, BA],
      ]),
      BA,
      1,
    );
    expect(rows.map((r) => r.userId)).toEqual([1]);
  });
});

describe("isPeriodSavable (D-08: se guarda todo período que cierra después del estreno)", () => {
  it("estreno lunes 2026-12-14: la semana 07-13 dic NO, la 14-20 dic SÍ", () => {
    expect(isPeriodSavable("2026-12-13", "2026-12-14")).toBe(false);
    expect(isPeriodSavable("2026-12-20", "2026-12-14")).toBe(true);
  });

  it("estreno el día 1 (2027-01-01): diciembre NO, enero SÍ", () => {
    expect(isPeriodSavable("2026-12-31", "2027-01-01")).toBe(false);
    expect(isPeriodSavable("2027-01-31", "2027-01-01")).toBe(true);
  });

  it("estreno a mitad de semana (miércoles 2026-12-16): la semana en curso SÍ, la anterior NO", () => {
    expect(isPeriodSavable("2026-12-20", "2026-12-16")).toBe(true);
    expect(isPeriodSavable("2026-12-13", "2026-12-16")).toBe(false);
  });

  it("estreno a mitad de semana: el mes de diciembre en curso SÍ, el de noviembre NO", () => {
    expect(isPeriodSavable("2026-12-31", "2026-12-16")).toBe(true);
    expect(isPeriodSavable("2026-11-30", "2026-12-16")).toBe(false);
  });

  it("el período que termina el mismo día del estreno cuenta (borde inclusivo)", () => {
    expect(isPeriodSavable("2026-12-14", "2026-12-14")).toBe(true);
  });

  it("sin fecha de estreno nunca se guarda", () => {
    expect(isPeriodSavable("2099-12-31", null)).toBe(false);
  });
});

describe("launchDateOf", () => {
  it("toma la menor de las fechas de hoy de las zonas", () => {
    expect(launchDateOf(["2026-12-16", "2026-12-15"], "2026-12-16")).toBe(
      "2026-12-15",
    );
    expect(launchDateOf(["2026-12-15", "2026-12-16"], "2026-12-20")).toBe(
      "2026-12-15",
    );
  });

  it("sin zonas usa la de respaldo", () => {
    expect(launchDateOf([], "2026-12-16")).toBe("2026-12-16");
  });

  it("con una sola zona devuelve esa", () => {
    expect(launchDateOf(["2026-01-02"], "2026-12-16")).toBe("2026-01-02");
  });
});

describe("podiumMarkKey", () => {
  it("arma la clave con tipo, país y zona", () => {
    const key = podiumMarkKey("month", "AR", BA);
    expect(key).toBe(
      "olimpo.podium_closed.month.AR.America/Argentina/Buenos_Aires",
    );
    expect(key.length).toBeLessThan(100);
  });

  it("semana y mes tienen claves distintas para la misma zona", () => {
    expect(podiumMarkKey("week", "AR", BA)).not.toBe(
      podiumMarkKey("month", "AR", BA),
    );
  });

  it("la zona más larga que existe sigue entrando en varchar(100)", () => {
    expect(
      podiumMarkKey("week", "AR", "America/Argentina/ComodRivadavia").length,
    ).toBeLessThan(100);
  });
});

describe("needsClose", () => {
  it("sin marca (null o vacía) hay que cerrar", () => {
    expect(needsClose(null, "2026-12-07")).toBe(true);
    expect(needsClose("", "2026-12-07")).toBe(true);
  });

  it("marca igual al inicio del período cerrado: ya está hecho", () => {
    expect(needsClose("2026-12-07", "2026-12-07")).toBe(false);
  });

  it("marca de un período anterior: hay que cerrar", () => {
    expect(needsClose("2026-11-30", "2026-12-07")).toBe(true);
  });

  it("marca de un período posterior: no retrocede", () => {
    expect(needsClose("2026-12-14", "2026-12-07")).toBe(false);
  });
});

describe("periodEndOf", () => {
  it("la semana termina 6 días después, también cruzando año", () => {
    expect(periodEndOf("week", "2026-12-28")).toBe("2027-01-03");
    expect(periodEndOf("week", "2026-12-07")).toBe("2026-12-13");
  });

  it("el mes termina su último día, con febrero común y bisiesto", () => {
    expect(periodEndOf("month", "2026-02-01")).toBe("2026-02-28");
    expect(periodEndOf("month", "2028-02-01")).toBe("2028-02-29");
    expect(periodEndOf("month", "2026-12-01")).toBe("2026-12-31");
    expect(periodEndOf("month", "2026-04-01")).toBe("2026-04-30");
  });
});
