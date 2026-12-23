// Fase 225 (plan 06): tipos de la respuesta de `GET /members/share/year` y de lo que la app dibuja.
//
// ESPEJO de la API (la app no importa de su paquete). Si cambia algo allá hay que cambiarlo acá y
// mirar estos archivos de `el-templo-api/src/modules/share/`:
//   - `year-summary-rules.ts`: `YEAR_CARD_N`, `YEAR_CARD_COUNT`, `YearCard`, `YearBand`, `EarlyLate`,
//     `YearSummaryFacts`.
//   - `year-exercise-lines.ts`: `ExerciseFamily` y `ExerciseLine`.
//   - `schemas.ts`: `shareYearCardSchema` (`branch`, `all`, `lines`...; todo campo nuevo se declara
//     ahí o el servidor lo descarta en silencio).
// Un test (`year-copy.test.ts`) fija los números de `YEAR_CARD_N`, los mismos que el de la API. Los
// HECHOS son números; las palabras las arma `year-copy.ts`.

/** Año que resume la pieza `year` (constante del servidor, no crece solo en 2027). */
export const YEAR_SUMMARY_YEAR = 2026

/** Ref de la pieza `year`: año*10 + n (n = 0 es la entrada, 1 a 6 son las tarjetas). */
export function yearRef(n: number): number {
  return YEAR_SUMMARY_YEAR * 10 + n
}

/** Ref de la entrada (presentación o bienvenida). */
export const YEAR_ENTRY_REF = yearRef(0)

/** Aura que suma compartir una tarjeta la primera vez (espejo de `SHARE_PIECE_AURA.year`). */
export const YEAR_CARD_AURA = 2

/**
 * Cortes de «madrugador» y «nocturno» de la tarjeta 2 (espejo de `YEAR_SUMMARY_RULES.earlyBefore`
 * y `lateFrom`). Solo se usan para escribir «antes de las 8» y «desde las 20».
 */
export const YEAR_EARLY_BEFORE = '08:00'
export const YEAR_LATE_FROM = '20:00'

/**
 * Número de cada tarjeta = orden de pantalla (D-35). Espejo de `YEAR_CARD_N` de la API: un test
 * fija los mismos números.
 */
export const YEAR_CARD_N = {
  training: 1,
  moment: 2,
  percent: 3,
  exercises: 4,
  moreThanTraining: 5,
  general: 6,
} as const

/** Cantidad de tarjetas (la entrada, n = 0, no cuenta). */
export const YEAR_CARD_COUNT = 6

export type YearBand = 'manana' | 'tarde' | 'noche'
/**
 * Las cuatro familias principales (las de la tarjeta del año) y las de relleno de semana y mes:
 * remos, flexiones, estocadas y front lever completan hasta 4 celdas cuando una principal no llega.
 */
export type ExerciseFamily =
  | 'pullUps'
  | 'vertical'
  | 'plank'
  | 'squats'
  | 'rows'
  | 'pushUps'
  | 'lunges'
  | 'frontLever'

/** Una línea «+ de N» de la tarjeta de ejercicios (espejo de `ExerciseLine` de la API). */
export interface ExerciseLine {
  family: ExerciseFamily
  unit: 'reps' | 'minutes'
  atLeast: number
}

export interface EarlyLate {
  kind: 'early' | 'late'
  count: number
}

type YearCardFacts =
  | {
      n: 1
      ref: number
      sessions: number
      weeks: number
      recordWeek: number | null
    }
  | {
      n: 2
      ref: number
      hour: string | null
      band: YearBand | null
      /** Sesiones a esa hora, o en esa franja si el hero es franja (D-28). */
      atHeroCount: number
      /** 0 = lunes … 6 = domingo. */
      weekday: number | null
      earlyLate: EarlyLate | null
    }
  | {
      n: 3
      ref: number
      /** Porcentaje de la sede principal y su calle. */
      branch: { percent: number; name: string } | null
      /** Porcentaje del gimnasio entero. */
      all: number | null
    }
  | {
      n: 4
      ref: number
      lines: ExerciseLine[]
    }
  | {
      n: 5
      ref: number
      aura: number
      activities: number | null
      checkIns: number | null
      auraGiven: number | null
      auraReceived: number | null
    }
  | {
      n: 6
      ref: number
      sessions: number
      weeks: number
      hour: string | null
      aura: number | null
    }

/**
 * Una tarjeta del año. `shared`: el alumno ya la compartió (lo agrega la ruta, espejo de
 * `withSharedFlag` de `year-shared.ts`). Opcional: una API anterior no lo manda y se lee como «no».
 */
export type YearCard = YearCardFacts & { shared?: boolean }

export interface YearSummaryFacts {
  year: number
  sessions: number
  reachedFloor: boolean
  entry: 'presentation' | 'welcome'
  tenure: { months: number; weeks: number } | null
  cards: YearCard[]
}

/** Respuesta de `GET /members/share/year`. */
export type YearSummaryResponse = { eligible: false } | ({ eligible: true } & YearSummaryFacts)

// ─── Lo que dibuja la app (lo arma `year-copy.ts`) ────────────────────────────

/** Un dato chico de la tarjeta. `wide` = valor de texto («Miércoles»), se dibuja más chico. */
export interface YearFact {
  value: string
  label: string
  aura?: boolean
  wide?: boolean
}

/** El número (o la línea) grande de la tarjeta. `mode: 'line'` = «7 MESES» al tamaño del número. */
export interface YearHero {
  value: string
  unit: string
  /** Texto corto ANTES del número grande («Dentro del»). Solo la tarjeta 3. */
  lead?: string
  aura?: boolean
  mode: 'number' | 'line'
}

/** Una celda de la tarjeta de ejercicios: «+ de» / «200» / «dominadas». */
export interface YearListRow {
  prefix: string
  value: string
  label: string
}

/**
 * Tarjeta lista para dibujar. `n` 1..6 son las tarjetas; `n` 0 es la bienvenida (`welcome`), que
 * no tiene número grande (`hero` null): solo el título y un dato. La tarjeta de ejercicios tampoco
 * lleva número grande: trae `list` (1 a 4 celdas), `hero` null, `facts` vacío y no es `welcome`.
 */
export interface YearCardSpec {
  ref: number
  n: number
  kicker: string
  title: string
  hero: YearHero | null
  /** 0 a 4 datos. */
  facts: YearFact[]
  /** Celdas de la grilla de ejercicios (1 a 4, de a dos por fila). */
  list?: YearListRow[]
  /** La imagen no dibuja el título (queda como nombre de la pantalla). Solo la tarjeta 3 (D-37). */
  hideTitle?: true
  welcome?: boolean
}
