/**
 * TTB 90 TUCK — colgado de la barra, sube las rodillas flexionadas hasta la altura de la cadera.
 *
 * Fuente: el video del catálogo. Colgado con agarre prono y hombros activos, sube las rodillas
 * hasta que los muslos quedan horizontales, sin balancear el cuerpo, y baja con control.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { AGARRE_PRONO_EN_BARRA, barraAlta } from './aparatos';
import { MUSCULOS_RODILLAS_AL_PECHO_COLGADO } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.27, 2.4, 0],
  [-0.27, 2.4, 0],
];

export const TTB_90_TUCK: Ejercicio3d = {
  clave: 'TTB 90 TUCK',
  revision: 2,
  titulo: 'Rodillas a la cadera colgado',
  contraccion: 'CON',
  ruta: 'TTB',
  mirando: 0,
  objetos: barraAlta(0),
  contactos: [{ parte: 'manos', tipo: 'fijo', en: MANOS, mano: AGARRE_PRONO_EN_BARRA }],
  posturas: {
    abajo: {
      inclinacion: 0,
      escapulas: { elevacion: 12 },
      manosEn: { adelante: 0.02, arriba: 0.6, afuera: 0.08, codo: [0.4, 0, 1] },
      manos: 0.95,
      tobillos: -25,
    },
    arriba: {
      inclinacion: 4,
      columna: { flexion: 14 },
      escapulas: { elevacion: 6 },
      manosEn: { adelante: 0.04, arriba: 0.58, afuera: 0.08, codo: [0.4, 0, 1] },
      manos: 0.95,
      caderas: { flexion: 92 },
      rodillas: 95,
      tobillos: -25,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.2 },
    { nombre: 'Arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 0.5 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.5 },
    { nombre: 'Colgado', tipo: 'inicio', hasta: 'abajo', segundos: 0.4 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_RODILLAS_AL_PECHO_COLGADO,
  camara: { azimut: 60, elevacion: 2, distancia: 4.4, objetivo: [0, 1.5, 0] },
  camaraMusculos: { azimut: 25, elevacion: 0, distancia: 3.4, objetivo: [0, 1.4, 0] },
  tecnica: { simetrico: true },
};
