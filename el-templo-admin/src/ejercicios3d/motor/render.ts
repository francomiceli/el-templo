/**
 * Dibujado del cuerpo y de la escena con WebGL2, sin librerías.
 *
 * Qué dibuja: el cuerpo con piel deformada por huesos, ropa pintada y músculos de borde nítido;
 * formas simples (cilindro, caja, aro) para los aparatos y el decorado; y el piso, con la sombra
 * blanda del cuerpo. No usa imágenes: el aspecto sale del `Ambiente` (colores, luz, niebla), que
 * se escribe como constantes dentro de los sombreadores al crearlos. La luz se calcula en lineal.
 */

import type { Ambiente } from './ambiente';
import type { Cuerpo } from './cuerpo';
import { type M4, type Q, type V3, m4DesdeRT, m4Identidad, m4Mul } from './mate';

export const MAX_MUSCULOS = 64;
/** Canales del campo de músculos que entiende el sombreador (dos vecinos nunca comparten canal). */
export const MAX_CANALES = 8;
/** Lado de la textura donde se dibuja la silueta del cuerpo vista desde la luz. */
const TAM_SOMBRA = 256;
/** Media rampa del campo de músculos si el archivo del cuerpo no la trae, en metros. */
const CAMPO_R = 0.035;

export type Color = [number, number, number];

/** `objeto` = aparato (metal o madera, con algo de brillo), `piedra` = decorado, `estriada` = fuste de columna. */
export type Material = 'objeto' | 'piedra' | 'estriada';

const NUMERO_DE_MATERIAL: Readonly<Record<Material, number>> = {
  piedra: 1,
  estriada: 2,
  objeto: 5,
};

export interface Primitiva {
  forma: 'cilindro' | 'caja' | 'aro';
  /** Centro de la forma. */
  pos: V3;
  rot: Q;
  /**
   * Medidas. Cilindro: [radio, alto, radio] con el eje en Y. Caja: [ancho, alto, fondo].
   * Aro: [1, 1, 1] (las medidas del aro van en `aro`).
   */
  escala: V3;
  color: Color;
  /** Si falta, `objeto`. */
  material?: Material;
  /** Solo para `aro`: radio hasta el centro del tubo y radio del tubo. El aro queda en el plano XY. */
  aro?: { radio: number; tubo: number };
  /**
   * Pieza de un anillo de columnas: [x, z] del centro del anillo y [x, z] de la pieza. No se
   * dibuja cuando queda entre la cámara y el centro (taparía el cuerpo).
   */
  anillo?: [number, number, number, number];
}

export interface Cuadro {
  vista: M4;
  proyeccion: M4;
  ojo: V3;
  /** 16 números por hueso. */
  matricesDePiel: Float32Array;
  /**
   * 4 números por músculo: canal del campo, rol (0 = apagado, 1 = hace la fuerza, 2 = ayuda,
   * 3 = sostiene, 4 = se estira) y dos sin uso. Los arma `tintesDe`.
   */
  tintes: Float32Array;
  primitivas: Primitiva[];
}

interface Fuentes {
  vsCuerpo: string;
  fsCuerpo: string;
  vsForma: string;
  fsForma: string;
  vsPiso: string;
  fsPiso: string;
}

const f = (x: number): string => x.toFixed(4);
/** Color de pantalla → constante en lineal. */
const lin = (c: readonly number[]): string =>
  `vec3(${c.map((x) => Math.pow(x, 2.2).toFixed(5)).join(', ')})`;
const v3 = (c: readonly number[]): string => `vec3(${c.map(f).join(', ')})`;

/** Los sombreadores con el ambiente escrito adentro. `campoR` = media rampa del campo de músculos. */
function fuentesDe(amb: Ambiente, campoR: number): Fuentes {
  const { luz, niebla, cuerpo: def, musculos: mus, piso, caida } = amb;

  const vsCuerpo = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in uvec4 aHueso;
layout(location=3) in vec4 aPeso;
layout(location=4) in uvec4 aMusculo;
layout(location=5) in vec4 aMusPeso;
layout(location=6) in float aTronco;
layout(location=7) in vec2 aRelieve;
uniform mat4 uVistaProy;
uniform mat4 uPost;
uniform sampler2D uHuesos;
uniform vec4 uTinte[${MAX_MUSCULOS}];
out vec3 vNormal;
out vec3 vPos;
out vec4 vCampoA;
out vec4 vCampoB;
out vec4 vRolA;
out vec4 vRolB;
out vec2 vRelieve;
out vec3 vReposo;
out float vTronco;
mat4 hueso(uint i) {
  int x = int(i) * 4;
  return mat4(texelFetch(uHuesos, ivec2(x, 0), 0), texelFetch(uHuesos, ivec2(x + 1, 0), 0),
              texelFetch(uHuesos, ivec2(x + 2, 0), 0), texelFetch(uHuesos, ivec2(x + 3, 0), 0));
}
void main() {
  mat4 m = hueso(aHueso.x) * aPeso.x + hueso(aHueso.y) * aPeso.y
         + hueso(aHueso.z) * aPeso.z + hueso(aHueso.w) * aPeso.w;
  vec4 p = uPost * (m * vec4(aPos, 1.0));
  vNormal = mat3(m) * aNormal;
  vPos = p.xyz;
  // uTinte[id] = (canal, rol, -, -). Cada canal lleva el campo del músculo encendido que más pesa.
  vec4 fa = vec4(0.0), fb = vec4(0.0), ra = vec4(0.0), rb = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    uint id = aMusculo[k];
    if (id < ${MAX_MUSCULOS}u) {
      vec4 mu = uTinte[id];
      if (mu.y > 0.5) {
        float w = aMusPeso[k];
        int c = int(mu.x + 0.5);
        if (c < 4) { if (w > fa[c]) { fa[c] = w; ra[c] = mu.y * w; } }
        else { c -= 4; if (w > fb[c]) { fb[c] = w; rb[c] = mu.y * w; } }
      }
    }
  }
  vCampoA = fa; vCampoB = fb; vRolA = ra; vRolB = rb;
  vRelieve = aRelieve * 2.0 - 1.0;
  vReposo = aPos;
  vTronco = aTronco;
  gl_Position = uVistaProy * p;
}`;

  const glslLuz = `
vec3 aLineal(vec3 c) { return pow(c, vec3(2.2)); }
float tramado(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
vec3 aPantalla(vec3 c) {
  c *= ${f(luz.exposicion)};
  // Compresión suave por luminancia: no cambia el matiz de los naranjas.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= (1.0 + l / 4.0) / (1.0 + l);
  // El tramado evita las bandas en los degradés oscuros.
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + tramado(gl_FragCoord.xy) / 255.0;
}
vec3 conNiebla(vec3 c, vec3 pos, vec3 ojo) {
  float d = length(pos - ojo);
  return mix(c, ${lin(niebla.color)}, smoothstep(${f(niebla.desde)}, ${f(niebla.hasta)}, d) * ${f(niebla.fuerza)});
}
// Escena: luz fija en el mundo, la misma dirección que la sombra. albedo en lineal.
vec3 iluminar(vec3 albedo, vec3 n, vec3 v, float brillo) {
  vec3 L = normalize(${v3(luz.dir)});
  float hemi = 0.5 + 0.5 * n.y;
  vec3 ambiente = mix(${lin(luz.suelo)}, ${lin(luz.cielo)}, hemi) * ${f(luz.ambiente)};
  float w = ${f(luz.envolver)};
  float kd = clamp((dot(n, L) + w) / (1.0 + w), 0.0, 1.0);
  vec3 c = albedo * (ambiente + ${lin(luz.color)} * ${f(luz.fuerza)} * kd * kd) * ${f(luz.escena)};
  vec3 h = normalize(L + v);
  c += ${lin(luz.color)} * pow(max(dot(n, h), 0.0), 40.0) * 0.18 * brillo;
  return c;
}
// Cuerpo: la luz acompaña a la cámara, así el volumen se lee desde cualquier lado.
vec3 iluminarCuerpo(vec3 albedo, vec3 n, vec3 v, mat3 vista, float brillo, out float ndl) {
  vec3 nv = vista * n;
  vec3 L = normalize(${v3(def.luz)});
  float hemi = 0.5 + 0.5 * n.y;
  vec3 ambiente = mix(${lin(luz.suelo)}, ${lin(luz.cielo)}, hemi) * ${f(def.ambiente)};
  float w = ${f(def.envolver)};
  ndl = clamp((dot(nv, L) + w) / (1.0 + w), 0.0, 1.0);
  vec3 c = albedo * (ambiente + ${lin(luz.color)} * ${f(def.fuerza)} * ndl * ndl);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c += albedo * ${lin(luz.cielo)} * fres * ${f(luz.borde)} * (0.3 + 0.7 * hemi);
  vec3 h = normalize(L + vec3(0.0, 0.0, 1.0));
  c += ${lin(luz.color)} * pow(max(dot(nv, h), 0.0), 24.0) * 0.08 * brillo;
  return c;
}`;

  const fsCuerpo = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPos;
in vec4 vCampoA;
in vec4 vCampoB;
in vec4 vRolA;
in vec4 vRolB;
in vec2 vRelieve;
in vec3 vReposo;
in float vTronco;
uniform vec3 uOjo;
uniform mat3 uVistaRot;
uniform float uSombra;
uniform float uRopa;
uniform vec3 uRopaAbajo;
uniform vec3 uRopaArriba;
uniform vec2 uShort;
uniform vec2 uTop;
uniform vec4 uTira;
uniform vec4 uCorte;
out vec4 o;
${glslLuz}
float banda(float y, float a, float b) { return smoothstep(a - 0.003, a + 0.003, y) * (1.0 - smoothstep(b - 0.003, b + 0.003, y)); }
void main() {
  if (uSombra > 0.5) { o = vec4(1.0); return; }
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uOjo - vPos);

  // Músculo que manda en este píxel (m1) y el que le sigue (m2). Campo: 0.5 = borde.
  float m1 = 0.0, m2 = 0.0, rol = 0.0;
  for (int i = 0; i < ${MAX_CANALES}; i++) {
    float fv = i < 4 ? vCampoA[i] : vCampoB[i - 4];
    float rv = i < 4 ? vRolA[i] : vRolB[i - 4];
    if (fv > m1) { m2 = m1; m1 = fv; rol = rv / fv; }
    else if (fv > m2) { m2 = fv; }
  }
  const float METROS = ${f(2 * campoR)};
  // Distancia hacia adentro del músculo, en metros: al borde propio y a la frontera con el vecino.
  float dPropio = (m1 - 0.5) * METROS - ${f(mus.borde)};
  float dVecino = (m1 - m2) * METROS * 0.5 - ${f(mus.borde)};
  float d = min(dPropio, dVecino);
  float aa = clamp(fwidth(d), 0.00005, 0.01) * 0.75;
  float dentro = smoothstep(-aa, aa, d);
  float filete = 1.0 - smoothstep(${f(mus.filete)} - aa, ${f(mus.filete)} + aa, d);
  vec3 tinte = rol < 2.5 ? ${lin(amb.tintes.fuerte)} : (rol < 3.5 ? ${lin(amb.tintes.sostiene)} : ${lin(amb.tintes.estira)});
  float fuerza = rol < 1.5 ? ${f(mus.alfa.fuerte)} : (rol < 2.5 ? ${f(mus.alfa.ayuda)} : (rol < 3.5 ? ${f(mus.alfa.sostiene)} : ${f(mus.alfa.estira)}));
  float a = dentro * mix(fuerza, max(fuerza, ${f(mus.fileteAlfa)}), filete);
  tinte *= mix(1.0, ${f(mus.fileteOscuro)}, filete);

  // Ropa pintada sobre la piel, medida en la pose de reposo: short y prenda de arriba.
  float abajo = 0.0, arriba = 0.0;
  if (uRopa > 0.5) {
    abajo = banda(vReposo.y, uShort.x, uShort.y);
    if (uTop.y > uTop.x) {
      // Adelante llega hasta el pecho, con escote; atrás tiene su propio borde. Las tiras suben al hombro.
      float adelante = smoothstep(-0.01, 0.05, vReposo.z);
      float escote = uTop.y - uCorte.y * (1.0 - smoothstep(0.0, uTira.x, abs(vReposo.x)));
      float tope = mix(uCorte.x, escote, adelante);
      float ancho = 1.0 - smoothstep(uTira.w - 0.004, uTira.w + 0.004, abs(vReposo.x));
      arriba = banda(vReposo.y, uTop.x, tope) * ancho;
      // La tira se ensancha al llegar a la banda: así la sisa y el cuello salen curvos.
      float falta = 1.0 - clamp((vReposo.y - tope) / max(uCorte.w, 0.0001), 0.0, 1.0);
      float medio = uTira.y + uCorte.z * falta * falta;
      float tira = 1.0 - smoothstep(medio - 0.003, medio + 0.003, abs(abs(vReposo.x) - uTira.x));
      arriba = max(arriba, tira * step(tope - 0.01, vReposo.y) * (1.0 - step(uTira.z, vReposo.y)));
    }
    float tronco = smoothstep(0.2, 0.7, vTronco);
    abajo *= tronco;
    arriba *= tronco;
  }
  float r = max(abajo, arriba);
  vec3 base = mix(${lin(amb.piel)}, mix(aLineal(uRopaAbajo), aLineal(uRopaArriba), arriba), r);
  // Sobre la ropa el músculo se sigue marcando, apenas más tenue.
  float at = a * mix(1.0, ${f(amb.ropa.tinte)}, r);

  // Relieve de la malla: los surcos se oscurecen, los lomos se aclaran un poco.
  float rel = ${f(def.ancho)} * vRelieve.y + ${f(def.fino)} * vRelieve.x;
  float relieve = 1.0 - ${f(def.surco)} * clamp(rel, 0.0, 1.0) + ${f(def.lomo)} * clamp(-rel, 0.0, 1.0);

  float ndl;
  vec3 c = iluminarCuerpo(base, n, v, uVistaRot, (1.0 - r) * (1.0 - 0.7 * at), ndl) * relieve;
  // El color del músculo sigue el volumen del cuerpo, pero no se apaga en la sombra.
  vec3 cm = tinte * (${f(mus.sombraTinte)} + ${f(1 - mus.sombraTinte)} * ndl) * ${f(mus.luzTinte)} * relieve;
  c = mix(c, cm, at);
  o = vec4(aPantalla(conNiebla(c, vPos, uOjo)), 1.0);
}`;

  const vsForma = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uVistaProy;
uniform mat4 uModelo;
uniform vec3 uEscala;
out vec3 vNormal;
out vec3 vPos;
void main() {
  vec4 p = uModelo * vec4(aPos * uEscala, 1.0);
  vNormal = mat3(uModelo) * (aNormal / uEscala);
  vPos = p.xyz;
  gl_Position = uVistaProy * p;
}`;

  const fsForma = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPos;
uniform vec3 uOjo;
uniform vec3 uColor;
uniform float uMaterial;
out vec4 o;
${glslLuz}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uOjo - vPos);
  vec3 base = aLineal(uColor);
  float oclusion = 1.0;
  float brillo = 0.0;
  if (uMaterial > 1.5 && uMaterial < 2.5) {
    // Columna estriada: la estría cambia la dirección de la superficie, no el color.
    float ang = atan(n.z, n.x);
    vec3 t = vec3(-n.z, 0.0, n.x);
    float onda = sin(ang * 20.0);
    n = normalize(n + t * 0.55 * onda * abs(onda));
    oclusion *= 0.80 + 0.20 * cos(ang * 20.0);
  }
  if (uMaterial < 4.5) {
    // Piedra: se oscurece donde toca el piso, y la luz cae hacia arriba y hacia los lados.
    oclusion *= mix(${f(amb.contacto)}, 1.0, smoothstep(0.0, 0.45, vPos.y));
    float lado = length(vPos.xz - vec2(${f(caida.centro[0])}, ${f(caida.centro[1])}));
    oclusion *= mix(1.0, ${f(caida.lados)}, smoothstep(${f(caida.desde)}, ${f(caida.hasta)}, lado));
    oclusion *= mix(1.0, ${f(caida.arriba)}, smoothstep(1.3, 3.0, vPos.y));
  } else {
    brillo = 0.6; // metal o madera barnizada
  }
  vec3 c = iluminar(base, n, v, brillo) * oclusion;
  o = vec4(aPantalla(conNiebla(c, vPos, uOjo)), 1.0);
}`;

  const vsPiso = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVistaProy;
out vec3 vPos;
void main() { vPos = aPos; gl_Position = uVistaProy * vec4(aPos, 1.0); }`;

  const zs = amb.zonaSombra;
  const fsPiso = `#version 300 es
precision highp float;
in vec3 vPos;
uniform vec3 uOjo;
uniform sampler2D uSombraTex;
out vec4 o;
${glslLuz}
float sombra(vec2 uv, float radio) {
  // 12 muestras en dos anillos: núcleo y penumbra.
  float s = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.399963;
    float rr = radio * (i < 4 ? 0.35 : 1.0) * sqrt((float(i) + 0.5) / 12.0);
    s += texture(uSombraTex, uv + rr * vec2(cos(a), sin(a))).r;
  }
  return s / 12.0;
}
void main() {
  // Oscurecimiento de contacto al pie de cada columna.
  float oc = 1.0;
  ${piso.oclusores.map((q) => `oc *= mix(${f(amb.contacto)}, 1.0, smoothstep(${f(q[2])}, ${f(q[2] + 0.42)}, length(vPos.xz - vec2(${f(q[0])}, ${f(q[1])}))));`).join('\n  ')}
  float lado = length(vPos.xz - vec2(${f(caida.centro[0])}, ${f(caida.centro[1])}));
  oc *= mix(1.0, ${f(caida.lados)}, smoothstep(${f(caida.desde)}, ${f(caida.hasta)}, lado));
  vec2 uv = (vPos.xz - vec2(${f(zs[0])}, ${f(zs[1])})) / ${f(zs[2])} * 0.5 + 0.5;
  float s = sombra(uv, ${f(piso.penumbra)});
  vec3 v = normalize(uOjo - vPos);
  vec3 c = iluminar(${lin(piso.color)}, vec3(0.0, 1.0, 0.0), v, 0.0) * oc * (1.0 - ${f(piso.sombra)} * smoothstep(0.0, 0.85, s));
  // El piso es un disco: el borde se funde en un centímetro.
  float d = length(vPos.xz - vec2(${f(piso.centro[0])}, ${f(piso.centro[1])}));
  float a = 1.0 - smoothstep(${f(piso.radio)}, ${f(piso.radio + 0.01)}, d);
  if (a < 0.004) discard;
  o = vec4(aPantalla(conNiebla(c, vPos, uOjo)) * a, a);
}`;

  return { vsCuerpo, fsCuerpo, vsForma, fsForma, vsPiso, fsPiso };
}

interface Malla {
  vao: WebGLVertexArrayObject;
  cantidad: number;
}

function compilar(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const crear = (tipo: number, fuente: string): WebGLShader => {
    const s = gl.createShader(tipo);
    if (!s) throw new Error('WebGL: no se pudo crear el shader');
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL: error de shader: ${gl.getShaderInfoLog(s) ?? ''}`);
    }
    return s;
  };
  const p = gl.createProgram();
  if (!p) throw new Error('WebGL: no se pudo crear el programa');
  gl.attachShader(p, crear(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, crear(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`WebGL: error al enlazar: ${gl.getProgramInfoLog(p) ?? ''}`);
  }
  return p;
}

// ── Geometría de las formas simples ─────────────────────────────────────────

interface Geometria {
  pos: number[];
  normal: number[];
  indices: number[];
}

/** Cilindro de radio 1 y alto 1, centrado, con el eje en Y y tapas. */
function geometriaCilindro(lados = 40): Geometria {
  const g: Geometria = { pos: [], normal: [], indices: [] };
  for (let i = 0; i <= lados; i++) {
    const a = (i / lados) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    g.pos.push(c, -0.5, s, c, 0.5, s);
    g.normal.push(c, 0, s, c, 0, s);
  }
  for (let i = 0; i < lados; i++) {
    const a = i * 2;
    g.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  for (const y of [-0.5, 0.5]) {
    const centro = g.pos.length / 3;
    g.pos.push(0, y, 0);
    g.normal.push(0, Math.sign(y), 0);
    for (let i = 0; i <= lados; i++) {
      const a = (i / lados) * Math.PI * 2;
      g.pos.push(Math.cos(a), y, Math.sin(a));
      g.normal.push(0, Math.sign(y), 0);
    }
    for (let i = 0; i < lados; i++) {
      if (y > 0) g.indices.push(centro, centro + 2 + i, centro + 1 + i);
      else g.indices.push(centro, centro + 1 + i, centro + 2 + i);
    }
  }
  return g;
}

/** Caja de lado 1, centrada. */
function geometriaCaja(): Geometria {
  const g: Geometria = { pos: [], normal: [], indices: [] };
  const caras: [V3, V3, V3][] = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [-1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, -1],
      [0, 1, 0],
      [1, 0, 0],
    ],
  ];
  for (const [n, u, v] of caras) {
    const base = g.pos.length / 3;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      g.pos.push(
        (n[0] + u[0] * a + v[0] * b) / 2,
        (n[1] + u[1] * a + v[1] * b) / 2,
        (n[2] + u[2] * a + v[2] * b) / 2
      );
      g.normal.push(n[0], n[1], n[2]);
    }
    g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return g;
}

/** Aro en el plano XY (eje Z), con `radio` hasta el centro del tubo. */
function geometriaAro(radio: number, tubo: number, vueltas = 40, lados = 12): Geometria {
  const g: Geometria = { pos: [], normal: [], indices: [] };
  for (let i = 0; i <= vueltas; i++) {
    const a = (i / vueltas) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let j = 0; j <= lados; j++) {
      const b = (j / lados) * Math.PI * 2;
      const cb = Math.cos(b);
      const sb = Math.sin(b);
      g.pos.push((radio + tubo * cb) * ca, (radio + tubo * cb) * sa, tubo * sb);
      g.normal.push(cb * ca, cb * sa, sb);
    }
  }
  const fila = lados + 1;
  for (let i = 0; i < vueltas; i++) {
    for (let j = 0; j < lados; j++) {
      const a = i * fila + j;
      const b = a + fila;
      g.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return g;
}

// ── Render ──────────────────────────────────────────────────────────────────

export class Render {
  private gl: WebGL2RenderingContext;
  private progCuerpo!: WebGLProgram;
  private progForma!: WebGLProgram;
  private progPiso!: WebGLProgram;
  private mallaCuerpo!: Malla;
  private mallaPiso!: Malla;
  private formas = new Map<string, Malla>();
  private texHuesos!: WebGLTexture;
  private texSombra!: WebGLTexture;
  private fboSombra!: WebGLFramebuffer;
  private huesos: number;
  private uniformes = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private modelo = new Float32Array(16);

  constructor(
    private canvas: HTMLCanvasElement,
    private cuerpo: Cuerpo,
    private ambiente: Ambiente
  ) {
    // Sin fondo propio: donde no hay escena se ve el degradé que pone la página detrás del lienzo.
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
    });
    if (!gl) throw new Error('Este dispositivo no permite mostrar el cuerpo en 3D (falta WebGL2).');
    if ((cuerpo.json.canales ?? []).some((c) => c >= MAX_CANALES)) {
      throw new Error(`cuerpo: usa más de ${MAX_CANALES} canales de músculos`);
    }
    this.gl = gl;
    this.huesos = cuerpo.json.huesos.length;
    this.crearRecursos();
  }

  /** Se llama al crear y cuando el navegador devuelve el contexto después de perderlo. */
  crearRecursos(): void {
    const gl = this.gl;
    const amb = this.ambiente;
    this.uniformes.clear();
    this.formas.clear();
    const fuentes = fuentesDe(amb, this.cuerpo.json.campoR ?? CAMPO_R);
    this.progCuerpo = compilar(gl, fuentes.vsCuerpo, fuentes.fsCuerpo);
    this.progForma = compilar(gl, fuentes.vsForma, fuentes.fsForma);
    this.progPiso = compilar(gl, fuentes.vsPiso, fuentes.fsPiso);
    this.mallaCuerpo = this.crearMallaCuerpo();
    // Un cuadrado que apenas contiene al disco del piso (lo de afuera se descarta por píxel).
    const [cx, cz] = amb.piso.centro;
    const m = amb.piso.radio + 0.02;
    this.mallaPiso = this.crearMalla({
      pos: [cx - m, 0, cz - m, cx + m, 0, cz - m, cx + m, 0, cz + m, cx - m, 0, cz + m],
      normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      indices: [0, 2, 1, 0, 3, 2],
    });
    this.texHuesos = this.crearTextura(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.huesos * 4, 1, 0, gl.RGBA, gl.FLOAT, null);
    this.texSombra = this.crearTextura(gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      TAM_SOMBRA,
      TAM_SOMBRA,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('WebGL: no se pudo crear el lienzo de la sombra');
    this.fboSombra = fbo;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texSombra, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fijarRopa();
  }

  /** La ropa no cambia de un cuadro a otro: se manda una sola vez. */
  private fijarRopa(): void {
    const gl = this.gl;
    const p = this.progCuerpo;
    const ropa = this.cuerpo.json.ropa;
    const color = this.ambiente.ropa;
    const arriba = ropa?.arriba;
    gl.useProgram(p);
    gl.uniform1f(this.u(p, 'uRopa'), ropa ? 1 : 0);
    gl.uniform3fv(this.u(p, 'uRopaAbajo'), color.short);
    gl.uniform3fv(this.u(p, 'uRopaArriba'), arriba ? color[arriba.prenda] : color.short);
    gl.uniform2fv(this.u(p, 'uShort'), ropa?.short ?? [0, 0]);
    gl.uniform2fv(this.u(p, 'uTop'), arriba?.banda ?? [0, 0]);
    gl.uniform4fv(
      this.u(p, 'uTira'),
      arriba ? [arriba.tira[0], arriba.tira[1], arriba.tira[2], arriba.ancho] : [0, 0, 0, 0]
    );
    gl.uniform4fv(
      this.u(p, 'uCorte'),
      arriba ? [arriba.espalda, arriba.escote, arriba.curva[0], arriba.curva[1]] : [0, 0, 0, 0]
    );
  }

  private crearTextura(filtro: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('WebGL: no se pudo crear una textura');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private u(prog: WebGLProgram, nombre: string): WebGLUniformLocation | null {
    let mapa = this.uniformes.get(prog);
    if (!mapa) {
      mapa = new Map();
      this.uniformes.set(prog, mapa);
    }
    if (!mapa.has(nombre)) mapa.set(nombre, this.gl.getUniformLocation(prog, nombre));
    return mapa.get(nombre) ?? null;
  }

  private bufer(datos: ArrayBufferView, destino: number): WebGLBuffer {
    const gl = this.gl;
    const b = gl.createBuffer();
    if (!b) throw new Error('WebGL: no se pudo crear un búfer');
    gl.bindBuffer(destino, b);
    gl.bufferData(destino, datos, gl.STATIC_DRAW);
    return b;
  }

  private crearMalla(g: Geometria): Malla {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('WebGL: no se pudo crear la malla');
    gl.bindVertexArray(vao);
    this.bufer(new Float32Array(g.pos), gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.bufer(new Float32Array(g.normal), gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    this.bufer(new Uint16Array(g.indices), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao, cantidad: g.indices.length };
  }

  private crearMallaCuerpo(): Malla {
    const gl = this.gl;
    const c = this.cuerpo;
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('WebGL: no se pudo crear la malla del cuerpo');
    gl.bindVertexArray(vao);
    this.bufer(c.posicion, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.bufer(c.normal, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    this.bufer(c.huesoIdx, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 0, 0);
    this.bufer(c.huesoPeso, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    if (c.musculoIdx && c.musculoPeso) {
      this.bufer(c.musculoIdx, gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 0, 0);
      this.bufer(c.musculoPeso, gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    } else {
      // Cuerpo sin músculos pintados: 255 = ninguno.
      gl.vertexAttribI4ui(4, 255, 255, 255, 255);
      gl.vertexAttrib4f(5, 0, 0, 0, 0);
    }
    // Cuánto de cada vértice es tronco y no brazo: la ropa se pinta por altura y no sube a los brazos.
    const esBrazo = c.json.huesos.map((h) =>
      /^(upperarm|lowerarm|wrist|finger|metacarpal)/.test(h.nombre)
    );
    const tronco = new Float32Array(c.json.vertices);
    for (let v = 0; v < c.json.vertices; v++) {
      let brazo = 0;
      for (let k = 0; k < 4; k++) {
        if (esBrazo[c.huesoIdx[v * 4 + k]]) brazo += c.huesoPeso[v * 4 + k] / 255;
      }
      tronco[v] = 1 - brazo;
    }
    this.bufer(tronco, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 1, gl.FLOAT, false, 0, 0);
    if (c.relieve) {
      this.bufer(c.relieve, gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(7);
      gl.vertexAttribPointer(7, 2, gl.UNSIGNED_BYTE, true, 0, 0);
    } else {
      // Sin relieve guardado: 0.5 = ni surco ni lomo.
      gl.vertexAttrib2f(7, 0.5, 0.5);
    }
    this.bufer(c.indices, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao, cantidad: c.indices.length };
  }

  private mallaDeForma(p: Primitiva): Malla {
    const clave = p.forma === 'aro' && p.aro ? `aro:${p.aro.radio}:${p.aro.tubo}` : p.forma;
    let m = this.formas.get(clave);
    if (!m) {
      const g =
        p.forma === 'cilindro'
          ? geometriaCilindro()
          : p.forma === 'caja'
            ? geometriaCaja()
            : geometriaAro(p.aro?.radio ?? 0.1, p.aro?.tubo ?? 0.014);
      m = this.crearMalla(g);
      this.formas.set(clave, m);
    }
    return m;
  }

  /** Ajusta el tamaño del lienzo a su tamaño en pantalla. Devuelve la proporción ancho/alto. */
  ajustarTamano(): number {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const ancho = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const alto = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== ancho || this.canvas.height !== alto) {
      this.canvas.width = ancho;
      this.canvas.height = alto;
    }
    return ancho / alto;
  }

  dibujar(cuadro: Cuadro): void {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    const vp = m4Mul(cuadro.proyeccion, cuadro.vista);
    const v = cuadro.vista;
    const vistaRot = new Float32Array([v[0], v[1], v[2], v[4], v[5], v[6], v[8], v[9], v[10]]);

    // Huesos → textura.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texHuesos);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.huesos * 4,
      1,
      gl.RGBA,
      gl.FLOAT,
      cuadro.matricesDePiel
    );

    gl.useProgram(this.progCuerpo);
    gl.uniform1i(this.u(this.progCuerpo, 'uHuesos'), 0);
    gl.uniform3fv(this.u(this.progCuerpo, 'uOjo'), cuadro.ojo);
    gl.uniformMatrix3fv(this.u(this.progCuerpo, 'uVistaRot'), false, vistaRot);
    gl.uniform4fv(this.u(this.progCuerpo, 'uTinte[0]'), cuadro.tintes);
    gl.bindVertexArray(this.mallaCuerpo.vao);

    // 1) Sombra: la silueta del cuerpo aplastada sobre el piso según la luz, a una textura chica.
    //    El piso la lee desenfocada, así la sombra sale blanda sin mapa de profundidad.
    this.dibujarSilueta();

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);

    // 2) Cuerpo.
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uVistaProy'), false, vp);
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uPost'), false, m4Identidad());
    gl.uniform1f(this.u(this.progCuerpo, 'uSombra'), 0);
    gl.drawElements(gl.TRIANGLES, this.mallaCuerpo.cantidad, gl.UNSIGNED_SHORT, 0);

    // 3) Aparatos del ejercicio y decorado del ambiente.
    gl.useProgram(this.progForma);
    gl.uniformMatrix4fv(this.u(this.progForma, 'uVistaProy'), false, vp);
    gl.uniform3fv(this.u(this.progForma, 'uOjo'), cuadro.ojo);
    for (const p of cuadro.primitivas) this.dibujarForma(p, cuadro.ojo);
    for (const p of this.ambiente.decorado) this.dibujarForma(p, cuadro.ojo);

    // 4) Piso, al final: lo que ya tapan el cuerpo y las columnas no se vuelve a calcular.
    this.dibujarPiso(vp, cuadro.ojo);

    gl.bindVertexArray(null);
  }

  private dibujarSilueta(): void {
    const gl = this.gl;
    const l = this.ambiente.luz.dir;
    const zs = this.ambiente.zonaSombra;
    const aplastar = m4Identidad();
    aplastar[4] = -l[0] / l[1];
    aplastar[5] = 0;
    aplastar[6] = -l[2] / l[1];
    // Del piso (x, z) a la textura: la zona de sombra ocupa el cuadrado entero.
    const aTextura = new Float32Array(16);
    aTextura[0] = 1 / zs[2];
    aTextura[9] = 1 / zs[2];
    aTextura[12] = -zs[0] / zs[2];
    aTextura[13] = -zs[1] / zs[2];
    aTextura[15] = 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSombra);
    gl.viewport(0, 0, TAM_SOMBRA, TAM_SOMBRA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uVistaProy'), false, aTextura);
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uPost'), false, aplastar);
    gl.uniform1f(this.u(this.progCuerpo, 'uSombra'), 1);
    gl.drawElements(gl.TRIANGLES, this.mallaCuerpo.cantidad, gl.UNSIGNED_SHORT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private dibujarForma(p: Primitiva, ojo: V3): void {
    const gl = this.gl;
    if (p.anillo) {
      // Columna entre la cámara y el centro del anillo: no se dibuja, taparía el cuerpo.
      const ex = ojo[0] - p.anillo[0];
      const ez = ojo[2] - p.anillo[1];
      const px = p.anillo[2] - p.anillo[0];
      const pz = p.anillo[3] - p.anillo[1];
      const coseno = (ex * px + ez * pz) / (Math.hypot(ex, ez) * Math.hypot(px, pz) || 1);
      if (coseno > this.ambiente.corteDeColumnas) return;
    }
    const malla = this.mallaDeForma(p);
    m4DesdeRT(p.rot, p.pos, [1, 1, 1], this.modelo);
    gl.uniform1f(this.u(this.progForma, 'uMaterial'), NUMERO_DE_MATERIAL[p.material ?? 'objeto']);
    gl.uniformMatrix4fv(this.u(this.progForma, 'uModelo'), false, this.modelo);
    gl.uniform3fv(this.u(this.progForma, 'uEscala'), p.escala);
    gl.uniform3fv(this.u(this.progForma, 'uColor'), p.color);
    gl.bindVertexArray(malla.vao);
    gl.drawElements(gl.TRIANGLES, malla.cantidad, gl.UNSIGNED_SHORT, 0);
  }

  private dibujarPiso(vp: M4, ojo: V3): void {
    const gl = this.gl;
    gl.useProgram(this.progPiso);
    gl.uniform3fv(this.u(this.progPiso, 'uOjo'), ojo);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texSombra);
    gl.uniform1i(this.u(this.progPiso, 'uSombraTex'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix4fv(this.u(this.progPiso, 'uVistaProy'), false, vp);
    // Se ve también desde abajo, y el borde del disco se funde con lo que tiene detrás.
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.mallaPiso.vao);
    gl.drawElements(gl.TRIANGLES, this.mallaPiso.cantidad, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  contextoPerdido(): boolean {
    return this.gl.isContextLost();
  }

  cleanup(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
