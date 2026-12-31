/**
 * Del ejercicio (datos) al estado del cuerpo en un instante: qué postura toca, cuánto se
 * inclina el cuerpo para que las correas queden tensas, y dónde quedan manos y anillas.
 */

import type { Ejercicio3d, Fase, Objeto, Postura, Ritmo } from '../tipos';
import { type Esqueleto, type Fk, type Lado, LADOS, type Pose } from './esqueleto';
import { type V3, acotar, distancia, escalar, normalizar, restar, suavizar, sumar } from './mate';
import {
  type ApoyoDePies,
  type InfoBrazo,
  type PosturaPlana,
  aplanar,
  errorDeCorrea,
  mezclarPosturas,
  objetivoDeMano,
  posarBase,
  posarBrazo,
} from './postura';

type Anillas = Extract<Objeto, { tipo: 'anillas' }>;

// ── Línea de tiempo ─────────────────────────────────────────────────────────

export interface Tramo {
  fase: Fase;
  desde: string;
  t0: number;
  t1: number;
}

export interface LineaDeTiempo {
  tramos: Tramo[];
  duracion: number;
}

/** Cuánto se alarga la bajada en la versión excéntrica, y su mínimo en segundos. */
const EXCENTRICA_FACTOR = 3;
const EXCENTRICA_MINIMO = 3;
const SOSTENIDA_SEGUNDOS = 4;

/** Búsqueda de la inclinación: de a cuántos grados se barre y cuántas veces se parte el tramo al medio. */
const PASO_DE_BUSQUEDA = 4;
const PASOS_DE_AJUSTE = 16;

function fasesSegunRitmo(ej: Ejercicio3d, ritmo: Ritmo): Fase[] {
  if (ritmo === 'ISO') {
    // Versión sostenida: llegar a la postura, quedarse, volver.
    return [
      { nombre: 'Subida', tipo: 'concentrica', hasta: ej.sostenida, segundos: 1.4 },
      { nombre: 'Sostener', tipo: 'isometrica', hasta: ej.sostenida, segundos: SOSTENIDA_SEGUNDOS },
      { nombre: 'Bajada', tipo: 'excentrica', hasta: ej.inicio, segundos: 1.4 },
      { nombre: 'Posición inicial', tipo: 'inicio', hasta: ej.inicio, segundos: 0.6 },
    ];
  }
  if (ritmo === 'EXC') {
    return ej.fases.map((f) =>
      f.tipo === 'excentrica'
        ? { ...f, segundos: Math.max(f.segundos * EXCENTRICA_FACTOR, EXCENTRICA_MINIMO) }
        : f
    );
  }
  return ej.fases;
}

export function lineaDeTiempo(ej: Ejercicio3d, ritmo: Ritmo): LineaDeTiempo {
  const tramos: Tramo[] = [];
  let t = 0;
  let desde = ej.inicio;
  for (const fase of fasesSegunRitmo(ej, ritmo)) {
    tramos.push({ fase, desde, t0: t, t1: t + fase.segundos });
    t += fase.segundos;
    desde = fase.hasta;
  }
  return { tramos, duracion: t };
}

export function tramoEn(linea: LineaDeTiempo, t: number): { tramo: Tramo; k: number } {
  const tt = ((t % linea.duracion) + linea.duracion) % linea.duracion;
  const tramo = linea.tramos.find((x) => tt < x.t1) ?? linea.tramos[linea.tramos.length - 1];
  const dur = tramo.t1 - tramo.t0;
  return { tramo, k: dur > 0 ? acotar((tt - tramo.t0) / dur, 0, 1) : 1 };
}

const aplanadas = new WeakMap<Postura, PosturaPlana>();

function plana(ej: Ejercicio3d, nombre: string): PosturaPlana {
  const p = ej.posturas[nombre];
  if (!p) throw new Error(`${ej.clave}: no existe la postura «${nombre}»`);
  let a = aplanadas.get(p);
  if (!a) {
    a = aplanar(p);
    aplanadas.set(p, a);
  }
  return a;
}

export function posturaEn(ej: Ejercicio3d, linea: LineaDeTiempo, t: number): PosturaPlana {
  const { tramo, k } = tramoEn(linea, t);
  return mezclarPosturas(plana(ej, tramo.desde), plana(ej, tramo.fase.hasta), suavizar(k));
}

export const posturaPorNombre = (ej: Ejercicio3d, nombre: string): PosturaPlana =>
  plana(ej, nombre);

// ── Estado en un instante ───────────────────────────────────────────────────

export interface Colgado {
  lado: Lado;
  anclaje: V3;
  /** Centro del agarre, sobre la esfera de la correa. */
  agarre: V3;
  /** Distancia entre lo que pedía la postura y lo que permite la correa (0 = coinciden). */
  desvio: number;
}

export interface Estado {
  postura: PosturaPlana;
  pose: Pose;
  fk: Fk;
  /** Inclinación usada, en grados (dada o resuelta). */
  inclinacion: number;
  /** `true` si la inclinación la resolvió el motor y encontró una solución exacta. */
  inclinacionResuelta: boolean;
  brazos: Record<Lado, InfoBrazo>;
  colgados: Colgado[];
  anillas: Anillas | null;
  apoyo: ApoyoDePies | null;
}

function apoyoDePies(ej: Ejercicio3d): ApoyoDePies | null {
  for (const c of ej.contactos) {
    if (c.parte === 'pies') return { tipo: c.tipo, punto: c.punto, en: c.en };
  }
  return null;
}

function anillasDe(ej: Ejercicio3d): Anillas | null {
  for (const c of ej.contactos) {
    if (c.parte === 'manos' && c.tipo === 'colgado') {
      const o = ej.objetos.find((x) => x.id === c.objeto);
      if (o?.tipo === 'anillas') return o;
      throw new Error(
        `${ej.clave}: el contacto colgado apunta a «${c.objeto}», que no es un juego de anillas`
      );
    }
  }
  return null;
}

const anclajeDe = (a: Anillas, lado: Lado): V3 => a.anclajes[lado === 'izq' ? 0 : 1];

/**
 * Busca la inclinación del cuerpo con la que las manos, puestas donde dice la postura, quedan
 * justo al largo de la correa. Con los pies apoyados y los brazos en una forma dada, lo único
 * que queda libre es cuánto se acuesta el cuerpo.
 */
function resolverInclinacion(
  esq: Esqueleto,
  ej: Ejercicio3d,
  p: PosturaPlana,
  apoyo: ApoyoDePies | null,
  anillas: Anillas
): { inclinacion: number; exacta: boolean } {
  const error = (inclinacion: number): number => {
    const { fk } = posarBase(esq, p, inclinacion, ej.mirando, apoyo);
    let suma = 0;
    let n = 0;
    for (const lado of LADOS) {
      const m = p[lado].manoEn;
      if (!m) continue;
      suma += errorDeCorrea(
        objetivoDeMano(esq, fk, lado, m),
        anclajeDe(anillas, lado),
        anillas.largo
      );
      n++;
    }
    if (n === 0) throw new Error(`${ej.clave}: inclinación «colgar» sin \`manosEn\``);
    return suma / n;
  };

  // La gravedad tira el cuerpo hacia abajo hasta que la correa se tensa: de todas las
  // inclinaciones donde la correa mide justo su largo, vale la más acostada. Por eso se busca
  // desde la más acostada hacia la más parada y se toma el primer cruce.
  const [min, max] = p.inclinacionEntre;
  let a = max;
  let ea = error(a);
  let mejor = { inclinacion: a, abs: Math.abs(ea) };
  while (a > min) {
    const b = Math.max(min, a - PASO_DE_BUSQUEDA);
    const eb = error(b);
    if (Math.abs(eb) < mejor.abs) mejor = { inclinacion: b, abs: Math.abs(eb) };
    if (ea === 0 || ea * eb < 0) {
      let lo = a;
      let hi = b;
      let elo = ea;
      for (let i = 0; i < PASOS_DE_AJUSTE; i++) {
        const mid = (lo + hi) / 2;
        const em = error(mid);
        if (elo * em <= 0) {
          hi = mid;
        } else {
          lo = mid;
          elo = em;
        }
      }
      return { inclinacion: (lo + hi) / 2, exacta: true };
    }
    a = b;
    ea = eb;
  }
  return { inclinacion: mejor.inclinacion, exacta: false };
}

/**
 * La inclinación del cuerpo para una postura: la escrita, o la que deja las correas tensas.
 * Es la parte cara del cálculo; el visor la guarda para no repetirla en cada cuadro.
 */
export function inclinacionDe(
  esq: Esqueleto,
  ej: Ejercicio3d,
  p: PosturaPlana
): { inclinacion: number; exacta: boolean } {
  if (p.inclinacion !== null) return { inclinacion: p.inclinacion, exacta: true };
  const anillas = anillasDe(ej);
  if (!anillas) throw new Error(`${ej.clave}: inclinación «colgar» sin anillas`);
  return resolverInclinacion(esq, ej, p, apoyoDePies(ej), anillas);
}

/**
 * El cuerpo completo en una postura. `inclinacionSabida` evita buscarla de nuevo cuando ya se
 * calculó para ese instante.
 */
export function evaluar(
  esq: Esqueleto,
  ej: Ejercicio3d,
  p: PosturaPlana,
  inclinacionSabida?: number
): Estado {
  const apoyo = apoyoDePies(ej);
  const anillas = anillasDe(ej);
  const resuelta =
    inclinacionSabida === undefined
      ? inclinacionDe(esq, ej, p)
      : { inclinacion: inclinacionSabida, exacta: true };
  const inclinacion = resuelta.inclinacion;
  const inclinacionResuelta = resuelta.exacta;

  const { pose, fk: fkBase } = posarBase(esq, p, inclinacion, ej.mirando, apoyo);
  const colgados: Colgado[] = [];
  const brazos = {} as Record<Lado, InfoBrazo>;
  for (const lado of LADOS) {
    const m = p[lado].manoEn;
    let objetivo = m ? objetivoDeMano(esq, fkBase, lado, m) : null;
    if (objetivo && anillas) {
      // La correa no se estira ni se afloja: el agarre va sobre la esfera de radio `largo`.
      const anclaje = anclajeDe(anillas, lado);
      const sobreCorrea = sumar(
        anclaje,
        escalar(normalizar(restar(objetivo, anclaje)), anillas.largo)
      );
      colgados.push({
        lado,
        anclaje,
        agarre: sobreCorrea,
        desvio: distancia(objetivo, sobreCorrea),
      });
      objetivo = sobreCorrea;
    }
    brazos[lado] = posarBrazo(esq, pose, fkBase, lado, p[lado], objetivo);
  }

  return {
    postura: p,
    pose,
    fk: esq.fk(pose),
    inclinacion,
    inclinacionResuelta,
    brazos,
    colgados,
    anillas,
    apoyo,
  };
}
