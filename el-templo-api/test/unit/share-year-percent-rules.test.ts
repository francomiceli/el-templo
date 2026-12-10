/**
 * Unit tests de las reglas puras del porcentaje del resumen del año (fase 225, plan 13, D-30).
 *
 * Puros, sin DB: las filas entran por parámetro. Los ids son números de prueba dentro de la
 * función pura, no ids de `users` reales.
 */

import { describe, it, expect } from "vitest";
import {
  YEAR_PERCENT_RULES,
  buildTrainingDistribution,
  mainBranchOf,
  topPercentBucket,
  yearPercentOf,
  type BranchDaysRow,
  type TrainingDistribution,
  type UserDaysRow,
} from "../../src/modules/share/year-percent-rules";

// ─── helpers del test ─────────────────────────────────────────────────────────

/** Población 1..n: una persona por cada valor. */
function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

/** n personas con los mismos días. */
function repeat(days: number, n: number): number[] {
  return Array.from({ length: n }, () => days);
}

/**
 * Arma una distribución de gimnasio: cada sede es `{ id, name, days: number[] }` con los días
 * totales de sus alumnos principales. Los alumnos nacen con ids consecutivos desde `firstUserId`.
 */
function gym(
  branches: { id: number; name: string; days: number[] }[],
  firstUserId = 1,
): TrainingDistribution {
  const branchRows: BranchDaysRow[] = [];
  const userRows: UserDaysRow[] = [];
  let userId = firstUserId;
  for (const b of branches) {
    for (const days of b.days) {
      branchRows.push({
        userId,
        branchId: b.id,
        branchName: b.name,
        days,
      });
      userRows.push({ userId, days });
      userId += 1;
    }
  }
  return buildTrainingDistribution(branchRows, userRows);
}

// ─── constantes ───────────────────────────────────────────────────────────────

describe("YEAR_PERCENT_RULES", () => {
  it("fija la escala y los mínimos", () => {
    expect([...YEAR_PERCENT_RULES.scale]).toEqual([
      1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50,
    ]);
    expect(YEAR_PERCENT_RULES.minPeople).toBe(30);
    expect(YEAR_PERCENT_RULES.branchMinPeople).toBe(30);
    expect(YEAR_PERCENT_RULES.cacheMs).toBe(600_000);
  });
});

// ─── topPercentBucket ─────────────────────────────────────────────────────────

describe("topPercentBucket", () => {
  const pop = range(100);

  it("redondea siempre hacia arriba a la escala", () => {
    expect(topPercentBucket(100, pop)).toBe(1);
    expect(topPercentBucket(99, pop)).toBe(2);
    expect(topPercentBucket(98, pop)).toBe(3);
    // 4% sube a 5: nunca dice «dentro del 3%» ni «del 4%»
    expect(topPercentBucket(97, pop)).toBe(5);
  });

  it("el borde exacto de un escalón se queda en ese escalón", () => {
    expect(topPercentBucket(96, pop)).toBe(5);
    expect(topPercentBucket(91, pop)).toBe(10);
    expect(topPercentBucket(86, pop)).toBe(15);
    expect(topPercentBucket(81, pop)).toBe(20);
    expect(topPercentBucket(76, pop)).toBe(25);
    expect(topPercentBucket(71, pop)).toBe(30);
    expect(topPercentBucket(61, pop)).toBe(40);
    expect(topPercentBucket(51, pop)).toBe(50);
  });

  it("un día menos que el borde exacto sube al escalón siguiente", () => {
    expect(topPercentBucket(95, pop)).toBe(10);
    expect(topPercentBucket(90, pop)).toBe(15);
    expect(topPercentBucket(85, pop)).toBe(20);
    expect(topPercentBucket(80, pop)).toBe(25);
    expect(topPercentBucket(75, pop)).toBe(30);
    expect(topPercentBucket(70, pop)).toBe(40);
    expect(topPercentBucket(60, pop)).toBe(50);
  });

  it("por encima del 50% devuelve null", () => {
    expect(topPercentBucket(50, pop)).toBeNull();
    expect(topPercentBucket(1, pop)).toBeNull();
  });

  it("los empates cuentan en contra del alumno", () => {
    // 3 personas empatadas arriba en 90 sobre 200: 3/200 = 1,5% → 2
    const population = [...repeat(90, 3), ...repeat(10, 197)];
    expect(population.length).toBe(200);
    expect(topPercentBucket(90, population)).toBe(2);
    // si fuera una sola persona arriba, sería 0,5% → 1
    const alone = [90, ...repeat(10, 199)];
    expect(topPercentBucket(90, alone)).toBe(1);
  });

  it("una población toda empatada no da porcentaje", () => {
    expect(topPercentBucket(10, [10, 10, 10, 10])).toBeNull();
  });

  it("empatado con la mitad justa sigue siendo 50%", () => {
    // 2 de 4 tienen >= 7: 50% exacto
    expect(topPercentBucket(7, [7, 7, 3, 2])).toBe(50);
    // 3 de 4 tienen >= 3: 75% → null
    expect(topPercentBucket(3, [7, 7, 3, 2])).toBeNull();
  });

  it("mine 0 o negativo da null", () => {
    expect(topPercentBucket(0, pop)).toBeNull();
    expect(topPercentBucket(-3, pop)).toBeNull();
  });

  it("población vacía da null", () => {
    expect(topPercentBucket(5, [])).toBeNull();
  });

  it("un mine que no está en la población se ubica igual por conteo", () => {
    // 150 supera a todos: count 0 → escalón 1
    expect(topPercentBucket(150, pop)).toBe(1);
    // 55,5 no está: tienen >= 55,5 las personas 56..100 = 45 → 45%: escalón 50
    expect(topPercentBucket(55.5, pop)).toBe(50);
  });

  it("usa aritmética entera: 3 de 100 es exactamente 3, no 3,0000001", () => {
    // 3/100 * 100 con flotantes suele dar 3.0000000000000004
    expect(topPercentBucket(98, pop)).toBe(3);
    // 15 de 100 y 30 de 100 son los casos clásicos del flotante
    expect(topPercentBucket(86, pop)).toBe(15);
    expect(topPercentBucket(71, pop)).toBe(30);
  });

  it("funciona con poblaciones que no son múltiplo de 100", () => {
    // 2.391 personas (el tamaño real del gimnasio): 1% son 23,91 personas
    const big = range(2391);
    // mine 2391 → 1 persona → 0,04% → 1
    expect(topPercentBucket(2391, big)).toBe(1);
    // mine 2368 → 24 personas → 1,0038% → 2
    expect(topPercentBucket(2368, big)).toBe(2);
    // mine 2369 → 23 personas → 0,96% → 1
    expect(topPercentBucket(2369, big)).toBe(1);
  });
});

// ─── mainBranchOf ─────────────────────────────────────────────────────────────

describe("mainBranchOf", () => {
  const row = (branchId: number, days: number): BranchDaysRow => ({
    userId: 1,
    branchId,
    branchName: `Sede ${branchId}`,
    days,
  });

  it("gana la sede con más días", () => {
    expect(mainBranchOf([row(1, 4), row(2, 9), row(3, 6)])).toBe(2);
  });

  it("con empate gana el branchId menor", () => {
    expect(mainBranchOf([row(7, 12), row(3, 12)])).toBe(3);
    expect(mainBranchOf([row(3, 12), row(7, 12)])).toBe(3);
  });

  it("sin filas es null", () => {
    expect(mainBranchOf([])).toBeNull();
  });
});

// ─── buildTrainingDistribution ────────────────────────────────────────────────

describe("buildTrainingDistribution", () => {
  it("los días del alumno salen de userRows, no de la suma de las sedes", () => {
    // 5 días en A + 5 en B pero 8 fechas distintas (dos fechas con las dos sedes)
    const dist = buildTrainingDistribution(
      [
        { userId: 1, branchId: 10, branchName: "A", days: 5 },
        { userId: 1, branchId: 20, branchName: "B", days: 5 },
      ],
      [{ userId: 1, days: 8 }],
    );
    expect(dist.byUser.get(1)?.days).toBe(8);
    expect(dist.all).toEqual([8]);
  });

  it("la sede principal sale de branchRows (empate: id menor)", () => {
    const dist = buildTrainingDistribution(
      [
        { userId: 1, branchId: 20, branchName: "B", days: 5 },
        { userId: 1, branchId: 10, branchName: "A", days: 5 },
        { userId: 2, branchId: 20, branchName: "B", days: 7 },
        { userId: 2, branchId: 10, branchName: "A", days: 2 },
      ],
      [
        { userId: 1, days: 8 },
        { userId: 2, days: 9 },
      ],
    );
    expect(dist.byUser.get(1)?.mainBranchId).toBe(10);
    expect(dist.byUser.get(2)?.mainBranchId).toBe(20);
  });

  it("byBranch lista los días TOTALES de quienes tienen esa sede como principal", () => {
    const dist = buildTrainingDistribution(
      [
        { userId: 1, branchId: 10, branchName: "A", days: 6 },
        { userId: 1, branchId: 20, branchName: "B", days: 3 },
        { userId: 2, branchId: 20, branchName: "B", days: 4 },
      ],
      [
        { userId: 1, days: 8 },
        { userId: 2, days: 4 },
      ],
    );
    expect(dist.byBranch.get(10)).toEqual({ name: "A", days: [8] });
    expect(dist.byBranch.get(20)).toEqual({ name: "B", days: [4] });
    expect(dist.byBranch.size).toBe(2);
  });

  it("un alumno sin filas de sede queda en all con mainBranchId null", () => {
    const dist = buildTrainingDistribution(
      [{ userId: 1, branchId: 10, branchName: "A", days: 3 }],
      [
        { userId: 1, days: 3 },
        { userId: 2, days: 11 },
      ],
    );
    expect(dist.all.slice().sort((a, b) => a - b)).toEqual([3, 11]);
    expect(dist.byUser.get(2)).toEqual({ days: 11, mainBranchId: null });
    expect(dist.byBranch.get(10)?.days).toEqual([3]);
  });

  it("los alumnos con 0 días no entran en all", () => {
    const dist = buildTrainingDistribution([], [{ userId: 1, days: 0 }]);
    expect(dist.all).toEqual([]);
    expect(dist.byUser.has(1)).toBe(false);
  });

  it("sin filas la distribución queda vacía", () => {
    const dist = buildTrainingDistribution([], []);
    expect(dist.all).toEqual([]);
    expect(dist.byBranch.size).toBe(0);
    expect(dist.byUser.size).toBe(0);
  });
});

// ─── yearPercentOf ────────────────────────────────────────────────────────────

describe("yearPercentOf", () => {
  it("un alumno ausente de la distribución da null", () => {
    const dist = gym([
      { id: 1, name: "Calle A", days: range(40) },
      { id: 2, name: "Calle B", days: range(40) },
    ]);
    expect(yearPercentOf(99_999, dist)).toBeNull();
  });

  it("un alumno con 0 días da null", () => {
    const dist = buildTrainingDistribution(
      [],
      [
        { userId: 1, days: 0 },
        ...range(40).map((d, i) => ({ userId: i + 2, days: d })),
      ],
    );
    expect(yearPercentOf(1, dist)).toBeNull();
  });

  it("dos sedes de 40 y 35: las dos líneas, con el nombre de la sede", () => {
    // sede 1: días 1..40 (userId 1..40); sede 2: días 1..35 (userId 41..75)
    const dist = gym([
      { id: 1, name: "Calle A", days: range(40) },
      { id: 2, name: "Calle B", days: range(35) },
    ]);
    // userId 40 tiene 40 días: el mejor de la sede A (1/40 = 2,5% → 3)
    // y 1 persona de 75 tiene >= 40 (1,33% → 2)
    const facts = yearPercentOf(40, dist);
    expect(facts).toEqual({
      branch: { percent: 3, name: "Calle A" },
      all: 2,
    });
    // userId 75 tiene 35 días: el mejor de la sede B (1 de 35 → 3) y en el gimnasio tienen >= 35
    // seis de la sede A (35..40) más él: 7 de 75 = 9,3% → 10
    const b = yearPercentOf(75, dist);
    expect(b?.branch).toEqual({ percent: 3, name: "Calle B" });
    expect(b?.all).toBe(10);
  });

  it("menos de 30 personas en el gimnasio: all null", () => {
    // 15 + 14 = 29 personas: ni el gimnasio ni ninguna sede llegan al mínimo
    const dist = gym([
      { id: 1, name: "Calle A", days: range(15) },
      { id: 2, name: "Calle B", days: range(14) },
    ]);
    expect(dist.all.length).toBe(29);
    const facts = yearPercentOf(15, dist);
    expect(facts).toBeNull();
  });

  it("sede principal con 29 personas: branch null, all presente", () => {
    const dist = gym([
      { id: 1, name: "Calle A", days: range(29) },
      { id: 2, name: "Calle B", days: range(40) },
    ]);
    // userId 29 es el mejor de la sede A (29 días): 29 personas en la sede → branch null
    const facts = yearPercentOf(29, dist);
    expect(facts?.branch).toBeNull();
    expect(facts?.all).not.toBeNull();
  });

  it("sede principal con exactamente 30 personas: branch presente", () => {
    const dist = gym([
      { id: 1, name: "Calle A", days: range(30) },
      { id: 2, name: "Calle B", days: range(40) },
    ]);
    // userId 30 es el mejor de la sede A: 1 de 30 = 3,3% → 5
    const facts = yearPercentOf(30, dist);
    expect(facts?.branch).toEqual({ percent: 5, name: "Calle A" });
  });

  it("gimnasio de una sola sede: branch con el nombre y all null", () => {
    const dist = gym([{ id: 1, name: "Calle A", days: range(40) }]);
    expect(dist.byBranch.size).toBe(1);
    const facts = yearPercentOf(40, dist);
    expect(facts).toEqual({
      branch: { percent: 3, name: "Calle A" },
      all: null,
    });
  });

  it("branch por encima del 50% en su sede pero all dentro: solo all", () => {
    // sede A: 40 personas con 5 días cada una (todas empatadas: 100% en su sede → null)
    // sede B: 40 personas con 1 día: en el gimnasio las de la sede A son 40 de 80 = 50%.
    const dist = gym([
      { id: 1, name: "Calle A", days: repeat(5, 40) },
      { id: 2, name: "Calle B", days: repeat(1, 40) },
    ]);
    const facts = yearPercentOf(1, dist);
    expect(facts).toEqual({ branch: null, all: 50 });
  });

  it("ambas null: la tarjeta no existe", () => {
    // todos empatados en las dos sedes y en el gimnasio
    const dist = gym([
      { id: 1, name: "Calle A", days: repeat(5, 40) },
      { id: 2, name: "Calle B", days: repeat(5, 40) },
    ]);
    expect(yearPercentOf(1, dist)).toBeNull();
  });

  it("no filtra datos de otras personas: solo escalones y el nombre de su sede", () => {
    const dist = gym([
      { id: 1, name: "Calle A", days: range(40) },
      { id: 2, name: "Calle B", days: range(40) },
    ]);
    const facts = yearPercentOf(40, dist);
    expect(Object.keys(facts ?? {}).sort()).toEqual(["all", "branch"]);
    expect(Object.keys(facts?.branch ?? {}).sort()).toEqual([
      "name",
      "percent",
    ]);
  });

  it("alumno sin sede principal: solo all", () => {
    const dist = buildTrainingDistribution(
      range(40).map((d, i) => ({
        userId: i + 2,
        branchId: i % 2 === 0 ? 1 : 2,
        branchName: i % 2 === 0 ? "Calle A" : "Calle B",
        days: d,
      })),
      [
        { userId: 1, days: 100 },
        ...range(40).map((d, i) => ({ userId: i + 2, days: d })),
      ],
    );
    const facts = yearPercentOf(1, dist);
    expect(facts?.branch).toBeNull();
    // 1 de 41 = 2,4% → 3
    expect(facts?.all).toBe(3);
  });
});
