/**
 * El ambiente donde se muestra el cuerpo: colores, luz, niebla y decorado, todo como datos.
 * El dibujado (`render.ts`) no conoce ningún ambiente en particular.
 *
 * Hoy hay uno solo, el «Nicho de museo»: sala oscura y cálida, el cuerpo de yeso es lo más claro
 * del cuadro, sobre un basamento redondo rodeado por columnas estriadas. No usa imágenes.
 *
 * Colores en valores de pantalla (0..1); el dibujado los pasa a lineal. Medidas en metros.
 */

import type { Q, V3 } from './mate';
import type { Color, Primitiva } from './render';

export interface Ambiente {
  nombre: string;
  /**
   * Fondo que la página pone detrás del lienzo (CSS). El lienzo es transparente donde no hay
   * escena, así el degradé sale del navegador y no cuesta nada dibujarlo.
   */
  fondoCss: string;
  piel: Color;
  /** Color con que se marca cada grupo de músculos. */
  tintes: { fuerte: Color; sostiene: Color; estira: Color };
  /** Colores de la ropa pintada, y cuánto se sigue viendo el músculo marcado sobre la tela (0..1). */
  ropa: { short: Color; top: Color; musculosa: Color; tinte: number };
  /** Colores de los aparatos del ejercicio. */
  objetos: { acero: Color; madera: Color; correa: Color; cajon: Color };
  /** Luz de la escena, fija en el mundo. `dir` apunta hacia la luz y es la que hace la sombra del piso. */
  luz: {
    dir: V3;
    cielo: Color;
    suelo: Color;
    color: Color;
    fuerza: number;
    ambiente: number;
    envolver: number;
    /** Cuánto de la luz le llega al decorado y a los aparatos (el cuerpo tiene la suya). */
    escena: number;
    /** Luz de contorno del cuerpo. */
    borde: number;
    exposicion: number;
  };
  /**
   * Luz y relieve del cuerpo. La luz acompaña a la cámara (`luz` está en el marco de la vista):
   * de costado y poco envolvente, para que el volumen de los músculos se lea desde cualquier lado.
   */
  cuerpo: {
    luz: V3;
    envolver: number;
    fuerza: number;
    ambiente: number;
    /** Cuánto se oscurecen los surcos de la malla y cuánto se aclaran los lomos. */
    surco: number;
    lomo: number;
    /** Peso del relieve fino y del ancho. */
    fino: number;
    ancho: number;
  };
  /** Cómo se dibujan los músculos marcados. Medidas en metros sobre la piel. */
  musculos: {
    /** Cuánto se mete hacia adentro el borde de cada músculo (la línea de piel entre dos mide el doble). */
    borde: number;
    /** Ancho del filete oscuro que recorre el borde. */
    filete: number;
    fileteOscuro: number;
    fileteAlfa: number;
    /** Qué tan lleno se pinta cada rol. */
    alfa: { fuerte: number; ayuda: number; sostiene: number; estira: number };
    luzTinte: number;
    /** Cuánto del color queda en la parte del cuerpo que está en sombra. */
    sombraTinte: number;
  };
  niebla: { color: Color; desde: number; hasta: number; fuerza: number };
  /** Cuánta luz queda donde la piedra toca el piso (1 = no se oscurece). */
  contacto: number;
  /** Caída de la luz hacia los lados (desde el centro, sobre el piso) y hacia arriba. */
  caida: { centro: [number, number]; desde: number; hasta: number; lados: number; arriba: number };
  /** Zona del piso que cubre la sombra del cuerpo: centro (x, z) y medio lado. */
  zonaSombra: [number, number, number];
  /** Piso: un disco. `oclusores` = pies de columna que lo oscurecen alrededor: [x, z, radio]. */
  piso: {
    color: Color;
    centro: [number, number];
    radio: number;
    sombra: number;
    penumbra: number;
    oclusores: [number, number, number][];
  };
  decorado: Primitiva[];
  /**
   * Las columnas del anillo que quedan del lado de la cámara no se dibujan. Es el coseno del
   * ángulo, visto desde arriba, entre la cámara y la columna: por encima de este valor, se saltea.
   */
  corteDeColumnas: number;
}

/** '#rrggbb' → color 0..1. */
function hex(h: string): Color {
  const n = (i: number): number => parseInt(h.slice(i, i + 2), 16) / 255;
  return [n(1), n(3), n(5)];
}

const SIN_GIRO: Q = [0, 0, 0, 1];

function cilindro(
  x: number,
  y0: number,
  y1: number,
  z: number,
  radio: number,
  color: Color,
  extra: Partial<Primitiva> = {}
): Primitiva {
  return {
    forma: 'cilindro',
    pos: [x, (y0 + y1) / 2, z],
    rot: SIN_GIRO,
    escala: [radio, y1 - y0, radio],
    color,
    material: 'piedra',
    ...extra,
  };
}

function caja(centro: V3, medidas: V3, color: Color, extra: Partial<Primitiva> = {}): Primitiva {
  return {
    forma: 'caja',
    pos: centro,
    rot: SIN_GIRO,
    escala: medidas,
    color,
    material: 'piedra',
    ...extra,
  };
}

/** Anillo de columnas estriadas (plinto, basa, fuste, collarino y ábaco) alrededor de `centro`. */
function anilloDeColumnas(
  centro: [number, number],
  cuantas: number,
  radio: number,
  giroGrados: number,
  alto: number,
  piedra: Color
): { piezas: Primitiva[]; pies: [number, number, number][] } {
  const piezas: Primitiva[] = [];
  const pies: [number, number, number][] = [];
  for (let k = 0; k < cuantas; k++) {
    const a = ((giroGrados + (360 / cuantas) * k) * Math.PI) / 180;
    const x = centro[0] + radio * Math.sin(a);
    const z = centro[1] + radio * Math.cos(a);
    const e: Partial<Primitiva> = { anillo: [centro[0], centro[1], x, z] };
    piezas.push(
      caja([x, 0.035, z], [0.44, 0.07, 0.44], piedra, e),
      cilindro(x, 0.07, 0.13, z, 0.19, piedra, e),
      cilindro(x, 0.13, alto - 0.14, z, 0.15, piedra, { ...e, material: 'estriada' }),
      cilindro(x, alto - 0.14, alto - 0.07, z, 0.185, piedra, e),
      caja([x, alto - 0.035, z], [0.46, 0.07, 0.46], piedra, e)
    );
    pies.push([x, z, 0.2]);
  }
  return { piezas, pies };
}

function nichoDeMuseo(): Ambiente {
  /** Centro de la escena sobre el piso (x, z): donde entrena el cuerpo. */
  const centro: [number, number] = [0, -0.3];
  const piso = hex('#6e5f50');
  const columnas = anilloDeColumnas(centro, 5, 2.2, 53, 3.3, hex('#b3a08a'));
  const radio = 2.6;
  return {
    nombre: 'Nicho de museo',
    fondoCss: 'radial-gradient(ellipse 80% 70% at 50% 42%, #4d4036 0%, #3b3029 48%, #261e19 100%)',
    piel: hex('#e9dfd0'),
    tintes: { fuerte: hex('#d1451f'), sostiene: hex('#dba64c'), estira: hex('#9aa06a') },
    ropa: { short: hex('#5b4638'), top: hex('#5b4638'), musculosa: hex('#917b66'), tinte: 0.92 },
    objetos: {
      acero: hex('#3a302a'),
      madera: hex('#b98a55'),
      correa: hex('#2e2620'),
      cajon: hex('#3a302a'),
    },
    luz: {
      dir: [0.22, 1, 0.18],
      cielo: hex('#fff3e2'),
      suelo: hex('#6a5443'),
      color: hex('#fff1dc'),
      fuerza: 1.15,
      ambiente: 0.5,
      envolver: 0.35,
      escena: 0.62,
      borde: 0.3,
      exposicion: 1,
    },
    cuerpo: {
      luz: [0.6, 0.6, 0.5],
      envolver: 0.12,
      fuerza: 0.85,
      ambiente: 0.3,
      surco: 0.5,
      lomo: 0.15,
      fino: 0.25,
      ancho: 0.9,
    },
    musculos: {
      borde: 0.0022,
      filete: 0.0045,
      fileteOscuro: 0.74,
      fileteAlfa: 0.95,
      // Los que sostienen van sin relleno: queda solo el contorno, para que no se confundan con
      // los que hacen la fuerza.
      alfa: { fuerte: 0.93, ayuda: 0.6, sostiene: 0, estira: 0.6 },
      luzTinte: 1.5,
      sombraTinte: 0.42,
    },
    niebla: { color: hex('#3b3029'), desde: 4.6, hasta: 9.5, fuerza: 0.75 },
    contacto: 0.6,
    caida: { centro, desde: 0.9, hasta: 2.9, lados: 0.72, arriba: 0.6 },
    zonaSombra: [centro[0], centro[1], radio],
    piso: { color: piso, centro, radio, sombra: 0.62, penumbra: 0.013, oclusores: columnas.pies },
    decorado: [
      // Basamento de dos escalones bajo el disco del piso.
      cilindro(centro[0], -0.14, -0.002, centro[1], radio + 0.01, piso),
      cilindro(centro[0], -0.3, -0.14, centro[1], 2.9, hex('#5c4f42')),
      ...columnas.piezas,
    ],
    corteDeColumnas: 0.2,
  };
}

export const NICHO_DE_MUSEO: Ambiente = nichoDeMuseo();
