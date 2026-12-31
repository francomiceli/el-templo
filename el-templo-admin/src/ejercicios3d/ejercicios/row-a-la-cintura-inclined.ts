/**
 * ROW A LA CINTURA INCLINED — remo a la cintura en anillas, con el cuerpo inclinado.
 *
 * Fuente: el video del catálogo (exercises/4505.mp4). Anillas colgadas de una barra alta, el
 * cuerpo es una tabla que pivota sobre los talones, más parado que en el remo inclinado. Abajo:
 * brazos estirados en línea con la correa. Arriba: las anillas llegan a la cintura, con los codos
 * atrás y pegados al cuerpo y las escápulas juntas y bajas.
 */

import type { Ejercicio3d } from '../tipos';
import { barraAlta } from './aparatos';
import { MUSCULOS_REMO_DOS_MANOS } from './musculos-comunes';

export const ROW_A_LA_CINTURA_INCLINED: Ejercicio3d = {
  clave: 'ROW A LA CINTURA INCLINED',
  revision: 2,
  titulo: 'Remo a la cintura en anillas, inclinado',
  contraccion: 'CON',
  ruta: 'FLR',
  mirando: 0,
  objetos: [
    // Barra alta de la que cuelgan las correas, con sus postes.
    ...barraAlta(0.2),
    {
      tipo: 'anillas',
      id: 'anillas',
      anclajes: [
        [0.25, 2.383, 0.2],
        [-0.25, 2.383, 0.2],
      ],
      largo: 1.44,
      radioAnilla: 0.104,
      grosor: 0.028,
    },
  ],
  contactos: [
    { parte: 'pies', tipo: 'pivote', punto: 'talon', en: [0, 0, 0.45] },
    { parte: 'manos', tipo: 'colgado', objeto: 'anillas' },
  ],
  posturas: {
    abajo: {
      inclinacion: 'colgar',
      inclinacionEntre: [15, 80],
      cuello: { flexion: 4 },
      escapulas: { protraccion: 14, elevacion: 2 },
      manosEn: { adelante: 0.67, arriba: -0.02, afuera: 0.05, codo: [-0.2, -1, 0.5] },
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
      manosEn: { adelante: 0.1, arriba: -0.4, afuera: 0.03, codo: [-1, -0.3, 0.1] },
      pronacion: 0,
      manos: 0.9,
      tobillos: -27,
      dedosPie: 4,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.3 },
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
    // Arriba la mano termina en la cintura, no en el pecho: queda a un antebrazo del hombro.
    recorrido: { estirado: 'abajo', cerca: 'arriba', codoMinimo: 160, manoAlTroncoMax: 0.45 },
    simetrico: true,
    brazoEnLineaConCorrea: { postura: 'abajo', toleranciaGrados: 12 },
  },
};
