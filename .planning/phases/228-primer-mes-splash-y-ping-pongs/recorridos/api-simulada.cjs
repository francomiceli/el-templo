'use strict'
// API simulada por escenario. Solo datos de mentira. Formas tomadas de
// el-templo-api/test/entrada/puertas-de-entrada.test.ts (A) y contrato-app-vieja.test.ts (C).
const http = require('node:http')
const { catalogoProd } = require('./catalogo-simulado.cjs')
const { responderAgora } = require('./agora-simulada.cjs')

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
    // 228-18: Tu camino. 'ausente' = API vieja (sin la clave `camino`, 404 en /members/camino/*);
    // 'nuevo' | 'nuevo-ya-visto' | 'viejo' | 'raro' = API nueva respondiendo a la capacidad `camino=2`.
    camino: 'ausente',
    // { todo: 'abort' | 503, pasos: 500, splashShown: 500, eventos: 500, caminoLentoMs: n, me: 'raro' }
    fallas: {},
    // 228-20: la cola de avisos (`GET /communications/me/prompt`). `prompt` = lo que responde (por defecto `null`: sin
    // aviso); `promptUnaVez` = el servidor lo ofrece UNA vez y después responde `null` (así estampa `offered_at` la API
    // real); `promptEstado` = status HTTP (500 para una cola caída); `promptLentoMs` = demora de la respuesta.
    prompt: null,
    promptUnaVez: false,
    promptEstado: 200,
    promptLentoMs: 0,
    // Estado de los pasos al arrancar el escenario (p. ej. { 1: 'completado', 2: 'disponible' }).
    pasosInicial: {},
    ...extra,
    // Estado en memoria de ESTE escenario (uno por variante): lo que el servidor sabe del alumno.
    splashVisto: false,
    pasosEstado: { ...(extra.pasosInicial || {}) },
    promptOfrecido: false,
    // Lo que la app anunció (T-03): el recorrido exige que no falte la capacidad en me, login y canje.
    capacidad: { me: 0, login: 0, canje: 0, sin: [] },
  }
}

/** Qué `camino` devuelve la API nueva según el escenario. `undefined` = no manda la clave (API vieja). */
function caminoInfo(e) {
  switch (e.camino) {
    case 'nuevo':
      // Un alumno actual (con la marca del cuestionario viejo) nunca es `nuevo`: la API lo trata como `viejo`.
      if (e.onboardingCompleted === true) return { mode: 'viejo', splashPending: false, on: true }
      return { mode: 'nuevo', splashPending: !e.splashVisto, on: true }
    case 'nuevo-ya-visto':
      return { mode: 'nuevo', splashPending: false, on: true }
    case 'viejo':
      return { mode: 'viejo', splashPending: false, on: false }
    case 'viejo-encendido':
      // 228-28: un alumno actual (camino viejo) con el primer mes ENCENDIDO: ve El método nuevo (T-24).
      return { mode: 'viejo', splashPending: false, on: true }
    case 'raro':
      // Forma rara a propósito: la app tiene que tratarla como «desconocido» (Mi Templo).
      return { mode: 'otro-modo', splashPending: 'si', on: 1 }
    default:
      return undefined
  }
}

/** CaminoState (`GET /members/camino/state` y las tres escrituras). */
function estadoCamino(e) {
  const info = caminoInfo(e) || { mode: 'viejo', on: false }
  const steps = [1, 2, 3, 4, 5, 6, 7].map((step) => ({
    step,
    status: e.pasosEstado[step] || (info.mode === 'nuevo' && step === 1 ? 'disponible' : 'bloqueado'),
  }))
  const hechos = steps.filter((x) => x.status === 'completado' || x.status === 'salteado').length
  return {
    eligible: info.mode === 'nuevo',
    mode: info.mode === 'nuevo' ? 'nuevo' : 'viejo',
    on: info.on === true,
    card: info.mode === 'nuevo' ? 'pingpong' : 'viejo',
    steps,
    completedCount: hechos,
    completed: hechos === 7,
    goal: null,
    aura: { firstStep: null, complete: null },
    auraAwarded: 0,
  }
}

function usuario(e, { conCamino = false } = {}) {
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
  // La API nueva suma `camino` SOLO si la app anunció la capacidad (`camino=2`); la vieja nunca lo manda.
  if (conCamino) {
    const info = caminoInfo(e)
    if (info !== undefined) u.camino = info
  }
  return u
}

function sesion(e, { conCamino = false } = {}) {
  const s = { token: 'token-mentira', accessToken: 'token-mentira', refreshToken: 'refresh-mentira', user: usuario(e, { conCamino }) }
  if (e.invitacionPendiente) s.invitation = { code: 'INV-MENTIRA' }
  return s
}

/** → { status, json, demoraMs?, sinRespuesta? } */
function responder(e, { method, path, body, query }) {
  const partes = path.replace(/^\/api/, '').split('?')
  const p = partes[0]
  const qs = new URLSearchParams(query !== undefined ? String(query).replace(/^\?/, '') : partes[1] || '')
  const m = method.toUpperCase()
  const f = e.fallas || {}
  // API cortada (F2): ningún pedido recibe respuesta (`abort`) o todos reciben 503.
  if (f.todo === 'abort') return { sinRespuesta: true }
  if (f.todo === 503) return { status: 503, json: { error: 'servicio no disponible' } }
  // La capacidad que anuncia la app nueva (T-03): `camino=2` en la query de /auth/me y en el cuerpo de login y canje.
  const anuncia = (clave, ok) => {
    e.capacidad[clave] += 1
    if (!ok) e.capacidad.sin.push(`${m} ${p}`)
    return ok
  }
  if (m === 'POST' && p === '/auth/login') {
    const conCamino = anuncia('login', body !== null && typeof body === 'object' && body.camino === '2')
    return e.login === '401' || e.login === 401
      ? { status: 401, json: { error: 'Credenciales invalidas' } }
      : { status: 200, json: sesion(e, { conCamino }) }
  }
  // /auth/register no devuelve `onboardingCompleted` ni `camino` (228-PUERTAS «Lo que salió» 2): la app pide el perfil después.
  if (m === 'POST' && p === '/auth/register') return { status: 200, json: sesion({ ...e, onboardingCompleted: 'ausente' }) }
  if (m === 'POST' && p === '/campaigns/exchange') {
    const conCamino = anuncia('canje', body !== null && typeof body === 'object' && body.camino === '2')
    return e.canje === '401'
      ? { status: 401, json: { error: 'Token invalido' } }
      : { status: 200, json: { ...sesion(e, { conCamino }), destination: e.destino } }
  }
  if (m === 'POST' && p === '/auth/refresh') {
    if (e.refresh === 'sin-respuesta') return { sinRespuesta: true }
    if (e.refresh !== '401') e.refrescado = true
    return e.refresh === '401'
      ? { status: 401, json: { error: 'Refresh invalido' } }
      : { status: 200, json: { token: 'token-nuevo', accessToken: 'token-nuevo', refreshToken: 'refresh-nuevo' } }
  }
  if (m === 'GET' && p === '/auth/me') {
    const conCamino = anuncia('me', qs.get('camino') === '2')
    if (e.me === 'sin-respuesta') return { sinRespuesta: true }
    if (e.me === 'lento') return { status: 200, json: usuario(e, { conCamino }), demoraMs: e.lentoMs }
    if (e.me === '401' || (e.me === '401-una-vez' && !e.refrescado)) {
      return { status: 401, json: { error: 'Token invalido o ausente' } }
    }
    if (['403', '500', '429'].includes(e.me)) return { status: Number(e.me), json: { error: 'error simulado' } }
    return { status: 200, json: usuario(e, { conCamino }) }
  }
  // Tu camino (228-07): sin la clave `camino` la API es vieja y no tiene estas rutas.
  if (p.startsWith('/members/camino/')) {
    if (e.camino === 'ausente') return { status: 404, json: { error: 'Route not found' } }
    const demoraMs = f.caminoLentoMs
    const paso = p.match(/^\/members\/camino\/steps\/(\d)\/(complete|skip)$/)
    if (m === 'GET' && p === '/members/camino/state') return { status: 200, json: estadoCamino(e), demoraMs }
    if (m === 'POST' && p === '/members/camino/splash/shown') {
      if (f.splashShown === 500) return { status: 500, json: { error: 'error simulado' }, demoraMs }
      e.splashVisto = true
      return { status: 200, json: estadoCamino(e), demoraMs }
    }
    if (m === 'POST' && paso) {
      if (f.pasos === 500) return { status: 500, json: { error: 'error simulado' }, demoraMs }
      e.pasosEstado[paso[1]] = paso[2] === 'complete' ? 'completado' : 'salteado'
      return { status: 200, json: estadoCamino(e), demoraMs }
    }
    // 228-28: el catálogo de El método. `fallas.catalogo`: 500 | 'raro' | 'vacio' | 'sin-nombres'.
    if (m === 'GET' && p === '/members/camino/catalog') {
      if (f.catalogo === 500) return { status: 500, json: { error: 'error simulado' }, demoraMs }
      if (f.catalogo === 'raro') return { status: 200, json: { routes: 'no es una lista' }, demoraMs }
      if (f.catalogo === 'vacio') return { status: 200, json: { routes: [], formats: [] }, demoraMs }
      return { status: 200, json: e.catalogo || catalogoProd(), demoraMs }
    }
    if (m === 'POST' && p === '/members/camino/events') {
      if (f.eventos === 500) return { status: 500, json: { error: 'error simulado' }, demoraMs }
      return { status: 204, json: null, demoraMs }
    }
    e.noSimulados.push(`${m} ${p}`)
    return { status: 404, json: { error: 'no simulado' } }
  }
  // 228-28 (tarea extra): Ágora. `escenario.encuentros` = 'con' | 'sin' | 500; `escenario.share` = 'ambas' | 'nada'.
  const agora = responderAgora(e, { method: m, path: p })
  if (agora !== undefined) return agora
  if (m === 'POST' && p === '/onboarding/complete') {
    return e.complete === '500' ? { status: 500, json: { error: 'error simulado' } } : { status: 201, json: { ok: true, auraAwarded: 5 } }
  }
  if (m === 'POST' && p === '/onboarding/analytics') return { status: 200, json: { ok: true } }
  if (m === 'GET' && p === '/communications/me/prompt') {
    const demoraMs = e.promptLentoMs || undefined
    if (e.promptEstado !== 200) return { status: e.promptEstado, json: { error: 'error simulado' }, demoraMs }
    if (e.prompt === null || (e.promptUnaVez && e.promptOfrecido)) return { status: 200, json: { prompt: null }, demoraMs }
    e.promptOfrecido = true
    return { status: 200, json: { prompt: e.prompt }, demoraMs }
  }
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
    if (r.status === 204) return route.fulfill({ status: 204 })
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
      estado.registros.push(`${req.method} ${req.url} -> ${r.sinRespuesta ? 'sin-respuesta' : r.status}`)
      if (r.sinRespuesta) return req.socket.destroy()
      if (r.demoraMs) await new Promise((x) => setTimeout(x, r.demoraMs))
      res.statusCode = r.status
      if (r.status === 204) return res.end()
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

module.exports = { escenario, caminoInfo, estadoCamino, responder, instalarEnPagina, crearServidorApi }
