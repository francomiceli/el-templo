/**
 * Del ejercicio (datos) al estado del cuerpo en un instante: qué postura toca, cuánto se
 * inclina el cuerpo para que las correas queden tensas, y dónde quedan manos y anillas.
 */

import type { Contacto, Ejercicio3d, Fase, Objeto, Postura, Ritmo } from '../tipos';
import { type Esqueleto, type Fk, type Lado, LADOS, type Pose, sufijoDeLado } from './esqueleto';
import {
  type V3,
  acotar,
  distancia,
  escalar,
  largo,
  normalizar,
  restar,
  suavizar,
  sumar,
} from './mate';
import {
  type ApoyoDePies,
  type InfoBrazo,
  type ManoFija,
  type PosturaPlana,
  aplanar,
  errorDeCorrea,
  mezclarPosturas,
  objetivoDeMano,
  posarBase,
  posarBrazo,
} from './postura';

type Anillas = Extract<Objeto, { tipo: 'anillas' }>;
/** Centro del agarre de cada mano: [izquierda, derecha]. */
type ManosFijas = [V3, V3];
type ContactoManosFijas = Extract<Contacto, { parte: 'manos'; tipo: 'fijo' }>;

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
/** Cuántas veces se corrige el objetivo de una mano apoyada para que la palma caiga en su lugar. */
const PASADAS_DE_PALMA = 3;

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
  /** Dónde están apoyadas las manos cuando no se mueven de su lugar. */
  manosFijas: ManosFijas | null;
  /** Qué punto de la mano va sobre el apoyo: `palma`, o `tubo` si la mano envuelve un caño. */
  puntoDeAgarre: 'palma' | 'tubo';
  apoyo: ApoyoDePies | null;
}

function apoyoDePies(ej: Ejercicio3d): ApoyoDePies | null {
  for (const c of ej.contactos) {
    if (c.parte === 'pies') {
      return {
        tipo: c.tipo,
        punto: c.punto,
        en: c.en,
        ...(c.tipo === 'plantado' && c.separacion !== undefined
          ? { separacion: c.separacion }
          : {}),
      };
    }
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

function contactoDeManosFijas(ej: Ejercicio3d): ContactoManosFijas | null {
  for (const c of ej.contactos) {
    if (c.parte === 'manos' && c.tipo === 'fijo') return c;
  }
  return null;
}

const manosFijasDe = (ej: Ejercicio3d): ManosFijas | null => contactoDeManosFijas(ej)?.en ?? null;

/** La orientación de la mano apoyada de un lado: la derecha es el espejo de la izquierda. */
function manoFijaDe(c: ContactoManosFijas | null, lado: Lado): ManoFija | null {
  if (!c?.mano) return null;
  const espejo = (v: V3): V3 => (lado === 'izq' ? v : [-v[0], v[1], v[2]]);
  return {
    palma: espejo(c.mano.palma),
    dedos: espejo(c.mano.dedos),
    ...(c.mano.agarra ? { agarra: true } : {}),
  };
}

function sobrePisoDe(ej: Ejercicio3d): V3 | null {
  for (const c of ej.contactos) {
    if (c.parte === 'cuerpo') return c.en;
  }
  return null;
}

const anclajeDe = (a: Anillas, lado: Lado): V3 => a.anclajes[lado === 'izq' ? 0 : 1];
const fijaDe = (m: ManosFijas, lado: Lado): V3 => m[lado === 'izq' ? 0 : 1];

/**
 * Busca la inclinación del cuerpo con la que las manos, puestas donde dice la postura, quedan
 * donde tienen que estar: al largo de la correa (anillas) o a la altura de su apoyo (manos
 * fijas). Con los pies apoyados y los brazos en una forma dada, lo único que queda libre es
 * cuánto se acuesta el cuerpo.
 */
function resolverInclinacion(
  esq: Esqueleto,
  ej: Ejercicio3d,
  p: PosturaPlana,
  apoyo: ApoyoDePies | null,
  manos: { anillas: Anillas } | { fijas: ManosFijas } | { espaldaA: number }
): { inclinacion: number; exacta: boolean } {
  const error = (inclinacion: number): number => {
    const { fk } = posarBase(esq, p, inclinacion, ej.mirando, apoyo);
    // Espalda al piso: los brazos no cuentan (quedan sin posar), mandan tórax y cabeza.
    if ('espaldaA' in manos) return esq.alturaMasBaja(fk, 'arriba') - manos.espaldaA;
    let suma = 0;
    let n = 0;
    for (const lado of LADOS) {
      const m = p[lado].manoEn;
      if (!m) continue;
      const objetivo = objetivoDeMano(esq, fk, lado, m);
      suma +=
        'anillas' in manos
          ? errorDeCorrea(objetivo, anclajeDe(manos.anillas, lado), manos.anillas.largo)
          : objetivo[1] - fijaDe(manos.fijas, lado)[1];
      n++;
    }
    if (n === 0)
      throw new Error(`${ej.clave}: la inclinación la resuelve el motor y falta \`manosEn\``);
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
 * La inclinación del cuerpo para una postura: la escrita, o la que resuelve el motor.
 * Es la parte cara del cálculo; el visor la guarda para no repetirla en cada cuadro.
 */
export function inclinacionDe(
  esq: Esqueleto,
  ej: Ejercicio3d,
  p: PosturaPlana
): { inclinacion: number; exacta: boolean } {
  if (p.inclinacion !== null) return { inclinacion: p.inclinacion, exacta: true };
  const anillas = anillasDe(ej);
  if (anillas) return resolverInclinacion(esq, ej, p, apoyoDePies(ej), { anillas });
  const fijas = manosFijasDe(ej);
  if (fijas) return resolverInclinacion(esq, ej, p, apoyoDePies(ej), { fijas });
  const suelo = sobrePisoDe(ej);
  const apoyo = apoyoDePies(ej);
  // Pies fijos y espalda en el piso (puente de glúteos): se acuesta hasta que la espalda toca.
  if (suelo && apoyo) return resolverInclinacion(esq, ej, p, apoyo, { espaldaA: suelo[1] });
  throw new Error(
    `${ej.clave}: la inclinación la resuelve el motor, pero no hay anillas ni manos fijas`
  );
}

/** Corre el cuerpo entero sin cambiarle la postura. */
function mover(pose: Pose, fk: Fk, d: V3): Fk {
  pose.raiz = sumar(pose.raiz, d);
  return { rot: fk.rot, pos: fk.pos.map((x) => sumar(x, d)) };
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
  const contactoFijo = contactoDeManosFijas(ej);
  const fijas = contactoFijo?.en ?? null;
  const suelo = sobrePisoDe(ej);
  const resuelta =
    inclinacionSabida === undefined
      ? inclinacionDe(esq, ej, p)
      : { inclinacion: inclinacionSabida, exacta: true };
  const inclinacion = resuelta.inclinacion;
  const inclinacionResuelta = resuelta.exacta;

  const base = posarBase(esq, p, inclinacion, ej.mirando, apoyo);
  const pose = base.pose;
  let fkBase = base.fk;

  /** Dónde pide la postura que vaya la mano, antes de mirar correas o apoyos fijos. */
  const pedido = (lado: Lado): V3 | null => {
    const m = p[lado].manoEn;
    return m ? objetivoDeMano(esq, fkBase, lado, m) : null;
  };

  const colgados: Colgado[] = [];
  const brazos = {} as Record<Lado, InfoBrazo>;
  const posarBrazos = (): void => {
    colgados.length = 0;
    for (const lado of LADOS) {
      let objetivo = pedido(lado);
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
      } else if (objetivo && fijas) {
        // El giro del antebrazo corre unos milímetros la muñeca respecto de lo calculado: se
        // corrige el objetivo hasta que la palma cae justo sobre su apoyo.
        const fija = fijaDe(fijas, lado);
        const orientacion = manoFijaDe(contactoFijo, lado);
        const palma = `${orientacion?.agarra ? 'tubo' : 'palma'}${sufijoDeLado(lado)}`;
        objetivo = fija;
        for (let i = 0; i < PASADAS_DE_PALMA; i++) {
          brazos[lado] = posarBrazo(esq, pose, fkBase, lado, p[lado], objetivo, orientacion);
          if (brazos[lado].faltaAlcance > 0) break;
          const error = restar(fija, esq.puntoMundo(esq.fk(pose), palma));
          if (largo(error) < 0.0005) break;
          objetivo = sumar(objetivo, error);
        }
        continue;
      }
      // Con anillas, lo que va sobre la correa es el caño de la anilla, envuelto por la mano.
      const enAnilla = anillas !== null && objetivo !== null;
      brazos[lado] = posarBrazo(esq, pose, fkBase, lado, p[lado], objetivo, null, enAnilla);
    }
  };

  if (!apoyo && fijas && !suelo) {
    // Sin apoyo de pies, el cuerpo cuelga de las manos o se sostiene sobre ellas: se ubica para
    // que las manos, puestas donde dice la postura, caigan sobre su apoyo.
    const donde = (lado: Lado): V3 =>
      pedido(lado) ?? posarBrazo(esq, pose, fkBase, lado, p[lado], null).agarre;
    const medioPedido = escalar(sumar(donde('izq'), donde('der')), 0.5);
    const medioFijo = escalar(sumar(fijas[0], fijas[1]), 0.5);
    fkBase = mover(pose, fkBase, restar(medioFijo, medioPedido));
  } else if (!apoyo && suelo) {
    const raiz = fkBase.pos[esq.raiz];
    fkBase = mover(pose, fkBase, [suelo[0] - raiz[0], 0, suelo[2] - raiz[2]]);
  }

  posarBrazos();
  if (!apoyo && suelo) {
    // Se baja o se sube el cuerpo hasta que lo más bajo toque el piso. Las manos fijas se
    // vuelven a buscar después, porque el hombro cambió de altura.
    const masBajo = esq.alturaMasBaja(esq.fk(pose));
    fkBase = mover(pose, fkBase, [0, suelo[1] - masBajo, 0]);
    if (fijas) posarBrazos();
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
    manosFijas: fijas,
    puntoDeAgarre: anillas || contactoFijo?.mano?.agarra ? 'tubo' : 'palma',
    apoyo,
  };
}
