/**
 * P.U HOR — flexión de brazos en el piso, con el cuerpo en tabla.
 *
 * Sin video en el catálogo: es la flexión de brazos de siempre. Manos un poco más anchas que
 * los hombros, cuerpo en línea de la cabeza a los talones, baja hasta casi tocar con el pecho.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { MANO_PLANA_DEDOS_ADELANTE, PALMA_EN_EL_PISO } from './aparatos';
import { MUSCULOS_FLEXION_DE_BRAZOS } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.25, PALMA_EN_EL_PISO, 1.24],
  [-0.25, PALMA_EN_EL_PISO, 1.24],
];

export const PU_HOR: Ejercicio3d = {
  clave: 'P.U HOR',
  titulo: 'Flexión de brazos',
  contraccion: 'CON',
  ruta: 'OAPU',
  mirando: 0,
  objetos: [],
  contactos: [
    { parte: 'pies', tipo: 'pivote', punto: 'punta', en: [0, 0, 0] },
    { parte: 'manos', tipo: 'fijo', en: MANOS, mano: MANO_PLANA_DEDOS_ADELANTE },
  ],
  posturas: {
    arriba: {
      inclinacion: 'apoyar',
      inclinacionEntre: [-110, -55],
      cuello: { flexion: -12 },
      escapulas: { protraccion: 10 },
      manosEn: { adelante: 0.515, arriba: -0.175, afuera: 0.06, codo: [-0.2, -1, 0.5] },
      tobillos: 12,
      dedosPie: 55,
    },
    abajo: {
      inclinacion: 'apoyar',
      inclinacionEntre: [-110, -55],
      cuello: { flexion: -24 },
      escapulas: { protraccion: -10 },
      manosEn: { adelante: 0.2, arriba: -0.1, afuera: 0.07, codo: [-0.3, -1, 0.45] },
      tobillos: 16,
      dedosPie: 55,
    },
  },
  inicio: 'arriba',
  fases: [
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.5 },
    { nombre: 'Abajo', tipo: 'isometrica', hasta: 'abajo', segundos: 0.3 },
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.1 },
    { nombre: 'Arriba', tipo: 'inicio', hasta: 'arriba', segundos: 0.4 },
  ],
  sostenida: 'abajo',
  musculos: MUSCULOS_FLEXION_DE_BRAZOS,
  camara: { azimut: 65, elevacion: 10, distancia: 3.6, objetivo: [0, 0.35, 0.7] },
  camaraMusculos: { azimut: 62, elevacion: -2, distancia: 2.9, objetivo: [0, 0.3, 0.9] },
  tecnica: {
    cuerpoRecto: { hasta: 'tobillo', toleranciaGrados: 10 },
    simetrico: true,
  },
};
