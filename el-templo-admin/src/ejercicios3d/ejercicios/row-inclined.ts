/**
 * ROW INCLINED — remo inclinado en anillas.
 *
 * Fuente: el video del catálogo (exercises/3327.mp4). Anillas colgadas de una barra alta, a la
 * altura de una barra baja. El cuerpo es una tabla que pivota sobre los talones. Abajo: brazos
 * estirados en línea con la correa, agarre prono, escápulas abiertas. Arriba: agarre neutro,
 * anillas al costado del pecho, codos atrás y pegados a las costillas, escápulas juntas y bajas.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_REMO_DOS_MANOS } from './musculos-comunes';

export const ROW_INCLINED: Ejercicio3d = {
  clave: 'ROW INCLINED',
  titulo: 'Remo inclinado en anillas',
  contraccion: 'CON',
  ruta: 'OAR',
  mirando: 0,
  objetos: [
    // Barra alta de la que cuelgan las correas.
    {
      tipo: 'cilindro',
      id: 'barra-alta',
      desde: [-0.75, 2.4, 0.2],
      hasta: [0.75, 2.4, 0.2],
      radio: 0.017,
    },
    {
      tipo: 'anillas',
      id: 'anillas',
      anclajes: [
        [0.25, 2.383, 0.2],
        [-0.25, 2.383, 0.2],
      ],
      largo: 1.4,
      radioAnilla: 0.104,
      grosor: 0.028,
    },
  ],
  contactos: [
    { parte: 'pies', tipo: 'pivote', punto: 'talon', en: [0, 0, 0] },
    { parte: 'manos', tipo: 'colgado', objeto: 'anillas' },
  ],
  posturas: {
    abajo: {
      inclinacion: 'colgar',
      inclinacionEntre: [15, 80],
      cuello: { flexion: 4 },
      escapulas: { protraccion: 14, elevacion: 2 },
      manosEn: { adelante: 0.605, arriba: -0.02, afuera: 0.05, codo: [-0.2, -1, 0.5] },
      pronacion: 80,
      manos: 0.9,
      tobillos: -12,
      dedosPie: 8,
    },
    arriba: {
      inclinacion: 'colgar',
      inclinacionEntre: [15, 80],
      cuello: { flexion: 4 },
      escapulas: { protraccion: -14, elevacion: -5 },
      manosEn: { adelante: 0.13, arriba: -0.15, afuera: 0.035, codo: [-1, -0.6, 0.15] },
      pronacion: 0,
      manos: 0.9,
      tobillos: -27,
      dedosPie: 4,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.2 },
    { nombre: 'Arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 0.4 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.6 },
    { nombre: 'Abajo', tipo: 'inicio', hasta: 'abajo', segundos: 0.4 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_REMO_DOS_MANOS,
  camara: { azimut: 122, elevacion: 6, distancia: 3.7, objetivo: [0, 0.95, -0.35] },
  // De atrás y un poco desde abajo: la espalda entera a la vista.
  camaraMusculos: { azimut: 200, elevacion: -6, distancia: 3.4, objetivo: [0, 0.95, -0.35] },
  tecnica: {
    cuerpoRecto: { hasta: 'tobillo', toleranciaGrados: 10 },
    escapulasActivas: true,
    recorrido: { estirado: 'abajo', cerca: 'arriba', codoMinimo: 160, manoAlTroncoMax: 0.25 },
    simetrico: true,
    brazoEnLineaConCorrea: { postura: 'abajo', toleranciaGrados: 12 },
  },
};
