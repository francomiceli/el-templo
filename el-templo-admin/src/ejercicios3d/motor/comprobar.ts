/**
 * Comprobaciones automáticas de un ejercicio: lo que tiene que cumplir antes de que lo mire
 * una persona. Las de física aplican siempre; las de técnica, según lo que declare el ejercicio.
 *
 * No reemplazan al profe: atrapan lo que se puede medir (un pie que patina, una correa que se
 * estira, un codo que no llega a estirarse) para que la revisión humana sea sobre la técnica.
 */

import type { Ejercicio3d, Ritmo } from '../tipos';
import { ejercicioParaCuerpo } from './adaptar';
import { CamaraOrbital } from './camara';
import { type Cruce, DetectorDeCruces } from './cruces';
import type { Cuerpo } from './cuerpo';
import { type Esqueleto, type Fk, type Lado, LADOS, sufijoDeLado } from './esqueleto';
import {
  GRADOS,
  type V3,
  anguloEntre,
  cruz,
  distancia,
  escalar,
  normalizar,
  punto,
  qRotar,
  restar,
  sumar,
} from './mate';
import { GRUPO_DE_ROL, NOMBRE_DE_MUSCULO, indicesDeMusculo } from './musculos';
import { type PosturaPlana, aplanar, posarBase } from './postura';
import { type Estado, evaluar, lineaDeTiempo, posturaEn, posturaPorNombre } from './resolver';

export interface Comprobacion {
  id: string;
  grupo: 'fisica' | 'tecnica';
  titulo: string;
  ok: boolean;
  /** Qué se midió, en palabras y con el peor valor encontrado. */
  detalle: string;
}

const CUADROS_POR_SEGUNDO = 60;
const RITMOS: readonly Ritmo[] = ['CON', 'EXC', 'ISO'];

const CONTACTO_MAX_M = 0.01;
const CORREA_MAX_M = 0.01;
const PISO_MIN_M = -0.005;
/** Ninguna articulación se mueve más rápido que esto: más sería un tirón o un salto. */
const VELOCIDAD_MAX_M_S = 3;
const SIMETRIA_MAX_M = 0.01;
const MUNECA_MAX_GRADOS = 15;
/** Cuánto puede meterse un brazo en otra parte del cuerpo antes de contarlo como cruce. */
const CRUCE_MAX_M = 0.012;
/** Los cruces se miran en uno de cada tantos cuadros: recorrer la piel es lo más caro. */
const CRUCES_CADA = 3;
/** Parte de la zona de un músculo que tiene que mirar a la cámara para contarlo como «se ve». */
const MUSCULO_VISIBLE_MIN = 0.25;

/** Límites articulares, en grados, sobre los ángulos escritos en las posturas. */
const RANGOS: Record<string, [number, number]> = {
  'columna.flexion': [-30, 60],
  'cuello.flexion': [-40, 50],
  protraccion: [-25, 25],
  elevacion: [-15, 30],
  pronacion: [-90, 90],
  // Con la mano plana en el piso y el brazo vertical, la muñeca se extiende casi 90°.
  muneca: [-90, 80],
  'cadera.flexion': [-20, 125],
  'cadera.abduccion': [-20, 45],
  rodilla: [0, 150],
  tobillo: [-50, 30],
};
/** Ángulo interior del codo: 180 = estirado. Menos de 25 es doblarlo más de lo que da el brazo. */
const CODO_MIN_GRADOS = 25;

interface Muestra {
  t: number;
  ritmo: Ritmo;
  estado: Estado;
}

function muestrear(esq: Esqueleto, ej: Ejercicio3d, ritmo: Ritmo): Muestra[] {
  const linea = lineaDeTiempo(ej, ritmo);
  const n = Math.round(linea.duracion * CUADROS_POR_SEGUNDO);
  const out: Muestra[] = [];
  // El último cuadro es el mismo instante que el primero: así se mide también el empalme.
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * linea.duracion;
    out.push({ t, ritmo, estado: evaluar(esq, ej, posturaEn(ej, linea, i === n ? 0 : t)) });
  }
  return out;
}

/** Sin «-0.0»: un valor que redondea a cero se escribe cero. */
const limpio = (x: number): string => (Math.abs(x) < 0.05 ? '0' : x.toFixed(1));
const mm = (m: number): string => `${limpio(m * 1000)} mm`;
const gr = (g: number): string => `${limpio(g)}°`;

function articulacion(esq: Esqueleto, fk: Fk, hueso: string, lado: Lado): V3 {
  return fk.pos[esq.i(`${hueso}${sufijoDeLado(lado)}`)];
}

const medio = (a: V3, b: V3): V3 => escalar(sumar(a, b), 0.5);

function centro(esq: Esqueleto, fk: Fk, hueso: string): V3 {
  return medio(articulacion(esq, fk, hueso, 'izq'), articulacion(esq, fk, hueso, 'der'));
}

function valoresArticulares(p: PosturaPlana): [string, number][] {
  const out: [string, number][] = [
    ['columna.flexion', p.columna.flexion + p.columna.enrollar],
    ['cuello.flexion', p.cuello.flexion],
  ];
  for (const lado of LADOS) {
    const L = p[lado];
    out.push(
      ['protraccion', L.protraccion],
      ['elevacion', L.elevacion],
      ['pronacion', L.pronacion],
      ['muneca', L.muneca],
      ['cadera.flexion', L.cadera.flexion],
      ['cadera.abduccion', L.cadera.abduccion],
      ['rodilla', L.rodilla],
      ['tobillo', L.tobillo]
    );
  }
  return out;
}

// ── Física ──────────────────────────────────────────────────────────────────

function fisica(esq: Esqueleto, ej: Ejercicio3d, muestras: Muestra[]): Comprobacion[] {
  const out: Comprobacion[] = [];

  // 1. Rangos articulares.
  {
    const fuera: string[] = [];
    let codoMin = 180;
    for (const { estado } of muestras) {
      for (const [nombre, valor] of valoresArticulares(estado.postura)) {
        const [min, max] = RANGOS[nombre];
        if (valor < min - 1e-6 || valor > max + 1e-6) {
          const texto = `${nombre} ${gr(valor)} (permitido ${min} a ${max})`;
          if (!fuera.includes(texto)) fuera.push(texto);
        }
      }
      for (const lado of LADOS) codoMin = Math.min(codoMin, estado.brazos[lado].anguloCodo);
    }
    if (codoMin < CODO_MIN_GRADOS)
      fuera.push(`codo cerrado a ${gr(codoMin)} (mínimo ${CODO_MIN_GRADOS})`);
    out.push({
      id: 'rangos',
      grupo: 'fisica',
      titulo: 'Ninguna articulación se dobla más de lo que puede',
      ok: fuera.length === 0,
      detalle: fuera.length ? fuera.slice(0, 4).join('; ') : `Codo más cerrado: ${gr(codoMin)}.`,
    });
  }

  // 2. Los apoyos no se mueven.
  for (const c of ej.contactos) {
    if (c.parte !== 'pies') continue;
    let peor = 0;
    let giro = 0;
    const pie = esq.pierna.izq.pie;
    const rotInicial = muestras[0].estado.fk.rot[pie];
    // Cada pie puede estar a un costado del punto de apoyo, pero siempre al mismo costado: si
    // se abre o se cierra a mitad del movimiento, patina de lado.
    const costadoInicial = LADOS.map(
      (lado) => esq.puntoMundo(muestras[0].estado.fk, `${c.punto}${sufijoDeLado(lado)}`)[0]
    );
    for (const { estado } of muestras) {
      LADOS.forEach((lado, i) => {
        const p = esq.puntoMundo(estado.fk, `${c.punto}${sufijoDeLado(lado)}`);
        // De rodillas la rótula se despega cuando el muslo se acuesta (apoya la piel de más
        // arriba): que suba no es patinar, que se hunda sí.
        const alto = c.punto === 'rodilla' ? Math.max(0, c.en[1] - p[1]) : p[1] - c.en[1];
        peor = Math.max(peor, Math.hypot(alto, p[2] - c.en[2]), Math.abs(p[0] - costadoInicial[i]));
      });
      const q = estado.fk.rot[pie];
      const cos = Math.abs(
        q[0] * rotInicial[0] + q[1] * rotInicial[1] + q[2] * rotInicial[2] + q[3] * rotInicial[3]
      );
      giro = Math.max(giro, (2 * Math.acos(Math.min(1, cos))) / GRADOS);
    }
    const plantado = c.tipo === 'plantado';
    const ok = peor <= CONTACTO_MAX_M && (!plantado || giro <= 1);
    out.push({
      id: 'apoyo-pies',
      grupo: 'fisica',
      titulo: plantado
        ? 'Los pies no se mueven ni giran sobre su apoyo'
        : 'El apoyo de los pies no patina',
      ok,
      detalle: plantado
        ? `Se corre como mucho ${mm(peor)} y gira ${gr(giro)}.`
        : `Se corre como mucho ${mm(peor)} (el pie sí gira sobre ese punto: ${gr(giro)}).`,
    });
  }

  // 3. La correa mide siempre lo mismo y la mano está donde está la anilla.
  if (muestras[0].estado.anillas) {
    let peorCorrea = 0;
    let peorMano = 0;
    let sinSolucion = 0;
    for (const { estado } of muestras) {
      if (!estado.inclinacionResuelta) sinSolucion++;
      for (const c of estado.colgados) {
        const palma = esq.puntoMundo(estado.fk, `${estado.puntoDeAgarre}${sufijoDeLado(c.lado)}`);
        peorCorrea = Math.max(
          peorCorrea,
          Math.abs(distancia(palma, c.anclaje) - (estado.anillas?.largo ?? 0))
        );
        peorMano = Math.max(
          peorMano,
          distancia(palma, c.agarre),
          estado.brazos[c.lado].faltaAlcance,
          c.desvio
        );
      }
    }
    out.push({
      id: 'correa',
      grupo: 'fisica',
      titulo: 'Las correas no se estiran ni se aflojan',
      ok: peorCorrea <= CORREA_MAX_M && peorMano <= CORREA_MAX_M && sinSolucion === 0,
      detalle:
        sinSolucion > 0
          ? `En ${sinSolucion} instantes no hay forma de colgar con esa postura.`
          : `El largo cambia como mucho ${mm(peorCorrea)}; la mano se separa de la anilla ${mm(peorMano)}.`,
    });
  }

  // 3b. Las manos apoyadas en algo fijo (barra, paralelas, piso) no se mueven de ahí.
  const fijas = muestras[0].estado.manosFijas;
  if (fijas) {
    let peor = 0;
    let sinSolucion = 0;
    for (const { estado } of muestras) {
      if (!estado.inclinacionResuelta) sinSolucion++;
      for (const lado of LADOS) {
        if (!estado.postura[lado].manoEn) continue;
        const palma = esq.puntoMundo(estado.fk, `${estado.puntoDeAgarre}${sufijoDeLado(lado)}`);
        peor = Math.max(
          peor,
          distancia(palma, fijas[lado === 'izq' ? 0 : 1]),
          estado.brazos[lado].faltaAlcance
        );
      }
    }
    out.push({
      id: 'manos-fijas',
      grupo: 'fisica',
      titulo: 'Las manos no se mueven de su apoyo',
      ok: peor <= CONTACTO_MAX_M && sinSolucion === 0,
      detalle:
        sinSolucion > 0
          ? `En ${sinSolucion} instantes las manos no llegan a su apoyo con esa postura.`
          : `Se separan como mucho ${mm(peor)}.`,
    });
  }

  // 4. Nada atraviesa el piso.
  {
    let masBajo = Infinity;
    let cual = '';
    for (const { estado } of muestras) {
      estado.fk.pos.forEach((p, i) => {
        if (p[1] < masBajo) {
          masBajo = p[1];
          cual = esq.nombres[i];
        }
      });
      for (const nombre of esq.puntos.keys()) {
        const y = esq.puntoMundo(estado.fk, nombre)[1];
        if (y < masBajo) {
          masBajo = y;
          cual = nombre;
        }
      }
    }
    out.push({
      id: 'piso',
      grupo: 'fisica',
      titulo: 'Nada atraviesa el piso',
      ok: masBajo >= PISO_MIN_M,
      detalle: `Lo más bajo es «${cual}», a ${mm(masBajo)} del piso.`,
    });
  }

  // 5. Movimiento continuo, también al volver a empezar.
  {
    let peor = 0;
    let donde = '';
    const dt = 1 / CUADROS_POR_SEGUNDO;
    for (let k = 1; k < muestras.length; k++) {
      const a = muestras[k - 1];
      const b = muestras[k];
      if (a.ritmo !== b.ritmo) continue;
      for (let i = 0; i < esq.n; i++) {
        const v = distancia(a.estado.fk.pos[i], b.estado.fk.pos[i]) / dt;
        if (v > peor) {
          peor = v;
          donde = `${esq.nombres[i]} a los ${b.t.toFixed(2)} s (${b.ritmo})`;
        }
      }
    }
    out.push({
      id: 'continuidad',
      grupo: 'fisica',
      titulo: 'El movimiento no tiene saltos, ni al volver a empezar',
      ok: peor <= VELOCIDAD_MAX_M_S,
      detalle: `Lo más rápido: ${peor.toFixed(2)} m/s en ${donde}.`,
    });
  }

  return out;
}

// ── Técnica ─────────────────────────────────────────────────────────────────

function tecnica(esq: Esqueleto, ej: Ejercicio3d, muestras: Muestra[]): Comprobacion[] {
  const out: Comprobacion[] = [];
  const t = ej.tecnica;
  const enPostura = (nombre: string): Estado => evaluar(esq, ej, posturaPorNombre(ej, nombre));

  if (t.cuerpoRecto) {
    // Se mide contra el cuerpo parado derecho: las articulaciones de una persona bien parada
    // no caen sobre una recta perfecta, y esa curva natural no es un error de técnica.
    const quiebres = (fk: Fk): [number, number] => {
      const hombro = medio(
        esq.puntoEnHueso(fk, esq.torax, esq.brazo.izq.hombroReposo),
        esq.puntoEnHueso(fk, esq.torax, esq.brazo.der.hombroReposo)
      );
      const cadera = centro(esq, fk, 'upperleg01');
      const rodilla = centro(esq, fk, 'lowerleg01');
      const tobillo = centro(esq, fk, 'foot');
      const adelante = qRotar(fk.rot[esq.raiz], [0, 0, 1]);
      const conSigno = (a: V3, b: V3): number =>
        (anguloEntre(a, b) / GRADOS) * Math.sign(punto(cruz(a, b), cruz(a, adelante)) || 1);
      return [
        conSigno(restar(cadera, hombro), restar(rodilla, cadera)),
        conSigno(restar(rodilla, cadera), restar(tobillo, rodilla)),
      ];
    };
    const parado = quiebres(posarBase(esq, aplanar({ inclinacion: 0 }), 0, 0, null).fk);
    let peor = 0;
    for (const { estado } of muestras) {
      const q = quiebres(estado.fk);
      peor = Math.max(peor, Math.abs(q[0] - parado[0]));
      if (t.cuerpoRecto.hasta === 'tobillo') peor = Math.max(peor, Math.abs(q[1] - parado[1]));
    }
    out.push({
      id: 'cuerpo-recto',
      grupo: 'tecnica',
      titulo:
        t.cuerpoRecto.hasta === 'tobillo'
          ? 'Hombro, cadera, rodilla y tobillo en línea'
          : 'Hombro, cadera y rodilla en línea',
      ok: peor <= t.cuerpoRecto.toleranciaGrados,
      detalle: `Se quiebra como mucho ${gr(peor)} respecto del cuerpo parado derecho (tolerancia ${t.cuerpoRecto.toleranciaGrados}°).`,
    });
  }

  if (t.escapulasActivas) {
    let min = Infinity;
    let max = -Infinity;
    let sube = -Infinity;
    for (const { estado } of muestras) {
      for (const lado of LADOS) {
        min = Math.min(min, estado.postura[lado].protraccion);
        max = Math.max(max, estado.postura[lado].protraccion);
        sube = Math.max(sube, estado.postura[lado].elevacion);
      }
    }
    out.push({
      id: 'escapulas',
      grupo: 'tecnica',
      titulo: 'Las escápulas se abren y se juntan, sin subir los hombros',
      ok: max - min >= 15 && sube <= 10,
      detalle: `Recorren ${gr(max - min)}; los hombros suben como mucho ${gr(sube)}.`,
    });
  }

  if (t.recorrido) {
    const estirado = enPostura(t.recorrido.estirado);
    const cerca = enPostura(t.recorrido.cerca);
    const codo = Math.min(...LADOS.map((l) => estirado.brazos[l].anguloCodo));
    const mano = Math.max(
      ...LADOS.map((l) => distancia(cerca.brazos[l].agarre, cerca.brazos[l].hombro))
    );
    out.push({
      id: 'recorrido',
      grupo: 'tecnica',
      titulo: 'Recorrido completo: brazo estirado abajo y mano cerca del cuerpo arriba',
      ok: codo >= t.recorrido.codoMinimo && mano <= t.recorrido.manoAlTroncoMax,
      detalle: `Codo a ${gr(codo)} en «${t.recorrido.estirado}» (mínimo ${t.recorrido.codoMinimo}°); mano a ${mm(mano)} del hombro en «${t.recorrido.cerca}» (máximo ${mm(t.recorrido.manoAlTroncoMax)}).`,
    });
  }

  if (t.simetrico) {
    let peor = 0;
    const espejo = (p: V3): V3 => [-p[0], p[1], p[2]];
    for (const { estado } of muestras) {
      for (const hueso of ['lowerarm01', 'wrist', 'lowerleg01', 'foot']) {
        const izq = articulacion(esq, estado.fk, hueso, 'izq');
        const der = articulacion(esq, estado.fk, hueso, 'der');
        peor = Math.max(peor, distancia(izq, espejo(der)));
      }
    }
    out.push({
      id: 'simetria',
      grupo: 'tecnica',
      titulo: 'Los dos lados hacen lo mismo',
      ok: peor <= SIMETRIA_MAX_M,
      detalle: `La mayor diferencia entre un lado y el otro es ${mm(peor)}.`,
    });
  }

  // Colgado de anillas la muñeca va derecha. Apoyado en el piso o en una barra se dobla, y está bien.
  if (muestras[0].estado.anillas) {
    let peor = 0;
    for (const { estado } of muestras) {
      for (const lado of LADOS) peor = Math.max(peor, Math.abs(estado.postura[lado].muneca));
    }
    out.push({
      id: 'muneca',
      grupo: 'tecnica',
      titulo: 'La muñeca queda en línea con el antebrazo',
      ok: peor <= MUNECA_MAX_GRADOS,
      detalle: `Se dobla como mucho ${gr(peor)}.`,
    });
  }

  if (t.brazoEnLineaConCorrea) {
    const estado = enPostura(t.brazoEnLineaConCorrea.postura);
    let peor = 0;
    for (const c of estado.colgados) {
      const brazo = restar(c.agarre, estado.brazos[c.lado].hombro);
      peor = Math.max(peor, anguloEntre(brazo, restar(c.anclaje, c.agarre)) / GRADOS);
    }
    out.push({
      id: 'brazo-correa',
      grupo: 'tecnica',
      titulo: 'Con el brazo estirado, brazo y correa quedan en una misma línea',
      ok: peor <= t.brazoEnLineaConCorrea.toleranciaGrados,
      detalle: `Se desvían ${gr(peor)} en «${t.brazoEnLineaConCorrea.postura}» (tolerancia ${t.brazoEnLineaConCorrea.toleranciaGrados}°).`,
    });
  }

  return out;
}

// ── Músculos a la vista ─────────────────────────────────────────────────────

/**
 * Para cada músculo motor: qué parte de su zona mira hacia la vista de músculos en el mejor
 * instante del movimiento. No tiene en cuenta si otra parte del cuerpo lo tapa.
 */
function musculosALaVista(
  esq: Esqueleto,
  cuerpo: Cuerpo,
  ej: Ejercicio3d,
  muestras: Muestra[]
): Comprobacion {
  const camara = new CamaraOrbital();
  camara.fijar(ej.camaraMusculos ?? ej.camara);
  const ojo = camara.ojo();
  const motores = ej.musculos.filter((x) => x.rol === 'motor' && GRUPO_DE_ROL[x.rol]);
  const mIdx = cuerpo.musculoIdx;
  const mPeso = cuerpo.musculoPeso;
  if (!mIdx || !mPeso) {
    return {
      id: 'musculos-visibles',
      grupo: 'tecnica',
      titulo: 'Los músculos que hacen la fuerza quedan a la vista al tocar «Ver músculos»',
      ok: false,
      detalle: 'El cuerpo no tiene los músculos pintados.',
    };
  }

  const zonas = motores.map((x) => {
    const indices = new Set(indicesDeMusculo(cuerpo, x.m, x.lado));
    const vertices: number[] = [];
    for (let v = 0; v < cuerpo.json.vertices; v++) {
      for (let k = 0; k < 4; k++) {
        if (indices.has(mIdx[v * 4 + k]) && mPeso[v * 4 + k] > 127) {
          vertices.push(v);
          break;
        }
      }
    }
    return { m: x.m, vertices, mejor: 0 };
  });

  const matrices = new Float32Array(esq.n * 16);
  const paso = Math.max(1, Math.floor(muestras.length / 40));
  for (let k = 0; k < muestras.length; k += paso) {
    esq.matricesDePiel(muestras[k].estado.fk, matrices);
    for (const zona of zonas) {
      let alFrente = 0;
      for (const v of zona.vertices) {
        const { pos, normal } = pielDeVertice(cuerpo, matrices, v);
        if (punto(normal, normalizar(restar(ojo, pos))) > 0.15) alFrente++;
      }
      if (zona.vertices.length > 0)
        zona.mejor = Math.max(zona.mejor, alFrente / zona.vertices.length);
    }
  }

  const sinZona = zonas
    .filter((z) => z.vertices.length === 0)
    .map((z) => NOMBRE_DE_MUSCULO[z.m] ?? z.m);
  const pintados = zonas.filter((z) => z.vertices.length > 0);
  const ocultos = pintados.filter((z) => z.mejor < MUSCULO_VISIBLE_MIN);
  const texto = pintados
    .map((z) => `${NOMBRE_DE_MUSCULO[z.m] ?? z.m} ${Math.round(z.mejor * 100)} %`)
    .join(', ');
  return {
    id: 'musculos-visibles',
    grupo: 'tecnica',
    titulo: 'Los músculos que hacen la fuerza quedan a la vista al tocar «Ver músculos»',
    ok: ocultos.length === 0 && pintados.length > 0,
    detalle: `Parte de cada zona que mira a la cámara en su mejor momento: ${texto}.${sinZona.length ? ` Sin zona en la piel: ${sinZona.join(', ')}.` : ''}`,
  };
}

/** Posición y normal de un vértice de la piel ya movido por los huesos (lo mismo que hace la placa gráfica). */
function pielDeVertice(cuerpo: Cuerpo, matrices: Float32Array, v: number): { pos: V3; normal: V3 } {
  const p: V3 = [cuerpo.posicion[v * 3], cuerpo.posicion[v * 3 + 1], cuerpo.posicion[v * 3 + 2]];
  const n: V3 = [cuerpo.normal[v * 3], cuerpo.normal[v * 3 + 1], cuerpo.normal[v * 3 + 2]];
  const pos: V3 = [0, 0, 0];
  const normal: V3 = [0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const w = cuerpo.huesoPeso[v * 4 + k] / 255;
    if (w === 0) continue;
    const o = cuerpo.huesoIdx[v * 4 + k] * 16;
    for (let f = 0; f < 3; f++) {
      pos[f] +=
        w *
        (matrices[o + f] * p[0] +
          matrices[o + 4 + f] * p[1] +
          matrices[o + 8 + f] * p[2] +
          matrices[o + 12 + f]);
      normal[f] +=
        w * (matrices[o + f] * n[0] + matrices[o + 4 + f] * n[1] + matrices[o + 8 + f] * n[2]);
    }
  }
  return { pos, normal: normalizar(normal) };
}

// ── Entrada ─────────────────────────────────────────────────────────────────

/** Corre todas las comprobaciones de un ejercicio, en sus tres ritmos. */
const NOMBRE_DE_TRAMO: Record<Cruce['tramo'], string> = {
  brazo: 'El brazo',
  antebrazo: 'El antebrazo',
  mano: 'La mano',
};
const NOMBRE_DE_LADO: Record<Lado, string> = { izq: 'izquierdo', der: 'derecho' };

/** Ningún brazo atraviesa las piernas, el tronco ni la cabeza en ningún momento del movimiento. */
function sinCruces(esq: Esqueleto, muestras: Muestra[]): Comprobacion {
  const detector = new DetectorDeCruces(esq);
  let peor: Cruce | null = null;
  let cuando = 0;
  let ritmo: Ritmo = 'CON';
  muestras.forEach((muestra, i) => {
    if (i % CRUCES_CADA !== 0) return;
    const cruce = detector.medir(muestra.estado.fk);
    if (!peor || cruce.profundidad > peor.profundidad) {
      peor = cruce;
      cuando = muestra.t;
      ritmo = muestra.ritmo;
    }
  });
  const hallado = peor as Cruce | null;
  const profundidad = hallado?.profundidad ?? 0;
  const ok = profundidad <= CRUCE_MAX_M;
  let detalle = 'Los brazos pasan libres todo el recorrido.';
  if (hallado && profundidad > 0) {
    const quien =
      hallado.tramo === 'mano'
        ? `La mano ${NOMBRE_DE_LADO[hallado.lado].replace(/o$/, 'a')}`
        : `${NOMBRE_DE_TRAMO[hallado.tramo]} ${NOMBRE_DE_LADO[hallado.lado]}`;
    const contra = hallado.contra === 'tronco' ? 'el tronco' : `la ${hallado.contra}`;
    detalle = ok
      ? `Lo más cerca: ${quien.toLowerCase()} roza ${contra} (${mm(profundidad)}).`
      : `${quien} se mete ${mm(profundidad)} en ${contra} a los ${cuando.toFixed(1)} s (ritmo ${ritmo}).`;
  }
  return {
    id: 'cruces',
    grupo: 'fisica',
    titulo: 'Los brazos no atraviesan el cuerpo',
    ok,
    detalle,
  };
}

export function comprobar(
  esq: Esqueleto,
  cuerpo: Cuerpo,
  ejercicioDelCatalogo: Ejercicio3d
): Comprobacion[] {
  // Se revisa lo mismo que se muestra: el ejercicio llevado a la medida de este cuerpo.
  const ej = ejercicioParaCuerpo(ejercicioDelCatalogo, cuerpo.json);
  esq.usarPiel(cuerpo);
  const muestras = RITMOS.flatMap((ritmo) => muestrear(esq, ej, ritmo));
  return [
    ...fisica(esq, ej, muestras),
    sinCruces(esq, muestras),
    ...tecnica(esq, ej, muestras),
    musculosALaVista(esq, cuerpo, ej, muestras),
  ];
}
