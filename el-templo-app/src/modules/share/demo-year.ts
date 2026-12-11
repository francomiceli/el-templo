import type { PieceInvite, ShareContext, SplashPiece } from './types'
import { YEAR_ENTRY_REF, yearRef } from './year-types'
import type { YearCard, YearSummaryResponse } from './year-types'

// Fase 225 (plan 11): resúmenes del año de EJEMPLO, solo para desarrollo. DATOS DE MENTIRA: ningún
// alumno real; los números salen de los alumnos del sketch 057 (ronda 4). Solo los alcanza la ruta
// `mi-2026-demo`, que `router/routes.ts` registra únicamente con `import.meta.env.DEV`. Sirven para
// mirar las tarjetas y las pantallas reales sin servidor, sin sesión y sin alumnos de verdad.

export const DEMO_CASE_IDS = [
  'medio',
  'antiguo',
  'justo',
  'una-cifra',
  'tres-cifras',
  'franja',
  'una-sede',
  'bienvenida',
] as const

export type DemoCaseId = (typeof DEMO_CASE_IDS)[number]

/** Cómo sale el código en la franja: normal, largo (prefijo de un nombre largo) o sin código. */
export type DemoCodeMode = 'normal' | 'largo' | 'sin'

export const DEMO_CODES: Record<DemoCodeMode, string | null> = {
  normal: 'FRAN-7K2Q',
  largo: 'ALEJANDRA-7K2Q',
  sin: null,
}

const DEMO_HANDLE = 'eltemplomdp'
const DEMO_ACCESSES = 3

function card<N extends YearCard['n']>(n: N, rest: Omit<Extract<YearCard, { n: N }>, 'n' | 'ref'>) {
  return { n, ref: yearRef(n), ...rest } as Extract<YearCard, { n: N }>
}

function presentation(
  sessions: number,
  tenure: { months: number; weeks: number },
  cards: YearCard[],
): YearSummaryResponse {
  return {
    eligible: true,
    year: 2026,
    sessions,
    reachedFloor: true,
    entry: 'presentation',
    tenure,
    cards,
  }
}

/** DATOS DE MENTIRA: el resumen de cada alumno de ejemplo, con la forma de la API. */
export function demoSummary(id: DemoCaseId): YearSummaryResponse {
  switch (id) {
    case 'medio':
      // Hora clara de madrugada: con D-28 `earlyLate` va en null (repetiría el número).
      return presentation(36, { months: 7, weeks: 30 }, [
        card(1, { sessions: 36, weeks: 23, recordWeek: 4 }),
        card(2, { hour: '07:00', band: null, atHeroCount: 14, weekday: 2, earlyLate: null }),
        card(3, { branch: { percent: 10, name: 'Moreno' }, all: 15 }),
        card(4, {
          lines: [
            { family: 'pullUps', unit: 'reps', atLeast: 200 },
            { family: 'vertical', unit: 'minutes', atLeast: 10 },
            { family: 'plank', unit: 'minutes', atLeast: 10 },
            { family: 'squats', unit: 'reps', atLeast: 1000 },
          ],
        }),
        card(5, { aura: 229, activities: 3, checkIns: 14, auraGiven: 12, auraReceived: 18 }),
        card(6, { sessions: 36, weeks: 23, hour: '07:00', aura: 229 }),
      ])
    case 'antiguo':
      // Tarjeta 2 con TRES datos y la lista de ejercicios en el tope de cada escala.
      return presentation(91, { months: 37, weeks: 160 }, [
        card(1, { sessions: 91, weeks: 31, recordWeek: 5 }),
        card(2, {
          hour: '19:00',
          band: null,
          atHeroCount: 23,
          weekday: 3,
          earlyLate: { kind: 'late', count: 58 },
        }),
        card(3, { branch: { percent: 1, name: 'Juan B. Justo' }, all: 2 }),
        card(4, {
          lines: [
            { family: 'pullUps', unit: 'reps', atLeast: 1500 },
            { family: 'vertical', unit: 'minutes', atLeast: 120 },
            { family: 'plank', unit: 'minutes', atLeast: 30 },
            { family: 'squats', unit: 'reps', atLeast: 5000 },
          ],
        }),
        card(5, { aura: 461, activities: 6, checkIns: 41, auraGiven: 30, auraReceived: 44 }),
        card(6, { sessions: 91, weeks: 31, hour: '19:00', aura: 461 }),
      ])
    case 'justo':
      // Justo en el piso: sin hora clara ni ejercicios, solo el porcentaje del gimnasio.
      return presentation(12, { months: 2, weeks: 9 }, [
        card(1, { sessions: 12, weeks: 6, recordWeek: 3 }),
        card(3, { branch: null, all: 50 }),
        card(4, {
          lines: [
            { family: 'plank', unit: 'minutes', atLeast: 5 },
            { family: 'squats', unit: 'reps', atLeast: 300 },
          ],
        }),
        card(6, { sessions: 12, weeks: 6, hour: null, aura: 60 }),
      ])
    case 'una-cifra':
      // Números chicos: 10 sesiones, tarjeta 2 con UN solo dato y Más que entrenar solo con Aura.
      return presentation(10, { months: 3, weeks: 12 }, [
        card(1, { sessions: 10, weeks: 3, recordWeek: 2 }),
        card(2, { hour: '08:30', band: null, atHeroCount: 3, weekday: null, earlyLate: null }),
        card(3, { branch: { percent: 50, name: 'Alberti' }, all: 50 }),
        card(5, { aura: 4, activities: null, checkIns: null, auraGiven: null, auraReceived: null }),
        card(6, { sessions: 10, weeks: 3, hour: '08:30', aura: 4 }),
      ])
    case 'tres-cifras':
      // Números de tres cifras y una hora de 5 caracteres.
      return presentation(142, { months: 14, weeks: 61 }, [
        card(1, { sessions: 142, weeks: 47, recordWeek: 12 }),
        card(2, { hour: '18:30', band: null, atHeroCount: 61, weekday: 4, earlyLate: null }),
        card(3, { branch: { percent: 1, name: 'Constitución' }, all: 1 }),
        card(4, {
          lines: [
            { family: 'pullUps', unit: 'reps', atLeast: 750 },
            { family: 'plank', unit: 'minutes', atLeast: 20 },
            { family: 'squats', unit: 'reps', atLeast: 2500 },
          ],
        }),
        card(5, { aura: 987, activities: 9, checkIns: 118, auraGiven: 105, auraReceived: 132 }),
        card(6, { sessions: 142, weeks: 47, hour: '18:30', aura: 987 }),
      ])
    case 'franja':
      // El hero es una franja («NOCHE»): conserva `earlyLate`.
      return presentation(48, { months: 9, weeks: 39 }, [
        card(1, { sessions: 48, weeks: 30, recordWeek: 3 }),
        card(2, {
          hour: null,
          band: 'noche',
          atHeroCount: 18,
          weekday: 5,
          earlyLate: { kind: 'late', count: 30 },
        }),
        card(4, {
          lines: [
            { family: 'pullUps', unit: 'reps', atLeast: 100 },
            { family: 'squats', unit: 'reps', atLeast: 400 },
          ],
        }),
        card(6, { sessions: 48, weeks: 30, hour: null, aura: 150 }),
      ])
    case 'una-sede':
      // Solo el porcentaje de la sede (sin el del gimnasio) y una lista de dos ejercicios.
      return presentation(30, { months: 6, weeks: 26 }, [
        card(1, { sessions: 30, weeks: 20, recordWeek: 3 }),
        card(3, { branch: { percent: 5, name: 'Mario Bravo' }, all: null }),
        card(4, {
          lines: [
            { family: 'vertical', unit: 'minutes', atLeast: 5 },
            { family: 'plank', unit: 'minutes', atLeast: 15 },
          ],
        }),
        card(6, { sessions: 30, weeks: 20, hour: null, aura: 80 }),
      ])
    case 'bienvenida':
      // Menos de 10 sesiones: solo la bienvenida, sin tarjetas.
      return {
        eligible: true,
        year: 2026,
        sessions: 9,
        reachedFloor: false,
        entry: 'welcome',
        tenure: { months: 0, weeks: 3 },
        cards: [],
      }
  }
}

export function isDemoCaseId(value: unknown): value is DemoCaseId {
  return typeof value === 'string' && (DEMO_CASE_IDS as readonly string[]).includes(value)
}

export function isDemoCodeMode(value: unknown): value is DemoCodeMode {
  return value === 'normal' || value === 'largo' || value === 'sin'
}

/** DATOS DE MENTIRA: lo que se dibuja en la franja de la tarjeta. */
export function demoInvite(mode: DemoCodeMode): PieceInvite {
  return {
    code: DEMO_CODES[mode],
    handle: DEMO_HANDLE,
    accesses: DEMO_ACCESSES,
    compact: false,
  }
}

/**
 * DATOS DE MENTIRA: la respuesta de `GET /members/share/context`. `done` son las tarjetas (`n`) cuya
 * Aura ya estaba cobrada: el servidor ya no las ofrece (`auraOffer` null).
 */
export function demoShareContext(
  mode: DemoCodeMode,
  n: number,
  done: readonly number[],
): ShareContext {
  const code = DEMO_CODES[mode]
  return {
    eligible: true,
    code,
    shareUrl: code === null ? null : `https://demo.invalid/invitacion/${code}`,
    instagramHandle: DEMO_HANDLE,
    accessesPerInvitation: DEMO_ACCESSES,
    auraOffer: n === 0 || done.includes(n) ? null : 2,
  }
}

/** DATOS DE MENTIRA: la pieza que el servidor ofrece al abrir la app (`content` mínimo). */
export function demoSplashPiece(): SplashPiece {
  return {
    kind: 'year',
    ref: YEAR_ENTRY_REF,
    title: 'Tu 2026 en El Templo',
    subtitle: '',
    content: {
      kicker: 'TU 2026 EN EL TEMPLO',
      hero: { value: '', unit: '' },
      exercises: [],
      messageLead: '',
    },
  }
}
