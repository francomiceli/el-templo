/**
 * HANG PASIVO VERTICAL — colgado de la barra, relajado.
 *
 * Sin video en el catálogo. Agarre prono al ancho de los hombros, brazos estirados, hombros
 * que suben hacia las orejas (pasivo: no se empuja la barra) y el cuerpo quieto.
 */

import type { Ejercicio3d } from '../tipos';
import type { V3 } from '../motor/mate';
import { AGARRE_PRONO_EN_BARRA, barraAlta } from './aparatos';
import { MUSCULOS_COLGADO_PASIVO } from './musculos-comunes';

const MANOS: [V3, V3] = [
  [0.27, 2.4, 0],
  [-0.27, 2.4, 0],
];

export const HANG_PASIVO_VERTICAL: Ejercicio3d = {
  clave: 'HANG PASIVO VERTICAL',
  revision: 2,
  titulo: 'Colgado pasivo',
  contraccion: 'ISO',
  ruta: 'FL',
  mirando: 0,
  objetos: barraAlta(0),
  contactos: [{ parte: 'manos', tipo: 'fijo', en: MANOS, mano: AGARRE_PRONO_EN_BARRA }],
  posturas: {
    colgado: {
      inclinacion: 0,
      escapulas: { elevacion: 24 },
      manosEn: { adelante: 0.02, arriba: 0.63, afuera: 0.08, codo: [0.4, 0, 1] },
      manos: 0.95,
      tobillos: -25,
    },
  },
  inicio: 'colgado',
  fases: [{ nombre: 'Sostener', tipo: 'isometrica', hasta: 'colgado', segundos: 4 }],
  sostenida: 'colgado',
  musculos: MUSCULOS_COLGADO_PASIVO,
  camara: { azimut: 50, elevacion: 2, distancia: 4.6, objetivo: [0, 1.5, 0] },
  camaraMusculos: { azimut: 160, elevacion: 0, distancia: 3.6, objetivo: [0, 1.6, 0] },
  tecnica: { simetrico: true },
};
