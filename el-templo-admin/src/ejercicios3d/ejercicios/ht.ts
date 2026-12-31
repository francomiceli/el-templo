/**
 * HT — empuje de cadera desde el piso (puente de glúteos).
 *
 * Fuente: el video del catálogo (exercises/4137.mp4). Acostado boca arriba con las rodillas
 * flexionadas y los pies apoyados; sube la cadera hasta que rodillas, cadera y hombros quedan
 * en línea, y baja sin apoyar del todo.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_EMPUJE_DE_CADERA } from './musculos-comunes';

export const HT: Ejercicio3d = {
  clave: 'HT',
  titulo: 'Empuje de cadera en el piso',
  contraccion: 'CON',
  ruta: 'HT',
  mirando: 0,
  objetos: [],
  contactos: [
    { parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 0] },
    { parte: 'cuerpo', tipo: 'sobre-piso', en: [0, 0, 0] },
  ],
  posturas: {
    abajo: {
      inclinacion: 'apoyar',
      inclinacionEntre: [60, 135],
      cuello: { flexion: 8 },
      caderas: { flexion: 42 },
      rodillas: 112,
      hombros: { flexion: -4, abduccion: 22 },
      pronacion: 90,
    },
    arriba: {
      inclinacion: 'apoyar',
      inclinacionEntre: [60, 135],
      cuello: { flexion: 18 },
      caderas: { flexion: -4 },
      rodillas: 96,
      hombros: { flexion: -26, abduccion: 22 },
      pronacion: 90,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.2 },
    { nombre: 'Arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 0.8 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.5 },
    { nombre: 'Abajo', tipo: 'inicio', hasta: 'abajo', segundos: 0.3 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_EMPUJE_DE_CADERA,
  camara: { azimut: 105, elevacion: 10, distancia: 3.3, objetivo: [0, 0.3, -0.6] },
  camaraMusculos: { azimut: 100, elevacion: 0, distancia: 2.8, objetivo: [0, 0.3, -0.5] },
  tecnica: { simetrico: true },
};
