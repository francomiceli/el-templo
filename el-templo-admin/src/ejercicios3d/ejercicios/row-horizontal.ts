/**
 * ROW HORIZONTAL — remo horizontal en anillas, con los pies apoyados en el piso.
 *
 * Fuente: el video del catálogo (exercises/3325.mp4), con dos correcciones pedidas por Franco:
 * la cadera va EN LÍNEA con hombros y rodillas (en el video cuelga un poco) y los pies van en
 * el piso (en el video están sobre una barra baja). Rodillas flexionadas, correas casi
 * verticales. Abajo el tronco queda paralelo al piso; arriba termina con la cabeza un poco más
 * alta y una pausa.
 *
 * Este archivo es la prueba de que el formato alcanza: no agrega nada al motor.
 */

import type { Ejercicio3d } from '../tipos';
import { barraAlta } from './aparatos';
import { MUSCULOS_REMO_DOS_MANOS } from './musculos-comunes';

export const ROW_HORIZONTAL: Ejercicio3d = {
  clave: 'ROW HORIZONTAL',
  revision: 2,
  titulo: 'Remo horizontal en anillas',
  contraccion: 'EXC',
  ruta: 'OAR',
  mirando: 0,
  objetos: [
    ...barraAlta(0),
    {
      tipo: 'anillas',
      id: 'anillas',
      anclajes: [
        [0.25, 2.383, 0],
        [-0.25, 2.383, 0],
      ],
      largo: 1.32,
      radioAnilla: 0.104,
      grosor: 0.028,
    },
  ],
  contactos: [
    { parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 1.02] },
    { parte: 'manos', tipo: 'colgado', objeto: 'anillas' },
  ],
  posturas: {
    abajo: {
      inclinacion: 'colgar',
      inclinacionEntre: [40, 105],
      cuello: { flexion: 6 },
      escapulas: { protraccion: 14, elevacion: 2 },
      manosEn: { adelante: 0.67, arriba: 0, afuera: 0.05, codo: [-0.2, -1, 0.5] },
      pronacion: 80,
      manos: 0.9,
      rodillas: 90,
      pieCabeceo: 0,
    },
    arriba: {
      inclinacion: 'colgar',
      inclinacionEntre: [40, 105],
      cuello: { flexion: 6 },
      escapulas: { protraccion: -14, elevacion: -5 },
      manosEn: { adelante: 0.16, arriba: -0.03, afuera: 0.035, codo: [-1, -0.6, 0.15] },
      pronacion: 0,
      manos: 0.9,
      rodillas: 42,
      pieCabeceo: 0,
    },
  },
  inicio: 'abajo',
  fases: [
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.2 },
    { nombre: 'Pausa arriba', tipo: 'isometrica', hasta: 'arriba', segundos: 1.5 },
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.6 },
    { nombre: 'Abajo', tipo: 'inicio', hasta: 'abajo', segundos: 0.4 },
  ],
  sostenida: 'arriba',
  musculos: MUSCULOS_REMO_DOS_MANOS,
  // Un poco desde atrás: desde el costado justo, el poste de la barra queda delante de las piernas.
  camara: { azimut: 148, elevacion: 8, distancia: 3.6, objetivo: [0, 0.9, 0.35] },
  // De atrás y un poco desde abajo: la espalda entera a la vista.
  camaraMusculos: { azimut: 205, elevacion: -8, distancia: 3.2, objetivo: [0, 0.9, 0.35] },
  tecnica: {
    cuerpoRecto: { hasta: 'rodilla', toleranciaGrados: 10 },
    escapulasActivas: true,
    recorrido: { estirado: 'abajo', cerca: 'arriba', codoMinimo: 160, manoAlTroncoMax: 0.25 },
    simetrico: true,
    brazoEnLineaConCorrea: { postura: 'abajo', toleranciaGrados: 12 },
  },
};
