'use strict'
// Proxy delante de `quasar dev` SOLO para el caso F10 (el chunk del splash no carga).
// Con el motor B no hay `page.route`: el pedido del módulo `CaminoPlayerPage.vue` se corta acá (se destruye el
// socket = error de red), y se cuentan las cargas de documentos para afirmar que no hay bucle de recargas.
// Todo lo demás (incluido el websocket de HMR) pasa tal cual. Se cierra siempre en el `finally` del corredor.
const http = require('node:http')
const net = require('node:net')

function crearProxyApp({ puerto = 9230, destino, bloquear = /CaminoPlayerPage\.vue/ }) {
  const t0 = Date.now()
  const estado = { documentos: [], bloqueados: [], detalle: [] }
  const srv = http.createServer((req, res) => {
    const ruta = (req.url || '').split('?')[0]
    if (bloquear.test(req.url || '')) {
      estado.bloqueados.push(ruta)
      estado.detalle.push(`+${Date.now() - t0} ms ${req.url}`)
      return void req.socket.destroy()
    }
    if (String(req.headers.accept || '').includes('text/html')) {
      estado.documentos.push(ruta)
      estado.detalle.push(`+${Date.now() - t0} ms DOCUMENTO ${req.url}`)
    }
    const salida = http.request(
      { host: '127.0.0.1', port: destino, method: req.method, path: req.url, headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode || 502, r.headers)
        r.pipe(res)
      },
    )
    salida.on('error', () => req.socket.destroy())
    req.pipe(salida)
  })
  // HMR de Vite (websocket): se encadena el socket crudo.
  srv.on('upgrade', (req, socket, head) => {
    const up = net.connect(destino, '127.0.0.1', () => {
      const cabeza = [`${req.method} ${req.url} HTTP/1.1`]
      for (let i = 0; i < req.rawHeaders.length; i += 2) cabeza.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`)
      up.write(cabeza.join('\r\n') + '\r\n\r\n')
      if (head && head.length) up.write(head)
      socket.pipe(up)
      up.pipe(socket)
    })
    up.on('error', () => socket.destroy())
    socket.on('error', () => up.destroy())
  })
  return new Promise((resolve, reject) => {
    srv.once('error', reject)
    srv.listen(puerto, '0.0.0.0', () =>
      resolve({
        puerto,
        estado,
        close: () => new Promise((r) => {
          srv.closeAllConnections?.()
          srv.close(() => r())
        }),
      }),
    )
  })
}

module.exports = { crearProxyApp }
