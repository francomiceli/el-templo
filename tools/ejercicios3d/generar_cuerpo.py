#!/usr/bin/env python3
"""Genera el "cuerpo con esqueleto" del visor 3D a partir de los datos de MakeHuman.

Uso:
    python3 generar_cuerpo.py --datos <mpfb/data> --salida <dir> --variante <nombre>|todas
"""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

ESCALA = 0.1  # decímetros -> metros
VERTICES_CUERPO = 13380  # los vértices 0..13379 son el cuerpo, el resto es auxiliar
TOLERANCIA_SIMETRIA = 0.002
INFLUENCIAS = 4
LADOS = ("L", "R")
OJOS = ("helper-l-eye", "helper-r-eye")


def _targets_base(sexo):
    etnias = ("african", "asian", "caucasian")
    return [(f"macrodetails/{e}-{sexo}-young", 1 / 3) for e in etnias]


VARIANTES = {
    "hombre": _targets_base("male"),
    "mujer": _targets_base("female"),
    "hombre-atletico": _targets_base("male")
    + [("macrodetails/universal-male-young-maxmuscle-averageweight", 0.5)],
    # Las dos que usa el visor: más tono muscular, para que el volumen se lea con la luz.
    "hombre-definido": _targets_base("male")
    + [
        ("macrodetails/universal-male-young-maxmuscle-averageweight", 0.8),
        ("macrodetails/universal-male-young-maxmuscle-minweight", 0.45),
    ],
    "mujer-atletica": _targets_base("female")
    + [
        ("macrodetails/universal-female-young-maxmuscle-averageweight", 0.5),
        ("macrodetails/universal-female-young-maxmuscle-minweight", 0.3),
    ],
}

HUESOS_CENTRALES = [
    "root",
    "spine05",
    "spine04",
    "spine03",
    "spine02",
    "spine01",
    "neck01",
    "neck02",
    "neck03",
    "head",
]

HUESOS_LATERALES = (
    ["clavicle", "shoulder01", "upperarm01", "upperarm02", "lowerarm01", "lowerarm02", "wrist"]
    + [f"metacarpal{i}" for i in range(1, 5)]
    + [f"finger{d}-{f}" for d in range(1, 6) for f in range(1, 4)]
    + ["pelvis", "upperleg01", "upperleg02", "lowerleg01", "lowerleg02", "foot"]
)

CONSERVADOS = set(HUESOS_CENTRALES) | {f"{h}.{l}" for h in HUESOS_LATERALES for l in LADOS}


# ---------------------------------------------------------------- lectura


def leer_json(ruta):
    with open(ruta, encoding="utf-8") as archivo:
        return json.load(archivo)


def leer_obj(ruta):
    """Devuelve (vértices Nx3 en decímetros, lista de caras como listas de índices)."""
    vertices, caras = [], []
    with open(ruta, encoding="utf-8") as archivo:
        for linea in archivo:
            partes = linea.split()
            if not partes:
                continue
            if partes[0] == "v":
                vertices.append([float(x) for x in partes[1:4]])
            elif partes[0] == "f":
                caras.append([int(p.split("/")[0]) - 1 for p in partes[1:]])
    return np.array(vertices, dtype=np.float64), caras


def aplicar_target(vertices, ruta, factor):
    """Suma sobre `vertices` los desplazamientos de un .target.gz, escalados."""
    with gzip.open(ruta, "rt", encoding="utf-8") as archivo:
        for linea in archivo:
            partes = linea.split()
            if not partes or partes[0].startswith("#"):
                continue
            indice = int(partes[0])
            if not 0 <= indice < len(vertices):
                raise ValueError(f"{ruta.name}: índice de vértice fuera de rango ({indice})")
            vertices[indice] += factor * np.array([float(x) for x in partes[1:4]])


def indices_grupo(grupos, nombre):
    return [i for inicio, fin in grupos[nombre] for i in range(inicio, fin + 1)]


def cargar_datos(carpeta):
    vertices, caras = leer_obj(carpeta / "3dobjs" / "base.obj")
    return {
        "carpeta": carpeta,
        "vertices": vertices,
        "caras": caras,
        "grupos": leer_json(carpeta / "mesh_metadata" / "basemesh_vertex_groups.json"),
        "rig": leer_json(carpeta / "rigs" / "standard" / "rig.default.json"),
        "pesos": leer_json(carpeta / "rigs" / "standard" / "weights.default.json")["weights"],
    }


def deformar(datos, targets):
    """Vértices (todos, incluidos helpers y cubos) con los targets aplicados."""
    vertices = datos["vertices"].copy()
    for nombre, factor in targets:
        aplicar_target(vertices, datos["carpeta"] / "targets" / f"{nombre}.target.gz", factor)
    return vertices


# ---------------------------------------------------------------- esqueleto


def posicion_extremo(extremo, vertices, grupos):
    """Posición de la cabeza o cola de un hueso según su estrategia."""
    estrategia = extremo["strategy"]
    if estrategia == "CUBE":
        return vertices[indices_grupo(grupos, extremo["cube_name"])].mean(axis=0)
    if estrategia == "MEAN":
        return vertices[extremo["vertex_indices"]].mean(axis=0)
    if estrategia == "VERTEX":
        return vertices[extremo["vertex_index"]].copy()
    raise ValueError(f"Estrategia desconocida: {estrategia}")


def extremos_rig(rig, vertices, grupos):
    """hueso -> (cabeza, cola) para todos los huesos del rig original."""
    return {
        nombre: tuple(posicion_extremo(h[e], vertices, grupos) for e in ("head", "tail"))
        for nombre, h in rig.items()
    }


def es_dedo_pie(nombre):
    return nombre.startswith("toe") and nombre[-2:] in (".L", ".R")


def destino_hueso(nombre, rig):
    """Hueso reducido que hereda el peso de `nombre`."""
    actual = nombre
    while actual:
        if es_dedo_pie(actual):
            return f"toes{actual[-2:]}"
        if actual in CONSERVADOS:
            return actual
        actual = rig[actual]["parent"]
    raise ValueError(f"El hueso {nombre} no tiene ningún ancestro conservado")


def hueso_dedos(lado, extremos):
    """Cabeza y cola del hueso fusionado `toes.<lado>`."""
    cabezas, colas = [], []
    for dedo in range(1, 6):
        falanges = sorted(
            (n for n in extremos if n.startswith(f"toe{dedo}-") and n.endswith(f".{lado}")),
            key=lambda n: int(n.split("-")[1].split(".")[0]),
        )
        cabezas.append(extremos[falanges[0]][0])
        colas.append(extremos[falanges[-1]][1])
    return np.mean(cabezas, axis=0), np.mean(colas, axis=0)


def esqueleto_reducido(rig, extremos):
    """Lista ordenada (padres antes que hijos) de huesos reducidos."""
    huesos = {}
    for nombre in CONSERVADOS:
        padre = rig[nombre]["parent"]
        huesos[nombre] = {
            "padre": destino_hueso(padre, rig) if padre else None,
            "cabeza": extremos[nombre][0],
            "cola": extremos[nombre][1],
        }
    for lado in LADOS:
        cabeza, cola = hueso_dedos(lado, extremos)
        huesos[f"toes.{lado}"] = {"padre": f"foot.{lado}", "cabeza": cabeza, "cola": cola}
    return ordenar_huesos(huesos)


def ordenar_huesos(huesos):
    hijos = {}
    for nombre, hueso in huesos.items():
        hijos.setdefault(hueso["padre"], []).append(nombre)
    orden, pila = [], sorted(hijos[None], reverse=True)
    while pila:
        nombre = pila.pop()
        orden.append(nombre)
        pila.extend(sorted(hijos.get(nombre, []), reverse=True))
    if len(orden) != len(huesos):
        raise ValueError("Hay huesos sin conexión con la raíz")
    indice = {n: i for i, n in enumerate(orden)}
    return [
        {
            "nombre": n,
            "padre": indice[huesos[n]["padre"]] if huesos[n]["padre"] else -1,
            "cabeza": huesos[n]["cabeza"],
            "cola": huesos[n]["cola"],
        }
        for n in orden
    ]


# ---------------------------------------------------------------- malla


def construir_malla(datos):
    """Selecciona cuerpo + ojos, triangula y reindexa.

    Devuelve (índices originales usados, triángulos Mx3 sobre los índices nuevos).
    """
    # Una cara entra si todos sus vértices son del cuerpo o de un mismo globo ocular
    conjuntos = [set(range(VERTICES_CUERPO))]
    conjuntos += [set(indices_grupo(datos["grupos"], g)) for g in OJOS]
    triangulos = []
    for cara in datos["caras"]:
        if any(conjunto.issuperset(cara) for conjunto in conjuntos):
            triangulos.extend([cara[0], cara[i], cara[i + 1]] for i in range(1, len(cara) - 1))
    triangulos = np.array(triangulos, dtype=np.int64)
    usados, nuevos = np.unique(triangulos, return_inverse=True)
    return usados, nuevos.reshape(-1, 3)


def volumen_con_signo(posiciones, triangulos):
    """Positivo si las caras están orientadas hacia afuera (antihorario)."""
    a, b, c = (posiciones[triangulos[:, i]] for i in range(3))
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6)


def normales_suaves(posiciones, triangulos):
    """Normales por vértice ponderadas por área (el producto cruz ya mide 2 × área)."""
    a, b, c = (posiciones[triangulos[:, i]] for i in range(3))
    por_cara = np.cross(b - a, c - a)
    normales = np.zeros_like(posiciones)
    for i in range(3):
        np.add.at(normales, triangulos[:, i], por_cara)
    largos = np.linalg.norm(normales, axis=1, keepdims=True)
    degeneradas = largos[:, 0] < 1e-12
    normales[degeneradas] = (0.0, 1.0, 0.0)
    largos[degeneradas] = 1.0
    return normales / largos


# ---------------------------------------------------------------- pesos


def pesos_reducidos(datos, nombres):
    """Matriz (vértices originales × huesos reducidos) y cantidad de influencias originales."""
    indice = {n: i for i, n in enumerate(nombres)}
    total = len(datos["vertices"])
    matriz = np.zeros((total, len(nombres)))
    originales = np.zeros(total, dtype=np.int64)
    for hueso, lista in datos["pesos"].items():
        destino = indice[destino_hueso(hueso, datos["rig"])]
        for vertice, peso in lista:
            if peso > 0:
                matriz[int(vertice), destino] += peso
                originales[int(vertice)] += 1
    return matriz, originales


def cuantizar(pesos):
    """Cuantiza filas que suman 1 a bytes que suman exactamente 255 (restos mayores)."""
    escalados = pesos * 255
    enteros = np.floor(escalados).astype(np.int64)
    faltan = 255 - enteros.sum(axis=1)
    orden = np.argsort(-(escalados - enteros), axis=1, kind="stable")
    rango = np.argsort(orden, axis=1)
    return (enteros + (rango < faltan[:, None])).astype(np.uint8)


def pesos_de_piel(datos, nombres, usados):
    """(huesoIdx Nx4, huesoPeso Nx4, estadísticas) para los vértices de la malla."""
    matriz, originales = pesos_reducidos(datos, nombres)
    matriz, originales = matriz[usados], originales[usados]
    cabeza = nombres.index("head")

    es_ojo = np.isin(usados, [i for g in OJOS for i in indices_grupo(datos["grupos"], g)])
    sin_peso = (matriz.sum(axis=1) <= 0) & ~es_ojo
    ojos_sin_peso = int(((matriz.sum(axis=1) <= 0) & es_ojo).sum())
    a_la_cabeza = sin_peso | es_ojo
    matriz[a_la_cabeza] = 0
    matriz[a_la_cabeza, cabeza] = 1

    matriz /= matriz.sum(axis=1, keepdims=True)
    mejores = np.argsort(-matriz, axis=1, kind="stable")[:, :INFLUENCIAS]
    recortados = np.take_along_axis(matriz, mejores, axis=1)
    descartado = 1 - recortados.sum(axis=1)
    bytes_peso = cuantizar(recortados / recortados.sum(axis=1, keepdims=True))
    indices = np.where(bytes_peso > 0, mejores, 0).astype(np.uint8)

    estadisticas = {
        "sin_peso": int(sin_peso.sum()),
        "ojos_sin_peso_original": ojos_sin_peso,
        "mas_de_4_original": int((originales > INFLUENCIAS).sum()),
        "mas_de_4_reducido": int(((matriz > 0).sum(axis=1) > INFLUENCIAS).sum()),
        "descarte_maximo": float(descartado.max()),
    }
    return indices, bytes_peso, estadisticas


# ---------------------------------------------------------------- puntos


def puntos_de_referencia(posiciones, usados, idx, peso, huesos):
    """Puntos de apoyo y referencia sobre la malla ya deformada."""
    numero = {h["nombre"]: i for i, h in enumerate(huesos)}
    cabezas = {h["nombre"]: h["cabeza"] for h in huesos}
    es_cuerpo = usados < VERTICES_CUERPO
    # idx/peso vienen ordenados de mayor a menor: la columna 0 es el hueso dominante
    dominante = np.where(peso[:, 0] > 0, idx[:, 0].astype(np.int64), -1)
    puntos = {}

    def agregar(nombre, hueso, pos):
        puntos[nombre] = {"hueso": hueso, "pos": np.asarray(pos, dtype=np.float64)}

    for lado in LADOS:
        pie, dedos, muneca = f"foot.{lado}", f"toes.{lado}", f"wrist.{lado}"

        del_pie = posiciones[es_cuerpo & (dominante == numero[pie])]
        atras = del_pie[np.argsort(del_pie[:, 2], kind="stable")]
        atras = atras[: max(1, round(len(atras) * 0.15))]
        agregar(f"talon.{lado}", pie, [atras[:, 0].mean(), atras[:, 1].min(), atras[:, 2].mean()])

        pie_entero = posiciones[
            es_cuerpo & np.isin(dominante, [numero[pie], numero[dedos]])
        ]
        x, _, z = cabezas[dedos]
        cerca = pie_entero[np.hypot(pie_entero[:, 0] - x, pie_entero[:, 2] - z) < 0.02]
        if len(cerca) == 0:
            raise ValueError(f"metatarso.{lado}: no hay vértices del pie a menos de 2 cm")
        agregar(f"metatarso.{lado}", pie, [x, cerca[:, 1].min(), z])

        agregar(f"punta.{lado}", dedos, pie_entero[np.argmax(pie_entero[:, 2])])
        agregar(f"palma.{lado}", muneca, (cabezas[muneca] + cabezas[f"finger3-1.{lado}"]) / 2)

    cuerpo = posiciones[es_cuerpo]
    agregar("coronilla", "head", cuerpo[np.argmax(cuerpo[:, 1])])
    return puntos


# ---------------------------------------------------------------- armado


def generar(datos, variante):
    vertices = deformar(datos, VARIANTES[variante]) * ESCALA
    usados, triangulos = construir_malla(datos)

    # Apoyar el punto más bajo del cuerpo en y = 0 (se mueve todo, también los cubos)
    vertices[:, 1] -= vertices[usados[usados < VERTICES_CUERPO], 1].min()
    posiciones = vertices[usados]

    invertida = volumen_con_signo(posiciones, triangulos) < 0
    if invertida:
        triangulos = triangulos[:, [0, 2, 1]]
    normales = normales_suaves(posiciones, triangulos)

    extremos = extremos_rig(datos["rig"], vertices, datos["grupos"])
    huesos = esqueleto_reducido(datos["rig"], extremos)
    nombres = [h["nombre"] for h in huesos]
    idx, peso, estadisticas = pesos_de_piel(datos, nombres, usados)

    return {
        "variante": variante,
        "usados": usados,
        "posiciones": posiciones,
        "normales": normales,
        "triangulos": triangulos,
        "invertida": invertida,
        "huesos": huesos,
        "idx": idx,
        "peso": peso,
        "estadisticas": estadisticas,
        "puntos": puntos_de_referencia(posiciones, usados, idx, peso, huesos),
    }


# ---------------------------------------------------------------- escritura


def redondear(vector):
    # el "+ 0.0" evita escribir "-0.0"
    return [round(float(x), 5) + 0.0 for x in vector]


def empaquetar_binario(cuerpo):
    """Concatena los bloques alineados a 4 bytes y devuelve (bytes, atributos)."""
    bloques = [
        ("posicion", cuerpo["posiciones"].astype("<f4"), 3, "f32"),
        ("normal", cuerpo["normales"].astype("<f4"), 3, "f32"),
        ("huesoIdx", cuerpo["idx"].astype("u1"), 4, "u8"),
        ("huesoPeso", cuerpo["peso"].astype("u1"), 4, "u8"),
        ("indices", cuerpo["triangulos"].astype("<u2"), 1, "u16"),
    ]
    contenido, atributos = bytearray(), {}
    for nombre, arreglo, componentes, tipo in bloques:
        atributos[nombre] = {"offset": len(contenido), "componentes": componentes, "tipo": tipo}
        contenido += arreglo.tobytes()
        contenido += bytes(-len(contenido) % 4)
    atributos["indices"]["cantidad"] = int(cuerpo["triangulos"].size)
    return bytes(contenido), atributos


def texto_json(cuerpo, atributos):
    """JSON compacto con una línea por atributo, hueso y punto."""

    def linea(valor):
        return json.dumps(valor, ensure_ascii=False, allow_nan=False)

    atributos_txt = ",\n".join(f"    {linea(k)}: {linea(v)}" for k, v in atributos.items())
    huesos_txt = ",\n".join(
        "    "
        + linea(
            {
                "nombre": h["nombre"],
                "padre": h["padre"],
                "cabeza": redondear(h["cabeza"]),
                "cola": redondear(h["cola"]),
            }
        )
        for h in cuerpo["huesos"]
    )
    puntos_txt = ",\n".join(
        f"    {linea(n)}: {linea({'hueso': p['hueso'], 'pos': redondear(p['pos'])})}"
        for n, p in cuerpo["puntos"].items()
    )
    origen = {"fuente": "MakeHuman hm08 (MPFB 2.0.6)", "licencia": "CC0"}
    altura = round(float(cuerpo["posiciones"][:, 1].max()), 5)
    return (
        "{\n"
        '  "version": 1,\n'
        f'  "variante": {linea(cuerpo["variante"])},\n'
        f'  "origen": {linea(origen)},\n'
        f'  "vertices": {len(cuerpo["posiciones"])},\n'
        f'  "triangulos": {len(cuerpo["triangulos"])},\n'
        f'  "alturaM": {altura},\n'
        f'  "atributos": {{\n{atributos_txt}\n  }},\n'
        f'  "huesos": [\n{huesos_txt}\n  ],\n'
        f'  "puntos": {{\n{puntos_txt}\n  }}\n'
        "}\n"
    )


def escribir(cuerpo, salida):
    if len(cuerpo["posiciones"]) > 65535:
        raise ValueError("Más de 65535 vértices: no entran en índices Uint16")
    salida.mkdir(parents=True, exist_ok=True)
    binario, atributos = empaquetar_binario(cuerpo)
    ruta_bin = salida / f"cuerpo-{cuerpo['variante']}.bin"
    ruta_json = salida / f"cuerpo-{cuerpo['variante']}.json"
    ruta_bin.write_bytes(binario)
    ruta_json.write_text(texto_json(cuerpo, atributos), encoding="utf-8")
    return ruta_bin, ruta_json


# ---------------------------------------------------------------- verificaciones


def verificar_rig(datos):
    """Compara los extremos calculados contra `default_position` (coordenadas de Blender).

    Los `default_position` no se guardaron sobre la malla base sin targets sino sobre el
    humano neutro de MPFB (mitad hombre, mitad mujer). Se informan las dos comparaciones:
    la que vale para validar la lectura de CUBE/MEAN/VERTEX es la del humano neutro.
    """
    neutro = [(n, f / 2) for n, f in VARIANTES["hombre"] + VARIANTES["mujer"]]
    print("== Cordura del rig contra default_position ==")
    for etiqueta, targets in (("base sin targets", []), ("humano neutro", neutro)):
        extremos = extremos_rig(datos["rig"], deformar(datos, targets) * ESCALA, datos["grupos"])
        diferencias, nombres, estrategias = [], [], []
        for nombre, hueso in datos["rig"].items():
            for i, clave in enumerate(("head", "tail")):
                x, y, z = hueso[clave]["default_position"]
                diferencias.append(extremos[nombre][i] - (x, z, -y))
                nombres.append(f"{nombre}.{clave}")
                estrategias.append(hueso[clave]["strategy"])
        diferencias, estrategias = np.array(diferencias), np.array(estrategias)
        desplazamiento = np.median(diferencias, axis=0)
        errores = np.linalg.norm(diferencias - desplazamiento, axis=1)
        peor = int(np.argmax(errores))
        por_estrategia = ", ".join(
            f"{e} {errores[estrategias == e].max() * 1000:.3f}" for e in ("CUBE", "MEAN", "VERTEX")
        )
        print(f"  [{etiqueta}] extremos: {len(errores)}")
        print(f"    desplazamiento constante (m): {redondear(desplazamiento)}")
        print(f"    error máximo: {errores[peor] * 1000:.3f} mm en {nombres[peor]}")
        print(f"    error máximo por estrategia (mm): {por_estrategia}")
        print(f"    extremos con error > 2 mm: {int((errores > 0.002).sum())}")


def asimetrias(huesos):
    por_nombre = {h["nombre"]: h for h in huesos}
    malos, peor = [], 0.0
    for nombre, izquierdo in por_nombre.items():
        if not nombre.endswith(".L"):
            continue
        derecho = por_nombre[nombre[:-2] + ".R"]
        error = float(np.linalg.norm(derecho["cabeza"] - izquierdo["cabeza"] * (-1, 1, 1)))
        peor = max(peor, error)
        if error > TOLERANCIA_SIMETRIA:
            malos.append(f"{nombre[:-2]} ({error * 1000:.2f} mm)")
    return malos, peor


def reporte_normales(cuerpo, datos):
    pos, normales, tri = cuerpo["posiciones"], cuerpo["normales"], cuerpo["triangulos"]
    cabeza = next(i for i, h in enumerate(cuerpo["huesos"]) if h["nombre"] == "head")
    es_cuerpo = cuerpo["usados"] < VERTICES_CUERPO
    de_cabeza = es_cuerpo & (cuerpo["idx"][:, 0] == cabeza) & (cuerpo["peso"][:, 0] > 0)
    centro = pos[de_cabeza].mean(axis=0)
    hacia_afuera = np.einsum("ij,ij->i", normales[de_cabeza], pos[de_cabeza] - centro) > 0
    orientacion = "se invirtió" if cuerpo["invertida"] else "ya venía hacia afuera"
    print(f"  orientación de las caras: {orientacion}")
    print(f"  normales de cabeza hacia afuera: {hacia_afuera.mean() * 100:.1f} %")
    print(f"  volumen con signo total: {volumen_con_signo(pos, tri) * 1000:.2f} L")
    for grupo in OJOS:
        del_ojo = np.isin(cuerpo["usados"], indices_grupo(datos["grupos"], grupo))
        caras = tri[del_ojo[tri].all(axis=1)]
        print(
            f"  {grupo}: {int(del_ojo.sum())} vértices, {len(caras)} triángulos, "
            f"volumen {volumen_con_signo(pos, caras) * 1e6:.2f} cm³"
        )


def reporte(cuerpo, datos, rutas):
    pos, est = cuerpo["posiciones"], cuerpo["estadisticas"]
    print(f"\n== Variante {cuerpo['variante']} ==")
    print(f"  vértices: {len(pos)} (límite Uint16: 65535)")
    print(f"  triángulos: {len(cuerpo['triangulos'])}")
    print(f"  huesos: {len(cuerpo['huesos'])} (esperado 76)")
    altura = pos[:, 1].max()
    print(f"  altura: {altura:.4f} m {'OK' if 1.5 <= altura <= 1.95 else 'FUERA DE RANGO'}")
    print(f"  caja: min {redondear(pos.min(axis=0))} max {redondear(pos.max(axis=0))}")
    reporte_normales(cuerpo, datos)

    malos, peor = asimetrias(cuerpo["huesos"])
    print(f"  simetría de cabezas L/R: peor {peor * 1000:.3f} mm; fuera de 2 mm: {malos or 'ninguno'}")
    padres_ok = all(h["padre"] < i for i, h in enumerate(cuerpo["huesos"]))
    print(f"  padres antes que hijos: {'OK' if padres_ok else 'MAL'}")
    sumas = cuerpo["peso"].astype(int).sum(axis=1)
    print(f"  suma de pesos cuantizados: min {sumas.min()} max {sumas.max()}")
    print(f"  vértices sin peso original (asignados a head): {est['sin_peso']}")
    print(f"  vértices de ojos sin peso original: {est['ojos_sin_peso_original']}")
    print(f"  vértices con > 4 influencias (rig original): {est['mas_de_4_original']}")
    print(f"  vértices con > 4 influencias (rig reducido): {est['mas_de_4_reducido']}")
    print(f"  máximo peso descartado por el recorte: {est['descarte_maximo']:.4f}")

    print("  posiciones clave (x, y, z en m):")
    cabezas = {h["nombre"]: h["cabeza"] for h in cuerpo["huesos"]}
    claves = [
        ("hombro", "upperarm01.L"),
        ("codo", "lowerarm01.L"),
        ("muñeca", "wrist.L"),
        ("cadera", "upperleg01.L"),
        ("rodilla", "lowerleg01.L"),
        ("tobillo", "foot.L"),
    ]
    for etiqueta, hueso in claves:
        print(f"    {etiqueta:<10} {hueso:<13} {redondear(cabezas[hueso])}")
    for nombre, punto in cuerpo["puntos"].items():
        print(f"    punto      {nombre:<13} {redondear(punto['pos'])}")
    for ruta in rutas:
        print(f"  {ruta} ({ruta.stat().st_size} bytes)")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--datos", type=Path, required=True, help="carpeta mpfb/data")
    parser.add_argument("--salida", type=Path, required=True, help="carpeta de salida")
    parser.add_argument("--variante", choices=[*VARIANTES, "todas"], default="todas")
    args = parser.parse_args()

    datos = cargar_datos(args.datos)
    print(f"base.obj: {len(datos['vertices'])} vértices, {len(datos['caras'])} caras")
    verificar_rig(datos)
    for variante in VARIANTES if args.variante == "todas" else [args.variante]:
        cuerpo = generar(datos, variante)
        reporte(cuerpo, datos, escribir(cuerpo, args.salida))


if __name__ == "__main__":
    main()
