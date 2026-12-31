/**
 * El visor: junta cuerpo, ejercicio, cámara y dibujo, y lleva el tiempo de la animación.
 * No depende de Vue: el componente lo crea, le pasa el lienzo y llama a `cleanup()` al salir.
 */

import type { Ejercicio3d, Ritmo } from '../tipos';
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

const SIN_TINTES = new Float32Array(MAX_MUSCULOS * 4);
/** Cada cuánto se guarda la inclinación ya resuelta (entre medio se interpola). */
const MUESTRAS_POR_SEGUNDO = 60;

export class Visor {
  readonly camara = new CamaraOrbital();
  private render: Render;
  private esqueleto: Esqueleto;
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
    private cuerpo: Cuerpo
  ) {
    this.render = new Render(canvas, cuerpo);
    this.esqueleto = new Esqueleto(cuerpo.json);
    this.matrices = new Float32Array(this.esqueleto.n * 16);
    this.camara.conectar(canvas, () => this.marcarSucio());
    canvas.addEventListener('webglcontextlost', this.alPerder);
    canvas.addEventListener('webglcontextrestored', this.alRecuperar);
    if (typeof ResizeObserver !== 'undefined') {
      this.observador = new ResizeObserver(() => this.marcarSucio());
      this.observador.observe(canvas);
    }
  }

  cargar(ejercicio: Ejercicio3d, ritmo: Ritmo): void {
    const mismoEjercicio = this.ejercicio === ejercicio;
    this.ejercicio = ejercicio;
    this.linea = lineaDeTiempo(ejercicio, ritmo);
    this.inclinaciones = new Float64Array(
      Math.max(1, Math.round(this.linea.duracion * MUESTRAS_POR_SEGUNDO))
    ).fill(NaN);
    this.tiempo = 0;
    tintesDe(this.cuerpo, ejercicio.musculos, this.tintes);
    // Cambiar solo el ritmo no le mueve la cámara a quien ya la acomodó.
    if (!mismoEjercicio) this.camara.fijar(ejercicio.camara);
    this.marcarSucio();
  }

  reencuadrar(): void {
    if (this.ejercicio) this.camara.fijar(this.ejercicio.camara);
    this.marcarSucio();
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
    if (corriendo || this.sucio) {
      try {
        this.dibujarAhora();
      } catch (e: unknown) {
        this.pausado = true;
        this.alError(e instanceof Error ? e : new Error(String(e)));
        return;
      }
      this.sucio = false;
    }
    if (corriendo) this.pedirCuadro();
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
      primitivas: primitivasDe(this.ejercicio, estado),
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
