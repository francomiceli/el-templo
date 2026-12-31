/**
 * Un ejercicio se escribe una sola vez, en metros, para el cuerpo de referencia. Para mostrarlo
 * con otro cuerpo (más bajo, de brazos más cortos) hay que llevarlo a su medida, como en la
 * sala se regula la altura de las anillas para cada persona:
 *
 * - los aparatos, los apoyos y la cámara se escalan con la altura del cuerpo;
 * - los puntos adonde van las manos (`manosEn`, medidos desde el hombro) se escalan con el
 *   largo del brazo: una postura «con el brazo estirado» lo sigue siendo en un brazo más corto.
 *
 * Los grosores (el radio de una barra, el de la anilla) no cambian: la mano los agarra igual.
 */

import type { Camara, Contacto, Ejercicio3d, ManoEn, Objeto, PorLado, Postura } from '../tipos';
import type { CuerpoJson } from './cuerpo';
import { type V3, distancia, escalar } from './mate';

/** Medidas del cuerpo con el que se escribieron los ejercicios (variante `hombre-definido`). */
export const ALTURA_DE_REFERENCIA = 1.7304;
/** Del hombro al codo más del codo a la muñeca, en reposo. */
export const BRAZO_DE_REFERENCIA = 0.51936;

/** Por debajo de esta diferencia el cuerpo se toma como el de referencia y no se toca nada. */
const IGUAL = 0.002;

export interface Medidas {
  /** Altura del cuerpo sobre la de referencia. */
  altura: number;
  /** Largo del brazo sobre el de referencia. */
  brazo: number;
}

export function medidasDe(json: CuerpoJson): Medidas {
  const cabeza = (nombre: string): V3 => {
    const h = json.huesos.find((x) => x.nombre === nombre);
    if (!h) throw new Error(`cuerpo: falta el hueso «${nombre}»`);
    return h.cabeza;
  };
  const brazo =
    distancia(cabeza('upperarm01.L'), cabeza('lowerarm01.L')) +
    distancia(cabeza('lowerarm01.L'), cabeza('wrist.L'));
  return { altura: json.alturaM / ALTURA_DE_REFERENCIA, brazo: brazo / BRAZO_DE_REFERENCIA };
}

function objetoA(o: Objeto, k: number): Objeto {
  if (o.tipo === 'cilindro')
    return { ...o, desde: escalar(o.desde, k), hasta: escalar(o.hasta, k) };
  if (o.tipo === 'caja')
    return { ...o, centro: escalar(o.centro, k), tamano: escalar(o.tamano, k) };
  return {
    ...o,
    anclajes: [escalar(o.anclajes[0], k), escalar(o.anclajes[1], k)],
    largo: o.largo * k,
  };
}

function contactoA(c: Contacto, k: number): Contacto {
  if (c.parte === 'manos') {
    return c.tipo === 'fijo' ? { ...c, en: [escalar(c.en[0], k), escalar(c.en[1], k)] } : c;
  }
  if (c.tipo === 'plantado' && c.separacion !== undefined) {
    return { ...c, en: escalar(c.en, k), separacion: c.separacion * k };
  }
  return { ...c, en: escalar(c.en, k) };
}

function manoA(m: ManoEn, k: number): ManoEn {
  return { ...m, adelante: m.adelante * k, arriba: m.arriba * k, afuera: m.afuera * k };
}

function manosA(m: PorLado<ManoEn>, k: number): PorLado<ManoEn> {
  return 'izq' in m ? { izq: manoA(m.izq, k), der: manoA(m.der, k) } : manoA(m, k);
}

function camaraA(c: Camara, k: number): Camara {
  return { ...c, distancia: c.distancia * k, objetivo: escalar(c.objetivo, k) };
}

function adaptar(ej: Ejercicio3d, m: Medidas): Ejercicio3d {
  const posturas: Record<string, Postura> = {};
  for (const [nombre, p] of Object.entries(ej.posturas)) {
    posturas[nombre] = p.manosEn ? { ...p, manosEn: manosA(p.manosEn, m.brazo) } : p;
  }
  const recorrido = ej.tecnica.recorrido;
  return {
    ...ej,
    objetos: ej.objetos.map((o) => objetoA(o, m.altura)),
    contactos: ej.contactos.map((c) => contactoA(c, m.altura)),
    posturas,
    camara: camaraA(ej.camara, m.altura),
    ...(ej.camaraMusculos ? { camaraMusculos: camaraA(ej.camaraMusculos, m.altura) } : {}),
    tecnica: recorrido
      ? {
          ...ej.tecnica,
          recorrido: { ...recorrido, manoAlTroncoMax: recorrido.manoAlTroncoMax * m.altura },
        }
      : ej.tecnica,
  };
}

/** Un ejercicio adaptado por cuerpo: siempre el mismo objeto, así quien compara no ve cambios de más. */
const yaAdaptados = new WeakMap<Ejercicio3d, WeakMap<CuerpoJson, Ejercicio3d>>();

/** El ejercicio a la medida de este cuerpo. Para el cuerpo de referencia devuelve el mismo objeto. */
export function ejercicioParaCuerpo(ej: Ejercicio3d, json: CuerpoJson): Ejercicio3d {
  let porCuerpo = yaAdaptados.get(ej);
  if (!porCuerpo) {
    porCuerpo = new WeakMap();
    yaAdaptados.set(ej, porCuerpo);
  }
  let adaptado = porCuerpo.get(json);
  if (!adaptado) {
    const m = medidasDe(json);
    const esElDeReferencia = Math.abs(m.altura - 1) < IGUAL && Math.abs(m.brazo - 1) < IGUAL;
    adaptado = esElDeReferencia ? ej : adaptar(ej, m);
    porCuerpo.set(json, adaptado);
  }
  return adaptado;
}
