'use strict'
// Detección del motor de navegador y lanzador para los recorridos de la fase 228.
// playwright-core vive fuera del repo (PLAYWRIGHT_CORE). No instala nada, nunca.
const { spawn, execFile, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')

const PW = process.env.PLAYWRIGHT_CORE || '/home/franco/tools/playwright/node_modules/playwright-core'
const WIN_CHROME = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'
const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const PERFIL = path.join(ROOT, '.docs', 'capturas-228', 'chrome-profile')
const VIEWPORT = { width: 390, height: 844 }

const say = (l) => process.stdout.write(l + '\n')
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const msg = (err) => (err instanceof Error ? err.message.split('\n')[0] : String(err))

function perfilWin() {
  fs.mkdirSync(PERFIL, { recursive: true })
  return execFileSync('wslpath', ['-w', PERFIL]).toString().trim()
}

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

/** Cierra SOLO los chrome.exe cuyo CommandLine contiene la carpeta de perfil. Nunca los demás. */
function cerrarHuerfanos(perfil) {
  const ruta = (perfil || perfilWin()).replace(/'/g, "''")
  const ps =
    `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ` +
    `Where-Object { $_.CommandLine -like '*${ruta}*' } | ` +
    `ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { timeout: 30000, stdio: 'ignore' })
    return true
  } catch (err) {
    say('cerrarHuerfanos: ' + msg(err))
    return false
  }
}

function cargarPlaywright() {
  return require(PW)
}

async function probarA() {
  const { chromium } = cargarPlaywright()
  const b = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
  const p = await b.newPage()
  await p.goto('about:blank')
  await b.close()
}

/** Lanza chrome.exe sin ventana con CDP y se conecta. Devuelve { browser, proc }. */
async function lanzarCdp() {
  const { chromium } = cargarPlaywright()
  const puerto = await puertoLibre()
  const proc = spawn(
    WIN_CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${puerto}`,
      `--user-data-dir=${perfilWin()}`,
      '--no-first-run',
      'about:blank',
    ],
    { stdio: 'ignore', detached: true },
  )
  proc.unref()
  const fin = Date.now() + 15000
  let ultimo = null
  while (Date.now() < fin) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`, { timeout: 3000 })
      return { browser, proc }
    } catch (err) {
      ultimo = err
      await delay(500)
    }
  }
  cerrarHuerfanos()
  throw ultimo || new Error('connectOverCDP sin respuesta en 15 s')
}

async function probarA2() {
  const { browser } = await lanzarCdp()
  try {
    const ctx = browser.contexts()[0] || (await browser.newContext())
    const p = await ctx.newPage()
    await p.goto('about:blank')
  } finally {
    await browser.close().catch(() => undefined)
    cerrarHuerfanos()
  }
}

/** Chrome de Windows sin ventana, sin virtual-time-budget. Devuelve el HTML (dumpDom) y/o guarda un PNG. */
function correrChromeSinVentana(url, { dumpDom = true, screenshot = null, tamano = '500,900', topeMs = 90000 } = {}) {
  const args = [
    '--headless=new',
    '--hide-scrollbars',
    `--window-size=${tamano}`,
    `--user-data-dir=${perfilWin()}`,
    '--no-first-run',
  ]
  if (screenshot) args.push(`--screenshot=${execFileSync('wslpath', ['-w', screenshot]).toString().trim()}`)
  if (dumpDom) args.push('--dump-dom')
  args.push(url)
  try {
    return execFileSync(WIN_CHROME, args, { timeout: topeMs, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString()
  } finally {
    cerrarHuerfanos()
  }
}

/**
 * Chrome de Windows sin ventana, ASÍNCRONO (execFile). Con execFileSync el servidor de la API simulada,
 * que vive en el mismo proceso, se congela (la causa del «sin resultado» de 228-02, lección de 228-14).
 * --timeout fuerza la captura si la página no suelta la carga. Devuelve '' o el primer renglón del error.
 */
function correrChromeAsync(url, { screenshot, tamano = '500,900', topeMs = 60000 } = {}) {
  const w = (p) => execFileSync('wslpath', ['-w', p]).toString().trim()
  const args = [
    '--headless=new',
    '--hide-scrollbars',
    `--window-size=${tamano}`,
    '--force-device-scale-factor=1',
    `--timeout=${topeMs}`,
    `--user-data-dir=${perfilWin()}`,
    '--no-first-run',
  ]
  if (screenshot) args.push(`--screenshot=${w(screenshot)}`)
  args.push(url)
  return new Promise((resolve) => {
    execFile(WIN_CHROME, args, { timeout: topeMs + 30000 }, (err) => {
      cerrarHuerfanos()
      resolve(err ? msg(err) : '')
    })
  })
}

async function probarB() {
  if (!fs.existsSync(WIN_CHROME)) throw new Error('no existe ' + WIN_CHROME)
  const html = correrChromeSinVentana('data:text/html,<p id=x>hola-228</p>', { topeMs: 30000 })
  if (!html.includes('hola-228')) throw new Error('--dump-dom no devolvió el HTML esperado')
}

/** Prueba A, A2 y B en orden; corta en el primero que anda. */
async function detectarMotor() {
  const intentos = []
  for (const [motor, fn] of [['A', probarA], ['A2', probarA2], ['B', probarB]]) {
    try {
      await fn()
      intentos.push(`${motor}: anda`)
      return { motor, detalle: intentos.join(' | ') }
    } catch (err) {
      intentos.push(`${motor}: ${msg(err)}`)
    }
  }
  return { motor: 'ninguno', detalle: intentos.join(' | ') }
}

/** A y A2: objeto con newPage(viewport 390x844, escala 3) y close(). B: null. */
async function abrirNavegador(motor) {
  if (motor === 'A') {
    const { chromium } = cargarPlaywright()
    const b = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
    return {
      newPage: async () => (await b.newContext({ viewport: VIEWPORT, deviceScaleFactor: 3 })).newPage(),
      close: () => b.close(),
    }
  }
  if (motor === 'A2') {
    const { browser } = await lanzarCdp()
    return {
      newPage: async () => (await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 3 })).newPage(),
      close: async () => {
        await browser.close().catch(() => undefined)
        cerrarHuerfanos()
      },
    }
  }
  return null
}

module.exports = { detectarMotor, abrirNavegador, cerrarHuerfanos, correrChromeSinVentana, correrChromeAsync, perfilWin, PERFIL, VIEWPORT, WIN_CHROME, PW }

if (require.main === module) {
  detectarMotor().then((r) => {
    say(`motor: ${r.motor}`)
    say(r.detalle)
  })
}
