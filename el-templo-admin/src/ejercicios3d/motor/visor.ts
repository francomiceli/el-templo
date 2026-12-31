/**
 * El visor: junta cuerpo, ejercicio, cámara y dibujo, y lleva el tiempo de la animación.
 * No depende de Vue: el componente lo crea, le pasa el lienzo y llama a `cleanup()` al salir.
 */

import type { Camara, Ejercicio3d, Ritmo } from '../tipos';
import { ejercicioParaCuerpo } from './adaptar';
import { type Ambiente, NICHO_DE_MUSEO } from './ambiente';
import { CamaraOrbital } from './camara';
import type { Cuerpo } from './cuerpo';
import { primitivasDe } from './escena';
import { Esqueleto } from './esqueleto';
import { tintesDe } from './musculos';
import { MAX_MUSCULOS, Render } from './render';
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
    private ambiente: Ambiente = NICHO_DE_MUSEO
  ) {
    this.render = new Render(canvas, cuerpo, ambiente);
    this.esqueleto = new Esqueleto(cuerpo.json).usarPiel(cuerpo);
    this.matrices = new Float32Array(this.esqueleto.n * 16);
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
      this.camara.fijar(this.camaraDe(this.vista) ?? ejercicio.camara);
    }
    this.marcarSucio();
  }

  private camaraDe(vista: Vista): Camara | null {
    if (!this.ejercicio) return null;
    return vista === 'musculos' ? (this.ejercicio.camaraMusculos ?? null) : this.ejercicio.camara;
  }

  /** Vuelve a la vista elegida (movimiento o músculos), de golpe. */
  reencuadrar(): void {
    this.giro = null;
    const destino = this.camaraDe(this.vista) ?? this.ejercicio?.camara;
    if (destino) this.camara.fijar(destino);
    this.marcarSucio();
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

  /** Calcula y dibuja el instante actual, sin esperar al navegador (también lo usan las capturas). */
  dibujarAhora(): void {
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
    const aspecto = this.render.ajustarTamano();
    this.render.dibujar({
      vista: this.camara.vista(),
      proyeccion: this.camara.proyeccion(aspecto),
      ojo: this.camara.ojo(),
      matricesDePiel: this.matrices,
      tintes: this.conMusculos ? this.tintes : SIN_TINTES,
      primitivas: primitivasDe(this.ejercicio, estado, this.ambiente.objetos),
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
