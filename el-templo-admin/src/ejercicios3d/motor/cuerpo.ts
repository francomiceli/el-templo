/**
 * Lectura del archivo del cuerpo (`cuerpo.json` + `cuerpo.bin`), generado por
 * `tools/ejercicios3d/generar_cuerpo.py` a partir de la malla hm08 de MakeHuman (CC0).
 */

import type { V3 } from './mate';

interface Atributo {
  offset: number;
  componentes: number;
  tipo: 'f32' | 'u8' | 'u16';
  cantidad?: number;
}

export interface HuesoJson {
  nombre: string;
  padre: number;
  cabeza: V3;
  cola: V3;
}

export interface CuerpoJson {
  version: number;
  variante: string;
  origen: { fuente: string; licencia: string };
  vertices: number;
  triangulos: number;
  alturaM: number;
  atributos: Record<string, Atributo>;
  huesos: HuesoJson[];
  puntos: Record<string, { hueso: string; pos: V3 }>;
  /** Ids de músculos, en el orden de los índices de `musculoIdx` (lo agrega `pintar_musculos.py`). */
  musculos?: string[];
}

export interface Cuerpo {
  json: CuerpoJson;
  posicion: Float32Array;
  normal: Float32Array;
  huesoIdx: Uint8Array;
  huesoPeso: Uint8Array;
  indices: Uint16Array;
  /** Hasta 4 músculos por vértice (índice sobre `json.musculos`; 255 = ninguno). */
  musculoIdx: Uint8Array | null;
  musculoPeso: Uint8Array | null;
}

export function leerCuerpo(json: CuerpoJson, buffer: ArrayBuffer): Cuerpo {
  const n = json.vertices;
  const a = json.atributos;
  const requerido = (nombre: string): Atributo => {
    const at = a[nombre];
    if (!at) throw new Error(`cuerpo: falta el atributo «${nombre}»`);
    return at;
  };
  const u8 = (nombre: string): Uint8Array | null => {
    const at = a[nombre];
    return at ? new Uint8Array(buffer, at.offset, n * at.componentes) : null;
  };
  const idx = requerido('indices');
  return {
    json,
    posicion: new Float32Array(buffer, requerido('posicion').offset, n * 3),
    normal: new Float32Array(buffer, requerido('normal').offset, n * 3),
    huesoIdx: new Uint8Array(buffer, requerido('huesoIdx').offset, n * 4),
    huesoPeso: new Uint8Array(buffer, requerido('huesoPeso').offset, n * 4),
    indices: new Uint16Array(buffer, idx.offset, idx.cantidad ?? json.triangulos * 3),
    musculoIdx: u8('musculoIdx'),
    musculoPeso: u8('musculoPeso'),
  };
}

export async function cargarCuerpo(urlBase: string): Promise<Cuerpo> {
  const [rJson, rBin] = await Promise.all([fetch(`${urlBase}.json`), fetch(`${urlBase}.bin`)]);
  if (!rJson.ok || !rBin.ok) {
    throw new Error(`No se pudo cargar el cuerpo 3D (${rJson.status} / ${rBin.status})`);
  }
  const json = (await rJson.json()) as CuerpoJson;
  return leerCuerpo(json, await rBin.arrayBuffer());
}

const compartidos = new Map<string, Promise<Cuerpo>>();

/** Como `cargarCuerpo`, pero una sola descarga por dirección para toda la app. */
export function cuerpoCompartido(urlBase: string): Promise<Cuerpo> {
  let pedido = compartidos.get(urlBase);
  if (!pedido) {
    pedido = cargarCuerpo(urlBase);
    compartidos.set(urlBase, pedido);
    // Si falla, no se guarda el error: el próximo intento vuelve a pedirlo.
    pedido.catch(() => compartidos.delete(urlBase));
  }
  return pedido;
}
