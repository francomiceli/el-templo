'use strict'
// Compara cada captura de la app (capturas.cjs) con la aprobada del sketch, píxel a píxel.
// Uso: cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/comparar.cjs [--only=063]
// Criterio FIJO (228-14): un píxel difiere si max(|dR|,|dG|,|dB|) > 24. % dif = difieren / (390*844) * 100, dos decimales.
//   <= 2,5 igual · <= 6 revisar · > 6 distinta. Además el % por franja horizontal de 1/8 de alto.
// Sin navegador ni dependencias: la métrica corre en Node con png.cjs (solo node:zlib). El plan pedía un <canvas>;
// con el Chrome de Windows sin ventana no hay forma fiable de devolver el resultado, y un decodificador de PNG
// da exactamente la misma cuenta, sin depender del navegador.
// Salidas en .docs/capturas-228/camino/: <archivo>-lado-a-lado.png (aprobada | app | diferencias en magenta sobre
// gris, con una banda arriba: verde igual, ámbar revisar, rojo distinta) y resumen.tsv.
const fs = require('node:fs')
const path = require('node:path')
const { CAPTURAS, SALIDA } = require('./capturas-mapa.cjs')
const { decodificar, codificar } = require('./png.cjs')

const ANCHO = 390
const ALTO = 844
const UMBRAL = 24
const IGUAL_HASTA = 2.5
const REVISAR_HASTA = 6
const FRANJAS = 8

function veredicto(pct) {
  return pct <= IGUAL_HASTA ? 'igual' : pct <= REVISAR_HASTA ? 'revisar' : 'distinta'
}

/** → { pct, franjas:[pct], mapa } sobre dos imágenes RGBA de 390x844. */
function medir(a, b) {
  const mapa = new Uint8Array(ANCHO * ALTO * 4)
  const porFranja = new Array(FRANJAS).fill(0)
  let total = 0
  const altoFranja = ALTO / FRANJAS
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const o = (y * ANCHO + x) * 4
      const d = Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]))
      if (d > UMBRAL) {
        total++
        porFranja[Math.min(FRANJAS - 1, Math.floor(y / altoFranja))]++
        mapa[o] = 255
        mapa[o + 1] = 0
        mapa[o + 2] = 255
      } else {
        const g = Math.round((a.data[o] + a.data[o + 1] + a.data[o + 2]) / 3 / 3 + 40)
        mapa[o] = mapa[o + 1] = mapa[o + 2] = g
      }
      mapa[o + 3] = 255
    }
  }
  const pxFranja = ANCHO * altoFranja
  return { pct: Math.round((total / (ANCHO * ALTO)) * 10000) / 100, franjas: porFranja.map((n) => Math.round((n / pxFranja) * 10000) / 100), mapa: { w: ANCHO, h: ALTO, data: mapa } }
}

function lamina(a, b, mapa, estado) {
  const w = ANCHO * 3
  const data = new Uint8Array(w * ALTO * 4)
  const poner = (img, x0) => {
    for (let y = 0; y < ALTO; y++) data.set(img.data.subarray(y * ANCHO * 4, (y + 1) * ANCHO * 4), (y * w + x0) * 4)
  }
  poner(a, 0)
  poner(b, ANCHO)
  poner(mapa, ANCHO * 2)
  const color = estado === 'igual' ? [60, 170, 90] : estado === 'revisar' ? [230, 160, 30] : [210, 50, 50]
  for (let y = 0; y < 6; y++) for (let x = 0; x < w; x++) data.set([...color, 255], (y * w + x) * 4)
  return { w, h: ALTO, data }
}

function main() {
  const solo = (process.argv.find((x) => x.startsWith('--only=')) || '').slice('--only='.length)
  const lista = CAPTURAS.filter((c) => !solo || c.sketch === solo || `${c.sketch}/${c.archivo}`.startsWith(solo))
  const filas = ['sketch\tarchivo\tpct_total\tveredicto\tfranja_max\tpct_franja_max']
  const cuenta = { igual: 0, revisar: 0, distinta: 0, faltan: 0 }
  for (const c of lista) {
    const id = `${c.sketch}/${c.archivo}`
    if (!fs.existsSync(c.salida) || !fs.existsSync(c.aprobada)) {
      cuenta.faltan++
      filas.push(`${c.sketch}\t${c.archivo}\t-\tfalta\t-\t-`)
      process.stdout.write(`falta   ${id}\n`)
      continue
    }
    const a = decodificar(fs.readFileSync(c.aprobada))
    const b = decodificar(fs.readFileSync(c.salida))
    if (a.w !== ANCHO || a.h !== ALTO || b.w !== ANCHO || b.h !== ALTO) {
      cuenta.faltan++
      filas.push(`${c.sketch}\t${c.archivo}\t-\ttamano ${a.w}x${a.h} vs ${b.w}x${b.h}\t-\t-`)
      process.stdout.write(`tamaño  ${id}\n`)
      continue
    }
    const m = medir(a, b)
    const v = veredicto(m.pct)
    cuenta[v]++
    const maxF = m.franjas.indexOf(Math.max(...m.franjas))
    fs.writeFileSync(path.join(path.dirname(c.salida), `${c.archivo}-lado-a-lado.png`), codificar(lamina(a, b, m.mapa, v)))
    filas.push(`${c.sketch}\t${c.archivo}\t${m.pct.toFixed(2)}\t${v}\t${maxF + 1}/${FRANJAS}\t${m.franjas[maxF].toFixed(2)}`)
    process.stdout.write(`${v.padEnd(8)}${m.pct.toFixed(2).padStart(6)} %  ${id}  franja ${maxF + 1}/${FRANJAS}: ${m.franjas[maxF].toFixed(2)} %\n`)
  }
  fs.mkdirSync(SALIDA, { recursive: true })
  fs.writeFileSync(path.join(SALIDA, solo ? `resumen-${solo.replace('/', '_')}.tsv` : 'resumen.tsv'), filas.join('\n') + '\n')
  process.stdout.write(`IGUAL ${cuenta.igual} · REVISAR ${cuenta.revisar} · DISTINTA ${cuenta.distinta} · FALTAN ${cuenta.faltan}\n`)
}

main()
