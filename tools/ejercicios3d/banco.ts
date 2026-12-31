/**
 * Página del banco de capturas: dibuja un ejercicio en un instante (o una tira de instantes)
 * para sacarle fotos o armar un video sin abrir la app. La arma y la usa `capturar.py`.
 *
 * Parámetros en el `#` de la dirección: ej, ritmo, t (segundos) o p (postura), az, el, d,
 * ox, oy, oz (cámara), sin=1 (sin músculos), amb=nicho (el ambiente viejo), vista=musculos.
 * Para una tira: tira=<cuántos>, t0, dt, cols, lado.
 */

import { EJERCICIOS_3D } from "../../el-templo-admin/src/ejercicios3d/ejercicios/index";
import {
  type CuerpoJson,
  leerCuerpo,
} from "../../el-templo-admin/src/ejercicios3d/motor/cuerpo";
import {
  NICHO_DE_MUSEO,
  ROTONDA_DEL_TEMPLO,
} from "../../el-templo-admin/src/ejercicios3d/motor/ambiente";
import { lineaDeTiempo } from "../../el-templo-admin/src/ejercicios3d/motor/resolver";
import { Visor } from "../../el-templo-admin/src/ejercicios3d/motor/visor";
import type { Ritmo } from "../../el-templo-admin/src/ejercicios3d/tipos";

declare const CUERPO_JSON: CuerpoJson;
declare const CUERPO_B64: string;

const h = new URLSearchParams(location.hash.slice(1));
const num = (clave: string, defecto: number): number =>
  h.has(clave) ? Number(h.get(clave)) : defecto;

function principal(): void {
  const bin = Uint8Array.from(atob(CUERPO_B64), (c) => c.charCodeAt(0)).buffer;
  const cuerpo = leerCuerpo(CUERPO_JSON, bin);
  const ej = EJERCICIOS_3D[h.get("ej") ?? Object.keys(EJERCICIOS_3D)[0]];
  if (!ej) throw new Error(`No existe el ejercicio «${h.get("ej")}»`);
  const ritmo = (h.get("ritmo") ?? "CON") as Ritmo;
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  const ambiente =
    h.get("amb") === "nicho" ? NICHO_DE_MUSEO : ROTONDA_DEL_TEMPLO;
  // El lienzo es transparente donde no hay escena: el fondo lo pone la página, como en la app.
  canvas.style.background = ambiente.fondoCss;
  const tira = num("tira", 0);
  const lado = num("lado", 480);
  if (tira > 0 || h.has("tomas")) {
    canvas.style.width = `${lado}px`;
    canvas.style.height = `${lado}px`;
  }

  const visor = new Visor(canvas, cuerpo, ambiente);
  visor.pausar();
  visor.cargar(ej, ritmo);
  if (h.get("vista") === "musculos") visor.verVista("musculos");
  const c = visor.camara;
  c.fijar({
    azimut: num("az", c.azimut),
    elevacion: num("el", c.elevacion),
    distancia: num("d", c.distancia),
    objetivo: [
      num("ox", c.objetivo[0]),
      num("oy", c.objetivo[1]),
      num("oz", c.objetivo[2]),
    ],
  });
  if (h.get("sin") === "1") visor.verMusculos(false);

  // Una postura por nombre = el instante en que termina la primera fase que llega a ella.
  const tiempoDe = (postura: string): number => {
    if (postura === ej.inicio) return 0;
    const tramo = lineaDeTiempo(ej, ritmo).tramos.find(
      (x) => x.fase.hasta === postura,
    );
    if (!tramo) throw new Error(`Ninguna fase llega a la postura «${postura}»`);
    return tramo.t1;
  };
  const t = h.has("p") ? tiempoDe(h.get("p") as string) : num("t", 0);

  // Hoja de revisión: varias tomas en una sola captura. Cada toma es `postura:azimut:elevación`
  // o `@segundos:azimut:elevación`, separadas por `|`.
  const tomas = (h.get("tomas") ?? "").split("|").filter((x) => x !== "");

  if (tira === 0 && tomas.length === 0) {
    visor.irA(t);
    visor.dibujarAhora();
    return;
  }

  const cols = num("cols", 4);
  const grilla = document.createElement("div");
  grilla.style.cssText = `display:grid;grid-template-columns:repeat(${cols},${lado}px);position:absolute;left:0;top:0`;
  document.body.appendChild(grilla);
  const cuantas = tomas.length > 0 ? tomas.length : tira;
  for (let i = 0; i < cuantas; i++) {
    if (tomas.length > 0) {
      const [donde, az, el] = tomas[i].split(":");
      visor.irA(
        donde.startsWith("@") ? Number(donde.slice(1)) : tiempoDe(donde),
      );
      c.fijar({
        azimut: Number(az),
        elevacion: Number(el),
        distancia: c.distancia,
        objetivo: c.objetivo,
      });
      visor.dibujarAhora();
    } else {
      // En un video el cuerpo respira al paso del propio video.
      const instante = num("t0", 0) + i * num("dt", 1 / 30);
      visor.irA(instante);
      visor.dibujarAhora(instante * 1000);
    }
    const copia = document.createElement("canvas");
    copia.width = lado;
    copia.height = lado;
    // La regla de estilo de la página estira todo `canvas` a pantalla completa: acá no.
    copia.style.cssText = `width:${lado}px;height:${lado}px;background:${ambiente.fondoCss}`;
    copia.getContext("2d")?.drawImage(canvas, 0, 0, lado, lado);
    grilla.appendChild(copia);
  }
  canvas.style.visibility = "hidden";
}

try {
  principal();
  document.title = "ok";
} catch (e: unknown) {
  const pre = document.createElement("pre");
  pre.style.cssText =
    "color:#fff;white-space:pre-wrap;position:absolute;left:0;top:0";
  pre.textContent =
    e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
  document.body.appendChild(pre);
}
