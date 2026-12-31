#!/usr/bin/env python3
"""Pinta los músculos sobre la piel del cuerpo 3D.

Lee `cuerpo.json` + `cuerpo.bin` (los que escribe `generar_cuerpo.py`) y les agrega, por cada
vértice, hasta 4 músculos con su intensidad (0..255). El visor después tiñe cada músculo con
el color de su rol en el ejercicio.

Cada músculo se describe en la pose de reposo, una sola vez para el lado izquierdo (el derecho
es el espejo), con dos tipos de zona:

- `plano`: un polígono dibujado sobre el cuerpo visto de atrás/adelante (ejes x, y) o de costado
  (ejes z, y), que solo toma la piel que mira hacia ese lado. Sirve para el tronco.
- `sector`: una franja alrededor de un hueso (brazo, antebrazo, muslo, pierna), entre dos
  alturas del hueso y dentro de un ángulo (0 = adelante, 90 = afuera, 180 = atrás, −90 = adentro).

Las medidas del tronco van normalizadas para que sirvan en cualquier variante del cuerpo:
x = 1 es el ancho de la articulación del hombro, y = 0 es la cadera, y = 1 es el hombro.

Los músculos profundos que no tienen zona en la piel (manguito, psoas, cuadrado lumbar) no se
pintan: el visor los muestra solo en la lista escrita.

Uso:
    python3 tools/ejercicios3d/pintar_musculos.py --cuerpo el-templo-admin/public/ejercicios3d/cuerpo
"""

import argparse
import json
import sys

import numpy as np

MAX_POR_VERTICE = 4
SIN_MUSCULO = 255
DIFUMINADO_M = 0.016  # borde suave de las zonas planas, en metros
DIFUMINADO_GRADOS = 12.0
DIFUMINADO_LARGO = 0.05  # fracción del largo del hueso

ATRAS = (0.0, 0.0, -1.0)
ADELANTE = (0.0, 0.0, 1.0)
AFUERA = (1.0, 0.0, 0.0)


def plano(ejes, puntos, mira, umbral=0.15):
    return {"tipo": "plano", "ejes": ejes, "puntos": puntos, "mira": mira, "umbral": umbral}


def sector(desde, hasta, t0, t1, centro, medio, radio):
    return {
        "tipo": "sector",
        "desde": desde,
        "hasta": hasta,
        "t0": t0,
        "t1": t1,
        "centro": centro,
        "medio": medio,
        "radio": radio,
    }


BRAZO = ("upperarm01.L", "lowerarm01.L")
ANTEBRAZO = ("lowerarm01.L", "wrist.L")
MUSLO = ("upperleg01.L", "lowerleg01.L")
PIERNA = ("lowerleg01.L", "foot.L")

# Ids de `el-templo-api/src/modules/anatomy/content/musculos.ts`.
MUSCULOS = {
    # ── Espalda ──
    "trap-sup": [
        plano("xy", [(0, 1.34), (0.2, 1.28), (0.5, 1.15), (0.86, 1.1), (0.84, 1.0), (0.4, 0.99), (0, 1.0)], ATRAS, 0.0),
    ],
    "romboides": [
        plano("xy", [(0, 1.0), (0.44, 0.99), (0.52, 0.82), (0.44, 0.71), (0, 0.74)], ATRAS),
    ],
    "trap-inf": [
        plano("xy", [(0, 0.74), (0.42, 0.71), (0.22, 0.52), (0, 0.4)], ATRAS),
    ],
    "redondo": [
        plano("xy", [(0.56, 0.9), (0.98, 0.95), (1.02, 0.8), (0.56, 0.72)], ATRAS),
    ],
    "dorsal": [
        plano(
            "xy",
            [(0.46, 0.68), (0.96, 0.79), (1.02, 0.7), (0.9, 0.45), (0.74, 0.24), (0.46, 0.11), (0.2, 0.11), (0.22, 0.42), (0.38, 0.6)],
            ATRAS,
        ),
        plano("zy", [(-0.1, 0.4), (-0.1, 0.8), (0.0, 0.76), (0.0, 0.45)], AFUERA, 0.3),
    ],
    "erectores": [
        plano("xy", [(0.0, 0.0), (0.18, 0.0), (0.2, 0.36), (0.17, 0.52), (0.0, 0.52)], ATRAS),
    ],
    # ── Pecho y abdomen ──
    "pectoral": [
        plano("xy", [(0.03, 0.99), (0.5, 1.03), (0.9, 0.96), (0.97, 0.8), (0.6, 0.66), (0.03, 0.68)], ADELANTE),
    ],
    "serrato": [
        plano("zy", [(0.0, 0.58), (0.0, 0.8), (0.1, 0.72), (0.1, 0.56)], AFUERA, 0.35),
    ],
    "recto-abd": [
        plano("xy", [(0, 0.64), (0.3, 0.64), (0.3, 0.06), (0.17, -0.08), (0, -0.1)], ADELANTE),
    ],
    "oblicuos": [
        plano("xy", [(0.33, 0.6), (0.76, 0.55), (0.82, 0.12), (0.56, 0.02), (0.33, 0.06)], ADELANTE, 0.05),
        plano("zy", [(-0.02, 0.14), (-0.02, 0.55), (0.11, 0.55), (0.11, 0.12)], AFUERA, 0.35),
    ],
    # ── Hombro y brazo ──
    "delt-ant": [sector(*BRAZO, -0.22, 0.42, 25, 45, 0.13)],
    "delt-post": [sector(*BRAZO, -0.22, 0.42, 160, 50, 0.13)],
    "biceps": [sector(*BRAZO, 0.3, 0.93, -15, 60, 0.09)],
    "braquial": [sector(*BRAZO, 0.55, 0.96, 80, 28, 0.09)],
    "triceps": [sector(*BRAZO, 0.22, 0.93, 180, 68, 0.09)],
    "antebrazo": [sector(*ANTEBRAZO, 0.03, 0.7, 0, 180, 0.07)],
    # ── Cadera y pierna ──
    "gluteo-mayor": [
        plano("xy", [(0.04, 0.03), (0.55, 0.1), (0.93, 0.0), (0.96, -0.18), (0.7, -0.3), (0.25, -0.3), (0.04, -0.2)], ATRAS, 0.1),
    ],
    "gluteo-medio": [
        plano("zy", [(-0.07, -0.02), (-0.07, 0.13), (0.04, 0.13), (0.04, -0.02)], AFUERA, 0.3),
    ],
    "recto-fem": [sector(*MUSLO, 0.1, 0.86, 0, 27, 0.15)],
    "vastos": [sector(*MUSLO, 0.3, 0.95, 62, 38, 0.15), sector(*MUSLO, 0.62, 0.97, -45, 28, 0.15)],
    "aductores": [sector(*MUSLO, 0.06, 0.7, -105, 42, 0.15)],
    "isquios": [sector(*MUSLO, 0.2, 0.95, 180, 58, 0.15)],
    "gemelo": [sector(*PIERNA, 0.05, 0.5, 180, 75, 0.1)],
    "soleo": [sector(*PIERNA, 0.5, 0.8, 180, 70, 0.1)],
    "tibial": [sector(*PIERNA, 0.08, 0.75, 35, 33, 0.1)],
}

HUESOS_BRAZO = ("upperarm01", "upperarm02", "lowerarm01", "lowerarm02", "wrist")
HUESOS_PIERNA = ("upperleg01", "upperleg02", "lowerleg01", "lowerleg02", "foot")


def escalon(a, b, x):
    """Escalón suave: 0 antes de `a`, 1 después de `b`."""
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def distancia_con_signo(puntos, px, py):
    """Distancia a un polígono (positiva adentro), para cada punto."""
    n = len(puntos)
    dentro = np.zeros(px.shape, dtype=bool)
    minima = np.full(px.shape, np.inf)
    for i in range(n):
        ax, ay = puntos[i]
        bx, by = puntos[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        t = np.clip(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey), 0.0, 1.0)
        minima = np.minimum(minima, np.hypot(px - (ax + t * ex), py - (ay + t * ey)))
        cruza = (ay > py) != (by > py)
        with np.errstate(divide="ignore", invalid="ignore"):
            x_en = ax + (py - ay) * ex / np.where(ey == 0, 1e-12, ey)
        dentro ^= cruza & (px < x_en)
    return np.where(dentro, minima, -minima)


class Cuerpo:
    def __init__(self, base):
        self.base = base
        with open(base + ".json", encoding="utf-8") as f:
            self.json = json.load(f)
        with open(base + ".bin", "rb") as f:
            self.bin = f.read()
        a = self.json["atributos"]
        # Si ya estaba pintado, se descarta lo anterior: el script se puede correr las veces que haga falta.
        if "musculoIdx" in a:
            self.bin = self.bin[: a["musculoIdx"]["offset"]]
            del a["musculoIdx"], a["musculoPeso"]
        n = self.json["vertices"]
        self.n = n
        self.pos = np.frombuffer(self.bin, np.float32, n * 3, a["posicion"]["offset"]).reshape(n, 3).astype(np.float64)
        self.normal = np.frombuffer(self.bin, np.float32, n * 3, a["normal"]["offset"]).reshape(n, 3).astype(np.float64)
        idx = np.frombuffer(self.bin, np.uint8, n * 4, a["huesoIdx"]["offset"]).reshape(n, 4)
        peso = np.frombuffer(self.bin, np.uint8, n * 4, a["huesoPeso"]["offset"]).reshape(n, 4) / 255.0
        self.nombres = [h["nombre"] for h in self.json["huesos"]]
        self.peso_por_hueso = np.zeros((n, len(self.nombres)))
        for k in range(4):
            np.add.at(self.peso_por_hueso, (np.arange(n), idx[:, k]), peso[:, k])

    def cabeza(self, nombre):
        return np.array(self.json["huesos"][self.nombres.index(nombre)]["cabeza"], dtype=np.float64)

    def peso_de(self, huesos, sufijo):
        cols = [self.nombres.index(h + sufijo) for h in huesos]
        return self.peso_por_hueso[:, cols].sum(axis=1)


def pintar_lado(c, lado):
    """Devuelve {musculo: intensidad por vértice} para un lado ('L' o 'R')."""
    s = 1.0 if lado == "L" else -1.0
    # Todo se calcula como si fuera el lado izquierdo: el derecho se espeja en x.
    pos = c.pos * np.array([s, 1.0, 1.0])
    normal = c.normal * np.array([s, 1.0, 1.0])
    hombro = c.cabeza("upperarm01.L")
    cadera = c.cabeza("upperleg01.L")
    ancho = hombro[0]
    alto = hombro[1] - cadera[1]
    escala = c.json["alturaM"] / 1.7304
    xn = pos[:, 0] / ancho
    yn = (pos[:, 1] - cadera[1]) / alto
    zm = pos[:, 2] / escala

    de_este_lado = escalon(-0.004, 0.004, pos[:, 0])
    brazo = c.peso_de(HUESOS_BRAZO, "." + lado)
    pierna = c.peso_de(HUESOS_PIERNA, "." + lado)
    # El tronco: todo lo que no es brazo (el glúteo sí cuenta, aunque lo mueva el muslo).
    en_tronco = escalon(0.6, 0.3, c.peso_de(("upperarm02", "lowerarm01", "lowerarm02", "wrist"), "." + lado))

    out = {}
    for nombre, zonas in MUSCULOS.items():
        total = np.zeros(c.n)
        for z in zonas:
            if z["tipo"] == "plano":
                if z["ejes"] == "xy":
                    u, v = xn, yn
                    metros_u, metros_v = ancho, alto
                else:
                    u, v = zm, yn
                    metros_u, metros_v = escala, alto
                puntos = [(pu * metros_u, pv * metros_v) for pu, pv in z["puntos"]]
                d = distancia_con_signo(puntos, u * metros_u, v * metros_v)
                w = escalon(-DIFUMINADO_M, DIFUMINADO_M, d)
                mira = normal @ np.array(z["mira"])
                w = w * escalon(z["umbral"] - 0.2, z["umbral"] + 0.2, mira) * en_tronco * de_este_lado
            else:
                a = c.cabeza(z["desde"])
                b = c.cabeza(z["hasta"])
                eje = b - a
                largo = np.linalg.norm(eje)
                eje = eje / largo
                r = pos - a
                t = (r @ eje) / largo
                perp = r - np.outer(r @ eje, eje)
                dist = np.linalg.norm(perp, axis=1)
                adelante = np.array(ADELANTE) - eje * eje[2]
                adelante /= np.linalg.norm(adelante)
                afuera = -np.cross(eje, adelante)
                angulo = np.degrees(np.arctan2(perp @ afuera, perp @ adelante))
                dif = np.abs((angulo - z["centro"] + 180.0) % 360.0 - 180.0)
                w = escalon(z["medio"] + DIFUMINADO_GRADOS, z["medio"] - DIFUMINADO_GRADOS, dif) if z["medio"] < 180 else np.ones(c.n)
                w = w * escalon(z["t0"] - DIFUMINADO_LARGO, z["t0"] + DIFUMINADO_LARGO, t)
                w = w * escalon(z["t1"] + DIFUMINADO_LARGO, z["t1"] - DIFUMINADO_LARGO, t)
                w = w * (dist < z["radio"])
                es_brazo = z["desde"].startswith(("upperarm", "lowerarm"))
                pertenece = brazo + c.peso_de(("shoulder01",), "." + lado) if es_brazo else pierna
                w = w * escalon(0.25, 0.6, pertenece)
            total = np.maximum(total, w)
        out[nombre] = total
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cuerpo", required=True, help="ruta del cuerpo sin extensión (se reescriben el .json y el .bin)")
    args = ap.parse_args()

    c = Cuerpo(args.cuerpo)
    nombres = []
    capas = []
    for musculo in MUSCULOS:
        for lado in ("L", "R"):
            nombres.append(f"{musculo}.{lado}")
    por_lado = {lado: pintar_lado(c, lado) for lado in ("L", "R")}
    for nombre in nombres:
        musculo, lado = nombre.rsplit(".", 1)
        capas.append(por_lado[lado][musculo])
    pesos = np.stack(capas, axis=1)  # vértices × músculos

    if len(nombres) >= SIN_MUSCULO:
        sys.exit("demasiados músculos para un índice de 8 bits")

    orden = np.argsort(-pesos, axis=1)[:, :MAX_POR_VERTICE]
    elegidos = np.take_along_axis(pesos, orden, axis=1)
    peso8 = np.round(elegidos * 255).astype(np.uint8)
    idx8 = np.where(peso8 > 0, orden, SIN_MUSCULO).astype(np.uint8)

    perdidos = int(((pesos > 0.02).sum(axis=1) > MAX_POR_VERTICE).sum())
    a = c.json["atributos"]
    base = len(c.bin)
    relleno = (-base) % 4
    salida = c.bin + b"\0" * relleno + idx8.tobytes() + peso8.tobytes()
    a["musculoIdx"] = {"offset": base + relleno, "componentes": 4, "tipo": "u8"}
    a["musculoPeso"] = {"offset": base + relleno + c.n * 4, "componentes": 4, "tipo": "u8"}
    c.json["musculos"] = nombres

    with open(args.cuerpo + ".bin", "wb") as f:
        f.write(salida)
    with open(args.cuerpo + ".json", "w", encoding="utf-8") as f:
        json.dump(c.json, f, ensure_ascii=False, separators=(",", ":"))

    print(f"{len(nombres)} músculos (con lado) sobre {c.n} vértices; binario de {len(salida)} bytes")
    for i, nombre in enumerate(nombres):
        if nombre.endswith(".L"):
            der = pesos[:, i + 1]
            print(f"  {nombre[:-2]:14s} vértices izq {int((pesos[:, i] > 0.5).sum()):4d}  der {int((der > 0.5).sum()):4d}")
    print(f"vértices con más de {MAX_POR_VERTICE} músculos (se guardan los {MAX_POR_VERTICE} más fuertes): {perdidos}")
    vacios = [n for i, n in enumerate(nombres) if (pesos[:, i] > 0.5).sum() == 0]
    if vacios:
        sys.exit(f"ERROR: músculos sin ningún vértice: {vacios}")


if __name__ == "__main__":
    main()
