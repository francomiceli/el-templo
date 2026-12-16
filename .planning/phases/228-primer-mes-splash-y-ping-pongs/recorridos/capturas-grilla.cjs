'use strict'
// Capturas de pantallas DENTRO del layout de la app (228-28), con el motor B (Chrome de Windows sin ventana,
// ver 228-NAVEGADOR.md). Lo usan `capturas-metodo.cjs` y `capturas-agora.cjs`.
//
// Cómo funciona (el mismo método de capturas.cjs de 228-14): una página auxiliar TEMPORAL
// (el-templo-app/public/__capturas-228.html, se borra en el finally, nunca se commitea) deja una sesión de mentira en
// localStorage (un JWT con la forma que lee la app) y arma una grilla de iframes de 390x844 del mismo origen. Cada
// iframe abre su ruta, espera su selector, opcionalmente avanza tocando hasta otro selector (`hasta`), baja el scroll
// (`scrollY`), espera fuentes, imágenes y 2 rAF, y mide algunos rectángulos. Cuando todos están quietos la página suelta
// la carga y Chrome saca UN PNG de la grilla, que se recorta en un PNG por pantalla. La API es simulada
// (api-simulada.cjs) en el mismo proceso: por eso Chrome va con execFile ASÍNCRONO (lección de 228-14).
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { execFile, execFileSync } = require('node:child_process')
const { responder } = require('./api-simulada.cjs')
const { cerrarHuerfanos, perfilWin, WIN_CHROME } = require('./browser.cjs')
const { decodificar, codificar, recortar } = require('./png.cjs')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const AUX = path.join(ROOT, 'el-templo-app', 'public', '__capturas-228.html')
const ANCHO = 390
const ALTO = 844
const COLUMNAS = 3
const TOPE_IFRAME_MS = 70000 // el primer lote compila módulos de Vite: margen para el arranque en frío

/** JWT con la forma que lee la app (boot/auth.ts: userId, email, role, exp). Sin firma real. */
function jwtDeMentira() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const ahora = Math.floor(Date.now() / 1000)
  const payload = { userId: 900001, email: 'alumno-mentira@example.test', role: 'member', iat: ahora - 7200, exp: ahora + 86400 }
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.firma-de-mentira`
}

/** Página auxiliar. El resultado se devuelve con un POST a la API simulada (sin --dump-dom). */
function paginaAux() {
  return `<!doctype html><meta charset=utf-8><body style="margin:0;background:#fff;overflow:hidden">
<pre id=r style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden">pendiente</pre>
<img src="http://127.0.0.1:9229/api/__lento" width=1 height=1 style="position:absolute;opacity:0">
<script>
const q = JSON.parse(atob(new URLSearchParams(location.search).get('p')));
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
localStorage.clear(); sessionStorage.clear();
localStorage.setItem('accessToken', q.jwt);
localStorage.setItem('refreshToken', 'refresh-mentira');
const resultado = [];
const cerrar = async () => { try { await fetch('http://127.0.0.1:9229/api/__resultado', { method: 'POST', body: JSON.stringify({ shots: resultado }) }); } catch (e) {} fetch('http://127.0.0.1:9229/api/__listo').catch(() => 0); };
setTimeout(cerrar, q.topeGlobal);
function precargar(url) { return new Promise((res) => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = url; }); }
const rect = (d, sel) => { const e = d.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
const rectAll = (d, sel) => Array.from(d.querySelectorAll(sel)).map((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), txt: (e.textContent || '').trim().slice(0, 40) }; });
async function tocar(d, w) {
  const e = d.elementFromPoint(q.ancho / 2, w.innerHeight / 2);
  if (e) e.click();
  await esp(120);
  await new Promise((r) => w.requestAnimationFrame(() => w.requestAnimationFrame(r)));
}
async function hacer(f, s) {
  const fin = Date.now() + q.tope; let nota = '';
  let d = null;
  while (Date.now() < fin) {
    try { d = f.contentDocument; if (d && d.querySelector(s.listo)) break; } catch (e) {}
    await esp(250);
  }
  d = f.contentDocument; const w = f.contentWindow;
  if (!d || !d.querySelector(s.listo)) return { ok: false, nota: 'no apareció ' + s.listo + ' en ' + q.tope + ' ms (ruta ' + (w ? w.location.pathname : '?') + ')' };
  if (s.hasta) {
    let n = 0;
    while (n < 40 && !d.querySelector(s.hasta)) { await tocar(d, w); n++; }
    if (!d.querySelector(s.hasta)) return { ok: false, nota: 'no llegó a ' + s.hasta + ' en 40 toques (ruta ' + w.location.pathname + ')' };
    nota = n + ' toques';
  }
  if (s.espera) await esp(s.espera);
  const st = d.createElement('style'); st.textContent = q.estilo; d.head.appendChild(st);
  const restante = () => Math.max(1000, fin - Date.now());
  try { await Promise.race([d.fonts.ready, esp(restante())]); } catch (e) {}
  const urls = new Set();
  d.querySelectorAll('*').forEach((el) => { const bg = w.getComputedStyle(el).backgroundImage; const re = /url\\(["']?([^"')]+)["']?\\)/g; let m; while ((m = re.exec(bg))) urls.add(m[1]); });
  await Promise.race([Promise.all([...urls].map(precargar)), esp(restante())]);
  const t0 = Date.now();
  while (Date.now() - t0 < restante() && ![...d.images].every((i) => i.complete)) await esp(100);
  if (![...d.images].every((i) => i.complete)) nota += (nota ? '; ' : '') + 'imágenes sin cargar al tope';
  if (s.scrollY) { w.scrollTo(0, s.scrollY); await esp(300); }
  await new Promise((r) => w.requestAnimationFrame(() => w.requestAnimationFrame(r)));
  await esp(400);
  const doc = d.documentElement;
  const centro = (sel) => { const e = d.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); const top = d.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return top === e || e.contains(top); };
  const med = {
    ruta: w.location.pathname, scrollY: Math.round(w.scrollY), docAlto: doc.scrollHeight, vista: w.innerHeight,
    header: rect(d, '.q-header'), footer: rect(d, '.q-footer'), page: rect(d, '.q-page'), player: rect(d, '.camino-player'),
    volver: rect(d, '.camino-player__back, .metodo-lista__back'), cta: rect(d, '.close-cta'), btn: rect(d, '.close-cta .btn'),
    ghosts: rectAll(d, '.close-cta .ghost'), linksTitulo: rect(d, '.close-links-t'), cierre: rect(d, '.close-wrap'), cierreTitulo: rect(d, '.close-wrap .close-t'),
    btnLibre: centro('.close-cta .btn'), volverLibre: centro('.camino-player__back, .metodo-lista__back'),
    pie: (() => { const e = d.querySelector('.q-footer'); if (!e) return null; const c = w.getComputedStyle(e); const p = d.elementFromPoint(195, w.innerHeight - 20); return { transform: c.transform, visibility: c.visibility, opacity: c.opacity, display: c.display, z: c.zIndex, enPunto: p ? (p.className || p.tagName) : null }; })(),
    filas: d.querySelectorAll('.metodo-lista__row').length,
    secciones: Array.from(d.querySelectorAll('.agora-page__title')).map((e) => (e.textContent || '').trim()),
    seccionesRect: rectAll(d, '.agora-page__sec'),
    hayErrorCrudo: /Network Error|Request failed|\\[object|undefined|NaN/.test(d.body ? d.body.innerText : ''),
  };
  return { ok: true, nota, med };
}
(async () => {
  try {
    const frames = q.shots.map((s, i) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:absolute;border:0;width:' + q.ancho + 'px;height:' + s.alto + 'px;left:' + s.x + 'px;top:' + s.y + 'px';
      f.src = s.ruta; document.body.appendChild(f); return f;
    });
    const r = await Promise.all(frames.map((f, i) => hacer(f, q.shots[i]).then((x) => ({ id: q.shots[i].id, ...x })).catch((e) => ({ id: q.shots[i].id, ok: false, nota: String(e) }))));
    r.forEach((x) => resultado.push(x));
  } catch (e) { resultado.push({ id: '?', ok: false, nota: String(e) }); }
  await esp(q.asentar);
  cerrar();
})();
</script>`
}

/** API simulada + ganchos de la página auxiliar, en ESTE proceso. */
function crearServidor(puerto, obtenerEscenario) {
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
    req.on('end', async () => {
      if (req.url.startsWith('/api/__resultado')) {
        try {
          estado.resultado = JSON.parse(datos)
        } catch {
          estado.resultado = null
        }
        return res.end('ok')
      }
      let body = null
      try {
        body = datos ? JSON.parse(datos) : null
      } catch {
        body = null
      }
      const r = responder(obtenerEscenario(), { method: req.method, path: req.url, body })
      estado.registros.push(`${req.method} ${req.url.split('?')[0]} -> ${r.sinRespuesta ? 'sin-respuesta' : r.status}`)
      if (r.sinRespuesta) return req.socket.destroy()
      if (r.demoraMs) await new Promise((x) => setTimeout(x, r.demoraMs))
      res.statusCode = r.status || 200
      if (r.status === 204) return res.end()
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(r.json || {}))
    })
  })
  return new Promise((resolve) =>
    srv.listen(puerto, '0.0.0.0', () =>
      resolve({
        estado,
        liberar: () => {
          while (retenidas.length) retenidas.pop().end('')
        },
        close: () => new Promise((r) => srv.close(() => r())),
      }),
    ),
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

/**
 * La barra de abajo del layout es terracota (R claramente mayor que B, ni negra ni crema): promedio de una franja de 20 px
 * dentro de su rectángulo medido. Chrome headless a veces no la pinta en el PNG aunque esté en el DOM.
 */
function barraPintada(img, rect) {
  const y0 = Math.max(0, rect.t + 6)
  const y1 = Math.min(img.h, rect.b - 6)
  let r = 0, g = 0, b = 0, n = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = 4; x < img.w - 4; x += 6) {
      const i = (y * img.w + x) * 4
      r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++
    }
  }
  if (n === 0) return false
  r /= n; g /= n; b /= n
  return r > 110 && r - b > 40
}

/** Acomoda las pantallas de a COLUMNAS por fila; cada fila mide lo que la más alta (`alto` de la pantalla o ALTO). */
function colocar(shots) {
  const out = []
  let y = 0
  for (let i = 0; i < shots.length; i += COLUMNAS) {
    const fila = shots.slice(i, i + COLUMNAS)
    const alto = fila.reduce((m, s) => Math.max(m, s.alto || ALTO), 0)
    fila.forEach((s, k) => out.push({ ...s, alto: s.alto || ALTO, x: k * ANCHO, y }))
    y += alto
  }
  return out
}

/**
 * Captura un grupo de pantallas (hasta 9, una sola API simulada) y guarda un PNG por pantalla en `salida`.
 * `shots`: [{ id, ruta, listo, hasta?, scrollY?, espera? }]. Devuelve { ok: [ids], medidas: { id: med }, fallas: [{id,nota}] }.
 */
async function capturarGrupo({ shots, base, api, salida, say, topeLoteMs = 200000, nombre = 'grupo' }) {
  const colocadas = colocar(shots)
  // 200 px de más abajo de la última fila: con las iframes pegadas al borde de abajo de la ventana Chrome headless no pinta
  // su barra de abajo (position: fixed) en el PNG (visto en 228-28: portada-apagado y formatos-5).
  const altoVentana = colocadas.reduce((m, s) => Math.max(m, s.y + s.alto), 0) + 200
  const q = {
    shots: colocadas.map((s) => ({ ...s, ruta: base + s.ruta })),
    cols: COLUMNAS,
    ancho: ANCHO,
    alto: ALTO,
    tope: TOPE_IFRAME_MS,
    topeGlobal: topeLoteMs - 40000,
    estilo: '.ring{animation:none!important}',
    jwt: jwtDeMentira(),
    asentar: 2500, // las capas fijas (la barra de abajo) se pintan tarde en el PNG de Chrome headless si se saca al toque
  }
  fs.mkdirSync(salida, { recursive: true })
  const grilla = path.join(salida, `.grilla-${nombre}.png`)
  fs.rmSync(grilla, { force: true })
  const url = `${base}/__capturas-228.html?p=${Buffer.from(JSON.stringify(q)).toString('base64')}`
  say(`grupo ${nombre}: ${shots.length} pantallas, ventana ${COLUMNAS * ANCHO}x${altoVentana}`)
  api.estado.resultado = null
  api.estado.registros.length = 0
  const fallo = await sacarGrilla(url, grilla, `${COLUMNAS * ANCHO},${altoVentana}`, topeLoteMs)
  api.liberar()
  cerrarHuerfanos()
  if (fallo) say('ERROR chrome: ' + fallo)
  const notas = {}
  if (api.estado.resultado) for (const s of api.estado.resultado.shots || []) notas[s.id] = s
  else say('ERROR el grupo no devolvió el resultado de la página (se capturó por el tope)')
  const pedidos = {}
  for (const r of api.estado.registros) pedidos[r] = (pedidos[r] || 0) + 1
  say('API: ' + Object.entries(pedidos).map(([k, v]) => `${k}${v > 1 ? ' x' + v : ''}`).join(' | '))
  const out = { ok: [], medidas: {}, fallas: [] }
  if (!fs.existsSync(grilla)) {
    shots.forEach((s) => out.fallas.push({ id: s.id, nota: 'sin PNG de la grilla' }))
    return out
  }
  const img = decodificar(fs.readFileSync(grilla))
  say(`grilla ${img.w}x${img.h}`)
  colocadas.forEach((s) => {
    const { x, y } = s
    const n = notas[s.id]
    if (x + ANCHO > img.w || y + s.alto > img.h) return out.fallas.push({ id: s.id, nota: `fuera de la grilla (${img.w}x${img.h})` })
    if (!n || !n.ok) return out.fallas.push({ id: s.id, nota: n ? n.nota : 'sin resultado' })
    const recorte = recortar(img, x, y, ANCHO, s.alto)
    if (n.med.footer && !barraPintada(recorte, n.med.footer)) fs.writeFileSync(path.join(salida, `.sin-barra-${s.id}.png`), codificar(recorte))
    if (n.med.footer && !barraPintada(recorte, n.med.footer)) return out.fallas.push({ id: s.id, nota: 'la barra de abajo no se pintó en el PNG (defecto de Chrome headless con la grilla, se reintenta en otra posición)' })
    fs.writeFileSync(path.join(salida, `${s.id}.png`), codificar(recorte))
    out.ok.push(s.id)
    out.medidas[s.id] = n.med
    say(`ok ${s.id}${n.nota ? '  (' + n.nota + ')' : ''}`)
  })
  fs.rmSync(grilla, { force: true })
  return out
}

module.exports = { crearServidor, capturarGrupo, paginaAux, AUX, ROOT, ANCHO, ALTO }
