/**
 * Listas de músculos compartidas entre ejercicios de la misma familia.
 *
 * La ficha `OAR` de anatomía describe el remo a UN brazo (anti-rotación). Para los remos a dos
 * manos la lista es esta. Pendiente de validar con un profe.
 */

import type { MusculoDelEjercicio } from '../tipos';

export const MUSCULOS_REMO_DOS_MANOS: MusculoDelEjercicio[] = [
  { m: 'romboides', rol: 'motor' },
  { m: 'dorsal', rol: 'motor' },
  { m: 'delt-post', rol: 'motor' },
  { m: 'biceps', rol: 'sinergista' },
  { m: 'braquial', rol: 'sinergista' },
  { m: 'redondo', rol: 'sinergista' },
  { m: 'trap-inf', rol: 'sinergista' },
  { m: 'gluteo-mayor', rol: 'estabilizador' },
  { m: 'erectores', rol: 'estabilizador' },
  { m: 'isquios', rol: 'estabilizador' },
  { m: 'antebrazo', rol: 'estabilizador' },
  { m: 'recto-abd', rol: 'estabilizador' },
];
