'use strict'
// Arranca y apaga `quasar dev` de la app como proceso hijo. Nunca apunta a una API real.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const APP = path.join(ROOT, 'el-templo-app')
const LOG = path.join(ROOT, '.docs', 'capturas-228', 'puertas-hoy', 'dev-server.log')

let hijo = null
let salio = false
let puertoActual = 0

const delay = (ms) => new Promise((r) => setTimeout(r, ms))

function ping(puerto, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const req = http.get(`http://${host}:${puerto}/`, { timeout: 3000 }, (res) => {
      res.resume()
      resolve(true)
    })
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })
    req.on('error', () => resolve(false))
  })
}

async function esperar(cond, topeMs, pasoMs) {
  const fin = Date.now() + topeMs
  while (Date.now() < fin) {
    if (await cond()) return true
    await delay(pasoMs)
  }
  return false
}

async function iniciarApp({ puerto = 9228, host = '127.0.0.1', apiUrl = 'http://127.0.0.1:9229/api' } = {}) {
  let p = puerto
  while (await ping(p)) p += 1
  puertoActual = p
  fs.mkdirSync(path.dirname(LOG), { recursive: true })
  const log = fs.openSync(LOG, 'w')
  salio = false
  hijo = spawn(path.join(APP, 'node_modules', '.bin', 'quasar'), ['dev', '-p', String(p), '-H', host], {
    cwd: APP,
    env: { ...process.env, BROWSER: 'none', CI: '1', VITE_API_URL: apiUrl },
    stdio: ['ignore', log, log],
    detached: true,
  })
  hijo.on('exit', () => {
    salio = true
  })
  const listo = await esperar(() => ping(p), 180000, 1000)
  if (!listo) throw new Error(`quasar dev no respondió en 180 s (puerto ${p}), ver ${LOG}`)
  return { puerto: p, host, url: `http://127.0.0.1:${p}` }
}

/** Apaga el grupo completo y comprueba que el puerto ya no responde. Devuelve true/false. */
async function detenerApp() {
  if (!hijo) return true
  if (!salio) {
    for (const senal of ['SIGTERM', 'SIGKILL']) {
      try {
        process.kill(-hijo.pid, senal)
      } catch {
        // el grupo ya no existe
      }
      if (await esperar(() => salio, 15000, 250)) break
    }
  }
  const libre = await esperar(async () => !(await ping(puertoActual)), 10000, 500)
  hijo = null
  return salio && libre
}

module.exports = { iniciarApp, detenerApp }
