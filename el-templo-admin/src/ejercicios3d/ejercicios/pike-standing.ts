/**
 * PIKE STANDING — flexión de tronco de pie con las piernas estiradas.
 *
 * Fuente: el video del catálogo (exercises/3892.mp4). De pie, baja el tronco con las piernas
 * estiradas hasta llevar las manos al piso, y vuelve.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_PIKE_DE_PIE } from './musculos-comunes';

export const PIKE_STANDING: Ejercicio3d = {
  clave: 'PIKE STANDING',
  titulo: 'Flexión de tronco de pie',
  contraccion: 'CON',
  ruta: 'PIKE',
  mirando: 0,
  objetos: [],
  contactos: [{ parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 0] }],
  posturas: {
    arriba: {
      inclinacion: 0,
      hombros: { flexion: 0, abduccion: 4 },
    },
    abajo: {
      inclinacion: -86,
      columna: { flexion: 52 },
      cuello: { flexion: 10 },
      caderas: { flexion: 91 },
      hombros: { flexion: 150, abduccion: 2 },
      codos: { flexion: 14 },
    },
  },
  inicio: 'arriba',
  fases: [
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 2 },
    { nombre: 'Abajo', tipo: 'isometrica', hasta: 'abajo', segundos: 1 },
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.6 },
    { nombre: 'De pie', tipo: 'inicio', hasta: 'arriba', segundos: 0.4 },
  ],
  sostenida: 'abajo',
  musculos: MUSCULOS_PIKE_DE_PIE,
  camara: { azimut: 80, elevacion: 6, distancia: 3.6, objetivo: [0, 0.8, 0.1] },
  camaraMusculos: { azimut: 150, elevacion: 6, distancia: 3.2, objetivo: [0, 0.7, 0] },
  tecnica: { simetrico: true },
};
