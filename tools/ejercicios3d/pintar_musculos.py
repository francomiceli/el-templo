#!/usr/bin/env python3
"""Pinta los músculos sobre la piel del cuerpo 3D, y le pone la ropa.

Lee un cuerpo recién generado por `generar_cuerpo.py` (`.json` + `.bin`) y escribe otro, listo
para el visor, que además trae:

- por cada vértice, hasta 4 músculos con su CAMPO DE DISTANCIA al borde: 0.5 = justo en el
  borde, más = adentro, menos = afuera, en una rampa lineal de ±R metros. El campo se interpola
  liso entre vértices y el visor corta por píxel en 0.5: el borde sale nítido a cualquier zoom,
  sin imágenes. (Guardar una intensidad difuminada, como al principio, dejaba manchas.)
- un «canal» por músculo, de modo que dos músculos vecinos nunca compartan canal: así el visor
  puede dejar una línea fina de piel entre ellos;
- el relieve de la malla (surcos y lomos) por vértice en dos escalas, y las normales realzadas,
  para que la luz marque los volúmenes sin costo al dibujar;
- la ropa de la variante (`ROPA`): la malla se alisa debajo, porque la tela es lisa, y las medidas
  quedan escritas en el `.json` para que el visor pinte la tela en el mismo lugar.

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

Uso (el cuerpo de entrada no se toca; no sirve repintar uno ya pintado, porque ya está alisado):
    python3 tools/ejercicios3d/pintar_musculos.py \
        --cuerpo <carpeta>/cuerpo-hombre-definido \
        --salida el-templo-admin/public/ejercicios3d/cuerpo-hombre
"""

import argparse
import json
import sys

import numpy as np

MAX_POR_VERTICE = 4
SIN_MUSCULO = 255
R = 0.035  # media rampa del campo, en metros
CANALES_MAX = 8  # los que entiende el sombreador (MAX_CANALES en render.ts)
REALCE_FINO = 0.5  # cuánto se exagera el detalle chico de las normales
REALCE_ANCHO = 2.0  # y el volumen de cada zona
EXP = 2.6  # forma de los músculos de brazos y piernas: 2 = elipse, más = más rectangular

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
        plano("xy", [(0, 1.34), (0.2, 1.28), (0.5, 1.15), (0.86, 1.1), (0.84, 1.0), (0.42, 0.95), (0, 1.05)], ATRAS, 0.0),
    ],
    # El romboides baja en diagonal de la columna al borde de la escápula (no es un rectángulo).
    "romboides": [
        plano("xy", [(0, 1.05), (0.42, 0.95), (0.52, 0.82), (0.45, 0.7), (0, 0.79)], ATRAS),
    ],
    "trap-inf": [
        plano("xy", [(0, 0.79), (0.45, 0.7), (0.3, 0.55), (0, 0.38)], ATRAS),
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



# Ropa pintada de cada variante, en metros sobre la pose de reposo. No es otra malla: es color
# sobre la piel (lo pinta el sombreador con estas mismas medidas, que viajan en el .json).
#   short:   desde y hasta qué altura.
#   arriba:  prenda de arriba. `banda` rodea el tronco (desde, hasta adelante); atrás sube hasta
#            `espalda`; `escote` es cuánto baja en el medio del pecho; `ancho` es el medio ancho
#            de la banda; `tira` = (distancia al medio, medio ancho, hasta qué altura sube);
#            `curva` = (cuánto se ensancha la tira al llegar a la banda, en qué alto lo hace):
#            con 0 la tira es un bretel recto, con más dibuja el cuello de una musculosa.
#            `sisa` = lo mismo pero solo hacia afuera (opcional): la curva del hombro a la axila.
#   alisado: bandas (desde, hasta, pasadas, liso) donde se borra el detalle de la malla. `liso`
#            es cuánto relieve se quita: 1 = tela gruesa, menos = tela pegada que deja ver la forma.
#   parche_pecho: reemplaza la punta de cada pecho por un parche liso (maniquí).
ROPA = {
    "hombre-definido": {
        "short": (0.64, 1.0),
        "arriba": {
            "prenda": "musculosa",
            "banda": (0.95, 1.32),
            "espalda": 1.4,
            "escote": 0.05,
            "ancho": 0.3,
            "tira": (0.085, 0.032, 1.466),
            "curva": (0.05, 0.08),
            "sisa": (0.13, 0.16),
        },
        "alisado": [(0.64, 1.0, 14, 1.0), (0.95, 1.4, 8, 0.5)],
    },
    "mujer-atletica": {
        "short": (0.62, 0.925),
        "arriba": {
            "prenda": "top",
            "banda": (1.06, 1.225),
            "espalda": 1.135,
            "escote": 0.035,
            "ancho": 0.178,
            "tira": (0.072, 0.017, 1.4),
            "curva": (0.0, 0.0),
        },
        "alisado": [(0.62, 0.925, 14, 1.0), (1.06, 1.225, 40, 1.0)],
        "parche_pecho": True,
    },
}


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
        if "musculoIdx" in a:
            sys.exit(f"ERROR: {base} ya está pintado (y alisado). Hay que partir del que escribe generar_cuerpo.py.")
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


def recortar_esquinas(puntos, corte):
    """Redondea un polígono cortando cada esquina a `corte` metros (o un tercio del lado)."""
    n = len(puntos)
    out = []
    for i in range(n):
        p = np.array(puntos[i])
        for q in (np.array(puntos[i - 1]), np.array(puntos[(i + 1) % n])):
            lado = np.linalg.norm(q - p)
            out.append(tuple(p + (q - p) * min(corte, lado / 3.0) / lado))
    return out


def campos_de_lado(c, lado):
    """{músculo: distancia con signo al borde, en metros (positiva adentro)} para un lado."""
    s = 1.0 if lado == "L" else -1.0
    pos = c.pos * np.array([s, 1.0, 1.0])
    normal = c.normal * np.array([s, 1.0, 1.0])
    hombro = c.cabeza("upperarm01.L")
    cadera = c.cabeza("upperleg01.L")
    ancho = hombro[0]
    alto = hombro[1] - cadera[1]
    escala = c.json["alturaM"] / 1.7304

    brazo = c.peso_de(HUESOS_BRAZO, "." + lado)
    pierna = c.peso_de(HUESOS_PIERNA, "." + lado)
    del_brazo = c.peso_de(("upperarm02", "lowerarm01", "lowerarm02", "wrist"), "." + lado)
    d_tronco = (0.45 - del_brazo) * 0.12
    d_lado = pos[:, 0]

    out = {}
    for nombre, zonas in MUSCULOS.items():
        total = np.full(c.n, -1.0)
        for z in zonas:
            if z["tipo"] == "plano":
                if z["ejes"] == "xy":
                    u, mu = pos[:, 0], ancho
                else:
                    u, mu = pos[:, 2], escala
                v = pos[:, 1] - cadera[1]
                # Los bordes sobre la línea media se llevan más allá: el corte lo hace `d_lado`.
                puntos = [((-0.08 if (z["ejes"] == "xy" and pu == 0) else pu * mu), pv * alto) for pu, pv in z["puntos"]]
                puntos = recortar_esquinas(recortar_esquinas(puntos, 0.03 * escala), 0.012 * escala)
                d = distancia_con_signo(puntos, u, v)
                d_mira = (normal @ np.array(z["mira"]) - z["umbral"]) * 0.10
                d = np.minimum(np.minimum(d, d_mira), np.minimum(d_tronco, d_lado))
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
                tc, th = (z["t0"] + z["t1"]) / 2.0, (z["t1"] - z["t0"]) / 2.0
                medio_m = th * largo
                st = np.abs(t - tc) / th
                if z["medio"] < 180:
                    ancho_m = np.radians(z["medio"]) * np.maximum(dist, 0.02)
                    sa = dif / z["medio"]
                    pa, pt = sa**EXP, st**EXP
                    rho = (pa + pt) ** (1.0 / EXP)
                    # Cuánto mide una unidad de `rho` en metros: el ancho cerca de los lados, el largo en las puntas.
                    paso = (pa * ancho_m + pt * medio_m) / (pa + pt + 1e-9)
                    d = (1.0 - rho) * paso
                else:
                    d = (1.0 - st) * medio_m
                es_brazo = z["desde"].startswith(("upperarm", "lowerarm"))
                pertenece = brazo + c.peso_de(("shoulder01",), "." + lado) if es_brazo else pierna
                d = np.minimum(d, np.minimum(z["radio"] - dist, (pertenece - 0.42) * 0.12))
            total = np.maximum(total, d)
        out[nombre] = total
    return out


def vecinos(c, tri):
    """Lista de vecinos por vértice, uniendo antes los vértices repetidos en la misma posición."""
    clave = np.round(c.pos * 1e5).astype(np.int64)
    _, rep = np.unique(clave, axis=0, return_inverse=True)
    rep = rep.reshape(-1)
    pares = set()
    for a, b, d in rep[tri]:
        for x, y in ((a, b), (b, d), (d, a)):
            if x != y:
                pares.add((min(x, y), max(x, y)))
    pares = np.array(sorted(pares))
    return rep, pares


def malla_soldada(c, tri):
    rep, pares = vecinos(c, tri)
    m = rep.max() + 1
    grado = np.zeros(m)
    np.add.at(grado, pares[:, 0], 1)
    np.add.at(grado, pares[:, 1], 1)
    grado = np.maximum(grado, 1)

    def promedio(x):
        s = np.zeros_like(x)
        np.add.at(s, pares[:, 0], x[pares[:, 1]])
        np.add.at(s, pares[:, 1], x[pares[:, 0]])
        return s / (grado[:, None] if x.ndim == 2 else grado)

    return rep, pares, m, promedio


def zona_de_ropa(c, ropa):
    """Por vértice, solo en el tronco: 0 = piel … 1 = bajo una banda de alisado; cuántas pasadas pide; y cuánto relieve pierde."""
    brazos = sum(c.peso_de(HUESOS_BRAZO, "." + lado) for lado in ("L", "R"))
    tronco = np.clip((0.6 - brazos) / 0.3, 0.0, 1.0)
    zona = np.zeros(c.n)
    pasadas = np.zeros(c.n)
    liso = np.zeros(c.n)
    y = c.pos[:, 1]
    for y0, y1, veces, cuanto in ropa["alisado"] if ropa else []:
        dentro = np.clip((y - y0) / 0.02 + 0.5, 0, 1) * np.clip((y1 - y) / 0.02 + 0.5, 0, 1) * tronco
        zona = np.maximum(zona, dentro)
        pasadas = np.maximum(pasadas, dentro * veces)
        liso = np.maximum(liso, dentro * cuanto)
    return zona, pasadas, liso


def alisar_bajo_la_ropa(c, tri, ropa):
    """La ropa es tela lisa: bajo las bandas de alisado se borran los detalles chicos de la malla."""
    rep, pares, m, promedio = malla_soldada(c, tri)
    pos = np.zeros((m, 3))
    pos[rep] = c.pos
    zona, pasadas, _ = zona_de_ropa(c, ropa)
    z = np.zeros(m)
    np.maximum.at(z, rep, zona)
    p = np.zeros(m)
    np.maximum.at(p, rep, pasadas)
    for k in range(int(np.ceil(p.max()))):
        activo = z * (p > k)
        pos = pos + 0.5 * activo[:, None] * (promedio(pos) - pos)
    if ropa and ropa.get("parche_pecho"):
        # Frente del pecho: la punta de cada lado se reemplaza por un parche liso (maniquí).
        y0, y1 = ropa["arriba"]["banda"]
        for lado in (1.0, -1.0):
            cand = (pos[:, 1] > y0) & (pos[:, 1] < y1) & (pos[:, 0] * lado > 0.03) & (z > 0.5)
            punta = pos[np.where(cand)[0][np.argmax(pos[cand, 2])]]
            parche = (np.linalg.norm(pos - punta, axis=1) < 0.026).astype(float)
            for _ in range(600):
                pos = pos + 0.5 * parche[:, None] * (promedio(pos) - pos)
    c.pos = pos[rep]
    return int((zona > 0.5).sum())


def relieve(c, tri):
    """Relieve por vértice en dos escalas, −1 (lomo) … +1 (surco)."""
    rep, pares = vecinos(c, tri)
    m = rep.max() + 1
    pos = np.zeros((m, 3))
    nor = np.zeros((m, 3))
    np.add.at(nor, rep, c.normal)
    pos[rep] = c.pos
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    grado = np.zeros(m)
    np.add.at(grado, pares[:, 0], 1)
    np.add.at(grado, pares[:, 1], 1)
    grado = np.maximum(grado, 1)

    def promedio(x):
        s = np.zeros_like(x)
        np.add.at(s, pares[:, 0], x[pares[:, 1]])
        np.add.at(s, pares[:, 1], x[pares[:, 0]])
        return s / (grado[:, None] if x.ndim == 2 else grado)

    largo = np.zeros(m)
    lon = np.linalg.norm(pos[pares[:, 0]] - pos[pares[:, 1]], axis=1)
    np.add.at(largo, pares[:, 0], lon)
    np.add.at(largo, pares[:, 1], lon)
    largo /= grado
    # Curvatura media aproximada: cuánto quedan los vecinos por encima del vértice, a lo largo de la normal.
    curv = np.einsum("ij,ij->i", promedio(pos) - pos, nor) / np.maximum(largo, 1e-6)

    def suavizar(x, veces):
        for _ in range(veces):
            x = 0.5 * x + 0.5 * promedio(x)
        return x

    def normalizar(x, veces_sigma):
        return np.clip(x / (veces_sigma * x.std()), -1.0, 1.0)

    fino = normalizar(suavizar(curv, 2), 2.2)
    # La escala ancha junta la curvatura de una zona: canal de la columna, entre pectorales, pliegues.
    ancho = normalizar(suavizar(curv, 14), 2.2)
    # Normales realzadas: se exagera la diferencia entre la normal y su versión alisada, en dos
    # escalas. La luz marca más los volúmenes sin costo al dibujar (es la misma normal, retocada).
    n4 = suavizar(nor, 4)
    n20 = suavizar(n4, 16)
    realzada = nor + REALCE_FINO * (nor - n4) + REALCE_ANCHO * (n4 - n20)
    realzada /= np.maximum(np.linalg.norm(realzada, axis=1, keepdims=True), 1e-9)
    return fino[rep], ancho[rep], realzada[rep], float(np.median(lon)), float(np.percentile(lon, 95))


def canales(tri, idx8, peso8, cuantos, piso=0.2):
    """Asigna un canal a cada músculo: dos músculos que se acercan en un mismo triángulo no lo comparten.

    Solo cuentan los que en ese triángulo pasan de `piso` (cerca del borde o adentro): más lejos,
    que dos músculos compartan canal no cambia el dibujo.
    """
    vecino = [set() for _ in range(cuantos)]
    ids = np.where(peso8 >= round(piso * 255), idx8, SIN_MUSCULO)
    por_tri = ids[tri].reshape(len(tri), -1)
    for fila in np.unique(np.sort(por_tri, axis=1), axis=0):
        ms = [int(x) for x in set(fila.tolist()) if x != SIN_MUSCULO]
        for a in ms:
            vecino[a].update(x for x in ms if x != a)
    canal = [-1] * cuantos
    # DSATUR: se pinta primero el que tiene más canales distintos ya ocupados alrededor.
    while -1 in canal:
        i = max(
            (k for k in range(cuantos) if canal[k] < 0),
            key=lambda k: (len({canal[j] for j in vecino[k] if canal[j] >= 0}), len(vecino[k])),
        )
        usados = {canal[j] for j in vecino[i]}
        canal[i] = next(k for k in range(64) if k not in usados)
    return canal, vecino


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cuerpo", required=True, help="cuerpo recién generado, sin extensión (no se toca)")
    ap.add_argument("--salida", required=True, help="cuerpo pintado, sin extensión (se escriben el .json y el .bin)")
    args = ap.parse_args()

    c = Cuerpo(args.cuerpo)
    a = c.json["atributos"]
    tri = np.frombuffer(c.bin, np.uint16, a["indices"]["cantidad"], a["indices"]["offset"]).reshape(-1, 3).astype(np.int64)

    ropa = ROPA.get(c.json["variante"])
    alisados = alisar_bajo_la_ropa(c, tri, ropa)
    # Las normales se recalculan sobre la malla alisada.
    v0, v1, v2 = c.pos[tri[:, 0]], c.pos[tri[:, 1]], c.pos[tri[:, 2]]
    cara = np.cross(v1 - v0, v2 - v0)
    nueva = np.zeros_like(c.pos)
    for k in range(3):
        np.add.at(nueva, tri[:, k], cara)
    nueva /= np.maximum(np.linalg.norm(nueva, axis=1, keepdims=True), 1e-12)
    zona_ropa, _, liso = zona_de_ropa(c, ropa)
    c.normal = np.where(zona_ropa[:, None] > 0, nueva, c.normal)

    nombres, capas = [], []
    por_lado = {lado: campos_de_lado(c, lado) for lado in ("L", "R")}
    for musculo in MUSCULOS:
        for lado in ("L", "R"):
            nombres.append(f"{musculo}.{lado}")
            capas.append(por_lado[lado][musculo])
    if len(nombres) >= SIN_MUSCULO:
        sys.exit("ERROR: demasiados músculos para guardar el índice en un byte")
    dist = np.stack(capas, axis=1)
    campo = np.clip(0.5 + dist / (2.0 * R), 0.0, 1.0)

    orden = np.argsort(-campo, axis=1)[:, :MAX_POR_VERTICE]
    elegidos = np.take_along_axis(campo, orden, axis=1)
    peso8 = np.round(elegidos * 255).astype(np.uint8)
    idx8 = np.where(peso8 > 0, orden, SIN_MUSCULO).astype(np.uint8)
    perdidos = (campo > 0.004).sum(axis=1) > MAX_POR_VERTICE
    peor = np.sort(campo, axis=1)[:, -(MAX_POR_VERTICE + 1)].max()

    canal, vecino = canales(tri, idx8, peso8, len(nombres))
    fino, ancho_r, realzada, mediana, p95 = relieve(c, tri)
    # Bajo la ropa se quita relieve y realce, según qué tan lisa sea la tela.
    normal_lisa = c.normal / np.maximum(np.linalg.norm(c.normal, axis=1, keepdims=True), 1e-12)
    realzada = realzada * (1 - liso[:, None]) + normal_lisa * liso[:, None]
    realzada /= np.maximum(np.linalg.norm(realzada, axis=1, keepdims=True), 1e-12)
    fino = fino * (1 - liso)
    ancho_r = ancho_r * (1 - liso)

    cuerpo_bin = bytearray(c.bin)
    o_p = a["posicion"]["offset"]
    cuerpo_bin[o_p : o_p + c.n * 12] = c.pos.astype("<f4").tobytes()
    o_n = a["normal"]["offset"]
    cuerpo_bin[o_n : o_n + c.n * 12] = realzada.astype("<f4").tobytes()
    rel8 = np.stack([np.round((fino * 0.5 + 0.5) * 255), np.round((ancho_r * 0.5 + 0.5) * 255)], axis=1).astype(np.uint8)

    relleno = (-len(cuerpo_bin)) % 4
    partes = [idx8.tobytes(), peso8.tobytes(), rel8.tobytes()]
    partes[2] += b"\0" * ((-len(partes[2])) % 4)
    o = len(cuerpo_bin) + relleno
    a["musculoIdx"] = {"offset": o, "componentes": 4, "tipo": "u8"}
    a["musculoPeso"] = {"offset": o + c.n * 4, "componentes": 4, "tipo": "u8"}
    a["relieve"] = {"offset": o + c.n * 8, "componentes": 2, "tipo": "u8"}
    c.json["musculos"] = nombres
    c.json["canales"] = canal
    c.json["campoR"] = R
    if ropa:
        c.json["ropa"] = {"short": ropa["short"], "arriba": ropa["arriba"]}
    with open(args.salida + ".bin", "wb") as f:
        f.write(bytes(cuerpo_bin) + b"\0" * relleno + b"".join(partes))
    with open(args.salida + ".json", "w", encoding="utf-8") as f:
        json.dump(c.json, f, ensure_ascii=False, separators=(",", ":"))

    print(f"{c.json['variante']}: {len(nombres)} músculos; lados de la malla: mediana {mediana * 1000:.1f} mm, 95 % bajo {p95 * 1000:.1f} mm")
    print(f"vértices bajo la ropa (alisados): {alisados}" if ropa else "variante sin ropa definida en ROPA: no se alisa nada")
    print(f"canales usados: {max(canal) + 1} (máximo {CANALES_MAX}); vecinos por músculo: hasta {max(len(v) for v in vecino)}")
    print(f"vértices con más de {MAX_POR_VERTICE} músculos cerca: {int(perdidos.sum())}; campo más alto descartado: {peor:.2f}")
    vacios = [n for i, n in enumerate(nombres) if (campo[:, i] > 0.5).sum() == 0]
    if vacios:
        sys.exit(f"ERROR: músculos sin ningún vértice adentro: {vacios}")
    if max(canal) + 1 > CANALES_MAX:
        sys.exit("ERROR: hacen falta más canales de los que usa el sombreador")


if __name__ == "__main__":
    main()
