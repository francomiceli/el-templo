'use strict'
// Capturas de las pantallas del reproductor (ruta /dev/camino/:step, 228-13) a 390x844 escala 1.
// Uso (primer plano, timeout 600000):
//   cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas.cjs [--only=063] [--lote=6]
// Salida: .docs/capturas-228/camino/<sketch>/<archivo>.png y capturas.log. La última línea es OK-apagado o ERROR-apagado.
//
// Motor B (el que anda, ver 228-NAVEGADOR.md): Chrome de Windows sin ventana. Una página auxiliar TEMPORAL
// (el-templo-app/public/__capturas-228.html, se borra en el finally, nunca se commitea) guarda un token de
// mentira en localStorage y arma una grilla de iframes de 390x844 del mismo origen; cuando todos están
// quietos (fuentes, imágenes, 2 rAF; tope 10 s por iframe) suelta la carga de la página y Chrome saca UN PNG de la
// grilla, que este script recorta en los PNG de cada pantalla. La sesión de /dev/camino la da la API simulada
// (api-simulada.cjs, onboardingCompleted true): no se toca el guard ni authAgnosticRoutes ni ninguna base.
// Motores A y A2: Playwright con la misma URL y el mismo estilo (si algún día andan).
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { execFile, execFileSync } = require('node:child_process')
const { escenario, responder, instalarEnPagina } = require('./api-simulada.cjs')
const { detectarMotor, abrirNavegador, cerrarHuerfanos, perfilWin, WIN_CHROME } = require('./browser.cjs')
const { iniciarApp, detenerApp } = require('./servidor-app.cjs')
const { CAPTURAS, rutaDe, SALIDA, ROOT } = require('./capturas-mapa.cjs')
const { decodificar, codificar, recortar } = require('./png.cjs')

const AUX = path.join(ROOT, 'el-templo-app', 'public', '__capturas-228.html')
const LOG = path.join(SALIDA, 'capturas.log')
const ANCHO = 390
const ALTO = 844
const COLUMNAS = 3
const TOPE_IFRAME_MS = 10000
const ESTILO = '.ring{animation:none!important}'

const salidaLog = []
function say(linea) {
  process.stdout.write(linea + '\n')
  salidaLog.push(linea)
}

function argumento(nombre, porDefecto) {
  const a = process.argv.find((x) => x.startsWith(`--${nombre}=`))
  return a ? a.slice(nombre.length + 3) : porDefecto
}

/** Página auxiliar (motor B). Resultado en <pre id=r> como JSON {ok:[{id,ok,nota}]}. */
function paginaAux() {
  return `<!doctype html><meta charset=utf-8><body style="margin:0;background:#fff;overflow:hidden">
<pre id=r style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden">pendiente</pre>
<img src="http://127.0.0.1:9229/api/__lento" width=1 height=1 style="position:absolute;opacity:0">
<script>
const q = JSON.parse(atob(new URLSearchParams(location.search).get('p')));
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
localStorage.setItem('accessToken', 'token-mentira');
localStorage.setItem('refreshToken', 'refresh-mentira');
const resultado = [];
const cerrar = async () => { try { await fetch('http://127.0.0.1:9229/api/__resultado', { method: 'POST', body: JSON.stringify({ shots: resultado }) }); } catch (e) {} fetch('http://127.0.0.1:9229/api/__listo').catch(() => 0); };
setTimeout(cerrar, q.topeGlobal);
function precargar(url) { return new Promise((res) => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = url; }); }
async function listo(f, tope) {
  const fin = Date.now() + tope; let nota = '';
  while (Date.now() < fin) {
    try { const d = f.contentDocument; if (d && d.querySelector('.camino-player > *') && f.contentWindow.location.pathname.startsWith('/dev/camino/')) break; } catch (e) {}
    await esp(250);
  }
  const d = f.contentDocument;
  if (!d || !d.querySelector('.camino-player > *')) return { ok: false, nota: 'la pantalla no apareció en ' + tope + ' ms (ruta ' + (f.contentWindow ? f.contentWindow.location.pathname : '?') + ')' };
  const st = d.createElement('style'); st.textContent = q.estilo; d.head.appendChild(st);
  const restante = () => Math.max(1000, fin - Date.now());
  try { await Promise.race([d.fonts.ready, esp(restante())]); } catch (e) {}
  const urls = new Set();
  d.querySelectorAll('*').forEach((el) => { const bg = f.contentWindow.getComputedStyle(el).backgroundImage; const re = /url\\(["']?([^"')]+)["']?\\)/g; let m; while ((m = re.exec(bg))) urls.add(m[1]); });
  await Promise.race([Promise.all([...urls].map(precargar)), esp(restante())]);
  const t0 = Date.now();
  while (Date.now() - t0 < restante() && ![...d.images].every((i) => i.complete)) await esp(100);
  if (![...d.images].every((i) => i.complete)) nota = 'imágenes sin cargar al tope';
  await new Promise((r) => f.contentWindow.requestAnimationFrame(() => f.contentWindow.requestAnimationFrame(r)));
  await esp(400);
  return { ok: true, nota };
}
(async () => {
  try {
    const frames = q.shots.map((s, i) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:absolute;border:0;width:' + q.ancho + 'px;height:' + q.alto + 'px;left:' + (i % q.cols) * q.ancho + 'px;top:' + Math.floor(i / q.cols) * q.alto + 'px';
      f.src = s.ruta; document.body.appendChild(f); return f;
    });
    const r = await Promise.all(frames.map((f, i) => listo(f, q.tope).then((x) => ({ id: q.shots[i].id, ...x }))));
    r.forEach((x) => resultado.push(x));
  } catch (e) { resultado.push({ id: '?', ok: false, nota: String(e) }); }
  await esp(300);
  cerrar();
})();
</script>`
}


/**
 * API simulada + ganchos de la página auxiliar, en ESTE proceso. Por eso Chrome se lanza con execFile
 * asíncrono: un execFileSync congelaría el servidor y la app no recibiría nunca /auth/me (así quedó sin
 * resultado el guion de 228-02).
 */
function crearServidor(puerto) {
  const retenidas = []
  const estado = { resultado: null, registros: [] }
  const srv = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      return res.end()
    }
    if (req.url.startsWith('/api/__lento')) return void retenidas.push(res)
    if (req.url.startsWith('/api/__listo')) {
      while (retenidas.length) retenidas.pop().end('')
      return res.end('ok')
    }
    let datos = ''
    req.on('data', (c) => (datos += c))
    req.on('end', () => {
      if (req.url.startsWith('/api/__resultado')) {
        try {
          estado.resultado = JSON.parse(datos)
        } catch {
          estado.resultado = null
        }
        return res.end('ok')
      }
      const r = responder(escenario({ onboardingCompleted: true }), { method: req.method, path: req.url, body: null })
      estado.registros.push(`${req.method} ${req.url.split('?')[0]} -> ${r.status}`)
      res.statusCode = r.status || 200
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(r.json || {}))
    })
  })
  return new Promise((resolve) =>
    srv.listen(puerto, '0.0.0.0', () => resolve({ estado, liberar: () => { while (retenidas.length) retenidas.pop().end('') }, close: () => new Promise((r) => srv.close(() => r())) })),
  )
}

/** Chrome de Windows sin ventana, asíncrono. --timeout fuerza la captura si la página no suelta la carga. */
function sacarGrilla(url, png, tamano, topeMs) {
  const w = (p) => execFileSync('wslpath', ['-w', p]).toString().trim()
  const args = [
    '--headless=new',
    '--hide-scrollbars',
    `--window-size=${tamano}`,
    '--force-device-scale-factor=1',
    `--timeout=${topeMs}`,
    `--user-data-dir=${perfilWin()}`,
    '--no-first-run',
    `--screenshot=${w(png)}`,
    url,
  ]
  return new Promise((resolve) => {
    execFile(WIN_CHROME, args, { timeout: topeMs + 30000 }, (err) => resolve(err ? err.message.split('\n')[0] : ''))
  })
}

async function lotesMotorB(lista, base, topeLoteMs, api) {
  const lote = Math.max(1, Number(argumento('lote', '6')))
  const dump = []
  for (let i = 0; i < lista.length; i += lote) {
    const grupo = lista.slice(i, i + lote)
    const filas = Math.ceil(grupo.length / COLUMNAS)
    const q = {
      shots: grupo.map((c) => ({ id: `${c.sketch}/${c.archivo}`, ruta: rutaDe(c) })),
      cols: COLUMNAS,
      ancho: ANCHO,
      alto: ALTO,
      tope: TOPE_IFRAME_MS + 60000, // el primer lote compila módulos de Vite: margen para el arranque en frío
      topeGlobal: topeLoteMs - 40000,
      estilo: ESTILO,
    }
    const grilla = path.join(SALIDA, `.grilla-${i / lote}.png`)
    fs.rmSync(grilla, { force: true })
    const url = `${base}/__capturas-228.html?p=${Buffer.from(JSON.stringify(q)).toString('base64')}`
    say(`lote ${i / lote + 1}: ${grupo.length} pantallas, ventana ${COLUMNAS * ANCHO}x${filas * ALTO}`)
    api.estado.resultado = null
    const fallo = await sacarGrilla(url, grilla, `${COLUMNAS * ANCHO},${filas * ALTO}`, topeLoteMs)
    api.liberar()
    cerrarHuerfanos()
    if (fallo) say('ERROR lote: ' + fallo)
    const notas = {}
    if (api.estado.resultado) for (const s of api.estado.resultado.shots || []) notas[s.id] = s
    else say('ERROR el lote no devolvió el resultado de la página (se capturó por el tope)')
    say('API (últimos pedidos): ' + api.estado.registros.slice(-6).join(' | '))
    if (!fs.existsSync(grilla)) {
      grupo.forEach((c) => say(`ERROR ${c.sketch}/${c.archivo} sin PNG de la grilla`))
      continue
    }
    const img = decodificar(fs.readFileSync(grilla))
    say(`grilla ${img.w}x${img.h}`)
    grupo.forEach((c, k) => {
      const id = `${c.sketch}/${c.archivo}`
      const x = (k % COLUMNAS) * ANCHO
      const y = Math.floor(k / COLUMNAS) * ALTO
      const n = notas[id]
      if (x + ANCHO > img.w || y + ALTO > img.h) return say(`ERROR ${id} fuera de la grilla (${img.w}x${img.h})`)
      if (!n || !n.ok) return say(`ERROR ${id} ${n ? n.nota : 'sin resultado'}`)
      fs.mkdirSync(path.dirname(c.salida), { recursive: true })
      fs.writeFileSync(c.salida, codificar(recortar(img, x, y, ANCHO, ALTO)))
      dump.push(id)
      say(`ok ${id}${n.nota ? '  (' + n.nota + ')' : ''}`)
    })
  }
  return dump
}

async function lotesPlaywright(lista, base, nav, api) {
  const dump = []
  for (const c of lista) {
    const id = `${c.sketch}/${c.archivo}`
    const page = await nav.newPage()
    try {
      await instalarEnPagina(page, escenario({ onboardingCompleted: true }))
      await page.addInitScript(() => {
        localStorage.setItem('accessToken', 'token-mentira')
        localStorage.setItem('refreshToken', 'refresh-mentira')
      })
      await page.setViewportSize({ width: ANCHO, height: ALTO })
      await page.goto(base + rutaDe(c), { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.camino-player > *', { timeout: 20000 })
      await page.addStyleTag({ content: ESTILO })
      await page.evaluate(async () => {
        await document.fonts.ready
        const fin = Date.now() + 10000
        while (Date.now() < fin && ![...document.images].every((i) => i.complete)) await new Promise((r) => setTimeout(r, 100))
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      })
      fs.mkdirSync(path.dirname(c.salida), { recursive: true })
      await page.screenshot({ path: c.salida })
      dump.push(id)
      say(`ok ${id}`)
    } catch (err) {
      say(`ERROR ${id} ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`)
    } finally {
      await page.context().close().catch(() => undefined)
    }
  }
  void api
  return dump
}

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  const det = await detectarMotor()
  if (det.motor === 'ninguno') {
    say(`NO-CORRIDO: falta Chrome (${det.detalle})`)
    process.exitCode = 3
    return
  }
  say(`motor: ${det.motor} (${det.detalle})`)
  const solo = argumento('only', '')
  const lista = CAPTURAS.filter((c) => !solo || c.sketch === solo || `${c.sketch}/${c.archivo}`.startsWith(solo))
  let nav = null
  let api = null
  let ok = []
  try {
    api = await crearServidor(9229)
    if (det.motor === 'B') fs.writeFileSync(AUX, paginaAux())
    else nav = await abrirNavegador(det.motor)
    const app = await iniciarApp({ puerto: 9228, host: det.motor === 'A' ? '127.0.0.1' : '0.0.0.0' })
    // Chrome de Windows llega a la app por localhost (mismo origen para la página auxiliar y los iframes).
    const base = det.motor === 'B' ? `http://localhost:${app.puerto}` : app.url
    ok = det.motor === 'B' ? await lotesMotorB(lista, base, 200000, api) : await lotesPlaywright(lista, base, nav, api)
  } catch (err) {
    say('ERROR: ' + (err instanceof Error ? err.message : String(err)))
    process.exitCode = 1
  } finally {
    if (nav) await nav.close().catch(() => undefined)
    if (api) await api.close().catch(() => undefined)
    if (det.motor !== 'A') cerrarHuerfanos()
    fs.rmSync(AUX, { force: true })
    const apagado = await detenerApp()
    say(`capturas listas: ${ok.length} de ${lista.length}`)
    say(apagado ? 'OK-apagado' : 'ERROR-apagado')
    if (!apagado) process.exitCode = 1
    // El log completo de la corrida (solo si se capturó todo; con --only se agrega al final).
    fs.writeFileSync(LOG, salidaLog.join('\n') + '\n', { flag: solo ? 'a' : 'w' })
  }
}

main()
