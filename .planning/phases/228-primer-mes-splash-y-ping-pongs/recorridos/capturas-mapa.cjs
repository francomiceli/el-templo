'use strict'
// Mapa de las 51 capturas aprobadas (sketches 063-069) a la URL de la ruta de desarrollo /dev/camino/:step
// (228-13). `s` = data-s del sketch, `r` = none|bien|mal, `f` = fa1|fa2|final (cuadros quietos de la apertura).
// Compartido por capturas.cjs y comparar.cjs. No arranca nada.
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const SKETCHES = path.join(ROOT, '.planning', 'sketches')
const SALIDA = path.join(ROOT, '.docs', 'capturas-228', 'camino')

const SK = {
  '063': { dir: '063-splash-primer-login', step: 1 },
  '064': { dir: '064-ping-pong-2-clase', step: 2 },
  '065': { dir: '065-ping-pong-3-semana', step: 3 },
  '066': { dir: '066-ping-pong-4-ejercicios', step: 4 },
  '067': { dir: '067-ping-pong-5-formatos', step: 5 },
  '068': { dir: '068-ping-pong-6-musculos', step: 6 },
  '069': { dir: '069-ping-pong-7-aura', step: 7 },
}

// [sketch, archivo, s, r, f]
const FILAS = [
  ['063', '01a-apertura-primera-linea', 1, null, 'fa1'],
  ['063', '01b-apertura-segunda-linea', 1, null, 'fa2'],
  ['063', '01c-apertura-final', 1, null, 'final'],
  ['063', '02-reservas', 2],
  ['063', '03-qr', 3],
  ['063', '04a-pregunta-1-sin-responder', 4, 'none'],
  ['063', '04b-pregunta-1-bien', 4, 'bien'],
  ['063', '04c-pregunta-1-mal', 4, 'mal'],
  ['063', '05-pregunta-2-bien', 5, 'bien'],
  ['063', '06-objetivo', 6, 'bien'],
  ['063', '07-cierre', 7],
  ['064', '01-bienvenida', 1],
  ['064', '02-bloques', 2],
  ['064', '03-el-porque', 3],
  ['064', '04-pregunta-1-bien', 4, 'bien'],
  ['064', '05-pregunta-2-mal', 5, 'mal'],
  ['064', '06-cierre', 6],
  ['065', '01-bienvenida', 1],
  ['065', '02-tipos-de-dia', 2],
  ['065', '03-ninguna-semana-es-igual', 3],
  ['065', '04-pregunta-1-bien', 4, 'bien'],
  ['065', '05-pregunta-2-mal', 5, 'mal'],
  ['065', '06-que-no-te-funciono', 6, 'bien'],
  ['065', '07-cierre', 7],
  ['066', '01-bienvenida', 1],
  ['066', '02-la-ruta', 2],
  ['066', '03-tu-version', 3],
  ['066', '04-registro-del-dia', 4],
  ['066', '05-pregunta-1-bien', 5, 'bien'],
  ['066', '06-pregunta-2-mal', 6, 'mal'],
  ['066', '07-cierre', 7],
  ['067', '01-bienvenida', 1],
  ['067', '02-cada-bloque-tiene-su-regla', 2],
  ['067', '03-los-que-mas-vas-a-ver', 3],
  ['067', '04-rapido-pero-bien-hecho', 4],
  ['067', '05-pregunta-1-bien', 5, 'bien'],
  ['067', '06-pregunta-2-mal', 6, 'mal'],
  ['067', '07-cierre', 7],
  ['068', '01-bienvenida', 1],
  ['068', '02-en-cada-clase', 2],
  ['068', '03-tus-musculos', 3],
  ['068', '04-pregunta-1-bien', 4, 'bien'],
  ['068', '05-pregunta-2-mal', 5, 'mal'],
  ['068', '06-cierre', 6],
  ['069', '01-bienvenida', 1],
  ['069', '02-como-se-suma', 2],
  ['069', '03-el-agora', 3],
  ['069', '04-regalar-aura', 4],
  ['069', '05-pregunta-1-bien', 5, 'bien'],
  ['069', '06-pregunta-2-bien', 6, 'bien'],
  ['069', '07-cierre', 7],
]

const CAPTURAS = FILAS.map(([sketch, archivo, s, r, f]) => ({
  sketch,
  archivo,
  step: SK[sketch].step,
  s,
  r: r || null,
  f: f || null,
  aprobada: path.join(SKETCHES, SK[sketch].dir, 'capturas', archivo + '.png'),
  salida: path.join(SALIDA, sketch, archivo + '.png'),
}))

/** Ruta + query (sin origen). */
function rutaDe(c) {
  const q = [`s=${c.s}`]
  if (c.r) q.push(`r=${c.r}`)
  if (c.f) q.push(`f=${c.f}`)
  return `/dev/camino/${c.step}?${q.join('&')}`
}

/** URL completa: `base` es el origen de la app. */
function urlDe(base, c) {
  return base + rutaDe(c)
}

module.exports = { CAPTURAS, urlDe, rutaDe, SALIDA, ROOT }
