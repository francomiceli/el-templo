/**
 * TABLE — mesa: de espaldas al piso, apoyado en manos y pies, sube la cadera hasta quedar plano.
 *
 * Fuente: el video del catálogo (exercises/3107.mp4). Sentado con las manos detrás de la
 * cadera y los pies apoyados; empuja el piso hasta que tronco y muslos quedan en una línea
 * horizontal, con las tibias y los brazos verticales.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { MANO_PLANA_DEDOS_ADELANTE, PALMA_EN_EL_PISO } from './aparatos';
import { MUSCULOS_MESA } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.22, PALMA_EN_EL_PISO, -0.9],
  [-0.22, PALMA_EN_EL_PISO, -0.9],
];

export const TABLE: Ejercicio3d = {
  clave: 'TABLE',
  revision: 2,
  titulo: 'Mesa',
  contraccion: 'CON',
  ruta: 'BRIDGE',
  mirando: 0,
  objetos: [],
  contactos: [
    { parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 0] },
    { parte: 'manos', tipo: 'fijo', en: MANOS, mano: MANO_PLANA_DEDOS_ADELANTE },
  ],
  posturas: {
    abajo: {
      inclinacion: 'apoyar',
      inclinacionEntre: [10, 110],
      cuello: { flexion: 10 },
      escapulas: { protraccion: -6, elevacion: 8 },
      caderas: { flexion: 62 },
      rodillas: 118,
      manosEn: { adelante: -0.34, arriba: -0.42, afuera: 0.04, codo: [-1, 0.2, 0.3] },
    },
    arriba: {
      inclinacion: 'apoyar',
      inclinacionEntre: [10, 110],
      cuello: { flexion: 12 },
      escapulas: { protraccion: -14, elevacion: -4 },
      caderas: { flexion: 0 },
      rodillas: 90,
      manosEn: { adelante: -0.55, arriba: -0.04, afuera: 0.04, codo: [-1, 0.2, 0.3] },
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.3 },
    { nombre: 'Arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 1 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.5 },
    { nombre: 'Abajo', tipo: 'inicio', hasta: 'abajo', segundos: 0.4 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_MESA,
  camara: { azimut: 110, elevacion: 10, distancia: 3.4, objetivo: [0, 0.35, -0.45] },
  camaraMusculos: { azimut: 105, elevacion: -4, distancia: 3.0, objetivo: [0, 0.35, -0.45] },
  tecnica: { simetrico: true },
};
