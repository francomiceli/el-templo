// Module: share — reglas puras de las hazañas de «Mis hazañas» (fase 226, plan 01)
//
// Archivo HOJA: no importa nada (un test lo fija: ninguna línea `import`). Lo cargan la ruta de
// hazañas, el validador del `ref` al compartir y el proveedor del aviso: una sola definición de
// escalón, de «nueva» y de «compartible» para los tres usos. Sin base, sin «hoy», sin texto para
// el alumno: el servidor manda números y códigos; las palabras («La Tenaz», «Mis hazañas», «x3»)
// viven solo en la app.
//
// Esquema del `ref` entero de `share_pieces`: `ref = familia × 1.000.000 + dato`.
//   1 antigüedad      dato = meses del escalón (3, 6, 12, 24, ...)
//   2 sesiones        dato = escalón (25, 50, 100, 150, 200)
//   3 especiales      dato = escalón (1, 5, 10, 25)
//   4 podio de semana dato = YYMMDD del lunes
//   5 podio de mes    dato = YYMM
// Cada escalón y cada podio es una fila distinta de `share_pieces`, así «una sola vez» sale del
// UNIQUE de la tabla sin lógica nueva.
//
// Decisiones: D-01 hay cuatro medallitas, en el orden de `MEDAL_ORDER`. D-02 y D-03 no hay
// medallita de Aura, racha, programas, El comienzo, Conquer, Desafío de la Barra ni nivel: no hay
// más familias que las cinco de arriba (cuatro medallitas; el podio cuenta semana y mes juntos).
// D-16 y D-17 de antigüedad, sesiones y especiales solo es compartible el escalón ACTUAL; cada podio
// es un `ref` propio. D-21 un escalón es «nuevo» solo si se cruzó DESPUÉS del día del estreno.

/** Familias del `ref`: el número que va delante del dato. */
export const ACHIEVEMENT_FAMILY = {
  tenure: 1,
  sessions: 2,
  specials: 3,
  podiumWeek: 4,
  podiumMonth: 5,
} as const;

export type AchievementFamily = 1 | 2 | 3 | 4 | 5;

/** Orden de las medallitas (D-01). No existen más (D-02, D-03). */
export const MEDAL_ORDER = [
  "tenure",
  "sessions",
  "specials",
  "podium",
] as const;

export type MedalKey = (typeof MEDAL_ORDER)[number];

/** Escalones de sesiones (días distintos con sesión) y de actividades especiales (D-05, D-17). */
export const SESSION_STEPS = [25, 50, 100, 150, 200] as const;
export const SPECIAL_STEPS = [1, 5, 10, 25] as const;

/** Multiplicador de la familia dentro del `ref`. */
export const ACHIEVEMENT_REF_BASE = 1_000_000;

/** Cuántos podios recientes viajan en la medallita del podio. */
export const MEDAL_RECENT_PODIUMS = 10;

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface StepMedal {
  /** Escalón actual; null si todavía no llegó al primero. */
  step: number | null;
  /** Próximo escalón; null si ya tiene el último. */
  nextStep: number | null;
  /** Lo que falta para el próximo escalón; null si ya tiene el último. */
  missing: number | null;
  /** `ref` para compartir el escalón actual; null sin escalón. */
  shareRef: number | null;
  /** Ya la compartió. */
  shared: boolean;
  /** Se cruzó después del estreno. */
  isNew: boolean;
}

export type TenureMedal = StepMedal & { months: number };
export type CountMedal = StepMedal & { count: number };

/** Un podio cerrado del alumno tal como lo guarda el servidor. */
export interface PodiumFact {
  kind: "week" | "month";
  start: string;
  end: string;
  place: number;
  aura: number;
}

export interface PodiumItem {
  ref: number;
  kind: "week" | "month";
  start: string;
  end: string;
  place: number;
  shared: boolean;
  isNew: boolean;
}

export interface PodiumMedal {
  count: number;
  recent: PodiumItem[];
}

export interface AchievementMedals {
  tenure: TenureMedal;
  sessions: CountMedal;
  specials: CountMedal;
  podium: PodiumMedal;
}

// ─── Refs ─────────────────────────────────────────────────────────────────────

/** `ref` de una hazaña: `familia × 1.000.000 + dato`. Lanza si el dato no es un entero de 1 a 999.999. */
export function achievementRef(
  family: AchievementFamily,
  dato: number,
): number {
  if (!Number.isInteger(dato) || dato < 1 || dato > ACHIEVEMENT_REF_BASE - 1) {
    throw new Error(`dato de hazaña fuera de rango: ${dato}`);
  }
  return family * ACHIEVEMENT_REF_BASE + dato;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Partes de una fecha `YYYY-MM-DD` que existe en el calendario (ida y vuelta por `Date.UTC`), o null. */
function realDateParts(
  value: string,
): { y: number; m: number; d: number; weekday: number } | null {
  const match = DATE_RE.exec(value);
  if (match === null) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d, weekday: date.getUTCDay() };
}

/**
 * `ref` de un podio. Semana: `4.000.000 + YYMMDD` del lunes (años 2000 a 2099; null si no es una
 * fecha real o no es lunes). Mes: `5.000.000 + YYMM` (null si no es un día 1 o el año no cabe).
 */
export function podiumRefOf(
  kind: "week" | "month",
  start: string,
): number | null {
  const parts = realDateParts(start);
  if (parts === null || parts.y < 2000 || parts.y > 2099) return null;
  const yy = parts.y - 2000;
  if (kind === "week") {
    if (parts.weekday !== 1) return null;
    return (
      ACHIEVEMENT_FAMILY.podiumWeek * ACHIEVEMENT_REF_BASE +
      yy * 10000 +
      parts.m * 100 +
      parts.d
    );
  }
  if (parts.d !== 1) return null;
  return (
    ACHIEVEMENT_FAMILY.podiumMonth * ACHIEVEMENT_REF_BASE + yy * 100 + parts.m
  );
}

/** Período de un `ref` de podio (`start` = `20YY-MM-DD`; el mes con día `01`), o null si no es podio. */
export function podiumPeriodOfRef(
  ref: number,
): { kind: "week" | "month"; start: string } | null {
  const parsed = parseAchievementRef(ref);
  if (parsed === null) return null;
  if (parsed.family === ACHIEVEMENT_FAMILY.podiumWeek) {
    const yy = Math.floor(parsed.dato / 10000);
    const mm = Math.floor(parsed.dato / 100) % 100;
    const dd = parsed.dato % 100;
    return { kind: "week", start: `${2000 + yy}-${pad2(mm)}-${pad2(dd)}` };
  }
  if (parsed.family === ACHIEVEMENT_FAMILY.podiumMonth) {
    const yy = Math.floor(parsed.dato / 100);
    const mm = parsed.dato % 100;
    return { kind: "month", start: `${2000 + yy}-${pad2(mm)}-01` };
  }
  return null;
}

/**
 * Descompone un `ref`. Null si no es entero, si la familia no está entre 1 y 5, si el dato es 0, si
 * el escalón no existe (sesiones, especiales, antigüedad menor a 3 meses), si la fecha de un podio de
 * semana no existe o no es lunes, o si el mes de un podio de mes no está entre 1 y 12.
 */
export function parseAchievementRef(
  ref: number,
): { family: AchievementFamily; dato: number } | null {
  if (!Number.isInteger(ref) || ref < ACHIEVEMENT_REF_BASE) return null;
  const family = Math.floor(ref / ACHIEVEMENT_REF_BASE);
  const dato = ref % ACHIEVEMENT_REF_BASE;
  if (family < 1 || family > 5 || dato === 0) return null;

  switch (family) {
    case ACHIEVEMENT_FAMILY.tenure:
      if (dato < 3) return null;
      break;
    case ACHIEVEMENT_FAMILY.sessions:
      if (!(SESSION_STEPS as readonly number[]).includes(dato)) return null;
      break;
    case ACHIEVEMENT_FAMILY.specials:
      if (!(SPECIAL_STEPS as readonly number[]).includes(dato)) return null;
      break;
    case ACHIEVEMENT_FAMILY.podiumWeek: {
      const yy = Math.floor(dato / 10000);
      const mm = Math.floor(dato / 100) % 100;
      const dd = dato % 100;
      const parts = realDateParts(`${2000 + yy}-${pad2(mm)}-${pad2(dd)}`);
      if (parts === null || parts.weekday !== 1) return null;
      break;
    }
    default: {
      // familia 5: podio de mes
      const mm = dato % 100;
      if (mm < 1 || mm > 12) return null;
      break;
    }
  }
  return { family: family as AchievementFamily, dato };
}

// ─── Escalones ────────────────────────────────────────────────────────────────

/** Escalón actual: el mayor de `steps` que `count` alcanzó; null si no llegó al primero. */
export function currentStep(
  steps: readonly number[],
  count: number,
): number | null {
  let found: number | null = null;
  for (const step of steps) {
    if (count >= step) found = step;
  }
  return found;
}

/** Próximo escalón: el menor de `steps` que `count` todavía no alcanzó; null después del último. */
export function nextStep(
  steps: readonly number[],
  count: number,
): number | null {
  for (const step of steps) {
    if (count < step) return step;
  }
  return null;
}

/**
 * ¿El escalón de ahora es «nuevo»? Sí si hay escalón y antes del estreno no había o era menor.
 * Sin escalón de ahora nunca es nuevo.
 */
export function isNewStep(
  now: number | null,
  beforeLaunch: number | null,
): boolean {
  return now !== null && (beforeLaunch === null || now > beforeLaunch);
}

// ─── Medallitas ───────────────────────────────────────────────────────────────

export interface BuildAchievementMedalsInput {
  tenure: {
    months: number;
    step: number | null;
    nextStep: number;
    stepAtLaunch: number | null;
  };
  sessions: { count: number; countBeforeLaunch: number };
  specials: { count: number; countBeforeLaunch: number };
  /** Podios del alumno, el más reciente primero (por `start` descendente). */
  podiums: readonly PodiumFact[];
  /** `start` del último período cerrado de cada tipo: solo ese puede avisar. */
  lastClosedStarts: { week: string; month: string };
  /** `ref` de lo que el alumno ya compartió. */
  sharedRefs: ReadonlySet<number>;
  /** Hay fecha de estreno y ya llegó. Sin eso nada es nuevo. */
  launched: boolean;
  /**
   * La fecha de estreno vigente (`YYYY-MM-DD`, día local), o `null` si no hay. Un podio solo es
   * nuevo si su período termina ese día o después (fase 227, D-16: al abrir compartir a todos el
   * admin mueve esta fecha, y lo ganado antes no avisa).
   */
  launchDate: string | null;
}

function buildCountMedal(
  family: AchievementFamily,
  steps: readonly number[],
  data: { count: number; countBeforeLaunch: number },
  sharedRefs: ReadonlySet<number>,
  launched: boolean,
): CountMedal {
  const step = currentStep(steps, data.count);
  const next = nextStep(steps, data.count);
  const shareRef = step === null ? null : achievementRef(family, step);
  return {
    count: data.count,
    step,
    nextStep: next,
    missing: next === null ? null : next - data.count,
    shareRef,
    shared: shareRef !== null && sharedRefs.has(shareRef),
    isNew:
      launched && isNewStep(step, currentStep(steps, data.countBeforeLaunch)),
  };
}

/**
 * Arma las cuatro medallitas. Las reglas NO comparan fechas: «antes del estreno» lo calcula el
 * cargador (plan 05). `countBeforeLaunch` es lo registrado con fecha MENOR O IGUAL al día del
 * estreno, y `stepAtLaunch` es el escalón con los meses completos AL día del estreno (inclusive):
 * lo ganado hasta ese día cuenta como ya ganado, así el día del estreno nadie recibe avisos por lo
 * que ya tenía (D-10, D-21). Sin estreno (`launched: false`) nada es nuevo.
 */
export function buildAchievementMedals(
  input: BuildAchievementMedalsInput,
): AchievementMedals {
  const { tenure, sessions, specials, podiums, sharedRefs, launched } = input;

  const tenureShareRef =
    tenure.step === null
      ? null
      : achievementRef(ACHIEVEMENT_FAMILY.tenure, tenure.step);

  const recent: PodiumItem[] = [];
  for (const fact of podiums.slice(0, MEDAL_RECENT_PODIUMS)) {
    const ref = podiumRefOf(fact.kind, fact.start);
    if (ref === null) continue;
    recent.push({
      ref,
      kind: fact.kind,
      start: fact.start,
      end: fact.end,
      place: fact.place,
      shared: sharedRefs.has(ref),
      isNew:
        launched &&
        input.launchDate !== null &&
        fact.start === input.lastClosedStarts[fact.kind] &&
        fact.end >= input.launchDate,
    });
  }

  return {
    tenure: {
      months: tenure.months,
      step: tenure.step,
      nextStep: tenure.nextStep,
      missing: tenure.nextStep - tenure.months,
      shareRef: tenureShareRef,
      shared: tenureShareRef !== null && sharedRefs.has(tenureShareRef),
      isNew: launched && isNewStep(tenure.step, tenure.stepAtLaunch),
    },
    sessions: buildCountMedal(
      ACHIEVEMENT_FAMILY.sessions,
      SESSION_STEPS,
      sessions,
      sharedRefs,
      launched,
    ),
    specials: buildCountMedal(
      ACHIEVEMENT_FAMILY.specials,
      SPECIAL_STEPS,
      specials,
      sharedRefs,
      launched,
    ),
    podium: { count: podiums.length, recent },
  };
}

/** `ref` de TODOS los podios del alumno (para validar al compartir). */
export function podiumRefs(podiums: readonly PodiumFact[]): Set<number> {
  const refs = new Set<number>();
  for (const fact of podiums) {
    const ref = podiumRefOf(fact.kind, fact.start);
    if (ref !== null) refs.add(ref);
  }
  return refs;
}

/**
 * ¿Se puede compartir este `ref`? Solo el escalón ACTUAL de antigüedad, sesiones o especiales, o un
 * podio de la lista del propio alumno (D-16). Con 200 sesiones el ref de 25 da false.
 */
export function isShareableAchievementRef(
  ref: number,
  medals: AchievementMedals,
  podiums: readonly PodiumFact[],
): boolean {
  if (parseAchievementRef(ref) === null) return false;
  const current = [
    medals.tenure.shareRef,
    medals.sessions.shareRef,
    medals.specials.shareRef,
  ];
  if (current.includes(ref)) return true;
  return podiumRefs(podiums).has(ref);
}

/**
 * Copia NUEVA sin nada para compartir ni avisos (los menores ven sus monedas, D-20): `shareRef` y
 * `isNew` en null/false en las tres medallitas de escalones, e `isNew: false` en cada podio. El
 * `ref` del podio queda: es su identificador y repite `kind` + `start`, que ya viajan.
 */
export function withoutSharing(medals: AchievementMedals): AchievementMedals {
  return {
    tenure: { ...medals.tenure, shareRef: null, isNew: false },
    sessions: { ...medals.sessions, shareRef: null, isNew: false },
    specials: { ...medals.specials, shareRef: null, isNew: false },
    podium: {
      count: medals.podium.count,
      recent: medals.podium.recent.map((item) => ({ ...item, isNew: false })),
    },
  };
}

/**
 * Lista ENTERA de hazañas para avisar: las `isNew`, no presentadas y no compartidas (quien la
 * compartió desde «Mis hazañas» no recibe después el aviso de esa misma hazaña). Orden: podios
 * (más reciente primero; a igual `start`, mes antes que semana), después sesiones, especiales y
 * antigüedad. El proveedor de la 226 usa solo el primero (un aviso por apertura, D-21); la 227
 * podrá mostrar varios juntos. No modifica sus argumentos.
 */
export function pendingAchievementNotices(
  medals: AchievementMedals,
  presentedRefs: ReadonlySet<number>,
): number[] {
  const podiums = medals.podium.recent
    .filter(
      (item) => item.isNew && !item.shared && !presentedRefs.has(item.ref),
    )
    .sort((a, b) => {
      if (a.start !== b.start) return a.start < b.start ? 1 : -1;
      if (a.kind === b.kind) return 0;
      return a.kind === "month" ? -1 : 1;
    })
    .map((item) => item.ref);

  const steps: number[] = [];
  for (const medal of [medals.sessions, medals.specials, medals.tenure]) {
    if (
      medal.isNew &&
      !medal.shared &&
      medal.shareRef !== null &&
      !presentedRefs.has(medal.shareRef)
    ) {
      steps.push(medal.shareRef);
    }
  }
  return [...podiums, ...steps];
}
