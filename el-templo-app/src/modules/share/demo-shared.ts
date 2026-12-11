import type { ShareContext } from './types'

// Fase 225.1 (plan 09): lo que comparten las dos pantallas de prueba de desarrollo (la del resumen
// del año y la de las piezas): el modo del código, los códigos de ejemplo y el contexto de compartir.
// DATOS DE MENTIRA: ningún alumno real. Solo lo alcanzan las pantallas de prueba, que
// `router/routes.ts` registra únicamente con `import.meta.env.DEV`.

/** Cómo sale el código en la franja: normal, largo (prefijo de un nombre largo) o sin código. */
export type DemoCodeMode = 'normal' | 'largo' | 'sin'

/** DATOS DE MENTIRA: los códigos de ejemplo de cada modo. */
export const DEMO_CODES: Record<DemoCodeMode, string | null> = {
  normal: 'FRAN-7K2Q',
  largo: 'ALEJANDRA-7K2Q',
  sin: null,
}

/** DATOS DE MENTIRA: la cuenta de Instagram de la sede de ejemplo. */
export const DEMO_HANDLE = 'eltemplomdp'
/** DATOS DE MENTIRA: las sesiones gratis de prueba por invitación. */
export const DEMO_ACCESSES = 3

export function isDemoCodeMode(value: unknown): value is DemoCodeMode {
  return value === 'normal' || value === 'largo' || value === 'sin'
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
