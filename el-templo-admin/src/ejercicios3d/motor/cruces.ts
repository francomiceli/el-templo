/**
 * Cruces del cuerpo consigo mismo: un antebrazo que se mete en el muslo, una mano adentro del
 * tronco. El esqueleto no sabe que el cuerpo tiene volumen, así que una postura puede cumplir
 * todos los ángulos y aun así dibujar un brazo atravesando una pierna.
 *
 * Cada tramo del brazo se trata como un cilindro de punta redonda con el grosor medido en la
 * malla, y se busca la piel de las piernas, el tronco y la cabeza que queda adentro. No se mira
 * brazo contra brazo (las manos juntas son una postura normal) ni la parte alta del brazo contra
 * el tronco (el brazo descansa contra las costillas).
 */

import { type Esqueleto, type Fk, type Lado, LADOS, sufijoDeLado } from './esqueleto';
import type { V3 } from './mate';

const TRONCO = 0;
const CABEZA = 1;
const BRAZO = 2;
const PIERNA = 3;

/** Hasta dónde se alarga el tramo de la mano, medido en largos de muñeca a palma. */
const LARGO_DE_MANO = 1.7;
/**
 * La mano es chata: apoyada de plano contra el cuerpo (en la nuca, sobre el muslo) su eje queda
 * a un centímetro y pico de la piel ajena y eso es contacto, no cruce. Por eso su grosor se
 * toma como la mitad de su espesor y no como el de un cilindro que la envuelva.
 */
const RADIO_DE_MANO_MAX = 0.016;

export type TramoDeBrazo = 'brazo' | 'antebrazo' | 'mano';
export type ParteTocada = 'pierna' | 'tronco' | 'cabeza';

export interface Cruce {
  /** Cuánto se mete la piel ajena dentro del tramo, en metros. 0 = no se tocan. */
  profundidad: number;
  tramo: TramoDeBrazo;
  lado: Lado;
  contra: ParteTocada;
}

interface Tramo {
  tramo: TramoDeBrazo;
  lado: Lado;
  radio: number;
  /** Extremos del eje en la postura que se está midiendo. */
  extremos: (fk: Fk) => [V3, V3];
}

const NOMBRE_DE_PARTE: Record<number, ParteTocada> = {
  [TRONCO]: 'tronco',
  [CABEZA]: 'cabeza',
  [PIERNA]: 'pierna',
};

function distanciaAlTramo(px: number, py: number, pz: number, a: V3, b: V3): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const largo2 = abx * abx + aby * aby + abz * abz;
  let k = largo2 > 0 ? ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / largo2 : 0;
  k = Math.max(0, Math.min(1, k));
  return Math.hypot(px - a[0] - abx * k, py - a[1] - aby * k, pz - a[2] - abz * k);
}

function mediana(valores: number[]): number {
  if (!valores.length) return 0;
  const orden = [...valores].sort((x, y) => x - y);
  return orden[Math.floor(orden.length / 2)];
}

export class DetectorDeCruces {
  private readonly tramos: Tramo[] = [];
  /** Parte del cuerpo de cada vértice de la muestra de piel. */
  private readonly parte: Uint8Array;
  private readonly matrices: Float64Array;

  constructor(private readonly esq: Esqueleto) {
    const piel = esq.muestraDePiel;
    if (!piel) throw new Error('cruces: falta cargar la piel con usarPiel()');
    const n = piel.pos.length / 3;
    this.matrices = new Float64Array(esq.n * 12);

    // A qué parte pertenece cada hueso: se sube por los padres hasta dar con el hombro, la
    // cadera o el cuello.
    const parteDeHueso = new Uint8Array(esq.n);
    const tramoDeHueso = new Int8Array(esq.n).fill(-1);
    const raices: [number, number][] = [[esq.cuello[0], CABEZA]];
    for (const lado of LADOS) {
      raices.push([esq.brazo[lado].brazo1, BRAZO], [esq.pierna[lado].muslo1, PIERNA]);
    }
    for (let i = 0; i < esq.n; i++) {
      for (let h = i; h >= 0; h = esq.padre[h]) {
        const raiz = raices.find(([hueso]) => hueso === h);
        if (raiz) {
          parteDeHueso[i] = raiz[1];
          break;
        }
      }
    }

    // Los tres tramos de cada brazo, con el eje en reposo para medirles el grosor.
    const ejesEnReposo: [V3, V3][] = [];
    for (const lado of LADOS) {
      const b = esq.brazo[lado];
      const palma = `palma${sufijoDeLado(lado)}`;
      const puntaDeMano = (muneca: V3, centroDePalma: V3): V3 => [
        muneca[0] + (centroDePalma[0] - muneca[0]) * LARGO_DE_MANO,
        muneca[1] + (centroDePalma[1] - muneca[1]) * LARGO_DE_MANO,
        muneca[2] + (centroDePalma[2] - muneca[2]) * LARGO_DE_MANO,
      ];
      const definiciones: { tramo: TramoDeBrazo; huesos: (h: number) => boolean; eje: [V3, V3] }[] =
        [
          {
            tramo: 'brazo',
            huesos: (h) => h === b.brazo1 || h === b.brazo2,
            eje: [esq.cabeza[b.brazo1], esq.cabeza[b.ante1]],
          },
          {
            tramo: 'antebrazo',
            huesos: (h) => h === b.ante1 || h === b.ante2,
            eje: [esq.cabeza[b.ante1], esq.cabeza[b.mano]],
          },
          {
            tramo: 'mano',
            // La mano y todos los dedos: lo que cuelga de la muñeca.
            huesos: (h) => {
              for (let x = h; x >= 0; x = esq.padre[x]) if (x === b.mano) return true;
              return false;
            },
            eje: [esq.cabeza[b.mano], puntaDeMano(esq.cabeza[b.mano], esq.puntoReposo(palma).pos)],
          },
        ];
      for (const d of definiciones) {
        const indice = this.tramos.length;
        for (let h = 0; h < esq.n; h++) if (d.huesos(h)) tramoDeHueso[h] = indice;
        ejesEnReposo.push(d.eje);
        const extremos: Record<TramoDeBrazo, (fk: Fk) => [V3, V3]> = {
          brazo: (fk) => [fk.pos[b.brazo1], fk.pos[b.ante1]],
          antebrazo: (fk) => [fk.pos[b.ante1], fk.pos[b.mano]],
          mano: (fk) => [fk.pos[b.mano], puntaDeMano(fk.pos[b.mano], esq.puntoMundo(fk, palma))],
        };
        this.tramos.push({ tramo: d.tramo, lado, radio: 0, extremos: extremos[d.tramo] });
      }
    }

    // Grosor de cada tramo = distancia típica de su propia piel al eje, en reposo.
    const distancias: number[][] = this.tramos.map(() => []);
    this.parte = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      let mayor = 0;
      for (let j = 1; j < 4; j++) if (piel.peso[k * 4 + j] > piel.peso[k * 4 + mayor]) mayor = j;
      const hueso = piel.hueso[k * 4 + mayor];
      this.parte[k] = parteDeHueso[hueso];
      const t = tramoDeHueso[hueso];
      if (t >= 0) {
        const [a, b] = ejesEnReposo[t];
        distancias[t].push(
          distanciaAlTramo(piel.pos[k * 3], piel.pos[k * 3 + 1], piel.pos[k * 3 + 2], a, b)
        );
      }
    }
    this.tramos.forEach((t, i) => {
      const medido = mediana(distancias[i]);
      t.radio = t.tramo === 'mano' ? Math.min(medido, RADIO_DE_MANO_MAX) : medido;
    });
  }

  /** El peor cruce de esta postura (profundidad 0 si no hay ninguno). */
  medir(fk: Fk): Cruce {
    const { esq } = this;
    const piel = esq.muestraDePiel;
    let peor: Cruce = { profundidad: 0, tramo: 'antebrazo', lado: 'izq', contra: 'tronco' };
    if (!piel) return peor;

    // Rotación y traslado de cada hueso, como matriz: p' = R·p + t.
    const m = this.matrices;
    for (let i = 0; i < esq.n; i++) {
      const [x, y, z, w] = fk.rot[i];
      const o = esq.cabeza[i];
      const r = [
        1 - 2 * (y * y + z * z),
        2 * (x * y - w * z),
        2 * (x * z + w * y),
        2 * (x * y + w * z),
        1 - 2 * (x * x + z * z),
        2 * (y * z - w * x),
        2 * (x * z - w * y),
        2 * (y * z + w * x),
        1 - 2 * (x * x + y * y),
      ];
      for (let f = 0; f < 3; f++) {
        m[i * 12 + f * 4] = r[f * 3];
        m[i * 12 + f * 4 + 1] = r[f * 3 + 1];
        m[i * 12 + f * 4 + 2] = r[f * 3 + 2];
        m[i * 12 + f * 4 + 3] =
          fk.pos[i][f] - (r[f * 3] * o[0] + r[f * 3 + 1] * o[1] + r[f * 3 + 2] * o[2]);
      }
    }

    const ejes = this.tramos.map((t) => t.extremos(fk));
    const n = piel.pos.length / 3;
    for (let k = 0; k < n; k++) {
      const parte = this.parte[k];
      if (parte === BRAZO) continue;
      const px = piel.pos[k * 3];
      const py = piel.pos[k * 3 + 1];
      const pz = piel.pos[k * 3 + 2];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let j = 0; j < 4; j++) {
        const peso = piel.peso[k * 4 + j];
        if (peso === 0) continue;
        const h = piel.hueso[k * 4 + j] * 12;
        x += peso * (m[h] * px + m[h + 1] * py + m[h + 2] * pz + m[h + 3]);
        y += peso * (m[h + 4] * px + m[h + 5] * py + m[h + 6] * pz + m[h + 7]);
        z += peso * (m[h + 8] * px + m[h + 9] * py + m[h + 10] * pz + m[h + 11]);
      }
      for (let i = 0; i < this.tramos.length; i++) {
        const tramo = this.tramos[i];
        // La parte alta del brazo solo se mira contra las piernas.
        if (tramo.tramo === 'brazo' && parte !== PIERNA) continue;
        const profundidad = tramo.radio - distanciaAlTramo(x, y, z, ejes[i][0], ejes[i][1]);
        if (profundidad > peor.profundidad) {
          peor = {
            profundidad,
            tramo: tramo.tramo,
            lado: tramo.lado,
            contra: NOMBRE_DE_PARTE[parte],
          };
        }
      }
    }
    return peor;
  }
}
