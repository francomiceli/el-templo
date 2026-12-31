/**
 * Matemática mínima para el motor de ejercicios 3D: vectores, cuaterniones y matrices 4x4.
 *
 * Convenciones (las mismas en todo el motor):
 * - Metros. Y hacia arriba. El cuerpo en reposo mira a +Z y su lado izquierdo es +X.
 * - Cuaterniones [x, y, z, w]. Matrices en columnas (como las espera WebGL).
 * - Ángulos en radianes acá adentro; los datos de los ejercicios van en grados.
 *
 * Escrito a mano para no sumar una dependencia de 3D al proyecto.
 */

export type V3 = [number, number, number];
export type Q = [number, number, number, number];
export type M4 = Float32Array;

export const GRADOS = Math.PI / 180;

// ── Vectores ────────────────────────────────────────────────────────────────

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z];
export const sumar = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const restar = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const escalar = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const punto = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const largo = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const distancia = (a: V3, b: V3): number => largo(restar(a, b));
export const mezclarV3 = (a: V3, b: V3, k: number): V3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Normaliza; si el vector es casi nulo devuelve `respaldo` (por defecto, +Y). */
export function normalizar(a: V3, respaldo: V3 = [0, 1, 0]): V3 {
  const l = largo(a);
  return l < 1e-9 ? respaldo : [a[0] / l, a[1] / l, a[2] / l];
}

/** Ángulo entre dos vectores, en radianes (0..π). */
export function anguloEntre(a: V3, b: V3): number {
  const c = punto(normalizar(a), normalizar(b));
  return Math.acos(Math.min(1, Math.max(-1, c)));
}

/** Componente de `a` perpendicular a `eje` (eje normalizado). */
export const perpendicularA = (a: V3, eje: V3): V3 => restar(a, escalar(eje, punto(a, eje)));

// ── Cuaterniones ────────────────────────────────────────────────────────────

export const Q_IDENTIDAD: Q = [0, 0, 0, 1];

export function qEjeAngulo(eje: V3, angulo: number): Q {
  const e = normalizar(eje);
  const s = Math.sin(angulo / 2);
  return [e[0] * s, e[1] * s, e[2] * s, Math.cos(angulo / 2)];
}

/** Composición: aplicar primero `b` y después `a` (igual que el producto de matrices a·b). */
export function qMul(a: Q, b: Q): Q {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export const qInv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];

export function qNormalizar(q: Q): Q {
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  return l < 1e-12 ? [0, 0, 0, 1] : [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

export function qRotar(q: Q, v: V3): V3 {
  // v' = v + 2w(u×v) + 2u×(u×v), con u = parte vectorial
  const u: V3 = [q[0], q[1], q[2]];
  const t = escalar(cruz(u, v), 2);
  return sumar(sumar(v, escalar(t, q[3])), cruz(u, t));
}

/** Rotación más corta que lleva la dirección `desde` a la dirección `hasta`. */
export function qDesdeHasta(desde: V3, hasta: V3): Q {
  const a = normalizar(desde);
  const b = normalizar(hasta);
  const c = punto(a, b);
  if (c > 1 - 1e-9) return [0, 0, 0, 1];
  if (c < -1 + 1e-9) {
    // Opuestos: girar media vuelta sobre cualquier eje perpendicular.
    const eje = normalizar(cruz(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return [eje[0], eje[1], eje[2], 0];
  }
  const eje = cruz(a, b);
  return qNormalizar([eje[0], eje[1], eje[2], 1 + c]);
}

/** Cuaternión a partir de una base ortonormal dada por sus tres columnas. */
export function qDesdeBase(x: V3, y: V3, z: V3): Q {
  const m00 = x[0];
  const m11 = y[1];
  const m22 = z[2];
  const traza = m00 + m11 + m22;
  let q: Q;
  if (traza > 0) {
    const s = Math.sqrt(traza + 1) * 2;
    q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  }
  return qNormalizar(q);
}

/**
 * Base ortonormal a partir de una dirección principal y una secundaria aproximada.
 * Devuelve [principal, secundaria ortogonalizada, principal × secundaria].
 */
export function baseDesde(principal: V3, secundaria: V3): [V3, V3, V3] {
  const p = normalizar(principal);
  let s = perpendicularA(secundaria, p);
  if (largo(s) < 1e-6) s = perpendicularA(Math.abs(p[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], p);
  s = normalizar(s);
  return [p, s, cruz(p, s)];
}

/**
 * Rotación que lleva el par (dirección, eje lateral) de reposo al par pedido.
 * Es la pieza con la que se orienta cada segmento de un brazo o una pierna: la dirección
 * es el hueso y el eje lateral es la bisagra del codo o la rodilla.
 */
export function qEntreMarcos(dir0: V3, lat0: V3, dir1: V3, lat1: V3): Q {
  const [a0, a1, a2] = baseDesde(dir0, lat0);
  const [b0, b1, b2] = baseDesde(dir1, lat1);
  // R = B · Aᵀ ; con A y B ortonormales, R lleva a0→b0, a1→b1, a2→b2.
  const fila = (i: 0 | 1 | 2): V3 => [
    b0[i] * a0[0] + b1[i] * a1[0] + b2[i] * a2[0],
    b0[i] * a0[1] + b1[i] * a1[1] + b2[i] * a2[1],
    b0[i] * a0[2] + b1[i] * a1[2] + b2[i] * a2[2],
  ];
  const f0 = fila(0);
  const f1 = fila(1);
  const f2 = fila(2);
  return qDesdeBase([f0[0], f1[0], f2[0]], [f0[1], f1[1], f2[1]], [f0[2], f1[2], f2[2]]);
}

export function qMezclar(a: Q, b: Q, k: number): Q {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb: Q = c < 0 ? [-b[0], -b[1], -b[2], -b[3]] : b;
  c = Math.abs(c);
  if (c > 0.9995) {
    return qNormalizar([
      a[0] + (bb[0] - a[0]) * k,
      a[1] + (bb[1] - a[1]) * k,
      a[2] + (bb[2] - a[2]) * k,
      a[3] + (bb[3] - a[3]) * k,
    ]);
  }
  const ang = Math.acos(c);
  const s = Math.sin(ang);
  const ka = Math.sin((1 - k) * ang) / s;
  const kb = Math.sin(k * ang) / s;
  return [
    a[0] * ka + bb[0] * kb,
    a[1] * ka + bb[1] * kb,
    a[2] * ka + bb[2] * kb,
    a[3] * ka + bb[3] * kb,
  ];
}

/**
 * Separa una rotación en giro sobre `eje` (torsión) y el resto (balanceo): q = balanceo · torsion.
 * Sirve para repartir la torsión de un brazo entre sus dos huesos y que la piel no se estrangule.
 */
export function separarTorsion(q: Q, eje: V3): { balanceo: Q; torsion: Q } {
  const e = normalizar(eje);
  const p = punto([q[0], q[1], q[2]], e);
  let torsion = qNormalizar([e[0] * p, e[1] * p, e[2] * p, q[3]]);
  if (Math.abs(p) < 1e-9 && Math.abs(q[3]) < 1e-9) torsion = [0, 0, 0, 1];
  return { balanceo: qMul(q, qInv(torsion)), torsion };
}

/** Ángulo (con signo) de una torsión pura alrededor de `eje`. */
export function anguloDeTorsion(torsion: Q, eje: V3): number {
  const e = normalizar(eje);
  const s = punto([torsion[0], torsion[1], torsion[2]], e);
  let a = 2 * Math.atan2(s, torsion[3]);
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// ── Matrices ────────────────────────────────────────────────────────────────

export function m4Identidad(): M4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

/** Matriz de rotación `q` + traslación `t` (+ escala opcional por eje). */
export function m4DesdeRT(q: Q, t: V3, e: V3 = [1, 1, 1], destino: M4 = new Float32Array(16)): M4 {
  const [x, y, z, w] = q;
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const xy = x * y;
  const xz = x * z;
  const yz = y * z;
  const wx = w * x;
  const wy = w * y;
  const wz = w * z;
  destino[0] = (1 - 2 * (yy + zz)) * e[0];
  destino[1] = 2 * (xy + wz) * e[0];
  destino[2] = 2 * (xz - wy) * e[0];
  destino[3] = 0;
  destino[4] = 2 * (xy - wz) * e[1];
  destino[5] = (1 - 2 * (xx + zz)) * e[1];
  destino[6] = 2 * (yz + wx) * e[1];
  destino[7] = 0;
  destino[8] = 2 * (xz + wy) * e[2];
  destino[9] = 2 * (yz - wx) * e[2];
  destino[10] = (1 - 2 * (xx + yy)) * e[2];
  destino[11] = 0;
  destino[12] = t[0];
  destino[13] = t[1];
  destino[14] = t[2];
  destino[15] = 1;
  return destino;
}

export function m4Mul(a: M4, b: M4, destino: M4 = new Float32Array(16)): M4 {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let f = 0; f < 4; f++) {
      r[c * 4 + f] =
        a[f] * b[c * 4] +
        a[4 + f] * b[c * 4 + 1] +
        a[8 + f] * b[c * 4 + 2] +
        a[12 + f] * b[c * 4 + 3];
    }
  }
  destino.set(r);
  return destino;
}

export function m4Perspectiva(fovY: number, aspecto: number, cerca: number, lejos: number): M4 {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspecto;
  m[5] = f;
  m[10] = (lejos + cerca) / (cerca - lejos);
  m[11] = -1;
  m[14] = (2 * lejos * cerca) / (cerca - lejos);
  return m;
}

export function m4Mirar(ojo: V3, objetivo: V3, arriba: V3 = [0, 1, 0]): M4 {
  const z = normalizar(restar(ojo, objetivo), [0, 0, 1]);
  const x = normalizar(cruz(arriba, z), [1, 0, 0]);
  const y = cruz(z, x);
  const m = new Float32Array(16);
  m[0] = x[0];
  m[1] = y[0];
  m[2] = z[0];
  m[4] = x[1];
  m[5] = y[1];
  m[6] = z[1];
  m[8] = x[2];
  m[9] = y[2];
  m[10] = z[2];
  m[12] = -punto(x, ojo);
  m[13] = -punto(y, ojo);
  m[14] = -punto(z, ojo);
  m[15] = 1;
  return m;
}

export function m4Punto(m: M4, p: V3): V3 {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

// ── Escalares ───────────────────────────────────────────────────────────────

export const acotar = (x: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, x));
export const mezclar = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Suavizado de entrada y salida: arranca y frena sin tirón. */
export const suavizar = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);
