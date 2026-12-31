/**
 * Dibujado del cuerpo y de los objetos con WebGL2, sin librerías.
 *
 * Qué dibuja: el cuerpo con piel deformada por huesos y músculos pintados, formas simples
 * (cilindro, caja, aro), una sombra plana sobre el piso y el piso como grilla translúcida
 * (se ve a través, para poder mirar la espalda desde abajo).
 */

import type { Cuerpo } from './cuerpo';
import { type M4, type Q, type V3, m4DesdeRT, m4Identidad, m4Mul } from './mate';

export const MAX_MUSCULOS = 64;

export type Color = [number, number, number];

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
  /** Solo para `aro`: radio hasta el centro del tubo y radio del tubo. El aro queda en el plano XY. */
  aro?: { radio: number; tubo: number };
}

export interface Cuadro {
  vista: M4;
  proyeccion: M4;
  ojo: V3;
  /** 16 números por hueso. */
  matricesDePiel: Float32Array;
  /** 4 números por músculo: color (r, g, b) e intensidad (0..1). */
  tintes: Float32Array;
  primitivas: Primitiva[];
}

export interface Paleta {
  fondo: Color;
  piel: Color;
  grilla: Color;
}

export const PALETA_POR_DEFECTO: Paleta = {
  fondo: [0.11, 0.1, 0.09],
  piel: [0.78, 0.74, 0.7],
  grilla: [0.85, 0.78, 0.68],
};

const VS_CUERPO = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in uvec4 aHueso;
layout(location=3) in vec4 aPeso;
layout(location=4) in uvec4 aMusculo;
layout(location=5) in vec4 aMusPeso;
uniform mat4 uVistaProy;
uniform mat4 uPost;
uniform sampler2D uHuesos;
uniform vec4 uTinte[${MAX_MUSCULOS}];
out vec3 vNormal;
out vec3 vPos;
out vec4 vTinte;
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
  vec4 t = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    uint id = aMusculo[k];
    if (id < ${MAX_MUSCULOS}u) {
      vec4 c = uTinte[id];
      float w = aMusPeso[k] * c.a;
      t.rgb += c.rgb * w;
      t.a += w;
    }
  }
  vTinte = t;
  gl_Position = uVistaProy * p;
}`;

const LUZ = `
vec3 iluminar(vec3 base, vec3 n, vec3 v, mat3 vista) {
  // Luz que acompaña a la cámara: el cuerpo se ve bien desde cualquier lado.
  vec3 nv = vista * n;
  float cielo = 0.5 + 0.5 * n.y;
  vec3 ambiente = mix(vec3(0.30, 0.27, 0.25), vec3(0.66, 0.64, 0.62), cielo);
  float principal = max(dot(nv, normalize(vec3(0.35, 0.55, 0.75))), 0.0);
  float relleno = max(dot(nv, normalize(vec3(-0.7, 0.2, 0.45))), 0.0);
  float borde = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  return base * (ambiente + 0.52 * principal + 0.16 * relleno) + borde * 0.07;
}`;

const FS_CUERPO = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPos;
in vec4 vTinte;
uniform vec3 uOjo;
uniform vec3 uPiel;
uniform mat3 uVistaRot;
uniform float uSombra;
out vec4 o;
${LUZ}
void main() {
  if (uSombra > 0.5) { o = vec4(0.0, 0.0, 0.0, 0.30); return; }
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uOjo - vPos);
  float a = clamp(vTinte.a, 0.0, 1.0);
  vec3 tinte = vTinte.a > 0.001 ? vTinte.rgb / vTinte.a : vec3(0.0);
  vec3 base = mix(uPiel, tinte, a);
  vec3 c = iluminar(base, n, v, uVistaRot) + tinte * a * 0.10;
  o = vec4(c, 1.0);
}`;

const VS_FORMA = `#version 300 es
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

const FS_FORMA = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPos;
uniform vec3 uOjo;
uniform vec3 uColor;
uniform mat3 uVistaRot;
out vec4 o;
${LUZ}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uOjo - vPos);
  o = vec4(iluminar(uColor, n, v, uVistaRot), 1.0);
}`;

const VS_PISO = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVistaProy;
out vec3 vPos;
void main() { vPos = aPos; gl_Position = uVistaProy * vec4(aPos, 1.0); }`;

const FS_PISO = `#version 300 es
precision highp float;
in vec3 vPos;
uniform vec3 uColor;
out vec4 o;
float linea(vec2 p, float paso) {
  vec2 g = abs(fract(p / paso - 0.5) - 0.5) / fwidth(p / paso);
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  float fina = linea(vPos.xz, 0.25);
  float gruesa = linea(vPos.xz, 1.0);
  float lejos = 1.0 - smoothstep(2.0, 5.5, length(vPos.xz));
  float a = (0.035 + fina * 0.10 + gruesa * 0.18) * lejos;
  o = vec4(uColor, a);
}`;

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
function geometriaCilindro(lados = 20): Geometria {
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
  private huesos: number;
  private uniformes = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  paleta: Paleta = PALETA_POR_DEFECTO;
  /** Dirección hacia la luz que hace la sombra del piso. */
  luzDeSombra: V3 = [0.22, 1, 0.18];

  constructor(
    private canvas: HTMLCanvasElement,
    private cuerpo: Cuerpo
  ) {
    const gl = canvas.getContext('webgl2', { antialias: true, stencil: true, alpha: false });
    if (!gl) throw new Error('Este dispositivo no permite mostrar el cuerpo en 3D (falta WebGL2).');
    this.gl = gl;
    this.huesos = cuerpo.json.huesos.length;
    this.crearRecursos();
  }

  /** Se llama al crear y cuando el navegador devuelve el contexto después de perderlo. */
  crearRecursos(): void {
    const gl = this.gl;
    this.uniformes.clear();
    this.formas.clear();
    this.progCuerpo = compilar(gl, VS_CUERPO, FS_CUERPO);
    this.progForma = compilar(gl, VS_FORMA, FS_FORMA);
    this.progPiso = compilar(gl, VS_PISO, FS_PISO);
    this.mallaCuerpo = this.crearMallaCuerpo();
    this.mallaPiso = this.crearMalla({
      pos: [-6, 0, -6, 6, 0, -6, 6, 0, 6, -6, 0, 6],
      normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      indices: [0, 2, 1, 0, 3, 2],
    });
    const tex = gl.createTexture();
    if (!tex) throw new Error('WebGL: no se pudo crear la textura de huesos');
    this.texHuesos = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.huesos * 4, 1, 0, gl.RGBA, gl.FLOAT, null);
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
    const [fr, fg, fb] = this.paleta.fondo;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(fr, fg, fb, 1);
    gl.clearStencil(0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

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
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uVistaProy'), false, vp);
    gl.uniformMatrix3fv(this.u(this.progCuerpo, 'uVistaRot'), false, vistaRot);
    gl.uniform1i(this.u(this.progCuerpo, 'uHuesos'), 0);
    gl.uniform3fv(this.u(this.progCuerpo, 'uOjo'), cuadro.ojo);
    gl.uniform3fv(this.u(this.progCuerpo, 'uPiel'), this.paleta.piel);
    gl.uniform4fv(this.u(this.progCuerpo, 'uTinte[0]'), cuadro.tintes);
    gl.bindVertexArray(this.mallaCuerpo.vao);

    // 1) Sombra plana sobre el piso (solo mirando desde arriba). El stencil evita que las
    //    partes que se superponen la oscurezcan dos veces.
    if (cuadro.ojo[1] > 0.02) {
      const l = this.luzDeSombra;
      const aplastar = m4Identidad();
      aplastar[4] = -l[0] / l[1];
      aplastar[5] = 0;
      aplastar[6] = -l[2] / l[1];
      aplastar[13] = 0.002;
      gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uPost'), false, aplastar);
      gl.uniform1f(this.u(this.progCuerpo, 'uSombra'), 1);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.NOTEQUAL, 1, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.drawElements(gl.TRIANGLES, this.mallaCuerpo.cantidad, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
    }

    // 2) Cuerpo.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.uniformMatrix4fv(this.u(this.progCuerpo, 'uPost'), false, m4Identidad());
    gl.uniform1f(this.u(this.progCuerpo, 'uSombra'), 0);
    gl.drawElements(gl.TRIANGLES, this.mallaCuerpo.cantidad, gl.UNSIGNED_SHORT, 0);

    // 3) Objetos.
    gl.useProgram(this.progForma);
    gl.uniformMatrix4fv(this.u(this.progForma, 'uVistaProy'), false, vp);
    gl.uniformMatrix3fv(this.u(this.progForma, 'uVistaRot'), false, vistaRot);
    gl.uniform3fv(this.u(this.progForma, 'uOjo'), cuadro.ojo);
    const modelo = new Float32Array(16);
    for (const p of cuadro.primitivas) {
      const malla = this.mallaDeForma(p);
      m4DesdeRT(p.rot, p.pos, [1, 1, 1], modelo);
      gl.uniformMatrix4fv(this.u(this.progForma, 'uModelo'), false, modelo);
      gl.uniform3fv(this.u(this.progForma, 'uEscala'), p.escala);
      gl.uniform3fv(this.u(this.progForma, 'uColor'), p.color);
      gl.bindVertexArray(malla.vao);
      gl.drawElements(gl.TRIANGLES, malla.cantidad, gl.UNSIGNED_SHORT, 0);
    }

    // 4) Piso: grilla translúcida, visible desde arriba y desde abajo.
    gl.useProgram(this.progPiso);
    gl.uniformMatrix4fv(this.u(this.progPiso, 'uVistaProy'), false, vp);
    gl.uniform3fv(this.u(this.progPiso, 'uColor'), this.paleta.grilla);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.mallaPiso.vao);
    gl.drawElements(gl.TRIANGLES, this.mallaPiso.cantidad, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  contextoPerdido(): boolean {
    return this.gl.isContextLost();
  }

  cleanup(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
