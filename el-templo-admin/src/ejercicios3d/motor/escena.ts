/**
 * Objetos de la escena como formas simples: barras, cajas, y las anillas con sus correas,
 * que siguen a las manos y quedan siempre tensas desde el anclaje.
 */

import type { Ejercicio3d } from '../tipos';
import {
  type V3,
  cruz,
  distancia,
  escalar,
  normalizar,
  perpendicularA,
  qDesdeHasta,
  qEntreMarcos,
  restar,
  sumar,
} from './mate';
import type { Ambiente } from './ambiente';
import type { Primitiva } from './render';
import type { Estado } from './resolver';

const ANCHO_CORREA = 0.036;
const GROSOR_CORREA = 0.006;

/** `colores` = los de los aparatos en el ambiente donde se dibuja. */
export function primitivasDe(
  ej: Ejercicio3d,
  estado: Estado,
  colores: Ambiente['objetos']
): Primitiva[] {
  const out: Primitiva[] = [];

  for (const o of ej.objetos) {
    if (o.tipo === 'cilindro') {
      const eje = restar(o.hasta, o.desde);
      out.push({
        forma: 'cilindro',
        pos: escalar(sumar(o.desde, o.hasta), 0.5),
        rot: qDesdeHasta([0, 1, 0], eje),
        escala: [o.radio, distancia(o.desde, o.hasta), o.radio],
        color: colores.acero,
        ...(o.sosten ? { fantasma: true } : {}),
      });
    } else if (o.tipo === 'caja') {
      out.push({
        forma: 'caja',
        pos: o.centro,
        rot: [0, 0, 0, 1],
        escala: o.tamano,
        color: colores.cajon,
      });
    }
  }

  const a = estado.anillas;
  if (a) {
    for (const c of estado.colgados) {
      const haciaAnclaje = normalizar(restar(c.anclaje, c.agarre));
      // El tubo de la anilla pasa por el puño: el aro queda en el plano de la correa y los nudillos.
      const nudillos: V3 = normalizar(
        perpendicularA(estado.brazos[c.lado].ejeAgarre, haciaAnclaje),
        normalizar(perpendicularA([1, 0, 0], haciaAnclaje))
      );
      const normalDelAro = cruz(haciaAnclaje, nudillos);
      const rot = qEntreMarcos([0, 1, 0], [0, 0, 1], haciaAnclaje, normalDelAro);
      const centro = sumar(c.agarre, escalar(haciaAnclaje, a.radioAnilla));
      out.push({
        forma: 'aro',
        pos: centro,
        rot,
        escala: [1, 1, 1],
        color: colores.madera,
        aro: { radio: a.radioAnilla, tubo: a.grosor / 2 },
      });
      const arribaDelAro = sumar(centro, escalar(haciaAnclaje, a.radioAnilla));
      out.push({
        forma: 'caja',
        pos: escalar(sumar(arribaDelAro, c.anclaje), 0.5),
        rot,
        escala: [ANCHO_CORREA, distancia(arribaDelAro, c.anclaje), GROSOR_CORREA],
        color: colores.correa,
        material: 'tela',
      });
    }
  }
  return out;
}
