/**
 * El visor: junta cuerpo, ejercicio, cámara y dibujo, y lleva el tiempo de la animación.
 * No depende de Vue: el componente lo crea, le pasa el lienzo y llama a `cleanup()` al salir.
 */

import type { Camara, Ejercicio3d, Ritmo } from '../tipos';
import { ejercicioParaCuerpo } from './adaptar';
import { type Ambiente, AMBIENTE_POR_DEFECTO } from './ambiente';
import { CamaraOrbital, encuadrar } from './camara';
import type { Cuerpo } from './cuerpo';
import { primitivasDe } from './escena';
import { Esqueleto } from './esqueleto';
import { GRADOS, type V3 } from './mate';
import { tintesDe } from './musculos';
import { MAX_CONTACTOS, MAX_MUSCULOS, MAX_PUNTOS_DEL_CUERPO, Render } from './render';
import {
  type Estado,
  type LineaDeTiempo,
  type Tramo,
  evaluar,
  inclinacionDe,
  lineaDeTiempo,
  posturaEn,
  tramoEn,
} from './resolver';

export interface InfoDeCuadro {
  tiempo: number;
  duracion: number;
  tramo: Tramo;
  pausado: boolean;
  /** Promedio de lo que tarda el cálculo de un cuadro en el procesador, en milisegundos (no incluye la placa gráfica). */
  msPorCuadro: number;
  /** Cuadros por segundo que está logrando el dispositivo mientras reproduce. */
  cuadrosPorSegundo: number;
}

/** Las dos vistas del visor: la del movimiento (inicial) y la que muestra los músculos. */
export type Vista = 'movimiento' | 'musculos';

/** Cuánto tarda la cámara en girar sola de una vista a la otra. */
const SEGUNDOS_DE_GIRO = 0.9;

const SIN_TINTES = new Float32Array(MAX_MUSCULOS * 4);
/** Cada cuánto se guarda la inclinación ya resuelta (entre medio se interpola). */
const MUESTRAS_POR_SEGUNDO = 60;

/**
 * Partes del cuerpo que pueden apoyar en el piso, para la sombra de contacto. `punto` = punto de
 * referencia sobre la piel, o `hueso` = articulación (queda adentro del cuerpo: `grosor` es lo
 * que hay de ahí a la piel). `radio` = tamaño de la mancha. Medidas en metros.
 */
const APOYOS_EN_EL_PISO: readonly {
  punto?: string;
  hueso?: string;
  grosor: number;
  radio: number;
}[] = [
  { punto: 'talon.L', grosor: 0, radio: 0.1 },
  { punto: 'talon.R', grosor: 0, radio: 0.1 },
  { punto: 'metatarso.L', grosor: 0, radio: 0.1 },
  { punto: 'metatarso.R', grosor: 0, radio: 0.1 },
  { punto: 'punta.L', grosor: 0, radio: 0.07 },
  { punto: 'punta.R', grosor: 0, radio: 0.07 },
  { punto: 'palma.L', grosor: 0.03, radio: 0.12 },
  { punto: 'palma.R', grosor: 0.03, radio: 0.12 },
  { punto: 'rodilla.L', grosor: 0, radio: 0.12 },
  { punto: 'rodilla.R', grosor: 0, radio: 0.12 },
  { hueso: 'root', grosor: 0.11, radio: 0.27 },
  { hueso: 'spine03', grosor: 0.1, radio: 0.25 },
  { hueso: 'spine01', grosor: 0.11, radio: 0.27 },
  { hueso: 'head', grosor: 0.1, radio: 0.15 },
  { hueso: 'lowerarm01.L', grosor: 0.045, radio: 0.1 },
  { hueso: 'lowerarm01.R', grosor: 0.045, radio: 0.1 },
  { hueso: 'upperleg02.L', grosor: 0.08, radio: 0.17 },
  { hueso: 'upperleg02.R', grosor: 0.08, radio: 0.17 },
  { hueso: 'lowerleg02.L', grosor: 0.05, radio: 0.12 },
  { hueso: 'lowerleg02.R', grosor: 0.05, radio: 0.12 },
];

/** Articulaciones que dicen por dónde pasa el cuerpo en pantalla, y los tramos entre ellas. */
const ARTICULACIONES = [
  'root',
  'spine03',
  'spine01',
  'head',
  ...['.L', '.R'].flatMap((s) => [
    `upperarm01${s}`,
    `lowerarm01${s}`,
    `wrist${s}`,
    `upperleg01${s}`,
    `lowerleg01${s}`,
    `foot${s}`,
  ]),
];
const TRAMOS_DEL_CUERPO: readonly [string, string][] = [
  ['root', 'spine01'],
  ['spine01', 'head'],
  ...['.L', '.R'].flatMap((s): [string, string][] => [
    [`upperarm01${s}`, `lowerarm01${s}`],
    [`lowerarm01${s}`, `wrist${s}`],
    [`upperleg01${s}`, `lowerleg01${s}`],
    [`lowerleg01${s}`, `foot${s}`],
  ]),
];

/** Huesos del tórax que se ensanchan al respirar, y cuánto de la amplitud le toca a cada uno. */
const HUESOS_QUE_RESPIRAN: readonly [string, number][] = [
  ['spine01', 1],
  ['spine02', 1],
  ['spine03', 0.5],
];

/** Centro, visto desde arriba, de lo que ocupan el cuerpo (en todo el movimiento) y su aparato. */
function centroEnElPiso(ej: Ejercicio3d, recorrido: V3[]): [number, number] {
  const puntos: V3[] = [...recorrido];
  for (const o of ej.objetos) {
    if (o.tipo === 'cilindro') puntos.push(o.desde, o.hasta);
    else if (o.tipo === 'caja') puntos.push(o.centro);
    else puntos.push(...o.anclajes);
  }
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of puntos) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[2]);
    z1 = Math.max(z1, p[2]);
  }
  return puntos.length > 0 ? [(x0 + x1) / 2, (z0 + z1) / 2] : [0, 0];
}

export class Visor {
  readonly camara = new CamaraOrbital();
  private render: Render;
  private esqueleto: Esqueleto;
  /** El ejercicio ya llevado a la medida del cuerpo (ver `adaptar.ts`). */
  private ejercicio: Ejercicio3d | null = null;
  private linea: LineaDeTiempo | null = null;
  private tintes = new Float32Array(MAX_MUSCULOS * 4);
  private matrices: Float32Array;
  /** Inclinación ya resuelta en cada muestra del bucle (NaN = todavía no calculada). */
  private inclinaciones = new Float64Array(0);

  private tiempo = 0;
  private pausado = false;
  private conMusculos = true;
  private velocidad = 1;
  private sucio = true;
  private cuadroPedido = 0;
  private ultimoReloj = 0;
  private msPorCuadro = 0;
  private cuadrosPorSegundo = 0;
  private estado: Estado | null = null;
  private observador: ResizeObserver | null = null;
  private vista: Vista = 'movimiento';
  /** Las dos cámaras del ejercicio, ya encuadradas si el ambiente lo pide. */
  private camaras: { movimiento: Camara; musculos: Camara | null } | null = null;
  private giroDecorado = 0;
  private centroDecorado: [number, number] | undefined;
  /** 0 = vista del movimiento, 1 = vista de los músculos. */
  private enfasis = 0;
  private contactos = new Float32Array(MAX_CONTACTOS * 4);
  private puntosDelCuerpo = new Float32Array(MAX_PUNTOS_DEL_CUERPO * 3);
  /** Giro de cámara en curso entre dos vistas (lo corta cualquier gesto del dedo). */
  private giro: { desde: Camara; hasta: Camara; inicio: number } | null = null;

  /** Se llama después de cada cuadro dibujado (para la barra de tiempo y el nombre de la fase). */
  alCuadro: (info: InfoDeCuadro) => void = () => {};
  /** Se llama si el navegador pierde el contexto gráfico o un cuadro falla. */
  alError: (error: Error) => void = () => {};

  private readonly alPerder = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.cuadroPedido);
    this.cuadroPedido = 0;
  };
  private readonly alRecuperar = (): void => {
    this.render.crearRecursos();
    this.pedirCuadro();
  };

  constructor(
    private canvas: HTMLCanvasElement,
    private cuerpo: Cuerpo,
    private ambiente: Ambiente = AMBIENTE_POR_DEFECTO
  ) {
    this.render = new Render(canvas, cuerpo, ambiente);
    this.esqueleto = new Esqueleto(cuerpo.json).usarPiel(cuerpo);
    this.matrices = new Float32Array(this.esqueleto.n * 16);
    if (ambiente.encuadre) this.camara.lente = ambiente.encuadre.lente;
    this.camara.conectar(canvas, () => {
      this.giro = null;
      this.marcarSucio();
    });
    canvas.addEventListener('webglcontextlost', this.alPerder);
    canvas.addEventListener('webglcontextrestored', this.alRecuperar);
    if (typeof ResizeObserver !== 'undefined') {
      this.observador = new ResizeObserver(() => this.marcarSucio());
      this.observador.observe(canvas);
    }
  }

  cargar(ejercicioDelCatalogo: Ejercicio3d, ritmo: Ritmo): void {
    const ejercicio = ejercicioParaCuerpo(ejercicioDelCatalogo, this.cuerpo.json);
    const mismoEjercicio = this.ejercicio === ejercicio;
    this.ejercicio = ejercicio;
    this.linea = lineaDeTiempo(ejercicio, ritmo);
    this.inclinaciones = new Float64Array(
      Math.max(1, Math.round(this.linea.duracion * MUESTRAS_POR_SEGUNDO))
    ).fill(NaN);
    this.tiempo = 0;
    tintesDe(this.cuerpo, ejercicio.musculos, this.tintes);
    // Cambiar solo el ritmo no le mueve la cámara a quien ya la acomodó.
    if (!mismoEjercicio) {
      this.giro = null;
      const recorrido = this.recorridoDe(ejercicio, this.linea);
      this.camaras = this.camarasDe(ejercicio, recorrido);
      // El decorado acompaña al ejercicio: su fondo queda detrás del cuerpo en la vista inicial,
      // y el piso se centra bajo el cuerpo y su aparato.
      this.giroDecorado = this.ambiente.decoradoGira ? ejercicio.camara.azimut * GRADOS : 0;
      this.centroDecorado = this.ambiente.decoradoGira
        ? centroEnElPiso(ejercicio, recorrido)
        : undefined;
      this.camara.fijar(this.camaraDe(this.vista) ?? this.camaras.movimiento);
      this.enfasis = this.vista === 'musculos' && this.camaras.musculos ? 1 : 0;
    }
    this.marcarSucio();
  }

  /**
   * Las cámaras del ejercicio. Si el ambiente pide encuadre automático, el ejercicio pone el
   * ángulo y acá se calcula desde dónde mirar para que el cuerpo ocupe lo pedido del cuadro
   * durante todo el movimiento.
   */
  private camarasDe(
    ej: Ejercicio3d,
    recorrido: V3[]
  ): { movimiento: Camara; musculos: Camara | null } {
    const enc = this.ambiente.encuadre;
    if (!enc) return { movimiento: ej.camara, musculos: ej.camaraMusculos ?? null };
    const aspecto = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight) || 1;
    const campo = this.camara.campoVertical(aspecto);
    return {
      movimiento: encuadrar(ej.camara, recorrido, campo, aspecto, enc.ocupa, enc.aireArriba),
      // La vista de músculos va más cerca: ahí lo que importa es el cuerpo, no el lugar.
      musculos: ej.camaraMusculos
        ? encuadrar(
            ej.camaraMusculos,
            recorrido,
            campo,
            aspecto,
            enc.ocupaMusculos,
            enc.aireArriba / 2
          )
        : null,
    };
  }

  /** Por dónde pasa el cuerpo en todo el movimiento: los extremos y la mitad de cada tramo. */
  private recorridoDe(ej: Ejercicio3d, linea: LineaDeTiempo): V3[] {
    if (!this.ambiente.encuadre && !this.ambiente.decoradoGira) return [];
    const puntos: V3[] = [];
    const extremos = ['coronilla', 'punta.L', 'punta.R', 'talon.L', 'talon.R'];
    for (const tramo of linea.tramos) {
      for (const t of [tramo.t0, (tramo.t0 + tramo.t1) / 2]) {
        const { fk } = evaluar(this.esqueleto, ej, posturaEn(ej, linea, t));
        for (const p of fk.pos) puntos.push([p[0], p[1], p[2]]);
        for (const nombre of extremos) puntos.push(this.esqueleto.puntoMundo(fk, nombre));
      }
    }
    return puntos;
  }

  private camaraDe(vista: Vista): Camara | null {
    if (!this.camaras) return null;
    return vista === 'musculos' ? this.camaras.musculos : this.camaras.movimiento;
  }

  /** Vuelve a la vista elegida (movimiento o músculos), de golpe. */
  reencuadrar(): void {
    this.giro = null;
    const destino = this.camaraDe(this.vista) ?? this.camaras?.movimiento;
    if (destino) this.camara.fijar(destino);
    this.enfasis = this.vista === 'musculos' && this.camaras?.musculos ? 1 : 0;
    this.marcarSucio();
  }

  /** Pasa a una vista de golpe, sin girar de a poco (para las capturas). */
  verVista(vista: Vista): void {
    this.vista = vista;
    this.reencuadrar();
  }

  /** Gira la cámara, de a poco, hacia la vista del movimiento o hacia la de los músculos. */
  mirar(vista: Vista): void {
    this.vista = vista;
    const hasta = this.camaraDe(vista);
    if (!hasta) return;
    this.giro = { desde: this.camara.leer(), hasta, inicio: 0 };
    this.marcarSucio();
  }

  get vistaActual(): Vista {
    return this.vista;
  }

  /** Avanza el giro de cámara según el reloj. Devuelve si todavía falta. */
  private avanzarGiro(reloj: number): boolean {
    const g = this.giro;
    if (!g) return false;
    if (g.inicio === 0) g.inicio = reloj;
    const x = Math.min(1, (reloj - g.inicio) / (SEGUNDOS_DE_GIRO * 1000));
    // Arranca y frena suave.
    const k = x * x * (3 - 2 * x);
    // El giro va por el camino más corto alrededor del cuerpo.
    const vuelta = ((((g.hasta.azimut - g.desde.azimut) % 360) + 540) % 360) - 180;
    const entre = (a: number, b: number): number => a + (b - a) * k;
    this.camara.fijar({
      azimut: g.desde.azimut + vuelta * k,
      elevacion: entre(g.desde.elevacion, g.hasta.elevacion),
      distancia: entre(g.desde.distancia, g.hasta.distancia),
      objetivo: [
        entre(g.desde.objetivo[0], g.hasta.objetivo[0]),
        entre(g.desde.objetivo[1], g.hasta.objetivo[1]),
        entre(g.desde.objetivo[2], g.hasta.objetivo[2]),
      ],
    });
    // La piel se apaga (o vuelve) al mismo paso que gira la cámara.
    this.enfasis = this.vista === 'musculos' ? k : 1 - k;
    if (x >= 1) this.giro = null;
    return this.giro !== null;
  }

  reproducir(): void {
    this.pausado = false;
    this.ultimoReloj = 0;
    this.pedirCuadro();
  }

  pausar(): void {
    this.pausado = true;
    this.marcarSucio();
  }

  alternar(): void {
    if (this.pausado) this.reproducir();
    else this.pausar();
  }

  /** Lleva la animación a un instante (en segundos) y la deja donde esté: pausada o corriendo. */
  irA(segundos: number): void {
    const d = this.linea?.duracion ?? 0;
    this.tiempo = d > 0 ? ((segundos % d) + d) % d : 0;
    this.marcarSucio();
  }

  verMusculos(ver: boolean): void {
    this.conMusculos = ver;
    this.marcarSucio();
  }

  fijarVelocidad(v: number): void {
    this.velocidad = v;
  }

  get estaPausado(): boolean {
    return this.pausado;
  }

  get tiempoActual(): number {
    return this.tiempo;
  }

  get duracion(): number {
    return this.linea?.duracion ?? 0;
  }

  /** El estado del cuerpo en el último cuadro dibujado (para comprobaciones y capturas). */
  get estadoActual(): Estado | null {
    return this.estado;
  }

  private marcarSucio(): void {
    this.sucio = true;
    this.pedirCuadro();
  }

  private pedirCuadro(): void {
    if (this.cuadroPedido || this.render.contextoPerdido()) return;
    this.cuadroPedido = requestAnimationFrame((reloj) => this.cuadro(reloj));
  }

  private cuadro(reloj: number): void {
    this.cuadroPedido = 0;
    if (!this.ejercicio || !this.linea) return;
    const corriendo = !this.pausado;
    if (corriendo) {
      if (this.ultimoReloj > 0) {
        // Si la pestaña estuvo dormida, no se salta de golpe: como mucho una décima de segundo.
        const dt = Math.min((reloj - this.ultimoReloj) / 1000, 0.1);
        this.tiempo = (this.tiempo + dt * this.velocidad) % this.linea.duracion;
        // Promedio que arranca en la primera medida (si arrancara en cero tardaría en decir la verdad).
        if (dt > 0) {
          this.cuadrosPorSegundo +=
            (1 / dt - this.cuadrosPorSegundo) * (this.cuadrosPorSegundo === 0 ? 1 : 0.05);
        }
      }
      this.ultimoReloj = reloj;
    }
    // El último paso del giro también mueve la cámara: ese cuadro se dibuja igual.
    const movioLaCamara = this.giro !== null;
    const girando = this.avanzarGiro(reloj);
    if (corriendo || this.sucio || movioLaCamara) {
      try {
        this.dibujarAhora();
      } catch (e: unknown) {
        this.pausado = true;
        this.alError(e instanceof Error ? e : new Error(String(e)));
        return;
      }
      this.sucio = false;
    }
    if (corriendo || girando) this.pedirCuadro();
  }

  /**
   * Buscar la inclinación que deja las correas tensas es lo más caro de cada cuadro. Como el
   * movimiento es un bucle, se resuelve una vez por muestra y después se interpola.
   */
  private inclinacionEn(t: number): number | undefined {
    const ej = this.ejercicio;
    const linea = this.linea;
    if (!ej || !linea) return undefined;
    const n = this.inclinaciones.length;
    const paso = linea.duracion / n;
    const en = (i: number): number => {
      const k = ((i % n) + n) % n;
      if (Number.isNaN(this.inclinaciones[k])) {
        this.inclinaciones[k] = inclinacionDe(
          this.esqueleto,
          ej,
          posturaEn(ej, linea, k * paso)
        ).inclinacion;
      }
      return this.inclinaciones[k];
    };
    const f = t / paso;
    const i = Math.floor(f);
    const a = en(i);
    return a + (en(i + 1) - a) * (f - i);
  }

  /**
   * Calcula y dibuja el instante actual, sin esperar al navegador (también lo usan las capturas).
   * `reloj` = milisegundos para la respiración. Si falta, respira con el reloj de verdad y solo
   * mientras reproduce.
   */
  dibujarAhora(reloj?: number): void {
    if (!this.ejercicio || !this.linea) return;
    const inicio = performance.now();
    const estado = evaluar(
      this.esqueleto,
      this.ejercicio,
      posturaEn(this.ejercicio, this.linea, this.tiempo),
      this.inclinacionEn(this.tiempo)
    );
    this.estado = estado;
    this.esqueleto.matricesDePiel(estado.fk, this.matrices);
    if (reloj !== undefined) this.respirar(reloj);
    else if (!this.pausado) this.respirar(inicio);
    const aspecto = this.render.ajustarTamano();
    this.render.dibujar({
      vista: this.camara.vista(),
      proyeccion: this.camara.proyeccion(aspecto),
      ojo: this.camara.ojo(),
      matricesDePiel: this.matrices,
      tintes: this.conMusculos ? this.tintes : SIN_TINTES,
      primitivas: primitivasDe(this.ejercicio, estado, this.ambiente.objetos),
      giroDecorado: this.giroDecorado,
      ...(this.centroDecorado ? { centroDecorado: this.centroDecorado } : {}),
      contactos: this.contactosDe(estado),
      puntosDelCuerpo: this.puntosDe(estado),
      enfasis: this.conMusculos ? this.enfasis : 0,
    });
    const ms = performance.now() - inicio;
    this.msPorCuadro += (ms - this.msPorCuadro) * (this.msPorCuadro === 0 ? 1 : 0.05);
    this.alCuadro({
      tiempo: this.tiempo,
      duracion: this.linea.duracion,
      tramo: tramoEn(this.linea, this.tiempo).tramo,
      pausado: this.pausado,
      msPorCuadro: this.msPorCuadro,
      cuadrosPorSegundo: this.cuadrosPorSegundo,
    });
  }

  /** Sombras de contacto: una mancha por cada parte del cuerpo que toca el piso o está por tocarlo. */
  private contactosDe(estado: Estado): Float32Array {
    const d = this.contactos.fill(0);
    const pide = this.ambiente.contactos;
    if (!pide) return d;
    const manchas: [number, number, number, number][] = [];
    for (const a of APOYOS_EN_EL_PISO) {
      const p = a.punto
        ? this.esqueleto.puntoMundo(estado.fk, a.punto)
        : estado.fk.pos[this.esqueleto.i(a.hueso ?? 'root')];
      const fuerza = pide.fuerza * (1 - Math.max(0, p[1] - a.grosor) / pide.altura);
      if (fuerza > 0.01) manchas.push([p[0], p[2], a.radio, fuerza]);
    }
    manchas.sort((a, b) => b[3] - a[3]);
    manchas.slice(0, MAX_CONTACTOS).forEach((m, i) => d.set(m, i * 4));
    return d;
  }

  /** Por dónde pasa el cuerpo: articulaciones y la mitad de cada tramo largo. */
  private puntosDe(estado: Estado): Float32Array {
    const d = this.puntosDelCuerpo;
    if (!this.ambiente.objetos.fantasma) return d;
    const pos = (nombre: string): V3 => estado.fk.pos[this.esqueleto.i(nombre)];
    let k = 0;
    for (const nombre of ARTICULACIONES) {
      d.set(pos(nombre), k);
      k += 3;
    }
    for (const [a, b] of TRAMOS_DEL_CUERPO) {
      const pa = pos(a);
      const pb = pos(b);
      d.set([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2], k);
      k += 3;
    }
    return d;
  }

  /**
   * Respiración: ensancha apenas el tórax, sobre todo hacia adelante. Toca solo la piel (las
   * matrices ya calculadas), no las articulaciones: manos y pies no se mueven de su apoyo.
   */
  private respirar(reloj: number): void {
    const pide = this.ambiente.respiracion;
    if (!pide) return;
    const onda = 0.5 - 0.5 * Math.cos((reloj / 1000 / pide.segundos) * 2 * Math.PI);
    for (const [nombre, parte] of HUESOS_QUE_RESPIRAN) {
      const i = this.esqueleto.i(nombre);
      const m = this.matrices.subarray(i * 16, i * 16 + 16);
      const eje = this.esqueleto.cabeza[i];
      // Escala en los ejes de reposo (x = ancho, z = fondo) alrededor del arranque del hueso.
      const ex = 1 + pide.amplitud * parte * onda * 0.4;
      const ez = 1 + pide.amplitud * parte * onda;
      const tx = eje[0] * (1 - ex);
      const tz = eje[2] * (1 - ez);
      for (let f = 0; f < 3; f++) {
        m[12 + f] += m[f] * tx + m[8 + f] * tz;
        m[f] *= ex;
        m[8 + f] *= ez;
      }
    }
  }

  cleanup(): void {
    cancelAnimationFrame(this.cuadroPedido);
    this.cuadroPedido = 0;
    this.observador?.disconnect();
    this.observador = null;
    this.canvas.removeEventListener('webglcontextlost', this.alPerder);
    this.canvas.removeEventListener('webglcontextrestored', this.alRecuperar);
    this.camara.cleanup();
    this.render.cleanup();
  }
}
