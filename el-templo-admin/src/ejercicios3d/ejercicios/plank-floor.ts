/**
 * PLANK FLOOR — plancha en el piso sobre las manos, sostenida.
 *
 * Sin video en el catálogo. Brazos estirados, manos bajo los hombros, escápulas abiertas y el
 * cuerpo en línea de la cabeza a los talones.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { MANO_PLANA_DEDOS_ADELANTE, PALMA_EN_EL_PISO } from './aparatos';
import { MUSCULOS_PLANCHA } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.21, PALMA_EN_EL_PISO, 1.25],
  [-0.21, PALMA_EN_EL_PISO, 1.25],
];

export const PLANK_FLOOR: Ejercicio3d = {
  clave: 'PLANK FLOOR',
  titulo: 'Plancha en el piso',
  contraccion: 'ISO',
  ruta: 'PL',
  mirando: 0,
  objetos: [],
  contactos: [
    { parte: 'pies', tipo: 'pivote', punto: 'punta', en: [0, 0, 0] },
    { parte: 'manos', tipo: 'fijo', en: MANOS, mano: MANO_PLANA_DEDOS_ADELANTE },
  ],
  posturas: {
    plancha: {
      inclinacion: 'apoyar',
      inclinacionEntre: [-110, -55],
      cuello: { flexion: -10 },
      escapulas: { protraccion: 14 },
      manosEn: { adelante: 0.515, arriba: -0.175, afuera: 0.02, codo: [-0.2, -1, 0.5] },
      tobillos: 12,
      dedosPie: 55,
    },
  },
  inicio: 'plancha',
  fases: [{ nombre: 'Sostener', tipo: 'isometrica', hasta: 'plancha', segundos: 4 }],
  sostenida: 'plancha',
  musculos: MUSCULOS_PLANCHA,
  camara: { azimut: 65, elevacion: 10, distancia: 3.6, objetivo: [0, 0.35, 0.7] },
  camaraMusculos: { azimut: 72, elevacion: -2, distancia: 2.9, objetivo: [0, 0.3, 0.8] },
  tecnica: {
    cuerpoRecto: { hasta: 'tobillo', toleranciaGrados: 10 },
    simetrico: true,
  },
};
