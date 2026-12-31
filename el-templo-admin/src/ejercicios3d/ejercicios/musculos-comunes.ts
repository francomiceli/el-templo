/**
 * Listas de músculos compartidas entre ejercicios de la misma familia.
 *
 * Las fichas de anatomía describen la habilidad a la que apunta cada ruta (la sentadilla a una
 * pierna, el remo a un brazo), no cada ejercicio del camino. Por eso las listas de acá están
 * escritas por familia de movimiento. Pendientes de validar con un profe: la revisión de cada
 * ejercicio en el admin es el lugar para corregirlas.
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

/** Sentadillas a dos piernas. */
export const MUSCULOS_SENTADILLA: MusculoDelEjercicio[] = [
  { m: 'vastos', rol: 'motor' },
  { m: 'gluteo-mayor', rol: 'motor' },
  { m: 'recto-fem', rol: 'motor' },
  { m: 'aductores', rol: 'sinergista' },
  { m: 'soleo', rol: 'sinergista' },
  { m: 'isquios', rol: 'sinergista' },
  { m: 'erectores', rol: 'estabilizador' },
  { m: 'recto-abd', rol: 'estabilizador' },
  { m: 'gemelo', rol: 'estabilizador' },
];

/** Flexiones de brazos en el piso, con el cuerpo en tabla. */
export const MUSCULOS_FLEXION_DE_BRAZOS: MusculoDelEjercicio[] = [
  { m: 'pectoral', rol: 'motor' },
  { m: 'triceps', rol: 'motor' },
  { m: 'delt-ant', rol: 'motor' },
  { m: 'serrato', rol: 'sinergista' },
  { m: 'recto-abd', rol: 'estabilizador' },
  { m: 'oblicuos', rol: 'estabilizador' },
  { m: 'gluteo-mayor', rol: 'estabilizador' },
  { m: 'vastos', rol: 'estabilizador' },
];

/** Plancha sostenida sobre las manos. */
export const MUSCULOS_PLANCHA: MusculoDelEjercicio[] = [
  { m: 'recto-abd', rol: 'motor' },
  { m: 'serrato', rol: 'motor' },
  { m: 'oblicuos', rol: 'sinergista' },
  { m: 'delt-ant', rol: 'sinergista' },
  { m: 'pectoral', rol: 'estabilizador' },
  { m: 'triceps', rol: 'estabilizador' },
  { m: 'gluteo-mayor', rol: 'estabilizador' },
  { m: 'vastos', rol: 'estabilizador' },
];

/** Bisagra de cadera: peso muerto y buenos días sin carga o con poca. */
export const MUSCULOS_BISAGRA_DE_CADERA: MusculoDelEjercicio[] = [
  { m: 'gluteo-mayor', rol: 'motor' },
  { m: 'isquios', rol: 'motor' },
  { m: 'erectores', rol: 'motor' },
  { m: 'aductores', rol: 'sinergista' },
  { m: 'recto-abd', rol: 'estabilizador' },
  { m: 'oblicuos', rol: 'estabilizador' },
  { m: 'dorsal', rol: 'estabilizador' },
];

/** Flexión de tronco de pie con piernas estiradas: lo que importa es lo que se estira. */
export const MUSCULOS_PIKE_DE_PIE: MusculoDelEjercicio[] = [
  { m: 'isquios', rol: 'estira' },
  { m: 'gemelo', rol: 'estira' },
  { m: 'gluteo-mayor', rol: 'estira' },
  { m: 'erectores', rol: 'estira' },
  { m: 'psoas', rol: 'motor' },
  { m: 'recto-abd', rol: 'motor' },
  { m: 'vastos', rol: 'estabilizador' },
];

/** Empuje de cadera desde el piso (puente de glúteos). */
export const MUSCULOS_EMPUJE_DE_CADERA: MusculoDelEjercicio[] = [
  { m: 'gluteo-mayor', rol: 'motor' },
  { m: 'isquios', rol: 'motor' },
  { m: 'erectores', rol: 'sinergista' },
  { m: 'aductores', rol: 'sinergista' },
  { m: 'recto-abd', rol: 'estabilizador' },
  { m: 'vastos', rol: 'estabilizador' },
];

/** Mesa: de espaldas al piso, apoyado en manos y pies. */
export const MUSCULOS_MESA: MusculoDelEjercicio[] = [
  { m: 'gluteo-mayor', rol: 'motor' },
  { m: 'delt-post', rol: 'motor' },
  { m: 'triceps', rol: 'motor' },
  { m: 'isquios', rol: 'sinergista' },
  { m: 'erectores', rol: 'sinergista' },
  { m: 'romboides', rol: 'sinergista' },
  { m: 'trap-inf', rol: 'estabilizador' },
  { m: 'vastos', rol: 'estabilizador' },
  { m: 'pectoral', rol: 'estira' },
  { m: 'delt-ant', rol: 'estira' },
];

/** Colgado de la barra subiendo las rodillas. */
export const MUSCULOS_RODILLAS_AL_PECHO_COLGADO: MusculoDelEjercicio[] = [
  { m: 'recto-abd', rol: 'motor' },
  { m: 'psoas', rol: 'motor' },
  { m: 'recto-fem', rol: 'motor' },
  { m: 'oblicuos', rol: 'sinergista' },
  { m: 'antebrazo', rol: 'estabilizador' },
  { m: 'dorsal', rol: 'estabilizador' },
  { m: 'serrato', rol: 'estabilizador' },
];

/** Colgado de la barra sin hacer fuerza con los hombros. */
export const MUSCULOS_COLGADO_PASIVO: MusculoDelEjercicio[] = [
  { m: 'antebrazo', rol: 'motor' },
  { m: 'dorsal', rol: 'estira' },
  { m: 'redondo', rol: 'estira' },
  { m: 'pectoral', rol: 'estira' },
  { m: 'recto-abd', rol: 'estabilizador' },
];

/** Abdominal corto acostado. */
export const MUSCULOS_ABDOMINAL_CORTO: MusculoDelEjercicio[] = [
  { m: 'recto-abd', rol: 'motor' },
  { m: 'oblicuos', rol: 'sinergista' },
  { m: 'psoas', rol: 'estabilizador' },
];
