# Verificación independiente de los números de Comunidad

Diez consultas SQL, escritas desde las definiciones de `231-CONTEXT.md` y sin mirar el
servicio, que calculan por otro camino los mismos números que muestra la pantalla de
Comunidad. Un comparador (`compare.ts`) las corre y las pone al lado de lo que respondió
el servicio. Si dos implementaciones separadas dan lo mismo, el número es confiable. Si
no, hay un error en una de las dos y esto dice cuál es la clave y cuánto da cada una.

## Qué compara

| Archivo               | Bloque de la respuesta |
| --------------------- | ---------------------- |
| `01_grupos.sql`       | `groups`               |
| `02_movimiento.sql`   | `movement`             |
| `03_a_un_paso.sql`    | `near`                 |
| `04_vuelta.sql`       | `comeback`             |
| `05_rasgos.sql`       | `traits`               |
| `06_cortes.sql`       | `cuts`                 |
| `07_embudo_aura.sql`  | `giftFunnel`           |
| `08_embudo_lista.sql` | `listFunnel`           |
| `09_compartir.sql`    | `shareFunnel`          |
| `10_encuentros.sql`   | `encuentros`           |

`_personas.sql` tiene las definiciones comunes (quincenas, zonas horarias, quién es
alumno, a qué sede cuenta, grupo de cada persona, antigüedad, plan y teléfono). Se pega
dentro de cada consulta donde dice `{{personas}}`. Cada consulta devuelve dos columnas,
`clave` y `valor`. La clave es la ruta del número en el JSON, con los elementos de una
lista nombrados por su `key`.

Todo número de la respuesta tiene que tener su consulta: uno sin consulta es una
diferencia, no se saltea. Lo que el comparador recalcula él mismo, porque la consulta
solo le da los tamaños:

- `pct` sin `pctExact` al lado, desde el numerador y el denominador de la consulta.
- Las marcas de los rasgos y los cortes (se sostiene, no se sostiene, son muy pocos) y
  `few`, desde las filas `tam.*` (tamaño del grupo y del resto en cada quincena).
- `worst` de cada embudo, desde las filas `lost`.

Las filas `control.*` tienen que dar 0 (por ejemplo, una sede con una zona horaria que
la tabla de las consultas no conoce).

## Cuándo correrla

1. Después de cada deploy que toque Comunidad, y
2. cada vez que se descargue el archivo de números desde la pantalla, justo después de
   bajarlo: el archivo y la base tienen que ser del mismo momento. Si pasa un rato entre
   una cosa y la otra, la gente cambia (regalos, asistencias) y aparecen diferencias que
   no son errores.

Se corre una vez por cada vista que se quiera revisar: con todas las sedes de Argentina,
con cada sede, y con España. Cada una con su propio archivo descargado. La quincena, la
sede y el país los toma el comparador del propio JSON.

## Cómo correrla

```
cd el-templo-api
npx tsx src/db/scripts/community_verification/compare.ts \
  --json <archivo descargado> \
  --runner <programa>
```

`--json` es el archivo que se bajó de la pantalla. `--runner` es un programa que recibe
la ruta de un archivo `.sql` y `--batch`, corre la consulta contra la base de solo
lectura y escribe la salida de `mysql --batch` por pantalla (con o sin la fila de
títulos). Lo normal es un envoltorio de una línea alrededor del cliente de MySQL, con la
conexión de solo lectura. El comparador no guarda ni imprime datos de conexión: no los
pongas en estos archivos ni en la línea de comandos que dejes escrita en un documento.

## Qué significa la salida

Cada diferencia sale en una línea con tabulaciones: el tipo, la clave, lo que dio la
consulta, lo que dijo la respuesta y un detalle. Los tipos:

- `value`: el número es distinto.
- `no_query`: la respuesta trae un número que ninguna consulta calcula.
- `no_number`: una consulta calcula algo que la respuesta no trae.
- `mark`, `few`, `worst`, `sizes`: una marca, un `few` o un `worst` no coincide con lo
  que sale de los tamaños de la consulta, o faltan los tamaños.
- `control`: una fila `control.*` dio más que 0.

La última línea resume cuántos números se compararon, cuántos se recalcularon y cuántas
diferencias hubo. Sale con código 0 si no hay ninguna y con 1 si hay alguna (2 si no se
pudo leer el archivo o correr la consulta).

## Si hay una diferencia

No se arregla cambiando la consulta para que coincida. Se mira la clave, se buscan las
personas que entran en cada lado y se decide contra `231-CONTEXT.md` (y las precisiones
del plan 01) cuál de los dos está mal. Si la consulta no cumple la definición, se
corrige la consulta. Si la cumple, el error está en el servicio.

## Reglas de estos archivos

- Un único `SELECT` de solo lectura por archivo, sin `;` dentro de los comentarios.
- Cada tabla de la base lleva su alias y `tenant_id = 1`.
- Nada de `NOW()`, `UNIX_TIMESTAMP` ni `CONVERT_TZ`: las zonas horarias salen de una
  tabla de tramos escrita en `_personas.sql`.
- Las divisiones pasan antes por un decimal (`1e0`): dividir enteros trunca.
- En producción las consultas tienen un tope de 30 segundos: se evitan las subconsultas
  correlacionadas sobre las CTE grandes.
