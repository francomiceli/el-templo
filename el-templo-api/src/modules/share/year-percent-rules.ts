/**
 * Reglas puras del porcentaje «dentro del X% que más entrenó» (fase 225, plan 13, D-30).
 *
 * A partir de filas ya leídas (días distintos de asistencia por alumno y por sede) arma la
 * distribución del gimnasio y dice en qué escalón está un alumno. Sin base de datos, sin fecha
 * y sin imports de otros módulos del share.
 *
 * Por qué aritmética entera: «3 de 100» tiene que ser exactamente el escalón 3, no 3,0000000004
 * (que saltaría al 5). Se compara `count * 100 <= escalón * población`, sin dividir.
 *
 * Por qué siempre hacia arriba y con los empates en contra: el porcentaje nunca puede decir más
 * de lo que es. `count` incluye a todos los que tienen igual o más días que el alumno.
 *
 * Por qué el gimnasio de una sola sede no repite la línea: «de todas las sedes» sería la misma
 * población dos veces, y la línea de la sede ya nombra la calle.
 */

/** Umbrales del porcentaje. Un solo lugar para ajustarlos. */
export const YEAR_PERCENT_RULES = {
  /** Escalones a los que se redondea (siempre hacia arriba). Más del último: no hay porcentaje. */
  scale: [1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50],
  /** Personas mínimas en el gimnasio para decir el porcentaje contra todas las sedes. */
  minPeople: 30,
  /** Personas mínimas en la sede principal para decir el porcentaje contra la sede. */
  branchMinPeople: 30,
  /** Vida de la distribución guardada en memoria, en milisegundos (10 minutos). */
  cacheMs: 600_000,
} as const;

/** Días distintos del alumno EN esa sede. */
export interface BranchDaysRow {
  userId: number;
  branchId: number;
  branchName: string;
  days: number;
}

/** Días distintos del alumno en el año, todas las sedes juntas (una fecha con dos sedes cuenta una). */
export interface UserDaysRow {
  userId: number;
  days: number;
}

export interface TrainingDistribution {
  /** Días totales de cada persona con al menos 1 día. */
  all: number[];
  /** Por sede principal: los días TOTALES de cada persona cuya sede principal es esa. */
  byBranch: Map<number, { name: string; days: number[] }>;
  byUser: Map<number, { days: number; mainBranchId: number | null }>;
}

/** La sede con más días; con empate, el `branchId` menor; sin filas, null. */
export function mainBranchOf(rows: readonly BranchDaysRow[]): number | null {
  let best: BranchDaysRow | null = null;
  for (const row of rows) {
    if (
      best === null ||
      row.days > best.days ||
      (row.days === best.days && row.branchId < best.branchId)
    ) {
      best = row;
    }
  }
  return best === null ? null : best.branchId;
}

/** Arma la distribución a partir de las dos lecturas agregadas. */
export function buildTrainingDistribution(
  branchRows: readonly BranchDaysRow[],
  userRows: readonly UserDaysRow[],
): TrainingDistribution {
  const rowsByUser = new Map<number, BranchDaysRow[]>();
  for (const row of branchRows) {
    const list = rowsByUser.get(row.userId);
    if (list) list.push(row);
    else rowsByUser.set(row.userId, [row]);
  }

  const all: number[] = [];
  const byBranch = new Map<number, { name: string; days: number[] }>();
  const byUser = new Map<
    number,
    { days: number; mainBranchId: number | null }
  >();

  for (const user of userRows) {
    if (user.days <= 0) continue;
    const rows = rowsByUser.get(user.userId) ?? [];
    const mainBranchId = mainBranchOf(rows);
    byUser.set(user.userId, { days: user.days, mainBranchId });
    all.push(user.days);
    if (mainBranchId === null) continue;
    const entry = byBranch.get(mainBranchId);
    if (entry) {
      entry.days.push(user.days);
    } else {
      const name =
        rows.find((r) => r.branchId === mainBranchId)?.branchName ?? "";
      byBranch.set(mainBranchId, { name, days: [user.days] });
    }
  }

  return { all, byBranch, byUser };
}

/**
 * El MENOR escalón `s` de la escala con `count * 100 <= s * población`, donde `count` son las
 * personas con días >= `mine` (los empates cuentan en contra). Null si `mine <= 0`, la población
 * está vacía o ningún escalón alcanza (más del 50%).
 */
export function topPercentBucket(
  mine: number,
  population: readonly number[],
): number | null {
  if (mine <= 0 || population.length === 0) return null;
  let count = 0;
  for (const days of population) {
    if (days >= mine) count += 1;
  }
  for (const step of YEAR_PERCENT_RULES.scale) {
    if (count * 100 <= step * population.length) return step;
  }
  return null;
}

export interface YearPercentFacts {
  branch: { percent: number; name: string } | null;
  all: number | null;
}

/**
 * El porcentaje del alumno en su sede y en el gimnasio, o null si no hay nada que decir.
 * Solo devuelve escalones propios y el nombre de su sede: ningún dato de otra persona.
 */
export function yearPercentOf(
  userId: number,
  dist: TrainingDistribution,
): YearPercentFacts | null {
  const me = dist.byUser.get(userId);
  if (!me || me.days <= 0) return null;

  const all =
    dist.byBranch.size === 1 || dist.all.length < YEAR_PERCENT_RULES.minPeople
      ? null
      : topPercentBucket(me.days, dist.all);

  let branch: YearPercentFacts["branch"] = null;
  const main =
    me.mainBranchId === null ? undefined : dist.byBranch.get(me.mainBranchId);
  if (main && main.days.length >= YEAR_PERCENT_RULES.branchMinPeople) {
    const percent = topPercentBucket(me.days, main.days);
    if (percent !== null) branch = { percent, name: main.name };
  }

  if (branch === null && all === null) return null;
  return { branch, all };
}
