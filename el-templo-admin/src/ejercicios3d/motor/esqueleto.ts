/**
 * Esqueleto del cuerpo: huesos en reposo, cinemática directa y matrices para deformar la piel.
 *
 * Simplificación que ordena todo el motor: en reposo, el marco de cada hueso está alineado con
 * el mundo (sin rotación) y ubicado en la cabeza del hueso. Entonces una rotación local se
 * expresa en los ejes del cuerpo en reposo: X = izquierda, Y = arriba, Z = frente.
 */

import type { Cuerpo, CuerpoJson } from './cuerpo';
import {
  type M4,
  type Q,
  type V3,
  Q_IDENTIDAD,
  cruz,
  largo,
  m4DesdeRT,
  normalizar,
  perpendicularA,
  punto,
  qDesdeHasta,
  qMul,
  qRotar,
  restar,
  sumar,
  escalar,
} from './mate';

export type Lado = 'izq' | 'der';
export const LADOS: readonly Lado[] = ['izq', 'der'];
const SUFIJO: Record<Lado, string> = { izq: '.L', der: '.R' };

/** Dónde apoya la rodilla respecto de la articulación, con la pierna en reposo (metros). */
const APOYO_RODILLA_ADELANTE = 0.05;
const APOYO_RODILLA_ABAJO = 0.02;
/** De cada cuántos vértices de la piel se toma uno para buscar el punto más bajo. */
const PASO_DE_PIEL = 5;

/** Rotación local de cada hueso + posición de la raíz. */
export interface Pose {
  rot: Q[];
  raiz: V3;
}

/** Resultado de la cinemática directa: rotación y posición de cada hueso en el mundo. */
export interface Fk {
  rot: Q[];
  pos: V3[];
}

export interface Dedo {
  huesos: number[];
  /** Eje de cierre de cada falange, en ejes de reposo. */
  ejes: V3[];
  pulgar: boolean;
}

export interface Brazo {
  clavicula: number;
  omoplato: number;
  brazo1: number;
  brazo2: number;
  ante1: number;
  ante2: number;
  mano: number;
  dedos: Dedo[];
  /** Hombro → codo, en reposo. */
  u0: V3;
  /** Codo → muñeca, en reposo. */
  f0: V3;
  /** Eje de la bisagra del codo en reposo (u0 × f0). */
  h0: V3;
  largoBrazo: number;
  largoAntebrazo: number;
  /** De la muñeca al centro del agarre (medio de la palma). */
  largoPalma: number;
  /** De la muñeca al centro de la palma, en reposo. */
  palmaDesdeMuneca: V3;
  /**
   * De la muñeca al centro de un caño agarrado (barra, anilla), en reposo: delante de la palma,
   * en el arranque de los dedos, que es donde lo envuelven. También queda como punto `tubo.L/R`.
   */
  tuboDesdeMuneca: V3;
  /** Dirección de la mano en reposo (muñeca → nudillo del dedo medio). */
  manoDir0: V3;
  /** Hacia dónde mira la palma en reposo. */
  palma0: V3;
  /** Del índice al meñique, en reposo. */
  haciaMenique: V3;
  /** Articulación del hombro en reposo. */
  hombroReposo: V3;
}

export interface Pierna {
  muslo1: number;
  pierna1: number;
  pierna2: number;
  pie: number;
  dedos: number;
  /** Corrección que deja la pierna vertical bajo la cadera (el reposo tiene las piernas abiertas). */
  neutro: Q;
  largoMuslo: number;
  largoPierna: number;
}

/** Medio grosor de un dedo, radio típico de lo que se agarra (barra, anilla) y cuánto pasa el caño del nudillo. */
const MEDIO_DEDO = 0.009;
const RADIO_DE_AGARRE = 0.016;
const PASADO_EL_NUDILLO = 0;

export class Esqueleto {
  readonly n: number;
  readonly nombres: string[];
  readonly padre: number[];
  readonly cabeza: V3[];
  readonly cola: V3[];
  readonly puntos = new Map<string, { hueso: number; pos: V3 }>();
  private readonly indice = new Map<string, number>();

  readonly raiz: number;
  /** Tórax: el hueso alto de la columna, del que cuelgan clavículas y cuello. */
  readonly torax: number;
  /** De la lumbar al tórax. */
  readonly columna: number[];
  /** Cuello y cabeza. */
  readonly cuello: number[];
  readonly brazo: Record<Lado, Brazo>;
  readonly pierna: Record<Lado, Pierna>;
  /** Muestra de la piel para saber qué parte del cuerpo toca el piso. Ver `usarPiel`. */
  private piel: {
    pos: Float32Array;
    hueso: Uint8Array;
    peso: Float32Array;
    /** 1 = el vértice es de la mitad de arriba del cuerpo (tórax, cabeza, brazos). */
    arriba: Uint8Array;
  } | null = null;

  constructor(json: CuerpoJson) {
    this.n = json.huesos.length;
    this.nombres = json.huesos.map((h) => h.nombre);
    this.padre = json.huesos.map((h) => h.padre);
    this.cabeza = json.huesos.map((h) => [h.cabeza[0], h.cabeza[1], h.cabeza[2]]);
    this.cola = json.huesos.map((h) => [h.cola[0], h.cola[1], h.cola[2]]);
    this.nombres.forEach((nombre, i) => this.indice.set(nombre, i));
    for (const [nombre, p] of Object.entries(json.puntos)) {
      this.puntos.set(nombre, { hueso: this.i(p.hueso), pos: [p.pos[0], p.pos[1], p.pos[2]] });
    }
    // La rodilla como punto de apoyo (de rodillas en el piso): el frente de la articulación,
    // sobre la tibia. No viene en el archivo del cuerpo; sale de los huesos.
    for (const lado of LADOS) {
      const tibia = this.i(`lowerleg01${SUFIJO[lado]}`);
      const nombre = `rodilla${SUFIJO[lado]}`;
      if (!this.puntos.has(nombre)) {
        this.puntos.set(nombre, {
          hueso: tibia,
          pos: sumar(this.cabeza[tibia], [0, -APOYO_RODILLA_ABAJO, APOYO_RODILLA_ADELANTE]),
        });
      }
    }
    this.raiz = this.i('root');
    this.torax = this.i('spine01');
    this.columna = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].map((x) => this.i(x));
    this.cuello = ['neck01', 'neck02', 'neck03', 'head'].map((x) => this.i(x));
    this.brazo = { izq: this.armarBrazo('izq'), der: this.armarBrazo('der') };
    this.pierna = { izq: this.armarPierna('izq'), der: this.armarPierna('der') };
  }

  /** Índice de un hueso por nombre. */
  i(nombre: string): number {
    const idx = this.indice.get(nombre);
    if (idx === undefined) throw new Error(`esqueleto: no existe el hueso «${nombre}»`);
    return idx;
  }

  puntoReposo(nombre: string): { hueso: number; pos: V3 } {
    const p = this.puntos.get(nombre);
    if (!p) throw new Error(`esqueleto: no existe el punto «${nombre}»`);
    return p;
  }

  private armarBrazo(lado: Lado): Brazo {
    const s = SUFIJO[lado];
    const brazo1 = this.i(`upperarm01${s}`);
    const ante1 = this.i(`lowerarm01${s}`);
    const mano = this.i(`wrist${s}`);
    const hombro = this.cabeza[brazo1];
    const codo = this.cabeza[ante1];
    const muneca = this.cabeza[mano];
    const u0 = restar(codo, hombro);
    const f0 = restar(muneca, codo);

    const nudillo = (dedo: number): V3 => this.cabeza[this.i(`finger${dedo}-1${s}`)];
    const manoDir0 = normalizar(restar(nudillo(3), muneca));
    // La palma en reposo mira hacia abajo y adentro: se elige el sentido con Y negativa.
    let palma0 = normalizar(cruz(restar(nudillo(2), muneca), restar(nudillo(5), muneca)));
    if (palma0[1] > 0) palma0 = [-palma0[0], -palma0[1], -palma0[2]];
    palma0 = normalizar(perpendicularA(palma0, manoDir0));
    const haciaMenique = normalizar(restar(nudillo(5), nudillo(2)));

    // Centro de un caño agarrado: sobre los nudillos, apenas hacia los dedos y separado de la
    // palma lo que mide medio dedo más el radio del caño.
    const nudillos = escalar(
      [2, 3, 4, 5].map(nudillo).reduce((a, n) => sumar(a, n), [0, 0, 0] as V3),
      0.25
    );
    const tubo = sumar(
      nudillos,
      sumar(escalar(palma0, MEDIO_DEDO + RADIO_DE_AGARRE), escalar(manoDir0, PASADO_EL_NUDILLO))
    );
    this.puntos.set(`tubo${s}`, { hueso: mano, pos: tubo });

    const dedos: Dedo[] = [];
    for (let d = 1; d <= 5; d++) {
      const huesos = [1, 2, 3].map((k) => this.i(`finger${d}-${k}${s}`));
      const pulgar = d === 1;
      // Los dedos cierran hacia la palma; el pulgar cruza por delante, hacia el meñique.
      const hacia: V3 = pulgar
        ? normalizar(sumar([palma0[0] * 0.5, palma0[1] * 0.5, palma0[2] * 0.5], haciaMenique))
        : palma0;
      const ejes = huesos.map((h) => normalizar(cruz(restar(this.cola[h], this.cabeza[h]), hacia)));
      dedos.push({ huesos, ejes, pulgar });
    }

    return {
      clavicula: this.i(`clavicle${s}`),
      omoplato: this.i(`shoulder01${s}`),
      brazo1,
      brazo2: this.i(`upperarm02${s}`),
      ante1,
      ante2: this.i(`lowerarm02${s}`),
      mano,
      dedos,
      u0,
      f0,
      h0: normalizar(cruz(u0, f0)),
      largoBrazo: largo(u0),
      largoAntebrazo: largo(f0),
      largoPalma: largo(restar(this.puntoReposo(`palma${s}`).pos, muneca)),
      palmaDesdeMuneca: restar(this.puntoReposo(`palma${s}`).pos, muneca),
      tuboDesdeMuneca: restar(tubo, muneca),
      haciaMenique,
      manoDir0,
      palma0,
      hombroReposo: hombro,
    };
  }

  private armarPierna(lado: Lado): Pierna {
    const s = SUFIJO[lado];
    const muslo1 = this.i(`upperleg01${s}`);
    const pierna1 = this.i(`lowerleg01${s}`);
    const pie = this.i(`foot${s}`);
    const cadera = this.cabeza[muslo1];
    const rodilla = this.cabeza[pierna1];
    const tobillo = this.cabeza[pie];
    return {
      muslo1,
      pierna1,
      pierna2: this.i(`lowerleg02${s}`),
      pie,
      dedos: this.i(`toes${s}`),
      neutro: qDesdeHasta(restar(tobillo, cadera), [0, -1, 0]),
      largoMuslo: largo(restar(rodilla, cadera)),
      largoPierna: largo(restar(tobillo, rodilla)),
    };
  }

  poseReposo(): Pose {
    return { rot: Array.from({ length: this.n }, () => Q_IDENTIDAD), raiz: this.cabeza[this.raiz] };
  }

  /** Cinemática directa. Los padres están siempre antes que los hijos en la lista. */
  fk(pose: Pose): Fk {
    const rot: Q[] = new Array<Q>(this.n);
    const pos: V3[] = new Array<V3>(this.n);
    for (let i = 0; i < this.n; i++) {
      const p = this.padre[i];
      if (p < 0) {
        rot[i] = pose.rot[i];
        pos[i] = pose.raiz;
      } else {
        rot[i] = qMul(rot[p], pose.rot[i]);
        pos[i] = sumar(pos[p], qRotar(rot[p], restar(this.cabeza[i], this.cabeza[p])));
      }
    }
    return { rot, pos };
  }

  /** Posición en el mundo de un punto que acompaña a un hueso (dado en reposo). */
  puntoEnHueso(fk: Fk, hueso: number, enReposo: V3): V3 {
    return sumar(fk.pos[hueso], qRotar(fk.rot[hueso], restar(enReposo, this.cabeza[hueso])));
  }

  puntoMundo(fk: Fk, nombre: string): V3 {
    const p = this.puntoReposo(nombre);
    return this.puntoEnHueso(fk, p.hueso, p.pos);
  }

  /**
   * Guarda una muestra de la piel (uno de cada `PASO_DE_PIEL` vértices) para poder apoyar el
   * cuerpo en el piso con la forma real y no con el esqueleto: acostado, sentado o de rodillas,
   * lo que toca el piso es la piel. Sin esto se usa el esqueleto, que queda unos centímetros
   * hundido.
   */
  usarPiel(cuerpo: Cuerpo): this {
    const total = cuerpo.json.vertices;
    const n = Math.ceil(total / PASO_DE_PIEL);
    const pos = new Float32Array(n * 3);
    const hueso = new Uint8Array(n * 4);
    const peso = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      const v = k * PASO_DE_PIEL;
      pos.set(cuerpo.posicion.subarray(v * 3, v * 3 + 3), k * 3);
      for (let j = 0; j < 4; j++) {
        hueso[k * 4 + j] = cuerpo.huesoIdx[v * 4 + j];
        peso[k * 4 + j] = cuerpo.huesoPeso[v * 4 + j] / 255;
      }
    }
    // De arriba = lo que cuelga del tórax: se reconoce por el hueso que más pesa en el vértice.
    const deArriba = new Uint8Array(this.n);
    const desde = this.i('spine03');
    for (let i = 0; i < this.n; i++) {
      for (let h = i; h >= 0; h = this.padre[h]) {
        if (h === desde) {
          deArriba[i] = 1;
          break;
        }
      }
    }
    const arriba = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      let mayor = 0;
      for (let j = 1; j < 4; j++) if (peso[k * 4 + j] > peso[k * 4 + mayor]) mayor = j;
      arriba[k] = deArriba[hueso[k * 4 + mayor]];
    }
    this.piel = { pos, hueso, peso, arriba };
    return this;
  }

  /** La muestra de piel cargada con `usarPiel` (posición de reposo, huesos y pesos), o null. */
  get muestraDePiel(): { pos: Float32Array; hueso: Uint8Array; peso: Float32Array } | null {
    return this.piel;
  }

  /**
   * Altura del punto más bajo del cuerpo en esta postura (de la piel, si se cargó). Con
   * `'arriba'` mira nada más que tórax, cabeza y brazos: sirve para apoyar la espalda en el piso
   * cuando los pies ya están fijos. Con `'piernas'` mira el resto (pelvis y piernas): sirve para
   * que la rodilla apoyada no se hunda en el piso.
   */
  alturaMasBaja(fk: Fk, parte: 'todo' | 'arriba' | 'piernas' = 'todo'): number {
    const soloArriba = parte === 'arriba';
    const piel = this.piel;
    if (!piel) {
      let min = Infinity;
      if (soloArriba) {
        for (const h of [this.torax, ...this.cuello]) min = Math.min(min, fk.pos[h][1]);
        return Math.min(min, this.puntoMundo(fk, 'coronilla')[1]);
      }
      for (const p of fk.pos) min = Math.min(min, p[1]);
      for (const nombre of this.puntos.keys()) min = Math.min(min, this.puntoMundo(fk, nombre)[1]);
      return min;
    }
    // De cada hueso alcanza la fila «Y» de su rotación y la altura a la que queda su origen.
    const fila = new Float64Array(this.n * 4);
    for (let i = 0; i < this.n; i++) {
      const [x, y, z, w] = fk.rot[i];
      const a = 2 * (x * y + w * z);
      const b = 1 - 2 * (x * x + z * z);
      const c = 2 * (y * z - w * x);
      const o = this.cabeza[i];
      fila[i * 4] = a;
      fila[i * 4 + 1] = b;
      fila[i * 4 + 2] = c;
      fila[i * 4 + 3] = fk.pos[i][1] - (a * o[0] + b * o[1] + c * o[2]);
    }
    let min = Infinity;
    const n = piel.pos.length / 3;
    for (let k = 0; k < n; k++) {
      if (parte !== 'todo' && (piel.arriba[k] !== 0) !== soloArriba) continue;
      const px = piel.pos[k * 3];
      const py = piel.pos[k * 3 + 1];
      const pz = piel.pos[k * 3 + 2];
      let alto = 0;
      for (let j = 0; j < 4; j++) {
        const w = piel.peso[k * 4 + j];
        if (w === 0) continue;
        const h = piel.hueso[k * 4 + j] * 4;
        alto += w * (fila[h] * px + fila[h + 1] * py + fila[h + 2] * pz + fila[h + 3]);
      }
      if (alto < min) min = alto;
    }
    return min;
  }

  /** Matrices que llevan cada vértice de reposo a su lugar: T(pos)·R·T(−cabeza). */
  matricesDePiel(fk: Fk, destino: Float32Array): Float32Array {
    for (let i = 0; i < this.n; i++) {
      const t = restar(fk.pos[i], qRotar(fk.rot[i], this.cabeza[i]));
      m4DesdeRT(fk.rot[i], t, [1, 1, 1], destino.subarray(i * 16, i * 16 + 16) as M4);
    }
    return destino;
  }
}

/** Sufijo de los puntos de referencia por lado (`talon.L`, `palma.R`…). */
export const sufijoDeLado = (lado: Lado): string => SUFIJO[lado];

/** +1 para el lado izquierdo, −1 para el derecho: el signo de «hacia afuera» en el eje X. */
export const signoDeLado = (lado: Lado): number => (lado === 'izq' ? 1 : -1);

/** Ángulo interior de una articulación entre dos segmentos (180 = estirada), en radianes. */
export function anguloInterior(a: V3, b: V3): number {
  const c = punto(normalizar(a), normalizar(b));
  return Math.PI - Math.acos(Math.min(1, Math.max(-1, c)));
}
