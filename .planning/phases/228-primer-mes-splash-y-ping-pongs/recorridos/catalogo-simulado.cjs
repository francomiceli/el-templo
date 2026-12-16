'use strict'
// Catálogo de El método para la API simulada (228-28): las 31 rutas de prod con la línea de la migración 0393 y los
// formatos con uso en clase (con la descripción corregida por la 0393). Se arma leyendo `228-DATOS-PROD.md` (rutas
// y formatos reales de prod, 2026-12-15) y `0393_metodo_rutas_formatos.sql`: ningún texto está copiado a mano acá.
// Mismo orden que la API (228-26): primero las rutas del árbol y después las de fuera del árbol, cada grupo por código;
// los formatos por nombre. HT, NC y QC salen con `displayName: null` (es lo que tiene la base; el nombre lo pone la app).
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const DATOS = path.join(ROOT, '.planning', 'phases', '228-primer-mes-splash-y-ping-pongs', '228-DATOS-PROD.md')
const SQL = path.join(ROOT, 'el-templo-api', 'src', 'db', 'migrations', '0393_metodo_rutas_formatos.sql')

/** Las filas de un bloque ```tsv que arranca con `encabezado`. */
function tsv(texto, encabezado) {
  const m = texto.match(new RegExp('```tsv\\n(' + encabezado + '[^\\n]*\\n[\\s\\S]*?)```'))
  if (!m) throw new Error('no se encontró el bloque tsv que empieza con ' + encabezado)
  const [cab, ...filas] = m[1].trim().split('\n')
  const cols = cab.split('\t')
  return filas.map((f) => Object.fromEntries(f.split('\t').map((v, i) => [cols[i], v])))
}

function sinComillas(s) {
  return s.replace(/''/g, "'")
}

function catalogoProd() {
  const datos = fs.readFileSync(DATOS, 'utf8')
  const sql = fs.readFileSync(SQL, 'utf8')
  const lineas = {}
  for (const m of sql.matchAll(/UPDATE `routes` SET `description` = '((?:[^']|'')*)' WHERE `tenant_id` = 1 AND `code` = '([^']+)'/g)) {
    lineas[m[2]] = sinComillas(m[1])
  }
  const textoFormato = {}
  for (const m of sql.matchAll(/UPDATE `formats` SET `description` = '((?:[^']|'')*)' WHERE `tenant_id` = 1 AND `name` = '((?:[^']|'')*)'/g)) {
    textoFormato[sinComillas(m[2])] = sinComillas(m[1])
  }
  const porCodigo = (a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)
  const rutas = tsv(datos, 'id\tcode\tdisplay_name')
    .map((r) => ({ code: r.code, displayName: r.display_name === '' ? null : r.display_name, description: lineas[r.code] ?? null, fuera: r.fuera_del_arbol === '1' }))
    .sort((a, b) => a.fuera - b.fuera || porCodigo(a, b))
    .map(({ code, displayName, description }) => ({ code, displayName, description }))
  const formatos = tsv(datos, 'id\tname\ttype')
    .filter((f) => Number(f.usos_en_clase) > 0)
    .map((f) => ({ id: Number(f.id), name: f.name, description: textoFormato[f.name] ?? (f.description === '' ? null : f.description) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return { routes: rutas, formats: formatos }
}

module.exports = { catalogoProd }

if (require.main === module) {
  const c = catalogoProd()
  process.stdout.write(`rutas ${c.routes.length}, con línea ${c.routes.filter((r) => r.description).length}, sin nombre ${c.routes.filter((r) => !r.displayName).map((r) => r.code).join(',')}; formatos ${c.formats.length}\n`)
}
