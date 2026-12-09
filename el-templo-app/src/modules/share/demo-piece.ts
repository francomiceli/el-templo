import type { PendingPiece } from './piece-spec'
import { INVITE_PIECE_KEY } from './build-invite-piece'

// Fase 223 (plan 13): piezas de EJEMPLO, solo para desarrollo. Sirven para ver el generador con
// una pieza de semana (rutas y mapa de músculos) antes de que exista la fase 227. Nada de lo que
// hay acá es de un alumno: los datos son DE MENTIRA (los del sketch 055). Solo las alcanza la
// ruta `compartir-demo`, que `router/routes.ts` registra únicamente con `import.meta.env.DEV`.

// El servidor todavía no conoce la pieza de semana (la registra la fase 227), así que el ejemplo
// usa la clave de la invitación para que el contexto y los eventos respondan. Es solo para
// desarrollo.
const DEMO_KEY = INVITE_PIECE_KEY

/** DATOS DE MENTIRA: una semana de ejemplo con tres rutas. */
export function demoWeekPiece(): PendingPiece {
  return {
    key: { ...DEMO_KEY },
    content: {
      kicker: 'MI SEMANA DE ENTRENAMIENTO',
      hero: { value: '4', unit: 'sesiones' },
      routes: [
        { label: 'Muscle up', zones: ['deltoids', 'chest', 'biceps'] },
        { label: 'Front lever', zones: ['abs', 'forearm', 'upper-back'] },
        { label: 'Handstand', zones: ['deltoids', 'trapezius', 'triceps'] },
      ],
      messageLead: 'Mirá mi semana en El Templo.',
    },
    compact: false,
  }
}

/** DATOS DE MENTIRA: seis rutas de nombres largos, para ver el recorte a 4 y el reparto en renglones. */
export function demoLongPiece(): PendingPiece {
  return {
    key: { ...DEMO_KEY },
    content: {
      kicker: 'MI SEMANA DE ENTRENAMIENTO',
      hero: { value: '5', unit: 'sesiones' },
      routes: [
        { label: 'Dominadas con peso adicional y pausa arriba', zones: ['upper-back', 'biceps'] },
        { label: 'Fondos en paralelas con lastre', zones: ['chest', 'triceps', 'deltoids'] },
        { label: 'Sentadilla búlgara con salto explosivo', zones: ['quadriceps', 'gluteal'] },
        { label: 'Plancha lateral con elevación de pierna', zones: ['abs', 'obliques'] },
        { label: 'Remo invertido en anillas a una mano', zones: ['upper-back', 'forearm'] },
        { label: 'Pino contra la pared con flexiones', zones: ['deltoids', 'trapezius'] },
      ],
      messageLead: 'Mirá mi semana en El Templo.',
    },
    compact: false,
  }
}
