/**
 * Aparatos del gimnasio que se repiten entre ejercicios, armados con las formas simples del
 * formato. Así cada ejercicio dice «barra alta acá» y no vuelve a escribir sus medidas.
 */

import type { V3 } from '../motor/mate';
import type { Objeto } from '../tipos';

const ALTO_BARRA_ALTA = 2.4;
const MEDIO_ANCHO_BARRA_ALTA = 0.85;
const RADIO_BARRA = 0.017;
const RADIO_POSTE = 0.023;
/** Pie de cada poste: un disco bajo, apoyado en el piso. */
const RADIO_PIE = 0.085;
const ALTO_PIE = 0.014;
/** Cuánto sigue el poste por encima de la barra. */
const REMATE_POSTE = 0.07;

/**
 * Barra alta con sus dos postes, que salen del piso: una barra sola queda flotando en el aire.
 * `z` = a qué distancia queda del origen, hacia adelante (+) o hacia atrás (−) del cuerpo.
 */
export function barraAlta(z: number, alto = ALTO_BARRA_ALTA): Objeto[] {
  const x = MEDIO_ANCHO_BARRA_ALTA;
  const poste = (id: string, lado: number): Objeto[] => [
    {
      tipo: 'cilindro',
      id: `poste-${id}`,
      desde: [lado * x, 0, z],
      hasta: [lado * x, alto + REMATE_POSTE, z],
      radio: RADIO_POSTE,
      sosten: true,
    },
    {
      tipo: 'cilindro',
      id: `pie-${id}`,
      desde: [lado * x, 0, z],
      hasta: [lado * x, ALTO_PIE, z],
      radio: RADIO_PIE,
    },
  ];
  return [
    {
      tipo: 'cilindro',
      id: 'barra-alta',
      desde: [-x, alto, z],
      hasta: [x, alto, z],
      radio: RADIO_BARRA,
    },
    ...poste('izq', 1),
    ...poste('der', -1),
  ];
}

/** Altura a la que queda el centro de la palma cuando la mano está plana en el piso. */
export const PALMA_EN_EL_PISO = 0.03;

/** Orientación de una mano apoyada (la izquierda; la derecha es el espejo). */
export interface ManoApoyada {
  palma: V3;
  dedos: V3;
  /** La mano envuelve un caño en vez de apoyar la palma. */
  agarra?: boolean;
}

/** Mano plana en el piso con los dedos hacia adelante (+Z) y apenas abiertos hacia afuera. */
export const MANO_PLANA_DEDOS_ADELANTE: ManoApoyada = { palma: [0, -1, 0], dedos: [0.2, 0, 1] };
/** Mano plana en el piso con los dedos hacia atrás (−Z). */
export const MANO_PLANA_DEDOS_ATRAS: ManoApoyada = { palma: [0, -1, 0], dedos: [0.2, 0, -1] };
/** Agarre prono en una barra alta: la palma mira hacia adelante y los dedos pasan por arriba. */
export const AGARRE_PRONO_EN_BARRA: ManoApoyada = {
  palma: [0, 0, 1],
  dedos: [0, 1, 0],
  agarra: true,
};
