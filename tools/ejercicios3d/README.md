# Generador del cuerpo 3D

`generar_cuerpo.py` convierte los datos de MakeHuman en un "cuerpo con esqueleto" para el
visor WebGL: un `cuerpo-<variante>.bin` (posiciones, normales, huesos, pesos e índices) y un
`cuerpo-<variante>.json` (offsets del binario, esqueleto de 76 huesos y puntos de apoyo).

Variantes: `hombre`, `mujer` y `hombre-atletico`.

## De dónde salen los datos

- Descarga: <https://files.makehumancommunity.org/releases/mpfb-2.0.6-rc2.zip>, carpeta
  `mpfb/data`. No se versionan en este repo.
- La malla base `hm08` (`3dobjs/base.obj`) y los pesos (`rigs/standard/weights.default.json`)
  declaran licencia **CC0** dentro de sus propios archivos.

## Cómo correrlo

Necesita Python 3 y `numpy`. Extraer el zip en una carpeta aparte y pasarla como argumento:

```bash
python3 tools/ejercicios3d/generar_cuerpo.py \
  --datos <carpeta-extraída>/mpfb/data \
  --salida <carpeta-de-salida> \
  --variante todas
```

El script imprime las verificaciones (altura, simetría, pesos, posiciones clave y tamaños).
En la comparación del rig contra `default_position`, la fila que vale es la del "humano
neutro": esos valores se guardaron sobre la mezcla mitad hombre, mitad mujer.

## Después de generar el cuerpo: pintar los músculos

El cuerpo que usa el admin vive en `el-templo-admin/public/ejercicios3d/cuerpo.{json,bin}`
(hoy, la variante `hombre-atletico`). `pintar_musculos.py` le agrega, por cada vértice, hasta
4 músculos con su intensidad. Se puede correr las veces que haga falta: pisa lo anterior.

```bash
python3 tools/ejercicios3d/pintar_musculos.py --cuerpo el-templo-admin/public/ejercicios3d/cuerpo
```

Las zonas de cada músculo están escritas al principio del script (un polígono sobre el tronco
o una franja alrededor de un hueso). Los ids son los de anatomía
(`el-templo-api/src/modules/anatomy/content/musculos.ts`). Manguito, psoas y cuadrado lumbar
no tienen zona en la piel: el visor los muestra solo en la lista escrita.

## Comprobaciones de física y de técnica

Recorren cada ejercicio en sus tres ritmos y salen con error si algo falla (un apoyo que
patina, una correa que se estira, un codo que no llega a estirarse, etc.). La lógica vive en
`el-templo-admin/src/ejercicios3d/motor/comprobar.ts` y es la misma que muestra la pantalla
del piloto.

```bash
el-templo-admin/node_modules/.bin/esbuild tools/ejercicios3d/comprobar.ts \
  --bundle --platform=node --format=cjs --outfile=<carpeta-temporal>/comprobar.cjs
node <carpeta-temporal>/comprobar.cjs el-templo-admin/public/ejercicios3d/cuerpo
```

## Banco de capturas: fotos y videos sin abrir la app

`capturar.py` arma una página suelta con el visor (`banco.ts`) y el cuerpo adentro, y la abre
en un Chrome sin ventana. Necesita Pillow, `ffmpeg` (solo para video) y un Chrome; la ruta del
Chrome se toma de la variable `CHROME` (por defecto, el de Windows visto desde WSL).

```bash
# Hojas con cada postura clave de costado, en diagonal y de atrás:
python3 tools/ejercicios3d/capturar.py posturas --salida <carpeta>

# Video de un ejercicio desde su cámara inicial (unos 40 segundos de espera):
python3 tools/ejercicios3d/capturar.py video --ejercicio "ROW INCLINED" --salida <carpeta>
```

Regla de trabajo: antes de mostrarle un ejercicio a alguien, mirar las hojas de posturas.
