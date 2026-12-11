import type { PendingPiece } from './piece-spec'
import { INVITE_PIECE_KEY } from './build-invite-piece'

// Fase 223 (plan 13): piezas de EJEMPLO, solo para desarrollo. Sirven para ver el generador con
// una pieza de semana (con sus líneas de ejercicios) antes de que exista la fase 227. Nada de lo que
// hay acá es de un alumno: los datos son DE MENTIRA (los del sketch 055). Solo las alcanza la
// ruta `compartir-demo`, que `router/routes.ts` registra únicamente con `import.meta.env.DEV`.

// El servidor todavía no conoce la pieza de semana (la registra la fase 227), así que el ejemplo
// usa la clave de la invitación para que el contexto y los eventos respondan. Es solo para
// desarrollo.
const DEMO_KEY = INVITE_PIECE_KEY

/** DATOS DE MENTIRA: una semana típica, con las líneas «+ de N» de la pieza de período. */
export function demoWeekPiece(): PendingPiece {
  return {
    key: { ...DEMO_KEY },
    content: {
      kicker: 'MI SEMANA DE ENTRENAMIENTO',
      hero: { value: '4', unit: 'sesiones' },
      exercises: [
        { family: 'pullUps', unit: 'reps', atLeast: 15 },
        { family: 'plank', unit: 'minutes', atLeast: 1 },
        { family: 'squats', unit: 'reps', atLeast: 75 },
      ],
      messageLead: 'Mirá mi semana en El Templo.',
    },
    compact: false,
  }
}

/** DATOS DE MENTIRA: las cuatro líneas en el tope de la escala, para ver los números más anchos. */
export function demoLongPiece(): PendingPiece {
  return {
    key: { ...DEMO_KEY },
    content: {
      kicker: 'MI SEMANA DE ENTRENAMIENTO',
      hero: { value: '5', unit: 'sesiones' },
      exercises: [
        { family: 'pullUps', unit: 'reps', atLeast: 1000 },
        { family: 'vertical', unit: 'minutes', atLeast: 120 },
        { family: 'plank', unit: 'minutes', atLeast: 120 },
        { family: 'squats', unit: 'reps', atLeast: 1000 },
      ],
      messageLead: 'Mirá mi semana en El Templo.',
    },
    compact: false,
  }
}
