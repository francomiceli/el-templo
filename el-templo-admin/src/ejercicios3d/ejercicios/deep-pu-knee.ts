/**
 * DEEP P.U KNEE — flexión de brazos profunda con las rodillas apoyadas.
 *
 * Fuente: el video del catálogo (exercises/3537.mp4). Rodillas en el piso con los pies
 * levantados, cuerpo en línea de la cabeza a las rodillas, baja hasta que el pecho roza el piso.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { MANO_PLANA_DEDOS_ADELANTE, PALMA_EN_EL_PISO } from './aparatos';
import { MUSCULOS_FLEXION_DE_BRAZOS } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.25, PALMA_EN_EL_PISO, 0.76],
  [-0.25, PALMA_EN_EL_PISO, 0.76],
];

export const DEEP_PU_KNEE: Ejercicio3d = {
  clave: 'DEEP P.U KNEE',
  revision: 2,
  titulo: 'Flexión de brazos profunda de rodillas',
  contraccion: 'CON',
  ruta: 'OAPU',
  mirando: 0,
  objetos: [],
  contactos: [
    { parte: 'pies', tipo: 'pivote', punto: 'rodilla', en: [0, 0, 0] },
    { parte: 'manos', tipo: 'fijo', en: MANOS, mano: MANO_PLANA_DEDOS_ADELANTE },
  ],
  posturas: {
    arriba: {
      inclinacion: 'apoyar',
      inclinacionEntre: [-110, -40],
      cuello: { flexion: -12 },
      escapulas: { protraccion: 10 },
      manosEn: { adelante: 0.45, arriba: -0.285, afuera: 0.06, codo: [-0.2, -1, 0.5] },
      rodillas: 70,
      tobillos: -25,
    },
    abajo: {
      inclinacion: 'apoyar',
      inclinacionEntre: [-110, -40],
      cuello: { flexion: -26 },
      escapulas: { protraccion: -12 },
      manosEn: { adelante: 0.17, arriba: -0.1, afuera: 0.07, codo: [-0.3, -1, 0.45] },
      rodillas: 62,
      tobillos: -25,
    },
  },
  inicio: 'arriba',
  fases: [
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.5 },
    { nombre: 'Abajo', tipo: 'isometrica', hasta: 'abajo', segundos: 0.4 },
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.1 },
    { nombre: 'Arriba', tipo: 'inicio', hasta: 'arriba', segundos: 0.4 },
  ],
  sostenida: 'abajo',
  musculos: MUSCULOS_FLEXION_DE_BRAZOS.filter((x) => x.m !== 'vastos'),
  camara: { azimut: 65, elevacion: 10, distancia: 3.2, objetivo: [0, 0.3, 0.4] },
  camaraMusculos: { azimut: 62, elevacion: -2, distancia: 2.7, objetivo: [0, 0.3, 0.5] },
  tecnica: {
    cuerpoRecto: { hasta: 'rodilla', toleranciaGrados: 10 },
    simetrico: true,
  },
};
