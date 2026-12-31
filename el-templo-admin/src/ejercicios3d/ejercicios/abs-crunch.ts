/**
 * ABS CRUNCH — abdominal corto acostado.
 *
 * Fuente: el video del catálogo. Boca arriba con las rodillas flexionadas y los pies apoyados,
 * manos detrás de la cabeza; despega los omóplatos del piso enrollando la columna y vuelve.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_ABDOMINAL_CORTO } from './musculos-comunes';

export const ABS_CRUNCH: Ejercicio3d = {
  clave: 'ABS CRUNCH',
  revision: 2,
  titulo: 'Abdominal corto',
  contraccion: 'CON',
  ruta: 'TTB',
  mirando: 0,
  objetos: [],
  contactos: [{ parte: 'cuerpo', tipo: 'sobre-piso', en: [0, 0, 0] }],
  posturas: {
    abajo: {
      inclinacion: 90,
      caderas: { flexion: 58 },
      rodillas: 112,
      tobillos: -8,
      manosEn: { adelante: -0.02, arriba: 0.17, afuera: -0.1, codo: [0, 0.3, 1] },
      pronacion: -90,
      manos: 0.2,
    },
    arriba: {
      inclinacion: 90,
      columna: { enrollar: 36 },
      cuello: { flexion: 12 },
      caderas: { flexion: 58 },
      rodillas: 112,
      tobillos: -8,
      manosEn: { adelante: -0.02, arriba: 0.17, afuera: -0.1, codo: [0.2, 0.3, 1] },
      pronacion: -90,
      manos: 0.2,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1 },
    { nombre: 'Arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 0.5 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.3 },
    { nombre: 'Abajo', tipo: 'inicio', hasta: 'abajo', segundos: 0.3 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_ABDOMINAL_CORTO,
  camara: { azimut: 100, elevacion: 14, distancia: 3.2, objetivo: [0, 0.25, -0.3] },
  camaraMusculos: { azimut: 40, elevacion: 30, distancia: 2.8, objetivo: [0, 0.25, -0.3] },
  tecnica: { simetrico: true },
};
