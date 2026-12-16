'use strict'
// Lectura y escritura mínima de PNG (8 bits, RGB/RGBA/gris/paleta sin entrelazado) con solo node:zlib.
// Sin dependencias: lo usan capturas.cjs (recorte de la grilla) y comparar.cjs (métrica y láminas).
const zlib = require('node:zlib')

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const CRC_TABLA = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLA[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** → { w, h, data } con data RGBA (Uint8Array w*h*4). */
function decodificar(buf) {
  if (!buf.subarray(0, 8).equals(FIRMA)) throw new Error('no es un PNG')
  let pos = 8
  let w = 0
  let h = 0
  let profundidad = 0
  let tipo = 0
  let entrelazado = 0
  let paleta = null
  const idat = []
  while (pos < buf.length) {
    const largo = buf.readUInt32BE(pos)
    const nombre = buf.toString('ascii', pos + 4, pos + 8)
    const cuerpo = buf.subarray(pos + 8, pos + 8 + largo)
    if (nombre === 'IHDR') {
      w = cuerpo.readUInt32BE(0)
      h = cuerpo.readUInt32BE(4)
      profundidad = cuerpo[8]
      tipo = cuerpo[9]
      entrelazado = cuerpo[12]
    } else if (nombre === 'PLTE') paleta = cuerpo
    else if (nombre === 'IDAT') idat.push(cuerpo)
    else if (nombre === 'IEND') break
    pos += 12 + largo
  }
  if (profundidad !== 8 || entrelazado !== 0) throw new Error(`PNG no soportado (profundidad ${profundidad}, entrelazado ${entrelazado})`)
  const canales = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo]
  if (!canales) throw new Error('tipo de color no soportado ' + tipo)
  const crudo = zlib.inflateSync(Buffer.concat(idat))
  const fila = w * canales
  const sal = new Uint8Array(w * h * 4)
  let previa = new Uint8Array(fila)
  let actual = new Uint8Array(fila)
  for (let y = 0; y < h; y++) {
    const filtro = crudo[y * (fila + 1)]
    const base = y * (fila + 1) + 1
    for (let i = 0; i < fila; i++) {
      const x = crudo[base + i]
      const a = i >= canales ? actual[i - canales] : 0
      const b = previa[i]
      const c = i >= canales ? previa[i - canales] : 0
      let v
      if (filtro === 0) v = x
      else if (filtro === 1) v = x + a
      else if (filtro === 2) v = x + b
      else if (filtro === 3) v = x + ((a + b) >> 1)
      else {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
      }
      actual[i] = v & 0xff
    }
    for (let px = 0; px < w; px++) {
      const o = (y * w + px) * 4
      const i = px * canales
      if (tipo === 6) {
        sal[o] = actual[i]
        sal[o + 1] = actual[i + 1]
        sal[o + 2] = actual[i + 2]
        sal[o + 3] = actual[i + 3]
      } else if (tipo === 2) {
        sal[o] = actual[i]
        sal[o + 1] = actual[i + 1]
        sal[o + 2] = actual[i + 2]
        sal[o + 3] = 255
      } else if (tipo === 0 || tipo === 4) {
        sal[o] = sal[o + 1] = sal[o + 2] = actual[i]
        sal[o + 3] = tipo === 4 ? actual[i + 1] : 255
      } else {
        const k = actual[i] * 3
        sal[o] = paleta[k]
        sal[o + 1] = paleta[k + 1]
        sal[o + 2] = paleta[k + 2]
        sal[o + 3] = 255
      }
    }
    const t = previa
    previa = actual
    actual = t
  }
  return { w, h, data: sal }
}

function chunk(nombre, cuerpo) {
  const cab = Buffer.alloc(8)
  cab.writeUInt32BE(cuerpo.length, 0)
  cab.write(nombre, 4, 'ascii')
  const pie = Buffer.alloc(4)
  pie.writeUInt32BE(crc32(Buffer.concat([cab.subarray(4), cuerpo])), 0)
  return Buffer.concat([cab, cuerpo, pie])
}

/** RGBA → PNG RGB (descarta el alfa, sobre lo ya compuesto). */
function codificar({ w, h, data }) {
  const fila = w * 3
  const crudo = Buffer.alloc((fila + 1) * h)
  for (let y = 0; y < h; y++) {
    crudo[y * (fila + 1)] = 0
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      const d = y * (fila + 1) + 1 + x * 3
      crudo[d] = data[o]
      crudo[d + 1] = data[o + 1]
      crudo[d + 2] = data[o + 2]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([FIRMA, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(crudo)), chunk('IEND', Buffer.alloc(0))])
}

/** Recorta un rectángulo (x, y, ancho, alto) de una imagen RGBA decodificada. */
function recortar(img, x, y, w, h) {
  const data = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++) {
    const desde = ((y + j) * img.w + x) * 4
    data.set(img.data.subarray(desde, desde + w * 4), j * w * 4)
  }
  return { w, h, data }
}

module.exports = { decodificar, codificar, recortar }
