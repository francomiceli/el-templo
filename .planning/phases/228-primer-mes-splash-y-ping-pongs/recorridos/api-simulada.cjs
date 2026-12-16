'use strict'
// API simulada por escenario. Solo datos de mentira. Formas tomadas de
// el-templo-api/test/entrada/puertas-de-entrada.test.ts (A) y contrato-app-vieja.test.ts (C).
const http = require('node:http')

const ID = 900001 // id de mentira, no existe en ninguna base

/** Escenario por defecto; cada puerta pisa lo que necesita. */
function escenario(extra = {}) {
  return {
    rol: 'member', // el rol de la app es siempre 'member' (freemium/prueba son estado de membresía, no rol)
    onboardingCompleted: false, // true | false | 'ausente'
    invitacionPendiente: false,
    me: 'ok', // ok | 401 | 403 | 500 | 429 | sin-respuesta | lento
    login: 'ok', // ok | 401
    refresh: 'ok', // ok | 401 | sin-respuesta
    canje: 'ok', // ok | 401
    destino: 'reservas',
    complete: 'ok', // ok | 500
    lentoMs: 9500,
    noSimulados: [],
    ...extra,
  }
}

function usuario(e) {
  const u = {
    id: ID,
    email: 'alumno-mentira@example.test',
    firstName: 'Alumno',
    lastName: 'Mentira',
    role: e.rol,
    branchCountry: 'AR',
    branchTimezone: 'America/Argentina/Buenos_Aires',
    gender: null,
    dateOfBirth: null,
  }
  if (e.onboardingCompleted !== 'ausente') u.onboardingCompleted = e.onboardingCompleted
  return u
}

function sesion(e) {
  const s = { token: 'token-mentira', accessToken: 'token-mentira', refreshToken: 'refresh-mentira', user: usuario(e) }
  if (e.invitacionPendiente) s.invitation = { code: 'INV-MENTIRA' }
  return s
}

/** → { status, json, demoraMs?, sinRespuesta? } */
function responder(e, { method, path, body }) {
  const p = path.replace(/^\/api/, '').split('?')[0]
  const m = method.toUpperCase()
  if (m === 'POST' && p === '/auth/login') {
    return e.login === '401' || e.login === 401
      ? { status: 401, json: { error: 'Credenciales invalidas' } }
      : { status: 200, json: sesion(e) }
  }
  if (m === 'POST' && p === '/auth/register') return { status: 200, json: sesion({ ...e, onboardingCompleted: 'ausente' }) }
  if (m === 'POST' && p === '/campaigns/exchange') {
    return e.canje === '401'
      ? { status: 401, json: { error: 'Token invalido' } }
      : { status: 200, json: { ...sesion(e), destination: e.destino } }
  }
  if (m === 'POST' && p === '/auth/refresh') {
    if (e.refresh === 'sin-respuesta') return { sinRespuesta: true }
    if (e.refresh !== '401') e.refrescado = true
    return e.refresh === '401'
      ? { status: 401, json: { error: 'Refresh invalido' } }
      : { status: 200, json: { token: 'token-nuevo', accessToken: 'token-nuevo', refreshToken: 'refresh-nuevo' } }
  }
  if (m === 'GET' && p === '/auth/me') {
    if (e.me === 'sin-respuesta') return { sinRespuesta: true }
    if (e.me === 'lento') return { status: 200, json: usuario(e), demoraMs: e.lentoMs }
    if (e.me === '401' || (e.me === '401-una-vez' && !e.refrescado)) {
      return { status: 401, json: { error: 'Token invalido o ausente' } }
    }
    if (['403', '500', '429'].includes(e.me)) return { status: Number(e.me), json: { error: 'error simulado' } }
    return { status: 200, json: usuario(e) }
  }
  if (m === 'POST' && p === '/onboarding/complete') {
    return e.complete === '500' ? { status: 500, json: { error: 'error simulado' } } : { status: 201, json: { ok: true, auraAwarded: 5 } }
  }
  if (m === 'POST' && p === '/onboarding/analytics') return { status: 200, json: { ok: true } }
  if (m === 'GET' && p === '/communications/me/prompt') return { status: 200, json: { prompt: null } }
  void body
  if (m === 'GET') {
    e.noSimulados.push(`${m} ${p}`)
    return { status: 404, json: { error: 'no simulado' } }
  }
  e.noSimulados.push(`${m} ${p}`)
  return { status: 200, json: { ok: true } }
}

/** Adaptador motores A y A2: intercepta todo lo que va a /api/. */
async function instalarEnPagina(page, e) {
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    let body = null
    try {
      body = req.postDataJSON()
    } catch {
      body = null
    }
    const r = responder(e, { method: req.method(), path: url.pathname, query: url.search, body })
    if (r.sinRespuesta) return route.abort('failed')
    if (r.demoraMs) await new Promise((res) => setTimeout(res, r.demoraMs))
    return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.json) })
  })
}

/** Adaptador motor B: servidor HTTP propio en 127.0.0.1 con CORS. */
function crearServidorApi({ puerto = 9229, obtenerEscenario }) {
  const retenidas = []
  // Motor B: la página auxiliar devuelve su resultado con un POST a /api/__resultado (sin --dump-dom).
  const estado = { resultado: null, registros: [] }
  const srv = http.createServer((req, res) => {
    const origen = req.headers.origin || '*'
    res.setHeader('Access-Control-Allow-Origin', origen)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      return res.end()
    }
    // Motor B: la imagen `__lento` frena el fin de carga de la página auxiliar hasta que llama a `__listo`.
    if (req.url.startsWith('/api/__lento')) return void retenidas.push(res)
    if (req.url.startsWith('/api/__listo')) {
      while (retenidas.length) retenidas.pop().end('')
      res.statusCode = 200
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
        res.statusCode = 200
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
      res.statusCode = r.status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(r.json))
    })
  })
  // 0.0.0.0: el Chrome de Windows tiene que llegar desde su lado del puente de WSL.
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

module.exports = { escenario, responder, instalarEnPagina, crearServidorApi }
