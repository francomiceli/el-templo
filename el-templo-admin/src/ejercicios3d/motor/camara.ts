/**
 * Cámara que gira alrededor del cuerpo: girar (un dedo o arrastrar), acercar (pellizco o rueda)
 * y desplazar (dos dedos, o arrastrar con Shift o con el botón derecho).
 */

import type { Camara } from '../tipos';
import {
  GRADOS,
  type M4,
  type V3,
  acotar,
  cruz,
  escalar,
  m4Mirar,
  m4Perspectiva,
  normalizar,
  punto,
  sumar,
} from './mate';

const ELEVACION_MIN = -75;
const ELEVACION_MAX = 85;
const DISTANCIA_MIN = 0.7;
const DISTANCIA_MAX = 7;
/** Hasta dónde se puede desplazar el punto que mira la cámara, para no perder al cuerpo. */
const OBJETIVO_MIN: V3 = [-1.5, 0.15, -2.5];
const OBJETIVO_MAX: V3 = [1.5, 2.4, 2.5];
/** El piso es macizo: el ojo nunca baja de esta altura (desde abajo solo se vería el piso). */
const OJO_ALTURA_MIN = 0.12;
/** Campo visual de fábrica, en grados. Las distancias y los topes de arriba están pensados para este. */
const LENTE_NORMAL = 35;

/** Cuánto del ancho del cuadro puede ocupar el cuerpo cuando lo que manda es el ancho (acostado). */
const ANCHO_MAXIMO = 0.86;
const PASADAS_DE_ENCUADRE = 5;

/**
 * Encuadre automático: desde el ángulo de `base`, a qué distancia y mirando a dónde hay que
 * poner la cámara para que `puntos` (el cuerpo a lo largo de todo el movimiento) ocupe `ocupa`
 * del alto del cuadro, con `aireArriba` del alto libre por encima.
 */
export function encuadrar(
  base: Camara,
  puntos: V3[],
  campoVertical: number,
  aspecto: number,
  ocupa: number,
  aireArriba: number
): Camara {
  if (puntos.length === 0) return base;
  const az = base.azimut * GRADOS;
  const el = base.elevacion * GRADOS;
  const ce = Math.cos(el);
  // Ejes de la cámara: z hacia el ojo, x a la derecha de la pantalla, y hacia arriba.
  const z: V3 = [ce * Math.sin(az), Math.sin(el), ce * Math.cos(az)];
  const x = normalizar(cruz([0, 1, 0], z), [1, 0, 0]);
  const y = cruz(z, x);
  // Medio alto del cuadro, en «tangentes»: lo que mide en pantalla un objeto a un metro del ojo.
  const medio = Math.tan(campoVertical / 2);
  let objetivo: V3 = [...base.objetivo];
  let distancia = base.distancia;
  // Lo que está más cerca del ojo se ve más grande, así que no se resuelve de una: se mide cómo
  // queda el cuerpo en pantalla, se corrige la cámara y se vuelve a medir.
  for (let pasada = 0; pasada < PASADAS_DE_ENCUADRE; pasada++) {
    const ojo = sumar(objetivo, escalar(z, distancia));
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of puntos) {
      const r: V3 = [p[0] - ojo[0], p[1] - ojo[1], p[2] - ojo[2]];
      const fondo = Math.max(0.05, -punto(r, z));
      const px = punto(r, x) / fondo;
      const py = punto(r, y) / fondo;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
    }
    // Cuánto más grande (o más chico) de lo pedido se ve: manda el alto, salvo que no entre a lo ancho.
    const k = Math.max(
      (y1 - y0) / (ocupa * 2 * medio),
      (x1 - x0) / (ANCHO_MAXIMO * 2 * medio * aspecto)
    );
    // Lo que sobra del alto se reparte arriba y abajo en la misma proporción que con el cuerpo parado.
    const sobra = 2 * medio - (y1 - y0) / k;
    const topeBuscado = medio - sobra * (aireArriba / (1 - ocupa));
    const correrX = (x0 + x1) / 2;
    const correrY = y1 - topeBuscado * k;
    objetivo = sumar(
      objetivo,
      sumar(escalar(x, correrX * distancia), escalar(y, correrY * distancia))
    );
    distancia *= k;
  }
  return { azimut: base.azimut, elevacion: base.elevacion, distancia, objetivo };
}

export class CamaraOrbital {
  azimut = 0;
  elevacion = 10;
  distancia = 3.5;
  objetivo: V3 = [0, 1, 0];
  /** Campo visual en grados. Más chico = lente más cerrada (menos deformación, cámara más lejos). */
  lente = LENTE_NORMAL;

  private punteros = new Map<number, { x: number; y: number }>();
  private separacionAnterior = 0;
  private centroAnterior = { x: 0, y: 0 };
  private elemento: HTMLElement | null = null;
  private alCambiar: () => void = () => {};
  private escuchas: [string, EventListener, AddEventListenerOptions?][] = [];

  fijar(c: Camara): void {
    this.azimut = c.azimut;
    this.elevacion = c.elevacion;
    this.distancia = c.distancia;
    this.objetivo = [c.objetivo[0], c.objetivo[1], c.objetivo[2]];
    this.limitar();
  }

  leer(): Camara {
    return {
      azimut: this.azimut,
      elevacion: this.elevacion,
      distancia: this.distancia,
      objetivo: [this.objetivo[0], this.objetivo[1], this.objetivo[2]],
    };
  }

  private limitar(): void {
    this.elevacion = acotar(this.elevacion, ELEVACION_MIN, ELEVACION_MAX);
    // Con una lente más cerrada, la misma toma se hace desde más lejos: los topes se corren igual.
    const k = Math.tan((LENTE_NORMAL * GRADOS) / 2) / Math.tan((this.lente * GRADOS) / 2);
    this.distancia = acotar(this.distancia, DISTANCIA_MIN * k, DISTANCIA_MAX * k);
    for (const i of [0, 1, 2] as const) {
      this.objetivo[i] = acotar(this.objetivo[i], OBJETIVO_MIN[i], OBJETIVO_MAX[i]);
    }
    // Mirando desde abajo, la elevación se frena cuando el ojo llega casi al piso.
    const seno = (OJO_ALTURA_MIN - this.objetivo[1]) / this.distancia;
    this.elevacion = Math.max(this.elevacion, Math.asin(acotar(seno, -1, 1)) / GRADOS);
  }

  /** Posición del ojo. Azimut 0 = de frente al cuerpo (que mira a +Z). */
  ojo(): V3 {
    const az = this.azimut * GRADOS;
    const el = this.elevacion * GRADOS;
    const ce = Math.cos(el);
    return [
      this.objetivo[0] + this.distancia * ce * Math.sin(az),
      this.objetivo[1] + this.distancia * Math.sin(el),
      this.objetivo[2] + this.distancia * ce * Math.cos(az),
    ];
  }

  vista(): M4 {
    return m4Mirar(this.ojo(), this.objetivo);
  }

  /** Campo visual vertical, en radianes. En pantallas angostas se abre para que el cuerpo entre igual. */
  campoVertical(aspecto: number): number {
    const campo = this.lente * GRADOS;
    const fov = aspecto < 1 ? 2 * Math.atan(Math.tan(campo / 2) / aspecto) : campo;
    return Math.min(fov, 80 * GRADOS);
  }

  proyeccion(aspecto: number): M4 {
    return m4Perspectiva(this.campoVertical(aspecto), aspecto, 0.05, 60);
  }

  private desplazar(dx: number, dy: number): void {
    // Mueve el objetivo en el plano de la pantalla.
    const az = this.azimut * GRADOS;
    const el = this.elevacion * GRADOS;
    const derecha: V3 = [Math.cos(az), 0, -Math.sin(az)];
    const arriba: V3 = [-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az)];
    const k = this.distancia * 0.0016;
    for (const i of [0, 1, 2] as const) {
      this.objetivo[i] += (-dx * derecha[i] + dy * arriba[i]) * k;
    }
  }

  /** Empieza a escuchar gestos sobre `elemento`. `alCambiar` se llama en cada movimiento. */
  conectar(elemento: HTMLElement, alCambiar: () => void): void {
    this.cleanup();
    this.elemento = elemento;
    this.alCambiar = alCambiar;
    elemento.style.touchAction = 'none';

    const escuchar = (
      tipo: string,
      fn: (e: Event) => void,
      opciones?: AddEventListenerOptions
    ): void => {
      elemento.addEventListener(tipo, fn, opciones);
      this.escuchas.push([tipo, fn, opciones]);
    };

    escuchar('pointerdown', (ev) => {
      const e = ev as PointerEvent;
      elemento.setPointerCapture(e.pointerId);
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.recordarDosDedos();
    });

    escuchar('pointermove', (ev) => {
      const e = ev as PointerEvent;
      const previo = this.punteros.get(e.pointerId);
      if (!previo) return;
      const dx = e.clientX - previo.x;
      const dy = e.clientY - previo.y;
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.punteros.size === 1) {
        if (e.shiftKey || (e.buttons & 2) !== 0) {
          this.desplazar(dx, dy);
        } else {
          this.azimut -= dx * 0.4;
          this.elevacion += dy * 0.4;
        }
      } else if (this.punteros.size === 2) {
        const { separacion, centro } = this.dosDedos();
        if (this.separacionAnterior > 0 && separacion > 0) {
          this.distancia *= this.separacionAnterior / separacion;
        }
        this.desplazar(centro.x - this.centroAnterior.x, centro.y - this.centroAnterior.y);
        this.separacionAnterior = separacion;
        this.centroAnterior = centro;
      }
      this.limitar();
      this.alCambiar();
    });

    const soltar = (ev: Event): void => {
      this.punteros.delete((ev as PointerEvent).pointerId);
      this.recordarDosDedos();
    };
    escuchar('pointerup', soltar);
    escuchar('pointercancel', soltar);

    escuchar(
      'wheel',
      (ev) => {
        const e = ev as WheelEvent;
        e.preventDefault();
        this.distancia *= Math.exp(e.deltaY * 0.0012);
        this.limitar();
        this.alCambiar();
      },
      { passive: false }
    );
    escuchar('contextmenu', (ev) => ev.preventDefault());
  }

  private dosDedos(): { separacion: number; centro: { x: number; y: number } } {
    const [a, b] = [...this.punteros.values()];
    if (!a || !b) return { separacion: 0, centro: { x: 0, y: 0 } };
    return {
      separacion: Math.hypot(a.x - b.x, a.y - b.y),
      centro: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  private recordarDosDedos(): void {
    const { separacion, centro } = this.dosDedos();
    this.separacionAnterior = separacion;
    this.centroAnterior = centro;
  }

  cleanup(): void {
    if (this.elemento) {
      for (const [tipo, fn, opciones] of this.escuchas) {
        this.elemento.removeEventListener(tipo, fn, opciones);
      }
    }
    this.escuchas = [];
    this.punteros.clear();
    this.elemento = null;
  }
}
