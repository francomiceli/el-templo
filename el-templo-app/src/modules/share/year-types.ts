// Fase 225 (plan 06): tipos de la respuesta de `GET /members/share/year` y de lo que la app dibuja.
//
// ESPEJO de `el-templo-api/src/modules/share/year-summary-rules.ts` (tipos `YearCard`, `YearBand`,
// `TenureUnit`, `EarlyLate`, `YearSummaryFacts`) y de `shareYearCardSchema` de `schemas.ts`. La app
// no importa del paquete de la API: si cambia un campo allá, hay que cambiarlo acá (y declararlo en
// el esquema de la ruta, o el servidor lo descarta en silencio). Los HECHOS son números; las
// palabras las arma `year-copy.ts`.

/** Año que resume la pieza `year` (constante del servidor, no crece solo en 2027). */
export const YEAR_SUMMARY_YEAR = 2026

/** Ref de la pieza `year`: año*10 + n (n = 0 es la entrada, 1 a 5 son las tarjetas). */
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

export type YearBand = 'manana' | 'tarde' | 'noche'
export type TenureUnit = 'meses' | 'años'

export interface EarlyLate {
  kind: 'early' | 'late'
  count: number
}

export type YearCard =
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
      tenure: { months: number; unit: TenureUnit; value: number }
      /** 'YYYY-MM' */
      startedMonth: string
      branches: { count: number; names: string[] } | null
    }
  | {
      n: 4
      ref: number
      aura: number | null
      activities: number | null
      checkIns: number | null
      auraGiven: number | null
      auraReceived: number | null
    }
  | {
      n: 5
      ref: number
      sessions: number
      weeks: number
      hour: string | null
      tenure: { unit: TenureUnit; value: number } | null
      aura: number | null
    }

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
  aura?: boolean
  mode: 'number' | 'line'
}

/**
 * Tarjeta lista para dibujar. `n` 1..5 son las tarjetas; `n` 0 es la bienvenida (`welcome`), que
 * no tiene número grande (`hero` null): solo el título y un dato.
 */
export interface YearCardSpec {
  ref: number
  n: number
  kicker: string
  title: string
  hero: YearHero | null
  /** 0 a 4 datos. */
  facts: YearFact[]
  welcome?: boolean
}
