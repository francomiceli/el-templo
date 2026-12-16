'use strict'
// Respuestas de mentira de Ágora para la API simulada (228-28, tarea extra de capturas). Formas tomadas de
// el-templo-app/src/types/{agora,encuentros}.ts y de `period-api.ts`. Fechas siempre relativas a HOY (no hay fechas fijas):
// el encuentro es «en 3 días» y el período del Olimpo es el mes y la semana actuales.
//
// Escenario (api-simulada.cjs): `encuentros` = 'con' (por defecto, un encuentro a futuro) | 'sin' (lista vacía) | 500;
// `share` = 'ambas' (por defecto, Tu resumen con semana y mes) | 'nada' (sin Tu resumen).

const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const dias = (n) => new Date(Date.now() + n * 86400000)

function encuentro(id, titulo, enDias, over = {}) {
  return {
    id,
    groupId: id,
    groupSize: 1,
    title: titulo,
    description: 'Una tarde para entrenar, compartir y conocernos un poco más.',
    whatToBring: null,
    linkUrl: null,
    linkLabel: null,
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
    showGoingCount: true,
    cover: { kind: 'dibujo', key: null, url: null },
    date: iso(dias(enDias)),
    startTime: '17:00',
    arrivalTime: null,
    timezone: 'America/Argentina/Buenos_Aires',
    place: { branchId: null, name: 'Sede de prueba', address: null, previousName: null },
    mode: 'asisto',
    scheduleId: null,
    auraAmount: 2,
    whoCanJoin: 'todos',
    capacity: null,
    goingCount: 7,
    waitlistCount: 0,
    status: 'activo',
    started: false,
    change: null,
    viewer: { state: 'none', waitlistPosition: null, eligible: true, auraEarned: 0, visible: true, canSeeList: true, listReason: 'ok' },
    faces: [],
    listAvailable: true,
    otherDates: [],
    ...over,
  }
}

function lunesDeEstaSemana() {
  const d = dias(0)
  const dia = (d.getUTCDay() + 6) % 7
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dia))
}

function olimpo() {
  const hoy = dias(0)
  const mesIni = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1))
  const mesFin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + 1, 0))
  const mesPasIni = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1, 1))
  const mesPasFin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 0))
  const lunes = lunesDeEstaSemana()
  const nombres = ['Sofía', 'Mateo', 'Lucía', 'Tomás', 'Valentina', 'Joaquín', 'Camila', 'Bruno', 'Martina', 'Lautaro']
  const iniciales = ['G', 'R', 'F', 'M', 'P', 'S', 'A', 'D', 'L', 'C']
  const rows = nombres.map((firstName, i) => ({
    rank: i + 1,
    shared: false,
    repeat: false,
    firstName,
    lastInitial: iniciales[i],
    photoUrl: null,
    aura: 96 - i * 7,
    isMe: i === 3,
  }))
  return {
    access: { canSee: true, reason: 'ok' },
    tables: [
      { key: 'semana', measure: 'sumada', measureName: 'Sumada', name: 'Aura de la semana', blurb: 'Lo que sumaste entrenando.', rule: 'Suma el Aura de la semana.', period: 'week' },
      { key: 'mes', measure: 'sumada', measureName: 'Sumada', name: 'Aura del mes', blurb: 'Lo que sumaste entrenando.', rule: 'Suma el Aura del mes.', period: 'month' },
    ],
    scopes: [
      { key: '12', name: 'Sede de prueba', mine: true },
      { key: 'todas', name: 'Todas las sedes', mine: false },
    ],
    periods: [
      { key: 'esta', start: iso(mesIni), end: iso(mesFin) },
      { key: 'pasada', start: iso(mesPasIni), end: iso(mesPasFin) },
    ],
    selected: { table: 'mes', scope: '12', period: 'esta' },
    board: { rows, cut: { more: 12, aura: 20 }, me: { kind: 'puesto', rank: 4, aura: 75, tiedWith: 0, above: { rank: 3, aura: 82 }, branchName: null, ref: 'ref-de-mentira' } },
    _lunes: iso(lunes),
  }
}

function share(e) {
  if (e.share === 'nada') return { eligible: true, today: iso(dias(0)), auraPerShare: 2, week: null, month: null }
  const lunes = lunesDeEstaSemana()
  const ref = (d) => Number(`${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`)
  const pas = new Date(lunes.getTime() - 7 * 86400000)
  const dom = new Date(lunes.getTime() - 86400000)
  const hoy = dias(0)
  const mesPasIni = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1, 1))
  const mesPasFin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 0))
  const ejercicios = [
    { family: 'pullUps', unit: 'reps', atLeast: 15 },
    { family: 'squats', unit: 'reps', atLeast: 75 },
    { family: 'plank', unit: 'minutes', atLeast: 1 },
  ]
  return {
    eligible: true,
    today: iso(hoy),
    auraPerShare: 2,
    week: { ref: ref(pas), start: iso(pas), end: iso(dom), sessions: 4, exercises: ejercicios, shared: false },
    month: { ref: Number(`${mesPasIni.getUTCFullYear()}${pad(mesPasIni.getUTCMonth() + 1)}`), start: iso(mesPasIni), end: iso(mesPasFin), sessions: 14, exercises: ejercicios, shared: false },
  }
}

/** → { status, json } o undefined si la ruta no es de Ágora. */
function responderAgora(e, { method, path }) {
  const m = method.toUpperCase()
  if (m === 'GET' && path === '/members/encuentros/upcoming') {
    if (e.encuentros === 500) return { status: 500, json: { error: 'error simulado' } }
    if (e.encuentros === 'sin') return { status: 200, json: { items: [], unseenCount: 0 } }
    return { status: 200, json: { items: [{ encuentro: encuentro(501, 'Tarde de entrenamiento en comunidad', 3), isNew: false }], unseenCount: 0 } }
  }
  if (m === 'GET' && path === '/members/encuentros/past') return { status: 200, json: { items: [] } }
  if (m === 'GET' && path === '/members/encuentros/unseen-count') return { status: 200, json: { count: 0 } }
  if (m === 'POST' && path === '/members/encuentros/seen') return { status: 200, json: { ok: true } }
  if (m === 'GET' && path === '/members/aura/olimpo') {
    const { _lunes, ...json } = olimpo()
    void _lunes
    return { status: 200, json }
  }
  if (m === 'GET' && path === '/members/share/period') return { status: 200, json: share(e) }
  return undefined
}

module.exports = { responderAgora, encuentro, olimpo, share }
