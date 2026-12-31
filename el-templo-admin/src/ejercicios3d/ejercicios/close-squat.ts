/**
 * CLOSE SQUAT — sentadilla con los pies juntos.
 *
 * Fuente: el video del catálogo (exercises/3965.mp4). Pies juntos y planos, baja profundo con
 * las manos tomadas delante del pecho y el tronco apenas inclinado.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_SENTADILLA } from './musculos-comunes';

export const CLOSE_SQUAT: Ejercicio3d = {
  clave: 'CLOSE SQUAT',
  titulo: 'Sentadilla con pies juntos',
  contraccion: 'CON',
  ruta: 'PS',
  mirando: 0,
  objetos: [],
  contactos: [{ parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 0] }],
  posturas: {
    arriba: {
      inclinacion: 0,
      caderas: { abduccion: -6 },
      manosEn: { adelante: 0.24, arriba: -0.16, afuera: -0.13, codo: [0, -1, 0.5] },
      manos: 0.6,
    },
    abajo: {
      inclinacion: -12,
      columna: { flexion: 18 },
      cuello: { flexion: -22 },
      caderas: { flexion: 114, abduccion: -6 },
      rodillas: 132,
      manosEn: { adelante: 0.3, arriba: -0.12, afuera: -0.13, codo: [0, -1, 0.5] },
      manos: 0.6,
    },
  },
  inicio: 'arriba',
  fases: [
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.6 },
    { nombre: 'Abajo', tipo: 'isometrica', hasta: 'abajo', segundos: 0.4 },
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.2 },
    { nombre: 'De pie', tipo: 'inicio', hasta: 'arriba', segundos: 0.4 },
  ],
  sostenida: 'abajo',
  musculos: MUSCULOS_SENTADILLA,
  camara: { azimut: 60, elevacion: 8, distancia: 3.6, objetivo: [0, 0.8, 0] },
  camaraMusculos: { azimut: 105, elevacion: 4, distancia: 3.1, objetivo: [0, 0.7, 0] },
  tecnica: { simetrico: true },
};
