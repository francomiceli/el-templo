# Generador del cuerpo 3D

`generar_cuerpo.py` convierte los datos de MakeHuman en un "cuerpo con esqueleto" para el
visor WebGL: un `cuerpo-<variante>.bin` (posiciones, normales, huesos, pesos e índices) y un
`cuerpo-<variante>.json` (offsets del binario, esqueleto de 76 huesos y puntos de apoyo).

Variantes: `hombre`, `mujer`, `hombre-atletico`, y las dos que usa el visor, con más tono
muscular: `hombre-definido` y `mujer-atletica`.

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

## Después de generar el cuerpo: pintar los músculos y la ropa

Los cuerpos que usa el admin viven en `el-templo-admin/public/ejercicios3d/`:
`cuerpo-hombre.{json,bin}` (variante `hombre-definido`) y `cuerpo-mujer.{json,bin}` (variante
`mujer-atletica`). Salen de pasar el cuerpo recién generado por `pintar_musculos.py`, que:

- guarda, por cada vértice, hasta 4 músculos con la distancia a su borde (el visor corta por
  píxel, así el borde sale nítido a cualquier zoom) y reparte los músculos en canales para que
  dos vecinos queden separados por una línea de piel;
- calcula el relieve de la malla y realza las normales, para que la luz marque los volúmenes;
- alisa la malla debajo de la ropa y deja las medidas de la ropa en el `.json`.

```bash
python3 tools/ejercicios3d/pintar_musculos.py \
  --cuerpo <carpeta-de-salida>/cuerpo-hombre-definido \
  --salida el-templo-admin/public/ejercicios3d/cuerpo-hombre
python3 tools/ejercicios3d/pintar_musculos.py \
  --cuerpo <carpeta-de-salida>/cuerpo-mujer-atletica \
  --salida el-templo-admin/public/ejercicios3d/cuerpo-mujer
```

Siempre se parte del cuerpo recién generado: uno ya pintado está alisado y el script lo rechaza.

Las zonas de cada músculo están escritas al principio del script (un polígono sobre el tronco
o una franja alrededor de un hueso). Los ids son los de anatomía
(`el-templo-api/src/modules/anatomy/content/musculos.ts`). Manguito, psoas y cuadrado lumbar
no tienen zona en la piel: el visor los muestra solo en la lista escrita.

La ropa de cada variante está en `ROPA`, en el mismo script: short y prenda de arriba (top en
el cuerpo femenino, musculosa en el masculino). No es otra malla: el visor la pinta sobre la
piel con esas medidas, y los músculos se siguen marcando encima. Los colores de la tela, como
todo el aspecto de la escena, están en `el-templo-admin/src/ejercicios3d/motor/ambiente.ts`.

## Comprobaciones de física y de técnica

Recorren cada ejercicio en sus tres ritmos y salen con error si algo falla (un apoyo que
patina, una correa que se estira, un codo que no llega a estirarse, etc.). La lógica vive en
`el-templo-admin/src/ejercicios3d/motor/comprobar.ts` y es la misma que muestra la pantalla
del piloto.

```bash
el-templo-admin/node_modules/.bin/esbuild tools/ejercicios3d/comprobar.ts \
  --bundle --platform=node --format=cjs --outfile=<carpeta-temporal>/comprobar.cjs
node <carpeta-temporal>/comprobar.cjs el-templo-admin/public/ejercicios3d/cuerpo-hombre
node <carpeta-temporal>/comprobar.cjs el-templo-admin/public/ejercicios3d/cuerpo-mujer
```

## Banco de capturas: fotos y videos sin abrir la app

`capturar.py` arma una página suelta con el visor (`banco.ts`) y el cuerpo adentro, y la abre
en un Chrome sin ventana. Necesita Pillow, `ffmpeg` (solo para video) y un Chrome; la ruta del
Chrome se toma de la variable `CHROME` (por defecto, el de Windows visto desde WSL).

```bash
# Hojas con cada postura clave de costado, en diagonal y de atrás (--cuerpo hombre o mujer):
python3 tools/ejercicios3d/capturar.py posturas --cuerpo mujer --salida <carpeta>

# Una sola hoja por ejercicio, con todas sus posturas en una captura (unos 15 segundos cada
# una, la forma rápida de revisar un ejercicio nuevo; --ejercicio se puede repetir):
python3 tools/ejercicios3d/capturar.py hoja --ejercicio "P.U HOR" --lado 420 --salida <carpeta>

# Video de un ejercicio desde su cámara inicial (unos 40 segundos de espera):
python3 tools/ejercicios3d/capturar.py video --ejercicio "ROW INCLINED" --salida <carpeta>
```

Regla de trabajo: antes de mostrarle un ejercicio a alguien, mirar las hojas de posturas.

## Escribir un ejercicio nuevo

Cada ejercicio es un archivo de datos en `el-templo-admin/src/ejercicios3d/ejercicios/` y se
suma a `LISTA_EJERCICIOS_3D` en `index.ts`. `capturar.py` lee esos archivos por texto: cada uno
tiene que traer `clave: '...'`, el bloque `posturas: {` con las posturas a 4 espacios y después
`inicio:`.

Apoyos que entiende el motor (`contactos` en `tipos.ts`):

- pies plantados, o que pivotan sobre talón, metatarso, punta o rodilla;
- manos colgadas de anillas, o fijas en un punto (barra o piso) con la orientación de la mano;
- cuerpo apoyado en el piso: el motor baja el cuerpo hasta que la piel lo toca.

Con `inclinacion: 'colgar'` o `'apoyar'` el motor calcula solo cuánto se inclina el cuerpo para
que las manos lleguen a su apoyo. Los aparatos repetidos (barra alta con postes, manos planas)
están en `aparatos.ts` y las listas de músculos por familia en `musculos-comunes.ts`.

Cuando se corrige un ejercicio que los profes ya revisaron, subirle `revision`: así vuelve a la
cola de revisión del admin (pantalla «Ejercicios 3D»).
