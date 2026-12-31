/**
 * De una postura escrita (ángulos y objetivos de mano) a la rotación de cada hueso.
 *
 * Signos, con el cuerpo en reposo mirando a +Z e izquierda en +X:
 * - Flexión de columna, cadera y hombro: hacia adelante. Rodilla: la pierna va hacia atrás.
 * - Abducción: se aleja de la línea media. Escápula: protracción adelante, elevación arriba.
 * - Pronación: 0 = palmas enfrentadas, 90 = palmas hacia los pies (con el brazo al frente).
 */

import type { ManoEn, PorLado, Postura, PuntoDePie } from '../tipos';
import {
  type Esqueleto,
  type Fk,
  type Lado,
  LADOS,
  type Pose,
  anguloInterior,
  signoDeLado,
  sufijoDeLado,
} from './esqueleto';
import {
  acotar,
  cruz,
  distancia,
  escalar,
  GRADOS,
  largo,
  mezclar,
  mezclarV3,
  normalizar,
  perpendicularA,
  punto,
  type Q,
  Q_IDENTIDAD,
  qDesdeHasta,
  qEjeAngulo,
  qEntreMarcos,
  qInv,
  qMezclar,
  qMul,
  qRotar,
  restar,
  separarTorsion,
  sumar,
  type V3,
} from './mate';

interface Giro3 {
  flexion: number;
  abduccion: number;
  rotacion: number;
}

interface Tronco3 {
  flexion: number;
  inclinacionLateral: number;
  rotacion: number;
  /** Flexión solo de la parte alta (ver `REPARTO_AL_ENROLLAR`). */
  enrollar: number;
}

/**
 * Cuánto de la flexión de «enrollar» toma cada hueso de la columna, de la cintura al pecho. La
 * zona lumbar casi no se mueve: lo que se curva es el dorso.
 */
const REPARTO_AL_ENROLLAR = [0, 0.08, 0.24, 0.34, 0.34];

export interface LadoPlano {
  protraccion: number;
  elevacion: number;
  manoEn: ManoEn | null;
  hombro: Giro3;
  codo: number;
  pronacion: number;
  muneca: number;
  mano: number;
  cadera: Giro3;
  rodilla: number;
  tobillo: number;
  dedosPie: number;
}

/** Postura con todos los campos presentes y los dos lados explícitos: lista para mezclar. */
export interface PosturaPlana {
  /** `null` = la resuelve el motor: correas tensas, o manos a la altura de su apoyo. */
  inclinacion: number | null;
  inclinacionEntre: [number, number];
  columna: Tronco3;
  cuello: Tronco3;
  pieCabeceo: number;
  izq: LadoPlano;
  der: LadoPlano;
}

function deLado<T>(v: PorLado<T> | undefined, lado: Lado): T | undefined {
  if (v === undefined) return undefined;
  if (typeof v === 'object' && v !== null && 'izq' in v && 'der' in v) {
    return (v as { izq: T; der: T })[lado];
  }
  return v as T;
}

export function aplanar(p: Postura): PosturaPlana {
  const lado = (l: Lado): LadoPlano => {
    const esc = deLado(p.escapulas, l);
    const hombro = deLado(p.hombros, l);
    const cadera = deLado(p.caderas, l);
    const manoEn = deLado(p.manosEn, l);
    return {
      protraccion: esc?.protraccion ?? 0,
      elevacion: esc?.elevacion ?? 0,
      manoEn: manoEn ? { ...manoEn, codo: [manoEn.codo[0], manoEn.codo[1], manoEn.codo[2]] } : null,
      hombro: {
        flexion: hombro?.flexion ?? 0,
        abduccion: hombro?.abduccion ?? 0,
        rotacion: hombro?.rotacion ?? 0,
      },
      codo: deLado(p.codos, l)?.flexion ?? 0,
      pronacion: deLado(p.pronacion, l) ?? 0,
      muneca: deLado(p.munecas, l) ?? 0,
      mano: deLado(p.manos, l) ?? 0,
      cadera: {
        flexion: cadera?.flexion ?? 0,
        abduccion: cadera?.abduccion ?? 0,
        rotacion: cadera?.rotacion ?? 0,
      },
      rodilla: deLado(p.rodillas, l) ?? 0,
      tobillo: deLado(p.tobillos, l) ?? 0,
      dedosPie: deLado(p.dedosPie, l) ?? 0,
    };
  };
  const tronco = (t: Partial<Tronco3> | undefined): Tronco3 => ({
    flexion: t?.flexion ?? 0,
    inclinacionLateral: t?.inclinacionLateral ?? 0,
    rotacion: t?.rotacion ?? 0,
    enrollar: t?.enrollar ?? 0,
  });
  return {
    inclinacion: typeof p.inclinacion === 'number' ? p.inclinacion : null,
    inclinacionEntre: p.inclinacionEntre ?? [0, 90],
    columna: tronco(p.columna),
    cuello: tronco(p.cuello),
    pieCabeceo: p.pieCabeceo ?? 0,
    izq: lado('izq'),
    der: lado('der'),
  };
}

export function mezclarPosturas(a: PosturaPlana, b: PosturaPlana, k: number): PosturaPlana {
  const giro = (x: Giro3, y: Giro3): Giro3 => ({
    flexion: mezclar(x.flexion, y.flexion, k),
    abduccion: mezclar(x.abduccion, y.abduccion, k),
    rotacion: mezclar(x.rotacion, y.rotacion, k),
  });
  const tronco = (x: Tronco3, y: Tronco3): Tronco3 => ({
    flexion: mezclar(x.flexion, y.flexion, k),
    inclinacionLateral: mezclar(x.inclinacionLateral, y.inclinacionLateral, k),
    rotacion: mezclar(x.rotacion, y.rotacion, k),
    enrollar: mezclar(x.enrollar, y.enrollar, k),
  });
  const mano = (x: ManoEn | null, y: ManoEn | null): ManoEn | null => {
    if (!x || !y) return k < 0.5 ? x : y;
    // La mano viaja en arco y no por la cuerda: en línea recta entre dos posturas de brazo
    // estirado, a mitad de camino queda más cerca del hombro y el codo se dobla solo. Se mezcla
    // la dirección por un lado y la distancia al hombro por otro.
    const recta: V3 = mezclarV3(
      [x.afuera, x.arriba, x.adelante],
      [y.afuera, y.arriba, y.adelante],
      k
    );
    const alcance = mezclar(
      Math.hypot(x.afuera, x.arriba, x.adelante),
      Math.hypot(y.afuera, y.arriba, y.adelante),
      k
    );
    const tramo = largo(recta);
    const [afuera, arriba, adelante] = tramo > 1e-6 ? escalar(recta, alcance / tramo) : recta;
    return { adelante, arriba, afuera, codo: mezclarV3(x.codo, y.codo, k) };
  };
  const lado = (x: LadoPlano, y: LadoPlano): LadoPlano => ({
    protraccion: mezclar(x.protraccion, y.protraccion, k),
    elevacion: mezclar(x.elevacion, y.elevacion, k),
    manoEn: mano(x.manoEn, y.manoEn),
    hombro: giro(x.hombro, y.hombro),
    codo: mezclar(x.codo, y.codo, k),
    pronacion: mezclar(x.pronacion, y.pronacion, k),
    muneca: mezclar(x.muneca, y.muneca, k),
    mano: mezclar(x.mano, y.mano, k),
    cadera: giro(x.cadera, y.cadera),
    rodilla: mezclar(x.rodilla, y.rodilla, k),
    tobillo: mezclar(x.tobillo, y.tobillo, k),
    dedosPie: mezclar(x.dedosPie, y.dedosPie, k),
  });
  return {
    inclinacion:
      a.inclinacion === null || b.inclinacion === null
        ? null
        : mezclar(a.inclinacion, b.inclinacion, k),
    inclinacionEntre: [
      mezclar(a.inclinacionEntre[0], b.inclinacionEntre[0], k),
      mezclar(a.inclinacionEntre[1], b.inclinacionEntre[1], k),
    ],
    columna: tronco(a.columna, b.columna),
    cuello: tronco(a.cuello, b.cuello),
    pieCabeceo: mezclar(a.pieCabeceo, b.pieCabeceo, k),
    izq: lado(a.izq, b.izq),
    der: lado(a.der, b.der),
  };
}

// ── Rotaciones ──────────────────────────────────────────────────────────────

const rx = (grados: number): Q => qEjeAngulo([1, 0, 0], grados * GRADOS);
const ry = (grados: number): Q => qEjeAngulo([0, 1, 0], grados * GRADOS);
const rz = (grados: number): Q => qEjeAngulo([0, 0, 1], grados * GRADOS);

/** Cuánto se abre el pulgar de una mano plana apoyada (negativo = se aleja de la palma). */
const PULGAR_APOYADO = -0.9;
/**
 * Mano que envuelve un caño (barra o anilla). Los dedos: cuánto dobla cada falange para ir
 * apoyada sobre el caño, en grados. El pulgar: hacia dónde apunta cada falange, como
 * [hacia el meñique, hacia la punta de los dedos, hacia donde mira la palma].
 */
const DEDOS_EN_CANO = [32, 60, 60];
const PULGAR_EN_CANO: readonly V3[] = [
  [0.2, 0.3, 0.93],
  [0.45, 0.8, 0.4],
  [0.5, 0.85, -0.15],
];

export interface ApoyoDePies {
  tipo: 'pivote' | 'plantado';
  punto: PuntoDePie;
  en: V3;
  /** Distancia entre los dos pies. Si está, las caderas se abren lo necesario para cumplirla. */
  separacion?: number;
}

/** Cuánto se aplasta la carne del muslo contra el piso (metros): hasta ahí la piel puede hundirse. */
const CARNE_QUE_SE_APLASTA = 0.012;

/** Vueltas para clavar los pies a su separación: con dos ya queda a décimas de milímetro. */
const PASADAS_DE_SEPARACION = 4;

/**
 * Arma tronco, escápulas y piernas con la inclinación dada, y ubica el cuerpo para que el
 * apoyo de los pies quede exactamente donde dice el ejercicio. Los brazos quedan sin posar.
 */
export function posarBase(
  esq: Esqueleto,
  p: PosturaPlana,
  inclinacion: number,
  mirando: number,
  apoyo: ApoyoDePies | null
): { pose: Pose; fk: Fk } {
  const rot: Q[] = Array.from({ length: esq.n }, () => Q_IDENTIDAD);
  rot[esq.raiz] = qMul(ry(mirando), rx(-inclinacion));

  const repartir = (huesos: number[], t: Tronco3): void => {
    const n = huesos.length;
    const lado = qMul(ry(t.rotacion / n), rz(-t.inclinacionLateral / n));
    huesos.forEach((h, i) => {
      const enrollado = t.enrollar * (REPARTO_AL_ENROLLAR[i] ?? 0);
      rot[h] = qMul(lado, rx(t.flexion / n + enrollado));
    });
  };
  repartir(esq.columna, p.columna);
  repartir(esq.cuello, p.cuello);

  for (const lado of LADOS) {
    const s = signoDeLado(lado);
    const L = p[lado];
    const brazo = esq.brazo[lado];
    rot[brazo.clavicula] = qMul(ry(-s * L.protraccion), rz(s * L.elevacion));
  }

  const pose: Pose = { rot, raiz: [0, 0, 0] };

  /** Arma las piernas con una apertura de cadera extra por lado (en grados) y devuelve la cadena. */
  const posarPiernas = (extra: Record<Lado, number>): Fk => {
    for (const lado of LADOS) {
      const s = signoDeLado(lado);
      const L = p[lado];
      const pierna = esq.pierna[lado];
      const neutro = pierna.neutro;
      const cadera = qMul(
        qMul(rz(s * (L.cadera.abduccion + extra[lado])), rx(-L.cadera.flexion)),
        ry(-s * L.cadera.rotacion)
      );
      rot[pierna.muslo1] = qMul(cadera, neutro);
      rot[pierna.pierna1] = qMul(qMul(qInv(neutro), rx(L.rodilla)), neutro);
      rot[pierna.pie] = qMul(qInv(neutro), rx(-L.tobillo));
      rot[pierna.dedos] = rx(-L.dedosPie);
    }
    let cadena = esq.fk(pose);
    if (apoyo?.tipo === 'plantado') {
      // El pie no gira: su orientación en el mundo queda fija y el tobillo absorbe la diferencia.
      const fijo = qMul(ry(mirando), rx(-p.pieCabeceo));
      for (const lado of LADOS) {
        const pierna = esq.pierna[lado];
        rot[pierna.pie] = qMul(qInv(cadena.rot[pierna.pierna2]), fijo);
      }
      cadena = esq.fk(pose);
    }
    return cadena;
  };

  const extra: Record<Lado, number> = { izq: 0, der: 0 };
  let fk = posarPiernas(extra);

  if (apoyo?.separacion !== undefined) {
    // Cada pie va a media separación del centro de la pelvis, medido hacia su costado. Se busca
    // la apertura de cadera que lo deja ahí: el efecto de abrir la cadera cambia con la flexión,
    // así que se mide con un grado de prueba y se corrige.
    const costado = qRotar(ry(mirando), [1, 0, 0]);
    const aUnLado = (cadena: Fk, lado: Lado): number =>
      signoDeLado(lado) *
      punto(
        restar(esq.puntoMundo(cadena, `${apoyo.punto}${sufijoDeLado(lado)}`), cadena.pos[esq.raiz]),
        costado
      );
    for (let i = 0; i < PASADAS_DE_SEPARACION; i++) {
      const error = {
        izq: apoyo.separacion / 2 - aUnLado(fk, 'izq'),
        der: apoyo.separacion / 2 - aUnLado(fk, 'der'),
      };
      if (Math.abs(error.izq) < 0.0002 && Math.abs(error.der) < 0.0002) break;
      const prueba = posarPiernas({ izq: extra.izq + 1, der: extra.der + 1 });
      for (const lado of LADOS) {
        const porGrado = aUnLado(prueba, lado) - aUnLado(fk, lado);
        if (Math.abs(porGrado) > 1e-5) extra[lado] += error[lado] / porGrado;
      }
      fk = posarPiernas(extra);
    }
  }

  if (apoyo) {
    const a = esq.puntoMundo(fk, `${apoyo.punto}${sufijoDeLado('izq')}`);
    const b = esq.puntoMundo(fk, `${apoyo.punto}${sufijoDeLado('der')}`);
    const medio = escalar(sumar(a, b), 0.5);
    pose.raiz = restar(apoyo.en, medio);
    if (apoyo.punto === 'rodilla') {
      // De rodillas, cuando el muslo se acuesta lo que toca el piso ya no es la rótula sino la
      // piel de más arriba: el cuerpo sube lo justo para que la pierna no se hunda en el apoyo.
      const hundido =
        apoyo.en[1] - (esq.alturaMasBaja(fk, 'piernas') + pose.raiz[1]) - CARNE_QUE_SE_APLASTA;
      if (hundido > 0) pose.raiz = sumar(pose.raiz, [0, hundido, 0]);
    }
  } else {
    pose.raiz = esq.cabeza[esq.raiz];
  }
  // Mover la raíz corre todo el cuerpo igual: no hace falta recalcular la cadena de huesos.
  const corrimiento = pose.raiz;
  fk = { rot: fk.rot, pos: fk.pos.map((x) => sumar(x, corrimiento)) };
  return { pose, fk };
}

/** Punto del mundo donde va el centro del agarre, según lo escrito en la postura. */
export function objetivoDeMano(esq: Esqueleto, fk: Fk, lado: Lado, m: ManoEn): V3 {
  const s = signoDeLado(lado);
  const brazo = esq.brazo[lado];
  const hombroFijo = esq.puntoEnHueso(fk, esq.torax, brazo.hombroReposo);
  return sumar(hombroFijo, qRotar(fk.rot[esq.torax], [s * m.afuera, m.arriba, m.adelante]));
}

/** Orientación de una mano apoyada, en el mundo: hacia dónde mira la palma y hacia dónde apuntan los dedos. */
export interface ManoFija {
  palma: V3;
  dedos: V3;
  /** La mano cierra alrededor de un caño (una barra): lo que queda en el apoyo es el caño, no la palma. */
  agarra?: boolean;
}

export interface InfoBrazo {
  hombro: V3;
  codo: V3;
  muneca: V3;
  /** Centro del agarre al que llegó la mano. */
  agarre: V3;
  /** Ángulo interior del codo en grados (180 = estirado). */
  anguloCodo: number;
  /** Cuánto le faltó al brazo para llegar al objetivo (0 si llegó), en metros. */
  faltaAlcance: number;
  /** Dirección del antebrazo (codo → muñeca). */
  antebrazo: V3;
  /** Eje del agarre: la línea de los nudillos. */
  ejeAgarre: V3;
  /** Hacia dónde mira la palma. */
  palma: V3;
}

/**
 * Posa un brazo. Con `objetivo`, resuelve hombro y codo para que el agarre llegue a ese punto
 * (cinemática inversa de dos huesos; el codo apunta hacia donde dice la postura). Sin objetivo,
 * usa los ángulos de hombro y codo. `fk` tiene que ser la del tronco ya posado.
 */
export function posarBrazo(
  esq: Esqueleto,
  pose: Pose,
  fk: Fk,
  lado: Lado,
  L: LadoPlano,
  objetivo: V3 | null,
  manoFija: ManoFija | null = null,
  /** Mano libre que agarra un caño (una anilla): el agarre es el centro del caño. */
  agarraTubo = false
): InfoBrazo {
  const s = signoDeLado(lado);
  const b = esq.brazo[lado];
  const desdeMuneca = (manoFija ? manoFija.agarra : agarraTubo)
    ? b.tuboDesdeMuneca
    : b.palmaDesdeMuneca;
  const largoDeMano = agarraTubo ? largo(b.tuboDesdeMuneca) : b.largoPalma;
  const rTorax = fk.rot[esq.torax];
  const rPadre = fk.rot[b.omoplato];
  const hombro = fk.pos[b.brazo1];
  const l1 = b.largoBrazo;
  // Mano apoyada con orientación fija: se sabe dónde queda la muñeca (la palma va sobre el
  // apoyo y la mano no gira), así que el brazo se resuelve hasta la muñeca. Si no, hasta el
  // centro del agarre en línea con el antebrazo.
  const rManoFija = manoFija
    ? qEntreMarcos(
        b.manoDir0,
        b.palma0,
        normalizar(manoFija.dedos),
        normalizar(perpendicularA(manoFija.palma, normalizar(manoFija.dedos)))
      )
    : null;
  const l2 = rManoFija ? b.largoAntebrazo : b.largoAntebrazo + largoDeMano;
  const meta = objetivo && rManoFija ? restar(objetivo, qRotar(rManoFija, desdeMuneca)) : objetivo;

  let u: V3;
  let f: V3;
  let h: V3;
  let codo: V3;
  let agarre: V3;
  let faltaAlcance = 0;

  if (meta && L.manoEn) {
    const a = restar(meta, hombro);
    const d = largo(a);
    const dAlcanzable = acotar(d, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9999);
    faltaAlcance = Math.abs(d - dAlcanzable);
    const eje = normalizar(a, [0, -1, 0]);
    const polo = qRotar(rTorax, [s * L.manoEn.codo[2], L.manoEn.codo[1], L.manoEn.codo[0]]);
    const haciaCodo = normalizar(
      perpendicularA(polo, eje),
      normalizar(perpendicularA([0, -1, 0], eje))
    );
    const cosA = acotar(
      (l1 * l1 + dAlcanzable * dAlcanzable - l2 * l2) / (2 * l1 * dAlcanzable),
      -1,
      1
    );
    const sinA = Math.sqrt(1 - cosA * cosA);
    codo = sumar(hombro, sumar(escalar(eje, l1 * cosA), escalar(haciaCodo, l1 * sinA)));
    const fin = sumar(hombro, escalar(eje, dAlcanzable));
    agarre = rManoFija ? sumar(fin, qRotar(rManoFija, desdeMuneca)) : fin;
    u = normalizar(restar(codo, hombro));
    f = normalizar(restar(fin, codo));
    const bisagra = cruz(u, f);
    h = largo(bisagra) > 1e-4 ? normalizar(bisagra) : normalizar(cruz(haciaCodo, eje));
  } else {
    const giro = qMul(rz(s * L.hombro.abduccion), rx(-L.hombro.flexion));
    u = qRotar(rTorax, qRotar(giro, [0, -1, 0]));
    h = qRotar(rTorax, qRotar(qMul(giro, ry(s * L.hombro.rotacion)), [-1, 0, 0]));
    f = qRotar(qEjeAngulo(h, L.codo * GRADOS), u);
    codo = sumar(hombro, escalar(u, l1));
    agarre = sumar(codo, escalar(f, l2));
  }

  // Brazo: el balanceo va al hueso del hombro y la torsión al segundo tramo, así la piel del
  // hombro no se estrangula cuando el brazo gira sobre sí mismo.
  const rBrazo = qEntreMarcos(b.u0, b.h0, u, h);
  const local = qMul(qInv(rPadre), rBrazo);
  const { balanceo, torsion } = separarTorsion(local, b.u0);
  pose.rot[b.brazo1] = balanceo;
  pose.rot[b.brazo2] = torsion;

  const rAnte = qEntreMarcos(b.f0, b.h0, f, h);
  pose.rot[b.ante1] = qMul(qInv(rBrazo), rAnte);

  // Mano: palma neutra = mirando a la línea media; la pronación la gira sobre el antebrazo.
  const medial = qRotar(rTorax, [-s, 0, 0]);
  const palmaNeutra = normalizar(perpendicularA(medial, f), qRotar(rTorax, [0, 0, 1]));
  let palma = qRotar(qEjeAngulo(f, s * L.pronacion * GRADOS), palmaNeutra);
  let manoDir = f;
  if (manoFija) {
    // Mano apoyada: su orientación la fija el apoyo y la muñeca absorbe lo que haga el antebrazo.
    manoDir = normalizar(manoFija.dedos);
    palma = normalizar(perpendicularA(manoFija.palma, manoDir));
  } else if (Math.abs(L.muneca) > 1e-6) {
    const flex = qEjeAngulo(cruz(f, palma), L.muneca * GRADOS);
    manoDir = qRotar(flex, f);
    palma = qRotar(flex, palma);
  }
  let rMano = qEntreMarcos(b.manoDir0, b.palma0, manoDir, palma);
  if (agarraTubo && !manoFija) {
    // El caño queda delante de la palma, fuera de la línea del antebrazo. La muñeca cede lo
    // justo para que el caño quede en esa línea: por ahí pasa la fuerza cuando se tira de él.
    const ceder = qDesdeHasta(qRotar(rMano, b.tuboDesdeMuneca), f);
    rMano = qMul(ceder, rMano);
    manoDir = qRotar(ceder, manoDir);
    palma = qRotar(ceder, palma);
  }
  const relativa = qMul(qInv(rAnte), rMano);
  const mitad = qMezclar(Q_IDENTIDAD, separarTorsion(relativa, b.f0).torsion, 0.5);
  pose.rot[b.ante2] = mitad;
  pose.rot[b.mano] = qMul(qInv(mitad), relativa);

  const cierre = acotar(L.mano, 0, 1);
  const enCano = (manoFija?.agarra ?? agarraTubo) && cierre > 0.5;
  // Mano abierta y apoyada: el pulgar se abre hasta el plano de la palma (en reposo cuelga por
  // debajo y atravesaría el piso).
  const pulgarAbierto = manoFija !== null && cierre < 0.3;
  for (const dedo of b.dedos) {
    if (enCano && dedo.pulgar) {
      // El pulgar pasa por debajo del caño y sube por delante, hasta montarse sobre las puntas
      // de los otros dedos. Cada falange apunta hacia donde dice la tabla, en los ejes de la mano.
      let acumulada: Q = Q_IDENTIDAD;
      dedo.huesos.forEach((hueso, k) => {
        const [aMenique, aDedos, aPalma] = PULGAR_EN_CANO[k];
        const hacia = normalizar(
          sumar(
            sumar(escalar(b.haciaMenique, aMenique), escalar(b.manoDir0, aDedos)),
            escalar(b.palma0, aPalma)
          )
        );
        const enReposo = normalizar(restar(esq.cola[hueso], esq.cabeza[hueso]));
        const giro = qDesdeHasta(enReposo, qRotar(qInv(acumulada), hacia));
        pose.rot[hueso] = giro;
        acumulada = qMul(acumulada, giro);
      });
      continue;
    }
    const maximos = dedo.pulgar ? [30, 30, 45] : [70, 95, 55];
    // Alrededor de un caño los dedos no hacen puño: lo rodean, cada falange apoyada en él.
    const angulos = enCano ? DEDOS_EN_CANO : maximos;
    const cuanto = enCano ? 1 : dedo.pulgar && pulgarAbierto ? PULGAR_APOYADO : cierre;
    dedo.huesos.forEach((hueso, k) => {
      pose.rot[hueso] = qEjeAngulo(dedo.ejes[k], cuanto * angulos[k] * GRADOS);
    });
  }

  return {
    hombro,
    codo,
    muneca: sumar(codo, escalar(f, b.largoAntebrazo)),
    agarre,
    anguloCodo: anguloInterior(u, f) / GRADOS,
    faltaAlcance,
    antebrazo: f,
    ejeAgarre: normalizar(cruz(palma, manoDir)),
    palma,
  };
}

/** Distancia entre el objetivo de una mano y el anclaje de su correa, menos el largo de la correa. */
export function errorDeCorrea(objetivo: V3, anclaje: V3, largoCorrea: number): number {
  return distancia(objetivo, anclaje) - largoCorrea;
}
