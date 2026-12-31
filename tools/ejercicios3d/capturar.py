#!/usr/bin/env python3
"""Banco de capturas de los ejercicios 3D: fotos de las posturas clave y videos, sin abrir la app.

Arma una página suelta con el visor y el cuerpo adentro, y la abre en un Chrome sin ventana.

    # Hojas con cada postura clave de frente, de costado y en diagonal:
    python3 tools/ejercicios3d/capturar.py posturas --salida <carpeta>

    # Video de un ejercicio desde su cámara inicial:
    python3 tools/ejercicios3d/capturar.py video --ejercicio "ROW INCLINED" --salida <carpeta>

Necesita: Python 3 con Pillow, `ffmpeg` (solo para video), el `esbuild` que ya trae el admin y
un Chrome. La ruta del Chrome se toma de la variable CHROME; si no está, se usa el de Windows
visto desde WSL.
"""

import argparse
import base64
import math
import os
import re
import subprocess
import sys
import tempfile
from urllib.parse import urlencode

from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(AQUI))
ADMIN = os.path.join(REPO, "el-templo-admin")
CUERPOS = os.path.join(ADMIN, "public", "ejercicios3d")
ESBUILD = os.path.join(ADMIN, "node_modules", ".bin", "esbuild")
CHROME = os.environ.get("CHROME", "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe")

# Vistas para revisar una postura: (nombre, azimut, elevación). El azimut se suma al del ejercicio.
VISTAS = [("costado", 90, 4), ("diagonal", 35, 14), ("atrás", 160, 8)]


def ruta_para_chrome(ruta):
    """El Chrome de Windows necesita rutas de Windows."""
    if CHROME.startswith("/mnt/"):
        return subprocess.check_output(["wslpath", "-w", ruta], text=True).strip()
    return ruta


def armar_pagina(carpeta, cuerpo):
    js = os.path.join(carpeta, "banco.js")
    subprocess.check_call([ESBUILD, os.path.join(AQUI, "banco.ts"), "--bundle", "--format=iife", f"--outfile={js}", "--log-level=warning"])
    base = os.path.join(CUERPOS, f"cuerpo-{cuerpo}")
    with open(base + ".json", encoding="utf-8") as f:
        cuerpo_json = f.read()
    with open(base + ".bin", "rb") as f:
        cuerpo_b64 = base64.b64encode(f.read()).decode()
    with open(js, encoding="utf-8") as f:
        codigo = f.read()
    html = (
        '<!doctype html><meta charset="utf-8">'
        "<style>html,body{margin:0;height:100%;background:#1c1a17;overflow:hidden}canvas{width:100vw;height:100vh;display:block}</style>"
        "<canvas></canvas>"
        f'<script>const CUERPO_JSON={cuerpo_json};const CUERPO_B64="{cuerpo_b64}";</script>'
        f"<script>{codigo}</script>"
    )
    pagina = os.path.join(carpeta, "banco.html")
    with open(pagina, "w", encoding="utf-8") as f:
        f.write(html)
    return pagina


# Parámetros que van en todas las capturas (por ejemplo, el ambiente elegido con --ambiente).
EXTRA = {}


def foto(pagina, parametros, salida, ancho, alto, perfil):
    url = "file:" + ruta_para_chrome(pagina).replace("\\", "/") + "#" + urlencode({**parametros, **EXTRA})
    subprocess.run(
        [
            CHROME,
            "--headless=new",
            "--hide-scrollbars",
            f"--window-size={ancho},{alto}",
            "--virtual-time-budget=4000",
            f"--user-data-dir={ruta_para_chrome(perfil)}",
            f"--screenshot={ruta_para_chrome(salida)}",
            url,
        ],
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if not os.path.exists(salida):
        sys.exit(f"Chrome no dejó la captura {salida}")


def ejercicios_del_repo():
    """Claves y posturas de cada ejercicio, leídas de los archivos de datos."""
    carpeta = os.path.join(ADMIN, "src", "ejercicios3d", "ejercicios")
    out = {}
    for nombre in sorted(os.listdir(carpeta)):
        with open(os.path.join(carpeta, nombre), encoding="utf-8") as f:
            texto = f.read()
        clave = re.search(r"clave: '([^']+)'", texto)
        if not clave:
            continue
        bloque = texto[texto.index("posturas: {") : texto.index("inicio:")]
        posturas = re.findall(r"^    (\w+): \{", bloque, flags=re.M)
        out[clave.group(1)] = posturas
    return out


def hoja(imagenes, columnas, salida):
    ancho, alto = imagenes[0].size
    filas = math.ceil(len(imagenes) / columnas)
    lienzo = Image.new("RGB", (ancho * columnas, alto * filas), (28, 26, 23))
    for i, im in enumerate(imagenes):
        lienzo.paste(im, ((i % columnas) * ancho, (i // columnas) * alto))
    lienzo.save(salida)


def cmd_posturas(args, pagina, tmp):
    for clave, posturas in ejercicios_del_repo().items():
        if args.ejercicio and args.ejercicio != clave:
            continue
        imagenes = []
        for postura in posturas:
            for _, az, el in VISTAS:
                archivo = os.path.join(tmp, "foto.png")
                if os.path.exists(archivo):
                    os.remove(archivo)
                foto(pagina, {"ej": clave, "p": postura, "az": az, "el": el}, archivo, 720, 720, os.path.join(tmp, "perfil"))
                imagenes.append(Image.open(archivo).convert("RGB"))
        salida = os.path.join(args.salida, f"{clave.lower().replace(' ', '-')}-{args.cuerpo}-posturas.png")
        hoja(imagenes, len(VISTAS), salida)
        print(f"{clave}: {', '.join(posturas)} × {', '.join(v[0] for v in VISTAS)} → {salida}")


def cmd_hoja(args, pagina, tmp):
    """Una sola captura por ejercicio: cada postura clave desde tres vistas. Es la forma rápida
    de revisar muchos ejercicios (una apertura de Chrome por ejercicio y no una por foto)."""
    lado = args.lado
    for clave, posturas in ejercicios_del_repo().items():
        if args.ejercicio and clave not in args.ejercicio:
            continue
        tomas = [f"{p}:{az}:{el}" for p in posturas for _, az, el in VISTAS]
        archivo = os.path.join(tmp, "hoja.png")
        if os.path.exists(archivo):
            os.remove(archivo)
        parametros = {"ej": clave, "tomas": "|".join(tomas), "cols": len(VISTAS), "lado": lado}
        foto(pagina, parametros, archivo, lado * len(VISTAS), lado * len(posturas), os.path.join(tmp, "perfil"))
        salida = os.path.join(args.salida, f"{nombre_de_archivo(clave)}-{args.cuerpo}-hoja.png")
        Image.open(archivo).convert("RGB").save(salida)
        print(f"{clave}: {', '.join(posturas)} → {salida}")


# Vistas de la película: costado, diagonal y de frente. De frente se ve lo que el costado tapa
# (por ejemplo, un codo que se mete en la rodilla).
VISTAS_DE_PELICULA = [("costado", 90, 4), ("diagonal", 35, 14), ("frente", 0, 8)]


def cmd_pelicula(args, pagina, tmp):
    """Una captura por ejercicio con varios instantes del movimiento (no solo las posturas clave),
    cada uno desde tres vistas. Sirve para encontrar lo que pasa A MITAD de camino: partes del
    cuerpo que se cruzan, saltos, manos que se despegan."""
    lado = args.lado
    for clave in ejercicios_del_repo():
        if args.ejercicio and clave not in args.ejercicio:
            continue
        duracion = duracion_de(clave, "CON")
        instantes = [duracion * i / args.cuadros for i in range(args.cuadros)]
        tomas = [f"@{t:.3f}:{az}:{el}" for _, az, el in VISTAS_DE_PELICULA for t in instantes]
        archivo = os.path.join(tmp, "pelicula.png")
        if os.path.exists(archivo):
            os.remove(archivo)
        parametros = {"ej": clave, "tomas": "|".join(tomas), "cols": args.cuadros, "lado": lado}
        if args.sin_musculos:
            parametros["sin"] = "1"
        foto(pagina, parametros, archivo, lado * args.cuadros, lado * len(VISTAS_DE_PELICULA), os.path.join(tmp, "perfil"))
        salida = os.path.join(args.salida, f"{nombre_de_archivo(clave)}-{args.cuerpo}-pelicula.png")
        Image.open(archivo).convert("RGB").save(salida)
        print(f"{clave}: {args.cuadros} instantes en {duracion:.1f} s → {salida}")


def nombre_de_archivo(clave):
    return re.sub(r"[^a-z0-9]+", "-", clave.lower()).strip("-")


def duracion_de(clave, ritmo):
    """Duración del bucle, sumando las fases escritas en el archivo del ejercicio (solo ritmo CON)."""
    carpeta = os.path.join(ADMIN, "src", "ejercicios3d", "ejercicios")
    for nombre in os.listdir(carpeta):
        with open(os.path.join(carpeta, nombre), encoding="utf-8") as f:
            texto = f.read()
        if f"clave: '{clave}'" in texto:
            return sum(float(x) for x in re.findall(r"segundos: ([0-9.]+)", texto))
    sys.exit(f"No existe el ejercicio «{clave}»")


def cmd_video(args, pagina, tmp):
    fps = args.fps
    lado = args.lado
    duracion = args.segundos or duracion_de(args.ejercicio, "CON")
    total = round(duracion * fps)
    columnas, por_hoja = 4, 12
    cuadros = os.path.join(tmp, "cuadros")
    os.makedirs(cuadros, exist_ok=True)
    n = 0
    for inicio in range(0, total, por_hoja):
        cuantos = min(por_hoja, total - inicio)
        archivo = os.path.join(tmp, "tira.png")
        if os.path.exists(archivo):
            os.remove(archivo)
        parametros = {"ej": args.ejercicio, "ritmo": args.ritmo, "tira": cuantos, "t0": inicio / fps, "dt": 1 / fps, "cols": columnas, "lado": lado}
        if args.sin_musculos:
            parametros["sin"] = 1
        foto(pagina, parametros, archivo, lado * columnas, lado * math.ceil(por_hoja / columnas), os.path.join(tmp, "perfil"))
        tira = Image.open(archivo).convert("RGB")
        for i in range(cuantos):
            x, y = (i % columnas) * lado, (i // columnas) * lado
            tira.crop((x, y, x + lado, y + lado)).save(os.path.join(cuadros, f"{n:05d}.png"))
            n += 1
    salida = os.path.join(args.salida, f"{args.ejercicio.lower().replace(' ', '-')}-{args.cuerpo}-{args.ritmo.lower()}.mp4")
    subprocess.check_call(
        ["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", str(args.vueltas - 1), "-framerate", str(fps), "-i", os.path.join(cuadros, "%05d.png"),
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-movflags", "+faststart", salida]
    )
    print(f"{args.ejercicio}: {n} cuadros a {fps} por segundo × {args.vueltas} vueltas → {salida} ({os.path.getsize(salida) // 1024} KB)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="comando", required=True)
    p = sub.add_parser("posturas", help="hojas con las posturas clave desde varias vistas")
    p.add_argument("--ejercicio", help="solo este (por defecto, todos)")
    p.add_argument("--salida", required=True)
    hj = sub.add_parser("hoja", help="una captura por ejercicio con sus posturas clave desde tres vistas")
    hj.add_argument("--ejercicio", action="append", help="solo este (se puede repetir; por defecto, todos)")
    hj.add_argument("--lado", type=int, default=420)
    hj.add_argument("--salida", required=True)
    pe = sub.add_parser("pelicula", help="una captura por ejercicio con varios instantes del movimiento desde tres vistas")
    pe.add_argument("--ejercicio", action="append", help="solo este (se puede repetir; por defecto, todos)")
    pe.add_argument("--cuadros", type=int, default=6)
    pe.add_argument("--lado", type=int, default=330)
    pe.add_argument("--sin-musculos", action="store_true")
    pe.add_argument("--salida", required=True)
    v = sub.add_parser("video", help="video de un ejercicio desde su cámara inicial")
    v.add_argument("--ejercicio", required=True)
    v.add_argument("--ritmo", default="CON", choices=["CON", "EXC", "ISO"])
    v.add_argument("--segundos", type=float, help="duración del bucle (hace falta para EXC e ISO)")
    v.add_argument("--fps", type=int, default=30)
    v.add_argument("--lado", type=int, default=480)
    v.add_argument("--vueltas", type=int, default=2)
    v.add_argument("--sin-musculos", action="store_true")
    v.add_argument("--salida", required=True)
    for x in (p, hj, pe, v):
        x.add_argument("--cuerpo", default="hombre", choices=["hombre", "mujer"])
        x.add_argument("--ambiente", default="rotonda", choices=["nicho", "rotonda"])
    args = ap.parse_args()
    if args.ambiente != "rotonda":
        EXTRA["amb"] = args.ambiente

    os.makedirs(args.salida, exist_ok=True)
    # El Chrome de Windows no puede escribir en /tmp de Linux por la red: se trabaja al lado de la salida.
    with tempfile.TemporaryDirectory(dir=args.salida, prefix=".banco-") as tmp:
        pagina = armar_pagina(tmp, args.cuerpo)
        if args.comando == "posturas":
            cmd_posturas(args, pagina, tmp)
        elif args.comando == "hoja":
            cmd_hoja(args, pagina, tmp)
        elif args.comando == "pelicula":
            cmd_pelicula(args, pagina, tmp)
        else:
            cmd_video(args, pagina, tmp)


if __name__ == "__main__":
    main()
