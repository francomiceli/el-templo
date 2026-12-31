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
  objetos: {
    acero: Color;
    madera: Color;
    correa: Color;
    cajon: Color;
    /**
     * Si está, los aparatos se iluminan como el cuerpo (la luz acompaña a la cámara) y brillan
     * con este color: un caño se lee como caño, con su línea de luz, y no como un palo plano.
     */
    metal?: { brillo: Color; fuerza: number };
    /**
     * Los sostenes del aparato (postes) se vuelven translúcidos donde quedan delante del cuerpo.
     * `opacidad` = cuánto queda del poste ahí (0..1). `radio` = hasta qué distancia del cuerpo, en metros.
     */
    fantasma?: { opacidad: number; radio: number };
  };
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
    /**
     * Contraluz: una luz de atrás que dibuja el borde de la silueta y la despega del fondo.
     * `dir` está en el marco de la vista (x derecha, y arriba, z hacia la cámara) y apunta hacia
     * la luz. `filo` = qué tan fina es la línea (más alto, más fina).
     */
    contraluz?: { dir: V3; color: Color; fuerza: number; filo: number };
    /** Piel pulida, como mármol: un brillo ancho y suave. `ancho` más bajo = brillo más abierto. */
    pulido?: { fuerza: number; ancho: number };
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
    /** Medio ancho del fundido del borde, en metros (0 = borde a filo). */
    suave?: number;
    /**
     * Cuánto toma el color la misma luz que la piel (0 = color plano, 1 = pintado sobre el
     * volumen: se oscurece en la sombra y brilla donde brilla la piel).
     */
    conLuz?: number;
    /** Dos músculos vecinos que sostienen comparten un solo contorno, en vez de una línea cada uno. */
    contornoUnido?: boolean;
    /** En la vista de músculos, cuánta luz le queda a la piel sin pintar (1 = no se apaga). */
    apagarPiel?: number;
    /** En la vista de músculos, cuánta luz le queda al decorado y al piso (1 = no se apagan). */
    apagarLugar?: number;
  };
  niebla: { color: Color; desde: number; hasta: number; fuerza: number };
  /** Cuánta luz queda donde la piedra toca el piso (1 = no se oscurece). */
  contacto: number;
  /**
   * Caída de la luz hacia los lados (desde el centro, sobre el piso) y hacia arriba.
   * `foco` = cuánta luz hay en el centro del piso (si falta, 1): por encima de 1 hace un charco
   * de luz bajo el cuerpo.
   */
  caida: {
    centro: [number, number];
    desde: number;
    hasta: number;
    lados: number;
    arriba: number;
    foco?: number;
  };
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
   * El decorado se arma mirando a una cámara que está en +Z. Con esto en `true`, acompaña a cada
   * ejercicio: se gira para que su fondo quede detrás del cuerpo en la vista inicial, y se
   * centra bajo el cuerpo y su aparato.
   */
  decoradoGira?: boolean;
  /** Altura a la que apoyan las columnas (si no es el piso del cuerpo, que está en 0). */
  pisoDelDecorado?: number;
  /**
   * Sombra de contacto: una mancha blanda en el piso bajo cada parte del cuerpo que lo toca.
   * `altura` = desde qué altura empieza a aparecer, en metros.
   */
  contactos?: { fuerza: number; altura: number };
  /**
   * Encuadre automático de la vista inicial: `lente` = campo visual en grados (más chico, lente
   * más cerrada) y `ocupa` = qué parte del alto del cuadro ocupa el cuerpo. El ángulo lo sigue
   * poniendo cada ejercicio. Si falta, manda la distancia escrita en el ejercicio.
   */
  encuadre?: { lente: number; ocupa: number; ocupaMusculos: number; aireArriba: number };
  /** Respiración: el tórax se ensancha apenas. `amplitud` = cuánto (0.02 = 2 %). */
  respiracion?: { segundos: number; amplitud: number };
  /**
   * Horizonte: lo que se ve más allá del decorado. El lugar está en una cima: alrededor queda un
   * poco de suelo, y más allá se ven sierras en capas, cada vez más perdidas en el aire, con el
   * resplandor del atardecer detrás, del lado del fondo del decorado. Se calcula por píxel según
   * hacia dónde mira la cámara, así acompaña al girar. Si falta, queda el fondo liso de `fondoCss`.
   */
  horizonte?: {
    cielo: Color;
    resplandor: Color;
    sierra: Color;
    /** Alto de la franja de resplandor, en grados, y cuánto queda de ella del lado opuesto (0 a 1). */
    franja: number;
    opuesto: number;
    /** Cuánto del resplandor toma el aire entre las sierras (0 a 1). */
    aire: number;
    /** Cuánta bruma se junta al pie de cada sierra (0 a 1). */
    bruma: number;
    /**
     * Las sierras, de la más lejana a la más cercana: entre qué alturas va su cima, en grados
     * sobre el horizonte (negativo = se ve desde arriba, valle abajo).
     */
    sierras: [number, number][];
    /**
     * El suelo de la cima: a qué altura está, su color con la luz que derrama el lugar, su color
     * al borde, entre qué distancias del centro esa luz se apaga (`hasta` es el borde de la
     * cima) y cuánto ondula ese borde, en metros.
     */
    suelo: {
      altura: number;
      color: Color;
      lejos: Color;
      desde: number;
      hasta: number;
      ondas: number;
    };
    /**
     * Un templo lejano parado sobre una sierra (`sierra` = cuál, contando desde la más lejana):
     * a cuántos grados al costado del fondo y cuánto mide de ancho, en grados.
     */
    templo?: { sierra: number; alCostado: number; ancho: number };
  };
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
  piedra: Color,
  piso = 0,
  /** Alto de un dado (pedestal cuadrado con el emblema grabado) bajo cada columna. 0 = sin dado. */
  dado = 0
): { piezas: Primitiva[]; pies: [number, number, number][] } {
  const piezas: Primitiva[] = [];
  const pies: [number, number, number][] = [];
  const base = piso + dado;
  const tope = piso + alto;
  for (let k = 0; k < cuantas; k++) {
    const a = ((giroGrados + (360 / cuantas) * k) * Math.PI) / 180;
    const x = centro[0] + radio * Math.sin(a);
    const z = centro[1] + radio * Math.cos(a);
    const e: Partial<Primitiva> = { anillo: [centro[0], centro[1], x, z] };
    if (dado > 0) {
      piezas.push(
        caja([x, piso + dado / 2, z], [0.52, dado, 0.52], piedra, {
          ...e,
          rot: haciaElCentro(a),
          material: 'emblema',
        })
      );
    }
    piezas.push(
      caja([x, base + 0.035, z], [0.44, 0.07, 0.44], piedra, e),
      cilindro(x, base + 0.07, base + 0.13, z, 0.19, piedra, e),
      cilindro(x, base + 0.13, tope - 0.14, z, 0.15, piedra, { ...e, material: 'estriada' }),
      cilindro(x, tope - 0.14, tope - 0.07, z, 0.185, piedra, e),
      caja([x, tope - 0.035, z], [0.46, 0.07, 0.46], piedra, e)
    );
    pies.push([x, z, 0.2]);
  }
  return { piezas, pies };
}

/** Giro que deja la cara +Z de una caja mirando al centro, para una pieza puesta en el ángulo `a`. */
const haciaElCentro = (a: number): Q => [
  0,
  Math.sin((a + Math.PI) / 2),
  0,
  Math.cos((a + Math.PI) / 2),
];

/**
 * Dintel de la rotonda: un tramo recto de piedra entre cada par de columnas vecinas, con el
 * emblema de El Templo grabado en un bloque sobre cada columna.
 */
function dintelDeRotonda(
  centro: [number, number],
  cuantas: number,
  radio: number,
  giroGrados: number,
  desde: number,
  alto: number,
  piedra: Color
): Primitiva[] {
  const piezas: Primitiva[] = [];
  const paso = (2 * Math.PI) / cuantas;
  // Cuerda entre dos columnas vecinas, y distancia del centro al medio de esa cuerda.
  const cuerda = 2 * radio * Math.sin(paso / 2);
  const apotema = radio * Math.cos(paso / 2);
  for (let k = 0; k < cuantas; k++) {
    const a = (giroGrados * Math.PI) / 180 + paso * (k + 0.5);
    const x = centro[0] + apotema * Math.sin(a);
    const z = centro[1] + apotema * Math.cos(a);
    const e: Partial<Primitiva> = { anillo: [centro[0], centro[1], x, z], rot: haciaElCentro(a) };
    piezas.push(
      caja([x, desde + alto / 2, z], [cuerda + 0.3, alto, 0.4], piedra, e),
      // Cornisa: un filete que sobresale arriba.
      caja([x, desde + alto + 0.04, z], [cuerda + 0.42, 0.08, 0.52], piedra, e)
    );
    // Sobre cada columna, un bloque con el emblema: queda a los lados del cuerpo, nunca detrás.
    const b = (giroGrados * Math.PI) / 180 + paso * k;
    const bx = centro[0] + (radio - 0.04) * Math.sin(b);
    const bz = centro[1] + (radio - 0.04) * Math.cos(b);
    piezas.push(
      caja([bx, desde + alto / 2, bz], [0.5, alto, 0.5], piedra, {
        anillo: [centro[0], centro[1], bx, bz],
        rot: haciaElCentro(b),
        material: 'emblema',
      })
    );
  }
  return piezas;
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

/**
 * «Rotonda del templo»: el nicho de museo llevado más lejos. Seis columnas en ronda con su dintel
 * (el emblema grabado encima de la cabeza), el cuerpo sobre un pedestal redondo más claro que el
 * resto, luz de arriba con contraluz que dibuja la silueta, aparatos de bronce y piel pulida.
 * El decorado gira con cada ejercicio: el cuerpo siempre queda entre las dos columnas del fondo.
 */
function rotondaDelTemplo(): Ambiente {
  const centro: [number, number] = [0, -0.3];
  const base = nichoDeMuseo();
  const pedestal = hex('#8d7b68');
  const piedra = hex('#a39079');
  /** El piso de la rotonda queda un escalón por debajo del pedestal. */
  const abajo = -0.13;
  const radioPedestal = 1.62;
  const radioColumnas = 2.35;
  const altoColumna = 2.42;
  // Con el giro en 30°, dos columnas quedan atrás (a los lados del cuerpo) y dos adelante.
  const columnas = anilloDeColumnas(centro, 6, radioColumnas, 30, altoColumna, piedra, abajo, 0.5);
  return {
    ...base,
    nombre: 'Rotonda del templo',
    fondoCss: 'radial-gradient(ellipse 75% 65% at 50% 40%, #2f261f 0%, #1f1813 50%, #120e0b 100%)',
    piel: hex('#f1e8d9'),
    ropa: { short: hex('#2f2924'), top: hex('#2f2924'), musculosa: hex('#463c35'), tinte: 0.92 },
    objetos: {
      acero: hex('#5b4733'),
      madera: hex('#c99c66'),
      correa: hex('#57503f'),
      cajon: hex('#5a4634'),
      metal: { brillo: hex('#ffdca8'), fuerza: 0.6 },
      fantasma: { opacidad: 0.1, radio: 0.24 },
    },
    luz: { ...base.luz, dir: [0.16, 1, 0.14], escena: 0.6, borde: 0.18 },
    cuerpo: {
      ...base.cuerpo,
      // Más de arriba que antes: hombros, pecho y muslos toman la luz.
      luz: [0.42, 0.78, 0.46],
      envolver: 0.16,
      fuerza: 0.92,
      ambiente: 0.27,
      contraluz: { dir: [-0.72, 0.42, -0.55], color: hex('#ffe3bd'), fuerza: 1.25, filo: 2.4 },
      pulido: { fuerza: 0.1, ancho: 9 },
    },
    musculos: {
      ...base.musculos,
      suave: 0.001,
      conLuz: 0.75,
      contornoUnido: true,
      apagarPiel: 0.78,
      apagarLugar: 0.5,
    },
    niebla: { color: hex('#1f1813'), desde: 6.5, hasta: 13, fuerza: 0.8 },
    contacto: 0.55,
    caida: { centro, desde: 0.35, hasta: 2.5, lados: 0.34, arriba: 0.5, foco: 1.22 },
    zonaSombra: [centro[0], centro[1], radioPedestal],
    piso: {
      color: pedestal,
      centro,
      radio: radioPedestal,
      sombra: 0.6,
      penumbra: 0.016,
      oclusores: [],
    },
    decorado: [
      // Pedestal: el canto del disco donde entrena el cuerpo.
      cilindro(centro[0], abajo, -0.002, centro[1], radioPedestal + 0.01, pedestal),
      // Piso de la rotonda, más oscuro, y su escalón.
      cilindro(centro[0], abajo - 0.14, abajo, centro[1], 3.05, hex('#57493d')),
      cilindro(centro[0], abajo - 0.3, abajo - 0.14, centro[1], 3.3, hex('#463a30')),
      ...columnas.piezas,
      ...dintelDeRotonda(centro, 6, radioColumnas, 30, abajo + altoColumna, 0.36, piedra),
    ],
    decoradoGira: true,
    pisoDelDecorado: abajo,
    contactos: { fuerza: 0.55, altura: 0.17 },
    encuadre: { lente: 26, ocupa: 0.68, ocupaMusculos: 0.8, aireArriba: 0.18 },
    respiracion: { segundos: 4.2, amplitud: 0.018 },
    horizonte: {
      cielo: hex('#130e0b'),
      resplandor: hex('#74462a'),
      sierra: hex('#130e0b'),
      franja: 3.5,
      opuesto: 0.15,
      aire: 0.26,
      bruma: 0.4,
      sierras: [
        [1.2, 3.2],
        [-2.2, 0.6],
        [-6.5, -3],
        [-12, -7.5],
      ],
      suelo: {
        altura: abajo - 0.3,
        color: hex('#342a23'),
        lejos: hex('#19120e'),
        desde: 3.2,
        hasta: 7.5,
        ondas: 1.2,
      },
      templo: { sierra: 1, alCostado: 9.5, ancho: 2.8 },
    },
    corteDeColumnas: 0.2,
  };
}

export const ROTONDA_DEL_TEMPLO: Ambiente = rotondaDelTemplo();

/** El escenario que usa el visor si no se le pide otro (lo eligió Franco el 2026-12-31). */
export const AMBIENTE_POR_DEFECTO: Ambiente = ROTONDA_DEL_TEMPLO;
