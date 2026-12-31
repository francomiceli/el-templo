/**
 * DEADLIFT — peso muerto sin carga (bisagra de cadera).
 *
 * Fuente: el video del catálogo. De pie, lleva la cadera atrás con la espalda derecha y las
 * rodillas apenas flexionadas; las manos bajan pegadas a las piernas hasta la media tibia.
 */

import type { Ejercicio3d } from '../tipos';
import { MUSCULOS_BISAGRA_DE_CADERA } from './musculos-comunes';

export const DEADLIFT: Ejercicio3d = {
  clave: 'DEADLIFT',
  titulo: 'Peso muerto',
  contraccion: 'CON',
  ruta: 'NC',
  mirando: 0,
  objetos: [],
  contactos: [{ parte: 'pies', tipo: 'plantado', punto: 'metatarso', en: [0, 0, 0] }],
  posturas: {
    arriba: {
      inclinacion: 0,
      hombros: { flexion: 0, abduccion: 4 },
    },
    abajo: {
      inclinacion: -68,
      columna: { flexion: 4 },
      cuello: { flexion: -18 },
      caderas: { flexion: 92 },
      rodillas: 28,
      hombros: { flexion: 64, abduccion: 2 },
    },
  },
  inicio: 'arriba',
  fases: [
    { nombre: 'Bajada', tipo: 'excentrica', hasta: 'abajo', segundos: 1.8 },
    { nombre: 'Abajo', tipo: 'isometrica', hasta: 'abajo', segundos: 0.3 },
    { nombre: 'Subida', tipo: 'concentrica', hasta: 'arriba', segundos: 1.3 },
    { nombre: 'De pie', tipo: 'inicio', hasta: 'arriba', segundos: 0.5 },
  ],
  sostenida: 'abajo',
  musculos: MUSCULOS_BISAGRA_DE_CADERA,
  camara: { azimut: 80, elevacion: 6, distancia: 3.6, objetivo: [0, 0.85, 0] },
  camaraMusculos: { azimut: 150, elevacion: 8, distancia: 3.3, objetivo: [0, 0.85, -0.1] },
  tecnica: { simetrico: true },
};
